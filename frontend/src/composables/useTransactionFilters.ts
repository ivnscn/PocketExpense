import { computed, ref } from 'vue';
import type { GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useHeroAccountOptions } from '@/composables/useHeroAccountOptions';
import { buildGroupedTransactionsPure, type AccountScope } from '@/domain/analytics';
import { formatCentsToEUR, parseCurrencyInputToCents } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { TransactionType } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

export type TransactionTypeFilter = 'all' | TransactionType;

export const TRANSACTION_TYPE_FILTERS: ReadonlyArray<{
  value: TransactionTypeFilter;
  label: string;
}> = [
  { value: 'all', label: 'Tutti' },
  { value: 'expense', label: 'Uscite' },
  { value: 'income', label: 'Entrate' },
  { value: 'transfer', label: 'Giroconti' },
];

export function useTransactionFilters() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();
  const { accountOptions } = useHeroAccountOptions();

  const searchQuery = ref('');
  const selectedType = ref<TransactionTypeFilter>('all');
  const selectedCategoryId = ref<string>('all');

  const categoryFilterOptions = computed<GlassSelectOption[]>(() => [
    { value: 'all', label: 'Tutte le categorie' },
    ...financeStore.activeCategories.map((c) => ({
      value: c.id,
      label: c.name,
      icon: resolveCategoryIcon(c.icon),
      colorDot: c.color || '#0066FF',
    })),
  ]);

  const expenseTypeFilterOptions = computed<GlassSelectOption[]>(() => [
    { value: 'all', label: 'Tutti i tipi' },
    ...financeStore.activeTransactionTypes.map((t) => ({
      value: t.id,
      label: t.name,
      icon: resolveCategoryIcon(t.icon),
      colorDot: t.color || '#0066FF',
    })),
  ]);

  const effectiveScope = computed<AccountScope>(() =>
    uiStore.selectedAccountId === 'all' ? 'all' : financeStore.selectedAccountScopeIds,
  );

  const matchingTransactions = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    const parsedCents = q ? parseCurrencyInputToCents(q) : null;
    const isDigitsOnly = /^\d+$/.test(q);

    return financeStore.filteredTransactions.filter((tx) => {
      if (selectedType.value !== 'all' && tx.type !== selectedType.value) return false;
      if (selectedCategoryId.value !== 'all' && tx.category !== selectedCategoryId.value) return false;
      if (!q) return true;

      const cat = financeStore.categoryById.get(tx.category)?.name.toLowerCase() ?? '';
      const acc = financeStore.accountById.get(tx.account)?.name.toLowerCase() ?? '';
      const toAcc = financeStore.accountById.get(tx.to_account)?.name.toLowerCase() ?? '';
      const expType = tx.expense_type
        ? financeStore.transactionTypeById.get(tx.expense_type)?.name.toLowerCase() ?? ''
        : '';
      const dotAmt = (tx.amount / 100).toFixed(2);
      const commaAmt = dotAmt.replace('.', ',');
      const wholeEuros = String(Math.floor(tx.amount / 100));

      return (
        tx.note.toLowerCase().includes(q) ||
        cat.includes(q) ||
        acc.includes(q) ||
        toAcc.includes(q) ||
        expType.includes(q) ||
        formatCentsToEUR(tx.amount).toLowerCase().includes(q) ||
        dotAmt.includes(q) ||
        commaAmt.includes(q) ||
        (isDigitsOnly && wholeEuros.includes(q)) ||
        (parsedCents !== null && parsedCents === tx.amount)
      );
    });
  });

  const groupedResults = computed(() =>
    buildGroupedTransactionsPure(matchingTransactions.value, effectiveScope.value),
  );

  const summaryTotals = computed(() => {
    let incomeCents = 0;
    let expenseCents = 0;
    const scope = effectiveScope.value;
    for (const tx of matchingTransactions.value) {
      const amt = Math.trunc(tx.amount);
      if (tx.type === 'income') incomeCents += amt;
      else if (tx.type === 'expense') expenseCents += amt;
      else if (tx.type === 'transfer' && typeof scope !== 'string') {
        const fromIn = scope.has(tx.account);
        const toIn = Boolean(tx.to_account && scope.has(tx.to_account));
        if (toIn && !fromIn) incomeCents += amt;
        else if (fromIn && !toIn) expenseCents += amt;
      }
    }
    return { incomeCents, expenseCents, netCents: incomeCents - expenseCents };
  });

  const hasActiveFilters = computed(
    () =>
      searchQuery.value.trim() !== '' ||
      selectedType.value !== 'all' ||
      selectedCategoryId.value !== 'all' ||
      uiStore.selectedAccountId !== 'all' ||
      financeStore.selectedExpenseTypeId !== 'all',
  );

  function resetFilters(): void {
    searchQuery.value = '';
    selectedType.value = 'all';
    selectedCategoryId.value = 'all';
    uiStore.selectedAccountId = 'all';
    financeStore.selectedExpenseTypeId = 'all';
  }

  return {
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
  };
}
