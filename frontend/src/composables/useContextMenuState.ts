import { computed, nextTick, onUnmounted, ref, watch, type Ref } from 'vue';
import {
  buildContextMenuHeader,
  buildContextMenuItems,
  type ContextMenuHeaderMeta,
  type ContextMenuItem,
} from '@/composables/contextMenuItems';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

export type { ContextMenuItem };

export function useContextMenuState(menuRef: Ref<HTMLDivElement | null>) {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();
  const {
    contextMenu,
    selectedIds,
    selectionCount,
    selectedTransactionsSummary,
    selectedBudgets,
    selectedRecurringRules,
    selectedRecurringMonthlyCents,
    selectedCategories,
    selectedAccountTypes,
    selectedTransactionTypes,
    isItemSelected,
    toggleSelectItem,
    closeContextMenu,
    clearSelection,
    openTaxonomyEditor,
    requestDeleteConfirmation,
  } = useMultiSelection();

  const highlightedIndex = ref(-1);
  const position = ref({ left: '12px', top: '12px' });
  const isOpen = computed(() => Boolean(contextMenu.value?.open));

  const targetTx = computed(() => {
    const menu = contextMenu.value;
    if (!menu?.open || menu.scope !== 'transactions' || menu.isBatch) return null;
    return financeStore.transactions.find((t) => t.id === menu.targetId) ?? null;
  });

  const targetBudgetItem = computed(() => {
    const menu = contextMenu.value;
    if (!menu?.open || menu.scope !== 'budgets' || menu.isBatch) return null;
    return (
      financeStore.budgetProgressList.find((b) => b.budget.id === menu.targetId) ??
      financeStore.archivedBudgetProgressList.find((b) => b.budget.id === menu.targetId) ??
      null
    );
  });

  const targetRule = computed(() => {
    const menu = contextMenu.value;
    if (!menu?.open || menu.scope !== 'recurring' || menu.isBatch) return null;
    return financeStore.recurringRuleById.get(menu.targetId) ?? null;
  });

  const selectedTaxonomyEntities = computed(() => {
    const scope = contextMenu.value?.scope;
    if (scope === 'categories') return selectedCategories.value;
    if (scope === 'account_types') return selectedAccountTypes.value;
    if (scope === 'transaction_types') return selectedTransactionTypes.value;
    return [];
  });

  const headerMeta = computed<ContextMenuHeaderMeta | null>(() => {
    const menu = contextMenu.value;
    if (!menu?.open) return null;
    return buildContextMenuHeader({
      menu,
      targetTx: targetTx.value,
      targetBudgetItem: targetBudgetItem.value,
      targetRule: targetRule.value,
      selectionCount: selectionCount.value,
      txSummary: selectedTransactionsSummary.value,
      recurringMonthlyCents: selectedRecurringMonthlyCents.value,
      financeStore,
      uiStore,
    });
  });

  const menuItems = computed<ContextMenuItem[]>(() => {
    const menu = contextMenu.value;
    if (!menu?.open) return [];
    return buildContextMenuItems({
      menu,
      selectedIds: selectedIds.value,
      selectedBudgets: selectedBudgets.value,
      selectedRules: selectedRecurringRules.value,
      selectedTaxonomyEntities: selectedTaxonomyEntities.value,
      targetBudgetItem: targetBudgetItem.value,
      targetRule: targetRule.value,
      isItemSelected,
      toggleSelectItem,
      closeContextMenu,
      clearSelection,
      openTaxonomyEditor,
      requestDeleteConfirmation,
      financeStore,
      uiStore,
    });
  });

  function updateClampedPosition(): void {
    const el = menuRef.value;
    const menu = contextMenu.value;
    if (!el || !menu?.open || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = menu.x + rect.width > vw - pad ? menu.x - rect.width : menu.x;
    let top = menu.y + rect.height > vh - pad ? menu.y - rect.height : menu.y;
    left = Math.max(pad, Math.min(left, vw - rect.width - pad));
    top = Math.max(pad, Math.min(top, vh - rect.height - pad));
    position.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` };
  }

  function handleOpenKeydown(e: KeyboardEvent): void {
    if (!isOpen.value) return;
    const len = menuItems.value.length;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation(); closeContextMenu();
    } else if (e.key === 'ArrowDown' && len > 0) {
      e.preventDefault(); e.stopPropagation();
      highlightedIndex.value = highlightedIndex.value < 0 ? 0 : (highlightedIndex.value + 1) % len;
    } else if (e.key === 'ArrowUp' && len > 0) {
      e.preventDefault(); e.stopPropagation();
      highlightedIndex.value = highlightedIndex.value < 0 ? len - 1 : (highlightedIndex.value - 1 + len) % len;
    } else if (e.key === 'Home' && len > 0) {
      e.preventDefault(); e.stopPropagation(); highlightedIndex.value = 0;
    } else if (e.key === 'End' && len > 0) {
      e.preventDefault(); e.stopPropagation(); highlightedIndex.value = len - 1;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); e.stopPropagation();
      const item = highlightedIndex.value >= 0 ? menuItems.value[highlightedIndex.value] : undefined;
      if (item) void item.action();
    }
  }

  function handleOutsidePointerDown(e: PointerEvent): void {
    if (!isOpen.value) return;
    const target = e.target as Node | null;
    if (target && menuRef.value?.contains(target)) return;
    closeContextMenu();
  }

  const handleViewportDismiss = (): void => { if (isOpen.value) closeContextMenu(); };

  function setListeners(attach: boolean): void {
    if (typeof window === 'undefined') return;
    const fn = attach ? window.addEventListener : window.removeEventListener;
    fn('keydown', handleOpenKeydown, true);
    fn('pointerdown', handleOutsidePointerDown, true);
    fn('resize', handleViewportDismiss);
    fn('scroll', handleViewportDismiss, true);
  }

  watch(isOpen, (open) => setListeners(open));
  watch(
    () => [
      contextMenu.value?.open,
      contextMenu.value?.x,
      contextMenu.value?.y,
      contextMenu.value?.targetId,
      contextMenu.value?.isBatch,
    ],
    async ([open]) => {
      highlightedIndex.value = -1;
      if (!open) return;
      await nextTick();
      updateClampedPosition();
      menuRef.value?.focus({ preventScroll: true });
    },
  );
  onUnmounted(() => setListeners(false));

  return { isOpen, highlightedIndex, position, headerMeta, menuItems };
}
