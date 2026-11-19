import { computed, ref } from 'vue';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { computeSelectedTransactionsTotalPure } from '@/domain/analytics';
import { formatCentsToEUR } from '@/domain/money';
import { normalizeMonthlyCents } from '@/domain/recurrence';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

export function useBatchBarState() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();
  const multi = useMultiSelection();
  const isUpdatingBatch = ref(false);

  const countLabel = computed(() => {
    switch (multi.selectionScope.value) {
      case 'transactions':
        return multi.selectionCount.value === 1 ? 'selezionata' : 'selezionate';
      case 'budgets':
        return 'budget';
      case 'recurring':
        return multi.selectionCount.value === 1 ? 'ricorrenza' : 'ricorrenze';
      case 'categories':
        return multi.selectionCount.value === 1 ? 'categoria' : 'categorie';
      default:
        return multi.selectionCount.value === 1 ? 'elemento' : 'elementi';
    }
  });

  const selectedBudgetLimitCents = computed(() =>
    multi.selectedBudgets.value.reduce((sum, b) => sum + Math.trunc(b.amount_limit), 0),
  );
  const activeBudgetIds = computed(() =>
    multi.selectedBudgets.value.filter((b) => !b.archived).map((b) => b.id),
  );
  const archivedBudgetIds = computed(() =>
    multi.selectedBudgets.value.filter((b) => Boolean(b.archived)).map((b) => b.id),
  );
  const activeRuleIds = computed(() =>
    multi.selectedRecurringRules.value.filter((r) => r.active).map((r) => r.id),
  );
  const pausedRuleIds = computed(() =>
    multi.selectedRecurringRules.value.filter((r) => !r.active).map((r) => r.id),
  );

  const selectedTaxonomy = computed<Array<{ id: string; archived?: boolean }>>(() => {
    const scope = multi.selectionScope.value;
    if (scope === 'categories') return multi.selectedCategories.value;
    if (scope === 'account_types') return multi.selectedAccountTypes.value;
    if (scope === 'transaction_types') return multi.selectedTransactionTypes.value;
    return [];
  });
  const activeTaxonomyIds = computed(() =>
    selectedTaxonomy.value.filter((i) => !i.archived).map((i) => i.id),
  );
  const archivedTaxonomyIds = computed(() =>
    selectedTaxonomy.value.filter((i) => Boolean(i.archived)).map((i) => i.id),
  );

  const barSummary = computed<{ label: string; value: string; positive: boolean } | null>(() => {
    const scope = multi.selectionScope.value;
    if (scope === 'transactions') {
      const s = multi.selectedTransactionsSummary.value;
      return {
        label: s.isVolumeOnly ? 'Volume' : 'Totale',
        value: formatCentsToEUR(s.displayCents, s.isPositive),
        positive: s.isPositive,
      };
    }
    if (scope === 'budgets') {
      return { label: 'Limite', value: formatCentsToEUR(selectedBudgetLimitCents.value), positive: false };
    }
    if (scope === 'recurring') {
      const m = multi.selectedRecurringMonthlyCents.value;
      return { label: 'Flusso/mese', value: formatCentsToEUR(m, m > 0), positive: m > 0 };
    }
    return null;
  });

  const showArchiveAction = computed(
    () => activeBudgetIds.value.length > 0 || activeTaxonomyIds.value.length > 0,
  );
  const showRestoreAction = computed(
    () => archivedBudgetIds.value.length > 0 || archivedTaxonomyIds.value.length > 0,
  );

  const confirmTitle = computed(() => {
    const state = multi.confirmDeleteState.value;
    if (!state) return '';
    const n = state.ids.length;
    if (state.scope === 'transactions') return n === 1 ? 'Elimina transazione' : `Elimina ${n} transazioni`;
    if (state.scope === 'budgets') return n === 1 ? 'Elimina budget' : `Elimina ${n} budget`;
    if (state.scope === 'recurring') return n === 1 ? 'Elimina ricorrenza' : `Elimina ${n} ricorrenze`;
    return n === 1 ? 'Elimina elemento' : `Elimina ${n} elementi`;
  });

  const confirmAmountMeta = computed(() => {
    const state = multi.confirmDeleteState.value;
    if (!state) return null;
    const idSet = new Set(state.ids);
    if (state.scope === 'transactions') {
      const txs = financeStore.transactions.filter((t) => idSet.has(t.id));
      const scope = uiStore.selectedAccountId === 'all' ? 'all' : financeStore.selectedAccountScopeIds;
      const summary = computeSelectedTransactionsTotalPure(txs, scope);
      return {
        label: summary.isVolumeOnly ? 'Volume selezionato' : 'Totale netto selezionato',
        formatted: formatCentsToEUR(summary.displayCents, summary.isPositive),
        positive: summary.isPositive,
      };
    }
    if (state.scope === 'budgets') {
      const total = financeStore.budgets
        .filter((b) => idSet.has(b.id))
        .reduce((sum, b) => sum + Math.trunc(b.amount_limit), 0);
      return { label: 'Limite complessivo', formatted: formatCentsToEUR(total), positive: false };
    }
    if (state.scope === 'recurring') {
      const monthly = financeStore.recurringRules
        .filter((r) => idSet.has(r.id))
        .reduce((sum, r) => {
          const val = normalizeMonthlyCents(financeStore.getRuleAccountCents(r), r.frequency);
          return sum + (r.type === 'income' ? val : -val);
        }, 0);
      return { label: 'Impatto mensile stimato', formatted: formatCentsToEUR(monthly, monthly > 0), positive: monthly > 0 };
    }
    return null;
  });

  const confirmBodyText = computed(() => {
    const scope = multi.confirmDeleteState.value?.scope;
    if (scope === 'transactions') {
      return 'I movimenti selezionati verranno contrassegnati come eliminati e rimossi in modo sincronizzato su tutti i tuoi dispositivi.';
    }
    if (scope === 'budgets') {
      return 'I budget selezionati verranno rimossi definitivamente e la modifica verrà sincronizzata su tutti i tuoi dispositivi.';
    }
    if (scope === 'recurring') {
      return 'Le regole ricorrenti selezionate verranno eliminate definitivamente; i movimenti già registrati resteranno nello storico.';
    }
    return 'Gli elementi non collegati verranno eliminati definitivamente; eventuali elementi già usati in movimenti, conti o budget verranno archiviati per preservarne lo storico.';
  });

  async function handleBatchArchive(archived: boolean): Promise<void> {
    if (isUpdatingBatch.value) return;
    isUpdatingBatch.value = true;
    try {
      const scope = multi.selectionScope.value;
      const budgetIds = archived ? activeBudgetIds.value : archivedBudgetIds.value;
      const taxIds = archived ? activeTaxonomyIds.value : archivedTaxonomyIds.value;
      if (scope === 'budgets' && budgetIds.length > 0) await financeStore.setBudgetsArchived(budgetIds, archived);
      else if (scope === 'categories' && taxIds.length > 0) await financeStore.setCategoriesArchived(taxIds, archived);
      else if (scope === 'account_types' && taxIds.length > 0) await financeStore.setAccountTypesArchived(taxIds, archived);
      else if (scope === 'transaction_types' && taxIds.length > 0) await financeStore.setTransactionTypesArchived(taxIds, archived);
      multi.clearSelection();
    } finally {
      isUpdatingBatch.value = false;
    }
  }

  async function handleBatchRecurringActive(active: boolean): Promise<void> {
    if (isUpdatingBatch.value) return;
    const ids = active ? pausedRuleIds.value : activeRuleIds.value;
    if (ids.length === 0) return;
    isUpdatingBatch.value = true;
    try {
      await financeStore.setRecurringRulesActive(ids, active);
      multi.clearSelection();
    } finally {
      isUpdatingBatch.value = false;
    }
  }

  return {
    ...multi,
    isUpdatingBatch,
    countLabel,
    activeRuleIds,
    pausedRuleIds,
    barSummary,
    showArchiveAction,
    showRestoreAction,
    confirmTitle,
    confirmAmountMeta,
    confirmBodyText,
    handleBatchArchive,
    handleBatchRecurringActive,
  };
}
