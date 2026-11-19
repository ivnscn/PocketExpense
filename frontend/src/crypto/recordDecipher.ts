import { decryptString, isEncryptedString } from '@/crypto/vaultKey';
import { parseStringArrayField } from '@/domain/validation';
import type { SyncCollectionName } from '@/types/models';

async function safeDecryptFallbackField(value: unknown, key: CryptoKey, fallback: string): Promise<unknown> {
  if (!isEncryptedString(value)) return value;
  try {
    return await decryptString(value, key);
  } catch {
    return fallback;
  }
}

function applyDecryptedFields(
  collection: SyncCollectionName,
  out: Record<string, unknown>,
  parsed: Record<string, unknown>,
): void {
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
      if (typeof parsed.applies_to === 'string' && parsed.applies_to) out.applies_to = parsed.applies_to;
      if (typeof parsed.icon === 'string' && parsed.icon) out.icon = parsed.icon;
      if (typeof parsed.color === 'string' && parsed.color) out.color = parsed.color;
      break;
    case 'accounts':
      out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
      out.initial_balance = Math.trunc(Number(parsed.initial_balance ?? out.initial_balance ?? 0));
      if (typeof parsed.account_type === 'string' && parsed.account_type) out.account_type = parsed.account_type;
      if (typeof parsed.parent_account === 'string') {
        out.parent_account = parsed.parent_account;
      } else {
        out.parent_account = typeof out.parent_account === 'string' ? out.parent_account : '';
      }
      if (typeof parsed.icon === 'string' && parsed.icon) out.icon = parsed.icon;
      if (typeof parsed.include_in_net_worth === 'boolean') out.include_in_net_worth = parsed.include_in_net_worth;
      break;
    case 'categories':
      out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
      if (typeof parsed.parent === 'string') out.parent = parsed.parent;
      break;
    case 'transactions':
      out.amount = Math.trunc(Number(parsed.amount ?? out.amount ?? 0));
      out.note = typeof parsed.note === 'string' ? parsed.note : '';
      out.foreign_amount_cents = Math.trunc(Number(parsed.foreign_amount_cents ?? out.foreign_amount_cents ?? 0));
      out.foreign_currency =
        typeof parsed.foreign_currency === 'string' ? parsed.foreign_currency : String(out.foreign_currency ?? '');
      if (typeof parsed.expense_type === 'string' && parsed.expense_type) out.expense_type = parsed.expense_type;
      out.tags = parseStringArrayField(parsed.tags ?? out.tags);
      break;
    case 'budgets': {
      out.name = typeof parsed.name === 'string' ? parsed.name : '';
      out.amount_limit = Math.trunc(Number(parsed.amount_limit ?? out.amount_limit ?? 0));
      if (typeof parsed.scope_type === 'string' && parsed.scope_type) out.scope_type = parsed.scope_type;
      const parsedCatIds = parseStringArrayField(parsed.category_ids ?? out.categories_json);
      out.category_ids = parsedCatIds.length > 0 ? parsedCatIds : out.category ? [String(out.category)] : [];
      if (typeof parsed.expense_type === 'string') out.expense_type = parsed.expense_type;
      if (typeof parsed.start_date === 'string') out.start_date = parsed.start_date;
      if (typeof parsed.end_date === 'string') out.end_date = parsed.end_date;
      if (typeof parsed.rollover_unused === 'boolean') out.rollover_unused = parsed.rollover_unused;
      if (typeof parsed.icon === 'string') out.icon = parsed.icon;
      if (typeof parsed.color === 'string') out.color = parsed.color;
      break;
    }
    case 'recurring_rules':
      out.name = typeof parsed.name === 'string' ? parsed.name : String(out.name ?? '');
      out.original_amount = Math.trunc(Number(parsed.original_amount ?? out.original_amount ?? 0));
      out.note = typeof parsed.note === 'string' ? parsed.note : '';
      if (typeof parsed.expense_type === 'string') out.expense_type = parsed.expense_type;
      break;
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
    out.name = await safeDecryptFallbackField(out.name, key, '[Dato cifrato]');
    out.note = await safeDecryptFallbackField(out.note, key, '[Nota cifrata]');
    delete out.encrypted_payload;
    return { record: out, needsServerEncryptionUpgrade: true };
  }

  try {
    const parsed = JSON.parse(await decryptString(encPayload, key)) as Record<string, unknown>;
    applyDecryptedFields(collection, out, parsed);
    delete out.encrypted_payload;
    return { record: out, needsServerEncryptionUpgrade: false };
  } catch {
    if (isEncryptedString(out.name)) out.name = '[Chiave non corrispondente]';
    if (isEncryptedString(out.note)) out.note = '[Chiave non corrispondente]';
    delete out.encrypted_payload;
    return { record: out, needsServerEncryptionUpgrade: false };
  }
}
