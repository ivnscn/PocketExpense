import { computed, ref } from 'vue';
import {
  computeSelectedTransactionsTotalPure,
  type AccountScope,
  type SelectedTransactionsSummary,
} from '@/domain/analytics';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Budget, Transaction } from '@/types/models';

export type SelectionScope = 'transactions' | 'budgets';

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

const selectionScope = ref<SelectionScope | null>(null);
const selectedIds = ref<Set<string>>(new Set());
const anchorId = ref<string | null>(null);
const contextMenu = ref<ContextMenuState | null>(null);
const confirmDeleteState = ref<ConfirmDeleteState | null>(null);
const isDeletingBatch = ref(false);

export function useMultiSelection() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();

  const selectionCount = computed(() => selectedIds.value.size);
  const hasSelection = computed(() => selectedIds.value.size > 0);

  const selectedTransactions = computed<Transaction[]>(() =>
    selectionScope.value === 'transactions'
      ? financeStore.transactions.filter((t) => selectedIds.value.has(t.id))
      : [],
  );

  const effectiveAccountScope = computed<AccountScope>(() =>
    uiStore.selectedAccountId === 'all' ? 'all' : financeStore.selectedAccountScopeIds,
  );

  const selectedTransactionsSummary = computed<SelectedTransactionsSummary>(() =>
    computeSelectedTransactionsTotalPure(selectedTransactions.value, effectiveAccountScope.value),
  );

  const selectedBudgets = computed<Budget[]>(() =>
    selectionScope.value === 'budgets'
      ? financeStore.budgets.filter((b) => selectedIds.value.has(b.id))
      : [],
  );

  function isItemSelected(scope: SelectionScope, id: string): boolean {
    return selectionScope.value === scope && selectedIds.value.has(id);
  }

  function isContextTarget(scope: SelectionScope, id: string): boolean {
    return Boolean(
      contextMenu.value?.open &&
        contextMenu.value.scope === scope &&
        contextMenu.value.targetId === id,
    );
  }

  function isItemHighlighted(scope: SelectionScope, id: string): boolean {
    return isItemSelected(scope, id) || isContextTarget(scope, id);
  }

  function toggleSelectItem(scope: SelectionScope, id: string): void {
    const next =
      selectionScope.value === scope ? new Set(selectedIds.value) : new Set<string>();
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    selectedIds.value = next;
    selectionScope.value = next.size > 0 ? scope : null;
    anchorId.value = next.size > 0 ? id : null;
  }

  function selectRange(
    scope: SelectionScope,
    targetId: string,
    orderedIds: ReadonlyArray<string>,
    additive = false,
  ): void {
    if (typeof window !== 'undefined') {
      window.getSelection()?.removeAllRanges();
    }

    const targetIdx = orderedIds.indexOf(targetId);
    if (targetIdx === -1) {
      toggleSelectItem(scope, targetId);
      return;
    }

    const anchorIdx =
      selectionScope.value === scope && anchorId.value ? orderedIds.indexOf(anchorId.value) : -1;
    const startIdx = anchorIdx >= 0 ? Math.min(anchorIdx, targetIdx) : 0;
    const endIdx = anchorIdx >= 0 ? Math.max(anchorIdx, targetIdx) : targetIdx;

    const next = new Set<string>(additive && selectionScope.value === scope ? selectedIds.value : []);
    for (const id of orderedIds.slice(startIdx, endIdx + 1)) {
      next.add(id);
    }

    selectionScope.value = next.size > 0 ? scope : null;
    selectedIds.value = next;
    if (!anchorId.value || anchorIdx === -1) {
      anchorId.value = orderedIds[startIdx] ?? targetId;
    }
  }

  function closeContextMenu(): void {
    contextMenu.value = null;
  }

  function clearSelection(): void {
    selectedIds.value = new Set();
    selectionScope.value = null;
    anchorId.value = null;
    contextMenu.value = null;
  }

  function handleItemClick(
    scope: SelectionScope,
    id: string,
    event: MouseEvent,
    orderedIds: ReadonlyArray<string>,
    onNormalClick: () => void,
  ): void {
    closeContextMenu();

    if (event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      selectRange(scope, id, orderedIds, event.metaKey || event.ctrlKey);
      return;
    }

    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      event.stopPropagation();
      toggleSelectItem(scope, id);
      return;
    }

    if (hasSelection.value) {
      clearSelection();
    }
    anchorId.value = id;
    onNormalClick();
  }

  function handleItemContextMenu(scope: SelectionScope, id: string, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (selectionScope.value === scope && selectedIds.value.has(id) && selectedIds.value.size >= 2) {
      contextMenu.value = {
        open: true,
        scope,
        targetId: id,
        isBatch: true,
        x: event.clientX,
        y: event.clientY,
      };
      return;
    }

    if (!(selectionScope.value === scope && selectedIds.value.has(id) && selectedIds.value.size === 1)) {
      selectedIds.value = new Set();
      selectionScope.value = null;
      anchorId.value = id;
    }

    contextMenu.value = {
      open: true,
      scope,
      targetId: id,
      isBatch: false,
      x: event.clientX,
      y: event.clientY,
    };
  }

  function requestDeleteConfirmation(scope: SelectionScope, ids: string[]): void {
    closeContextMenu();
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return;
    confirmDeleteState.value = { scope, ids: unique };
  }

  function cancelDeleteConfirmation(): void {
    if (isDeletingBatch.value) return;
    confirmDeleteState.value = null;
  }

  async function executeConfirmedDelete(): Promise<void> {
    const state = confirmDeleteState.value;
    if (!state || isDeletingBatch.value) return;

    isDeletingBatch.value = true;
    try {
      if (state.scope === 'transactions') {
        await financeStore.softDeleteTransactions(state.ids);
      } else {
        await financeStore.deleteBudgets(state.ids);
      }
      confirmDeleteState.value = null;
      clearSelection();
    } finally {
      isDeletingBatch.value = false;
    }
  }

  return {
    selectionScope,
    selectedIds,
    anchorId,
    contextMenu,
    confirmDeleteState,
    isDeletingBatch,
    selectionCount,
    hasSelection,
    selectedTransactions,
    selectedTransactionsSummary,
    selectedBudgets,
    isItemSelected,
    isContextTarget,
    isItemHighlighted,
    toggleSelectItem,
    selectRange,
    handleItemClick,
    handleItemContextMenu,
    closeContextMenu,
    clearSelection,
    requestDeleteConfirmation,
    cancelDeleteConfirmation,
    executeConfirmedDelete,
  };
}
