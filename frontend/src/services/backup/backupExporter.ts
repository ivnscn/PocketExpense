import {
  computeSha256Hex,
  encodeBytesToBase64,
  encryptBackupArchive,
} from '@/crypto/backupCrypto';
import { decryptReceiptBuffer } from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import {
  canonicalizeWorkspaceData,
  computeBackupEntityCounts,
} from '@/domain/backupTransform';
import { pb } from '@/services/pocketbase';
import { requireActiveOrRestoredVaultKey } from '@/services/sync/syncShared';
import {
  BACKUP_FORMAT_ID,
  BACKUP_SCHEMA_VERSION,
  type BackupArchiveFile,
  type BackupExportOptions,
  type BackupManifest,
  type BackupProgressState,
  type BackupReceiptAttachment,
  type PlaintextBackupArchive,
  type PortableWorkspaceData,
} from '@/types/backup';
import type { Transaction } from '@/types/models';

async function resolveDecryptedReceipt(
  tx: Transaction,
  vaultKey: CryptoKey,
  getFileToken: () => Promise<string>,
): Promise<BackupReceiptAttachment | null> {
  const outboxEntries = await db.outbox.where('id').equals(tx.id).toArray();
  const pendingWithBlob = outboxEntries.find((e) => e.receiptBlob instanceof Blob);

  let blob: Blob;
  let fileName: string;

  if (pendingWithBlob?.receiptBlob) {
    blob = pendingWithBlob.receiptBlob;
    fileName =
      'name' in blob && typeof (blob as File).name === 'string' && (blob as File).name
        ? (blob as File).name
        : tx.receipt || (blob.type === 'application/pdf' ? 'ricevuta.pdf' : 'ricevuta.jpg');
  } else {
    if (!tx.receipt || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return null;
    }
    const token = await getFileToken();
    const url = pb.files.getURL({ collectionName: 'transactions', ...tx }, tx.receipt, { token });
    if (!url) return null;
    const response = await fetch(url);
    if (!response.ok) return null;
    const decrypted = await decryptReceiptBuffer(
      await response.arrayBuffer(),
      vaultKey,
      response.headers.get('content-type') || undefined,
      tx.receipt,
    );
    blob = decrypted.blob;
    fileName = decrypted.fileName;
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const sha256 = await computeSha256Hex(bytes);
  return {
    transaction_id: tx.id,
    file_name: fileName,
    mime_type: blob.type || 'application/octet-stream',
    size_bytes: bytes.byteLength,
    sha256,
    data_base64: encodeBytesToBase64(bytes),
  };
}

export async function exportWorkspaceBackup(
  options: BackupExportOptions,
  onProgress?: (progress: BackupProgressState) => void,
): Promise<{
  archive: BackupArchiveFile;
  filename: string;
  manifest: BackupManifest;
  skippedReceipts: number;
}> {
  const uid = pb.authStore.record?.id;
  if (!uid) throw new Error('Devi accedere per esportare il workspace.');

  const vaultKey = await requireActiveOrRestoredVaultKey();
  if (!vaultKey) {
    throw new Error('Sblocca il Vault E2EE prima di esportare i dati decifrati.');
  }
  if (options.mode === 'encrypted' && (!options.passphrase || options.passphrase.trim().length < 8)) {
    throw new Error('Inserisci una passphrase di almeno 8 caratteri per cifrare il backup.');
  }

  onProgress?.({ phase: 'collect', current: 0, total: 1, label: 'Lettura archivio locale decifrato...' });

  const [accountTypes, transactionTypes, accounts, categories, budgets, recurringRules, allTx] =
    await Promise.all([
      db.account_types.where('user').equals(uid).toArray(),
      db.transaction_types.where('user').equals(uid).toArray(),
      db.accounts.where('user').equals(uid).toArray(),
      db.categories.where('user').equals(uid).toArray(),
      db.budgets.where('user').equals(uid).toArray(),
      db.recurring_rules.where('user').equals(uid).toArray(),
      db.transactions.where('user').equals(uid).toArray(),
    ]);

  const transactions = options.includeSoftDeleted
    ? allTx
    : allTx.filter((t) => !t.deleted_at);

  const receipts: BackupReceiptAttachment[] = [];
  let skippedReceipts = 0;

  if (options.includeReceipts) {
    const outboxReceiptIds = new Set(
      (await db.outbox.filter((e) => e.receiptBlob instanceof Blob).toArray()).map((e) => e.id),
    );
    const txWithReceipts = transactions.filter(
      (t) => Boolean(t.receipt) || outboxReceiptIds.has(t.id),
    );

    let cachedFileToken: string | null = null;
    const getFileToken = async (): Promise<string> => {
      if (!cachedFileToken) {
        cachedFileToken = await pb.files.getToken();
      }
      return cachedFileToken;
    };

    for (let i = 0; i < txWithReceipts.length; i += 1) {
      const tx = txWithReceipts[i]!;
      onProgress?.({
        phase: 'receipts',
        current: i + 1,
        total: txWithReceipts.length,
        label: `Decifratura ricevute (${i + 1}/${txWithReceipts.length})...`,
      });
      try {
        const attachment = await resolveDecryptedReceipt(tx, vaultKey, getFileToken);
        if (attachment) receipts.push(attachment);
        else skippedReceipts += 1;
      } catch {
        skippedReceipts += 1;
      }
    }
  }

  onProgress?.({ phase: 'package', current: 1, total: 1, label: 'Verifica checksum SHA-256 e impacchettamento...' });

  const rawData: PortableWorkspaceData = {
    account_types: accountTypes,
    transaction_types: transactionTypes,
    accounts,
    categories,
    budgets,
    recurring_rules: recurringRules,
    transactions,
    receipts,
  };
  const canonicalData = canonicalizeWorkspaceData(rawData);
  const integritySha256 = await computeSha256Hex(JSON.stringify(canonicalData));
  const exportedAt = new Date().toISOString();
  const sourceEmail =
    typeof pb.authStore.record?.email === 'string' ? pb.authStore.record.email : undefined;

  const manifest: BackupManifest = {
    app: 'PocketExpense',
    format: BACKUP_FORMAT_ID,
    schema_version: BACKUP_SCHEMA_VERSION,
    exported_at: exportedAt,
    source_user_id: uid,
    source_user_email: sourceEmail,
    includes_receipts: options.includeReceipts,
    includes_soft_deleted: options.includeSoftDeleted,
    counts: computeBackupEntityCounts(canonicalData),
    integrity_sha256: integritySha256,
  };

  const plaintextArchive: PlaintextBackupArchive = {
    app: 'PocketExpense',
    format: BACKUP_FORMAT_ID,
    schema_version: BACKUP_SCHEMA_VERSION,
    encrypted: false,
    manifest,
    data: canonicalData,
  };

  let archive: BackupArchiveFile = plaintextArchive;
  if (options.mode === 'encrypted') {
    onProgress?.({ phase: 'encrypt', current: 1, total: 1, label: 'Cifratura archivio AES-256-GCM...' });
    archive = await encryptBackupArchive(plaintextArchive, options.passphrase ?? '');
  }

  const dateStamp = exportedAt.slice(0, 10);
  const suffix = options.mode === 'encrypted' ? 'e2ee' : 'portable';
  const filename = `pocketexpense-backup-${dateStamp}-${suffix}.json`;

  return { archive, filename, manifest, skippedReceipts };
}

export function downloadBackupArchiveFile(archive: BackupArchiveFile, filename: string): void {
  const json = JSON.stringify(archive, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
