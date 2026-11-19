import { computed, ref } from 'vue';
import {
  performConfirmedMultiDelete,
  resolveSingleTaxonomyDeleteGuard,
  type ConfirmDeleteState,
  type ContextMenuState,
  type DeleteGuardState,
  type SelectionScope,
  type TaxonomyEditorState,
  type TaxonomyEntityKind,
} from '@/composables/multiSelectionActions';
import { createTouchLongPressController } from '@/composables/useTouchLongPress';
import { computeSelectedTransactionsTotalPure, type AccountScope } from '@/domain/analytics';
import { normalizeMonthlyCents } from '@/domain/recurrence';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

export type {
  ConfirmDeleteState,
  ContextMenuState,
  DeleteGuardState,
  SelectionScope,
  TaxonomyEditorState,
  TaxonomyEntityKind,
};

const selectionScope = ref<SelectionScope | null>(null);
const selectedIds = ref<Set<string>>(new Set());
const anchorId = ref<string | null>(null);
const contextMenu = ref<ContextMenuState | null>(null);
const confirmDeleteState = ref<ConfirmDeleteState | null>(null);
const isDeletingBatch = ref(false);
const deleteGuardState = ref<DeleteGuardState | null>(null);
const taxonomyEditorState = ref<TaxonomyEditorState>({
  open: false,
  kind: 'category',
  entityId: null,
});

function openContextMenuAt(scope: SelectionScope, id: string, x: number, y: number): void {
  if (selectionScope.value === scope && selectedIds.value.has(id) && selectedIds.value.size >= 2) {
    contextMenu.value = { open: true, scope, targetId: id, isBatch: true, x, y };
    return;
  }
  if (!(selectionScope.value === scope && selectedIds.value.has(id) && selectedIds.value.size === 1)) {
    selectedIds.value = new Set();
    selectionScope.value = null;
    anchorId.value = id;
  }
  contextMenu.value = { open: true, scope, targetId: id, isBatch: false, x, y };
}

const touchLongPress = createTouchLongPressController(openContextMenuAt);

