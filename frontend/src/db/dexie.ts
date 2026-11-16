import Dexie, { type Table } from 'dexie';
import type {
  Account,
  Budget,
  Category,
  MetaEntry,
  OutboxEntry,
  Transaction,
} from '@/types/models';

export class PocketExpenseDB extends Dexie {
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  budgets!: Table<Budget, string>;
  outbox!: Table<OutboxEntry, number>;
  meta!: Table<MetaEntry, string>;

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
  }
}

export const db = new PocketExpenseDB();

export async function clearUserLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.accounts, db.categories, db.transactions, db.budgets, db.outbox, db.meta],
    async () => {
      await Promise.all([
        db.accounts.clear(),
        db.categories.clear(),
        db.transactions.clear(),
        db.budgets.clear(),
        db.outbox.clear(),
        db.meta.clear(),
      ]);
    },
  );
}
