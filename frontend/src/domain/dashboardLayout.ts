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

export function computeVisibleDashboardWidgets(
  prefs: ReadonlyArray<DashboardWidgetPref>,
): VisibleDashboardWidget[] {
  const visiblePrefs = prefs.filter((item) => item.visible);
  const result: VisibleDashboardWidget[] = [];

  for (let i = 0; i < visiblePrefs.length; i += 2) {
    const first = visiblePrefs[i];
    const second = visiblePrefs[i + 1];
    if (!first) continue;

    const firstMeta = DASHBOARD_CATALOG_BY_ID.get(first.id)!;
    if (!second) {
      result.push({
        id: first.id,
        meta: firstMeta,
        spanClass: 'md:col-span-2 xl:col-span-12',
        visibleIndex: i,
      });
      continue;
    }

    const secondMeta = DASHBOARD_CATALOG_BY_ID.get(second.id)!;
    let firstXl = 'xl:col-span-6';
    let secondXl = 'xl:col-span-6';

    if (firstMeta.preferredSpan === 'compact' && secondMeta.preferredSpan === 'wide') {
      firstXl = 'xl:col-span-5';
      secondXl = 'xl:col-span-7';
    } else if (firstMeta.preferredSpan === 'wide' && secondMeta.preferredSpan === 'compact') {
      firstXl = 'xl:col-span-7';
      secondXl = 'xl:col-span-5';
    }

    result.push({
      id: first.id,
      meta: firstMeta,
      spanClass: `md:col-span-1 ${firstXl}`,
      visibleIndex: i,
    });
    result.push({
      id: second.id,
      meta: secondMeta,
      spanClass: `md:col-span-1 ${secondXl}`,
      visibleIndex: i + 1,
    });
  }

  return result;
}
