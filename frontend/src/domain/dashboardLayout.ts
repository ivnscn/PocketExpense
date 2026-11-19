export type DashboardWidgetId =
  | 'hero_balance'
  | 'cashflow_chart'
  | 'accounts_snapshot'
  | 'upcoming_recurring'
  | 'budget_progress'
  | 'top_categories'
  | 'recent_transactions';

export type WidgetPreferredSpan = 'compact' | 'wide';

export type WidgetIconId =
  | 'wallet'
  | 'bar-chart-3'
  | 'landmark'
  | 'calendar-clock'
  | 'target'
  | 'pie-chart'
  | 'receipt';

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
  icon: WidgetIconId;
  preferredSpan: WidgetPreferredSpan;
}

export interface DashboardWidgetPref {
  id: DashboardWidgetId;
  visible: boolean;
}

export interface VisibleDashboardWidget {
  id: DashboardWidgetId;
  meta: DashboardWidgetMeta;
  spanClass: string;
  visibleIndex: number;
}

export type DashboardWidgetHeightMap = Partial<Record<DashboardWidgetId, number>>;

export interface PackedDashboardLayout {
  leftColumn: VisibleDashboardWidget[];
  rightColumn: VisibleDashboardWidget[];
  fullWidthBottom: VisibleDashboardWidget[];
}

export const DASHBOARD_WIDGET_CATALOG: ReadonlyArray<DashboardWidgetMeta> = [
  {
    id: 'hero_balance',
    title: 'Saldo & Azioni rapide',
    description: 'Patrimonio o saldo conto selezionato, flusso mensile e azioni rapide',
    icon: 'wallet',
    preferredSpan: 'compact',
  },
  {
    id: 'cashflow_chart',
    title: 'Flusso ultimi 14 giorni',
    description: 'Andamento giornaliero di entrate e uscite degli ultimi 14 giorni',
    icon: 'bar-chart-3',
    preferredSpan: 'wide',
  },
  {
    id: 'accounts_snapshot',
    title: 'Conti & Pocket',
    description: 'Panoramica rapida dei conti attivi, pocket dedicati e filtro istantaneo',
    icon: 'landmark',
    preferredSpan: 'compact',
  },
  {
    id: 'upcoming_recurring',
    title: 'Prossime scadenze',
    description: 'Abbonamenti, domiciliazioni SDD e addebiti in arrivo nei prossimi giorni',
    icon: 'calendar-clock',
    preferredSpan: 'wide',
  },
  {
    id: 'budget_progress',
    title: 'Budget attivi',
    description: 'Stato di avanzamento dei budget mensili, soglie e disponibilità giornaliera',
    icon: 'target',
    preferredSpan: 'compact',
  },
  {
    id: 'top_categories',
    title: 'Top categorie del mese',
    description: 'Principali categorie di spesa del mese corrente con incidenza percentuale',
    icon: 'pie-chart',
    preferredSpan: 'wide',
  },
  {
    id: 'recent_transactions',
    title: 'Movimenti recenti',
    description: 'Ultimi movimenti registrati raggruppati per giorno con filtro rapido',
    icon: 'receipt',
    preferredSpan: 'wide',
  },
];

export const DASHBOARD_CATALOG_BY_ID = new Map<DashboardWidgetId, DashboardWidgetMeta>(
  DASHBOARD_WIDGET_CATALOG.map((item) => [item.id, item]),
);

const DEFAULT_WIDGET_HEIGHTS: Record<DashboardWidgetId, number> = {
  hero_balance: 360,
  cashflow_chart: 265,
  accounts_snapshot: 280,
  upcoming_recurring: 300,
  budget_progress: 220,
  top_categories: 280,
  recent_transactions: 380,
};

export function createDefaultDashboardLayout(): DashboardWidgetPref[] {
  return DASHBOARD_WIDGET_CATALOG.map((item) => ({ id: item.id, visible: true }));
}

