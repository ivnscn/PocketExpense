import type { Ref } from 'vue';
import type { UsageStats } from '@/composables/useAnalyticsMetrics';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import type {
  Budget,
  Category,
  CategoryType,
  RecurringRule,
  Transaction,
} from '@/types/models';
import { generatePbId } from '@/utils/id';

export function createCategoryActions(deps: {
  categories: Ref<Category[]>;
  transactions: Ref<Transaction[]>;
  recurringRules: Ref<RecurringRule[]>;
  budgets: Ref<Budget[]>;
  loadFromDexie: () => Promise<void>;
}) {
  async function createCategory(input: {
    name: string;
    type: CategoryType;
    icon: string;
    color: string;
    parent?: string;
  }): Promise<Category> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder = deps.categories.value.reduce((max, c) => Math.max(max, c.sort_order ?? 0), 0) + 1;

    const category: Category = {
      id,
      user: uid,
      name: input.name.trim().slice(0, 60),
      type: input.type,
      icon: input.icon || 'tag',
      color: input.color || '#0066FF',
      parent: input.parent || '',
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };

    await db.categories.put(category);
    await syncEngine.enqueueMutation({
      id,
      collection: 'categories',
      operation: 'create',
      payload: {
        id: category.id,
        user: category.user,
        name: category.name,
        type: category.type,
        icon: category.icon,
        color: category.color,
        parent: category.parent ?? '',
        sort_order: category.sort_order ?? nextOrder,
        archived: false,
      },
    });
    await deps.loadFromDexie();
    return category;
  }

  async function updateCategory(
    id: string,
    input: { name: string; type: CategoryType; icon: string; color: string; parent?: string },
  ): Promise<Category | null> {
    const existing = await db.categories.get(id);
    if (!existing) return null;

    const updated: Category = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      type: input.type,
      icon: input.icon || existing.icon || 'tag',
      color: input.color || existing.color || '#0066FF',
      parent: input.parent ?? existing.parent ?? '',
      updated: new Date().toISOString(),
    };

    await db.categories.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'categories',
      operation: 'update',
      payload: {
        name: updated.name,
        type: updated.type,
        icon: updated.icon,
        color: updated.color,
        parent: updated.parent ?? '',
      },
    });
    await deps.loadFromDexie();
    return updated;
  }

  async function toggleArchiveCategory(id: string): Promise<void> {
    const existing = await db.categories.get(id);
    if (!existing) return;

    const nextArchived = !existing.archived;
    await db.categories.put({ ...existing, archived: nextArchived, updated: new Date().toISOString() });
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'categories',
      operation: 'update',
      payload: { archived: nextArchived },
    });
    await deps.loadFromDexie();
  }

  async function reorderCategories(orderedIds: string[]): Promise<void> {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < orderedIds.length; i += 1) {
      const catId = orderedIds[i];
      if (!catId) continue;
      const existing = await db.categories.get(catId);
      const nextOrder = i + 1;
      if (!existing || existing.sort_order === nextOrder) continue;
      await db.categories.put({ ...existing, sort_order: nextOrder, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: catId,
        collection: 'categories',
        operation: 'update',
        payload: { sort_order: nextOrder },
      });
    }
    await deps.loadFromDexie();
  }

  function getCategoryUsageStats(categoryId: string): UsageStats {
    const transactionsCount = deps.transactions.value.filter(
      (t) => !t.deleted_at && t.category === categoryId,
    ).length;
    const recurringRulesCount = deps.recurringRules.value.filter((r) => r.category === categoryId).length;
    const budgetsCount = deps.budgets.value.filter(
      (b) => b.category === categoryId || (b.category_ids?.includes(categoryId) ?? false),
    ).length;
    return {
      transactionsCount,
      recurringRulesCount,
      budgetsCount,
      accountsCount: 0,
      totalCount: transactionsCount + recurringRulesCount + budgetsCount,
    };
  }

  async function reassignCategoryReferences(id: string, targetCategoryId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    for (const tx of await db.transactions.where('category').equals(id).toArray()) {
      const updatedTx: Transaction = { ...tx, category: targetCategoryId, updated: nowIso };
      await db.transactions.put(updatedTx);
      await syncEngine.enqueueMutation({
        id: tx.id,
        collection: 'transactions',
        operation: 'update',
        payload: {
          category: targetCategoryId,
          amount: updatedTx.amount,
          note: updatedTx.note,
          foreign_amount_cents: updatedTx.foreign_amount_cents ?? 0,
          foreign_currency: updatedTx.foreign_currency ?? '',
          expense_type: updatedTx.expense_type ?? '',
          tags: updatedTx.tags ?? [],
        },
      });
    }

    for (const rule of await db.recurring_rules.where('category').equals(id).toArray()) {
      await db.recurring_rules.put({ ...rule, category: targetCategoryId, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: rule.id,
        collection: 'recurring_rules',
        operation: 'update',
        payload: { category: targetCategoryId },
      });
    }

    for (const budget of await db.budgets.toArray()) {
      const matchesPrimary = budget.category === id;
      const matchesMulti = budget.category_ids?.includes(id) ?? false;
      if (!matchesPrimary && !matchesMulti) continue;

      const nextCatIds = Array.from(
        new Set((budget.category_ids ?? []).map((cid) => (cid === id ? targetCategoryId : cid))),
      );
      const nextPrimary = matchesPrimary ? targetCategoryId : budget.category;
      const updatedBudget: Budget = { ...budget, category: nextPrimary, category_ids: nextCatIds, updated: nowIso };
      await db.budgets.put(updatedBudget);
      await syncEngine.enqueueMutation({
        id: budget.id,
        collection: 'budgets',
        operation: 'update',
        payload: {
          name: updatedBudget.name ?? '',
          category: nextPrimary,
          category_ids: nextCatIds,
          amount_limit: updatedBudget.amount_limit,
          scope_type: updatedBudget.scope_type ?? 'single_category',
          expense_type: updatedBudget.expense_type ?? '',
          start_date: updatedBudget.start_date ?? '',
          end_date: updatedBudget.end_date ?? '',
          rollover_unused: Boolean(updatedBudget.rollover_unused),
          icon: updatedBudget.icon ?? '',
          color: updatedBudget.color ?? '',
        },
      });
    }
  }

  async function deleteCategory(id: string, reassignToCategoryId?: string): Promise<void> {
    if (!(await db.categories.get(id))) return;
    if (getCategoryUsageStats(id).totalCount > 0 && !reassignToCategoryId) {
      throw new Error(
        'Impossibile eliminare: questa categoria è collegata a movimenti, ricorrenze o budget attivi.',
      );
    }
    if (reassignToCategoryId) {
      await reassignCategoryReferences(id, reassignToCategoryId);
    }
    await db.categories.delete(id);
    await syncEngine.enqueueMutation({ id, collection: 'categories', operation: 'delete', payload: {} });
    await deps.loadFromDexie();
  }

  return {
    createCategory,
    updateCategory,
    toggleArchiveCategory,
    reorderCategories,
    getCategoryUsageStats,
    deleteCategory,
  };
}
