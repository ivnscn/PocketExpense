import { defineStore } from 'pinia';
import { computed, ref, toRef } from 'vue';
import { useAnalyticsMetrics } from '@/composables/useAnalyticsMetrics';
import { useBudgetRecurringMetrics } from '@/composables/useBudgetRecurringMetrics';
import { db } from '@/db/dexie';
import {
  isAccountIncludedInNetWorthFromMaps,
  resolveAccountTypeFromMaps,
  sortOrderCompare,
} from '@/domain/taxonomy';
import { pb } from '@/services/pocketbase';
import { syncEngine, type SyncStatusSnapshot } from '@/services/syncEngine';
import { createAccountActions } from '@/stores/finance/accountActions';
import { createAccountTypeActions } from '@/stores/finance/accountTypeActions';
import { createBudgetActions } from '@/stores/finance/budgetActions';
import { createCategoryActions } from '@/stores/finance/categoryActions';
import { createRecurringActions } from '@/stores/finance/recurringActions';
import { createTransactionActions } from '@/stores/finance/transactionActions';
import { createTransactionTypeActions } from '@/stores/finance/transactionTypeActions';
import { useUiStore } from '@/stores/ui';
import type {
  Account,
  Budget,
  Category,
  CustomAccountType,
  CustomTransactionType,
  RecurringRule,
  Transaction,
} from '@/types/models';

export type {
  BudgetProgressItem,
  CategoryBreakdownItem,
  DailyCashflowPoint,
  ExpenseTypeBreakdownItem,
  MonthlyComparisonPoint,
  TransactionDayGroup,
  UsageStats,
} from '@/composables/useAnalyticsMetrics';

function toIdMap<T extends { id: string }>(items: T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) map.set(item.id, item);
  return map;
}

