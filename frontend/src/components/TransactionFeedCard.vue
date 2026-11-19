<script setup lang="ts">
import { computed } from 'vue';
import { ChevronRight } from 'lucide-vue-next';
import TransactionRowItem from '@/components/transactions/TransactionRowItem.vue';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import type { TransactionDayGroup } from '@/domain/analytics';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { resolveCategoryIcon } from '@/utils/icons';

const props = defineProps<{
  dashboardLimit?: number;
}>();

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const expenseTypeFilterOptions = computed<GlassSelectOption[]>(() => [
  { value: 'all', label: 'Tutti i tipi' },
  ...financeStore.activeTransactionTypes.map((t) => ({
    value: t.id,
    label: t.name,
    icon: resolveCategoryIcon(t.icon),
    colorDot: t.color || '#0066FF',
  })),
]);

const totalTxCount = computed(() => financeStore.filteredTransactions.length);

const displayedGroups = computed<TransactionDayGroup[]>(() => {
  const groups = financeStore.groupedTransactions;
  if (!props.dashboardLimit || totalTxCount.value <= props.dashboardLimit) {
    return groups;
  }

  let remaining = props.dashboardLimit;
  const sliced: TransactionDayGroup[] = [];

  for (const group of groups) {
    if (remaining <= 0) break;
    const items = group.items.slice(0, remaining);
    if (items.length > 0) {
      sliced.push({ ...group, items });
      remaining -= items.length;
    }
  }
  return sliced;
});
</script>

<template>
  <section
    class="rounded-3xl bg-transparent border-0 p-0 shadow-none md:bg-[var(--card-surface)] md:border md:border-[var(--card-border)] md:p-6 md:shadow-xs"
  >
    <div class="flex flex-wrap items-center justify-between gap-2.5 px-1 md:px-0 mb-3.5 md:mb-4">
      <div class="flex items-center gap-2.5">
        <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">Transazioni</h2>
        <span class="tabular-nums text-xs font-medium text-[var(--ink-muted)]">
          {{ totalTxCount }}
        </span>
      </div>

      <GlassSelect
        v-if="financeStore.activeTransactionTypes.length > 0"
        v-model="financeStore.selectedExpenseTypeId"
        :options="expenseTypeFilterOptions"
        variant="pill"
        aria-label="Filtra per tipo di spesa"
        :min-popover-width="200"
      />
    </div>

    <div
      v-if="displayedGroups.length === 0"
      class="rounded-2xl p-6 text-center bg-[var(--card-surface)] border border-[var(--card-border)] md:bg-[var(--surface-subtle)] md:border-transparent"
    >
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        {{
          financeStore.selectedExpenseTypeId !== 'all'
            ? 'Nessun movimento per questo tipo di spesa'
            : 'Nessuna transazione registrata'
        }}
      </p>
      <button
        v-if="financeStore.selectedExpenseTypeId !== 'all'"
        type="button"
        class="tactile-btn mt-3 min-h-[44px] h-11 px-4 rounded-full bg-[var(--surface-subtle)] md:bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)]"
        @click="financeStore.selectedExpenseTypeId = 'all'"
      >
        Mostra tutti i movimenti
      </button>
      <button
        v-else
        type="button"
        class="tactile-btn mt-3 min-h-[44px] h-11 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold"
        @click="uiStore.openQuickTransaction('expense')"
      >
        Aggiungi movimento
      </button>
    </div>

    <div v-else class="space-y-4 md:space-y-5">
      <div v-for="group in displayedGroups" :key="group.dateKey" class="space-y-2">
        <div class="flex items-center justify-between px-1.5 md:px-1">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ group.label }}
          </h3>
          <span
            class="tabular-nums text-xs font-semibold"
            :class="group.netCents > 0 ? 'text-[#0D9488]' : 'text-[var(--ink-muted)]'"
          >
            {{ formatCentsToEUR(group.netCents, group.netCents > 0) }}
          </span>
        </div>

        <TransitionGroup
          name="tx-list"
          tag="div"
          class="rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] px-3.5 py-0.5 md:bg-transparent md:border-0 md:rounded-none md:px-0 md:py-0 divide-y divide-[var(--card-border)]"
        >
          <TransactionRowItem v-for="tx in group.items" :key="tx.id" :tx="tx" />
        </TransitionGroup>
      </div>

      <div class="pt-1">
        <button
          type="button"
          class="tactile-btn min-h-[44px] h-11 w-full rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] md:bg-[var(--surface-subtle)] md:border-transparent hover:bg-[#0066FF]/10 text-xs sm:text-sm font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center justify-center gap-1.5"
          @click="uiStore.openAllTransactions(uiStore.activeTab)"
        >
          <span>Visualizza tutto</span>
          <ChevronRight class="h-4 w-4" />
        </button>
      </div>
    </div>
  </section>
</template>
