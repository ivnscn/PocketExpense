import { db } from '@/db/dexie';
import { computeConvertedAmountCents } from '@/domain/money';
import {
  advanceNextRunDateYmd,
  extractYmd,
  todayUtcYmd,
} from '@/domain/recurrence';
import { pb } from '@/services/pocketbase';
import type { Transaction } from '@/types/models';
import { generatePbId } from '@/utils/id';

export async function processLocalDueRecurringRules(
  targetRuleId?: string,
): Promise<{ processedRules: number; createdTransactions: number }> {
  const uid = pb.authStore.record?.id;
  if (!uid) return { processedRules: 0, createdTransactions: 0 };

  const todayYmd = todayUtcYmd();
  const [rules, accounts, existingTxs] = await Promise.all([
    db.recurring_rules.where('user').equals(uid).toArray(),
    db.accounts.where('user').equals(uid).toArray(),
    db.transactions.where('user').equals(uid).toArray(),
  ]);

  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const existingKeys = new Set(
    existingTxs
      .filter((t) => t.recurring_rule && t.occurrence_date)
      .map((t) => `${t.recurring_rule}::${t.occurrence_date}`),
  );

  let processedRules = 0;
  let createdTransactions = 0;

  for (const rule of rules) {
    if (!rule.active) continue;
    if (targetRuleId && rule.id !== targetRuleId) continue;
    if (!rule.auto_post && targetRuleId !== rule.id) continue;

    let occurrenceDate = extractYmd(rule.next_run_date);
    if (!occurrenceDate || occurrenceDate > todayYmd) continue;

    const acc = accountMap.get(rule.account);
    const origAmount = Math.trunc(rule.original_amount || 0);
    if (!acc || origAmount < 1) continue;

    const origCur = String(rule.original_currency || 'EUR').toUpperCase();
    const accCur = String(acc.currency || 'EUR').toUpperCase();
    const isForeign = origCur !== accCur;
    const composedNote = rule.note?.trim() ? `${rule.name} — ${rule.note.trim()}` : rule.name;

    let cycles = 0;
    let advanced = false;

    while (occurrenceDate && occurrenceDate <= todayYmd && cycles < 24) {
      cycles += 1;
      const idempotencyKey = `${rule.id}::${occurrenceDate}`;

      if (!existingKeys.has(idempotencyKey)) {
        const accountAmountCents = computeConvertedAmountCents(
          origAmount,
          origCur,
          accCur,
          rule.exchange_rate_micros,
        );
        const txId = generatePbId();
        const nowIso = new Date().toISOString();
        const txRecord: Transaction = {
          id: txId,
          user: uid,
          account: rule.account,
          to_account: '',
          category: rule.category,
          type: rule.type,
          expense_type: rule.expense_type || '',
          tags: [],
          amount: accountAmountCents,
          date: `${occurrenceDate} 12:00:00.000Z`,
          note: composedNote.slice(0, 240),
          receipt: '',
          recurring_rule: rule.id,
          occurrence_date: occurrenceDate,
          foreign_amount_cents: isForeign ? origAmount : 0,
          foreign_currency: isForeign ? origCur : '',
          deleted_at: '',
          created: nowIso,
          updated: nowIso,
        };

        await db.transactions.put(txRecord);
        await db.outbox.add({
          id: txId,
          collection: 'transactions',
          operation: 'create',
          payload: {
            id: txRecord.id,
            user: txRecord.user,
            account: txRecord.account,
            to_account: txRecord.to_account,
            category: txRecord.category,
            type: txRecord.type,
            expense_type: txRecord.expense_type ?? '',
            tags: txRecord.tags ?? [],
            amount: txRecord.amount,
            date: txRecord.date,
            note: txRecord.note,
            recurring_rule: txRecord.recurring_rule,
            occurrence_date: txRecord.occurrence_date,
            foreign_amount_cents: txRecord.foreign_amount_cents,
            foreign_currency: txRecord.foreign_currency,
            deleted_at: '',
          },
          status: 'pending',
          retryCount: 0,
          createdAt: Date.now(),
        });

        existingKeys.add(idempotencyKey);
        createdTransactions += 1;
      }

      occurrenceDate = advanceNextRunDateYmd(occurrenceDate, rule.frequency, rule.billing_day);
      advanced = true;
    }

    if (advanced && occurrenceDate) {
      const nextRunIso = `${occurrenceDate} 00:00:00.000Z`;
      await db.recurring_rules.put({ ...rule, next_run_date: nextRunIso, updated: new Date().toISOString() });
      await db.outbox.add({
        id: rule.id,
        collection: 'recurring_rules',
        operation: 'update',
        payload: { next_run_date: nextRunIso },
        status: 'pending',
        retryCount: 0,
        createdAt: Date.now(),
      });
      processedRules += 1;
    }
  }

  return { processedRules, createdTransactions };
}

export async function runServerAndLocalDueRules(
  flushFn: () => Promise<void>,
  ruleId?: string,
): Promise<{ processedRules: number; createdTransactions: number }> {
  const localResult = await processLocalDueRecurringRules(ruleId);

  if ((typeof navigator !== 'undefined' && !navigator.onLine) || !pb.authStore.isValid) {
    return localResult;
  }

  await flushFn();

  try {
    const res = await pb.send<{ processedRules?: number; createdTransactions?: number }>(
      '/api/recurring/run-due',
      { method: 'POST', body: ruleId ? { ruleId } : {} },
    );
    return {
      processedRules: localResult.processedRules + Number(res?.processedRules ?? 0),
      createdTransactions: localResult.createdTransactions + Number(res?.createdTransactions ?? 0),
    };
  } catch {
    return localResult;
  }
}
