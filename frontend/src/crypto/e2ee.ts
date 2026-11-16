import { db } from '@/db/dexie';
import type { OutboxOperation, SyncCollectionName } from '@/types/models';

export const E2EE_PBKDF2_ITERATIONS = 600_000;
export const E2EE_CIPHER_PREFIX = 'enc:v1:';
const RECEIPT_MAGIC = 'PKE2EE01';
const VERIFIER_PAYLOAD = '{"v":1,"vault":"pocketexpense"}';

const ACCOUNT_SELECT_VALUES = new Set([
  'checking',
  'cash',
  'card',
  'savings',
  'investments',
  'meal_vouchers',
  'custom',
]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

let activeSessionKey: CryptoKey | null = null;
let activeSessionUserId: string | null = null;

function toOwnedBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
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
  const buf = new ArrayBuffer(32);
  const out = new Uint8Array(buf);
  for (let i = 0; i < 32; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function parseStringArrayField(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
        }
      } catch {
        // Fallback below
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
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
  const passwordBytes = textEncoder.encode(password);
  return crypto.subtle.importKey(
    'raw',
    toOwnedBuffer(passwordBytes),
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
  const saltBytes = base64ToBytes(saltBase64);

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: E2EE_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function deriveRecoveryKeyString(
  password: string,
  saltBase64: string,
): Promise<string> {
  const baseKey = await importPbkdf2BaseKey(password);
  const saltBytes = base64ToBytes(saltBase64);
  const rawBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: E2EE_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  const hex = bytesToHex(new Uint8Array(rawBits));
  const groups = hex.match(/.{1,4}/g) ?? [];
  return `PKEX-${groups.join('-')}`;
}

export async function importRecoveryKeyAsNonExtractable(
  recoveryKeyStr: string,
): Promise<CryptoKey> {
  const trimmed = recoveryKeyStr.trim().toUpperCase();
  const normalized = trimmed.startsWith('PKEX-') ? trimmed.slice(5) : trimmed;
  const keyBytes = hexToBytes(normalized);

  return crypto.subtle.importKey(
    'raw',
    keyBytes,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptString(plaintext: string, key: CryptoKey): Promise<string> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const encoded = textEncoder.encode(plaintext);

  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    toOwnedBuffer(encoded),
  );

  return `${E2EE_CIPHER_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipherBuf))}`;
}

export async function decryptString(ciphertext: string, key: CryptoKey): Promise<string> {
  if (!isEncryptedString(ciphertext)) {
    return ciphertext;
  }

  const body = ciphertext.slice(E2EE_CIPHER_PREFIX.length);
  const sep = body.indexOf(':');
  if (sep <= 0) {
    throw new Error('Formato ciphertext non valido.');
  }

  const iv = base64ToBytes(body.slice(0, sep));
  const cipherBytes = base64ToBytes(body.slice(sep + 1));

  const plainBuf = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    cipherBytes,
  );

  return textDecoder.decode(plainBuf);
}

export async function createKeyVerifier(key: CryptoKey): Promise<string> {
  return encryptString(VERIFIER_PAYLOAD, key);
}

export async function verifyKeyWithVerifier(
  key: CryptoKey,
  verifier: string,
): Promise<boolean> {
  if (!verifier || !isEncryptedString(verifier)) {
    return true;
  }
  try {
    const decrypted = await decryptString(verifier, key);
    return decrypted === VERIFIER_PAYLOAD;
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
): Promise<void> {
  setActiveSessionVaultKey(userId, key);
  await db.vault_keys.put({
    userId,
    key,
    salt,
    updatedAt: new Date().toISOString(),
  });
}

export async function restoreVaultKey(userId: string): Promise<CryptoKey | null> {
  if (activeSessionKey && activeSessionUserId === userId) {
    return activeSessionKey;
  }

  const entry = await db.vault_keys.get(userId);
  if (entry?.key) {
    setActiveSessionVaultKey(userId, entry.key);
    return entry.key;
  }

  return null;
}

export async function clearSessionVaultKey(): Promise<void> {
  activeSessionKey = null;
  activeSessionUserId = null;
  await db.vault_keys.clear();
}

export async function encryptRecordPayload(
  collection: SyncCollectionName,
  payload: Record<string, unknown>,
  operation: OutboxOperation,
  key: CryptoKey,
): Promise<Record<string, unknown>> {
  if (operation === 'delete') {
    return { ...payload };
  }

  const out: Record<string, unknown> = { ...payload };

  switch (collection) {
    case 'account_types': {
      const hasSensitive = 'name' in out;
      if (!hasSensitive) return out;
      const name = String(out.name ?? '');
      const code = String(out.code ?? '');
      const icon = String(out.icon ?? 'landmark');
      const color = String(out.color ?? '#0066FF');
      const includeInNetWorth = out.include_in_net_worth !== false;

      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          code,
          icon,
          color,
          include_in_net_worth: includeInNetWorth,
        }),
        key,
      );
      out.name = await encryptString(name || 'Tipo Conto', key);
      return out;
    }

    case 'transaction_types': {
      const hasSensitive = 'name' in out;
      if (!hasSensitive) return out;
      const name = String(out.name ?? '');
      const code = String(out.code ?? '');
      const appliesTo = String(out.applies_to ?? 'expense');
      const icon = String(out.icon ?? 'tag');
      const color = String(out.color ?? '#0066FF');

      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          code,
          applies_to: appliesTo,
          icon,
          color,
        }),
        key,
      );
      out.name = await encryptString(name || 'Tipo Spesa', key);
      return out;
    }

    case 'accounts': {
      if ('type' in out) {
        const rawType = String(out.type ?? 'checking');
        out.type = ACCOUNT_SELECT_VALUES.has(rawType) ? rawType : 'custom';
      }
      const hasSensitive = 'name' in out || 'initial_balance' in out;
      if (!hasSensitive) return out;
      const name = String(out.name ?? '');
      const initialBalance = Math.trunc(Number(out.initial_balance ?? 0));
      const accountType = String(out.account_type ?? '');
      const icon = String(out.icon ?? '');
      const includeInNetWorth =
        typeof out.include_in_net_worth === 'boolean' ? out.include_in_net_worth : true;

      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          initial_balance: initialBalance,
          account_type: accountType,
          icon,
          include_in_net_worth: includeInNetWorth,
        }),
        key,
      );
      out.name = await encryptString(name || 'Conto', key);
      out.initial_balance = 0;
      return out;
    }

    case 'categories': {
      const hasSensitive = 'name' in out;
      if (!hasSensitive) return out;
      const name = String(out.name ?? '');
      const parent = String(out.parent ?? '');
      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          parent,
        }),
        key,
      );
      out.name = await encryptString(name || 'Categoria', key);
      return out;
    }

    case 'transactions': {
      const hasSensitive =
        'amount' in out ||
        'note' in out ||
        'foreign_amount_cents' in out ||
        'foreign_currency' in out ||
        'expense_type' in out ||
        'tags' in out;
      if (!hasSensitive) return out;

      const amount = Math.trunc(Number(out.amount ?? 0));
      const note = String(out.note ?? '');
      const foreignAmount = Math.trunc(Number(out.foreign_amount_cents ?? 0));
      const foreignCurrency = String(out.foreign_currency ?? '');
      const expenseType = String(out.expense_type ?? '');
      const tags = parseStringArrayField(out.tags);

      out.encrypted_payload = await encryptString(
        JSON.stringify({
          amount,
          note,
          foreign_amount_cents: foreignAmount,
          foreign_currency: foreignCurrency,
          expense_type: expenseType,
          tags,
        }),
        key,
      );
      out.amount = 0;
      out.note = await encryptString(note, key);
      out.foreign_amount_cents = 0;
      out.foreign_currency = '';
      out.tags = '';
      return out;
    }

    case 'budgets': {
      const hasSensitive =
        'amount_limit' in out ||
        'name' in out ||
        'category_ids' in out ||
        'categories_json' in out;
      if (!hasSensitive) return out;

      const name = String(out.name ?? '');
      const amountLimit = Math.trunc(Number(out.amount_limit ?? 0));
      const scopeType = String(out.scope_type ?? 'single_category');
      const categoryIds = parseStringArrayField(out.category_ids ?? out.categories_json);
      const expenseType = String(out.expense_type ?? '');
      const startDate = String(out.start_date ?? '');
      const endDate = String(out.end_date ?? '');
      const rolloverUnused = Boolean(out.rollover_unused);
      const icon = String(out.icon ?? '');
      const color = String(out.color ?? '');

      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          amount_limit: amountLimit,
          scope_type: scopeType,
          category_ids: categoryIds,
          expense_type: expenseType,
          start_date: startDate,
          end_date: endDate,
          rollover_unused: rolloverUnused,
          icon,
          color,
        }),
        key,
      );
      out.name = name ? await encryptString(name, key) : '';
      out.amount_limit = 0;
      out.categories_json = '[]';
      delete out.category_ids;
      return out;
    }

    case 'recurring_rules': {
      const hasSensitive = 'name' in out || 'original_amount' in out || 'note' in out;
      if (!hasSensitive) return out;
      const name = String(out.name ?? '');
      const originalAmount = Math.trunc(Number(out.original_amount ?? 0));
      const note = String(out.note ?? '');
      const expenseType = String(out.expense_type ?? '');

      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          original_amount: originalAmount,
          note,
          expense_type: expenseType,
        }),
        key,
      );
      out.name = await encryptString(name || 'Ricorrenza', key);
      out.original_amount = 0;
      out.note = await encryptString(note, key);
      return out;
    }
  }
}

