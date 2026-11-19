export type AccountTypeCode =
  | 'checking'
  | 'cash'
  | 'card'
  | 'savings'
  | 'investments'
  | 'meal_vouchers'
  | 'custom';

export type AccountType = AccountTypeCode | (string & {});

export type CategoryType = 'expense' | 'income' | 'both';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type BudgetPeriod = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom_range';
export type BudgetScopeType = 'single_category' | 'multi_category' | 'expense_type';
export type RecurringKind = 'subscription' | 'direct_debit' | 'recurring_income' | 'installment';
export type RecurringRuleType = 'expense' | 'income';
export type SupportedCurrency = 'EUR' | 'USD' | 'GBP' | 'CHF';
export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export type SyncCollectionName =
  | 'account_types'
  | 'transaction_types'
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

export interface CustomAccountType extends BaseRecord {
  code: string;
  name: string;
  icon: string;
  color: string;
  include_in_net_worth: boolean;
  sort_order: number;
  archived: boolean;
}

export interface CustomTransactionType extends BaseRecord {
  code: string;
  name: string;
  applies_to: CategoryType;
  icon: string;
  color: string;
  sort_order: number;
  archived: boolean;
}

export interface Account extends BaseRecord {
  name: string;
  type: AccountType;
  account_type?: string;
  parent_account?: string;
  icon?: string;
  include_in_net_worth?: boolean;
  sort_order?: number;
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
  parent?: string;
  sort_order?: number;
  archived?: boolean;
}

export interface Transaction extends BaseRecord {
  account: string;
  to_account: string;
  category: string;
  type: TransactionType;
  expense_type?: string;
  tags?: string[];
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
  name?: string;
  icon?: string;
  color?: string;
  scope_type?: BudgetScopeType;
  category: string;
  category_ids?: string[];
  categories_json?: string;
  expense_type?: string;
  /** Positive integer cents */
  amount_limit: number;
  period: BudgetPeriod;
  start_date?: string;
  end_date?: string;
  rollover_unused?: boolean;
  sort_order?: number;
  archived?: boolean;
}

export interface RecurringRule extends BaseRecord {
  account: string;
  category: string;
  expense_type?: string;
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
  encryptedRecoveryKey?: string;
  updatedAt: string;
}

export type PatScope = 'read_only' | 'read_write';

export interface PersonalAccessTokenRecord {
  id: string;
  user: string;
  name: string;
  token_prefix: string;
  scope: PatScope;
  expires_at: string;
  last_used_at: string;
  revoked: boolean;
  created: string;
  updated: string;
}

export interface OAuthProviderInfo {
  name: string;
  displayName: string;
}

export interface McpCredentialBundle {
  schema_version: 1;
  generated_at: string;
  pocketbase_url: string;
  user_id: string;
  user_email: string;
  auth: {
    type: 'personal_access_token';
    token: string;
    token_prefix: string;
    scope: PatScope;
    expires_at: string | null;
  };
  zero_knowledge_vault: {
    cipher: 'AES-256-GCM';
    cipher_prefix: 'enc:v1:';
    vault_key: string;
    crypto_salt: string;
    e2ee_verifier: string;
  };
}
