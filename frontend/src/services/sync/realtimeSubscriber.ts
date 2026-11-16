import {
  buildServerEncryptionUpgradePayload,
  decryptRecordFromServer,
} from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import {
  SYNC_COLLECTIONS,
  deleteLocalRecord,
  getLocalRecord,
  requireActiveOrRestoredVaultKey,
  upsertLocalRecord,
} from '@/services/sync/syncShared';

export async function subscribeToRealtimeCollections(
  onRecordApplied: () => Promise<void>,
): Promise<Array<() => Promise<void>>> {
  const unsubscribes: Array<() => Promise<void>> = [];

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
          await deleteLocalRecord(col, event.record.id);
          await onRecordApplied();
          return;
        }

        const vaultKey = await requireActiveOrRestoredVaultKey();
        if (!vaultKey) return;

        const { record: decrypted, needsServerEncryptionUpgrade } =
          await decryptRecordFromServer(col, event.record, vaultKey);

        if (needsServerEncryptionUpgrade) {
          try {
            const upgradePatch = await buildServerEncryptionUpgradePayload(col, decrypted, vaultKey);
            const upgraded = await pb.collection(col).update(event.record.id, upgradePatch);
            decrypted.updated = String(upgraded.updated ?? decrypted.updated ?? '');
          } catch {
            // Retry on next pull
          }
        }

        const local = await getLocalRecord(col, event.record.id);
        const remoteUpdated = String(decrypted.updated ?? '');
        const remoteDeletedAt = typeof decrypted.deleted_at === 'string' ? decrypted.deleted_at : '';

        if (
          !local ||
          (remoteDeletedAt && remoteDeletedAt >= local.updated) ||
          remoteUpdated >= local.updated
        ) {
          await upsertLocalRecord(col, decrypted);
          await onRecordApplied();
        }
      });
      unsubscribes.push(unsub);
    } catch {
      // Realtime subscription falls back cleanly to foreground/online sync
    }
  }

  return unsubscribes;
}