export async function buildServerEncryptionUpgradePayload(
  collection: SyncCollectionName,
  decrypted: Record<string, unknown>,
  key: CryptoKey,
): Promise<Record<string, unknown>> {
  switch (collection) {
    case 'account_types':
      return encryptRecordPayload(
        collection,
        {
          name: decrypted.name ?? '',
          code: decrypted.code ?? '',
          icon: decrypted.icon ?? 'landmark',
          color: decrypted.color ?? '#0066FF',
          include_in_net_worth: decrypted.include_in_net_worth ?? true,
        },
        'update',
        key,
      );
    case 'transaction_types':
      return encryptRecordPayload(
        collection,
        {
          name: decrypted.name ?? '',
          code: decrypted.code ?? '',
          applies_to: decrypted.applies_to ?? 'expense',
          icon: decrypted.icon ?? 'tag',
          color: decrypted.color ?? '#0066FF',
        },
        'update',
        key,
      );
    case 'accounts':
      return encryptRecordPayload(
        collection,
        {
          name: decrypted.name ?? '',
          initial_balance: decrypted.initial_balance ?? 0,
          account_type: decrypted.account_type ?? '',
          icon: decrypted.icon ?? '',
          include_in_net_worth: decrypted.include_in_net_worth ?? true,
        },
        'update',
        key,
      );
    case 'categories':
      return encryptRecordPayload(
        collection,
        {
          name: decrypted.name ?? '',
          parent: decrypted.parent ?? '',
        },
        'update',
        key,
      );
    case 'transactions':
      return encryptRecordPayload(
        collection,
        {
          amount: decrypted.amount ?? 0,
          note: decrypted.note ?? '',
          foreign_amount_cents: decrypted.foreign_amount_cents ?? 0,
          foreign_currency: decrypted.foreign_currency ?? '',
          expense_type: decrypted.expense_type ?? '',
          tags: decrypted.tags ?? [],
        },
        'update',
        key,
      );
    case 'budgets':
      return encryptRecordPayload(
        collection,
        {
          name: decrypted.name ?? '',
          amount_limit: decrypted.amount_limit ?? 0,
          scope_type: decrypted.scope_type ?? 'single_category',
          category_ids: decrypted.category_ids ?? [],
          expense_type: decrypted.expense_type ?? '',
          start_date: decrypted.start_date ?? '',
          end_date: decrypted.end_date ?? '',
          rollover_unused: decrypted.rollover_unused ?? false,
          icon: decrypted.icon ?? '',
          color: decrypted.color ?? '',
        },
        'update',
        key,
      );
    case 'recurring_rules':
      return encryptRecordPayload(
        collection,
        {
          name: decrypted.name ?? '',
          original_amount: decrypted.original_amount ?? 0,
          note: decrypted.note ?? '',
          expense_type: decrypted.expense_type ?? '',
        },
        'update',
        key,
      );
  }
}

