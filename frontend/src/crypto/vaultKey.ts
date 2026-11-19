import { db } from '@/db/dexie';

export const E2EE_PBKDF2_ITERATIONS = 600_000;
export const E2EE_CIPHER_PREFIX = 'enc:v1:';
const VERIFIER_PAYLOAD = '{"v":1,"vault":"pocketexpense"}';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

let activeSessionKey: CryptoKey | null = null;
let activeSessionUserId: string | null = null;
let activeEncryptedRecoveryKey: string | null = null;

export function toOwnedBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  try {
    const binary = atob(b64);
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    const encoded = textEncoder.encode(b64);
    const out = new Uint8Array(new ArrayBuffer(encoded.byteLength));
    out.set(encoded);
    return out;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, '0').toUpperCase();
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length !== 64) {
    throw new Error('Recovery Key non valida: lunghezza attesa 256 bit.');
  }
  const out = new Uint8Array(new ArrayBuffer(32));
  for (let i = 0; i < 32; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function isEncryptedString(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(E2EE_CIPHER_PREFIX);
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

async function importPbkdf2BaseKey(password: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    toOwnedBuffer(textEncoder.encode(password)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey', 'deriveBits'],
  );
}

export async function deriveNonExtractableKey(
  password: string,
  saltBase64: string,
): Promise<CryptoKey> {
  const baseKey = await importPbkdf2BaseKey(password);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: base64ToBytes(saltBase64), iterations: E2EE_PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function deriveRecoveryKeyString(
  password: string,
  saltBase64: string,
): Promise<string> {
  const baseKey = await importPbkdf2BaseKey(password);
  const rawBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: base64ToBytes(saltBase64), iterations: E2EE_PBKDF2_ITERATIONS, hash: 'SHA-256' },
    baseKey,
    256,
  );
  const groups = bytesToHex(new Uint8Array(rawBits)).match(/.{1,4}/g) ?? [];
  return `PKEX-${groups.join('-')}`;
}

export async function importRecoveryKeyAsNonExtractable(
  recoveryKeyStr: string,
): Promise<CryptoKey> {
  const trimmed = recoveryKeyStr.trim().toUpperCase();
  const normalized = trimmed.startsWith('PKEX-') ? trimmed.slice(5) : trimmed;
  return crypto.subtle.importKey(
    'raw',
    hexToBytes(normalized),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptString(plaintext: string, key: CryptoKey): Promise<string> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    toOwnedBuffer(textEncoder.encode(plaintext)),
  );
  return `${E2EE_CIPHER_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuf))}`;
}

export async function decryptString(ciphertext: string, key: CryptoKey): Promise<string> {
  if (!isEncryptedString(ciphertext)) return ciphertext;
  const body = ciphertext.slice(E2EE_CIPHER_PREFIX.length);
  const sep = body.indexOf(':');
  if (sep <= 0) throw new Error('Formato ciphertext non valido.');
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(body.slice(0, sep)) },
    key,
    base64ToBytes(body.slice(sep + 1)),
  );
  return textDecoder.decode(plainBuf);
}

export async function createKeyVerifier(key: CryptoKey): Promise<string> {
  return encryptString(VERIFIER_PAYLOAD, key);
}

export async function verifyKeyWithVerifier(key: CryptoKey, verifier: string): Promise<boolean> {
  if (!verifier || !isEncryptedString(verifier)) return true;
  try {
    return (await decryptString(verifier, key)) === VERIFIER_PAYLOAD;
  } catch {
    return false;
  }
}

export function setActiveSessionVaultKey(userId: string, key: CryptoKey): void {
  activeSessionUserId = userId;
  activeSessionKey = key;
}

export function getActiveVaultKey(expectedUserId?: string): CryptoKey | null {
  if (!activeSessionKey) return null;
  if (expectedUserId && activeSessionUserId !== expectedUserId) return null;
  return activeSessionKey;
}

export async function saveVaultKey(
  userId: string,
  key: CryptoKey,
  salt: string,
  recoveryKeyStr?: string,
): Promise<void> {
  setActiveSessionVaultKey(userId, key);
  let encryptedRecoveryKey: string | undefined;
  if (recoveryKeyStr) {
    encryptedRecoveryKey = await encryptString(recoveryKeyStr, key);
  } else {
    const existing = await db.vault_keys.get(userId);
    encryptedRecoveryKey = existing?.encryptedRecoveryKey;
  }
  activeEncryptedRecoveryKey = encryptedRecoveryKey ?? null;
  await db.vault_keys.put({
    userId,
    key,
    salt,
    encryptedRecoveryKey,
    updatedAt: new Date().toISOString(),
  });
}

export async function restoreVaultKey(userId: string): Promise<CryptoKey | null> {
  if (activeSessionKey && activeSessionUserId === userId) return activeSessionKey;
  const entry = await db.vault_keys.get(userId);
  if (entry?.key) {
    setActiveSessionVaultKey(userId, entry.key);
    activeEncryptedRecoveryKey = entry.encryptedRecoveryKey ?? null;
    return entry.key;
  }
  return null;
}

export async function getActiveExportableMasterKey(userId?: string): Promise<string | null> {
  const key = getActiveVaultKey(userId);
  if (!key) return null;

  let wrapped = activeEncryptedRecoveryKey;
  if (!wrapped && (userId || activeSessionUserId)) {
    const targetId = userId || activeSessionUserId || '';
    const entry = await db.vault_keys.get(targetId);
    wrapped = entry?.encryptedRecoveryKey ?? null;
    activeEncryptedRecoveryKey = wrapped;
  }
  if (!wrapped || !isEncryptedString(wrapped)) return null;

  try {
    return await decryptString(wrapped, key);
  } catch {
    return null;
  }
}

export async function clearSessionVaultKey(): Promise<void> {
  activeSessionKey = null;
  activeSessionUserId = null;
  activeEncryptedRecoveryKey = null;
  await db.vault_keys.clear();
}
