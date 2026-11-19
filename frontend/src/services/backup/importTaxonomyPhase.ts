import { db } from '@/db/dexie';
import {
  KNOWN_PB_ACCOUNT_TYPES,
  sanitizeParentAccountId,
} from '@/domain/taxonomy';
import type { PortableWorkspaceData } from '@/types/backup';
import type {
  Account,
  Category,
  CustomAccountType,
  CustomTransactionType,
  OutboxEntry,
  SyncCollectionName,
} from '@/types/models';
import { generateDeterministicPbId } from '@/utils/id';

export type QueuedMutation = Omit<OutboxEntry, 'seq' | 'status' | 'retryCount' | 'createdAt'>;
export const normStr = (s?: string): string => (s ?? '').trim().toLowerCase();

export async function targetImportId(
  uid: string,
  col: SyncCollectionName,
  sourceId: string,
): Promise<string> {
  return generateDeterministicPbId(`import:${uid}:${col}:${sourceId}`);
}

export interface TaxonomyImportResult {
  accTypeMap: Map<string, string>;
  txTypeMap: Map<string, string>;
  categoryMap: Map<string, string>;
  accountMap: Map<string, string>;
  subAccountsCount: number;
  reusedDefaults: number;
}

export async function importTaxonomyAndAccounts(params: {
  uid: string;
  nowIso: string;
  data: PortableWorkspaceData;
  exAccTypes: CustomAccountType[];
  exTxTypes: CustomTransactionType[];
  exCategories: Category[];
  exAccounts: Account[];
  outbox: QueuedMutation[];
}): Promise<TaxonomyImportResult> {
  const { uid, nowIso, data, exAccTypes, exTxTypes, exCategories, exAccounts, outbox } = params;
  let reusedDefaults = 0;
  const accTypeMap = new Map<string, string>();
  const txTypeMap = new Map<string, string>();
  const categoryMap = new Map<string, string>();
  const accountMap = new Map<string, string>();

  const exAccTypesById = new Map(exAccTypes.map((t) => [t.id, t]));
  for (const src of data.account_types) {
    const detId = await targetImportId(uid, 'account_types', src.id);
    const match =
      exAccTypesById.get(detId) ??
      exAccTypes.find((t) => t.code && t.code !== 'custom' && t.code === src.code) ??
      exAccTypes.find((t) => normStr(t.name) === normStr(src.name));
    if (match) reusedDefaults += 1;
    const id = match?.id ?? detId;
    accTypeMap.set(src.id, id);
    const rec: CustomAccountType = {
      ...src, id, user: uid, code: src.code || 'custom',
      name: (src.name || 'Tipo Conto').slice(0, 60),
      icon: (src.icon || 'landmark').slice(0, 60),
      color: (src.color || '#0066FF').slice(0, 16),
      created: match?.created || src.created || nowIso, updated: nowIso,
    };
    await db.account_types.put(rec);
    exAccTypesById.set(id, rec);
    outbox.push({
      id, collection: 'account_types', operation: match ? 'update' : 'create',
      payload: {
        id, user: uid, code: rec.code, name: rec.name, icon: rec.icon,
        color: rec.color, include_in_net_worth: rec.include_in_net_worth,
        sort_order: rec.sort_order, archived: rec.archived,
      },
    });
  }

  const exTxTypesById = new Map(exTxTypes.map((t) => [t.id, t]));
  for (const src of data.transaction_types) {
    const detId = await targetImportId(uid, 'transaction_types', src.id);
    const match =
      exTxTypesById.get(detId) ??
      exTxTypes.find((t) => t.code && t.code !== 'custom' && t.code === src.code) ??
      exTxTypes.find((t) => normStr(t.name) === normStr(src.name) && t.applies_to === src.applies_to);
    if (match) reusedDefaults += 1;
    const id = match?.id ?? detId;
    txTypeMap.set(src.id, id);
    const rec: CustomTransactionType = {
      ...src, id, user: uid, code: src.code || 'custom',
      name: (src.name || 'Tipo Spesa').slice(0, 60),
      icon: (src.icon || 'tag').slice(0, 60),
      color: (src.color || '#0066FF').slice(0, 16),
      created: match?.created || src.created || nowIso, updated: nowIso,
    };
    await db.transaction_types.put(rec);
    exTxTypesById.set(id, rec);
    outbox.push({
      id, collection: 'transaction_types', operation: match ? 'update' : 'create',
      payload: {
        id, user: uid, code: rec.code, name: rec.name, applies_to: rec.applies_to,
        icon: rec.icon, color: rec.color, sort_order: rec.sort_order, archived: rec.archived,
      },
    });
  }

  const exCatsById = new Map(exCategories.map((c) => [c.id, c]));
  const orderedCats = [...data.categories.filter((c) => !c.parent), ...data.categories.filter((c) => Boolean(c.parent))];
  for (const src of orderedCats) {
    const detId = await targetImportId(uid, 'categories', src.id);
    const match =
      exCatsById.get(detId) ??
      exCategories.find((c) => normStr(c.name) === normStr(src.name) && c.type === src.type);
    if (match) reusedDefaults += 1;
    const id = match?.id ?? detId;
    categoryMap.set(src.id, id);
    const parent = src.parent ? (categoryMap.get(src.parent) ?? '') : '';
    const rec: Category = {
      ...src, id, user: uid, name: (src.name || 'Categoria').slice(0, 60),
      icon: (src.icon || 'tag').slice(0, 60), color: (src.color || '#0066FF').slice(0, 16),
      parent, created: match?.created || src.created || nowIso, updated: nowIso,
    };
    await db.categories.put(rec);
    exCatsById.set(id, rec);
    outbox.push({
      id, collection: 'categories', operation: match ? 'update' : 'create',
      payload: {
        id, user: uid, name: rec.name, type: rec.type, icon: rec.icon, color: rec.color,
        parent: rec.parent ?? '', sort_order: rec.sort_order ?? 0, archived: Boolean(rec.archived),
      },
    });
  }

  const workingAccounts = [...exAccounts];
  const exAccById = new Map(exAccounts.map((a) => [a.id, a]));
  const accTypeByCode = new Map(Array.from(exAccTypesById.values()).map((t) => [t.code, t.id]));
  const orderedAccounts = [
    ...data.accounts.filter((a) => !a.parent_account),
    ...data.accounts.filter((a) => Boolean(a.parent_account)),
  ];
  let subAccountsCount = 0;
  for (const src of orderedAccounts) {
    const detId = await targetImportId(uid, 'accounts', src.id);
    const mappedParentRaw = src.parent_account ? (accountMap.get(src.parent_account) ?? '') : '';
    const match =
      exAccById.get(detId) ??
      workingAccounts.find(
        (a) => normStr(a.name) === normStr(src.name) && a.currency === src.currency && (a.parent_account ?? '') === mappedParentRaw,
      );
    const id = match?.id ?? detId;
    accountMap.set(src.id, id);
    const mappedParent = sanitizeParentAccountId(id, mappedParentRaw, workingAccounts);
    if (mappedParent) subAccountsCount += 1;
    const pbType = KNOWN_PB_ACCOUNT_TYPES.has(src.type) ? src.type : 'custom';
    const mappedAccType = (src.account_type ? accTypeMap.get(src.account_type) : undefined) ?? accTypeByCode.get(pbType) ?? '';
    const rec: Account = {
      ...src, id, user: uid, name: (src.name || 'Conto').slice(0, 60),
      type: pbType, account_type: mappedAccType, parent_account: mappedParent,
      icon: (src.icon || 'landmark').slice(0, 60), color: (src.color || '#0066FF').slice(0, 16),
      currency: (src.currency || 'EUR').slice(0, 3), initial_balance: Math.trunc(src.initial_balance),
      created: match?.created || src.created || nowIso, updated: nowIso,
    };
    await db.accounts.put(rec);
    exAccById.set(id, rec);
    if (!match) workingAccounts.push(rec);
    outbox.push({
      id, collection: 'accounts', operation: match ? 'update' : 'create',
      payload: {
        id, user: uid, name: rec.name, type: rec.type, account_type: rec.account_type ?? '',
        parent_account: rec.parent_account ?? '', icon: rec.icon ?? 'landmark',
        include_in_net_worth: rec.include_in_net_worth ?? true,
        sort_order: rec.sort_order ?? 0, initial_balance: rec.initial_balance,
        currency: rec.currency, color: rec.color, archived: rec.archived,
      },
    });
  }

  return { accTypeMap, txTypeMap, categoryMap, accountMap, subAccountsCount, reusedDefaults };
}
