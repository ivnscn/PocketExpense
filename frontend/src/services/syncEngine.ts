import { ClientResponseError } from 'pocketbase';
import {
  buildServerEncryptionUpgradePayload,
  decryptRecordFromServer,
  encryptReceiptBlob,
  encryptRecordPayload,
  getActiveVaultKey,
  restoreVaultKey,
} from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import type {
  Account,
  Budget,
  Category,
  CustomAccountType,
  CustomTransactionType,
  OutboxEntry,
  RecurringFrequency,
  RecurringRule,
  SyncCollectionName,
  Transaction,
} from '@/types/models';
import { computeConvertedAmountCents } from '@/utils/currency';
import { generateDeterministicPbId, generatePbId } from '@/utils/id';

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
  'account_types',
  'transaction_types',
  'accounts',
  'categories',
  'transactions',
  'budgets',
  'recurring_rules',
] as const;

const MAX_RETRIES = 5;

const DEFAULT_ACCOUNT_TYPES_SEED = [
  {
    code: 'checking',
    name: 'Conto Corrente',
    icon: 'landmark',
    color: '#0066FF',
    include_in_net_worth: true,
    sort_order: 1,
  },
  {
    code: 'card',
    name: 'Carta di Debito/Credito',
    icon: 'credit-card',
    color: '#0284C7',
    include_in_net_worth: true,
    sort_order: 2,
  },
  {
    code: 'cash',
    name: 'Contanti',
    icon: 'wallet',
    color: '#0D9488',
    include_in_net_worth: true,
    sort_order: 3,
  },
  {
    code: 'savings',
    name: 'Risparmio / Salvadanaio',
    icon: 'piggy-bank',
    color: '#059669',
    include_in_net_worth: true,
    sort_order: 4,
  },
  {
    code: 'investments',
    name: 'Investimenti / Liquidità',
    icon: 'trending-up',
    color: '#D97706',
    include_in_net_worth: true,
    sort_order: 5,
  },
  {
    code: 'meal_vouchers',
    name: 'Buoni Pasto',
    icon: 'utensils',
    color: '#EA580C',
    include_in_net_worth: false,
    sort_order: 6,
  },
] as const;

