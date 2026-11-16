export type AccountType = 'checking' | 'cash' | 'card' | 'savings';
export type CategoryType = 'expense' | 'income';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type BudgetPeriod = 'monthly' | 'weekly';
export type SyncCollectionName = 'accounts' | 'categories' | 'transactions' | 'budgets';
export type OutboxOperation = 'create' | 'update' | 'delete';
export type OutboxStatus = 'pending' | 'syncing' | 'failed';

export interface BaseRecord {
  id: string;
  collectionId?: string;
  collectionName?: string;
  user: string;
  created: string;
  updated: string;
}

export interface Account extends BaseRecord {
  name: string;
  type: AccountType;
  /** Integer cents (e.g. 1250 = €12.50) */
  initial_balance: number;
  currency: string;
  color: string;
  archived: boolean;
}

export interface Category extends BaseRecord {
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

export interface Transaction extends BaseRecord {
  account: string;
  to_account: string;
  category: string;
  type: TransactionType;
  /** Positive integer cents (e.g. 1250 = €12.50) */
  amount: number;
  date: string;
  note: string;
  receipt: string;
  deleted_at: string;
}

export interface Budget extends BaseRecord {
  category: string;
  /** Positive integer cents */
  amount_limit: number;
  period: BudgetPeriod;
}

export interface MonthlyCategorySummary {
  id: string;
  user: string;
  category: string;
  type: TransactionType;
  month: string;
  /** Integer cents */
  total_cents: number;
  tx_count: number;
}

export interface OutboxEntry {
  seq?: number;
  id: string;
  collection: SyncCollectionName;
  operation: OutboxOperation;
  payload: Record<string, unknown>;
  receiptBlob?: Blob;
  status: OutboxStatus;
  retryCount: number;
  createdAt: number;
  lastError?: string;
}

export interface MetaEntry {
  key: string;
  value: string;
}
