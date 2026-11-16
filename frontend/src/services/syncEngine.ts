import { ClientResponseError } from 'pocketbase';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import { pullIncrementalCollections } from '@/services/sync/deltaPull';
import { flushPendingOutboxEntries } from '@/services/sync/outboxFlush';
import { subscribeToRealtimeCollections } from '@/services/sync/realtimeSubscriber';
import { runServerAndLocalDueRules } from '@/services/sync/recurringRunner';
import {
  type SyncListener,
  type SyncState,
  type SyncStatusSnapshot,
  ensureDefaultTaxonomyIfEmpty,
  requireActiveOrRestoredVaultKey,
} from '@/services/sync/syncShared';
import type { OutboxEntry } from '@/types/models';

export type { SyncState, SyncStatusSnapshot } from '@/services/sync/syncShared';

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
    const pendingCount = allOutbox.filter((i) => i.status === 'pending' || i.status === 'syncing').length;
    const failedCount = allOutbox.filter((i) => i.status === 'failed').length;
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
    await db.outbox.add({ ...entry, status: 'pending', retryCount: 0, createdAt: Date.now() });
    await this.emitStatus(true);
    void this.flushOutbox();
  }

  async ensureDefaultTaxonomyIfEmpty(): Promise<boolean> {
    const changed = await ensureDefaultTaxonomyIfEmpty();
    if (changed) await this.emitStatus(true);
    return changed;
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
    if (!pb.authStore.isValid || !(await requireActiveOrRestoredVaultKey())) return;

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
      const vaultKey = pb.authStore.isValid ? await requireActiveOrRestoredVaultKey() : null;
      if (!vaultKey) return;

      this.state = 'syncing';
      this.lastError = null;
      await this.emitStatus(false);

      let anySynced = false;
      try {
        const res = await flushPendingOutboxEntries(vaultKey);
        anySynced = res.anySynced;
        if (res.wentOffline) {
          this.state = 'offline';
        } else {
          this.lastError = res.lastError;
          const remainingFailed = await db.outbox.where('status').equals('failed').count();
          this.state = remainingFailed > 0 ? 'error' : 'idle';
          if (anySynced) this.lastSyncedAt = new Date().toISOString();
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
    const vaultKey = pb.authStore.isValid ? await requireActiveOrRestoredVaultKey() : null;
    if (!vaultKey) return;

    this.isPulling = true;
    this.state = 'syncing';
    await this.emitStatus(false);
    let changed = false;

    try {
      changed = await pullIncrementalCollections(vaultKey);
      this.lastSyncedAt = new Date().toISOString();
      this.lastError = null;
      this.state = 'idle';
    } catch (err) {
      if (err instanceof ClientResponseError && err.status === 0) {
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
    const result = await runServerAndLocalDueRules(() => this.flushOutbox(), ruleId);
    if (result.createdTransactions > 0 || result.processedRules > 0) {
      await this.emitStatus(true);
    }
    return result;
  }

  async syncAll(): Promise<void> {
    if (typeof navigator === 'undefined' || navigator.onLine) this.state = 'idle';
    await this.flushOutbox();
    await this.pullIncrementalChanges();
    await this.runDueRecurringRules();
    await this.flushOutbox();
  }

  async startRealtimeSync(): Promise<void> {
    if (this.realtimeActive || !pb.authStore.isValid) return;
    this.realtimeActive = true;
    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', this.boundVisibility);
    }
    this.unsubscribes = await subscribeToRealtimeCollections(async () => {
      this.lastSyncedAt = new Date().toISOString();
      await this.emitStatus(true);
    });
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
