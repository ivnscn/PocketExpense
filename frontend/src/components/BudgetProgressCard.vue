<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { formatCentsToEUR } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

function trackBarColor(state: 'normal' | 'warning' | 'danger'): string {
  if (state === 'danger') return '#E11D48';
  if (state === 'warning') return '#D97706';
  return '#0066FF';
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6">
    <div class="flex items-center justify-between gap-3 mb-4">
      <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
        Budget
      </h2>
      <button
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1"
        @click="uiStore.isBudgetModalOpen = true"
      >
        <Plus class="h-3.5 w-3.5" />
        Imposta
      </button>
    </div>

    <div
      v-if="financeStore.budgetProgressList.length === 0"
      class="rounded-2xl p-5 text-center bg-[var(--surface-subtle)]"
    >
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        Nessun budget attivo
      </p>
      <button
        type="button"
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold"
        @click="uiStore.isBudgetModalOpen = true"
      >
        Crea primo budget
      </button>
    </div>

    <div v-else class="space-y-4">
      <div
        v-for="item in financeStore.budgetProgressList"
        :key="item.budget.id"
        class="space-y-2"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${item.category?.color || '#0066FF'}1A`,
                color: item.category?.color || '#0066FF',
              }"
            >
              <component
                :is="resolveCategoryIcon(item.category?.icon)"
                class="h-4 w-4"
              />
            </span>
            <div class="min-w-0">
              <div class="text-sm font-medium text-[var(--ink-primary)] truncate">
                {{ item.category?.name || 'Categoria' }}
              </div>
              <div class="text-[11px] font-medium text-[var(--ink-muted)]">
                {{ item.budget.period === 'monthly' ? 'Mensile' : 'Settimanale' }}
              </div>
            </div>
          </div>

          <div class="text-right shrink-0 tabular-nums">
            <div class="text-sm font-semibold text-[var(--ink-primary)]">
              {{ formatCentsToEUR(item.spentCents) }}
              <span class="text-[var(--ink-muted)] font-normal">
                / {{ formatCentsToEUR(item.budget.amount_limit) }}
              </span>
            </div>
            <div
              class="text-[11px] font-semibold"
              :style="{ color: trackBarColor(item.thresholdState) }"
            >
              {{ item.percent }}%
            </div>
          </div>
        </div>

        <div class="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
          <div
            class="budget-track-fill h-full rounded-full"
            :style="{
              width: `${Math.min(100, item.percent)}%`,
              backgroundColor: trackBarColor(item.thresholdState),
            }"
          />
        </div>
      </div>
    </div>
  </section>
</template>
