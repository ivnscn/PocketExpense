import {
  computeSha256Hex,
  decodeBase64ToBytes,
  decryptBackupArchive,
} from '@/crypto/backupCrypto';
import {
  canonicalizeWorkspaceData,
  validatePortableWorkspaceData,
} from '@/domain/backupTransform';
import {
  BACKUP_FORMAT_ID,
  BACKUP_SCHEMA_VERSION,
  type BackupArchiveFile,
  type BackupValidationResult,
  type PlaintextBackupArchive,
} from '@/types/backup';

export function parseBackupFileJson(rawText: string): {
  isEncrypted: boolean;
  rawArchive: BackupArchiveFile;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Il file selezionato non è un documento JSON valido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Formato file di backup non riconosciuto.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== BACKUP_FORMAT_ID) {
    throw new Error('Questo file non è un backup portatile PocketExpense.');
  }
  if (obj.schema_version !== BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Versione schema backup non supportata (${String(obj.schema_version ?? '?')}). Attesa v${BACKUP_SCHEMA_VERSION}.`,
    );
  }

  if (obj.encrypted === true) {
    if (
      !obj.kdf ||
      typeof obj.kdf !== 'object' ||
      !obj.cipher ||
      typeof obj.cipher !== 'object' ||
      typeof obj.ciphertext_base64 !== 'string'
    ) {
      throw new Error('Archivio backup cifrato incompleto o corrotto.');
    }
    return { isEncrypted: true, rawArchive: obj as unknown as BackupArchiveFile };
  }

  if (obj.encrypted === false) {
    if (!obj.manifest || typeof obj.manifest !== 'object' || !obj.data || typeof obj.data !== 'object') {
      throw new Error('Archivio backup portatile incompleto (manifest o data mancanti).');
    }
    return { isEncrypted: false, rawArchive: obj as unknown as BackupArchiveFile };
  }

  throw new Error('Flag di cifratura del backup mancante o non valido.');
}

export async function verifyAndUnlockBackupArchive(
  rawArchive: BackupArchiveFile,
  passphrase?: string,
): Promise<BackupValidationResult> {
  let plaintextArchive: PlaintextBackupArchive;
  if (rawArchive.encrypted) {
    plaintextArchive = await decryptBackupArchive(rawArchive, passphrase ?? '');
  } else {
    plaintextArchive = rawArchive;
  }

  if (
    plaintextArchive.manifest?.format !== BACKUP_FORMAT_ID ||
    plaintextArchive.manifest?.schema_version !== BACKUP_SCHEMA_VERSION
  ) {
    return {
      valid: false,
      errors: ['Manifest del backup non valido o versione schema incompatibile.'],
      warnings: [],
    };
  }

  const structCheck = validatePortableWorkspaceData(plaintextArchive.data);
  if (!structCheck.valid || !structCheck.data) {
    return {
      valid: false,
      errors: structCheck.errors,
      warnings: structCheck.warnings,
    };
  }

  const canonical = canonicalizeWorkspaceData(structCheck.data);
  const actualSha = await computeSha256Hex(JSON.stringify(canonical));
  const expectedSha = String(plaintextArchive.manifest.integrity_sha256 || '').toLowerCase();

  if (!expectedSha || actualSha !== expectedSha) {
    return {
      valid: false,
      errors: [
        'Controllo di integrità SHA-256 fallito: il file di backup risulta alterato o corrotto.',
      ],
      warnings: structCheck.warnings,
    };
  }

  const receiptErrors: string[] = [];
  for (const receipt of canonical.receipts) {
    try {
      const bytes = decodeBase64ToBytes(receipt.data_base64);
      const receiptSha = await computeSha256Hex(bytes);
      if (receiptSha !== receipt.sha256.toLowerCase()) {
        receiptErrors.push(`Checksum SHA-256 non valido per la ricevuta "${receipt.file_name}".`);
      }
    } catch {
      receiptErrors.push(`Dati Base64 corrotti per la ricevuta "${receipt.file_name}".`);
    }
  }

  if (receiptErrors.length > 0) {
    return {
      valid: false,
      errors: receiptErrors,
      warnings: structCheck.warnings,
    };
  }

  return {
    valid: true,
    errors: [],
    warnings: structCheck.warnings,
    manifest: plaintextArchive.manifest,
    data: canonical,
    counts: structCheck.counts,
  };
}