export const useFinanceStore = defineStore('finance', () => {
  const accountTypes = ref<CustomAccountType[]>([]);
  const transactionTypes = ref<CustomTransactionType[]>([]);
  const accounts = ref<Account[]>([]);
  const categories = ref<Category[]>([]);
  const transactions = ref<Transaction[]>([]);
  const budgets = ref<Budget[]>([]);
  const recurringRules = ref<RecurringRule[]>([]);
  const pendingOutboxIds = ref<Set<string>>(new Set());
  const selectedExpenseTypeId = ref<string>('all');

  const syncStatus = ref<SyncStatusSnapshot>({
    state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
    pendingCount: 0,
    failedCount: 0,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    lastSyncedAt: null,
    lastError: null,
  });

  let syncUnsubscribe: (() => void) | null = null;
  const uiStore = useUiStore();

  function initSyncListener(): void {
    if (syncUnsubscribe) return;
    syncUnsubscribe = syncEngine.subscribe((snapshot, dataChanged) => {
      syncStatus.value = snapshot;
      if (dataChanged) void loadFromDexie();
      else void refreshPendingIds();
    });
  }

  async function refreshPendingIds(): Promise<void> {
    const outbox = await db.outbox.toArray();
    pendingOutboxIds.value = new Set(outbox.map((item) => item.id));
  }

  async function loadFromDexie(): Promise<void> {
    const uid = pb.authStore.record?.id;
    const byUser = <T extends { user: string }>(list: T[]) => (uid ? list.filter((x) => x.user === uid) : list);

    const [accTypeList, txTypeList, accList, catList, txList, budgetList, recurringList, outboxList] =
      await Promise.all([
        db.account_types.toArray(),
        db.transaction_types.toArray(),
        db.accounts.toArray(),
        db.categories.toArray(),
        db.transactions.toArray(),
        db.budgets.toArray(),
        db.recurring_rules.toArray(),
        db.outbox.toArray(),
      ]);

    accountTypes.value = byUser(accTypeList).sort(sortOrderCompare);
    transactionTypes.value = byUser(txTypeList).sort(sortOrderCompare);
    accounts.value = byUser(accList).sort(sortOrderCompare);
    categories.value = byUser(catList).sort(sortOrderCompare);
    transactions.value = byUser(txList)
      .filter((t) => !t.deleted_at)
      .sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));
    budgets.value = byUser(budgetList).sort((a, b) => {
      const orderA = a.sort_order && a.sort_order > 0 ? a.sort_order : 9999;
      const orderB = b.sort_order && b.sort_order > 0 ? b.sort_order : 9999;
      return orderA !== orderB ? orderA - orderB : (a.name || '').localeCompare(b.name || '', 'it');
    });
    recurringRules.value = byUser(recurringList).sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      const cmp = a.next_run_date.slice(0, 10).localeCompare(b.next_run_date.slice(0, 10));
      return cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'it');
    });
    pendingOutboxIds.value = new Set(outboxList.map((o) => o.id));
  }

  function resetState(): void {
    accountTypes.value = [];
    transactionTypes.value = [];
    accounts.value = [];
    categories.value = [];
    transactions.value = [];
    budgets.value = [];
    recurringRules.value = [];
    pendingOutboxIds.value = new Set();
    selectedExpenseTypeId.value = 'all';
  }

  const activeAccountTypes = computed(() => accountTypes.value.filter((t) => !t.archived));
  const archivedAccountTypes = computed(() => accountTypes.value.filter((t) => t.archived));
  const activeTransactionTypes = computed(() => transactionTypes.value.filter((t) => !t.archived));
  const archivedTransactionTypes = computed(() => transactionTypes.value.filter((t) => t.archived));
  const activeCategories = computed(() => categories.value.filter((c) => !c.archived));
  const archivedCategories = computed(() => categories.value.filter((c) => c.archived));
  const activeAccounts = computed(() => accounts.value.filter((a) => !a.archived));
  const archivedAccounts = computed(() => accounts.value.filter((a) => a.archived));
  const activeBudgets = computed(() => budgets.value.filter((b) => !b.archived));
  const archivedBudgets = computed(() => budgets.value.filter((b) => Boolean(b.archived)));

  const accountTypeById = computed(() => toIdMap(accountTypes.value));
  const accountTypeByCode = computed(() => {
    const map = new Map<string, CustomAccountType>();
    for (const t of accountTypes.value) if (t.code) map.set(t.code, t);
    return map;
  });
  const transactionTypeById = computed(() => toIdMap(transactionTypes.value));
  const categoryById = computed(() => toIdMap(categories.value));
  const accountById = computed(() => toIdMap(accounts.value));
  const recurringRuleById = computed(() => toIdMap(recurringRules.value));

  const resolveAccountType = (account: Account) =>
    resolveAccountTypeFromMaps(account, accountTypeById.value, accountTypeByCode.value);
  const isAccountIncludedInNetWorth = (account: Account) =>
    isAccountIncludedInNetWorthFromMaps(account, accountTypeById.value, accountTypeByCode.value);

  const selectedAccountIdRef = toRef(uiStore, 'selectedAccountId');
  const includeChildAccountsInViewRef = toRef(uiStore, 'includeChildAccountsInView');

  const analyticsMetrics = useAnalyticsMetrics({
    accounts,
    activeAccounts,
    transactions,
    categoryById,
    transactionTypeById,
    selectedExpenseTypeId,
    selectedAccountId: selectedAccountIdRef,
    includeChildAccountsInView: includeChildAccountsInViewRef,
    isAccountIncludedInNetWorth,
  });

  const budgetRecurringMetrics = useBudgetRecurringMetrics({
    activeBudgets, archivedBudgets, transactions, recurringRules, accountById, categoryById, transactionTypeById,
  });

  const txActions = createTransactionActions({ transactions, loadFromDexie });
  const accountActions = createAccountActions({
    accounts, accountTypeById, accountTypeByCode, resolveAccountType, loadFromDexie, selectedAccountId: selectedAccountIdRef,
  });
  const budgetActions = createBudgetActions({ budgets, loadFromDexie });
  const categoryActions = createCategoryActions({
    categories, transactions, recurringRules, budgets, loadFromDexie,
  });
  const accountTypeActions = createAccountTypeActions({
    accountTypes, accounts, accountTypeById, resolveAccountType, loadFromDexie,
  });
  const transactionTypeActions = createTransactionTypeActions({
    transactionTypes, transactions, recurringRules, budgets, selectedExpenseTypeId, loadFromDexie,
  });
  const recurringActions = createRecurringActions({ loadFromDexie });

  return {
    accountTypes, transactionTypes, accounts, categories, transactions, budgets, recurringRules,
    pendingOutboxIds, selectedExpenseTypeId, syncStatus,
    activeAccountTypes, archivedAccountTypes, activeTransactionTypes, archivedTransactionTypes,
    activeCategories, archivedCategories, activeAccounts, archivedAccounts, activeBudgets, archivedBudgets,
    accountTypeById, accountTypeByCode, transactionTypeById, categoryById, accountById, recurringRuleById,
    resolveAccountType, isAccountIncludedInNetWorth,
    ...analyticsMetrics,
    ...budgetRecurringMetrics,
    initSyncListener, loadFromDexie, resetState,
    ...txActions, ...accountActions, ...budgetActions, ...categoryActions,
    ...accountTypeActions, ...transactionTypeActions, ...recurringActions,
  };
});