export function sanitizeDashboardLayout(raw: unknown): DashboardWidgetPref[] {
  const result: DashboardWidgetPref[] = [];
  const seen = new Set<DashboardWidgetId>();

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const id = (entry as { id?: unknown }).id;
      if (typeof id !== 'string' || !DASHBOARD_CATALOG_BY_ID.has(id as DashboardWidgetId)) continue;
      const typedId = id as DashboardWidgetId;
      if (seen.has(typedId)) continue;
      seen.add(typedId);
      const visible = (entry as { visible?: unknown }).visible;
      result.push({ id: typedId, visible: typeof visible === 'boolean' ? visible : true });
    }
  }

  for (const item of DASHBOARD_WIDGET_CATALOG) {
    if (!seen.has(item.id)) {
      result.push({ id: item.id, visible: true });
    }
  }

  if (!result.some((item) => item.visible) && result[0]) {
    result[0].visible = true;
  }

  return result;
}

function widgetHeight(id: DashboardWidgetId, heights: DashboardWidgetHeightMap): number {
  return heights[id] ?? DEFAULT_WIDGET_HEIGHTS[id];
}

function columnHeight(items: VisibleDashboardWidget[], heights: DashboardWidgetHeightMap): number {
  if (items.length === 0) return 0;
  let total = (items.length - 1) * 20;
  for (const item of items) {
    total += widgetHeight(item.id, heights);
  }
  return total;
}

function partitionBalancedColumns(
  items: VisibleDashboardWidget[],
  heights: DashboardWidgetHeightMap,
): { leftColumn: VisibleDashboardWidget[]; rightColumn: VisibleDashboardWidget[]; diff: number } {
  const totalCount = items.length;
  const maxMask = 1 << (totalCount - 1);
  let bestLeft: VisibleDashboardWidget[] = [items[0]!];
  let bestRight: VisibleDashboardWidget[] = items.slice(1);
  let bestDiff = Number.POSITIVE_INFINITY;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let mask = 0; mask < maxMask; mask += 1) {
    const left: VisibleDashboardWidget[] = [items[0]!];
    const right: VisibleDashboardWidget[] = [];

    for (let i = 1; i < totalCount; i += 1) {
      const target = (mask & (1 << (i - 1))) !== 0 ? left : right;
      target.push(items[i]!);
    }

    if (right.length === 0) continue;

    const diff = Math.abs(columnHeight(left, heights) - columnHeight(right, heights));
    let spanPenalty = 0;
    for (const w of left) if (w.meta.preferredSpan === 'wide') spanPenalty += 12;
    for (const w of right) if (w.meta.preferredSpan === 'compact') spanPenalty += 12;
    const score = diff + spanPenalty;

    if (score < bestScore || (score === bestScore && diff < bestDiff)) {
      bestScore = score;
      bestDiff = diff;
      bestLeft = left;
      bestRight = right;
    }
  }

  return { leftColumn: bestLeft, rightColumn: bestRight, diff: bestDiff };
}

export function computePackedDashboardLayout(
  prefs: ReadonlyArray<DashboardWidgetPref>,
  heights: DashboardWidgetHeightMap = {},
): PackedDashboardLayout {
  const visible: VisibleDashboardWidget[] = prefs
    .filter((item) => item.visible)
    .map((item, idx) => ({
      id: item.id,
      meta: DASHBOARD_CATALOG_BY_ID.get(item.id)!,
      spanClass: 'w-full',
      visibleIndex: idx,
    }));

  if (visible.length <= 1) {
    return {
      leftColumn: [],
      rightColumn: [],
      fullWidthBottom: visible.map((w) => ({ ...w, spanClass: 'md:col-span-2 xl:col-span-12' })),
    };
  }

  const last = visible[visible.length - 1]!;
  if (last.id === 'recent_transactions' && visible.length >= 3) {
    const preceding = visible.slice(0, -1);
    const { leftColumn, rightColumn, diff } = partitionBalancedColumns(preceding, heights);
    if (diff <= 160) {
      return {
        leftColumn,
        rightColumn,
        fullWidthBottom: [{ ...last, spanClass: 'md:col-span-2 xl:col-span-12' }],
      };
    }
  }

  const { leftColumn, rightColumn } = partitionBalancedColumns(visible, heights);
  return { leftColumn, rightColumn, fullWidthBottom: [] };
}
