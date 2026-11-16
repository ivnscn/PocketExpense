<script setup lang="ts">
import { computed } from 'vue';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();

const stats = computed(() => financeStore.analyticsMonthStats);
const breakdown = computed(() => financeStore.analyticsCategoryBreakdown);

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

const percentFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
</script>

<template>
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
      <div class="flex flex-col sm:flex-row items-center gap-6">
        <div class="relative h-40 w-40 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 144 144" class="h-full w-full -rotate-90">
            <circle cx="72" cy="72" :r="DONUT_RADIUS" fill="none" stroke="var(--surface-subtle)" stroke-width="18" />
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
              <span class="h-2.5 w-2.5 rounded-full shrink-0" :style="{ backgroundColor: item.color }" />
              <span class="font-medium text-[var(--ink-primary)] truncate">{{ item.name }}</span>
            </div>
            <span class="tabular-nums font-semibold text-[var(--ink-secondary)] shrink-0">
              {{ percentFormatter.format(item.percent) }}%
            </span>
          </div>
        </div>
      </div>

      <div class="space-y-3.5 pt-2 border-t border-[var(--card-border)]">
        <div v-for="item in breakdown" :key="item.categoryId" class="space-y-1.5">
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

          <div class="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div
              class="budget-track-fill h-full rounded-full"
              :style="{ width: `${Math.min(100, item.percent)}%`, backgroundColor: item.color }"
            />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