const DEFAULT_TRANSACTION_TYPES_SEED = [
  {
    code: 'fixed',
    name: 'Spesa Fissa',
    applies_to: 'expense' as const,
    icon: 'lock',
    color: '#0066FF',
    sort_order: 1,
  },
  {
    code: 'variable',
    name: 'Spesa Variabile',
    applies_to: 'expense' as const,
    icon: 'sliders-horizontal',
    color: '#0284C7',
    sort_order: 2,
  },
  {
    code: 'need',
    name: 'Necessità',
    applies_to: 'expense' as const,
    icon: 'shield-check',
    color: '#0D9488',
    sort_order: 3,
  },
  {
    code: 'want',
    name: 'Svago / Desideri',
    applies_to: 'expense' as const,
    icon: 'sparkles',
    color: '#D97706',
    sort_order: 4,
  },
  {
    code: 'reimbursable',
    name: 'Rimborsabile',
    applies_to: 'both' as const,
    icon: 'receipt',
    color: '#EA580C',
    sort_order: 5,
  },
  {
    code: 'work',
    name: 'Lavoro / P.IVA',
    applies_to: 'both' as const,
    icon: 'briefcase',
    color: '#475569',
    sort_order: 6,
  },
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function extractYmd(raw: string): string {
  const s = String(raw || '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function daysInMonthUtc(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function advanceNextRunDateYmd(
  ymd: string,
  frequency: RecurringFrequency,
  billingDay: number,
): string {
  const parts = ymd.split('-');
  const year = Number.parseInt(parts[0] ?? '2026', 10);
  const month = Number.parseInt(parts[1] ?? '1', 10);
  const day = Number.parseInt(parts[2] ?? '1', 10);

  if (frequency === 'weekly') {
    const dt = new Date(Date.UTC(year, month - 1, day + 7));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  const targetDay = billingDay >= 1 && billingDay <= 31 ? billingDay : day;

  if (frequency === 'monthly' || frequency === 'quarterly') {
    const step = frequency === 'quarterly' ? 3 : 1;
    const totalMonths = year * 12 + (month - 1) + step;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = (totalMonths % 12) + 1;
    const clampedDay = Math.min(targetDay, daysInMonthUtc(nextYear, nextMonth));
    return `${nextYear}-${pad2(nextMonth)}-${pad2(clampedDay)}`;
  }

  const nextYear = year + 1;
  const clampedDay = Math.min(targetDay, daysInMonthUtc(nextYear, month));
  return `${nextYear}-${pad2(month)}-${pad2(clampedDay)}`;
}

function todayUtcYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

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

  private async requireVaultKey(): Promise<CryptoKey | null> {
    const userId = pb.authStore.record?.id;
    if (!userId) return null;
    return getActiveVaultKey(userId) ?? (await restoreVaultKey(userId));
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
    receiptFilename = 'receipt_enc.bin',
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
      formData.append('receipt', receiptBlob, receiptFilename);
      return formData;
    }

    return sanitized;
  }

  private async upsertLocalRecord(
    collection: SyncCollectionName,
    record: Record<string, unknown>,
  ): Promise<void> {
    switch (collection) {
      case 'account_types':
        await db.account_types.put(record as unknown as CustomAccountType);
        break;
      case 'transaction_types':
        await db.transaction_types.put(record as unknown as CustomTransactionType);
        break;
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
      case 'account_types':
        await db.account_types.delete(id);
        break;
      case 'transaction_types':
        await db.transaction_types.delete(id);
        break;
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
      case 'account_types':
        return db.account_types.get(id);
      case 'transaction_types':
        return db.transaction_types.get(id);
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

  async ensureDefaultTaxonomyIfEmpty(): Promise<boolean> {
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

    if (changed) {
      await this.emitStatus(true);
    }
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

    if (!pb.authStore.isValid) {
      return;
    }

    const vaultKey = await this.requireVaultKey();
    if (!vaultKey) {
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

      const vaultKey = await this.requireVaultKey();
      if (!vaultKey) {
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
              const encryptedPayload = await encryptRecordPayload(
                entry.collection,
                entry.payload,
                'create',
                vaultKey,
              );
              const encryptedReceipt = entry.receiptBlob
                ? await encryptReceiptBlob(
                    entry.receiptBlob,
                    vaultKey,
                    this.resolveReceiptFilename(entry.receiptBlob),
                  )
                : undefined;
              const body = this.buildRequestBody(
                'create',
                encryptedPayload,
                encryptedReceipt,
                'receipt_enc.bin',
              );
              try {
                const created = await pb.collection(entry.collection).create(body);
                const { record: decrypted } = await decryptRecordFromServer(
                  entry.collection,
                  created,
                  vaultKey,
                );
                await this.upsertLocalRecord(entry.collection, decrypted);
              } catch (err) {
                if (err instanceof ClientResponseError && err.status === 400) {
                  // Idempotent duplicate check: see if record with this 15-char ID already exists
                  try {
                    const existing = await pb.collection(entry.collection).getOne(entry.id);
                    const { record: decrypted } = await decryptRecordFromServer(
                      entry.collection,
                      existing,
                      vaultKey,
                    );
                    await this.upsertLocalRecord(entry.collection, decrypted);
                  } catch {
                    throw err;
                  }
                } else {
                  throw err;
                }
              }
            } else if (entry.operation === 'update') {
              const encryptedPayload = await encryptRecordPayload(
                entry.collection,
                entry.payload,
                'update',
                vaultKey,
              );
              const encryptedReceipt = entry.receiptBlob
                ? await encryptReceiptBlob(
                    entry.receiptBlob,
                    vaultKey,
                    this.resolveReceiptFilename(entry.receiptBlob),
                  )
                : undefined;
              const body = this.buildRequestBody(
                'update',
                encryptedPayload,
                encryptedReceipt,
                'receipt_enc.bin',
              );
              try {
                const updated = await pb.collection(entry.collection).update(entry.id, body);
                const { record: decrypted } = await decryptRecordFromServer(
                  entry.collection,
                  updated,
                  vaultKey,
                );
                await this.upsertLocalRecord(entry.collection, decrypted);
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

    const vaultKey = await this.requireVaultKey();
    if (!vaultKey) return;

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
        const filter = cursorMeta?.value
          ? pb.filter('updated >= {:cursor}', { cursor: cursorMeta.value })
          : undefined;

        let records: Array<Record<string, unknown>> = [];
        try {
          records = await pb.collection(col).getFullList({
            filter,
            sort: 'updated',
          });
        } catch (err) {
          if (err instanceof ClientResponseError && err.status === 404) {
            // Collection might not exist on older server until migration runs
            continue;
          }
          throw err;
        }

        const pendingIds = new Set(
          pendingOutbox.filter((e) => e.collection === col).map((e) => e.id),
        );

        let maxUpdated = cursorMeta?.value ?? '';

        for (const rec of records) {
          const recId = String(rec.id ?? '');
          let remoteUpdated = String(rec.updated ?? '');
          if (remoteUpdated > maxUpdated) {
            maxUpdated = remoteUpdated;
          }

          if (pendingIds.has(recId)) {
            // Never overwrite local pending outbox mutation
            continue;
          }

          const { record: decrypted, needsServerEncryptionUpgrade } =
            await decryptRecordFromServer(col, rec, vaultKey);

          if (needsServerEncryptionUpgrade) {
            try {
              const upgradePatch = await buildServerEncryptionUpgradePayload(
                col,
                decrypted,
                vaultKey,
              );
              const upgraded = await pb.collection(col).update(recId, upgradePatch);
              const upgradedUpdated = String(upgraded.updated ?? '');
              if (upgradedUpdated > maxUpdated) {
                maxUpdated = upgradedUpdated;
              }
              remoteUpdated = upgradedUpdated || remoteUpdated;
              decrypted.updated = remoteUpdated;
            } catch {
              // Retry upgrade on next sync cycle if update fails transiently
            }
          }

          const local = await this.getLocalRecord(col, recId);
          const remoteDeletedAt =
            typeof decrypted.deleted_at === 'string' ? decrypted.deleted_at : '';

          if (!local) {
            await this.upsertLocalRecord(col, decrypted);
            changed = true;
            continue;
          }

          // Soft deletion wins over concurrent edits if deleted_at >= local.updated
          if (remoteDeletedAt && remoteDeletedAt >= local.updated) {
            await this.upsertLocalRecord(col, decrypted);
            changed = true;
            continue;
          }

          // Last-Write-Wins via ISO updated timestamps
          if (remoteUpdated >= local.updated) {
            await this.upsertLocalRecord(col, decrypted);
            changed = true;
          }
        }

        if (maxUpdated) {
          await db.meta.put({ key: cursorKey, value: maxUpdated });
        }
      }

      const seeded = await this.ensureDefaultTaxonomyIfEmpty();
      if (seeded) changed = true;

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

  private async processLocalDueRecurringRules(
    targetRuleId?: string,
  ): Promise<{ processedRules: number; createdTransactions: number }> {
    const uid = pb.authStore.record?.id;
    if (!uid) return { processedRules: 0, createdTransactions: 0 };

    const todayYmd = todayUtcYmd();
    const [rules, accounts, existingTxs] = await Promise.all([
      db.recurring_rules.where('user').equals(uid).toArray(),
      db.accounts.where('user').equals(uid).toArray(),
      db.transactions.where('user').equals(uid).toArray(),
    ]);

    const accountMap = new Map(accounts.map((a) => [a.id, a]));
    const existingKeys = new Set(
      existingTxs
        .filter((t) => t.recurring_rule && t.occurrence_date)
        .map((t) => `${t.recurring_rule}::${t.occurrence_date}`),
    );

    let processedRules = 0;
    let createdTransactions = 0;

    for (const rule of rules) {
      if (!rule.active) continue;
      if (targetRuleId && rule.id !== targetRuleId) continue;
      if (!rule.auto_post && targetRuleId !== rule.id) continue;

      let occurrenceDate = extractYmd(rule.next_run_date);
      if (!occurrenceDate || occurrenceDate > todayYmd) continue;

      const acc = accountMap.get(rule.account);
      if (!acc) continue;

      const origAmount = Math.trunc(rule.original_amount || 0);
      if (origAmount < 1) continue;

      const origCur = String(rule.original_currency || 'EUR').toUpperCase();
      const accCur = String(acc.currency || 'EUR').toUpperCase();
      const isForeign = origCur !== accCur;
      const composedNote = rule.note?.trim()
        ? `${rule.name} — ${rule.note.trim()}`
        : rule.name;

      let cycles = 0;
      let advanced = false;

      while (occurrenceDate && occurrenceDate <= todayYmd && cycles < 24) {
        cycles += 1;
        const idempotencyKey = `${rule.id}::${occurrenceDate}`;

        if (!existingKeys.has(idempotencyKey)) {
          const accountAmountCents = computeConvertedAmountCents(
            origAmount,
            origCur,
            accCur,
            rule.exchange_rate_micros,
          );
          const txId = generatePbId();
          const nowIso = new Date().toISOString();
          const txDateIso = `${occurrenceDate} 12:00:00.000Z`;

          const txRecord: Transaction = {
            id: txId,
            user: uid,
            account: rule.account,
            to_account: '',
            category: rule.category,
            type: rule.type,
            expense_type: rule.expense_type || '',
            tags: [],
            amount: accountAmountCents,
            date: txDateIso,
            note: composedNote.slice(0, 240),
            receipt: '',
            recurring_rule: rule.id,
            occurrence_date: occurrenceDate,
            foreign_amount_cents: isForeign ? origAmount : 0,
            foreign_currency: isForeign ? origCur : '',
            deleted_at: '',
            created: nowIso,
            updated: nowIso,
          };

          await db.transactions.put(txRecord);
          await db.outbox.add({
            id: txId,
            collection: 'transactions',
            operation: 'create',
            payload: {
              id: txRecord.id,
              user: txRecord.user,
              account: txRecord.account,
              to_account: txRecord.to_account,
              category: txRecord.category,
              type: txRecord.type,
              expense_type: txRecord.expense_type ?? '',
              tags: txRecord.tags ?? [],
              amount: txRecord.amount,
              date: txRecord.date,
              note: txRecord.note,
              recurring_rule: txRecord.recurring_rule,
              occurrence_date: txRecord.occurrence_date,
              foreign_amount_cents: txRecord.foreign_amount_cents,
              foreign_currency: txRecord.foreign_currency,
              deleted_at: '',
            },
            status: 'pending',
            retryCount: 0,
            createdAt: Date.now(),
          });

          existingKeys.add(idempotencyKey);
          createdTransactions += 1;
        }

        occurrenceDate = advanceNextRunDateYmd(occurrenceDate, rule.frequency, rule.billing_day);
        advanced = true;
      }

      if (advanced && occurrenceDate) {
        const nextRunIso = `${occurrenceDate} 00:00:00.000Z`;
        const nowIso = new Date().toISOString();
        await db.recurring_rules.put({
          ...rule,
          next_run_date: nextRunIso,
          updated: nowIso,
        });
        await db.outbox.add({
          id: rule.id,
          collection: 'recurring_rules',
          operation: 'update',
          payload: {
            next_run_date: nextRunIso,
          },
          status: 'pending',
          retryCount: 0,
          createdAt: Date.now(),
        });
        processedRules += 1;
      }
    }

    if (createdTransactions > 0 || processedRules > 0) {
      await this.emitStatus(true);
    }

    return { processedRules, createdTransactions };
  }

  async runDueRecurringRules(
    ruleId?: string,
  ): Promise<{ processedRules: number; createdTransactions: number }> {
    const localResult = await this.processLocalDueRecurringRules(ruleId);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return localResult;
    }
    if (!pb.authStore.isValid) {
      return localResult;
    }

    await this.flushOutbox();

    try {
      const res = await pb.send<{
        processedRules?: number;
        createdTransactions?: number;
      }>('/api/recurring/run-due', {
        method: 'POST',
        body: ruleId ? { ruleId } : {},
      });
      return {
        processedRules: localResult.processedRules + Number(res?.processedRules ?? 0),
        createdTransactions:
          localResult.createdTransactions + Number(res?.createdTransactions ?? 0),
      };
    } catch {
      return localResult;
    }
  }

  async syncAll(): Promise<void> {
    if (typeof navigator === 'undefined' || navigator.onLine) {
      this.state = 'idle';
    }
    await this.flushOutbox();
    await this.pullIncrementalChanges();
    await this.runDueRecurringRules();
    await this.flushOutbox();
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

          const vaultKey = await this.requireVaultKey();
          if (!vaultKey) return;

          const { record: decrypted, needsServerEncryptionUpgrade } =
            await decryptRecordFromServer(col, event.record, vaultKey);

          if (needsServerEncryptionUpgrade) {
            try {
              const upgradePatch = await buildServerEncryptionUpgradePayload(
                col,
                decrypted,
                vaultKey,
              );
              const upgraded = await pb.collection(col).update(event.record.id, upgradePatch);
              decrypted.updated = String(upgraded.updated ?? decrypted.updated ?? '');
            } catch {
              // Retry on next pull
            }
          }

          const local = await this.getLocalRecord(col, event.record.id);
          const remoteUpdated = String(decrypted.updated ?? '');
          const remoteDeletedAt =
            typeof decrypted.deleted_at === 'string' ? decrypted.deleted_at : '';

          if (
            !local ||
            (remoteDeletedAt && remoteDeletedAt >= local.updated) ||
            remoteUpdated >= local.updated
          ) {
            await this.upsertLocalRecord(col, decrypted);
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
