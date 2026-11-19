<script setup lang="ts">
import { computed, ref } from 'vue';
import { Archive, ArchiveRestore, Trash2, X } from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { computeSelectedTransactionsTotalPure } from '@/domain/analytics';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const {
  selectionScope,
  selectedIds,
  selectionCount,
  hasSelection,
  selectedTransactionsSummary,
  selectedBudgets,
  confirmDeleteState,
  isDeletingBatch,
  clearSelection,
  requestDeleteConfirmation,
  cancelDeleteConfirmation,
  executeConfirmedDelete,
} = useMultiSelection();

const isUpdatingArchive = ref(false);

const countLabel = computed(() => {
  if (selectionScope.value === 'transactions') {
    return selectionCount.value === 1 ? 'selezionata' : 'selezionate';
  }
  return 'budget';
});

const selectedBudgetLimitCents = computed(() =>
  selectedBudgets.value.reduce((sum, b) => sum + Math.trunc(b.amount_limit), 0),
);

const activeSelectedBudgetIds = computed(() =>
  selectedBudgets.value.filter((b) => !b.archived).map((b) => b.id),
);

const archivedSelectedBudgetIds = computed(() =>
  selectedBudgets.value.filter((b) => Boolean(b.archived)).map((b) => b.id),
);

const confirmTitle = computed(() => {
  const state = confirmDeleteState.value;
  if (!state) return '';
  if (state.scope === 'transactions') {
    return state.ids.length === 1
      ? 'Elimina transazione'
      : `Elimina ${state.ids.length} transazioni`;
  }
  return state.ids.length === 1 ? 'Elimina budget' : `Elimina ${state.ids.length} budget`;
});

const confirmAmountMeta = computed(() => {
  const state = confirmDeleteState.value;
  if (!state) return null;
  const idSet = new Set(state.ids);
  if (state.scope === 'transactions') {
    const txs = financeStore.transactions.filter((t) => idSet.has(t.id));
    const scope =
      uiStore.selectedAccountId === 'all' ? 'all' : financeStore.selectedAccountScopeIds;
    const summary = computeSelectedTransactionsTotalPure(txs, scope);
    return {
      label: summary.isVolumeOnly ? 'Volume selezionato' : 'Totale netto selezionato',
      formatted: formatCentsToEUR(summary.displayCents, summary.isPositive),
      positive: summary.isPositive,
    };
  }
  const budgets = financeStore.budgets.filter((b) => idSet.has(b.id));
  const totalLimit = budgets.reduce((sum, b) => sum + Math.trunc(b.amount_limit), 0);
  return {
    label: 'Limite complessivo',
    formatted: formatCentsToEUR(totalLimit),
    positive: false,
  };
});

