<script setup lang="ts">
import { computed } from 'vue';
import { Pencil, Plus, Trash2 } from 'lucide-vue-next';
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

const isFullBudgetView = computed(() => uiStore.activeTab === 'budgets');

const totalsSummary = computed(() => {
  let allocatedCents = 0;
  let spentCents = 0;
  for (const item of financeStore.budgetProgressList) {
    allocatedCents += item.effectiveLimitCents;
    spentCents += item.spentCents;
  }
  const remainingCents = Math.max(0, allocatedCents - spentCents);
  return {
    allocatedCents,
    spentCents,
    remainingCents,
  };
});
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
        @click="uiStore.openBudgetModal(null)"
      >
        <Plus class="h-3.5 w-3.5" />
        Imposta
      </button>
    </div>

    <!-- Summary Strip (only in dedicated Budgets view when budgets exist) -->
    <div
      v-if="isFullBudgetView && financeStore.budgetProgressList.length > 0"
      class="grid grid-cols-3 gap-2.5 mb-5"
    >
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Allocato
        </div>
        <div class="tabular-nums text-sm font-bold text-[var(--ink-primary)] mt-0.5">
          {{ formatCentsToEUR(totalsSummary.allocatedCents) }}
        </div>
      </div>
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Speso
        </div>
        <div class="tabular-nums text-sm font-bold text-[var(--ink-primary)] mt-0.5">
          {{ formatCentsToEUR(totalsSummary.spentCents) }}
        </div>
      </div>
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Residuo
        </div>
        <div class="tabular-nums text-sm font-bold text-[#0D9488] mt-0.5">
          {{ formatCentsToEUR(totalsSummary.remainingCents) }}
        </div>
      </div>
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
        @click="uiStore.openBudgetModal(null)"
      >
        Crea primo budget
      </button>
    </div>

    <div v-else class="space-y-4">
      <div
        v-for="item in financeStore.budgetProgressList"
        :key="item.budget.id"
        class="space-y-2 group"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${item.displayColor}1A`,
                color: item.displayColor,
              }"
            >
              <component
                :is="resolveCategoryIcon(item.displayIcon)"
                class="h-4 w-4"
              />
            </span>
            <div class="min-w-0">
              <div class="text-sm font-medium text-[var(--ink-primary)] truncate">
                {{ item.displayName }}
              </div>
              <div class="flex items-center flex-wrap gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
                <span>{{ item.periodLabel }}</span>
                <span
                  v-if="item.budget.scope_type === 'multi_category' || item.budget.scope_type === 'expense_type'"
                  class="px-1.5 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-secondary)] text-[10px] font-semibold"
                >
                  {{ item.scopeBadgeLabel }}
                </span>
                <span
                  v-if="item.rolloverCents > 0"
                  class="tabular-nums px-1.5 py-0.5 rounded-md bg-[#0D9488]/12 text-[#0D9488] text-[10px] font-semibold"
                >
                  +{{ formatCentsToEUR(item.rolloverCents) }} rollover
                </span>
                <span
                  v-else-if="item.budget.rollover_unused"
                  class="px-1.5 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-muted)] text-[10px] font-semibold"
                >
                  Rollover
                </span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right tabular-nums">
              <div class="text-sm font-semibold text-[var(--ink-primary)]">
                {{ formatCentsToEUR(item.spentCents) }}
                <span class="text-[var(--ink-muted)] font-normal">
                  / {{ formatCentsToEUR(item.effectiveLimitCents) }}
                </span>
              </div>
              <div
                class="text-[11px] font-semibold"
                :style="{ color: trackBarColor(item.thresholdState) }"
              >
                {{ item.percent }}%
              </div>
            </div>

            <div class="flex items-center gap-1">
              <button
                type="button"
                aria-label="Modifica budget"
                class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#0066FF] hover:bg-[#0066FF]/10"
                @click="uiStore.openBudgetModal(item.budget.id)"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Elimina budget"
                class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
                @click="financeStore.deleteBudget(item.budget.id)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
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

        <div class="flex items-center justify-between text-[11px] tabular-nums">
          <span
            v-if="item.spentCents > item.effectiveLimitCents"
            class="font-semibold text-[#E11D48]"
          >
            Sforato di {{ formatCentsToEUR(item.spentCents - item.effectiveLimitCents) }}
          </span>
          <span
            v-else-if="item.remainingCents === 0"
            class="font-medium text-[#D97706]"
          >
            Budget esaurito (0,00 €/giorno)
          </span>
          <span v-else class="font-medium text-[var(--ink-muted)]">
            Disponibili {{ formatCentsToEUR(item.remainingCents) }} ·
            <span class="text-[var(--ink-secondary)] font-semibold">
              {{ formatCentsToEUR(item.dailyAllowanceCents) }}/giorno
            </span>
            ({{ item.remainingDays }}g rimasti)
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