export async function decryptRecordFromServer(
  collection: SyncCollectionName,
  raw: Record<string, unknown>,
  key: CryptoKey,
): Promise<{
  record: Record<string, unknown>;
  needsServerEncryptionUpgrade: boolean;
}> {
  const out: Record<string, unknown> = { ...raw };
  const encPayload = typeof out.encrypted_payload === 'string' ? out.encrypted_payload.trim() : '';

  if (collection === 'transactions') {
    out.tags = parseStringArrayField(out.tags);
  }
  if (collection === 'budgets') {
    out.category_ids = parseStringArrayField(out.category_ids ?? out.categories_json);
    if (out.category && Array.isArray(out.category_ids) && out.category_ids.length === 0) {
      out.category_ids = [String(out.category)];
    }
  }

  if (!encPayload || !isEncryptedString(encPayload)) {
    // Legacy or server-seeded record: decrypt any individually encrypted fields if present,
    // and signal caller to upgrade the server copy to full E2EE ciphertext.
    if (isEncryptedString(out.name)) {
      try {
        out.name = await decryptString(out.name, key);
      } catch {
        out.name = '[Dato cifrato]';
      }
    }
    if (isEncryptedString(out.note)) {
      try {
        out.note = await decryptString(out.note, key);
      } catch {
        out.note = '[Nota cifrata]';
      }
    }
    delete out.encrypted_payload;
    return {
      record: out,
      needsServerEncryptionUpgrade: true,
    };
  }

  try {
    const jsonStr = await decryptString(encPayload, key);
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;

    switch (collection) {
      case 'account_types':
        out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
        if (typeof parsed.code === 'string') out.code = parsed.code;
        if (typeof parsed.icon === 'string' && parsed.icon) out.icon = parsed.icon;
        if (typeof parsed.color === 'string' && parsed.color) out.color = parsed.color;
        if (typeof parsed.include_in_net_worth === 'boolean') {
          out.include_in_net_worth = parsed.include_in_net_worth;
        }
        break;
      case 'transaction_types':
        out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
        if (typeof parsed.code === 'string') out.code = parsed.code;
        if (typeof parsed.applies_to === 'string' && parsed.applies_to) {
          out.applies_to = parsed.applies_to;
        }
        if (typeof parsed.icon === 'string' && parsed.icon) out.icon = parsed.icon;
        if (typeof parsed.color === 'string' && parsed.color) out.color = parsed.color;
        break;
      case 'accounts':
        out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
        out.initial_balance = Math.trunc(
          Number(parsed.initial_balance ?? out.initial_balance ?? 0),
        );
        if (typeof parsed.account_type === 'string' && parsed.account_type) {
          out.account_type = parsed.account_type;
        }
        if (typeof parsed.icon === 'string' && parsed.icon) out.icon = parsed.icon;
        if (typeof parsed.include_in_net_worth === 'boolean') {
          out.include_in_net_worth = parsed.include_in_net_worth;
        }
        break;
      case 'categories':
        out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
        if (typeof parsed.parent === 'string') out.parent = parsed.parent;
        break;
      case 'transactions':
        out.amount = Math.trunc(Number(parsed.amount ?? out.amount ?? 0));
        out.note = typeof parsed.note === 'string' ? parsed.note : '';
        out.foreign_amount_cents = Math.trunc(
          Number(parsed.foreign_amount_cents ?? out.foreign_amount_cents ?? 0),
        );
        out.foreign_currency =
          typeof parsed.foreign_currency === 'string'
            ? parsed.foreign_currency
            : String(out.foreign_currency ?? '');
        if (typeof parsed.expense_type === 'string' && parsed.expense_type) {
          out.expense_type = parsed.expense_type;
        }
        out.tags = parseStringArrayField(parsed.tags ?? out.tags);
        break;
      case 'budgets':
        out.name = typeof parsed.name === 'string' ? parsed.name : '';
        out.amount_limit = Math.trunc(Number(parsed.amount_limit ?? out.amount_limit ?? 0));
        if (typeof parsed.scope_type === 'string' && parsed.scope_type) {
          out.scope_type = parsed.scope_type;
        }
        {
          const parsedCatIds = parseStringArrayField(parsed.category_ids ?? out.categories_json);
          if (parsedCatIds.length > 0) {
            out.category_ids = parsedCatIds;
          } else if (out.category) {
            out.category_ids = [String(out.category)];
          } else {
            out.category_ids = [];
          }
        }
        if (typeof parsed.expense_type === 'string') {
          out.expense_type = parsed.expense_type;
        }
        if (typeof parsed.start_date === 'string') out.start_date = parsed.start_date;
        if (typeof parsed.end_date === 'string') out.end_date = parsed.end_date;
        if (typeof parsed.rollover_unused === 'boolean') {
          out.rollover_unused = parsed.rollover_unused;
        }
        if (typeof parsed.icon === 'string') out.icon = parsed.icon;
        if (typeof parsed.color === 'string') out.color = parsed.color;
        break;
      case 'recurring_rules':
        out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
        out.original_amount = Math.trunc(
          Number(parsed.original_amount ?? out.original_amount ?? 0),
        );
        out.note = typeof parsed.note === 'string' ? parsed.note : '';
        if (typeof parsed.expense_type === 'string') {
          out.expense_type = parsed.expense_type;
        }
        break;
    }

    delete out.encrypted_payload;
    return {
      record: out,
      needsServerEncryptionUpgrade: false,
    };
  } catch {
    // Decryption failed (e.g., record encrypted with a previous lost key)
    if (isEncryptedString(out.name)) out.name = '[Chiave non corrispondente]';
    if (isEncryptedString(out.note)) out.note = '[Chiave non corrispondente]';
    delete out.encrypted_payload;
    return {
      record: out,
      needsServerEncryptionUpgrade: false,
    };
  }
}

