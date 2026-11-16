import { ClientResponseError } from 'pocketbase';
import {
  buildServerEncryptionUpgradePayload,
  decryptRecordFromServer,
} from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import {
  SYNC_COLLECTIONS,
  ensureDefaultTaxonomyIfEmpty,
  getLocalRecord,
  upsertLocalRecord,
} from '@/services/sync/syncShared';

export async function pullIncrementalCollections(vaultKey: CryptoKey): Promise<boolean> {
  const pendingOutbox = await db.outbox
    .filter((e) => e.status === 'pending' || e.status === 'syncing')
    .toArray();

  let changed = false;

  for (const col of SYNC_COLLECTIONS) {
    const cursorKey = `cursor_${col}`;
    const cursorMeta = await db.meta.get(cursorKey);
    const filter = cursorMeta?.value
      ? pb.filter('updated >= {:cursor}', { cursor: cursorMeta.value })
      : undefined;

    let records: Array<Record<string, unknown>> = [];
    try {
      records = await pb.collection(col).getFullList({ filter, sort: 'updated' });
    } catch (err) {
      if (err instanceof ClientResponseError && err.status === 404) continue;
      throw err;
    }

    const pendingIds = new Set(pendingOutbox.filter((e) => e.collection === col).map((e) => e.id));
    let maxUpdated = cursorMeta?.value ?? '';

    for (const rec of records) {
      const recId = String(rec.id ?? '');
      let remoteUpdated = String(rec.updated ?? '');
      if (remoteUpdated > maxUpdated) maxUpdated = remoteUpdated;
      if (pendingIds.has(recId)) continue;

      const { record: decrypted, needsServerEncryptionUpgrade } =
        await decryptRecordFromServer(col, rec, vaultKey);

      if (needsServerEncryptionUpgrade) {
        try {
          const upgradePatch = await buildServerEncryptionUpgradePayload(col, decrypted, vaultKey);
          const upgraded = await pb.collection(col).update(recId, upgradePatch);
          const upgradedUpdated = String(upgraded.updated ?? '');
          if (upgradedUpdated > maxUpdated) maxUpdated = upgradedUpdated;
          remoteUpdated = upgradedUpdated || remoteUpdated;
          decrypted.updated = remoteUpdated;
        } catch {
          // Retry upgrade on next sync cycle if update fails transiently
        }
      }

      const local = await getLocalRecord(col, recId);
      const remoteDeletedAt = typeof decrypted.deleted_at === 'string' ? decrypted.deleted_at : '';

      if (
        !local ||
        (remoteDeletedAt && remoteDeletedAt >= local.updated) ||
        remoteUpdated >= local.updated
      ) {
        await upsertLocalRecord(col, decrypted);
        changed = true;
      }
    }

    if (maxUpdated) {
      await db.meta.put({ key: cursorKey, value: maxUpdated });
    }
  }

  if (await ensureDefaultTaxonomyIfEmpty()) {
    changed = true;
  }
  return changed;
}
