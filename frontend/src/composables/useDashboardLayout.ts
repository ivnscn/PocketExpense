import { computed, ref } from 'vue';
import { computeExpenseGrouping } from '@/domain/analytics';
import {
  computePackedDashboardLayout,
  createDefaultDashboardLayout,
  DASHBOARD_CATALOG_BY_ID,
  DASHBOARD_WIDGET_CATALOG,
  sanitizeDashboardLayout,
  type DashboardWidgetHeightMap,
  type DashboardWidgetId,
  type DashboardWidgetMeta,
  type DashboardWidgetPref,
  type PackedDashboardLayout,
  type VisibleDashboardWidget,
  type WidgetIconId,
  type WidgetPreferredSpan,
} from '@/domain/dashboardLayout';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

export type {
  DashboardWidgetHeightMap,
  DashboardWidgetId,
  DashboardWidgetMeta,
  DashboardWidgetPref,
  PackedDashboardLayout,
  VisibleDashboardWidget,
  WidgetIconId,
  WidgetPreferredSpan,
};
export { DASHBOARD_WIDGET_CATALOG };

const LAYOUT_STORAGE_KEY = 'pocketexpense_dashboard_layout_v1';

function loadInitialLayout(): DashboardWidgetPref[] {
  if (typeof localStorage === 'undefined') return createDefaultDashboardLayout();
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    return raw ? sanitizeDashboardLayout(JSON.parse(raw)) : createDefaultDashboardLayout();
  } catch {
    return createDefaultDashboardLayout();
  }
}

function persistLayout(items: DashboardWidgetPref[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors silently
  }
}

const layoutItems = ref<DashboardWidgetPref[]>(loadInitialLayout());

export function useDashboardLayout() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();

  function commit(next: DashboardWidgetPref[]): void {
    const sanitized = sanitizeDashboardLayout(next);
    layoutItems.value = sanitized;
    persistLayout(sanitized);
  }

  const orderedWidgets = computed(() =>
    layoutItems.value.map((pref) => ({ ...pref, meta: DASHBOARD_CATALOG_BY_ID.get(pref.id)! })),
  );

  const visibleCount = computed(() => layoutItems.value.filter((item) => item.visible).length);
  const hiddenCount = computed(() => layoutItems.value.length - visibleCount.value);
  const totalCount = computed(() => layoutItems.value.length);
  const canHideMore = computed(() => visibleCount.value > 1);

  const isCustomized = computed(() =>
    layoutItems.value.some((item, idx) => {
      const def = DASHBOARD_WIDGET_CATALOG[idx];
      return !def || item.id !== def.id || !item.visible;
    }),
  );

  const visibleWidgets = computed<VisibleDashboardWidget[]>(() =>
    layoutItems.value
      .filter((item) => item.visible)
      .map((item, idx) => ({
        id: item.id,
        meta: DASHBOARD_CATALOG_BY_ID.get(item.id)!,
        spanClass: 'w-full',
        visibleIndex: idx,
      })),
  );

  const estimatedHeights = computed<DashboardWidgetHeightMap>(() => {
    const selectedId = uiStore.selectedAccountId;
    const selectedAccountHasPockets =
      selectedId !== 'all' && (financeStore.childrenByParentId.get(selectedId)?.length ?? 0) > 0;
    const rootAccountsCount = financeStore.rootActiveAccounts.length;
    const totalPocketsCount = financeStore.activeAccounts.length - rootAccountsCount;
    const activeRecurringCount = financeStore.recurringRules.filter((r) => r.active).length;
    const activeBudgetsCount = financeStore.budgetProgressList.length;
    const currentMonthCategoryCount = computeExpenseGrouping(
      financeStore.filteredTransactions,
      financeStore.currentMonthKey,
      (tx) => tx.category || 'uncategorized',
    ).grouped.size;
    const filteredTxCount = financeStore.filteredTransactions.length;

    return {
      hero_balance: 350 + (selectedAccountHasPockets ? 55 : 0),
      cashflow_chart: 265,
      accounts_snapshot: 170 + rootAccountsCount * 76 + totalPocketsCount * 38,
      upcoming_recurring: 195 + Math.max(1, Math.min(4, activeRecurringCount)) * 56,
      budget_progress: 135 + Math.max(1, activeBudgetsCount) * 76,
      top_categories: 145 + Math.max(1, Math.min(5, currentMonthCategoryCount)) * 56,
      recent_transactions: 175 + Math.max(1, Math.min(8, filteredTxCount)) * 60,
    };
  });

  const packedLayout = computed<PackedDashboardLayout>(() =>
    computePackedDashboardLayout(layoutItems.value, estimatedHeights.value),
  );

  function toggleWidgetVisibility(id: DashboardWidgetId): boolean {
    const current = layoutItems.value;
    const target = current.find((item) => item.id === id);
    if (!target || (target.visible && visibleCount.value <= 1)) return false;

    commit(current.map((item) => (item.id === id ? { ...item, visible: !item.visible } : item)));
    return true;
  }

  function reorderWidgets(fromIndex: number, toIndex: number): void {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= layoutItems.value.length ||
      toIndex >= layoutItems.value.length
    ) {
      return;
    }
    const next = [...layoutItems.value];
    const [moved] = next.splice(fromIndex, 1);
    if (!moved) return;
    next.splice(toIndex, 0, moved);
    commit(next);
  }

  function moveWidget(id: DashboardWidgetId, direction: 'up' | 'down'): void {
    const idx = layoutItems.value.findIndex((item) => item.id === id);
    if (idx < 0) return;
    reorderWidgets(idx, direction === 'up' ? idx - 1 : idx + 1);
  }

  function moveVisibleWidget(id: DashboardWidgetId, direction: 'up' | 'down'): void {
    const visibleIds = layoutItems.value.filter((item) => item.visible).map((item) => item.id);
    const visPos = visibleIds.indexOf(id);
    const neighborId = visibleIds[direction === 'up' ? visPos - 1 : visPos + 1];
    if (visPos < 0 || !neighborId) return;

    const fromIdx = layoutItems.value.findIndex((item) => item.id === id);
    const toIdx = layoutItems.value.findIndex((item) => item.id === neighborId);
    const next = [...layoutItems.value];
    const fromItem = next[fromIdx];
    const toItem = next[toIdx];
    if (!fromItem || !toItem) return;
    next[fromIdx] = toItem;
    next[toIdx] = fromItem;
    commit(next);
  }

  function showAllWidgets(): void {
    commit(layoutItems.value.map((item) => ({ ...item, visible: true })));
  }

  function resetDashboardLayout(): void {
    commit(createDefaultDashboardLayout());
  }

  return {
    orderedWidgets,
    visibleWidgets,
    packedLayout,
    visibleCount,
    hiddenCount,
    totalCount,
    canHideMore,
    isCustomized,
    toggleWidgetVisibility,
    moveWidget,
    moveVisibleWidget,
    reorderWidgets,
    showAllWidgets,
    resetDashboardLayout,
  };
}
