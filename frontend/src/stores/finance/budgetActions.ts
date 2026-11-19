import type { Ref } from 'vue';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import type { Budget, BudgetPeriod, BudgetScopeType } from '@/types/models';
import { generatePbId } from '@/utils/id';

export function createBudgetActions(deps: {
  budgets: Ref<Budget[]>;
  loadFromDexie: () => Promise<void>;
}) {
  async function upsertBudget(input: {
    id?: string;
    name?: string;
    icon?: string;
    color?: string;
    scopeType?: BudgetScopeType;
    category?: string;
    categoryIds?: string[];
    expenseType?: string;
    amountLimitCents: number;
    period: BudgetPeriod;
    startDate?: string;
    endDate?: string;
    rolloverUnused?: boolean;
  }): Promise<Budget> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const safeLimit = Math.trunc(input.amountLimitCents);
    if (safeLimit < 1) throw new Error('Limite budget non valido');

    const scopeType: BudgetScopeType = input.scopeType || 'single_category';
    const cleanCatIds =
      scopeType === 'multi_category'
        ? Array.from(new Set((input.categoryIds ?? []).filter(Boolean)))
        : scopeType === 'single_category' && input.category
          ? [input.category]
          : [];
    const primaryCategory = scopeType === 'expense_type' ? '' : (cleanCatIds[0] || input.category || '');
    const expenseTypeId = scopeType === 'expense_type' ? (input.expenseType || '') : '';
    const startDate = input.period === 'custom_range' ? (input.startDate || '') : '';
    const endDate = input.period === 'custom_range' ? (input.endDate || '') : '';
    const rolloverUnused = Boolean(input.rolloverUnused);

    const existing = input.id ? deps.budgets.value.find((b) => b.id === input.id) : undefined;
    const nowIso = new Date().toISOString();

    const sharedFields = {
      name: (input.name ?? '').trim().slice(0, 80),
      icon: input.icon ?? existing?.icon ?? '',
      color: input.color ?? existing?.color ?? '',
      scope_type: scopeType,
      category: primaryCategory,
      category_ids: cleanCatIds,
      expense_type: expenseTypeId,
      amount_limit: safeLimit,
      period: input.period,
      start_date: startDate,
      end_date: endDate,
      rollover_unused: rolloverUnused,
    };

    if (existing) {
      const updated: Budget = { ...existing, ...sharedFields, updated: nowIso };
      await db.budgets.put(updated);
      await syncEngine.enqueueMutation({
        id: existing.id,
        collection: 'budgets',
        operation: 'update',
        payload: sharedFields,
      });
      await deps.loadFromDexie();
      return updated;
    }

    const id = generatePbId();
    const nextOrder = deps.budgets.value.reduce((max, b) => Math.max(max, b.sort_order ?? 0), 0) + 1;
    const budget: Budget = {
      id,
      user: uid,
      ...sharedFields,
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };
    await db.budgets.put(budget);
    await syncEngine.enqueueMutation({
      id,
      collection: 'budgets',
      operation: 'create',
      payload: { id: budget.id, user: budget.user, ...sharedFields, sort_order: nextOrder, archived: false },
    });
    await deps.loadFromDexie();
    return budget;
  }

  async function reorderBudgets(orderedIds: string[]): Promise<void> {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < orderedIds.length; i += 1) {
      const budgetId = orderedIds[i];
      if (!budgetId) continue;
      const existing = await db.budgets.get(budgetId);
      const nextOrder = i + 1;
      if (!existing || existing.sort_order === nextOrder) continue;
      await db.budgets.put({ ...existing, sort_order: nextOrder, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: budgetId,
        collection: 'budgets',
        operation: 'update',
        payload: { sort_order: nextOrder },
      });
    }
    await deps.loadFromDexie();
  }

  async function setBudgetsArchived(ids: string[], archived: boolean): Promise<number> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;

    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const budgetId of uniqueIds) {
      const existing = await db.budgets.get(budgetId);
      if (!existing || Boolean(existing.archived) === archived) continue;
      await db.budgets.put({ ...existing, archived, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: budgetId,
        collection: 'budgets',
        operation: 'update',
        payload: { archived },
      });
      updatedCount += 1;
    }

    if (updatedCount > 0) await deps.loadFromDexie();
    return updatedCount;
  }

  async function toggleArchiveBudget(id: string): Promise<void> {
    const existing = await db.budgets.get(id);
    if (!existing) return;
    await setBudgetsArchived([id], !existing.archived);
  }

  async function deleteBudgets(ids: string[]): Promise<number> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;

    let deletedCount = 0;
    for (const budgetId of uniqueIds) {
      if (!(await db.budgets.get(budgetId))) continue;
      await db.budgets.delete(budgetId);
      await syncEngine.enqueueMutation({
        id: budgetId,
        collection: 'budgets',
        operation: 'delete',
        payload: {},
      });
      deletedCount += 1;
    }

    if (deletedCount > 0) await deps.loadFromDexie();
    return deletedCount;
  }

  async function deleteBudget(id: string): Promise<void> {
    await deleteBudgets([id]);
  }

  return {
    upsertBudget,
    reorderBudgets,
    setBudgetsArchived,
    toggleArchiveBudget,
    deleteBudgets,
    deleteBudget,
  };
}
