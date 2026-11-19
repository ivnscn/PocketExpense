import type { Ref } from 'vue';
import type { UsageStats } from '@/composables/useAnalyticsMetrics';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import {
  reorderEntityList,
  setEntitiesArchived,
  toggleArchiveEntity,
} from '@/stores/finance/accountTypeActions';
import type {
  Budget,
  CategoryType,
  CustomTransactionType,
  RecurringRule,
  Transaction,
} from '@/types/models';
import { generatePbId } from '@/utils/id';

export function createTransactionTypeActions(deps: {
  transactionTypes: Ref<CustomTransactionType[]>;
  transactions: Ref<Transaction[]>;
  recurringRules: Ref<RecurringRule[]>;
  budgets: Ref<Budget[]>;
  selectedExpenseTypeId: Ref<string>;
  loadFromDexie: () => Promise<void>;
}) {
  async function createTransactionType(input: {
    name: string;
    appliesTo: CategoryType;
    icon: string;
    color: string;
  }): Promise<CustomTransactionType> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');
    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder =
      deps.transactionTypes.value.reduce((max, t) => Math.max(max, t.sort_order ?? 0), 0) + 1;
    const record: CustomTransactionType = {
      id,
      user: uid,
      code: 'custom',
      name: input.name.trim().slice(0, 60),
      applies_to: input.appliesTo,
      icon: input.icon || 'tag',
      color: input.color || '#0066FF',
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };
    await db.transaction_types.put(record);
    await syncEngine.enqueueMutation({
      id,
      collection: 'transaction_types',
      operation: 'create',
      payload: {
        id: record.id,
        user: record.user,
        code: record.code,
        name: record.name,
        applies_to: record.applies_to,
        icon: record.icon,
        color: record.color,
        sort_order: record.sort_order,
        archived: false,
      },
    });
    await deps.loadFromDexie();
    return record;
  }

  async function updateTransactionType(
    id: string,
    input: { name: string; appliesTo: CategoryType; icon: string; color: string },
  ): Promise<CustomTransactionType | null> {
    const existing = await db.transaction_types.get(id);
    if (!existing) return null;
    const updated: CustomTransactionType = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      applies_to: input.appliesTo,
      icon: input.icon || existing.icon || 'tag',
      color: input.color || existing.color || '#0066FF',
      updated: new Date().toISOString(),
    };
    await db.transaction_types.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'transaction_types',
      operation: 'update',
      payload: {
        code: updated.code,
        name: updated.name,
        applies_to: updated.applies_to,
        icon: updated.icon,
        color: updated.color,
      },
    });
    await deps.loadFromDexie();
    return updated;
  }

  const setTransactionTypesArchived = (ids: string[], archived: boolean) =>
    setEntitiesArchived(db.transaction_types, 'transaction_types', ids, archived, deps.loadFromDexie);
  const toggleArchiveTransactionType = (id: string) =>
    toggleArchiveEntity(db.transaction_types, 'transaction_types', id, deps.loadFromDexie);
  const reorderTransactionTypes = (orderedIds: string[]) =>
    reorderEntityList(db.transaction_types, 'transaction_types', orderedIds, deps.loadFromDexie);

  function getTransactionTypeUsageStats(typeId: string): UsageStats {
    const transactionsCount = deps.transactions.value.filter(
      (t) => !t.deleted_at && (t.expense_type === typeId || (t.tags?.includes(typeId) ?? false)),
    ).length;
    const recurringRulesCount = deps.recurringRules.value.filter((r) => r.expense_type === typeId).length;
    const budgetsCount = deps.budgets.value.filter(
      (b) => b.scope_type === 'expense_type' && b.expense_type === typeId,
    ).length;
    return {
      transactionsCount,
      recurringRulesCount,
      budgetsCount,
      accountsCount: 0,
      totalCount: transactionsCount + recurringRulesCount + budgetsCount,
    };
  }

  async function reassignTransactionTypeRefs(id: string, targetTypeId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    for (const tx of await db.transactions.toArray()) {
      const matchesPrimary = tx.expense_type === id;
      const matchesTag = tx.tags?.includes(id) ?? false;
      if (!matchesPrimary && !matchesTag) continue;
      const nextExpenseType = matchesPrimary ? targetTypeId : tx.expense_type;
      const nextTags = Array.from(new Set((tx.tags ?? []).map((t) => (t === id ? targetTypeId : t))));
      const updatedTx: Transaction = { ...tx, expense_type: nextExpenseType, tags: nextTags, updated: nowIso };
      await db.transactions.put(updatedTx);
      await syncEngine.enqueueMutation({
        id: tx.id,
        collection: 'transactions',
        operation: 'update',
        payload: {
          amount: updatedTx.amount,
          note: updatedTx.note,
          foreign_amount_cents: updatedTx.foreign_amount_cents ?? 0,
          foreign_currency: updatedTx.foreign_currency ?? '',
          expense_type: nextExpenseType ?? '',
          tags: nextTags,
        },
      });
    }
    for (const rule of await db.recurring_rules.where('expense_type').equals(id).toArray()) {
      const updatedRule: RecurringRule = { ...rule, expense_type: targetTypeId, updated: nowIso };
      await db.recurring_rules.put(updatedRule);
      await syncEngine.enqueueMutation({
        id: rule.id,
        collection: 'recurring_rules',
        operation: 'update',
        payload: {
          name: updatedRule.name,
          original_amount: updatedRule.original_amount,
          note: updatedRule.note,
          expense_type: targetTypeId,
        },
      });
    }
    for (const budget of await db.budgets.where('expense_type').equals(id).toArray()) {
      const updatedBudget: Budget = { ...budget, expense_type: targetTypeId, updated: nowIso };
      await db.budgets.put(updatedBudget);
      await syncEngine.enqueueMutation({
        id: budget.id,
        collection: 'budgets',
        operation: 'update',
        payload: {
          name: updatedBudget.name ?? '',
          amount_limit: updatedBudget.amount_limit,
          scope_type: updatedBudget.scope_type ?? 'expense_type',
          category_ids: updatedBudget.category_ids ?? [],
          expense_type: targetTypeId,
          start_date: updatedBudget.start_date ?? '',
          end_date: updatedBudget.end_date ?? '',
          rollover_unused: Boolean(updatedBudget.rollover_unused),
          icon: updatedBudget.icon ?? '',
          color: updatedBudget.color ?? '',
        },
      });
    }
  }

  async function deleteTransactionType(id: string, reassignToTypeId?: string): Promise<void> {
    if (!(await db.transaction_types.get(id))) return;
    if (getTransactionTypeUsageStats(id).totalCount > 0 && !reassignToTypeId) {
      throw new Error(
        'Impossibile eliminare: questo tipo di spesa è collegato a movimenti, ricorrenze o budget.',
      );
    }
    if (reassignToTypeId) await reassignTransactionTypeRefs(id, reassignToTypeId);
    if (deps.selectedExpenseTypeId.value === id) deps.selectedExpenseTypeId.value = 'all';
    await db.transaction_types.delete(id);
    await syncEngine.enqueueMutation({ id, collection: 'transaction_types', operation: 'delete', payload: {} });
    await deps.loadFromDexie();
  }

  return {
    createTransactionType,
    updateTransactionType,
    setTransactionTypesArchived,
    toggleArchiveTransactionType,
    reorderTransactionTypes,
    getTransactionTypeUsageStats,
    deleteTransactionType,
  };
}
