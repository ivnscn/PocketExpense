import { ClientResponseError } from 'pocketbase';
import {
  decryptRecordFromServer,
  encryptReceiptBlob,
  encryptRecordPayload,
} from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import {
  MAX_RETRIES,
  deleteLocalRecord,
  upsertLocalRecord,
} from '@/services/sync/syncShared';
import type { OutboxEntry } from '@/types/models';

export function resolveReceiptFilename(receiptBlob: Blob): string {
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

export function buildRequestBody(
  operation: OutboxEntry['operation'],
  payload: Record<string, unknown>,
  receiptBlob?: Blob,
  receiptFilename = 'receipt_enc.bin',
): Record<string, unknown> | FormData {
  const sanitized: Record<string, unknown> = { ...payload };
  if (operation === 'update') {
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

async function processCreateOrUpdate(
  entry: OutboxEntry,
  vaultKey: CryptoKey,
): Promise<void> {
  const op = entry.operation as 'create' | 'update';
  const encryptedPayload = await encryptRecordPayload(entry.collection, entry.payload, op, vaultKey);
  const encryptedReceipt = entry.receiptBlob
    ? await encryptReceiptBlob(entry.receiptBlob, vaultKey, resolveReceiptFilename(entry.receiptBlob))
    : undefined;
  const body = buildRequestBody(op, encryptedPayload, encryptedReceipt, 'receipt_enc.bin');

  if (op === 'create') {
    try {
      const created = await pb.collection(entry.collection).create(body);
      const { record: decrypted } = await decryptRecordFromServer(entry.collection, created, vaultKey);
      await upsertLocalRecord(entry.collection, decrypted);
    } catch (err) {
      if (err instanceof ClientResponseError && err.status === 400) {
        try {
          const existing = await pb.collection(entry.collection).getOne(entry.id);
          const { record: decrypted } = await decryptRecordFromServer(entry.collection, existing, vaultKey);
          await upsertLocalRecord(entry.collection, decrypted);
          return;
        } catch {
          throw err;
        }
      }
      throw err;
    }
    return;
  }

  try {
    const updated = await pb.collection(entry.collection).update(entry.id, body);
    const { record: decrypted } = await decryptRecordFromServer(entry.collection, updated, vaultKey);
    await upsertLocalRecord(entry.collection, decrypted);
  } catch (err) {
    if (err instanceof ClientResponseError && err.status === 404) {
      await deleteLocalRecord(entry.collection, entry.id);
      return;
    }
    throw err;
  }
}

export async function flushPendingOutboxEntries(vaultKey: CryptoKey): Promise<{
  anySynced: boolean;
  wentOffline: boolean;
  lastError: string | null;
}> {
  const entries = await db.outbox.orderBy('seq').toArray();
  const actionable = entries.filter(
    (e) => e.status === 'pending' || (e.status === 'failed' && e.retryCount < MAX_RETRIES),
  );

  let anySynced = false;
  let wentOffline = false;
  let lastError: string | null = null;

  for (const entry of actionable) {
    if (entry.seq === undefined) continue;
    await db.outbox.update(entry.seq, { status: 'syncing' });

    try {
      if (entry.operation === 'delete') {
        try {
          await pb.collection(entry.collection).delete(entry.id);
        } catch (err) {
          if (!(err instanceof ClientResponseError && err.status === 404)) throw err;
        }
        await deleteLocalRecord(entry.collection, entry.id);
      } else {
        await processCreateOrUpdate(entry, vaultKey);
      }
      await db.outbox.delete(entry.seq);
      anySynced = true;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const nextRetries = entry.retryCount + 1;
      const isOfflineErr = err instanceof ClientResponseError && err.status === 0;

      await db.outbox.update(entry.seq, {
        status: isOfflineErr ? 'pending' : nextRetries >= MAX_RETRIES ? 'failed' : 'pending',
        retryCount: nextRetries,
        lastError: errorMessage,
      });

      if (isOfflineErr) {
        wentOffline = true;
        break;
      }
      lastError = errorMessage;
    }
  }

  return { anySynced, wentOffline, lastError };
}
