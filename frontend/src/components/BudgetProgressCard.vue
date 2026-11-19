<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Archive, Check, Plus } from 'lucide-vue-next';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { useFinanceStore, type BudgetProgressItem } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { formatCentsToEUR } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const {
  isItemSelected,
  isItemHighlighted,
  handleItemPointerDown,
  handleItemClick,
  handleItemContextMenu,
  clearSelection,
} = useMultiSelection();

const showArchived = ref(false);

watch(
  () => financeStore.archivedBudgetProgressList.length,
  (len) => {
    if (len === 0) showArchived.value = false;
  },
);

const displayedBudgets = computed(() =>
  showArchived.value ? financeStore.archivedBudgetProgressList : financeStore.budgetProgressList,
);

const orderedBudgetIds = computed(() => displayedBudgets.value.map((item) => item.budget.id));

function trackBarColor(item: BudgetProgressItem): string {
  if (item.thresholdState === 'danger') return '#E11D48';
  if (item.thresholdState === 'warning') return '#D97706';
  return item.displayColor || '#0066FF';
}

const isFullBudgetView = computed(() => uiStore.activeTab === 'budgets');

const totalsSummary = computed(() => {
  let allocatedCents = 0;
  let spentCents = 0;
  for (const item of displayedBudgets.value) {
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
      <div class="flex items-center gap-2">
        <button
          v-if="financeStore.archivedBudgetProgressList.length > 0 || showArchived"
          type="button"
          class="tactile-btn h-9 px-3 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
          :class="
            showArchived
              ? 'bg-[#0066FF] text-white'
              : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          "
          @click="showArchived = !showArchived; clearSelection()"
        >
          <Archive class="h-3.5 w-3.5" />
          <span class="tabular-nums">
            {{
              showArchived
                ? `Attivi (${financeStore.budgetProgressList.length})`
                : `Archiviati (${financeStore.archivedBudgetProgressList.length})`
            }}
          </span>
        </button>
        <button
          type="button"
          class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1"
          @click="uiStore.openBudgetModal(null)"
        >
          <Plus class="h-3.5 w-3.5" />
          Imposta
        </button>
      </div>
    </div>

    <!-- Summary Strip (only in dedicated Budgets view when budgets exist) -->
    <div
      v-if="isFullBudgetView && displayedBudgets.length > 0"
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
      v-if="displayedBudgets.length === 0"
      class="rounded-2xl p-5 text-center bg-[var(--surface-subtle)]"
    >
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        {{ showArchived ? 'Nessun budget archiviato' : 'Nessun budget attivo' }}
      </p>
      <button
        v-if="showArchived"
        type="button"
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)]"
        @click="showArchived = false; clearSelection()"
      >
        Torna ai budget attivi
      </button>
      <button
        v-else
        type="button"
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold"
        @click="uiStore.openBudgetModal(null)"
      >
        Crea primo budget
      </button>
    </div>

    <div v-else class="space-y-1.5">
      <button
        v-for="item in displayedBudgets"
        :key="item.budget.id"
        type="button"
        :aria-label="`Modifica budget ${item.displayName}`"
        :aria-selected="isItemSelected('budgets', item.budget.id)"
        :data-selected="isItemSelected('budgets', item.budget.id) || undefined"
        class="select-none block w-[calc(100%+1rem)] -mx-2 px-2 py-2.5 rounded-2xl text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] space-y-2"
        :class="
          isItemHighlighted('budgets', item.budget.id)
            ? 'bg-[#0066FF]/[0.08] dark:bg-[#3B82F6]/[0.15] ring-[1.5px] ring-inset ring-[#0066FF]/60 dark:ring-[#3B82F6]/70 shadow-[0_2px_10px_rgba(0,102,255,0.08)]'
            : 'hover:bg-[var(--surface-subtle)]/65 active:scale-[0.99]'
        "
        @pointerdown="handleItemPointerDown('budgets', item.budget.id, $event)"
        @click="
          handleItemClick(
            'budgets',
            item.budget.id,
            $event,
            orderedBudgetIds,
            () => uiStore.openBudgetModal(item.budget.id),
          )
        "
        @contextmenu="handleItemContextMenu('budgets', item.budget.id, $event)"
      >
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="relative h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${item.displayColor}1A`,
                color: item.displayColor,
              }"
            >
              <component
                :is="resolveCategoryIcon(item.displayIcon)"
                class="h-4 w-4"
              />
              <span
                v-if="isItemSelected('budgets', item.budget.id)"
                class="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white ring-2 ring-[var(--card-surface)] flex items-center justify-center shadow-xs"
              >
                <Check class="h-2 w-2 stroke-[3]" />
              </span>
            </span>
            <div class="min-w-0">
              <div class="text-sm font-medium text-[var(--ink-primary)] truncate">
                {{ item.displayName }}
              </div>
              <div class="flex items-center flex-wrap gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
                <span>{{ item.periodLabel }}</span>
                <span
                  v-if="item.budget.archived"
                  class="px-1.5 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-muted)] text-[10px] font-semibold"
                >
                  Archiviato
                </span>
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

          <div class="text-right tabular-nums shrink-0">
            <div class="text-sm font-semibold text-[var(--ink-primary)]">
              {{ formatCentsToEUR(item.spentCents) }}
              <span class="text-[var(--ink-muted)] font-normal">
                / {{ formatCentsToEUR(item.effectiveLimitCents) }}
              </span>
            </div>
            <div
              class="text-[11px] font-semibold"
              :style="{ color: trackBarColor(item) }"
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
              backgroundColor: trackBarColor(item),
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
      </button>
    </div>
  </section>
</template>
