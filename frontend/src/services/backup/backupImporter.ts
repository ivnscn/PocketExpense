import { decodeBase64ToBytes } from '@/crypto/backupCrypto';
import { db } from '@/db/dexie';
import { clampBillingDay, normalizeSupportedCurrency } from '@/domain/validation';
import { pb } from '@/services/pocketbase';
import {
  importTaxonomyAndAccounts,
  normStr,
  targetImportId,
  type QueuedMutation,
} from '@/services/backup/importTaxonomyPhase';
import { requireActiveOrRestoredVaultKey } from '@/services/sync/syncShared';
import { syncEngine } from '@/services/syncEngine';
import type {
  BackupImportMode,
  BackupImportSummary,
  BackupProgressState,
  BackupReceiptAttachment,
  PortableWorkspaceData,
} from '@/types/backup';
import type {
  Budget,
  RecurringRule,
  SyncCollectionName,
  Transaction,
} from '@/types/models';

async function queueReplaceDeletes(uid: string, outbox: QueuedMutation[]): Promise<void> {
  const [txs, rules, budgets, accounts] = await Promise.all([
    db.transactions.where('user').equals(uid).toArray(),
    db.recurring_rules.where('user').equals(uid).toArray(),
    db.budgets.where('user').equals(uid).toArray(),
    db.accounts.where('user').equals(uid).toArray(),
  ]);
  const del = (collection: SyncCollectionName, items: Array<{ id: string }>) => {
    for (const item of items) outbox.push({ id: item.id, collection, operation: 'delete', payload: {} });
  };
  del('transactions', txs);
  del('recurring_rules', rules);
  del('budgets', budgets);
  del('accounts', accounts);
  await Promise.all([
    db.transactions.where('user').equals(uid).delete(),
    db.recurring_rules.where('user').equals(uid).delete(),
    db.budgets.where('user').equals(uid).delete(),
    db.accounts.where('user').equals(uid).delete(),
  ]);
}

function buildReceiptFile(att?: BackupReceiptAttachment): File | undefined {
  if (!att) return undefined;
  const bytes = decodeBase64ToBytes(att.data_base64);
  return new File([bytes], att.file_name || 'ricevuta.jpg', {
    type: att.mime_type || 'application/octet-stream',
  });
}

