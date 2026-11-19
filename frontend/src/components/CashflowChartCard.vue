<script setup lang="ts">
import { computed, ref } from 'vue';
import { useFinanceStore } from '@/stores/finance';
import { formatCentsToEUR } from '@/utils/currency';

const financeStore = useFinanceStore();
const hoveredIndex = ref<number | null>(null);

const series = computed(() => financeStore.monthlyCashflowSeries);

const maxValCents = computed(() => {
  let maxVal = 10000; // €100 floor so empty charts remain proportional
  for (const pt of series.value) {
    if (pt.incomeCents > maxVal) maxVal = pt.incomeCents;
    if (pt.expenseCents > maxVal) maxVal = pt.expenseCents;
  }
  return maxVal;
});

const activePoint = computed(() => {
  if (hoveredIndex.value !== null) {
    return series.value[hoveredIndex.value] ?? null;
  }
  return series.value[series.value.length - 1] ?? null;
});

function barHeightPct(cents: number): number {
  if (cents <= 0) return 0;
  return Math.max(6, Math.round((cents * 100) / maxValCents.value));
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
    <div class="flex items-start justify-between gap-4 mb-5">
      <div>
        <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
          Flusso ultimi 14 giorni
        </h2>
        <div v-if="activePoint" class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums">
          <span class="text-[var(--ink-muted)] font-medium whitespace-nowrap">{{ activePoint.dateKey }}</span>
          <span class="text-[#0D9488] font-semibold whitespace-nowrap">
            {{ formatCentsToEUR(activePoint.incomeCents, true) }}
          </span>
          <span class="text-[var(--ink-primary)] font-semibold whitespace-nowrap">
            {{ formatCentsToEUR(-activePoint.expenseCents) }}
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

    <div class="h-44 flex items-end justify-between gap-1.5 sm:gap-2.5 pt-2">
      <button
        v-for="(pt, idx) in series"
        :key="pt.dateKey"
        type="button"
        class="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group focus:outline-none"
        @mouseenter="hoveredIndex = idx"
        @mouseleave="hoveredIndex = null"
        @focus="hoveredIndex = idx"
        @click="hoveredIndex = idx"
      >
        <div class="w-full flex-1 flex items-end justify-center gap-1 px-0.5">
          <div
            class="cashflow-bar w-1/2 max-w-[10px] rounded-t-md bg-[#0D9488]/85"
            :class="hoveredIndex === idx ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'"
            :style="{ height: `${barHeightPct(pt.incomeCents)}%` }"
          />
          <div
            class="cashflow-bar w-1/2 max-w-[10px] rounded-t-md bg-[#0066FF]/85"
            :class="hoveredIndex === idx ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'"
            :style="{ height: `${barHeightPct(pt.expenseCents)}%` }"
          />
        </div>
        <span
          class="tabular-nums text-[11px] font-medium"
          :class="
            hoveredIndex === idx
              ? 'text-[var(--ink-primary)] font-semibold'
              : 'text-[var(--ink-muted)]'
          "
        >
          {{ pt.label }}
        </span>
      </button>
    </div>
  </section>
</template>
