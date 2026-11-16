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
  Category,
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

export interface MonthlyComparisonPoint {
  monthKey: string;
  shortLabel: string;
  fullLabel: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  savingsRatePct: number;
}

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

export const useFinanceStore = defineStore('finance', () => {
  const accounts = ref<Account[]>([]);
  const categories = ref<Category[]>([]);
  const transactions = ref<Transaction[]>([]);
  const budgets = ref<Budget[]>([]);
  const recurringRules = ref<RecurringRule[]>([]);
  const pendingOutboxIds = ref<Set<string>>(new Set());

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
    const [accList, catList, txList, budgetList, recurringList, outboxList] = await Promise.all([
      db.accounts.toArray(),
      db.categories.toArray(),
      db.transactions.toArray(),
      db.budgets.toArray(),
      db.recurring_rules.toArray(),
      db.outbox.toArray(),
    ]);

    accounts.value = (uid ? accList.filter((a) => a.user === uid) : accList).sort((a, b) =>
      a.name.localeCompare(b.name, 'it'),
    );
    categories.value = (uid ? catList.filter((c) => c.user === uid) : catList).sort((a, b) =>
      a.name.localeCompare(b.name, 'it'),
    );
    transactions.value = (uid ? txList.filter((t) => t.user === uid) : txList)
      .filter((t) => !t.deleted_at)
      .sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));
    budgets.value = uid ? budgetList.filter((b) => b.user === uid) : budgetList;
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
    accounts.value = [];
    categories.value = [];
    transactions.value = [];
    budgets.value = [];
    recurringRules.value = [];
    pendingOutboxIds.value = new Set();
  }

  const activeAccounts = computed<Account[]>(() =>
    accounts.value.filter((a) => !a.archived),
  );

  const archivedAccounts = computed<Account[]>(() =>
    accounts.value.filter((a) => a.archived),
  );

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

  const uiStore = useUiStore();

  const displayedBalanceCents = computed<number>(() => {
    const selected = uiStore.selectedAccountId;
    if (selected === 'all') {
      let total = 0;
      for (const acc of activeAccounts.value) {
        total += accountBalancesCents.value.get(acc.id) ?? 0;
      }
      return total;
    }
    return accountBalancesCents.value.get(selected) ?? 0;
  });

  const filteredTransactions = computed<Transaction[]>(() => {
    const selected = uiStore.selectedAccountId;
    if (selected === 'all') return transactions.value;
    return transactions.value.filter(
      (tx) => tx.account === selected || tx.to_account === selected,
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

  function computeMonthStats(monthPrefix: string) {
    const selected = uiStore.selectedAccountId;
    let incomeCents = 0;
    let expenseCents = 0;

    for (const tx of filteredTransactions.value) {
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

  const currentMonthStats = computed(() => computeMonthStats(currentMonthKey.value));

  const analyticsMonthStats = computed(() => computeMonthStats(analyticsMonthKey.value));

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

  const multiMonthComparisonSeries = computed<MonthlyComparisonPoint[]>(() => {
    const parts = analyticsMonthKey.value.split('-');
    const baseYear = Number.parseInt(parts[0] ?? '2026', 10);
    const baseMonth = Number.parseInt(parts[1] ?? '1', 10);
    const points: MonthlyComparisonPoint[] = [];

    for (let offset = -5; offset <= 0; offset += 1) {
      const d = new Date(baseYear, baseMonth - 1 + offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const stats = computeMonthStats(key);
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
    for (const tx of filteredTransactions.value) {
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

  const budgetProgressList = computed<BudgetProgressItem[]>(() => {
    const now = new Date();
    const monthPrefix = currentMonthKey.value;
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 6);
    const weekStartKey = toLocalDateKey(sevenDaysAgo.toISOString());

    const totalDaysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remainingMonthDays = Math.max(1, totalDaysInMonth - now.getDate() + 1);
    const dayOfWeek = (now.getDay() + 6) % 7;
    const remainingWeekDays = Math.max(1, 7 - dayOfWeek);

    return budgets.value.map((budget) => {
      let spentCents = 0;
      for (const tx of transactions.value) {
        if (tx.deleted_at || tx.type !== 'expense' || tx.category !== budget.category) {
          continue;
        }
        const txDay = toLocalDateKey(tx.date);
        if (budget.period === 'monthly' && txDay.slice(0, 7) === monthPrefix) {
          spentCents += Math.trunc(tx.amount);
        } else if (budget.period === 'weekly' && txDay >= weekStartKey) {
          spentCents += Math.trunc(tx.amount);
        }
      }

      const limit = Math.max(1, Math.trunc(budget.amount_limit));
      const remainingCents = Math.max(0, limit - spentCents);
      const remainingDays =
        budget.period === 'monthly' ? remainingMonthDays : remainingWeekDays;
      const dailyAllowanceCents = Math.floor(remainingCents / remainingDays);
      const percent = Math.round((spentCents * 100) / limit);
      const thresholdState: BudgetProgressItem['thresholdState'] =
        percent > 95 ? 'danger' : percent >= 75 ? 'warning' : 'normal';

      return {
        budget,
        category: categoryById.value.get(budget.category),
        spentCents,
        remainingCents,
        dailyAllowanceCents,
        remainingDays,
        percent,
        thresholdState,
      };
    });
  });

  async function createTransaction(input: {
    account: string;
    to_account?: string;
    category?: string;
    type: TransactionType;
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

    const record: Transaction = {
      id,
      user: uid,
      account: input.account,
      to_account: input.type === 'transfer' ? (input.to_account ?? '') : '',
      category: input.type === 'transfer' ? '' : (input.category ?? ''),
      type: input.type,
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

  async function createAccount(input: {
    name: string;
    type: AccountType;
    initialBalanceCents: number;
    currency?: SupportedCurrency;
    color: string;
  }): Promise<Account> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const account: Account = {
      id,
      user: uid,
      name: input.name.trim().slice(0, 60),
      type: input.type,
      initial_balance: Math.trunc(input.initialBalanceCents),
      currency: input.currency || 'EUR',
      color: input.color || '#0066FF',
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
      type: AccountType;
      initialBalanceCents: number;
      currency?: SupportedCurrency;
      color: string;
      archived?: boolean;
    },
  ): Promise<Account | null> {
    const existing = await db.accounts.get(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const updated: Account = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      type: input.type,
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

  async function upsertBudget(input: {
    id?: string;
    category: string;
    amountLimitCents: number;
    period: BudgetPeriod;
  }): Promise<Budget> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const safeLimit = Math.trunc(input.amountLimitCents);
    if (safeLimit < 1) throw new Error('Limite budget non valido');

    const existing = input.id
      ? budgets.value.find((b) => b.id === input.id)
      : budgets.value.find((b) => b.category === input.category && b.period === input.period);
    const nowIso = new Date().toISOString();

    if (existing) {
      const updated: Budget = {
        ...existing,
        category: input.category,
        amount_limit: safeLimit,
        period: input.period,
        updated: nowIso,
      };
      await db.budgets.put(updated);
      await syncEngine.enqueueMutation({
        id: existing.id,
        collection: 'budgets',
        operation: 'update',
        payload: {
          category: updated.category,
          amount_limit: updated.amount_limit,
          period: updated.period,
        },
      });
      await loadFromDexie();
      return updated;
    }

    const id = generatePbId();
    const budget: Budget = {
      id,
      user: uid,
      category: input.category,
      amount_limit: safeLimit,
      period: input.period,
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
        category: budget.category,
        amount_limit: budget.amount_limit,
        period: budget.period,
      },
    });

    await loadFromDexie();
    return budget;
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

  async function createRecurringRule(input: {
    account: string;
    category: string;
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
    accounts,
    categories,
    transactions,
    budgets,
    recurringRules,
    pendingOutboxIds,
    syncStatus,
    activeAccounts,
    archivedAccounts,
    categoryById,
    accountById,
    recurringRuleById,
    recurringSummary,
    getRuleAccountCents,
    accountBalancesCents,
    displayedBalanceCents,
    filteredTransactions,
    currentMonthKey,
    currentMonthStats,
    analyticsMonthKey,
    analyticsMonthLabel,
    analyticsMonthStats,
    analyticsCategoryBreakdown,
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
    upsertBudget,
    deleteBudget,
    createRecurringRule,
    updateRecurringRule,
    toggleRecurringRuleActive,
    deleteRecurringRule,
    triggerRunDueRules,
  };
});
