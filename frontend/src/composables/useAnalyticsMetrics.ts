import { computed, ref, type ComputedRef, type Ref } from 'vue';
import {
  type CategoryBreakdownItem,
  type ExpenseTypeBreakdownItem,
  buildDailyCashflowSeriesPure,
  buildGroupedTransactionsPure,
  buildMultiMonthSeriesPure,
  computeExpenseGrouping,
  computeMonthStatsPure,
} from '@/domain/analytics';
import { formatMonthLabel } from '@/domain/recurrence';
import type { Account, Category, CustomTransactionType, Transaction } from '@/types/models';

export type {
  BudgetProgressItem,
  CategoryBreakdownItem,
  DailyCashflowPoint,
  ExpenseTypeBreakdownItem,
  MonthlyComparisonPoint,
  TransactionDayGroup,
  UsageStats,
} from '@/domain/analytics';

export function useAnalyticsMetrics(deps: {
  accounts: Ref<Account[]>;
  activeAccounts: ComputedRef<Account[]>;
  transactions: Ref<Transaction[]>;
  categoryById: ComputedRef<Map<string, Category>>;
  transactionTypeById: ComputedRef<Map<string, CustomTransactionType>>;
  selectedExpenseTypeId: Ref<string>;
  selectedAccountId: Ref<string>;
  isAccountIncludedInNetWorth: (acc: Account) => boolean;
}) {
  const accountBalancesCents = computed<Map<string, number>>(() => {
    const map = new Map<string, number>();
    for (const acc of deps.accounts.value) {
      map.set(acc.id, Math.trunc(acc.initial_balance || 0));
    }
    for (const tx of deps.transactions.value) {
      if (tx.deleted_at) continue;
      const amt = Math.trunc(tx.amount);
      if (tx.type === 'income') {
        map.set(tx.account, (map.get(tx.account) ?? 0) + amt);
      } else if (tx.type === 'expense') {
        map.set(tx.account, (map.get(tx.account) ?? 0) - amt);
      } else if (tx.type === 'transfer') {
        map.set(tx.account, (map.get(tx.account) ?? 0) - amt);
        if (tx.to_account) map.set(tx.to_account, (map.get(tx.to_account) ?? 0) + amt);
      }
    }
    return map;
  });

  const totalNetWorthCents = computed<number>(() =>
    deps.activeAccounts.value.reduce(
      (sum, acc) =>
        sum + (deps.isAccountIncludedInNetWorth(acc) ? (accountBalancesCents.value.get(acc.id) ?? 0) : 0),
      0,
    ),
  );

  const excludedNetWorthCents = computed<number>(() =>
    deps.activeAccounts.value.reduce(
      (sum, acc) =>
        sum + (!deps.isAccountIncludedInNetWorth(acc) ? (accountBalancesCents.value.get(acc.id) ?? 0) : 0),
      0,
    ),
  );

  const totalAllActiveBalanceCents = computed<number>(
    () => totalNetWorthCents.value + excludedNetWorthCents.value,
  );

  const displayedBalanceCents = computed<number>(() =>
    deps.selectedAccountId.value === 'all'
      ? totalNetWorthCents.value
      : (accountBalancesCents.value.get(deps.selectedAccountId.value) ?? 0),
  );

  const accountFilteredTransactions = computed<Transaction[]>(() => {
    const selected = deps.selectedAccountId.value;
    if (selected === 'all') return deps.transactions.value;
    return deps.transactions.value.filter(
      (tx) => tx.account === selected || tx.to_account === selected,
    );
  });

  const filteredTransactions = computed<Transaction[]>(() => {
    const expType = deps.selectedExpenseTypeId.value;
    if (expType === 'all') return accountFilteredTransactions.value;
    return accountFilteredTransactions.value.filter(
      (tx) => tx.expense_type === expType || (tx.tags?.includes(expType) ?? false),
    );
  });

  const currentMonthKey = computed<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const analyticsMonthKey = ref<string>(currentMonthKey.value);
  const analyticsMonthLabel = computed<string>(() => formatMonthLabel(analyticsMonthKey.value, false));

  function shiftAnalyticsMonth(deltaMonths: number): void {
    const [yStr, mStr] = analyticsMonthKey.value.split('-');
    const d = new Date(
      Number.parseInt(yStr ?? '2026', 10),
      Number.parseInt(mStr ?? '1', 10) - 1 + deltaMonths,
      1,
    );
    analyticsMonthKey.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function resetAnalyticsMonth(): void {
    analyticsMonthKey.value = currentMonthKey.value;
  }

  const currentMonthStats = computed(() =>
    computeMonthStatsPure(
      currentMonthKey.value,
      accountFilteredTransactions.value,
      deps.selectedAccountId.value,
    ),
  );

  const analyticsMonthStats = computed(() =>
    computeMonthStatsPure(
      analyticsMonthKey.value,
      filteredTransactions.value,
      deps.selectedAccountId.value,
    ),
  );

  const analyticsCategoryBreakdown = computed<CategoryBreakdownItem[]>(() => {
    const { grouped, totalExpenseCents } = computeExpenseGrouping(
      filteredTransactions.value,
      analyticsMonthKey.value,
      (tx) => tx.category || 'uncategorized',
    );
    return Array.from(grouped.entries())
      .map(([catId, data]) => {
        const cat = deps.categoryById.value.get(catId);
        return {
          categoryId: catId,
          name: cat?.name ?? 'Altre spese',
          icon: cat?.icon ?? 'circle-dollar-sign',
          color: cat?.color ?? '#64748B',
          totalCents: data.totalCents,
          txCount: data.txCount,
          percent:
            totalExpenseCents > 0 ? Math.round((data.totalCents * 1000) / totalExpenseCents) / 10 : 0,
        };
      })
      .sort((a, b) => b.totalCents - a.totalCents);
  });

  const analyticsExpenseTypeBreakdown = computed<ExpenseTypeBreakdownItem[]>(() => {
    const { grouped, totalExpenseCents } = computeExpenseGrouping(
      accountFilteredTransactions.value,
      analyticsMonthKey.value,
      (tx) => tx.expense_type || 'unclassified',
    );
    return Array.from(grouped.entries())
      .map(([typeId, data]) => {
        const txType = deps.transactionTypeById.value.get(typeId);
        return {
          typeId,
          name: txType?.name ?? 'Non classificata',
          icon: txType?.icon ?? 'tag',
          color: txType?.color ?? '#475569',
          totalCents: data.totalCents,
          txCount: data.txCount,
          percent:
            totalExpenseCents > 0 ? Math.round((data.totalCents * 1000) / totalExpenseCents) / 10 : 0,
        };
      })
      .sort((a, b) => b.totalCents - a.totalCents);
  });

  const multiMonthComparisonSeries = computed(() =>
    buildMultiMonthSeriesPure(
      analyticsMonthKey.value,
      filteredTransactions.value,
      deps.selectedAccountId.value,
    ),
  );

  const monthlyCashflowSeries = computed(() =>
    buildDailyCashflowSeriesPure(accountFilteredTransactions.value, deps.selectedAccountId.value),
  );

  const groupedTransactions = computed(() =>
    buildGroupedTransactionsPure(filteredTransactions.value, deps.selectedAccountId.value),
  );

  return {
    accountBalancesCents,
    totalNetWorthCents,
    excludedNetWorthCents,
    totalAllActiveBalanceCents,
    displayedBalanceCents,
    accountFilteredTransactions,
    filteredTransactions,
    currentMonthKey,
    currentMonthStats,
    analyticsMonthKey,
    analyticsMonthLabel,
    analyticsMonthStats,
    analyticsCategoryBreakdown,
    analyticsExpenseTypeBreakdown,
    multiMonthComparisonSeries,
    monthlyCashflowSeries,
    groupedTransactions,
    shiftAnalyticsMonth,
    resetAnalyticsMonth,
  };
}
