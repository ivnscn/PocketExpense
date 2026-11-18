import { computed, ref } from 'vue';
import {
  computeVisibleDashboardWidgets,
  createDefaultDashboardLayout,
  DASHBOARD_CATALOG_BY_ID,
  DASHBOARD_WIDGET_CATALOG,
  sanitizeDashboardLayout,
  type DashboardWidgetId,
  type DashboardWidgetMeta,
  type DashboardWidgetPref,
  type VisibleDashboardWidget,
  type WidgetIconId,
  type WidgetPreferredSpan,
} from '@/domain/dashboardLayout';

export type {
  DashboardWidgetId,
  DashboardWidgetMeta,
  DashboardWidgetPref,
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
    computeVisibleDashboardWidgets(layoutItems.value),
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
