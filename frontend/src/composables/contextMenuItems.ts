import type { Component } from 'vue';
import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  Copy,
  Eye,
  Pencil,
  Trash2,
  X,
} from 'lucide-vue-next';
import {
  buildTaxonomyMenuHeader,
  buildTaxonomyMenuItems,
} from '@/composables/contextMenuEntityItems';
import {
  buildRecurringMenuHeader,
  buildRecurringMenuItems,
} from '@/composables/contextMenuRecurringItems';
import type {
  ContextMenuState,
  SelectionScope,
  TaxonomyEntityKind,
} from '@/composables/useMultiSelection';
import type { SelectedTransactionsSummary } from '@/domain/analytics';
import { formatCentsToEUR } from '@/domain/money';
import type { BudgetProgressItem } from '@/stores/finance';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Budget, RecurringRule, Transaction } from '@/types/models';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon: Component;
  destructive?: boolean;
  dividerBefore?: boolean;
  action: () => void | Promise<void>;
}

export interface ContextMenuHeaderMeta {
  title: string;
  badge?: string;
  positive: boolean;
}

export function buildContextMenuHeader(deps: {
  menu: ContextMenuState;
  targetTx: Transaction | null;
  targetBudgetItem: BudgetProgressItem | null;
  targetRule: RecurringRule | null;
  selectionCount: number;
  txSummary: SelectedTransactionsSummary;
  recurringMonthlyCents: number;
  financeStore: ReturnType<typeof useFinanceStore>;
  uiStore: ReturnType<typeof useUiStore>;
}): ContextMenuHeaderMeta | null {
  const {
    menu,
    targetTx,
    targetBudgetItem,
    targetRule,
    selectionCount,
    txSummary,
    recurringMonthlyCents,
    financeStore,
    uiStore,
  } = deps;

  if (menu.scope === 'transactions') {
    if (menu.isBatch) {
      return {
        title: `${selectionCount} transazioni selezionate`,
        badge: formatCentsToEUR(txSummary.displayCents, txSummary.isPositive),
        positive: txSummary.isPositive,
      };
    }
    if (!targetTx) return null;
    const catName = financeStore.categoryById.get(targetTx.category)?.name;
    const title =
      targetTx.note.trim() ||
      (targetTx.type === 'transfer'
        ? 'Giroconto'
        : catName ?? (targetTx.type === 'income' ? 'Entrata' : 'Spesa'));
    let signedCents = targetTx.type === 'expense' ? -targetTx.amount : targetTx.amount;
    let positive = targetTx.type === 'income';
    if (targetTx.type === 'transfer' && uiStore.selectedAccountId !== 'all') {
      const scope = financeStore.selectedAccountScopeIds;
      const fromIn = scope.has(targetTx.account);
      const toIn = Boolean(targetTx.to_account && scope.has(targetTx.to_account));
      if (toIn && !fromIn) positive = true;
      else if (fromIn && !toIn) signedCents = -targetTx.amount;
    }
    return { title, badge: formatCentsToEUR(signedCents, positive), positive };
  }

  if (menu.scope === 'budgets') {
    if (menu.isBatch) return { title: `${selectionCount} budget selezionati`, positive: false };
    if (!targetBudgetItem) return null;
    return {
      title: targetBudgetItem.displayName,
      badge: formatCentsToEUR(targetBudgetItem.effectiveLimitCents),
      positive: false,
    };
  }

  if (menu.scope === 'recurring') {
    return buildRecurringMenuHeader({
      menu,
      targetRule,
      selectionCount,
      monthlyNetCents: recurringMonthlyCents,
      financeStore,
    });
  }

  return buildTaxonomyMenuHeader({ menu, selectionCount, financeStore });
}

