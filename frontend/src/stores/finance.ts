import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import { syncEngine, type SyncStatusSnapshot } from '@/services/syncEngine';
import type {
  Account,
  AccountType,
  Budget,
  BudgetPeriod,
  Category,
  Transaction,
  TransactionType,
} from '@/types/models';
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
  percent: number;
  thresholdState: 'normal' | 'warning' | 'danger';
}

export interface DailyCashflowPoint {
  dateKey: string;
  label: string;
  incomeCents: number;
  expenseCents: number;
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
    const [accList, catList, txList, budgetList, outboxList] = await Promise.all([
      db.accounts.toArray(),
      db.categories.toArray(),
      db.transactions.toArray(),
      db.budgets.toArray(),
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
    pendingOutboxIds.value = new Set(outboxList.map((o) => o.id));
  }

  function resetState(): void {
    accounts.value = [];
    categories.value = [];
    transactions.value = [];
    budgets.value = [];
    pendingOutboxIds.value = new Set();
  }

  const activeAccounts = computed<Account[]>(() =>
    accounts.value.filter((a) => !a.archived),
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

  const currentMonthStats = computed(() => {
    const monthPrefix = currentMonthKey.value;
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

    return {
      incomeCents,
      expenseCents,
      netDeltaCents: incomeCents - expenseCents,
    };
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
      const percent = Math.round((spentCents * 100) / limit);
      const thresholdState: BudgetProgressItem['thresholdState'] =
        percent > 95 ? 'danger' : percent >= 75 ? 'warning' : 'normal';

      return {
        budget,
        category: categoryById.value.get(budget.category),
        spentCents,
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
      receipt: '',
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
      currency: 'EUR',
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

  async function upsertBudget(input: {
    category: string;
    amountLimitCents: number;
    period: BudgetPeriod;
  }): Promise<Budget> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const safeLimit = Math.trunc(input.amountLimitCents);
    if (safeLimit < 1) throw new Error('Limite budget non valido');

    const existing = budgets.value.find(
      (b) => b.category === input.category && b.period === input.period,
    );
    const nowIso = new Date().toISOString();

    if (existing) {
      const updated: Budget = {
        ...existing,
        amount_limit: safeLimit,
        updated: nowIso,
      };
      await db.budgets.put(updated);
      await syncEngine.enqueueMutation({
        id: existing.id,
        collection: 'budgets',
        operation: 'update',
        payload: {
          amount_limit: safeLimit,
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

  return {
    accounts,
    categories,
    transactions,
    budgets,
    pendingOutboxIds,
    syncStatus,
    activeAccounts,
    categoryById,
    accountById,
    accountBalancesCents,
    displayedBalanceCents,
    filteredTransactions,
    currentMonthStats,
    monthlyCashflowSeries,
    groupedTransactions,
    budgetProgressList,
    initSyncListener,
    loadFromDexie,
    resetState,
    createTransaction,
    softDeleteTransaction,
    createAccount,
    upsertBudget,
  };
});
