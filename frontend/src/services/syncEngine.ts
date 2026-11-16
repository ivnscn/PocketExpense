import { ClientResponseError } from 'pocketbase';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import type {
  Account,
  Budget,
  Category,
  OutboxEntry,
  RecurringRule,
  SyncCollectionName,
  Transaction,
} from '@/types/models';

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatusSnapshot {
  state: SyncState;
  pendingCount: number;
  failedCount: number;
  isOnline: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
}

type SyncListener = (snapshot: SyncStatusSnapshot, dataChanged: boolean) => void;

const SYNC_COLLECTIONS: readonly SyncCollectionName[] = [
  'accounts',
  'categories',
  'transactions',
  'budgets',
  'recurring_rules',
] as const;

const MAX_RETRIES = 5;

class SyncEngine {
  private listeners = new Set<SyncListener>();
  private flushPromise: Promise<void> | null = null;
  private flushQueued = false;
  private isPulling = false;
  private realtimeActive = false;
  private unsubscribes: Array<() => Promise<void>> = [];

  private state: SyncState =
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle';
  private lastSyncedAt: string | null = null;
  private lastError: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.boundOnline);
      window.addEventListener('offline', this.boundOffline);
    }
  }

  private boundOnline = () => {
    this.state = 'idle';
    void this.emitStatus(false);
    void this.syncAll();
  };

  private boundOffline = () => {
    this.state = 'offline';
    void this.emitStatus(false);
  };

  private boundVisibility = () => {
    if (document.visibilityState === 'visible' && navigator.onLine && pb.authStore.isValid) {
      void this.syncAll();
    }
  };

  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    void this.getSnapshot().then((snap) => listener(snap, false));
    return () => {
      this.listeners.delete(listener);
    };
  }

  async getSnapshot(): Promise<SyncStatusSnapshot> {
    const allOutbox = await db.outbox.toArray();
    const pendingCount = allOutbox.filter(
      (item) => item.status === 'pending' || item.status === 'syncing',
    ).length;
    const failedCount = allOutbox.filter((item) => item.status === 'failed').length;
    const navigatorOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const isOnline = navigatorOnline && this.state !== 'offline';

    return {
      state: !isOnline ? 'offline' : this.state,
      pendingCount,
      failedCount,
      isOnline,
      lastSyncedAt: this.lastSyncedAt,
      lastError: this.lastError,
    };
  }

  private async emitStatus(dataChanged: boolean): Promise<void> {
    const snapshot = await this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot, dataChanged);
    }
  }

  async enqueueMutation(
    entry: Omit<OutboxEntry, 'seq' | 'status' | 'retryCount' | 'createdAt'>,
  ): Promise<void> {
    await db.outbox.add({
      ...entry,
      status: 'pending',
      retryCount: 0,
      createdAt: Date.now(),
    });
    await this.emitStatus(true);
    void this.flushOutbox();
  }

  private resolveReceiptFilename(receiptBlob: Blob): string {
    if ('name' in receiptBlob && typeof (receiptBlob as File).name === 'string') {
      const candidate = (receiptBlob as File).name.trim();
      if (candidate) return candidate;
    }
    const mime = receiptBlob.type.toLowerCase();
    if (mime === 'application/pdf') return `receipt_${Date.now()}.pdf`;
    if (mime === 'image/png') return `receipt_${Date.now()}.png`;
    if (mime === 'image/webp') return `receipt_${Date.now()}.webp`;
    return `receipt_${Date.now()}.jpg`;
  }

  private buildRequestBody(
    operation: OutboxEntry['operation'],
    payload: Record<string, unknown>,
    receiptBlob?: Blob,
  ): Record<string, unknown> | FormData {
    const sanitized: Record<string, unknown> = { ...payload };
    if (operation === 'update') {
      // PocketBase updateRule enforces @request.body.user:isset = false
      delete sanitized.user;
      delete sanitized.id;
      delete sanitized.created;
      delete sanitized.updated;
    }

    if (receiptBlob) {
      delete sanitized.receipt;
      const formData = new FormData();
      for (const [k, v] of Object.entries(sanitized)) {
        if (v !== undefined && v !== null) {
          formData.append(k, String(v));
        }
      }
      formData.append('receipt', receiptBlob, this.resolveReceiptFilename(receiptBlob));
      return formData;
    }

    return sanitized;
  }

  private async upsertLocalRecord(
    collection: SyncCollectionName,
    record: Record<string, unknown>,
  ): Promise<void> {
    switch (collection) {
      case 'accounts':
        await db.accounts.put(record as unknown as Account);
        break;
      case 'categories':
        await db.categories.put(record as unknown as Category);
        break;
      case 'transactions':
        await db.transactions.put(record as unknown as Transaction);
        break;
      case 'budgets':
        await db.budgets.put(record as unknown as Budget);
        break;
      case 'recurring_rules':
        await db.recurring_rules.put(record as unknown as RecurringRule);
        break;
    }
  }

  private async deleteLocalRecord(collection: SyncCollectionName, id: string): Promise<void> {
    switch (collection) {
      case 'accounts':
        await db.accounts.delete(id);
        break;
      case 'categories':
        await db.categories.delete(id);
        break;
      case 'transactions':
        await db.transactions.delete(id);
        break;
      case 'budgets':
        await db.budgets.delete(id);
        break;
      case 'recurring_rules':
        await db.recurring_rules.delete(id);
        break;
    }
  }

  private async getLocalRecord(
    collection: SyncCollectionName,
    id: string,
  ): Promise<{ updated: string; deleted_at?: string } | undefined> {
    switch (collection) {
      case 'accounts':
        return db.accounts.get(id);
      case 'categories':
        return db.categories.get(id);
      case 'transactions':
        return db.transactions.get(id);
      case 'budgets':
        return db.budgets.get(id);
      case 'recurring_rules':
        return db.recurring_rules.get(id);
    }
  }

  async flushOutbox(): Promise<void> {
    if (this.flushPromise) {
      this.flushQueued = true;
      return this.flushPromise;
    }

    if ((typeof navigator !== 'undefined' && !navigator.onLine) || this.state === 'offline') {
      this.state = 'offline';
      await this.emitStatus(false);
      return;
    }

    if (!pb.authStore.isValid) {
      return;
    }

    this.flushPromise = this.runFlushLoop();
    try {
      await this.flushPromise;
    } finally {
      this.flushPromise = null;
    }
  }

  private async runFlushLoop(): Promise<void> {
    do {
      this.flushQueued = false;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.state = 'offline';
        await this.emitStatus(false);
        return;
      }
      if (!pb.authStore.isValid) {
        return;
      }

      this.state = 'syncing';
      this.lastError = null;
      await this.emitStatus(false);

      let anySynced = false;

      try {
        const entries = await db.outbox.orderBy('seq').toArray();
        const actionable = entries.filter(
          (e) => e.status === 'pending' || (e.status === 'failed' && e.retryCount < MAX_RETRIES),
        );

        for (const entry of actionable) {
          if (entry.seq === undefined) continue;
          await db.outbox.update(entry.seq, { status: 'syncing' });

          try {
            if (entry.operation === 'create') {
              const body = this.buildRequestBody('create', entry.payload, entry.receiptBlob);
              try {
                const created = await pb.collection(entry.collection).create(body);
                await this.upsertLocalRecord(entry.collection, created);
              } catch (err) {
                if (err instanceof ClientResponseError && err.status === 400) {
                  // Idempotent duplicate check: see if record with this 15-char ID already exists
                  try {
                    const existing = await pb.collection(entry.collection).getOne(entry.id);
                    await this.upsertLocalRecord(entry.collection, existing);
                  } catch {
                    throw err;
                  }
                } else {
                  throw err;
                }
              }
            } else if (entry.operation === 'update') {
              const body = this.buildRequestBody('update', entry.payload, entry.receiptBlob);
              try {
                const updated = await pb.collection(entry.collection).update(entry.id, body);
                await this.upsertLocalRecord(entry.collection, updated);
              } catch (err) {
                if (err instanceof ClientResponseError && err.status === 404) {
                  await this.deleteLocalRecord(entry.collection, entry.id);
                } else {
                  throw err;
                }
              }
            } else if (entry.operation === 'delete') {
              try {
                await pb.collection(entry.collection).delete(entry.id);
              } catch (err) {
                if (!(err instanceof ClientResponseError && err.status === 404)) {
                  throw err;
                }
              }
              await this.deleteLocalRecord(entry.collection, entry.id);
            }

            await db.outbox.delete(entry.seq);
            anySynced = true;
          } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            const nextRetries = entry.retryCount + 1;
            const isOfflineErr =
              err instanceof ClientResponseError && err.status === 0;

            await db.outbox.update(entry.seq, {
              status: isOfflineErr ? 'pending' : nextRetries >= MAX_RETRIES ? 'failed' : 'pending',
              retryCount: nextRetries,
              lastError: errorMessage,
            });

            if (isOfflineErr) {
              this.state = 'offline';
              break;
            }
            this.lastError = errorMessage;
          }
        }

        if (this.state !== 'offline') {
          const remainingFailed = await db.outbox.where('status').equals('failed').count();
          this.state = remainingFailed > 0 ? 'error' : 'idle';
          if (anySynced) {
            this.lastSyncedAt = new Date().toISOString();
          }
        }
      } finally {
        await this.emitStatus(anySynced);
      }
    } while (this.flushQueued);
  }

  async pullIncrementalChanges(): Promise<void> {
    if (this.isPulling) return;
    if ((typeof navigator !== 'undefined' && !navigator.onLine) || this.state === 'offline') {
      this.state = 'offline';
      await this.emitStatus(false);
      return;
    }
    if (!pb.authStore.isValid) return;

    this.isPulling = true;
    this.state = 'syncing';
    await this.emitStatus(false);

    let changed = false;

    try {
      const pendingOutbox = await db.outbox
        .filter((e) => e.status === 'pending' || e.status === 'syncing')
        .toArray();

      for (const col of SYNC_COLLECTIONS) {
        const cursorKey = `cursor_${col}`;
        const cursorMeta = await db.meta.get(cursorKey);
        const filter = cursorMeta?.value ? `updated >= "${cursorMeta.value}"` : undefined;

        const records = await pb.collection(col).getFullList({
          filter,
          sort: 'updated',
        });

        const pendingIds = new Set(
          pendingOutbox.filter((e) => e.collection === col).map((e) => e.id),
        );

        let maxUpdated = cursorMeta?.value ?? '';

        for (const rec of records) {
          const remoteUpdated = String(rec.updated ?? '');
          if (remoteUpdated > maxUpdated) {
            maxUpdated = remoteUpdated;
          }

          if (pendingIds.has(rec.id)) {
            // Never overwrite local pending outbox mutation
            continue;
          }

          const local = await this.getLocalRecord(col, rec.id);
          const remoteDeletedAt = typeof rec.deleted_at === 'string' ? rec.deleted_at : '';

          if (!local) {
            await this.upsertLocalRecord(col, rec);
            changed = true;
            continue;
          }

          // Soft deletion wins over concurrent edits if deleted_at >= local.updated
          if (remoteDeletedAt && remoteDeletedAt >= local.updated) {
            await this.upsertLocalRecord(col, rec);
            changed = true;
            continue;
          }

          // Last-Write-Wins via ISO updated timestamps
          if (remoteUpdated >= local.updated) {
            await this.upsertLocalRecord(col, rec);
            changed = true;
          }
        }

        if (maxUpdated) {
          await db.meta.put({ key: cursorKey, value: maxUpdated });
        }
      }

      this.lastSyncedAt = new Date().toISOString();
      this.lastError = null;
      this.state = 'idle';
    } catch (err) {
      const isOfflineErr = err instanceof ClientResponseError && err.status === 0;
      if (isOfflineErr) {
        this.state = 'offline';
      } else {
        this.state = 'error';
        this.lastError = err instanceof Error ? err.message : String(err);
      }
    } finally {
      this.isPulling = false;
      await this.emitStatus(changed);
    }
  }

  async runDueRecurringRules(
    ruleId?: string,
  ): Promise<{ processedRules: number; createdTransactions: number }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { processedRules: 0, createdTransactions: 0 };
    }
    if (!pb.authStore.isValid) {
      return { processedRules: 0, createdTransactions: 0 };
    }

    try {
      const res = await pb.send<{
        processedRules?: number;
        createdTransactions?: number;
      }>('/api/recurring/run-due', {
        method: 'POST',
        body: ruleId ? { ruleId } : {},
      });
      return {
        processedRules: Number(res?.processedRules ?? 0),
        createdTransactions: Number(res?.createdTransactions ?? 0),
      };
    } catch {
      return { processedRules: 0, createdTransactions: 0 };
    }
  }

  async syncAll(): Promise<void> {
    if (typeof navigator === 'undefined' || navigator.onLine) {
      this.state = 'idle';
    }
    await this.flushOutbox();
    await this.runDueRecurringRules();
    await this.pullIncrementalChanges();
  }

  async startRealtimeSync(): Promise<void> {
    if (this.realtimeActive) return;
    if (!pb.authStore.isValid) return;

    this.realtimeActive = true;

    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibility);
    }

    for (const col of SYNC_COLLECTIONS) {
      try {
        const unsub = await pb.collection(col).subscribe('*', async (event) => {
          const pendingForId = await db.outbox
            .where('id')
            .equals(event.record.id)
            .filter((e) => e.collection === col && (e.status === 'pending' || e.status === 'syncing'))
            .count();

          if (pendingForId > 0) return;

          if (event.action === 'delete') {
            await this.deleteLocalRecord(col, event.record.id);
            await this.emitStatus(true);
            return;
          }

          const local = await this.getLocalRecord(col, event.record.id);
          const remoteUpdated = String(event.record.updated ?? '');
          const remoteDeletedAt =
            typeof event.record.deleted_at === 'string' ? event.record.deleted_at : '';

          if (
            !local ||
            (remoteDeletedAt && remoteDeletedAt >= local.updated) ||
            remoteUpdated >= local.updated
          ) {
            await this.upsertLocalRecord(col, event.record);
            this.lastSyncedAt = new Date().toISOString();
            await this.emitStatus(true);
          }
        });
        this.unsubscribes.push(unsub);
      } catch {
        // Realtime subscription falls back cleanly to foreground/online sync
      }
    }
  }

  async stopRealtimeSync(): Promise<void> {
    this.realtimeActive = false;

    if (typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundVisibility);
    }

    const currentUnsubs = [...this.unsubscribes];
    this.unsubscribes = [];
    for (const unsub of currentUnsubs) {
      try {
        await unsub();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export const syncEngine = new SyncEngine();
