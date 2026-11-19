<script setup lang="ts">
import { computed } from 'vue';
import { ArrowLeft, Plus, RotateCcw, Search, X } from 'lucide-vue-next';
import TransactionRowItem from '@/components/transactions/TransactionRowItem.vue';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import {
  TRANSACTION_TYPE_FILTERS,
  useTransactionFilters,
} from '@/composables/useTransactionFilters';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const {
  searchQuery,
  selectedType,
  selectedCategoryId,
  accountOptions,
  categoryFilterOptions,
  expenseTypeFilterOptions,
  matchingTransactions,
  groupedResults,
  summaryTotals,
  hasActiveFilters,
  resetFilters,
} = useTransactionFilters();

const orderedMatchingIds = computed(() =>
  groupedResults.value.flatMap((group) => group.items.map((tx) => tx.id)),
);
</script>

<template>
  <div class="max-w-4xl mx-auto space-y-4 md:space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          class="tactile-btn min-h-[44px] px-3.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs sm:text-sm font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 shrink-0"
          @click="uiStore.closeAllTransactions()"
        >
          <ArrowLeft class="h-4 w-4" />
          <span>Indietro</span>
        </button>

        <div class="flex items-center gap-2 min-w-0">
          <h1 class="text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)] truncate">
            Tutte le transazioni
          </h1>
          <span class="tabular-nums px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-muted)] shrink-0">
            {{
              hasActiveFilters
                ? `${matchingTransactions.length}/${financeStore.transactions.length}`
                : matchingTransactions.length
            }}
          </span>
        </div>
      </div>

      <button
        type="button"
        class="tactile-btn min-h-[44px] px-4 rounded-2xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-sm"
        @click="uiStore.openQuickTransaction('expense')"
      >
        <Plus class="h-4 w-4" />
        <span>Movimento</span>
      </button>
    </div>

    <div class="fintech-card rounded-2xl p-3.5 sm:p-4 space-y-3">
      <div class="relative flex items-center">
        <Search class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
        <input
          v-model="searchQuery"
          type="search"
          aria-label="Cerca transazioni"
          placeholder="Cerca esercente, nota, conto, categoria o importo..."
          class="w-full min-h-[44px] h-11 pl-10 pr-11 rounded-xl bg-[var(--surface-subtle)] border border-[var(--card-border)] text-xs sm:text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
        />
        <button
          v-if="searchQuery"
          type="button"
          aria-label="Cancella ricerca"
          class="absolute right-0 h-11 w-11 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          @click="searchQuery = ''"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          v-for="filter in TRANSACTION_TYPE_FILTERS"
          :key="filter.value"
          type="button"
          class="tactile-btn shrink-0 min-h-[44px] md:min-h-[38px] px-3.5 rounded-full text-xs font-semibold transition-colors"
          :class="
            selectedType === filter.value
              ? 'bg-[#0066FF] text-white shadow-xs'
              : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          "
          @click="selectedType = filter.value"
        >
          {{ filter.label }}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div class="flex-1 min-w-[165px]">
          <GlassSelect
            v-model="uiStore.selectedAccountId"
            :options="accountOptions"
            size="md"
            aria-label="Filtra per conto o pocket"
            :min-popover-width="280"
          />
        </div>
        <div class="flex-1 min-w-[165px]">
          <GlassSelect
            v-model="selectedCategoryId"
            :options="categoryFilterOptions"
            size="md"
            aria-label="Filtra per categoria"
            :min-popover-width="230"
          />
        </div>
        <div v-if="financeStore.activeTransactionTypes.length > 0" class="flex-1 min-w-[155px]">
          <GlassSelect
            v-model="financeStore.selectedExpenseTypeId"
            :options="expenseTypeFilterOptions"
            size="md"
            aria-label="Filtra per tipo di spesa"
            :min-popover-width="210"
          />
        </div>
        <button
          v-if="hasActiveFilters"
          type="button"
          class="tactile-btn min-h-[44px] px-3.5 rounded-xl bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1.5 shrink-0"
          @click="resetFilters()"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          <span>Azzera filtri</span>
        </button>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-2 sm:gap-2.5">
      <div class="fintech-card rounded-2xl px-3 sm:px-3.5 py-2.5">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Entrate</div>
        <div class="tabular-nums text-xs sm:text-sm font-bold text-[#0D9488] mt-0.5 truncate">
          {{ formatCentsToEUR(summaryTotals.incomeCents, summaryTotals.incomeCents > 0) }}
        </div>
      </div>
      <div class="fintech-card rounded-2xl px-3 sm:px-3.5 py-2.5">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Uscite</div>
        <div class="tabular-nums text-xs sm:text-sm font-bold text-[var(--ink-primary)] mt-0.5 truncate">
          {{ formatCentsToEUR(-summaryTotals.expenseCents) }}
        </div>
      </div>
      <div class="fintech-card rounded-2xl px-3 sm:px-3.5 py-2.5">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Bilancio</div>
        <div
          class="tabular-nums text-xs sm:text-sm font-bold mt-0.5 truncate"
          :class="summaryTotals.netCents > 0 ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
        >
          {{ formatCentsToEUR(summaryTotals.netCents, summaryTotals.netCents > 0) }}
        </div>
      </div>
    </div>

    <div v-if="groupedResults.length === 0" class="fintech-card rounded-2xl p-8 text-center">
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        {{ hasActiveFilters ? 'Nessun movimento corrisponde ai filtri selezionati' : 'Nessuna transazione registrata' }}
      </p>
      <button
        v-if="hasActiveFilters"
        type="button"
        class="tactile-btn mt-3 min-h-[44px] h-11 px-4 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)]"
        @click="resetFilters()"
      >
        Azzera filtri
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

    <div v-else class="space-y-4">
      <div v-for="group in groupedResults" :key="group.dateKey" class="space-y-2">
        <div class="flex items-center justify-between px-1.5">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ group.label }}
          </h2>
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
          class="fintech-card rounded-2xl px-3.5 sm:px-5 py-0.5 divide-y divide-[var(--card-border)]"
        >
          <TransactionRowItem
            v-for="tx in group.items"
            :key="tx.id"
            :tx="tx"
            :ordered-ids="orderedMatchingIds"
          />
        </TransitionGroup>
      </div>
    </div>
  </div>
</template>
