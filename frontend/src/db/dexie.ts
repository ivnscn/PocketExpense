import Dexie, { type Table } from 'dexie';
import type {
  Account,
  Budget,
  Category,
  CustomAccountType,
  CustomTransactionType,
  MetaEntry,
  OutboxEntry,
  RecurringRule,
  Transaction,
  VaultKeyEntry,
} from '@/types/models';

export class PocketExpenseDB extends Dexie {
  account_types!: Table<CustomAccountType, string>;
  transaction_types!: Table<CustomTransactionType, string>;
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  budgets!: Table<Budget, string>;
  recurring_rules!: Table<RecurringRule, string>;
  outbox!: Table<OutboxEntry, number>;
  meta!: Table<MetaEntry, string>;
  vault_keys!: Table<VaultKeyEntry, string>;

  constructor() {
    super('PocketExpenseDB');
    this.version(1).stores({
      accounts: 'id, user, type, archived, updated',
      categories: 'id, user, type, updated',
      transactions: 'id, user, date, category, account, to_account, type, deleted_at, updated',
      budgets: 'id, user, category, period, updated',
      outbox: '++seq, id, collection, operation, status, createdAt',
      meta: 'key',
    });

    this.version(2).stores({
      accounts: 'id, user, type, archived, updated',
      categories: 'id, user, type, updated',
      transactions:
        'id, user, date, category, account, to_account, type, recurring_rule, occurrence_date, deleted_at, updated',
      budgets: 'id, user, category, period, updated',
      recurring_rules:
        'id, user, account, category, kind, type, frequency, next_run_date, active, updated',
      outbox: '++seq, id, collection, operation, status, createdAt',
      meta: 'key',
    });

    this.version(3).stores({
      accounts: 'id, user, type, archived, updated',
      categories: 'id, user, type, updated',
      transactions:
        'id, user, date, category, account, to_account, type, recurring_rule, occurrence_date, deleted_at, updated',
      budgets: 'id, user, category, period, updated',
      recurring_rules:
        'id, user, account, category, kind, type, frequency, next_run_date, active, updated',
      outbox: '++seq, id, collection, operation, status, createdAt',
      meta: 'key',
      vault_keys: 'userId',
    });

    this.version(4).stores({
      account_types: 'id, user, code, archived, sort_order, updated',
      transaction_types: 'id, user, code, applies_to, archived, sort_order, updated',
      accounts: 'id, user, type, account_type, archived, sort_order, updated',
      categories: 'id, user, type, parent, archived, sort_order, updated',
      transactions:
        'id, user, date, category, account, to_account, type, expense_type, recurring_rule, occurrence_date, deleted_at, updated',
      budgets: 'id, user, category, scope_type, expense_type, period, archived, sort_order, updated',
      recurring_rules:
        'id, user, account, category, expense_type, kind, type, frequency, next_run_date, active, updated',
      outbox: '++seq, id, collection, operation, status, createdAt',
      meta: 'key',
      vault_keys: 'userId',
    });

    this.version(5).stores({
      account_types: 'id, user, code, archived, sort_order, updated',
      transaction_types: 'id, user, code, applies_to, archived, sort_order, updated',
      accounts: 'id, user, type, account_type, parent_account, archived, sort_order, updated',
      categories: 'id, user, type, parent, archived, sort_order, updated',
      transactions:
        'id, user, date, category, account, to_account, type, expense_type, recurring_rule, occurrence_date, deleted_at, updated',
      budgets: 'id, user, category, scope_type, expense_type, period, archived, sort_order, updated',
      recurring_rules:
        'id, user, account, category, expense_type, kind, type, frequency, next_run_date, active, updated',
      outbox: '++seq, id, collection, operation, status, createdAt',
      meta: 'key',
      vault_keys: 'userId',
    });
  }
}

export const db = new PocketExpenseDB();

export async function clearUserLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.account_types,
      db.transaction_types,
      db.accounts,
      db.categories,
      db.transactions,
      db.budgets,
      db.recurring_rules,
      db.outbox,
      db.meta,
      db.vault_keys,
    ],
    async () => {
      await Promise.all([
        db.account_types.clear(),
        db.transaction_types.clear(),
        db.accounts.clear(),
        db.categories.clear(),
        db.transactions.clear(),
        db.budgets.clear(),
        db.recurring_rules.clear(),
        db.outbox.clear(),
        db.meta.clear(),
        db.vault_keys.clear(),
      ]);
    },
  );
}