export async function executeWorkspaceImport(
  data: PortableWorkspaceData,
  mode: BackupImportMode,
  onProgress?: (progress: BackupProgressState) => void,
): Promise<BackupImportSummary> {
  const uid = pb.authStore.record?.id;
  if (!uid) throw new Error('Devi accedere per importare un backup.');
  if (!(await requireActiveOrRestoredVaultKey())) {
    throw new Error('Sblocca il Vault E2EE di destinazione prima di importare.');
  }

  const nowIso = new Date().toISOString();
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  if (isOnline) {
    onProgress?.({ phase: 'prepare', current: 0, total: 1, label: 'Allineamento stato vault con il server...' });
    await syncEngine.flushOutbox();
    await syncEngine.pullIncrementalChanges();
  }

  const outbox: QueuedMutation[] = [];
  if (mode === 'replace') {
    onProgress?.({ phase: 'replace', current: 0, total: 1, label: 'Pulizia workspace esistente...' });
    await queueReplaceDeletes(uid, outbox);
  }

  const [exAccTypes, exTxTypes, exCategories, exAccounts, exBudgets, exRules, exTxs] = await Promise.all([
    db.account_types.where('user').equals(uid).toArray(),
    db.transaction_types.where('user').equals(uid).toArray(),
    db.categories.where('user').equals(uid).toArray(),
    db.accounts.where('user').equals(uid).toArray(),
    db.budgets.where('user').equals(uid).toArray(),
    db.recurring_rules.where('user').equals(uid).toArray(),
    db.transactions.where('user').equals(uid).toArray(),
  ]);

  if (
    mode === 'merge' &&
    exTxs.length === 0 &&
    exRules.length === 0 &&
    exBudgets.length === 0 &&
    exAccounts.length === 1 &&
    data.accounts.length > 0 &&
    normStr(exAccounts[0]?.name) === 'conto principale' &&
    exAccounts[0]?.initial_balance === 0 &&
    !data.accounts.some((a) => normStr(a.name) === 'conto principale')
  ) {
    const placeholder = exAccounts.pop()!;
    await db.accounts.delete(placeholder.id);
    outbox.push({ id: placeholder.id, collection: 'accounts', operation: 'delete', payload: {} });
  }

  onProgress?.({ phase: 'taxonomy', current: 1, total: 4, label: 'Ripristino tassonomia, conti e sottoconti...' });
  const { txTypeMap, categoryMap, accountMap, subAccountsCount, reusedDefaults } =
    await importTaxonomyAndAccounts({
      uid, nowIso, data, exAccTypes, exTxTypes, exCategories, exAccounts, outbox,
    });

  onProgress?.({ phase: 'budgets', current: 2, total: 4, label: 'Ripristino budget...' });
  const exBudgetsById = new Map(exBudgets.map((b) => [b.id, b]));
  for (const src of data.budgets) {
    const detId = await targetImportId(uid, 'budgets', src.id);
    const scope = src.scope_type || 'single_category';
    const mappedCatIds = Array.from(
      new Set((src.category_ids ?? []).map((cid) => categoryMap.get(cid)).filter((v): v is string => Boolean(v))),
    );
    const mappedCat = src.category ? (categoryMap.get(src.category) ?? '') : (mappedCatIds[0] ?? '');
    const mappedExpType = scope === 'expense_type' && src.expense_type ? (txTypeMap.get(src.expense_type) ?? '') : '';
    const finalCatIds = scope === 'expense_type' ? [] : mappedCatIds.length > 0 ? mappedCatIds : mappedCat ? [mappedCat] : [];
    const primaryCat = scope === 'expense_type' ? '' : (finalCatIds[0] ?? mappedCat);
    const match = exBudgetsById.get(detId);
    const id = match?.id ?? detId;
    const rec: Budget = {
      ...src, id, user: uid, name: (src.name ?? '').slice(0, 80), scope_type: scope,
      category: primaryCat, category_ids: finalCatIds, expense_type: mappedExpType,
      amount_limit: Math.max(1, Math.trunc(src.amount_limit)),
      start_date: src.period === 'custom_range' ? (src.start_date ?? '').slice(0, 10) : '',
      end_date: src.period === 'custom_range' ? (src.end_date ?? '').slice(0, 10) : '',
      created: match?.created || src.created || nowIso, updated: nowIso,
    };
    await db.budgets.put(rec);
    outbox.push({
      id, collection: 'budgets', operation: match ? 'update' : 'create',
      payload: {
        id, user: uid, name: rec.name ?? '', icon: rec.icon ?? '', color: rec.color ?? '',
        scope_type: rec.scope_type, category: rec.category, category_ids: rec.category_ids,
        expense_type: rec.expense_type ?? '', amount_limit: rec.amount_limit, period: rec.period,
        start_date: rec.start_date ?? '', end_date: rec.end_date ?? '',
        rollover_unused: Boolean(rec.rollover_unused), sort_order: rec.sort_order ?? 0,
        archived: Boolean(rec.archived),
      },
    });
  }

  onProgress?.({ phase: 'recurring', current: 3, total: 4, label: 'Ripristino regole ricorrenti...' });
  const ruleMap = new Map<string, string>();
  const exRulesById = new Map(exRules.map((r) => [r.id, r]));
  for (const src of data.recurring_rules) {
    const mappedAccount = accountMap.get(src.account);
    const mappedCategory = categoryMap.get(src.category);
    if (!mappedAccount || !mappedCategory) continue;
    const detId = await targetImportId(uid, 'recurring_rules', src.id);
    const match = exRulesById.get(detId);
    const id = match?.id ?? detId;
    ruleMap.set(src.id, id);
    const nextRunYmd = (src.next_run_date || nowIso).slice(0, 10);
    const rec: RecurringRule = {
      ...src, id, user: uid, account: mappedAccount, category: mappedCategory,
      expense_type: src.expense_type ? (txTypeMap.get(src.expense_type) ?? '') : '',
      name: (src.name || 'Ricorrenza').slice(0, 80),
      original_amount: Math.max(1, Math.trunc(src.original_amount)),
      original_currency: normalizeSupportedCurrency(src.original_currency),
      exchange_rate_micros: Math.max(1, Math.trunc(src.exchange_rate_micros || 1_000_000)),
      billing_day: clampBillingDay(src.billing_day),
      next_run_date: `${nextRunYmd} 00:00:00.000Z`,
      note: (src.note || '').slice(0, 240),
      created: match?.created || src.created || nowIso, updated: nowIso,
    };
    await db.recurring_rules.put(rec);
    outbox.push({
      id, collection: 'recurring_rules', operation: match ? 'update' : 'create',
      payload: {
        id, user: uid, account: rec.account, category: rec.category,
        expense_type: rec.expense_type ?? '', name: rec.name, kind: rec.kind, type: rec.type,
        original_amount: rec.original_amount, original_currency: rec.original_currency,
        exchange_rate_micros: rec.exchange_rate_micros, frequency: rec.frequency,
        billing_day: rec.billing_day, next_run_date: rec.next_run_date,
        active: rec.active, auto_post: rec.auto_post, note: rec.note,
      },
    });
  }

  const receiptByTxId = new Map(data.receipts.map((r) => [r.transaction_id, r]));
  const exTxById = new Map(exTxs.map((t) => [t.id, t]));
  let importedTxs = 0;
  let importedReceipts = 0;
  for (let i = 0; i < data.transactions.length; i += 1) {
    const src = data.transactions[i]!;
    const mappedAccount = accountMap.get(src.account);
    const mappedToAccount = src.type === 'transfer' ? (accountMap.get(src.to_account) ?? '') : '';
    if (!mappedAccount || (src.type === 'transfer' && !mappedToAccount)) continue;
    if (i % 25 === 0 || i + 1 === data.transactions.length) {
      onProgress?.({
        phase: 'transactions', current: i + 1, total: Math.max(1, data.transactions.length),
        label: `Ricifratura e preparazione movimenti (${i + 1}/${data.transactions.length})...`,
      });
    }
    const detId = await targetImportId(uid, 'transactions', src.id);
    const match = exTxById.get(detId);
    const id = match?.id ?? detId;
    const receiptAtt = receiptByTxId.get(src.id);
    const receiptFile = buildReceiptFile(receiptAtt);
    if (receiptFile) importedReceipts += 1;
    const mappedTags = src.type === 'transfer'
      ? [] : Array.from(new Set((src.tags ?? []).map((t) => txTypeMap.get(t) ?? t).filter(Boolean)));
    const rec: Transaction = {
      ...src, id, user: uid, account: mappedAccount, to_account: mappedToAccount,
      category: src.type === 'transfer' ? '' : (src.category ? (categoryMap.get(src.category) ?? '') : ''),
      expense_type: src.type === 'transfer' ? '' : (src.expense_type ? (txTypeMap.get(src.expense_type) ?? '') : ''),
      tags: mappedTags, amount: Math.max(1, Math.trunc(src.amount)),
      date: src.date || nowIso, note: (src.note || '').slice(0, 240),
      receipt: receiptAtt ? receiptAtt.file_name : (match?.receipt ?? ''),
      recurring_rule: src.recurring_rule ? (ruleMap.get(src.recurring_rule) ?? '') : '',
      occurrence_date: (src.occurrence_date ?? '').slice(0, 10),
      foreign_amount_cents: Math.max(0, Math.trunc(src.foreign_amount_cents ?? 0)),
      foreign_currency: (src.foreign_currency ?? '').slice(0, 3),
      deleted_at: src.deleted_at || '',
      created: match?.created || src.created || nowIso, updated: nowIso,
    };
    await db.transactions.put(rec);
    importedTxs += 1;
    outbox.push({
      id, collection: 'transactions', operation: match ? 'update' : 'create', receiptBlob: receiptFile,
      payload: {
        id, user: uid, account: rec.account, to_account: rec.to_account,
        category: rec.category, type: rec.type, expense_type: rec.expense_type ?? '',
        tags: rec.tags ?? [], amount: rec.amount, date: rec.date, note: rec.note,
        recurring_rule: rec.recurring_rule || '', occurrence_date: rec.occurrence_date || '',
        foreign_amount_cents: rec.foreign_amount_cents ?? 0,
        foreign_currency: rec.foreign_currency ?? '', deleted_at: rec.deleted_at,
      },
    });
  }

  for (const entry of outbox) {
    await db.outbox.add({ ...entry, status: 'pending', retryCount: 0, createdAt: Date.now() });
  }
  onProgress?.({ phase: 'sync', current: 1, total: 1, label: 'Cifratura E2EE con MEK attivo e sync server...' });
  if (isOnline) await syncEngine.flushOutbox();

  const remaining = await db.outbox.where('status').anyOf('pending', 'syncing', 'failed').count();
  return {
    account_types: data.account_types.length, transaction_types: data.transaction_types.length,
    accounts: data.accounts.length - subAccountsCount, sub_accounts: subAccountsCount,
    categories: data.categories.length, budgets: data.budgets.length,
    recurring_rules: data.recurring_rules.length, transactions: importedTxs,
    receipts: importedReceipts, reused_defaults: reusedDefaults,
    synced_online: isOnline && remaining === 0, pending_outbox: remaining,
  };
}
