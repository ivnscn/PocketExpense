import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { decryptReceiptBuffer, getActiveVaultKey, restoreVaultKey } from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import { syncEngine, type SyncStatusSnapshot } from '@/services/syncEngine';
import type {
  Account,
  AccountType,
  Budget,
  BudgetPeriod,
  BudgetScopeType,
  Category,
  CategoryType,
  CustomAccountType,
  CustomTransactionType,
  RecurringFrequency,
  RecurringKind,
  RecurringRule,
  RecurringRuleType,
  SupportedCurrency,
  Transaction,
  TransactionType,
} from '@/types/models';
import { computeConvertedAmountCents } from '@/utils/currency';
import { generatePbId } from '@/utils/id';
import { useUiStore } from '@/stores/ui';

export interface TransactionDayGroup {
  dateKey: string;
  label: string;
  netCents: number;
  items: Transaction[];
}

export interface BudgetProgressItem {
  budget: Budget;
  category: Category | undefined;
  categories: Category[];
  expenseType: CustomTransactionType | undefined;
  displayName: string;
  displayIcon: string;
  displayColor: string;
  scopeBadgeLabel: string;
  periodLabel: string;
  baseLimitCents: number;
  rolloverCents: number;
  effectiveLimitCents: number;
  spentCents: number;
  remainingCents: number;
  dailyAllowanceCents: number;
  remainingDays: number;
  percent: number;
  thresholdState: 'normal' | 'warning' | 'danger';
}

export interface DailyCashflowPoint {
  dateKey: string;
  label: string;
  incomeCents: number;
  expenseCents: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  totalCents: number;
  txCount: number;
  percent: number;
}

export interface ExpenseTypeBreakdownItem {
  typeId: string;
  name: string;
  icon: string;
  color: string;
  totalCents: number;
  txCount: number;
  percent: number;
}

export interface MonthlyComparisonPoint {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  savingsRatePct: number;
}

export interface UsageStats {
  transactionsCount: number;
  recurringRulesCount: number;
  budgetsCount: number;
  accountsCount: number;
  totalCount: number;
}

const KNOWN_PB_ACCOUNT_TYPES = new Set([
  'checking',
  'cash',
  'card',
  'savings',
  'investments',
  'meal_vouchers',
  'custom',
]);

function toLocalDateKey(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) {
    return isoOrDate.slice(0, 10);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateToLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYmdToUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10));
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

function inclusiveDaysBetween(startYmd: string, endYmd: string): number {
  const diff = Math.round((parseYmdToUtcMs(endYmd) - parseYmdToUtcMs(startYmd)) / 86_400_000) + 1;
  return Math.max(1, diff);
}

function formatDayGroupLabel(dateKey: string): string {
  const now = new Date();
  const todayKey = toLocalDateKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday.toISOString());

  if (dateKey === todayKey) return 'Oggi';
  if (dateKey === yesterdayKey) return 'Ieri';

  const parts = dateKey.split('-');
  const year = Number.parseInt(parts[0] ?? '2026', 10);
  const month = Number.parseInt(parts[1] ?? '1', 10) - 1;
  const day = Number.parseInt(parts[2] ?? '1', 10);
  const d = new Date(year, month, day);

  const opts: Intl.DateTimeFormatOptions =
    year === now.getFullYear()
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', year: 'numeric' };

  return new Intl.DateTimeFormat('it-IT', opts).format(d);
}

function formatShortDateLabel(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  return new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(dt);
}

function sortOrderCompare<T extends { sort_order?: number; name: string }>(a: T, b: T): number {
  const orderA = Number.isFinite(a.sort_order) && (a.sort_order ?? 0) > 0 ? (a.sort_order ?? 9999) : 9999;
  const orderB = Number.isFinite(b.sort_order) && (b.sort_order ?? 0) > 0 ? (b.sort_order ?? 9999) : 9999;
  if (orderA !== orderB) return orderA - orderB;
  return a.name.localeCompare(b.name, 'it');
}

