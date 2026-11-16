<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const hoveredMonthIndex = ref<number | null>(null);

const typeBreakdown = computed(() => financeStore.analyticsExpenseTypeBreakdown);
const multiMonth = computed(() => financeStore.multiMonthComparisonSeries);

const maxMultiMonthCents = computed(() => {
  let maxVal = 10000;
  for (const pt of multiMonth.value) {
    if (pt.incomeCents > maxVal) maxVal = pt.incomeCents;
    if (pt.expenseCents > maxVal) maxVal = pt.expenseCents;
  }
  return maxVal;
});

function monthBarPct(cents: number): number {
  return cents <= 0 ? 0 : Math.max(6, Math.round((cents * 100) / maxMultiMonthCents.value));
}

const activeMultiMonthPoint = computed(() =>
  hoveredMonthIndex.value !== null
    ? (multiMonth.value[hoveredMonthIndex.value] ?? null)
    : (multiMonth.value[multiMonth.value.length - 1] ?? null),
);

const percentFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
</script>

<template>
  <div class="xl:col-span-6 space-y-5">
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
          :class="financeStore.selectedExpenseTypeId === item.typeId ? 'bg-[var(--surface-subtle)]' : ''"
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
                :style="{ backgroundColor: `${item.color}1A`, color: item.color }"
              >
                <component :is="resolveCategoryIcon(item.icon)" class="h-4 w-4" />
              </span>
              <div class="min-w-0">
                <div class="text-sm font-medium text-[var(--ink-primary)] truncate">{{ item.name }}</div>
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
              :style="{ width: `${Math.min(100, item.percent)}%`, backgroundColor: item.color }"
            />
          </div>
        </button>
      </div>
    </section>

    <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-5">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
            Confronto ultimi 6 mesi
          </h2>
          <div v-if="activeMultiMonthPoint" class="mt-1 flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
            <span class="font-medium text-[var(--ink-muted)]">{{ activeMultiMonthPoint.fullLabel }}</span>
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
            <span class="h-2.5 w-2.5 rounded-full bg-[#0D9488]" /> Entrate
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-2.5 w-2.5 rounded-full bg-[#0066FF]" /> Uscite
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
            :class="pt.monthKey === financeStore.analyticsMonthKey ? 'text-[#0066FF] dark:text-[#3B82F6] font-bold' : 'text-[var(--ink-muted)]'"
          >
            {{ pt.shortLabel }}
          </span>
        </button>
      </div>

      <div class="divide-y divide-[var(--card-border)] pt-2 border-t border-[var(--card-border)]">
        <div
          v-for="pt in [...multiMonth].reverse()"
          :key="`row-${pt.monthKey}`"
          class="py-2.5 flex items-center justify-between gap-3 text-xs tabular-nums"
        >
          <div class="font-medium text-[var(--ink-primary)] min-w-[96px]">{{ pt.fullLabel }}</div>
          <div class="flex items-center gap-3 shrink-0">
            <span class="text-[#0D9488] font-medium hidden sm:inline">{{ formatCentsToEUR(pt.incomeCents, true) }}</span>
            <span class="text-[var(--ink-muted)] font-medium hidden sm:inline">{{ formatCentsToEUR(-pt.expenseCents) }}</span>
            <span class="font-semibold min-w-[78px] text-right" :class="pt.netCents > 0 ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'">
              {{ formatCentsToEUR(pt.netCents, pt.netCents > 0) }}
            </span>
            <span class="w-12 text-right font-semibold text-[var(--ink-muted)]">{{ pt.savingsRatePct }}%</span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
