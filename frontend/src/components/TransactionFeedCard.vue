<script setup lang="ts">
import { computed } from 'vue';
import TransactionRowItem from '@/components/transactions/TransactionRowItem.vue';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { resolveCategoryIcon } from '@/utils/icons';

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
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-2.5 mb-4">
      <div class="flex items-center gap-2.5">
        <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">Transazioni</h2>
        <span class="tabular-nums text-xs font-medium text-[var(--ink-muted)]">
          {{ financeStore.filteredTransactions.length }}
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
      v-if="financeStore.groupedTransactions.length === 0"
      class="rounded-2xl p-6 text-center bg-[var(--surface-subtle)]"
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
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)]"
        @click="financeStore.selectedExpenseTypeId = 'all'"
      >
        Mostra tutti i movimenti
      </button>
      <button
        v-else
        type="button"
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold"
        @click="uiStore.openQuickTransaction('expense')"
      >
        Aggiungi movimento
      </button>
    </div>

    <div v-else class="space-y-5">
      <div v-for="group in financeStore.groupedTransactions" :key="group.dateKey" class="space-y-2">
        <div class="flex items-center justify-between px-1">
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

        <div class="divide-y divide-[var(--card-border)]">
          <TransactionRowItem v-for="tx in group.items" :key="tx.id" :tx="tx" />
        </div>
      </div>
    </div>
  </section>
</template>