function getBudgetPeriodWindow(
  budget: Budget,
  now: Date,
): {
  startYmd: string;
  endYmd: string;
  prevStartYmd: string;
  prevEndYmd: string;
  remainingDays: number;
  periodLabel: string;
} {
  const todayYmd = dateToLocalYmd(now);
  const year = now.getFullYear();
  const month0 = now.getMonth();

  switch (budget.period) {
    case 'weekly': {
      const dayOfWeek = (now.getDay() + 6) % 7; // 0 = Monday .. 6 = Sunday
      const start = new Date(year, month0, now.getDate() - dayOfWeek);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
      const prevStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 7);
      const prevEnd = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1);
      return {
        startYmd: dateToLocalYmd(start),
        endYmd: dateToLocalYmd(end),
        prevStartYmd: dateToLocalYmd(prevStart),
        prevEndYmd: dateToLocalYmd(prevEnd),
        remainingDays: Math.max(1, 7 - dayOfWeek),
        periodLabel: 'Settimanale',
      };
    }

    case 'quarterly': {
      const qStartMonth = Math.floor(month0 / 3) * 3;
      const start = new Date(year, qStartMonth, 1);
      const end = new Date(year, qStartMonth + 3, 0);
      const prevStart = new Date(year, qStartMonth - 3, 1);
      const prevEnd = new Date(year, qStartMonth, 0);
      const endYmd = dateToLocalYmd(end);
      return {
        startYmd: dateToLocalYmd(start),
        endYmd,
        prevStartYmd: dateToLocalYmd(prevStart),
        prevEndYmd: dateToLocalYmd(prevEnd),
        remainingDays: inclusiveDaysBetween(todayYmd, endYmd),
        periodLabel: 'Trimestrale',
      };
    }

    case 'yearly': {
      const startYmd = `${year}-01-01`;
      const endYmd = `${year}-12-31`;
      return {
        startYmd,
        endYmd,
        prevStartYmd: `${year - 1}-01-01`,
        prevEndYmd: `${year - 1}-12-31`,
        remainingDays: inclusiveDaysBetween(todayYmd, endYmd),
        periodLabel: 'Annuale',
      };
    }

    case 'custom_range': {
      const defaultStart = dateToLocalYmd(new Date(year, month0, 1));
      const defaultEnd = dateToLocalYmd(new Date(year, month0 + 1, 0));
      const startYmd =
        budget.start_date && /^\d{4}-\d{2}-\d{2}$/.test(budget.start_date)
          ? budget.start_date
          : defaultStart;
      const rawEnd =
        budget.end_date && /^\d{4}-\d{2}-\d{2}$/.test(budget.end_date)
          ? budget.end_date
          : defaultEnd;
      const endYmd = rawEnd >= startYmd ? rawEnd : startYmd;
      const anchor = todayYmd > startYmd ? todayYmd : startYmd;
      const remainingDays = anchor <= endYmd ? inclusiveDaysBetween(anchor, endYmd) : 1;
      return {
        startYmd,
        endYmd,
        prevStartYmd: '',
        prevEndYmd: '',
        remainingDays,
        periodLabel: `${formatShortDateLabel(startYmd)} – ${formatShortDateLabel(endYmd)}`,
      };
    }

    case 'monthly':
    default: {
      const start = new Date(year, month0, 1);
      const end = new Date(year, month0 + 1, 0);
      const prevStart = new Date(year, month0 - 1, 1);
      const prevEnd = new Date(year, month0, 0);
      const endYmd = dateToLocalYmd(end);
      return {
        startYmd: dateToLocalYmd(start),
        endYmd,
        prevStartYmd: dateToLocalYmd(prevStart),
        prevEndYmd: dateToLocalYmd(prevEnd),
        remainingDays: Math.max(1, end.getDate() - now.getDate() + 1),
        periodLabel: 'Mensile',
      };
    }
  }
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

  function initSyncListener(): void {
    if (syncUnsubscribe) return;
    syncUnsubscribe = syncEngine.subscribe((snapshot, dataChanged) => {
      syncStatus.value = snapshot;
      if (dataChanged) {
        void loadFromDexie();
      } else {
        void refreshPendingIds();
      }
    });
  }

  async function refreshPendingIds(): Promise<void> {
    const outbox = await db.outbox.toArray();
    pendingOutboxIds.value = new Set(outbox.map((item) => item.id));
  }

  async function loadFromDexie(): Promise<void> {
    const uid = pb.authStore.record?.id;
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

    accountTypes.value = (uid ? accTypeList.filter((t) => t.user === uid) : accTypeList).sort(
      sortOrderCompare,
    );
    transactionTypes.value = (uid ? txTypeList.filter((t) => t.user === uid) : txTypeList).sort(
      sortOrderCompare,
    );
    accounts.value = (uid ? accList.filter((a) => a.user === uid) : accList).sort(
      sortOrderCompare,
    );
    categories.value = (uid ? catList.filter((c) => c.user === uid) : catList).sort(
      sortOrderCompare,
    );
    transactions.value = (uid ? txList.filter((t) => t.user === uid) : txList)
      .filter((t) => !t.deleted_at)
      .sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));
    budgets.value = (uid ? budgetList.filter((b) => b.user === uid) : budgetList).sort((a, b) => {
      const orderA = a.sort_order && a.sort_order > 0 ? a.sort_order : 9999;
      const orderB = b.sort_order && b.sort_order > 0 ? b.sort_order : 9999;
      if (orderA !== orderB) return orderA - orderB;
      return (a.name || '').localeCompare(b.name || '', 'it');
    });
    recurringRules.value = (uid ? recurringList.filter((r) => r.user === uid) : recurringList).sort(
      (a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        const cmpDate = a.next_run_date.slice(0, 10).localeCompare(b.next_run_date.slice(0, 10));
        if (cmpDate !== 0) return cmpDate;
        return a.name.localeCompare(b.name, 'it');
      },
    );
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

  const activeAccountTypes = computed<CustomAccountType[]>(() =>
    accountTypes.value.filter((t) => !t.archived),
  );
  const archivedAccountTypes = computed<CustomAccountType[]>(() =>
    accountTypes.value.filter((t) => t.archived),
  );

  const activeTransactionTypes = computed<CustomTransactionType[]>(() =>
    transactionTypes.value.filter((t) => !t.archived),
  );
  const archivedTransactionTypes = computed<CustomTransactionType[]>(() =>
    transactionTypes.value.filter((t) => t.archived),
  );

  const activeCategories = computed<Category[]>(() =>
    categories.value.filter((c) => !c.archived),
  );
  const archivedCategories = computed<Category[]>(() =>
    categories.value.filter((c) => c.archived),
  );

  const activeAccounts = computed<Account[]>(() =>
    accounts.value.filter((a) => !a.archived),
  );
  const archivedAccounts = computed<Account[]>(() =>
    accounts.value.filter((a) => a.archived),
  );

  const activeBudgets = computed<Budget[]>(() =>
    budgets.value.filter((b) => !b.archived),
  );

  const accountTypeById = computed<Map<string, CustomAccountType>>(() => {
    const map = new Map<string, CustomAccountType>();
    for (const t of accountTypes.value) {
      map.set(t.id, t);
    }
    return map;
  });

  const accountTypeByCode = computed<Map<string, CustomAccountType>>(() => {
    const map = new Map<string, CustomAccountType>();
    for (const t of accountTypes.value) {
      if (t.code) map.set(t.code, t);
    }
    return map;
  });

  const transactionTypeById = computed<Map<string, CustomTransactionType>>(() => {
    const map = new Map<string, CustomTransactionType>();
    for (const t of transactionTypes.value) {
      map.set(t.id, t);
    }
    return map;
  });

  const categoryById = computed<Map<string, Category>>(() => {
    const map = new Map<string, Category>();
    for (const c of categories.value) {
      map.set(c.id, c);
    }
    return map;
  });

  const accountById = computed<Map<string, Account>>(() => {
    const map = new Map<string, Account>();
    for (const a of accounts.value) {
      map.set(a.id, a);
    }
    return map;
  });

  const recurringRuleById = computed<Map<string, RecurringRule>>(() => {
    const map = new Map<string, RecurringRule>();
    for (const r of recurringRules.value) {
      map.set(r.id, r);
    }
    return map;
  });

  function resolveAccountType(account: Account): CustomAccountType | undefined {
    if (account.account_type) {
      const byId = accountTypeById.value.get(account.account_type);
      if (byId) return byId;
    }
    if (account.type) {
      const byId = accountTypeById.value.get(account.type);
      if (byId) return byId;
      const byCode = accountTypeByCode.value.get(account.type);
      if (byCode) return byCode;
    }
    return undefined;
  }

  function isAccountIncludedInNetWorth(account: Account): boolean {
    if (typeof account.include_in_net_worth === 'boolean') {
      return account.include_in_net_worth;
    }
    const resolvedType = resolveAccountType(account);
    if (resolvedType) {
      return resolvedType.include_in_net_worth;
    }
    return account.type !== 'meal_vouchers';
  }

  function getRuleAccountCents(rule: RecurringRule): number {
    const targetCurrency = accountById.value.get(rule.account)?.currency || 'EUR';
    return computeConvertedAmountCents(
      rule.original_amount,
      rule.original_currency,
      targetCurrency,
      rule.exchange_rate_micros,
    );
  }

  function normalizeMonthlyCents(amountCents: number, frequency: RecurringFrequency): number {
    switch (frequency) {
      case 'weekly':
        return Math.round((amountCents * 52) / 12);
      case 'monthly':
        return amountCents;
      case 'quarterly':
        return Math.round(amountCents / 3);
      case 'yearly':
        return Math.round(amountCents / 12);
    }
  }

  const recurringSummary = computed(() => {
    const now = new Date();
    const plus7 = new Date(now);
    plus7.setDate(now.getDate() + 7);
    const plus7Ymd = toLocalDateKey(plus7.toISOString());

    let monthlyFixedCommitmentCents = 0;
    let monthlyRecurringIncomeCents = 0;
    let upcoming7DaysCents = 0;
    let upcoming7DaysCount = 0;
    let activeSubscriptionsCount = 0;
    let activeDirectDebitsCount = 0;
    let activeIncomeRulesCount = 0;

    for (const rule of recurringRules.value) {
      if (!rule.active) continue;
      const accountCents = getRuleAccountCents(rule);
      const monthlyCents = normalizeMonthlyCents(accountCents, rule.frequency);

      if (rule.type === 'expense') {
        monthlyFixedCommitmentCents += monthlyCents;
        const nextYmd = rule.next_run_date.slice(0, 10);
        if (nextYmd && nextYmd <= plus7Ymd) {
          upcoming7DaysCents += accountCents;
          upcoming7DaysCount += 1;
        }
      } else {
        monthlyRecurringIncomeCents += monthlyCents;
      }

      if (rule.kind === 'subscription') {
        activeSubscriptionsCount += 1;
      } else if (rule.kind === 'direct_debit' || rule.kind === 'installment') {
        activeDirectDebitsCount += 1;
      } else if (rule.kind === 'recurring_income') {
        activeIncomeRulesCount += 1;
      }
    }

    return {
      monthlyFixedCommitmentCents,
      monthlyRecurringIncomeCents,
      upcoming7DaysCents,
      upcoming7DaysCount,
      activeSubscriptionsCount,
      activeDirectDebitsCount,
      activeIncomeRulesCount,
    };
  });

  const accountBalancesCents = computed<Map<string, number>>(() => {
    const map = new Map<string, number>();
    for (const acc of accounts.value) {
      map.set(acc.id, Math.trunc(acc.initial_balance || 0));
    }

    for (const tx of transactions.value) {
      if (tx.deleted_at) continue;
      const amount = Math.trunc(tx.amount);
      if (tx.type === 'income') {
        map.set(tx.account, (map.get(tx.account) ?? 0) + amount);
      } else if (tx.type === 'expense') {
        map.set(tx.account, (map.get(tx.account) ?? 0) - amount);
      } else if (tx.type === 'transfer') {
        map.set(tx.account, (map.get(tx.account) ?? 0) - amount);
        if (tx.to_account) {
          map.set(tx.to_account, (map.get(tx.to_account) ?? 0) + amount);
        }
      }
    }

    return map;
  });

  const totalNetWorthCents = computed<number>(() => {
    let total = 0;
    for (const acc of activeAccounts.value) {
      if (!isAccountIncludedInNetWorth(acc)) continue;
      total += accountBalancesCents.value.get(acc.id) ?? 0;
    }
    return total;
  });

  const excludedNetWorthCents = computed<number>(() => {
    let total = 0;
    for (const acc of activeAccounts.value) {
      if (isAccountIncludedInNetWorth(acc)) continue;
      total += accountBalancesCents.value.get(acc.id) ?? 0;
    }
    return total;
  });

  const totalAllActiveBalanceCents = computed<number>(
    () => totalNetWorthCents.value + excludedNetWorthCents.value,
  );

  const uiStore = useUiStore();

  const displayedBalanceCents = computed<number>(() => {
    const selected = uiStore.selectedAccountId;
    if (selected === 'all') {
      return totalNetWorthCents.value;
    }
    return accountBalancesCents.value.get(selected) ?? 0;
  });

  const accountFilteredTransactions = computed<Transaction[]>(() => {
    const selected = uiStore.selectedAccountId;
    if (selected === 'all') return transactions.value;
    return transactions.value.filter(
      (tx) => tx.account === selected || tx.to_account === selected,
    );
  });

  const filteredTransactions = computed<Transaction[]>(() => {
    const expType = selectedExpenseTypeId.value;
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

  function shiftAnalyticsMonth(deltaMonths: number): void {
    const parts = analyticsMonthKey.value.split('-');
    const year = Number.parseInt(parts[0] ?? '2026', 10);
    const month = Number.parseInt(parts[1] ?? '1', 10);
    const d = new Date(year, month - 1 + deltaMonths, 1);
    analyticsMonthKey.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function resetAnalyticsMonth(): void {
    analyticsMonthKey.value = currentMonthKey.value;
  }

  function formatMonthLabel(monthKey: string, short = false): string {
    const parts = monthKey.split('-');
    const year = Number.parseInt(parts[0] ?? '2026', 10);
    const month = Number.parseInt(parts[1] ?? '1', 10);
    const d = new Date(year, month - 1, 1);
    const formatted = new Intl.DateTimeFormat(
      'it-IT',
      short ? { month: 'short' } : { month: 'long', year: 'numeric' },
    ).format(d);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  const analyticsMonthLabel = computed<string>(() =>
    formatMonthLabel(analyticsMonthKey.value, false),
  );

  function computeMonthStats(monthPrefix: string, txs = accountFilteredTransactions.value) {
    const selected = uiStore.selectedAccountId;
    let incomeCents = 0;
    let expenseCents = 0;

    for (const tx of txs) {
      if (toLocalDateKey(tx.date).slice(0, 7) !== monthPrefix) continue;
      const amt = Math.trunc(tx.amount);

      if (tx.type === 'income') {
        incomeCents += amt;
      } else if (tx.type === 'expense') {
        expenseCents += amt;
      } else if (tx.type === 'transfer' && selected !== 'all') {
        if (tx.to_account === selected) incomeCents += amt;
        if (tx.account === selected) expenseCents += amt;
      }
    }

    const netDeltaCents = incomeCents - expenseCents;
    const savingsRatePct =
      incomeCents > 0
        ? Math.round((netDeltaCents * 100) / incomeCents)
        : expenseCents > 0
          ? -100
          : 0;

    return {
      incomeCents,
      expenseCents,
      netDeltaCents,
      savingsRatePct,
    };
  }

  const currentMonthStats = computed(() =>
    computeMonthStats(currentMonthKey.value, accountFilteredTransactions.value),
  );

  const analyticsMonthStats = computed(() =>
    computeMonthStats(analyticsMonthKey.value, filteredTransactions.value),
  );

  const analyticsCategoryBreakdown = computed<CategoryBreakdownItem[]>(() => {
    const monthPrefix = analyticsMonthKey.value;
    const grouped = new Map<string, { totalCents: number; txCount: number }>();
    let totalExpenseCents = 0;

    for (const tx of filteredTransactions.value) {
      if (tx.type !== 'expense') continue;
      if (toLocalDateKey(tx.date).slice(0, 7) !== monthPrefix) continue;
      const amt = Math.trunc(tx.amount);
      totalExpenseCents += amt;
      const catId = tx.category || 'uncategorized';
      const entry = grouped.get(catId) ?? { totalCents: 0, txCount: 0 };
      entry.totalCents += amt;
      entry.txCount += 1;
      grouped.set(catId, entry);
    }

    const items: CategoryBreakdownItem[] = [];
    for (const [catId, data] of grouped.entries()) {
      const cat = categoryById.value.get(catId);
      const percent =
        totalExpenseCents > 0
          ? Math.round((data.totalCents * 1000) / totalExpenseCents) / 10
          : 0;
      items.push({
        categoryId: catId,
        name: cat?.name ?? 'Altre spese',
        icon: cat?.icon ?? 'circle-dollar-sign',
        color: cat?.color ?? '#64748B',
        totalCents: data.totalCents,
        txCount: data.txCount,
        percent,
      });
    }

    return items.sort((a, b) => b.totalCents - a.totalCents);
  });

  const analyticsExpenseTypeBreakdown = computed<ExpenseTypeBreakdownItem[]>(() => {
    const monthPrefix = analyticsMonthKey.value;
    const grouped = new Map<string, { totalCents: number; txCount: number }>();
    let totalExpenseCents = 0;

    for (const tx of accountFilteredTransactions.value) {
      if (tx.type !== 'expense') continue;
      if (toLocalDateKey(tx.date).slice(0, 7) !== monthPrefix) continue;
      const amt = Math.trunc(tx.amount);
      totalExpenseCents += amt;
      const typeId = tx.expense_type || 'unclassified';
      const entry = grouped.get(typeId) ?? { totalCents: 0, txCount: 0 };
      entry.totalCents += amt;
      entry.txCount += 1;
      grouped.set(typeId, entry);
    }

    const items: ExpenseTypeBreakdownItem[] = [];
    for (const [typeId, data] of grouped.entries()) {
      const txType = transactionTypeById.value.get(typeId);
      const percent =
        totalExpenseCents > 0
          ? Math.round((data.totalCents * 1000) / totalExpenseCents) / 10
          : 0;
      items.push({
        typeId,
        name: txType?.name ?? 'Non classificata',
        icon: txType?.icon ?? 'tag',
        color: txType?.color ?? '#475569',
        totalCents: data.totalCents,
        txCount: data.txCount,
        percent,
      });
    }

    return items.sort((a, b) => b.totalCents - a.totalCents);
  });

  const multiMonthComparisonSeries = computed<MonthlyComparisonPoint[]>(() => {
    const parts = analyticsMonthKey.value.split('-');
    const baseYear = Number.parseInt(parts[0] ?? '2026', 10);
    const baseMonth = Number.parseInt(parts[1] ?? '1', 10);
    const points: MonthlyComparisonPoint[] = [];

    for (let offset = -5; offset <= 0; offset += 1) {
      const d = new Date(baseYear, baseMonth - 1 + offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const stats = computeMonthStats(key, filteredTransactions.value);
      points.push({
        monthKey: key,
        shortLabel: formatMonthLabel(key, true),
        fullLabel: formatMonthLabel(key, false),
        incomeCents: stats.incomeCents,
        expenseCents: stats.expenseCents,
        netCents: stats.netDeltaCents,
        savingsRatePct: stats.savingsRatePct,
      });
    }

    return points;
  });

  const monthlyCashflowSeries = computed<DailyCashflowPoint[]>(() => {
    const now = new Date();
    const days: DailyCashflowPoint[] = [];
    const byDay = new Map<string, { incomeCents: number; expenseCents: number }>();

    for (let offset = 13; offset >= 0; offset -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const key = toLocalDateKey(d.toISOString());
      byDay.set(key, { incomeCents: 0, expenseCents: 0 });
      days.push({
        dateKey: key,
        label: String(d.getDate()),
        incomeCents: 0,
        expenseCents: 0,
      });
    }

    const selected = uiStore.selectedAccountId;
    for (const tx of accountFilteredTransactions.value) {
      const key = toLocalDateKey(tx.date);
      const bucket = byDay.get(key);
      if (!bucket) continue;

      const amt = Math.trunc(tx.amount);
      if (tx.type === 'income') {
        bucket.incomeCents += amt;
      } else if (tx.type === 'expense') {
        bucket.expenseCents += amt;
      } else if (tx.type === 'transfer' && selected !== 'all') {
        if (tx.to_account === selected) bucket.incomeCents += amt;
        if (tx.account === selected) bucket.expenseCents += amt;
      }
    }

    return days.map((d) => {
      const bucket = byDay.get(d.dateKey);
      return {
        ...d,
        incomeCents: bucket?.incomeCents ?? 0,
        expenseCents: bucket?.expenseCents ?? 0,
      };
    });
  });

  const groupedTransactions = computed<TransactionDayGroup[]>(() => {
    const groups = new Map<string, TransactionDayGroup>();
    const selected = uiStore.selectedAccountId;

    for (const tx of filteredTransactions.value) {
      const key = toLocalDateKey(tx.date);
      let group = groups.get(key);
      if (!group) {
        group = {
          dateKey: key,
          label: formatDayGroupLabel(key),
          netCents: 0,
          items: [],
        };
        groups.set(key, group);
      }

      group.items.push(tx);
      const amt = Math.trunc(tx.amount);
      if (tx.type === 'income') {
        group.netCents += amt;
      } else if (tx.type === 'expense') {
        group.netCents -= amt;
      } else if (tx.type === 'transfer' && selected !== 'all') {
        if (tx.to_account === selected) group.netCents += amt;
        if (tx.account === selected) group.netCents -= amt;
      }
    }

    return Array.from(groups.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  });

  function doesTxMatchBudgetScope(tx: Transaction, budget: Budget): boolean {
    if (tx.deleted_at || tx.type !== 'expense') return false;
    const scope: BudgetScopeType = budget.scope_type || 'single_category';

    if (scope === 'expense_type') {
      if (!budget.expense_type) return false;
      return (
        tx.expense_type === budget.expense_type ||
        (tx.tags?.includes(budget.expense_type) ?? false)
      );
    }

    if (scope === 'multi_category') {
      const ids =
        budget.category_ids && budget.category_ids.length > 0
          ? budget.category_ids
          : budget.category
            ? [budget.category]
            : [];
      return ids.includes(tx.category);
    }

    return tx.category === budget.category;
  }

  const budgetProgressList = computed<BudgetProgressItem[]>(() => {
    const now = new Date();

    return activeBudgets.value.map((budget) => {
      const win = getBudgetPeriodWindow(budget, now);
      let spentCents = 0;
      let prevSpentCents = 0;

      for (const tx of transactions.value) {
        if (!doesTxMatchBudgetScope(tx, budget)) continue;
        const txDay = toLocalDateKey(tx.date);
        const amt = Math.trunc(tx.amount);
        if (txDay >= win.startYmd && txDay <= win.endYmd) {
          spentCents += amt;
        } else if (
          budget.rollover_unused &&
          win.prevStartYmd &&
          win.prevEndYmd &&
          txDay >= win.prevStartYmd &&
          txDay <= win.prevEndYmd
        ) {
          prevSpentCents += amt;
        }
      }

      const baseLimitCents = Math.max(1, Math.trunc(budget.amount_limit));
      const budgetCreatedYmd = budget.created ? budget.created.slice(0, 10) : '';
      const hasPrevHistory =
        Boolean(win.prevStartYmd && win.prevEndYmd) &&
        (prevSpentCents > 0 || (Boolean(budgetCreatedYmd) && budgetCreatedYmd <= win.prevEndYmd));

      const rolloverCents =
        budget.rollover_unused && hasPrevHistory
          ? Math.max(0, baseLimitCents - prevSpentCents)
          : 0;
      const effectiveLimitCents = baseLimitCents + rolloverCents;
      const remainingCents = Math.max(0, effectiveLimitCents - spentCents);
      const dailyAllowanceCents = Math.floor(remainingCents / win.remainingDays);
      const percent = Math.round((spentCents * 100) / effectiveLimitCents);
      const thresholdState: BudgetProgressItem['thresholdState'] =
        percent > 95 ? 'danger' : percent >= 75 ? 'warning' : 'normal';

      const scope: BudgetScopeType = budget.scope_type || 'single_category';
      const primaryCategory = categoryById.value.get(budget.category);
      const scopedCategories = (
        budget.category_ids?.length
          ? budget.category_ids
          : budget.category
            ? [budget.category]
            : []
      )
        .map((cid) => categoryById.value.get(cid))
        .filter((c): c is Category => Boolean(c));
      const scopedExpenseType = budget.expense_type
        ? transactionTypeById.value.get(budget.expense_type)
        : undefined;

      let displayName = budget.name?.trim() || '';
      let displayIcon = budget.icon || '';
      let displayColor = budget.color || '';
      let scopeBadgeLabel = '';

      if (scope === 'expense_type') {
        if (!displayName) displayName = scopedExpenseType?.name || 'Tipo spesa';
        if (!displayIcon) displayIcon = scopedExpenseType?.icon || 'tag';
        if (!displayColor) displayColor = scopedExpenseType?.color || '#0066FF';
        scopeBadgeLabel = `Tipo: ${scopedExpenseType?.name || 'Personalizzato'}`;
      } else if (scope === 'multi_category') {
        const names = scopedCategories.map((c) => c.name);
        if (!displayName) {
          displayName =
            names.length > 2
              ? `${names.slice(0, 2).join(' + ')} +${names.length - 2}`
              : names.join(' + ') || 'Multi-categoria';
        }
        if (!displayIcon) displayIcon = scopedCategories[0]?.icon || 'layers';
        if (!displayColor) displayColor = scopedCategories[0]?.color || '#0066FF';
        scopeBadgeLabel = `${scopedCategories.length} categorie`;
      } else {
        if (!displayName) displayName = primaryCategory?.name || 'Categoria';
        if (!displayIcon) displayIcon = primaryCategory?.icon || 'tag';
        if (!displayColor) displayColor = primaryCategory?.color || '#0066FF';
        scopeBadgeLabel = primaryCategory?.name || 'Categoria';
      }

      return {
        budget,
        category: primaryCategory ?? scopedCategories[0],
        categories: scopedCategories,
        expenseType: scopedExpenseType,
        displayName,
        displayIcon,
        displayColor,
        scopeBadgeLabel,
        periodLabel: win.periodLabel,
        baseLimitCents,
        rolloverCents,
        effectiveLimitCents,
        spentCents,
        remainingCents,
        dailyAllowanceCents,
        remainingDays: win.remainingDays,
        percent,
        thresholdState,
      };
    });
  });

  // --- Transactions ---
  async function createTransaction(input: {
    account: string;
    to_account?: string;
    category?: string;
    type: TransactionType;
    expenseType?: string;
    tags?: string[];
    amountCents: number;
    dateIso?: string;
    note?: string;
    receiptBlob?: Blob;
    receiptFileName?: string;
  }): Promise<Transaction> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const safeAmount = Math.trunc(input.amountCents);
    if (!Number.isSafeInteger(safeAmount) || safeAmount < 1) {
      throw new Error('Importo non valido');
    }

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const dateIso = input.dateIso || nowIso;

    const localReceiptMarker = input.receiptBlob
      ? input.receiptFileName?.trim() ||
        (input.receiptBlob.type === 'application/pdf' ? 'ricevuta_locale.pdf' : 'ricevuta_locale.jpg')
      : '';

    const normalizedExpenseType = input.type === 'transfer' ? '' : (input.expenseType ?? '');
    const normalizedTags =
      input.type === 'transfer'
        ? []
        : Array.from(new Set((input.tags ?? []).filter(Boolean)));

    const record: Transaction = {
      id,
      user: uid,
      account: input.account,
      to_account: input.type === 'transfer' ? (input.to_account ?? '') : '',
      category: input.type === 'transfer' ? '' : (input.category ?? ''),
      type: input.type,
      expense_type: normalizedExpenseType,
      tags: normalizedTags,
      amount: safeAmount,
      date: dateIso,
      note: (input.note ?? '').trim().slice(0, 240),
      receipt: localReceiptMarker,
      deleted_at: '',
      created: nowIso,
      updated: nowIso,
    };

    await db.transactions.put(record);
    await syncEngine.enqueueMutation({
      id,
      collection: 'transactions',
      operation: 'create',
      payload: {
        id: record.id,
        user: record.user,
        account: record.account,
        to_account: record.to_account,
        category: record.category,
        type: record.type,
        expense_type: record.expense_type ?? '',
        tags: record.tags ?? [],
        amount: record.amount,
        date: record.date,
        note: record.note,
        deleted_at: '',
      },
      receiptBlob: input.receiptBlob,
    });

    await loadFromDexie();
    return record;
  }

  async function getReceiptPreviewSource(txId: string): Promise<{
    url: string;
    isPdf: boolean;
    fileName: string;
    revoke: boolean;
  }> {
    const tx = transactions.value.find((t) => t.id === txId) ?? (await db.transactions.get(txId));
    const outboxEntries = await db.outbox.where('id').equals(txId).toArray();
    const pendingWithBlob = outboxEntries.find((entry) => entry.receiptBlob instanceof Blob);

    if (pendingWithBlob?.receiptBlob) {
      const blob = pendingWithBlob.receiptBlob;
      const isPdf = blob.type === 'application/pdf';
      const fileName =
        'name' in blob && typeof (blob as File).name === 'string' && (blob as File).name
          ? (blob as File).name
          : tx?.receipt || (isPdf ? 'ricevuta.pdf' : 'ricevuta.jpg');
      return {
        url: URL.createObjectURL(blob),
        isPdf,
        fileName,
        revoke: true,
      };
    }

    if (!tx || !tx.receipt) {
      throw new Error('Nessuna ricevuta allegata a questo movimento.');
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('Anteprima ricevuta protetta non disponibile offline.');
    }

    const vaultKey = getActiveVaultKey(tx.user) ?? (await restoreVaultKey(tx.user));
    if (!vaultKey) {
      throw new Error('Sblocca il vault E2EE per decifrare questa ricevuta.');
    }

    const token = await pb.files.getToken();
    const url = pb.files.getURL({ collectionName: 'transactions', ...tx }, tx.receipt, { token });
    if (!url) {
      throw new Error('Impossibile generare il link protetto della ricevuta.');
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Impossibile scaricare la ricevuta cifrata dal server.');
    }

    const encryptedBuffer = await response.arrayBuffer();
    const decrypted = await decryptReceiptBuffer(
      encryptedBuffer,
      vaultKey,
      response.headers.get('content-type') || undefined,
      tx.receipt,
    );

    return {
      url: URL.createObjectURL(decrypted.blob),
      isPdf: decrypted.isPdf,
      fileName: decrypted.fileName,
      revoke: true,
    };
  }

  async function softDeleteTransaction(id: string): Promise<void> {
    const existing = await db.transactions.get(id);
    if (!existing) return;

    const deletedAt = new Date().toISOString();
    const updatedRecord: Transaction = {
      ...existing,
      deleted_at: deletedAt,
      updated: deletedAt,
    };

    await db.transactions.put(updatedRecord);
    await syncEngine.enqueueMutation({
      id,
      collection: 'transactions',
      operation: 'update',
      payload: {
        deleted_at: deletedAt,
      },
    });

    await loadFromDexie();
  }

  // --- Accounts ---
  async function createAccount(input: {
    name: string;
    type?: AccountType;
    accountTypeId?: string;
    icon?: string;
    includeInNetWorth?: boolean;
    initialBalanceCents: number;
    currency?: SupportedCurrency;
    color: string;
  }): Promise<Account> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const resolvedTypeObj = input.accountTypeId
      ? accountTypeById.value.get(input.accountTypeId)
      : input.type
        ? accountTypeByCode.value.get(input.type)
        : undefined;

    const rawCode = resolvedTypeObj?.code || input.type || 'checking';
    const pbSelectType = KNOWN_PB_ACCOUNT_TYPES.has(rawCode) ? rawCode : 'custom';

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder =
      accounts.value.reduce((max, a) => Math.max(max, a.sort_order ?? 0), 0) + 1;

    const account: Account = {
      id,
      user: uid,
      name: input.name.trim().slice(0, 60),
      type: pbSelectType,
      account_type: resolvedTypeObj?.id || input.accountTypeId || '',
      icon: input.icon || resolvedTypeObj?.icon || 'landmark',
      include_in_net_worth:
        typeof input.includeInNetWorth === 'boolean'
          ? input.includeInNetWorth
          : (resolvedTypeObj?.include_in_net_worth ?? true),
      sort_order: nextOrder,
      initial_balance: Math.trunc(input.initialBalanceCents),
      currency: input.currency || 'EUR',
      color: input.color || resolvedTypeObj?.color || '#0066FF',
      archived: false,
      created: nowIso,
      updated: nowIso,
    };

    await db.accounts.put(account);
    await syncEngine.enqueueMutation({
      id,
      collection: 'accounts',
      operation: 'create',
      payload: {
        id: account.id,
        user: account.user,
        name: account.name,
        type: account.type,
        account_type: account.account_type ?? '',
        icon: account.icon ?? 'landmark',
        include_in_net_worth: account.include_in_net_worth ?? true,
        sort_order: account.sort_order ?? nextOrder,
        initial_balance: account.initial_balance,
        currency: account.currency,
        color: account.color,
        archived: account.archived,
      },
    });

    await loadFromDexie();
    return account;
  }

  async function updateAccount(
    id: string,
    input: {
      name: string;
      type?: AccountType;
      accountTypeId?: string;
      icon?: string;
      includeInNetWorth?: boolean;
      initialBalanceCents: number;
      currency?: SupportedCurrency;
      color: string;
      archived?: boolean;
    },
  ): Promise<Account | null> {
    const existing = await db.accounts.get(id);
    if (!existing) return null;

    const resolvedTypeObj = input.accountTypeId
      ? accountTypeById.value.get(input.accountTypeId)
      : input.type
        ? accountTypeByCode.value.get(input.type)
        : resolveAccountType(existing);

    const rawCode = resolvedTypeObj?.code || input.type || existing.type || 'checking';
    const pbSelectType = KNOWN_PB_ACCOUNT_TYPES.has(rawCode) ? rawCode : 'custom';

    const nowIso = new Date().toISOString();
    const updated: Account = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      type: pbSelectType,
      account_type: resolvedTypeObj?.id || input.accountTypeId || existing.account_type || '',
      icon: input.icon || resolvedTypeObj?.icon || existing.icon || 'landmark',
      include_in_net_worth:
        typeof input.includeInNetWorth === 'boolean'
          ? input.includeInNetWorth
          : (existing.include_in_net_worth ?? resolvedTypeObj?.include_in_net_worth ?? true),
      initial_balance: Math.trunc(input.initialBalanceCents),
      currency: input.currency || existing.currency || 'EUR',
      color: input.color || existing.color || '#0066FF',
      archived: input.archived ?? existing.archived,
      updated: nowIso,
    };

    await db.accounts.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'accounts',
      operation: 'update',
      payload: {
        name: updated.name,
        type: updated.type,
        account_type: updated.account_type ?? '',
        icon: updated.icon ?? 'landmark',
        include_in_net_worth: updated.include_in_net_worth ?? true,
        initial_balance: updated.initial_balance,
        currency: updated.currency,
        color: updated.color,
        archived: updated.archived,
      },
    });

    await loadFromDexie();
    return updated;
  }

  async function toggleArchiveAccount(id: string): Promise<void> {
    const existing = await db.accounts.get(id);
    if (!existing) return;

    const nextArchived = !existing.archived;
    const updated: Account = {
      ...existing,
      archived: nextArchived,
      updated: new Date().toISOString(),
    };

    await db.accounts.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'accounts',
      operation: 'update',
      payload: {
        archived: nextArchived,
      },
    });

    if (nextArchived && uiStore.selectedAccountId === id) {
      uiStore.selectedAccountId = 'all';
    }

    await loadFromDexie();
  }

  // --- Custom Categories CRUD, Reordering & Safe Deletion ---
  async function createCategory(input: {
    name: string;
    type: CategoryType;
    icon: string;
    color: string;
    parent?: string;
  }): Promise<Category> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder =
      categories.value.reduce((max, c) => Math.max(max, c.sort_order ?? 0), 0) + 1;

    const category: Category = {
      id,
      user: uid,
      name: input.name.trim().slice(0, 60),
      type: input.type,
      icon: input.icon || 'tag',
      color: input.color || '#0066FF',
      parent: input.parent || '',
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };

    await db.categories.put(category);
    await syncEngine.enqueueMutation({
      id,
      collection: 'categories',
      operation: 'create',
      payload: {
        id: category.id,
        user: category.user,
        name: category.name,
        type: category.type,
        icon: category.icon,
        color: category.color,
        parent: category.parent ?? '',
        sort_order: category.sort_order ?? nextOrder,
        archived: false,
      },
    });

    await loadFromDexie();
    return category;
  }

  async function updateCategory(
    id: string,
    input: {
      name: string;
      type: CategoryType;
      icon: string;
      color: string;
      parent?: string;
    },
  ): Promise<Category | null> {
    const existing = await db.categories.get(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const updated: Category = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      type: input.type,
      icon: input.icon || existing.icon || 'tag',
      color: input.color || existing.color || '#0066FF',
      parent: input.parent ?? existing.parent ?? '',
      updated: nowIso,
    };

    await db.categories.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'categories',
      operation: 'update',
      payload: {
        name: updated.name,
        type: updated.type,
        icon: updated.icon,
        color: updated.color,
        parent: updated.parent ?? '',
      },
    });

    await loadFromDexie();
    return updated;
  }

  async function toggleArchiveCategory(id: string): Promise<void> {
    const existing = await db.categories.get(id);
    if (!existing) return;

    const nextArchived = !existing.archived;
    const updated: Category = {
      ...existing,
      archived: nextArchived,
      updated: new Date().toISOString(),
    };
    await db.categories.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'categories',
      operation: 'update',
      payload: { archived: nextArchived },
    });
    await loadFromDexie();
  }

  async function reorderCategories(orderedIds: string[]): Promise<void> {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < orderedIds.length; i += 1) {
      const catId = orderedIds[i];
      if (!catId) continue;
      const existing = await db.categories.get(catId);
      if (!existing) continue;
      const nextOrder = i + 1;
      if (existing.sort_order === nextOrder) continue;
      await db.categories.put({ ...existing, sort_order: nextOrder, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: catId,
        collection: 'categories',
        operation: 'update',
        payload: { sort_order: nextOrder },
      });
    }
    await loadFromDexie();
  }

  function getCategoryUsageStats(categoryId: string): UsageStats {
    const transactionsCount = transactions.value.filter(
      (t) => !t.deleted_at && t.category === categoryId,
    ).length;
    const recurringRulesCount = recurringRules.value.filter(
      (r) => r.category === categoryId,
    ).length;
    const budgetsCount = budgets.value.filter(
      (b) => b.category === categoryId || (b.category_ids?.includes(categoryId) ?? false),
    ).length;
    return {
      transactionsCount,
      recurringRulesCount,
      budgetsCount,
      accountsCount: 0,
      totalCount: transactionsCount + recurringRulesCount + budgetsCount,
    };
  }

  async function deleteCategory(id: string, reassignToCategoryId?: string): Promise<void> {
    const existing = await db.categories.get(id);
    if (!existing) return;

    const usage = getCategoryUsageStats(id);
    if (usage.totalCount > 0 && !reassignToCategoryId) {
      throw new Error(
        'Impossibile eliminare: questa categoria è collegata a movimenti, ricorrenze o budget attivi.',
      );
    }

    const nowIso = new Date().toISOString();
    if (reassignToCategoryId) {
      const allTxs = await db.transactions.where('category').equals(id).toArray();
      for (const tx of allTxs) {
        const updatedTx: Transaction = {
          ...tx,
          category: reassignToCategoryId,
          updated: nowIso,
        };
        await db.transactions.put(updatedTx);
        await syncEngine.enqueueMutation({
          id: tx.id,
          collection: 'transactions',
          operation: 'update',
          payload: {
            category: reassignToCategoryId,
            amount: updatedTx.amount,
            note: updatedTx.note,
            foreign_amount_cents: updatedTx.foreign_amount_cents ?? 0,
            foreign_currency: updatedTx.foreign_currency ?? '',
            expense_type: updatedTx.expense_type ?? '',
            tags: updatedTx.tags ?? [],
          },
        });
      }

      const allRules = await db.recurring_rules.where('category').equals(id).toArray();
      for (const rule of allRules) {
        const updatedRule: RecurringRule = {
          ...rule,
          category: reassignToCategoryId,
          updated: nowIso,
        };
        await db.recurring_rules.put(updatedRule);
        await syncEngine.enqueueMutation({
          id: rule.id,
          collection: 'recurring_rules',
          operation: 'update',
          payload: { category: reassignToCategoryId },
        });
      }

      const allBudgets = await db.budgets.toArray();
      for (const budget of allBudgets) {
        const matchesPrimary = budget.category === id;
        const matchesMulti = budget.category_ids?.includes(id) ?? false;
        if (!matchesPrimary && !matchesMulti) continue;

        const nextCatIds = Array.from(
          new Set(
            (budget.category_ids ?? []).map((cid) => (cid === id ? reassignToCategoryId : cid)),
          ),
        );
        const nextPrimary = matchesPrimary ? reassignToCategoryId : budget.category;
        const updatedBudget: Budget = {
          ...budget,
          category: nextPrimary,
          category_ids: nextCatIds,
          updated: nowIso,
        };
        await db.budgets.put(updatedBudget);
        await syncEngine.enqueueMutation({
          id: budget.id,
          collection: 'budgets',
          operation: 'update',
          payload: {
            name: updatedBudget.name ?? '',
            category: nextPrimary,
            category_ids: nextCatIds,
            amount_limit: updatedBudget.amount_limit,
            scope_type: updatedBudget.scope_type ?? 'single_category',
            expense_type: updatedBudget.expense_type ?? '',
            start_date: updatedBudget.start_date ?? '',
            end_date: updatedBudget.end_date ?? '',
            rollover_unused: Boolean(updatedBudget.rollover_unused),
            icon: updatedBudget.icon ?? '',
            color: updatedBudget.color ?? '',
          },
        });
      }
    }

    await db.categories.delete(id);
    await syncEngine.enqueueMutation({
      id,
      collection: 'categories',
      operation: 'delete',
      payload: {},
    });
    await loadFromDexie();
  }

  // --- Custom Account Types CRUD, Reordering & Safe Deletion ---
  async function createAccountType(input: {
    name: string;
    icon: string;
    color: string;
    includeInNetWorth: boolean;
  }): Promise<CustomAccountType> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder =
      accountTypes.value.reduce((max, t) => Math.max(max, t.sort_order ?? 0), 0) + 1;

    const record: CustomAccountType = {
      id,
      user: uid,
      code: 'custom',
      name: input.name.trim().slice(0, 60),
      icon: input.icon || 'landmark',
      color: input.color || '#0066FF',
      include_in_net_worth: input.includeInNetWorth,
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };

    await db.account_types.put(record);
    await syncEngine.enqueueMutation({
      id,
      collection: 'account_types',
      operation: 'create',
      payload: {
        id: record.id,
        user: record.user,
        code: record.code,
        name: record.name,
        icon: record.icon,
        color: record.color,
        include_in_net_worth: record.include_in_net_worth,
        sort_order: record.sort_order,
        archived: false,
      },
    });
    await loadFromDexie();
    return record;
  }

  async function updateAccountType(
    id: string,
    input: {
      name: string;
      icon: string;
      color: string;
      includeInNetWorth: boolean;
    },
  ): Promise<CustomAccountType | null> {
    const existing = await db.account_types.get(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const updated: CustomAccountType = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      icon: input.icon || existing.icon || 'landmark',
      color: input.color || existing.color || '#0066FF',
      include_in_net_worth: input.includeInNetWorth,
      updated: nowIso,
    };

    await db.account_types.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'account_types',
      operation: 'update',
      payload: {
        code: updated.code,
        name: updated.name,
        icon: updated.icon,
        color: updated.color,
        include_in_net_worth: updated.include_in_net_worth,
      },
    });

    // Propagate include_in_net_worth / icon changes to linked accounts
    const linkedAccounts = accounts.value.filter((a) => resolveAccountType(a)?.id === id);
    for (const acc of linkedAccounts) {
      const updatedAcc: Account = {
        ...acc,
        include_in_net_worth: updated.include_in_net_worth,
        icon: updated.icon,
        updated: nowIso,
      };
      await db.accounts.put(updatedAcc);
      await syncEngine.enqueueMutation({
        id: acc.id,
        collection: 'accounts',
        operation: 'update',
        payload: {
          name: updatedAcc.name,
          initial_balance: updatedAcc.initial_balance,
          account_type: updatedAcc.account_type ?? id,
          icon: updated.icon,
          include_in_net_worth: updated.include_in_net_worth,
        },
      });
    }

    await loadFromDexie();
    return updated;
  }

  async function toggleArchiveAccountType(id: string): Promise<void> {
    const existing = await db.account_types.get(id);
    if (!existing) return;
    const nextArchived = !existing.archived;
    await db.account_types.put({
      ...existing,
      archived: nextArchived,
      updated: new Date().toISOString(),
    });
    await syncEngine.enqueueMutation({
      id,
      collection: 'account_types',
      operation: 'update',
      payload: { archived: nextArchived },
    });
    await loadFromDexie();
  }

  async function reorderAccountTypes(orderedIds: string[]): Promise<void> {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < orderedIds.length; i += 1) {
      const typeId = orderedIds[i];
      if (!typeId) continue;
      const existing = await db.account_types.get(typeId);
      if (!existing) continue;
      const nextOrder = i + 1;
      if (existing.sort_order === nextOrder) continue;
      await db.account_types.put({ ...existing, sort_order: nextOrder, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: typeId,
        collection: 'account_types',
        operation: 'update',
        payload: { sort_order: nextOrder },
      });
    }
    await loadFromDexie();
  }

  function getAccountTypeUsageStats(accountTypeId: string): UsageStats {
    const accountsCount = accounts.value.filter(
      (a) => resolveAccountType(a)?.id === accountTypeId,
    ).length;
    return {
      transactionsCount: 0,
      recurringRulesCount: 0,
      budgetsCount: 0,
      accountsCount,
      totalCount: accountsCount,
    };
  }

  async function deleteAccountType(id: string, reassignToAccountTypeId?: string): Promise<void> {
    const existing = await db.account_types.get(id);
    if (!existing) return;

    const usage = getAccountTypeUsageStats(id);
    if (usage.totalCount > 0 && !reassignToAccountTypeId) {
      throw new Error('Impossibile eliminare: questo tipo di conto è collegato a conti attivi.');
    }

    const nowIso = new Date().toISOString();
    if (reassignToAccountTypeId) {
      const targetType = accountTypeById.value.get(reassignToAccountTypeId);
      const linked = accounts.value.filter((a) => resolveAccountType(a)?.id === id);
      for (const acc of linked) {
        const pbType =
          targetType?.code && KNOWN_PB_ACCOUNT_TYPES.has(targetType.code)
            ? targetType.code
            : 'custom';
        const updatedAcc: Account = {
          ...acc,
          type: pbType,
          account_type: reassignToAccountTypeId,
          icon: targetType?.icon || acc.icon,
          include_in_net_worth: targetType?.include_in_net_worth ?? acc.include_in_net_worth,
          updated: nowIso,
        };
        await db.accounts.put(updatedAcc);
        await syncEngine.enqueueMutation({
          id: acc.id,
          collection: 'accounts',
          operation: 'update',
          payload: {
            name: updatedAcc.name,
            type: updatedAcc.type,
            account_type: reassignToAccountTypeId,
            icon: updatedAcc.icon ?? 'landmark',
            include_in_net_worth: updatedAcc.include_in_net_worth ?? true,
            initial_balance: updatedAcc.initial_balance,
          },
        });
      }
    }

    await db.account_types.delete(id);
    await syncEngine.enqueueMutation({
      id,
      collection: 'account_types',
      operation: 'delete',
      payload: {},
    });
    await loadFromDexie();
  }

  // --- Custom Transaction / Expense Types CRUD, Reordering & Safe Deletion ---
  async function createTransactionType(input: {
    name: string;
    appliesTo: CategoryType;
    icon: string;
    color: string;
  }): Promise<CustomTransactionType> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder =
      transactionTypes.value.reduce((max, t) => Math.max(max, t.sort_order ?? 0), 0) + 1;

    const record: CustomTransactionType = {
      id,
      user: uid,
      code: 'custom',
      name: input.name.trim().slice(0, 60),
      applies_to: input.appliesTo,
      icon: input.icon || 'tag',
      color: input.color || '#0066FF',
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };

    await db.transaction_types.put(record);
    await syncEngine.enqueueMutation({
      id,
      collection: 'transaction_types',
      operation: 'create',
      payload: {
        id: record.id,
        user: record.user,
        code: record.code,
        name: record.name,
        applies_to: record.applies_to,
        icon: record.icon,
        color: record.color,
        sort_order: record.sort_order,
        archived: false,
      },
    });
    await loadFromDexie();
    return record;
  }

  async function updateTransactionType(
    id: string,
    input: {
      name: string;
      appliesTo: CategoryType;
      icon: string;
      color: string;
    },
  ): Promise<CustomTransactionType | null> {
    const existing = await db.transaction_types.get(id);
    if (!existing) return null;

    const updated: CustomTransactionType = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      applies_to: input.appliesTo,
      icon: input.icon || existing.icon || 'tag',
      color: input.color || existing.color || '#0066FF',
      updated: new Date().toISOString(),
    };

    await db.transaction_types.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'transaction_types',
      operation: 'update',
      payload: {
        code: updated.code,
        name: updated.name,
        applies_to: updated.applies_to,
        icon: updated.icon,
        color: updated.color,
      },
    });
    await loadFromDexie();
    return updated;
  }

  async function toggleArchiveTransactionType(id: string): Promise<void> {
    const existing = await db.transaction_types.get(id);
    if (!existing) return;
    const nextArchived = !existing.archived;
    await db.transaction_types.put({
      ...existing,
      archived: nextArchived,
      updated: new Date().toISOString(),
    });
    await syncEngine.enqueueMutation({
      id,
      collection: 'transaction_types',
      operation: 'update',
      payload: { archived: nextArchived },
    });
    await loadFromDexie();
  }

  async function reorderTransactionTypes(orderedIds: string[]): Promise<void> {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < orderedIds.length; i += 1) {
      const typeId = orderedIds[i];
      if (!typeId) continue;
      const existing = await db.transaction_types.get(typeId);
      if (!existing) continue;
      const nextOrder = i + 1;
      if (existing.sort_order === nextOrder) continue;
      await db.transaction_types.put({ ...existing, sort_order: nextOrder, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: typeId,
        collection: 'transaction_types',
        operation: 'update',
        payload: { sort_order: nextOrder },
      });
    }
    await loadFromDexie();
  }

  function getTransactionTypeUsageStats(typeId: string): UsageStats {
    const transactionsCount = transactions.value.filter(
      (t) => !t.deleted_at && (t.expense_type === typeId || (t.tags?.includes(typeId) ?? false)),
    ).length;
    const recurringRulesCount = recurringRules.value.filter(
      (r) => r.expense_type === typeId,
    ).length;
    const budgetsCount = budgets.value.filter(
      (b) => b.scope_type === 'expense_type' && b.expense_type === typeId,
    ).length;
    return {
      transactionsCount,
      recurringRulesCount,
      budgetsCount,
      accountsCount: 0,
      totalCount: transactionsCount + recurringRulesCount + budgetsCount,
    };
  }

  async function deleteTransactionType(id: string, reassignToTypeId?: string): Promise<void> {
    const existing = await db.transaction_types.get(id);
    if (!existing) return;

    const usage = getTransactionTypeUsageStats(id);
    if (usage.totalCount > 0 && !reassignToTypeId) {
      throw new Error(
        'Impossibile eliminare: questo tipo di spesa è collegato a movimenti, ricorrenze o budget.',
      );
    }

    const nowIso = new Date().toISOString();
    if (reassignToTypeId) {
      const allTxs = await db.transactions.toArray();
      for (const tx of allTxs) {
        const matchesPrimary = tx.expense_type === id;
        const matchesTag = tx.tags?.includes(id) ?? false;
        if (!matchesPrimary && !matchesTag) continue;

        const nextExpenseType = matchesPrimary ? reassignToTypeId : tx.expense_type;
        const nextTags = Array.from(
          new Set((tx.tags ?? []).map((t) => (t === id ? reassignToTypeId : t))),
        );
        const updatedTx: Transaction = {
          ...tx,
          expense_type: nextExpenseType,
          tags: nextTags,
          updated: nowIso,
        };
        await db.transactions.put(updatedTx);
        await syncEngine.enqueueMutation({
          id: tx.id,
          collection: 'transactions',
          operation: 'update',
          payload: {
            amount: updatedTx.amount,
            note: updatedTx.note,
            foreign_amount_cents: updatedTx.foreign_amount_cents ?? 0,
            foreign_currency: updatedTx.foreign_currency ?? '',
            expense_type: nextExpenseType ?? '',
            tags: nextTags,
          },
        });
      }

      const allRules = await db.recurring_rules.where('expense_type').equals(id).toArray();
      for (const rule of allRules) {
        const updatedRule: RecurringRule = {
          ...rule,
          expense_type: reassignToTypeId,
          updated: nowIso,
        };
        await db.recurring_rules.put(updatedRule);
        await syncEngine.enqueueMutation({
          id: rule.id,
          collection: 'recurring_rules',
          operation: 'update',
          payload: {
            name: updatedRule.name,
            original_amount: updatedRule.original_amount,
            note: updatedRule.note,
            expense_type: reassignToTypeId,
          },
        });
      }

      const allBudgets = await db.budgets.where('expense_type').equals(id).toArray();
      for (const budget of allBudgets) {
        const updatedBudget: Budget = {
          ...budget,
          expense_type: reassignToTypeId,
          updated: nowIso,
        };
        await db.budgets.put(updatedBudget);
        await syncEngine.enqueueMutation({
          id: budget.id,
          collection: 'budgets',
          operation: 'update',
          payload: {
            name: updatedBudget.name ?? '',
            amount_limit: updatedBudget.amount_limit,
            scope_type: updatedBudget.scope_type ?? 'expense_type',
            category_ids: updatedBudget.category_ids ?? [],
            expense_type: reassignToTypeId,
            start_date: updatedBudget.start_date ?? '',
            end_date: updatedBudget.end_date ?? '',
            rollover_unused: Boolean(updatedBudget.rollover_unused),
            icon: updatedBudget.icon ?? '',
            color: updatedBudget.color ?? '',
          },
        });
      }
    }

    if (selectedExpenseTypeId.value === id) {
      selectedExpenseTypeId.value = 'all';
    }

    await db.transaction_types.delete(id);
    await syncEngine.enqueueMutation({
      id,
      collection: 'transaction_types',
      operation: 'delete',
      payload: {},
    });
    await loadFromDexie();
  }

  // --- Budgets ---
  async function upsertBudget(input: {
    id?: string;
    name?: string;
    icon?: string;
    color?: string;
    scopeType?: BudgetScopeType;
    category?: string;
    categoryIds?: string[];
    expenseType?: string;
    amountLimitCents: number;
    period: BudgetPeriod;
    startDate?: string;
    endDate?: string;
    rolloverUnused?: boolean;
  }): Promise<Budget> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const safeLimit = Math.trunc(input.amountLimitCents);
    if (safeLimit < 1) throw new Error('Limite budget non valido');

    const scopeType: BudgetScopeType = input.scopeType || 'single_category';
    const cleanCatIds =
      scopeType === 'multi_category'
        ? Array.from(new Set((input.categoryIds ?? []).filter(Boolean)))
        : scopeType === 'single_category' && input.category
          ? [input.category]
          : [];
    const primaryCategory =
      scopeType === 'expense_type' ? '' : (cleanCatIds[0] || input.category || '');
    const expenseTypeId = scopeType === 'expense_type' ? (input.expenseType || '') : '';
    const startDate = input.period === 'custom_range' ? (input.startDate || '') : '';
    const endDate = input.period === 'custom_range' ? (input.endDate || '') : '';
    const rolloverUnused = Boolean(input.rolloverUnused);

    const existing = input.id ? budgets.value.find((b) => b.id === input.id) : undefined;
    const nowIso = new Date().toISOString();

    if (existing) {
      const updated: Budget = {
        ...existing,
        name: (input.name ?? '').trim().slice(0, 80),
        icon: input.icon ?? existing.icon ?? '',
        color: input.color ?? existing.color ?? '',
        scope_type: scopeType,
        category: primaryCategory,
        category_ids: cleanCatIds,
        expense_type: expenseTypeId,
        amount_limit: safeLimit,
        period: input.period,
        start_date: startDate,
        end_date: endDate,
        rollover_unused: rolloverUnused,
        updated: nowIso,
      };
      await db.budgets.put(updated);
      await syncEngine.enqueueMutation({
        id: existing.id,
        collection: 'budgets',
        operation: 'update',
        payload: {
          name: updated.name ?? '',
          icon: updated.icon ?? '',
          color: updated.color ?? '',
          scope_type: updated.scope_type ?? 'single_category',
          category: updated.category,
          category_ids: updated.category_ids ?? [],
          expense_type: updated.expense_type ?? '',
          amount_limit: updated.amount_limit,
          period: updated.period,
          start_date: updated.start_date ?? '',
          end_date: updated.end_date ?? '',
          rollover_unused: Boolean(updated.rollover_unused),
        },
      });
      await loadFromDexie();
      return updated;
    }

    const id = generatePbId();
    const nextOrder = budgets.value.reduce((max, b) => Math.max(max, b.sort_order ?? 0), 0) + 1;
    const budget: Budget = {
      id,
      user: uid,
      name: (input.name ?? '').trim().slice(0, 80),
      icon: input.icon || '',
      color: input.color || '',
      scope_type: scopeType,
      category: primaryCategory,
      category_ids: cleanCatIds,
      expense_type: expenseTypeId,
      amount_limit: safeLimit,
      period: input.period,
      start_date: startDate,
      end_date: endDate,
      rollover_unused: rolloverUnused,
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };

    await db.budgets.put(budget);
    await syncEngine.enqueueMutation({
      id,
      collection: 'budgets',
      operation: 'create',
      payload: {
        id: budget.id,
        user: budget.user,
        name: budget.name ?? '',
        icon: budget.icon ?? '',
        color: budget.color ?? '',
        scope_type: budget.scope_type ?? 'single_category',
        category: budget.category,
        category_ids: budget.category_ids ?? [],
        expense_type: budget.expense_type ?? '',
        amount_limit: budget.amount_limit,
        period: budget.period,
        start_date: budget.start_date ?? '',
        end_date: budget.end_date ?? '',
        rollover_unused: Boolean(budget.rollover_unused),
        sort_order: nextOrder,
        archived: false,
      },
    });

    await loadFromDexie();
    return budget;
  }

  async function reorderBudgets(orderedIds: string[]): Promise<void> {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < orderedIds.length; i += 1) {
      const budgetId = orderedIds[i];
      if (!budgetId) continue;
      const existing = await db.budgets.get(budgetId);
      if (!existing) continue;
      const nextOrder = i + 1;
      if (existing.sort_order === nextOrder) continue;
      await db.budgets.put({ ...existing, sort_order: nextOrder, updated: nowIso });
      await syncEngine.enqueueMutation({
        id: budgetId,
        collection: 'budgets',
        operation: 'update',
        payload: { sort_order: nextOrder },
      });
    }
    await loadFromDexie();
  }

  async function deleteBudget(id: string): Promise<void> {
    const existing = await db.budgets.get(id);
    if (!existing) return;

    await db.budgets.delete(id);
    await syncEngine.enqueueMutation({
      id,
      collection: 'budgets',
      operation: 'delete',
      payload: {},
    });

    await loadFromDexie();
  }

  // --- Recurring Rules ---
  async function createRecurringRule(input: {
    account: string;
    category: string;
    expenseType?: string;
    name: string;
    kind: RecurringKind;
    type: RecurringRuleType;
    originalAmountCents: number;
    originalCurrency: SupportedCurrency;
    exchangeRateMicros: number;
    frequency: RecurringFrequency;
    billingDay: number;
    nextRunDateYmd: string;
    active: boolean;
    autoPost: boolean;
    note?: string;
  }): Promise<RecurringRule> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const safeAmount = Math.trunc(input.originalAmountCents);
    if (!Number.isSafeInteger(safeAmount) || safeAmount < 1) {
      throw new Error('Importo non valido');
    }

    const safeDay = Math.min(31, Math.max(1, Math.trunc(input.billingDay || 1)));
    const safeRateMicros =
      input.originalCurrency === 'EUR'
        ? 1_000_000
        : Math.max(1, Math.trunc(input.exchangeRateMicros || 1_000_000));
    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextRunDateIso = `${input.nextRunDateYmd.slice(0, 10)} 00:00:00.000Z`;

    const rule: RecurringRule = {
      id,
      user: uid,
      account: input.account,
      category: input.category,
      expense_type: input.expenseType ?? '',
      name: input.name.trim().slice(0, 80),
      kind: input.kind,
      type: input.type,
      original_amount: safeAmount,
      original_currency: input.originalCurrency,
      exchange_rate_micros: safeRateMicros,
      frequency: input.frequency,
      billing_day: safeDay,
      next_run_date: nextRunDateIso,
      active: input.active,
      auto_post: input.autoPost,
      note: (input.note ?? '').trim().slice(0, 240),
      created: nowIso,
      updated: nowIso,
    };

    await db.recurring_rules.put(rule);
    await syncEngine.enqueueMutation({
      id,
      collection: 'recurring_rules',
      operation: 'create',
      payload: {
        id: rule.id,
        user: rule.user,
        account: rule.account,
        category: rule.category,
        expense_type: rule.expense_type ?? '',
        name: rule.name,
        kind: rule.kind,
        type: rule.type,
        original_amount: rule.original_amount,
        original_currency: rule.original_currency,
        exchange_rate_micros: rule.exchange_rate_micros,
        frequency: rule.frequency,
        billing_day: rule.billing_day,
        next_run_date: rule.next_run_date,
        active: rule.active,
        auto_post: rule.auto_post,
        note: rule.note,
      },
    });

    await loadFromDexie();
    void syncEngine.syncAll();
    return rule;
  }

  async function updateRecurringRule(
    id: string,
    input: {
      account: string;
      category: string;
      expenseType?: string;
      name: string;
      kind: RecurringKind;
      type: RecurringRuleType;
      originalAmountCents: number;
      originalCurrency: SupportedCurrency;
      exchangeRateMicros: number;
      frequency: RecurringFrequency;
      billingDay: number;
      nextRunDateYmd: string;
      active: boolean;
      autoPost: boolean;
      note?: string;
    },
  ): Promise<RecurringRule | null> {
    const existing = await db.recurring_rules.get(id);
    if (!existing) return null;

    const safeAmount = Math.trunc(input.originalAmountCents);
    if (!Number.isSafeInteger(safeAmount) || safeAmount < 1) {
      throw new Error('Importo non valido');
    }

    const safeDay = Math.min(31, Math.max(1, Math.trunc(input.billingDay || 1)));
    const safeRateMicros =
      input.originalCurrency === 'EUR'
        ? 1_000_000
        : Math.max(1, Math.trunc(input.exchangeRateMicros || 1_000_000));
    const nowIso = new Date().toISOString();
    const nextRunDateIso = `${input.nextRunDateYmd.slice(0, 10)} 00:00:00.000Z`;

    const updated: RecurringRule = {
      ...existing,
      account: input.account,
      category: input.category,
      expense_type: input.expenseType ?? '',
      name: input.name.trim().slice(0, 80),
      kind: input.kind,
      type: input.type,
      original_amount: safeAmount,
      original_currency: input.originalCurrency,
      exchange_rate_micros: safeRateMicros,
      frequency: input.frequency,
      billing_day: safeDay,
      next_run_date: nextRunDateIso,
      active: input.active,
      auto_post: input.autoPost,
      note: (input.note ?? '').trim().slice(0, 240),
      updated: nowIso,
    };

    await db.recurring_rules.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'recurring_rules',
      operation: 'update',
      payload: {
        account: updated.account,
        category: updated.category,
        expense_type: updated.expense_type ?? '',
        name: updated.name,
        kind: updated.kind,
        type: updated.type,
        original_amount: updated.original_amount,
        original_currency: updated.original_currency,
        exchange_rate_micros: updated.exchange_rate_micros,
        frequency: updated.frequency,
        billing_day: updated.billing_day,
        next_run_date: updated.next_run_date,
        active: updated.active,
        auto_post: updated.auto_post,
        note: updated.note,
      },
    });

    await loadFromDexie();
    void syncEngine.syncAll();
    return updated;
  }

  async function toggleRecurringRuleActive(id: string): Promise<void> {
    const existing = await db.recurring_rules.get(id);
    if (!existing) return;

    const nextActive = !existing.active;
    const nowIso = new Date().toISOString();
    const updated: RecurringRule = {
      ...existing,
      active: nextActive,
      updated: nowIso,
    };

    await db.recurring_rules.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'recurring_rules',
      operation: 'update',
      payload: {
        active: nextActive,
      },
    });

    await loadFromDexie();
  }

  async function deleteRecurringRule(id: string): Promise<void> {
    const existing = await db.recurring_rules.get(id);
    if (!existing) return;

    await db.recurring_rules.delete(id);
    await syncEngine.enqueueMutation({
      id,
      collection: 'recurring_rules',
      operation: 'delete',
      payload: {},
    });

    await loadFromDexie();
  }

  async function triggerRunDueRules(
    ruleId?: string,
  ): Promise<{ processedRules: number; createdTransactions: number }> {
    await syncEngine.flushOutbox();
    const result = await syncEngine.runDueRecurringRules(ruleId);
    await syncEngine.pullIncrementalChanges();
    await loadFromDexie();
    return result;
  }

  return {
    accountTypes,
    transactionTypes,
    accounts,
    categories,
    transactions,
    budgets,
    recurringRules,
    pendingOutboxIds,
    selectedExpenseTypeId,
    syncStatus,
    activeAccountTypes,
    archivedAccountTypes,
    activeTransactionTypes,
    archivedTransactionTypes,
    activeCategories,
    archivedCategories,
    activeAccounts,
    archivedAccounts,
    activeBudgets,
    accountTypeById,
    accountTypeByCode,
    transactionTypeById,
    categoryById,
    accountById,
    recurringRuleById,
    resolveAccountType,
    isAccountIncludedInNetWorth,
    recurringSummary,
    getRuleAccountCents,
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
    budgetProgressList,
    initSyncListener,
    loadFromDexie,
    resetState,
    shiftAnalyticsMonth,
    resetAnalyticsMonth,
    createTransaction,
    getReceiptPreviewSource,
    softDeleteTransaction,
    createAccount,
    updateAccount,
    toggleArchiveAccount,
    createCategory,
    updateCategory,
    toggleArchiveCategory,
    reorderCategories,
    getCategoryUsageStats,
    deleteCategory,
    createAccountType,
    updateAccountType,
    toggleArchiveAccountType,
    reorderAccountTypes,
    getAccountTypeUsageStats,
    deleteAccountType,
    createTransactionType,
    updateTransactionType,
    toggleArchiveTransactionType,
    reorderTransactionTypes,
    getTransactionTypeUsageStats,
    deleteTransactionType,
    upsertBudget,
    reorderBudgets,
    deleteBudget,
    createRecurringRule,
    updateRecurringRule,
    toggleRecurringRuleActive,
    deleteRecurringRule,
    triggerRunDueRules,
  };
});
