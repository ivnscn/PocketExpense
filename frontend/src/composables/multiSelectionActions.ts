import type { UsageStats } from '@/composables/useAnalyticsMetrics';
import { useFinanceStore } from '@/stores/finance';

export type TaxonomyEntityKind = 'category' | 'account_type' | 'transaction_type';

export type SelectionScope =
  | 'transactions'
  | 'budgets'
  | 'recurring'
  | 'categories'
  | 'account_types'
  | 'transaction_types';

export interface ContextMenuState {
  open: boolean;
  scope: SelectionScope;
  targetId: string;
  isBatch: boolean;
  x: number;
  y: number;
}

export interface ConfirmDeleteState {
  scope: SelectionScope;
  ids: string[];
}

export interface TaxonomyEditorState {
  open: boolean;
  kind: TaxonomyEntityKind;
  entityId: string | null;
}

export interface DeleteGuardState {
  kind: TaxonomyEntityKind;
  id: string;
  name: string;
  usage: UsageStats;
}

export function resolveSingleTaxonomyDeleteGuard(
  scope: SelectionScope,
  id: string,
  financeStore: ReturnType<typeof useFinanceStore>,
): DeleteGuardState | null {
  if (scope === 'categories') {
    const usage = financeStore.getCategoryUsageStats(id);
    if (usage.totalCount > 0) {
      return {
        kind: 'category',
        id,
        name: financeStore.categoryById.get(id)?.name ?? 'Categoria',
        usage,
      };
    }
  } else if (scope === 'account_types') {
    const usage = financeStore.getAccountTypeUsageStats(id);
    if (usage.totalCount > 0) {
      return {
        kind: 'account_type',
        id,
        name: financeStore.accountTypeById.get(id)?.name ?? 'Tipo di conto',
        usage,
      };
    }
  } else if (scope === 'transaction_types') {
    const usage = financeStore.getTransactionTypeUsageStats(id);
    if (usage.totalCount > 0) {
      return {
        kind: 'transaction_type',
        id,
        name: financeStore.transactionTypeById.get(id)?.name ?? 'Tipo di spesa',
        usage,
      };
    }
  }
  return null;
}

export async function deleteOrArchiveTaxonomyBatch(
  scope: 'categories' | 'account_types' | 'transaction_types',
  ids: string[],
  financeStore: ReturnType<typeof useFinanceStore>,
): Promise<void> {
  const toArchive: string[] = [];
  for (const id of ids) {
    if (scope === 'categories') {
      if (financeStore.getCategoryUsageStats(id).totalCount === 0) await financeStore.deleteCategory(id);
      else toArchive.push(id);
    } else if (scope === 'account_types') {
      if (financeStore.getAccountTypeUsageStats(id).totalCount === 0) await financeStore.deleteAccountType(id);
      else toArchive.push(id);
    } else if (financeStore.getTransactionTypeUsageStats(id).totalCount === 0) {
      await financeStore.deleteTransactionType(id);
    } else {
      toArchive.push(id);
    }
  }
  if (toArchive.length === 0) return;
  if (scope === 'categories') await financeStore.setCategoriesArchived(toArchive, true);
  else if (scope === 'account_types') await financeStore.setAccountTypesArchived(toArchive, true);
  else await financeStore.setTransactionTypesArchived(toArchive, true);
}

export async function performConfirmedMultiDelete(
  scope: SelectionScope,
  ids: string[],
  financeStore: ReturnType<typeof useFinanceStore>,
): Promise<void> {
  if (scope === 'transactions') await financeStore.softDeleteTransactions(ids);
  else if (scope === 'budgets') await financeStore.deleteBudgets(ids);
  else if (scope === 'recurring') await financeStore.deleteRecurringRules(ids);
  else await deleteOrArchiveTaxonomyBatch(scope, ids, financeStore);
}
