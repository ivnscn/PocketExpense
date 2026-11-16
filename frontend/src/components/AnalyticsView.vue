<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore } from '@/stores/finance';
import { formatCentsToEUR } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const hoveredMonthIndex = ref<number | null>(null);

const stats = computed(() => financeStore.analyticsMonthStats);
const breakdown = computed(() => financeStore.analyticsCategoryBreakdown);
const typeBreakdown = computed(() => financeStore.analyticsExpenseTypeBreakdown);
const multiMonth = computed(() => financeStore.multiMonthComparisonSeries);

const expenseTypeFilterOptions = computed<GlassSelectOption[]>(() => [
  { value: 'all', label: 'Tutti i tipi di spesa' },
  ...financeStore.activeTransactionTypes.map((t) => ({
    value: t.id,
    label: t.name,
    icon: resolveCategoryIcon(t.icon),
    colorDot: t.color || '#0066FF',
  })),
]);

const isCurrentMonth = computed(
  () => financeStore.analyticsMonthKey === financeStore.currentMonthKey,
);

const savingsPillTone = computed(() => {
  const rate = stats.value.savingsRatePct;
  if (rate >= 20) return 'text-[#0D9488] bg-[#0D9488]/12';
  if (rate >= 0) return 'text-[#0066FF] dark:text-[#3B82F6] bg-[#0066FF]/12';
  return 'text-[#E11D48] bg-[#E11D48]/12';
});

