<script setup lang="ts">
import { computed } from 'vue';
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-vue-next';
import CategoryBreakdownCard from '@/components/analytics/CategoryBreakdownCard.vue';
import MultiMonthComparisonCard from '@/components/analytics/MultiMonthComparisonCard.vue';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const stats = computed(() => financeStore.analyticsMonthStats);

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
</script>

<template>
  <div class="space-y-5">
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
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Entrate</div>
          <div class="tabular-nums text-xl font-bold text-[#0D9488] mt-1">
            {{ formatCentsToEUR(stats.incomeCents, true) }}
          </div>
        </div>
        <div class="rounded-2xl p-4 bg-[var(--surface-subtle)]">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Uscite</div>
          <div class="tabular-nums text-xl font-bold text-[var(--ink-primary)] mt-1">
            {{ formatCentsToEUR(-stats.expenseCents) }}
          </div>
        </div>
        <div class="rounded-2xl p-4 bg-[var(--surface-subtle)]">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Saldo netto</div>
          <div
            class="tabular-nums text-xl font-bold mt-1"
            :class="stats.netDeltaCents >= 0 ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
          >
            {{ formatCentsToEUR(stats.netDeltaCents, stats.netDeltaCents > 0) }}
          </div>
        </div>
      </div>
    </section>

    <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <CategoryBreakdownCard />
      <MultiMonthComparisonCard />
    </div>
  </div>
</template>
