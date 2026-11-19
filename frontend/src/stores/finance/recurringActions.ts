import { db } from '@/db/dexie';
import { clampBillingDay, validatePositiveCents } from '@/domain/validation';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import type {
  RecurringFrequency,
  RecurringKind,
  RecurringRule,
  RecurringRuleType,
  SupportedCurrency,
} from '@/types/models';
import { generatePbId } from '@/utils/id';

export interface RecurringRuleInput {
  account: string;
  category: string;
  expenseType?: string;
  name: string;
  kind: RecurringKind;
  type: RecurringRuleType;
  originalAmountCents: number;
  originalCurrency: SupportedCurrency;
  exchangeRateMicros: number;
  frequency: RecurringFrequency;
  billingDay: number;
  nextRunDateYmd: string;
  active: boolean;
  autoPost: boolean;
  note?: string;
}

function buildRulePayload(input: RecurringRuleInput) {
  const safeAmount = validatePositiveCents(input.originalAmountCents);
  const safeDay = clampBillingDay(input.billingDay);
  const safeRateMicros =
    input.originalCurrency === 'EUR'
      ? 1_000_000
      : Math.max(1, Math.trunc(input.exchangeRateMicros || 1_000_000));

  return {
    account: input.account,
    category: input.category,
    expense_type: input.expenseType ?? '',
    name: input.name.trim().slice(0, 80),
    kind: input.kind,
    type: input.type,
    original_amount: safeAmount,
    original_currency: input.originalCurrency,
    exchange_rate_micros: safeRateMicros,
    frequency: input.frequency,
    billing_day: safeDay,
    next_run_date: `${input.nextRunDateYmd.slice(0, 10)} 00:00:00.000Z`,
    active: input.active,
    auto_post: input.autoPost,
    note: (input.note ?? '').trim().slice(0, 240),
  };
}

export function createRecurringActions(deps: { loadFromDexie: () => Promise<void> }) {
  async function createRecurringRule(input: RecurringRuleInput): Promise<RecurringRule> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const fields = buildRulePayload(input);
    const rule: RecurringRule = { id, user: uid, ...fields, created: nowIso, updated: nowIso };

    await db.recurring_rules.put(rule);
    await syncEngine.enqueueMutation({
      id,
      collection: 'recurring_rules',
      operation: 'create',
      payload: { id: rule.id, user: rule.user, ...fields },
    });

    await deps.loadFromDexie();
    void syncEngine.syncAll();
    return rule;
  }

  async function updateRecurringRule(
    id: string,
    input: RecurringRuleInput,
  ): Promise<RecurringRule | null> {
    const existing = await db.recurring_rules.get(id);
    if (!existing) return null;

    const fields = buildRulePayload(input);
    const updated: RecurringRule = { ...existing, ...fields, updated: new Date().toISOString() };

    await db.recurring_rules.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'recurring_rules',
      operation: 'update',
      payload: fields,
    });

    await deps.loadFromDexie();
    void syncEngine.syncAll();
    return updated;
  }

  async function duplicateRecurringRule(id: string): Promise<RecurringRule | null> {
    const existing = await db.recurring_rules.get(id);
    if (!existing) return null;

    return createRecurringRule({
      account: existing.account,
      category: existing.category,
      expenseType: existing.expense_type ?? '',
      name: existing.name,
      kind: existing.kind,
      type: existing.type,
      originalAmountCents: existing.original_amount,
      originalCurrency: existing.original_currency,
      exchangeRateMicros: existing.exchange_rate_micros,
      frequency: existing.frequency,
      billingDay: existing.billing_day,
      nextRunDateYmd: existing.next_run_date.slice(0, 10),
      active: existing.active,
      autoPost: existing.auto_post,
      note: existing.note,
    });
  }

  async function setRecurringRulesActive(ids: string[], active: boolean): Promise<number> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;

    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const ruleId of uniqueIds) {
      const existing = await db.recurring_rules.get(ruleId);
      if (!existing || existing.active === active) continue;
      await db.recurring_rules.put({ ...existing, active, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: ruleId,
        collection: 'recurring_rules',
        operation: 'update',
        payload: { active },
      });
      updatedCount += 1;
    }

    if (updatedCount > 0) await deps.loadFromDexie();
    return updatedCount;
  }

  async function toggleRecurringRuleActive(id: string): Promise<void> {
    const existing = await db.recurring_rules.get(id);
    if (!existing) return;
    await setRecurringRulesActive([id], !existing.active);
  }

  async function deleteRecurringRules(ids: string[]): Promise<number> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;

    let deletedCount = 0;
    for (const ruleId of uniqueIds) {
      if (!(await db.recurring_rules.get(ruleId))) continue;
      await db.recurring_rules.delete(ruleId);
      await syncEngine.enqueueMutation({
        id: ruleId,
        collection: 'recurring_rules',
        operation: 'delete',
        payload: {},
      });
      deletedCount += 1;
    }

    if (deletedCount > 0) await deps.loadFromDexie();
    return deletedCount;
  }

  async function deleteRecurringRule(id: string): Promise<void> {
    await deleteRecurringRules([id]);
  }

  async function triggerRunDueRules(
    ruleId?: string,
  ): Promise<{ processedRules: number; createdTransactions: number }> {
    await syncEngine.flushOutbox();
    const result = await syncEngine.runDueRecurringRules(ruleId);
    await syncEngine.pullIncrementalChanges();
    await deps.loadFromDexie();
    return result;
  }

  return {
    createRecurringRule,
    updateRecurringRule,
    duplicateRecurringRule,
    setRecurringRulesActive,
    toggleRecurringRuleActive,
    deleteRecurringRules,
    deleteRecurringRule,
    triggerRunDueRules,
  };
}