const DONUT_RADIUS = 56;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const donutSegments = computed(() => {
  const total = stats.value.expenseCents;
  if (total <= 0) return [];

  let cumulativeOffset = 0;
  return breakdown.value.map((item) => {
    const fraction = item.totalCents / total;
    const dashLength = Math.max(2, fraction * DONUT_CIRCUMFERENCE);
    const segment = {
      categoryId: item.categoryId,
      color: item.color,
      dashArray: `${dashLength} ${DONUT_CIRCUMFERENCE}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += fraction * DONUT_CIRCUMFERENCE;
    return segment;
  });
});

const maxMultiMonthCents = computed(() => {
  let maxVal = 10000;
  for (const pt of multiMonth.value) {
    if (pt.incomeCents > maxVal) maxVal = pt.incomeCents;
    if (pt.expenseCents > maxVal) maxVal = pt.expenseCents;
  }
  return maxVal;
});

function monthBarPct(cents: number): number {
  if (cents <= 0) return 0;
  return Math.max(6, Math.round((cents * 100) / maxMultiMonthCents.value));
}

const activeMultiMonthPoint = computed(() => {
  if (hoveredMonthIndex.value !== null) {
    return multiMonth.value[hoveredMonthIndex.value] ?? null;
  }
  return multiMonth.value[multiMonth.value.length - 1] ?? null;
});

const percentFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
</script>

<template>
  <div class="space-y-5">
    <!-- Top Month Selector + Expense Type Filter + KPI Summary -->
    <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <button
            type="button"
            aria-label="Mese precedente"
            class="tactile-btn h-10 w-10 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-primary)]"
            @click="financeStore.shiftAnalyticsMonth(-1)"
          >
            <ChevronLeft class="h-4 w-4" />
          </button>
          <span class="min-w-[145px] text-center text-base font-bold tracking-tight text-[var(--ink-primary)] tabular-nums">
            {{ financeStore.analyticsMonthLabel }}
          </span>
          <button
            type="button"
            aria-label="Mese successivo"
            class="tactile-btn h-10 w-10 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-primary)]"
            @click="financeStore.shiftAnalyticsMonth(1)"
          >
            <ChevronRight class="h-4 w-4" />
          </button>
          <button
            v-if="!isCurrentMonth"
            type="button"
            class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6]"
            @click="financeStore.resetAnalyticsMonth()"
          >
            Oggi
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <GlassSelect
            v-if="financeStore.activeTransactionTypes.length > 0"
            v-model="financeStore.selectedExpenseTypeId"
            :options="expenseTypeFilterOptions"
            variant="pill"
            aria-label="Filtra analisi per tipo di spesa"
            :min-popover-width="220"
          />

          <span
            class="tabular-nums inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold"
            :class="savingsPillTone"
          >
            <TrendingUp v-if="stats.savingsRatePct >= 0" class="h-3.5 w-3.5" />
            <TrendingDown v-else class="h-3.5 w-3.5" />
            Risparmio: {{ stats.savingsRatePct }}%
          </span>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="rounded-2xl p-4 bg-[var(--surface-subtle)]">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Entrate
          </div>
          <div class="tabular-nums text-xl font-bold text-[#0D9488] mt-1">
            {{ formatCentsToEUR(stats.incomeCents, true) }}
          </div>
        </div>
        <div class="rounded-2xl p-4 bg-[var(--surface-subtle)]">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Uscite
          </div>
          <div class="tabular-nums text-xl font-bold text-[var(--ink-primary)] mt-1">
            {{ formatCentsToEUR(-stats.expenseCents) }}
          </div>
        </div>
        <div class="rounded-2xl p-4 bg-[var(--surface-subtle)]">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Saldo netto
          </div>
          <div
            class="tabular-nums text-xl font-bold mt-1"
            :class="stats.netDeltaCents >= 0 ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
          >
            {{ formatCentsToEUR(stats.netDeltaCents, stats.netDeltaCents > 0) }}
          </div>
        </div>
      </div>
    </section>

    <!-- Category Breakdown & Multi-Month Comparison Bento -->
    <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <!-- Category Breakdown Donut + Horizontal Bars -->
      <section class="fintech-card rounded-3xl p-5 sm:p-6 xl:col-span-6">
        <div class="flex items-center justify-between gap-3 mb-5">
          <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
            Spese per categoria
          </h2>
          <span class="tabular-nums text-xs font-medium text-[var(--ink-muted)]">
            {{ breakdown.length }} categorie
          </span>
        </div>

        <div
          v-if="breakdown.length === 0"
          class="rounded-2xl p-6 text-center bg-[var(--surface-subtle)] text-sm text-[var(--ink-muted)]"
        >
          Nessuna spesa registrata per {{ financeStore.analyticsMonthLabel }}
        </div>

        <div v-else class="space-y-6">
          <!-- SVG Donut Chart -->
          <div class="flex flex-col sm:flex-row items-center gap-6">
            <div class="relative h-40 w-40 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 144 144" class="h-full w-full -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  :r="DONUT_RADIUS"
                  fill="none"
                  stroke="var(--surface-subtle)"
                  stroke-width="18"
                />
                <circle
                  v-for="seg in donutSegments"
                  :key="seg.categoryId"
                  cx="72"
                  cy="72"
                  :r="DONUT_RADIUS"
                  fill="none"
                  :stroke="seg.color"
                  stroke-width="18"
                  stroke-linecap="butt"
                  :stroke-dasharray="seg.dashArray"
                  :stroke-dashoffset="seg.dashOffset"
                />
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Totale
                </span>
                <span class="tabular-nums text-sm font-bold text-[var(--ink-primary)]">
                  {{ formatCentsToEUR(stats.expenseCents) }}
                </span>
              </div>
            </div>

            <div class="flex-1 w-full space-y-2.5">
              <div
                v-for="item in breakdown.slice(0, 4)"
                :key="`legend-${item.categoryId}`"
                class="flex items-center justify-between gap-2 text-xs"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class="h-2.5 w-2.5 rounded-full shrink-0"
                    :style="{ backgroundColor: item.color }"
                  />
                  <span class="font-medium text-[var(--ink-primary)] truncate">{{ item.name }}</span>
                </div>
                <span class="tabular-nums font-semibold text-[var(--ink-secondary)] shrink-0">
                  {{ percentFormatter.format(item.percent) }}%
                </span>
              </div>
            </div>
          </div>

          <!-- Detailed Horizontal Bars -->
          <div class="space-y-3.5 pt-2 border-t border-[var(--card-border)]">
            <div
              v-for="item in breakdown"
              :key="item.categoryId"
              class="space-y-1.5"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span
                    class="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
                    :style="{
                      backgroundColor: `${item.color}1A`,
                      color: item.color,
                    }"
                  >
                    <component :is="resolveCategoryIcon(item.icon)" class="h-4 w-4" />
                  </span>
                  <div class="min-w-0">
                    <div class="text-sm font-medium text-[var(--ink-primary)] truncate">
                      {{ item.name }}
                    </div>
                    <div class="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {{ item.txCount }} {{ item.txCount === 1 ? 'movimento' : 'movimenti' }}
                    </div>
                  </div>
                </div>

                <div class="text-right shrink-0 tabular-nums">
                  <div class="text-sm font-semibold text-[var(--ink-primary)]">
                    {{ formatCentsToEUR(item.totalCents) }}
                  </div>
                  <div class="text-[11px] font-semibold text-[var(--ink-muted)]">
                    {{ percentFormatter.format(item.percent) }}%
                  </div>
                </div>
              </div>

              <div class="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                <div
                  class="budget-track-fill h-full rounded-full"
                  :style="{
                    width: `${Math.min(100, item.percent)}%`,
                    backgroundColor: item.color,
                  }"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Right Column: Expense Type Nature Breakdown + Multi-Month Comparison -->
      <div class="xl:col-span-6 space-y-5">
        <!-- Expense Nature Breakdown -->
        <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
              Spese per natura / tipo
            </h2>
            <button
              v-if="financeStore.selectedExpenseTypeId !== 'all'"
              type="button"
              class="text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6]"
              @click="financeStore.selectedExpenseTypeId = 'all'"
            >
              Rimuovi filtro
            </button>
          </div>

          <div
            v-if="typeBreakdown.length === 0"
            class="rounded-2xl p-5 text-center bg-[var(--surface-subtle)] text-sm text-[var(--ink-muted)]"
          >
            Nessuna spesa registrata per {{ financeStore.analyticsMonthLabel }}
          </div>

          <div v-else class="space-y-3">
            <button
              v-for="item in typeBreakdown"
              :key="item.typeId"
              type="button"
              class="w-full text-left space-y-1.5 rounded-2xl p-2 -mx-2 transition-colors hover:bg-[var(--surface-subtle)]"
              :class="
                financeStore.selectedExpenseTypeId === item.typeId
                  ? 'bg-[var(--surface-subtle)]'
                  : ''
              "
              @click="
                item.typeId !== 'unclassified' &&
                  (financeStore.selectedExpenseTypeId =
                    financeStore.selectedExpenseTypeId === item.typeId ? 'all' : item.typeId)
              "
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <span
                    class="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
                    :style="{
                      backgroundColor: `${item.color}1A`,
                      color: item.color,
                    }"
                  >
                    <component :is="resolveCategoryIcon(item.icon)" class="h-4 w-4" />
                  </span>
                  <div class="min-w-0">
                    <div class="text-sm font-medium text-[var(--ink-primary)] truncate">
                      {{ item.name }}
                    </div>
                    <div class="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {{ item.txCount }} {{ item.txCount === 1 ? 'movimento' : 'movimenti' }}
                    </div>
                  </div>
                </div>
                <div class="text-right shrink-0 tabular-nums">
                  <div class="text-sm font-semibold text-[var(--ink-primary)]">
                    {{ formatCentsToEUR(item.totalCents) }}
                  </div>
                  <div class="text-[11px] font-semibold text-[var(--ink-muted)]">
                    {{ percentFormatter.format(item.percent) }}%
                  </div>
                </div>
              </div>
              <div class="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                <div
                  class="budget-track-fill h-full rounded-full"
                  :style="{
                    width: `${Math.min(100, item.percent)}%`,
                    backgroundColor: item.color,
                  }"
                />
              </div>
            </button>
          </div>
        </section>

        <!-- Multi-Month Cashflow Comparison -->
        <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
                Confronto ultimi 6 mesi
              </h2>
              <div
                v-if="activeMultiMonthPoint"
                class="mt-1 flex flex-wrap items-center gap-2.5 text-xs tabular-nums"
              >
                <span class="font-medium text-[var(--ink-muted)]">
                  {{ activeMultiMonthPoint.fullLabel }}
                </span>
                <span class="font-semibold text-[#0D9488]">
                  {{ formatCentsToEUR(activeMultiMonthPoint.incomeCents, true) }}
                </span>
                <span class="font-semibold text-[var(--ink-primary)]">
                  {{ formatCentsToEUR(-activeMultiMonthPoint.expenseCents) }}
                </span>
              </div>
            </div>

            <div class="flex items-center gap-3 text-xs font-medium text-[var(--ink-muted)] shrink-0">
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
                Entrate
              </span>
              <span class="inline-flex items-center gap-1.5">
                <span class="h-2.5 w-2.5 rounded-full bg-[#0066FF]" />
                Uscite
              </span>
            </div>
          </div>

          <div class="h-44 flex items-end justify-between gap-2 pt-2">
            <button
              v-for="(pt, idx) in multiMonth"
              :key="pt.monthKey"
              type="button"
              class="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group focus:outline-none"
              @mouseenter="hoveredMonthIndex = idx"
              @mouseleave="hoveredMonthIndex = null"
              @focus="hoveredMonthIndex = idx"
              @click="hoveredMonthIndex = idx"
            >
              <div class="w-full flex-1 flex items-end justify-center gap-1.5">
                <div
                  class="w-1/2 max-w-[14px] rounded-t-md bg-[#0D9488]/85 transition-all duration-200"
                  :class="hoveredMonthIndex === idx ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'"
                  :style="{ height: `${monthBarPct(pt.incomeCents)}%` }"
                />
                <div
                  class="w-1/2 max-w-[14px] rounded-t-md bg-[#0066FF]/85 transition-all duration-200"
                  :class="hoveredMonthIndex === idx ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'"
                  :style="{ height: `${monthBarPct(pt.expenseCents)}%` }"
                />
              </div>
              <span
                class="tabular-nums text-[11px] font-medium"
                :class="
                  pt.monthKey === financeStore.analyticsMonthKey
                    ? 'text-[#0066FF] dark:text-[#3B82F6] font-bold'
                    : 'text-[var(--ink-muted)]'
                "
              >
                {{ pt.shortLabel }}
              </span>
            </button>
          </div>

          <!-- Tabular Monthly Comparison Rows -->
          <div class="divide-y divide-[var(--card-border)] pt-2 border-t border-[var(--card-border)]">
            <div
              v-for="pt in [...multiMonth].reverse()"
              :key="`row-${pt.monthKey}`"
              class="py-2.5 flex items-center justify-between gap-3 text-xs tabular-nums"
            >
              <div class="font-medium text-[var(--ink-primary)] min-w-[96px]">
                {{ pt.fullLabel }}
              </div>
              <div class="flex items-center gap-3 shrink-0">
                <span class="text-[#0D9488] font-medium hidden sm:inline">
                  {{ formatCentsToEUR(pt.incomeCents, true) }}
                </span>
                <span class="text-[var(--ink-muted)] font-medium hidden sm:inline">
                  {{ formatCentsToEUR(-pt.expenseCents) }}
                </span>
                <span
                  class="font-semibold min-w-[78px] text-right"
                  :class="pt.netCents > 0 ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
                >
                  {{ formatCentsToEUR(pt.netCents, pt.netCents > 0) }}
                </span>
                <span class="w-12 text-right font-semibold text-[var(--ink-muted)]">
                  {{ pt.savingsRatePct }}%
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