export async function encryptReceiptBlob(
  blob: Blob,
  key: CryptoKey,
  fileName?: string,
): Promise<Blob> {
  const plainBuf = await blob.arrayBuffer();
  const safeMime = blob.type || 'image/jpeg';
  const safeName = (fileName || 'ricevuta').slice(0, 120);

  const metaBytes = textEncoder.encode(JSON.stringify({ mime: safeMime, name: safeName }));
  const magicBytes = textEncoder.encode(RECEIPT_MAGIC);
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);

  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    plainBuf,
  );
  const cipherBytes = new Uint8Array(cipherBuf);

  const totalLen =
    magicBytes.byteLength + 2 + metaBytes.byteLength + iv.byteLength + cipherBytes.byteLength;
  const outBuf = new ArrayBuffer(totalLen);
  const out = new Uint8Array(outBuf);
  const view = new DataView(outBuf);

  let offset = 0;
  out.set(magicBytes, offset);
  offset += magicBytes.byteLength;

  view.setUint16(offset, metaBytes.byteLength, false);
  offset += 2;

  out.set(metaBytes, offset);
  offset += metaBytes.byteLength;

  out.set(iv, offset);
  offset += iv.byteLength;

  out.set(cipherBytes, offset);

  return new Blob([outBuf], { type: 'application/octet-stream' });
}

