export type AccountType = 'checking' | 'cash' | 'card' | 'savings';
export type CategoryType = 'expense' | 'income';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type BudgetPeriod = 'monthly' | 'weekly';
export type RecurringKind = 'subscription' | 'direct_debit' | 'recurring_income' | 'installment';
export type RecurringRuleType = 'expense' | 'income';
export type SupportedCurrency = 'EUR' | 'USD' | 'GBP' | 'CHF';
export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type SyncCollectionName =
  | 'accounts'
  | 'categories'
  | 'transactions'
  | 'budgets'
  | 'recurring_rules';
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
  recurring_rule?: string;
  occurrence_date?: string;
  /** Original foreign-currency integer cents (e.g. 2000 = $20.00 USD) */
  foreign_amount_cents?: number;
  foreign_currency?: string;
  deleted_at: string;
}

export interface Budget extends BaseRecord {
  category: string;
  /** Positive integer cents */
  amount_limit: number;
  period: BudgetPeriod;
}

export interface RecurringRule extends BaseRecord {
  account: string;
  category: string;
  name: string;
  kind: RecurringKind;
  type: RecurringRuleType;
  /** Positive integer cents in original_currency */
  original_amount: number;
  original_currency: SupportedCurrency;
  /** Integer rate scaled by 1_000_000 (e.g. 925000 = 0.9250) */
  exchange_rate_micros: number;
  frequency: RecurringFrequency;
  /** Integer 1..31 */
  billing_day: number;
  next_run_date: string;
  active: boolean;
  auto_post: boolean;
  note: string;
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

export interface VaultKeyEntry {
  userId: string;
  key: CryptoKey;
  salt: string;
  updatedAt: string;
}
