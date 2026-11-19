import {
  deriveNonExtractableKey,
  generateSaltBase64,
  toOwnedBuffer,
} from '@/crypto/vaultKey';
import {
  BACKUP_FORMAT_ID,
  BACKUP_KDF_ITERATIONS,
  BACKUP_SCHEMA_VERSION,
  type EncryptedBackupArchive,
  type PlaintextBackupArchive,
} from '@/types/backup';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function encodeBytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function decodeBase64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function computeSha256Hex(
  input: string | ArrayBuffer | Uint8Array,
): Promise<string> {
  let buffer: ArrayBuffer;
  if (typeof input === 'string') {
    buffer = toOwnedBuffer(textEncoder.encode(input));
  } else if (input instanceof Uint8Array) {
    buffer = toOwnedBuffer(input);
  } else {
    buffer = input;
  }

  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return hex;
}

async function deriveBackupAesKeyWithIterations(
  passphrase: string,
  saltBase64: string,
  iterations: number,
): Promise<CryptoKey> {
  if (iterations === BACKUP_KDF_ITERATIONS) {
    return deriveNonExtractableKey(passphrase, saltBase64);
  }
  const baseKey = await crypto.subtle.importKey(
    'raw',
    toOwnedBuffer(textEncoder.encode(passphrase)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: decodeBase64ToBytes(saltBase64),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBackupArchive(
  archive: PlaintextBackupArchive,
  passphrase: string,
): Promise<EncryptedBackupArchive> {
  if (passphrase.trim().length < 8) {
    throw new Error('Inserisci una passphrase di almeno 8 caratteri per proteggere il backup.');
  }

  const saltBase64 = generateSaltBase64();
  const key = await deriveNonExtractableKey(passphrase, saltBase64);
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);

  const plaintextBytes = textEncoder.encode(JSON.stringify(archive));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    toOwnedBuffer(plaintextBytes),
  );

  return {
    app: 'PocketExpense',
    format: BACKUP_FORMAT_ID,
    schema_version: BACKUP_SCHEMA_VERSION,
    encrypted: true,
    exported_at: archive.manifest.exported_at,
    includes_receipts: archive.manifest.includes_receipts,
    kdf: {
      algorithm: 'PBKDF2',
      hash: 'SHA-256',
      iterations: BACKUP_KDF_ITERATIONS,
      salt_base64: saltBase64,
    },
    cipher: {
      algorithm: 'AES-GCM',
      key_bits: 256,
      iv_base64: encodeBytesToBase64(iv),
    },
    ciphertext_base64: encodeBytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptBackupArchive(
  encrypted: EncryptedBackupArchive,
  passphrase: string,
): Promise<PlaintextBackupArchive> {
  if (!passphrase) {
    throw new Error('Inserisci la passphrase per decifrare il backup.');
  }
  const rawIterations = Number(encrypted.kdf?.iterations ?? BACKUP_KDF_ITERATIONS);
  if (!Number.isFinite(rawIterations) || rawIterations < 100_000 || rawIterations > 5_000_000) {
    throw new Error('Parametri KDF del backup non validi o non sicuri.');
  }

  try {
    const key = await deriveBackupAesKeyWithIterations(
      passphrase,
      encrypted.kdf.salt_base64,
      Math.trunc(rawIterations),
    );
    const iv = decodeBase64ToBytes(encrypted.cipher.iv_base64);
    const cipherBytes = decodeBase64ToBytes(encrypted.ciphertext_base64);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      toOwnedBuffer(cipherBytes),
    );
    const parsed = JSON.parse(textDecoder.decode(plainBuf)) as PlaintextBackupArchive;
    if (!parsed || parsed.encrypted !== false || !parsed.manifest || !parsed.data) {
      throw new Error('Struttura interna non valida.');
    }
    return parsed;
  } catch {
    throw new Error('Passphrase del backup non corretta oppure file danneggiato.');
  }
}