export function buildContextMenuItems(deps: {
  menu: ContextMenuState;
  selectedIds: Set<string>;
  selectedBudgets: Budget[];
  selectedRules: RecurringRule[];
  selectedTaxonomyEntities: Array<{ id: string; archived?: boolean }>;
  targetBudgetItem: BudgetProgressItem | null;
  targetRule: RecurringRule | null;
  isItemSelected: (scope: SelectionScope, id: string) => boolean;
  toggleSelectItem: (scope: SelectionScope, id: string) => void;
  closeContextMenu: () => void;
  clearSelection: () => void;
  openTaxonomyEditor: (kind: TaxonomyEntityKind, entityId: string | null) => void;
  requestDeleteConfirmation: (scope: SelectionScope, ids: string[]) => void;
  financeStore: ReturnType<typeof useFinanceStore>;
  uiStore: ReturnType<typeof useUiStore>;
}): ContextMenuItem[] {
  const {
    menu, selectedIds, selectedBudgets, selectedRules, selectedTaxonomyEntities,
    targetBudgetItem, targetRule, isItemSelected, toggleSelectItem, closeContextMenu,
    clearSelection, openTaxonomyEditor, requestDeleteConfirmation, financeStore, uiStore,
  } = deps;

  if (menu.scope === 'transactions') {
    if (menu.isBatch) {
      const ids = Array.from(selectedIds);
      return [
        {
          id: 'batch-delete-tx',
          label: `Elimina ${ids.length} transazioni`,
          icon: Trash2,
          destructive: true,
          action: () => requestDeleteConfirmation('transactions', ids),
        },
        {
          id: 'clear-selection',
          label: 'Deseleziona tutto',
          icon: X,
          dividerBefore: true,
          action: () => clearSelection(),
        },
      ];
    }
    const txId = menu.targetId;
    const selected = isItemSelected('transactions', txId);
    return [
      { id: 'edit-tx', label: 'Modifica', icon: Pencil, action: () => { closeContextMenu(); uiStore.openEditTransaction(txId); } },
      { id: 'dup-tx', label: 'Duplica', icon: Copy, action: async () => { closeContextMenu(); await financeStore.duplicateTransaction(txId); } },
      { id: 'detail-tx', label: 'Dettagli movimento', icon: Eye, action: () => { closeContextMenu(); uiStore.openTransactionDetail(txId); } },
      { id: 'toggle-select-tx', label: selected ? 'Deseleziona' : 'Seleziona', icon: CheckSquare, action: () => { closeContextMenu(); toggleSelectItem('transactions', txId); } },
      { id: 'delete-tx', label: 'Elimina', icon: Trash2, destructive: true, dividerBefore: true, action: () => requestDeleteConfirmation('transactions', [txId]) },
    ];
  }

  if (menu.scope === 'budgets') {
    if (menu.isBatch) {
      const ids = Array.from(selectedIds);
      const activeCount = selectedBudgets.filter((b) => !b.archived).length;
      const archivedCount = selectedBudgets.filter((b) => Boolean(b.archived)).length;
      const items: ContextMenuItem[] = [];
      if (activeCount > 0) {
        items.push({ id: 'batch-archive-budgets', label: `Archivia ${activeCount} budget`, icon: Archive, action: async () => { await financeStore.setBudgetsArchived(ids, true); clearSelection(); } });
      }
      if (archivedCount > 0) {
        items.push({ id: 'batch-restore-budgets', label: `Ripristina ${archivedCount} budget`, icon: ArchiveRestore, action: async () => { await financeStore.setBudgetsArchived(ids, false); clearSelection(); } });
      }
      items.push({ id: 'batch-delete-budgets', label: `Elimina ${ids.length} budget`, icon: Trash2, destructive: true, dividerBefore: items.length > 0, action: () => requestDeleteConfirmation('budgets', ids) });
      items.push({ id: 'clear-selection', label: 'Deseleziona tutto', icon: X, dividerBefore: true, action: () => clearSelection() });
      return items;
    }
    const budgetId = menu.targetId;
    const isArchived = Boolean(targetBudgetItem?.budget.archived);
    const selected = isItemSelected('budgets', budgetId);
    return [
      { id: 'edit-budget', label: 'Modifica', icon: Pencil, action: () => { closeContextMenu(); uiStore.openBudgetModal(budgetId); } },
      { id: 'archive-budget', label: isArchived ? 'Ripristina' : 'Archivia', icon: isArchived ? ArchiveRestore : Archive, action: async () => { closeContextMenu(); await financeStore.toggleArchiveBudget(budgetId); } },
      { id: 'toggle-select-budget', label: selected ? 'Deseleziona' : 'Seleziona', icon: CheckSquare, action: () => { closeContextMenu(); toggleSelectItem('budgets', budgetId); } },
      { id: 'delete-budget', label: 'Elimina', icon: Trash2, destructive: true, dividerBefore: true, action: () => requestDeleteConfirmation('budgets', [budgetId]) },
    ];
  }

  if (menu.scope === 'recurring') {
    return buildRecurringMenuItems({
      menu, targetRule, selectedIds, selectedRules, isItemSelected, toggleSelectItem,
      closeContextMenu, clearSelection, requestDeleteConfirmation, financeStore, uiStore,
    });
  }

  return buildTaxonomyMenuItems({
    menu, selectedIds, selectedEntities: selectedTaxonomyEntities, isItemSelected,
    toggleSelectItem, closeContextMenu, clearSelection, openTaxonomyEditor,
    requestDeleteConfirmation, financeStore,
  });
}