function inferMimeFromFileName(name: string, fallbackMime?: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return fallbackMime || 'image/jpeg';
}

export async function decryptReceiptBuffer(
  buffer: ArrayBuffer,
  key: CryptoKey,
  fallbackMime?: string,
  fallbackName?: string,
): Promise<{ blob: Blob; isPdf: boolean; fileName: string }> {
  const bytes = new Uint8Array(buffer);

  if (bytes.byteLength >= RECEIPT_MAGIC.length + 2 + 12) {
    const headerMagic = textDecoder.decode(bytes.subarray(0, RECEIPT_MAGIC.length));
    if (headerMagic === RECEIPT_MAGIC) {
      const view = new DataView(buffer);
      const metaLen = view.getUint16(RECEIPT_MAGIC.length, false);
      const metaStart = RECEIPT_MAGIC.length + 2;
      const ivStart = metaStart + metaLen;
      const cipherStart = ivStart + 12;

      if (cipherStart <= bytes.byteLength) {
        const metaRaw = textDecoder.decode(bytes.subarray(metaStart, ivStart));
        const meta = JSON.parse(metaRaw) as { mime?: string; name?: string };
        const iv = new Uint8Array(toOwnedBuffer(bytes.subarray(ivStart, cipherStart)));
        const cipherBuf = toOwnedBuffer(bytes.subarray(cipherStart));

        const plainBuf = await crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv,
          },
          key,
          cipherBuf,
        );

        const resolvedName = meta.name || fallbackName || 'ricevuta';
        const resolvedMime = inferMimeFromFileName(resolvedName, meta.mime || fallbackMime);

        return {
          blob: new Blob([plainBuf], { type: resolvedMime }),
          isPdf: resolvedMime === 'application/pdf' || resolvedName.toLowerCase().endsWith('.pdf'),
          fileName: resolvedName,
        };
      }
    }
  }

  const resolvedName = fallbackName || 'ricevuta';
  const resolvedMime = inferMimeFromFileName(resolvedName, fallbackMime);
  return {
    blob: new Blob([buffer], { type: resolvedMime }),
    isPdf: resolvedMime === 'application/pdf' || resolvedName.toLowerCase().endsWith('.pdf'),
    fileName: resolvedName,
  };
}
