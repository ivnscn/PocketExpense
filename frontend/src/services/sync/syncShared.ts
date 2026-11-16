import type { Table } from 'dexie';
import { getActiveVaultKey, restoreVaultKey } from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import {
  DEFAULT_ACCOUNT_TYPES_SEED,
  DEFAULT_TRANSACTION_TYPES_SEED,
} from '@/domain/taxonomy';
import { pb } from '@/services/pocketbase';
import type {
  CustomAccountType,
  CustomTransactionType,
  SyncCollectionName,
} from '@/types/models';
import { generateDeterministicPbId } from '@/utils/id';

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatusSnapshot {
  state: SyncState;
  pendingCount: number;
  failedCount: number;
  isOnline: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export type SyncListener = (snapshot: SyncStatusSnapshot, dataChanged: boolean) => void;

export const SYNC_COLLECTIONS: readonly SyncCollectionName[] = [
  'account_types',
  'transaction_types',
  'accounts',
  'categories',
  'transactions',
  'budgets',
  'recurring_rules',
] as const;

export const MAX_RETRIES = 5;

export async function requireActiveOrRestoredVaultKey(): Promise<CryptoKey | null> {
  const userId = pb.authStore.record?.id;
  if (!userId) return null;
  return getActiveVaultKey(userId) ?? (await restoreVaultKey(userId));
}

function getDexieTable(collection: SyncCollectionName): Table<Record<string, unknown>, string> {
  return db[collection] as unknown as Table<Record<string, unknown>, string>;
}

export async function upsertLocalRecord(
  collection: SyncCollectionName,
  record: Record<string, unknown>,
): Promise<void> {
  await getDexieTable(collection).put(record);
}

export async function deleteLocalRecord(collection: SyncCollectionName, id: string): Promise<void> {
  await getDexieTable(collection).delete(id);
}

export async function getLocalRecord(
  collection: SyncCollectionName,
  id: string,
): Promise<{ updated: string; deleted_at?: string } | undefined> {
  return (await getDexieTable(collection).get(id)) as
    | { updated: string; deleted_at?: string }
    | undefined;
}

export async function ensureDefaultTaxonomyIfEmpty(): Promise<boolean> {
  const uid = pb.authStore.record?.id;
  if (!uid) return false;

  const nowIso = new Date().toISOString();
  let changed = false;

  const existingAccountTypes = await db.account_types.where('user').equals(uid).toArray();
  if (existingAccountTypes.length === 0) {
    const seededTypesByCode = new Map<string, CustomAccountType>();
    for (const seed of DEFAULT_ACCOUNT_TYPES_SEED) {
      const id = await generateDeterministicPbId(`acct_type:${uid}:${seed.code}`);
      const rec: CustomAccountType = {
        id,
        user: uid,
        code: seed.code,
        name: seed.name,
        icon: seed.icon,
        color: seed.color,
        include_in_net_worth: seed.include_in_net_worth,
        sort_order: seed.sort_order,
        archived: false,
        created: nowIso,
        updated: nowIso,
      };
      await db.account_types.put(rec);
      await db.outbox.add({
        id,
        collection: 'account_types',
        operation: 'create',
        payload: {
          id: rec.id,
          user: rec.user,
          code: rec.code,
          name: rec.name,
          icon: rec.icon,
          color: rec.color,
          include_in_net_worth: rec.include_in_net_worth,
          sort_order: rec.sort_order,
          archived: rec.archived,
        },
        status: 'pending',
        retryCount: 0,
        createdAt: Date.now(),
      });
      seededTypesByCode.set(seed.code, rec);
    }

    const userAccounts = await db.accounts.where('user').equals(uid).toArray();
    for (const acc of userAccounts) {
      if (!acc.account_type) {
        const matched = seededTypesByCode.get(acc.type) ?? seededTypesByCode.get('checking');
        if (matched) {
          await db.accounts.put({
            ...acc,
            account_type: matched.id,
            include_in_net_worth: matched.include_in_net_worth,
            icon: acc.icon || matched.icon,
          });
        }
      }
    }
    changed = true;
  }

  const existingTxTypes = await db.transaction_types.where('user').equals(uid).toArray();
  if (existingTxTypes.length === 0) {
    for (const seed of DEFAULT_TRANSACTION_TYPES_SEED) {
      const id = await generateDeterministicPbId(`tx_type:${uid}:${seed.code}`);
      const rec: CustomTransactionType = {
        id,
        user: uid,
        code: seed.code,
        name: seed.name,
        applies_to: seed.applies_to,
        icon: seed.icon,
        color: seed.color,
        sort_order: seed.sort_order,
        archived: false,
        created: nowIso,
        updated: nowIso,
      };
      await db.transaction_types.put(rec);
      await db.outbox.add({
        id,
        collection: 'transaction_types',
        operation: 'create',
        payload: {
          id: rec.id,
          user: rec.user,
          code: rec.code,
          name: rec.name,
          applies_to: rec.applies_to,
          icon: rec.icon,
          color: rec.color,
          sort_order: rec.sort_order,
          archived: rec.archived,
        },
        status: 'pending',
        retryCount: 0,
        createdAt: Date.now(),
      });
    }
    changed = true;
  }

  return changed;
}