export function useMultiSelection() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();

  const selectionCount = computed(() => selectedIds.value.size);
  const hasSelection = computed(() => selectedIds.value.size > 0);
  const pickSelected = <T extends { id: string }>(scope: SelectionScope, items: T[]): T[] =>
    selectionScope.value === scope ? items.filter((item) => selectedIds.value.has(item.id)) : [];

  const selectedTransactions = computed(() => pickSelected('transactions', financeStore.transactions));
  const selectedBudgets = computed(() => pickSelected('budgets', financeStore.budgets));
  const selectedRecurringRules = computed(() => pickSelected('recurring', financeStore.recurringRules));
  const selectedCategories = computed(() => pickSelected('categories', financeStore.categories));
  const selectedAccountTypes = computed(() => pickSelected('account_types', financeStore.accountTypes));
  const selectedTransactionTypes = computed(() =>
    pickSelected('transaction_types', financeStore.transactionTypes),
  );

  const effectiveAccountScope = computed<AccountScope>(() =>
    uiStore.selectedAccountId === 'all' ? 'all' : financeStore.selectedAccountScopeIds,
  );
  const selectedTransactionsSummary = computed(() =>
    computeSelectedTransactionsTotalPure(selectedTransactions.value, effectiveAccountScope.value),
  );
  const selectedRecurringMonthlyCents = computed(() =>
    selectedRecurringRules.value.reduce((sum, rule) => {
      const monthly = normalizeMonthlyCents(financeStore.getRuleAccountCents(rule), rule.frequency);
      return sum + (rule.type === 'income' ? monthly : -monthly);
    }, 0),
  );

  const isItemSelected = (scope: SelectionScope, id: string): boolean =>
    selectionScope.value === scope && selectedIds.value.has(id);
  const isContextTarget = (scope: SelectionScope, id: string): boolean =>
    Boolean(
      contextMenu.value?.open &&
        contextMenu.value.scope === scope &&
        contextMenu.value.targetId === id,
    );
  const isItemHighlighted = (scope: SelectionScope, id: string): boolean =>
    isItemSelected(scope, id) || isContextTarget(scope, id);

  function toggleSelectItem(scope: SelectionScope, id: string): void {
    const next = selectionScope.value === scope ? new Set(selectedIds.value) : new Set<string>();
    if (next.has(id)) next.delete(id);
    else next.add(id);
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
    if (typeof window !== 'undefined') window.getSelection()?.removeAllRanges();
    const targetIdx = orderedIds.indexOf(targetId);
    if (targetIdx === -1) { toggleSelectItem(scope, targetId); return; }

    const anchorIdx =
      selectionScope.value === scope && anchorId.value ? orderedIds.indexOf(anchorId.value) : -1;
    const startIdx = anchorIdx >= 0 ? Math.min(anchorIdx, targetIdx) : 0;
    const endIdx = anchorIdx >= 0 ? Math.max(anchorIdx, targetIdx) : targetIdx;
    const next = new Set<string>(additive && selectionScope.value === scope ? selectedIds.value : []);
    for (const id of orderedIds.slice(startIdx, endIdx + 1)) next.add(id);

    selectionScope.value = next.size > 0 ? scope : null;
    selectedIds.value = next;
    if (!anchorId.value || anchorIdx === -1) anchorId.value = orderedIds[startIdx] ?? targetId;
  }

  const closeContextMenu = (): void => { contextMenu.value = null; };
  function clearSelection(): void {
    selectedIds.value = new Set();
    selectionScope.value = null;
    anchorId.value = null;
    contextMenu.value = null;
  }

  const handleItemPointerDown = (scope: SelectionScope, id: string, event: PointerEvent): void =>
    touchLongPress.handlePointerDown(scope, id, event);

  function handleItemClick(
    scope: SelectionScope,
    id: string,
    event: MouseEvent,
    orderedIds: ReadonlyArray<string>,
    onNormalClick: () => void,
  ): void {
    if (touchLongPress.shouldSuppressClick()) {
      event.preventDefault(); event.stopPropagation();
      return;
    }
    closeContextMenu();
    if (event.shiftKey) {
      event.preventDefault(); event.stopPropagation();
      selectRange(scope, id, orderedIds, event.metaKey || event.ctrlKey);
      return;
    }
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault(); event.stopPropagation();
      toggleSelectItem(scope, id);
      return;
    }
    if (hasSelection.value && selectionScope.value === scope && touchLongPress.isTouchClick(event)) {
      event.preventDefault(); event.stopPropagation();
      toggleSelectItem(scope, id);
      return;
    }
    if (hasSelection.value) clearSelection();
    anchorId.value = id;
    onNormalClick();
  }

  function handleItemContextMenu(scope: SelectionScope, id: string, event: MouseEvent): void {
    touchLongPress.cancel(true);
    event.preventDefault();
    event.stopPropagation();
    openContextMenuAt(scope, id, event.clientX, event.clientY);
  }

  const openTaxonomyEditor = (kind: TaxonomyEntityKind, entityId: string | null): void => {
    taxonomyEditorState.value = { open: true, kind, entityId };
  };
  const closeTaxonomyEditor = (): void => {
    taxonomyEditorState.value = { ...taxonomyEditorState.value, open: false, entityId: null };
  };
  const closeDeleteGuard = (): void => { deleteGuardState.value = null; };

  function requestDeleteConfirmation(scope: SelectionScope, ids: string[]): void {
    closeContextMenu();
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return;
    if (unique.length === 1) {
      const guard = resolveSingleTaxonomyDeleteGuard(scope, unique[0]!, financeStore);
      if (guard) { deleteGuardState.value = guard; return; }
    }
    confirmDeleteState.value = { scope, ids: unique };
  }

  const cancelDeleteConfirmation = (): void => {
    if (!isDeletingBatch.value) confirmDeleteState.value = null;
  };

  async function executeConfirmedDelete(): Promise<void> {
    const state = confirmDeleteState.value;
    if (!state || isDeletingBatch.value) return;
    isDeletingBatch.value = true;
    try {
      await performConfirmedMultiDelete(state.scope, state.ids, financeStore);
      confirmDeleteState.value = null;
      clearSelection();
    } finally {
      isDeletingBatch.value = false;
    }
  }

  return {
    selectionScope, selectedIds, anchorId, contextMenu, confirmDeleteState, isDeletingBatch,
    deleteGuardState, taxonomyEditorState, selectionCount, hasSelection,
    selectedTransactions, selectedTransactionsSummary, selectedBudgets,
    selectedRecurringRules, selectedRecurringMonthlyCents,
    selectedCategories, selectedAccountTypes, selectedTransactionTypes,
    isItemSelected, isContextTarget, isItemHighlighted,
    toggleSelectItem, selectRange, handleItemPointerDown, handleItemClick, handleItemContextMenu,
    closeContextMenu, clearSelection, openTaxonomyEditor, closeTaxonomyEditor, closeDeleteGuard,
    requestDeleteConfirmation, cancelDeleteConfirmation, executeConfirmedDelete,
  };
}