async function handleBatchArchive(archived: boolean): Promise<void> {
  if (isUpdatingArchive.value) return;
  const ids = archived ? activeSelectedBudgetIds.value : archivedSelectedBudgetIds.value;
  if (ids.length === 0) return;
  isUpdatingArchive.value = true;
  try {
    await financeStore.setBudgetsArchived(ids, archived);
    clearSelection();
  } finally {
    isUpdatingArchive.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="hasSelection && selectionScope"
      role="region"
      aria-label="Azioni selezione multipla"
      class="fixed left-1/2 xl:left-[calc(50%+128px)] -translate-x-1/2 bottom-[calc(84px+env(safe-area-inset-bottom))] md:bottom-6 z-40 max-w-[calc(100vw-24px)] liquid-glass liquid-glass-popover rounded-full px-3 py-1.5 sm:px-4 sm:py-2 flex items-center gap-2 sm:gap-3"
    >
      <span
        class="tabular-nums h-7 px-2.5 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white text-xs font-semibold inline-flex items-center shrink-0"
      >
        {{ selectionCount }} {{ countLabel }}
      </span>

      <div class="hidden sm:flex items-center gap-1.5 pr-1 border-r border-[var(--card-border)] shrink-0">
        <span class="text-[11px] font-medium text-[var(--ink-muted)]">
          {{
            selectionScope === 'transactions'
              ? selectedTransactionsSummary.isVolumeOnly
                ? 'Volume'
                : 'Totale'
              : 'Limite'
          }}
        </span>
        <span
          class="tabular-nums text-xs sm:text-sm font-bold"
          :class="
            selectionScope === 'transactions' && selectedTransactionsSummary.isPositive
              ? 'text-[#0D9488]'
              : 'text-[var(--ink-primary)]'
          "
        >
          {{
            selectionScope === 'transactions'
              ? formatCentsToEUR(
                  selectedTransactionsSummary.displayCents,
                  selectedTransactionsSummary.isPositive,
                )
              : formatCentsToEUR(selectedBudgetLimitCents)
          }}
        </span>
      </div>

      <template v-if="selectionScope === 'budgets'">
        <button
          v-if="activeSelectedBudgetIds.length > 0"
          type="button"
          :disabled="isUpdatingArchive"
          class="tactile-btn h-8 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/12 text-xs font-semibold text-[var(--ink-primary)] hover:text-[#0066FF] dark:hover:text-[#3B82F6] inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          @click="handleBatchArchive(true)"
        >
          <Archive class="h-3.5 w-3.5" />
          <span>Archivia</span>
        </button>

        <button
          v-if="archivedSelectedBudgetIds.length > 0"
          type="button"
          :disabled="isUpdatingArchive"
          class="tactile-btn h-8 px-3 rounded-full bg-[#0D9488]/12 hover:bg-[#0D9488] text-xs font-semibold text-[#0D9488] hover:text-white inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          @click="handleBatchArchive(false)"
        >
          <ArchiveRestore class="h-3.5 w-3.5" />
          <span>Ripristina</span>
        </button>
      </template>

      <button
        type="button"
        class="tactile-btn h-8 px-3 rounded-full bg-[#E11D48]/12 hover:bg-[#E11D48] text-xs font-semibold text-[#E11D48] hover:text-white inline-flex items-center gap-1.5 shrink-0 transition-colors"
        @click="requestDeleteConfirmation(selectionScope, Array.from(selectedIds))"
      >
        <Trash2 class="h-3.5 w-3.5" />
        <span>Elimina</span>
      </button>

      <button
        type="button"
        aria-label="Deseleziona tutto"
        title="Deseleziona tutto (Esc)"
        class="tactile-btn h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
        @click="clearSelection()"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </div>
  </Teleport>

  <GlassModal
    :open="Boolean(confirmDeleteState)"
    :title="confirmTitle"
    max-width-class="md:max-w-[420px]"
    :closeable="!isDeletingBatch"
    @close="cancelDeleteConfirmation()"
  >
    <div v-if="confirmDeleteState" class="space-y-4">
      <div
        v-if="confirmAmountMeta"
        class="rounded-2xl px-4 py-3 bg-[var(--surface-subtle)] flex items-center justify-between gap-3"
      >
        <span class="text-xs font-medium text-[var(--ink-muted)]">
          {{ confirmAmountMeta.label }}
        </span>
        <span
          class="tabular-nums text-sm font-bold"
          :class="confirmAmountMeta.positive ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
        >
          {{ confirmAmountMeta.formatted }}
        </span>
      </div>

      <p class="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
        {{
          confirmDeleteState.scope === 'transactions'
            ? 'I movimenti selezionati verranno contrassegnati come eliminati e rimossi in modo sincronizzato su tutti i tuoi dispositivi.'
            : 'I budget selezionati verranno rimossi definitivamente e la modifica verrà sincronizzata su tutti i tuoi dispositivi.'
        }}
      </p>

      <div class="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          :disabled="isDeletingBatch"
          class="tactile-btn flex-1 h-11 rounded-xl bg-[var(--surface-subtle)] text-xs sm:text-sm font-semibold text-[var(--ink-primary)] disabled:opacity-50"
          @click="cancelDeleteConfirmation()"
        >
          Annulla
        </button>
        <button
          type="button"
          :disabled="isDeletingBatch"
          class="tactile-btn flex-1 h-11 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          @click="executeConfirmedDelete()"
        >
          <Trash2 class="h-4 w-4" />
          <span>{{ isDeletingBatch ? 'Eliminazione...' : 'Conferma elimina' }}</span>
        </button>
      </div>
    </div>
  </GlassModal>
</template>
