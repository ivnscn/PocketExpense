import {
  formatDayGroupLabel,
  formatMonthLabel,
  toLocalDateKey,
} from '@/domain/recurrence';
import type {
  Budget,
  Category,
  CustomTransactionType,
  Transaction,
} from '@/types/models';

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

export type AccountScope = string | ReadonlySet<string>;

function isScopeAll(scope: AccountScope): boolean {
  return scope === 'all';
}

function isAccountInScope(scope: AccountScope, accountId: string): boolean {
  if (!accountId) return false;
  return typeof scope === 'string' ? accountId === scope : scope.has(accountId);
}

export function computeMonthStatsPure(
  monthPrefix: string,
  txs: Transaction[],
  selectedScope: AccountScope,
) {
  let incomeCents = 0;
  let expenseCents = 0;

  for (const tx of txs) {
    if (toLocalDateKey(tx.date).slice(0, 7) !== monthPrefix) continue;
    const amt = Math.trunc(tx.amount);
    if (tx.type === 'income') incomeCents += amt;
    else if (tx.type === 'expense') expenseCents += amt;
    else if (tx.type === 'transfer' && !isScopeAll(selectedScope)) {
      const fromIn = isAccountInScope(selectedScope, tx.account);
      const toIn = isAccountInScope(selectedScope, tx.to_account);
      if (toIn && !fromIn) incomeCents += amt;
      else if (fromIn && !toIn) expenseCents += amt;
    }
  }

  const netDeltaCents = incomeCents - expenseCents;
  const savingsRatePct =
    incomeCents > 0 ? Math.round((netDeltaCents * 100) / incomeCents) : expenseCents > 0 ? -100 : 0;
  return { incomeCents, expenseCents, netDeltaCents, savingsRatePct };
}

export function computeExpenseGrouping(
  txs: Transaction[],
  monthPrefix: string,
  getGroupKey: (tx: Transaction) => string,
): { grouped: Map<string, { totalCents: number; txCount: number }>; totalExpenseCents: number } {
  const grouped = new Map<string, { totalCents: number; txCount: number }>();
  let totalExpenseCents = 0;

  for (const tx of txs) {
    if (tx.type !== 'expense' || toLocalDateKey(tx.date).slice(0, 7) !== monthPrefix) continue;
    const amt = Math.trunc(tx.amount);
    totalExpenseCents += amt;
    const key = getGroupKey(tx);
    const entry = grouped.get(key) ?? { totalCents: 0, txCount: 0 };
    entry.totalCents += amt;
    entry.txCount += 1;
    grouped.set(key, entry);
  }

  return { grouped, totalExpenseCents };
}

export function buildMultiMonthSeriesPure(
  anchorMonthKey: string,
  txs: Transaction[],
  selectedScope: AccountScope,
): MonthlyComparisonPoint[] {
  const [yStr, mStr] = anchorMonthKey.split('-');
  const baseYear = Number.parseInt(yStr ?? '2026', 10);
  const baseMonth = Number.parseInt(mStr ?? '1', 10);
  const points: MonthlyComparisonPoint[] = [];

  for (let offset = -5; offset <= 0; offset += 1) {
    const d = new Date(baseYear, baseMonth - 1 + offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const stats = computeMonthStatsPure(key, txs, selectedScope);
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
}

export function buildDailyCashflowSeriesPure(
  txs: Transaction[],
  selectedScope: AccountScope,
): DailyCashflowPoint[] {
  const now = new Date();
  const byDay = new Map<string, { incomeCents: number; expenseCents: number }>();
  const days: DailyCashflowPoint[] = [];

  for (let offset = 13; offset >= 0; offset -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = toLocalDateKey(d.toISOString());
    byDay.set(key, { incomeCents: 0, expenseCents: 0 });
    days.push({ dateKey: key, label: String(d.getDate()), incomeCents: 0, expenseCents: 0 });
  }

  for (const tx of txs) {
    const bucket = byDay.get(toLocalDateKey(tx.date));
    if (!bucket) continue;
    const amt = Math.trunc(tx.amount);
    if (tx.type === 'income') bucket.incomeCents += amt;
    else if (tx.type === 'expense') bucket.expenseCents += amt;
    else if (tx.type === 'transfer' && !isScopeAll(selectedScope)) {
      const fromIn = isAccountInScope(selectedScope, tx.account);
      const toIn = isAccountInScope(selectedScope, tx.to_account);
      if (toIn && !fromIn) bucket.incomeCents += amt;
      else if (fromIn && !toIn) bucket.expenseCents += amt;
    }
  }

  return days.map((d) => ({ ...d, ...(byDay.get(d.dateKey) ?? { incomeCents: 0, expenseCents: 0 }) }));
}

export function buildGroupedTransactionsPure(
  txs: Transaction[],
  selectedScope: AccountScope,
): TransactionDayGroup[] {
  const groups = new Map<string, TransactionDayGroup>();
  for (const tx of txs) {
    const key = toLocalDateKey(tx.date);
    let group = groups.get(key);
    if (!group) {
      group = { dateKey: key, label: formatDayGroupLabel(key), netCents: 0, items: [] };
      groups.set(key, group);
    }
    group.items.push(tx);
    const amt = Math.trunc(tx.amount);
    if (tx.type === 'income') group.netCents += amt;
    else if (tx.type === 'expense') group.netCents -= amt;
    else if (tx.type === 'transfer' && !isScopeAll(selectedScope)) {
      const fromIn = isAccountInScope(selectedScope, tx.account);
      const toIn = isAccountInScope(selectedScope, tx.to_account);
      if (toIn && !fromIn) group.netCents += amt;
      else if (fromIn && !toIn) group.netCents -= amt;
    }
  }
  return Array.from(groups.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export interface SelectedTransactionsSummary {
  netCents: number;
  volumeCents: number;
  displayCents: number;
  isPositive: boolean;
  isVolumeOnly: boolean;
}

export function computeSelectedTransactionsTotalPure(
  txs: Transaction[],
  selectedScope: AccountScope,
): SelectedTransactionsSummary {
  let netCents = 0;
  let volumeCents = 0;

  for (const tx of txs) {
    const amt = Math.trunc(tx.amount);
    volumeCents += amt;
    if (tx.type === 'income') netCents += amt;
    else if (tx.type === 'expense') netCents -= amt;
    else if (tx.type === 'transfer' && !isScopeAll(selectedScope)) {
      const fromIn = isAccountInScope(selectedScope, tx.account);
      const toIn = isAccountInScope(selectedScope, tx.to_account);
      if (toIn && !fromIn) netCents += amt;
      else if (fromIn && !toIn) netCents -= amt;
    }
  }

  const isVolumeOnly =
    txs.length > 0 && netCents === 0 && txs.every((tx) => tx.type === 'transfer');
  const displayCents = isVolumeOnly ? volumeCents : netCents;
  const isPositive = !isVolumeOnly && netCents > 0;

  return { netCents, volumeCents, displayCents, isPositive, isVolumeOnly };
}
