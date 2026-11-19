<script setup lang="ts">
import { computed } from 'vue';
import { ChevronRight } from 'lucide-vue-next';
import { useAnimatedCents } from '@/composables/useAnimatedCents';
import { computeExpenseGrouping, type CategoryBreakdownItem } from '@/domain/analytics';
import { formatCentsToEUR } from '@/domain/money';
import { formatMonthLabel } from '@/domain/recurrence';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const currentMonthGrouping = computed(() =>
  computeExpenseGrouping(
    financeStore.filteredTransactions,
    financeStore.currentMonthKey,
    (tx) => tx.category || 'uncategorized',
  ),
);

const animatedTotalExpenseCents = useAnimatedCents(
  () => currentMonthGrouping.value.totalExpenseCents,
);

const topCategories = computed<CategoryBreakdownItem[]>(() => {
  const { grouped, totalExpenseCents } = currentMonthGrouping.value;
  return Array.from(grouped.entries())
    .map(([catId, data]) => {
      const cat = financeStore.categoryById.get(catId);
      return {
        categoryId: catId,
        name: cat?.name ?? 'Altre spese',
        icon: cat?.icon ?? 'circle-dollar-sign',
        color: cat?.color ?? '#0066FF',
        totalCents: data.totalCents,
        txCount: data.txCount,
        percent:
          totalExpenseCents > 0
            ? Math.round((data.totalCents * 1000) / totalExpenseCents) / 10
            : 0,
      };
    })
    .sort((a, b) => b.totalCents - a.totalCents)
    .slice(0, 5);
});

const currentMonthLabel = computed(() =>
  formatMonthLabel(financeStore.currentMonthKey, false),
);

const percentFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
    <div class="flex items-start justify-between gap-3 mb-4">
      <div class="min-w-0">
        <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)] truncate">
          Top categorie del mese
        </h2>
        <div class="mt-1 flex items-center gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
          <span>{{ currentMonthLabel }} ·</span>
          <span class="font-semibold text-[var(--ink-primary)]">
            {{ formatCentsToEUR(animatedTotalExpenseCents) }}
          </span>
        </div>
      </div>

      <button
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1 shrink-0"
        @click="uiStore.activeTab = 'analytics'"
      >
        <span>Analisi</span>
        <ChevronRight class="h-3.5 w-3.5" />
      </button>
    </div>

    <div
      v-if="topCategories.length === 0"
      class="rounded-2xl p-5 text-center bg-[var(--surface-subtle)]"
    >
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        Nessuna spesa registrata questo mese
      </p>
      <button
        type="button"
        class="tactile-btn mt-3 h-9 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold"
        @click="uiStore.openQuickTransaction('expense')"
      >
        + Registra spesa
      </button>
    </div>

    <div v-else class="space-y-3.5">
      <div
        v-for="item in topCategories"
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
              width: `${Math.min(100, Math.max(4, item.percent))}%`,
              backgroundColor: item.color,
            }"
          />
        </div>
      </div>
    </div>
  </section>
</template>
