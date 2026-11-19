import { encryptString } from '@/crypto/vaultKey';
import { KNOWN_PB_ACCOUNT_TYPES } from '@/domain/taxonomy';
import { parseStringArrayField } from '@/domain/validation';
import type { OutboxOperation, SyncCollectionName } from '@/types/models';

export async function encryptRecordPayload(
  collection: SyncCollectionName,
  payload: Record<string, unknown>,
  operation: OutboxOperation,
  key: CryptoKey,
): Promise<Record<string, unknown>> {
  if (operation === 'delete') return { ...payload };

  const out: Record<string, unknown> = { ...payload };

  switch (collection) {
    case 'account_types': {
      if (!('name' in out)) return out;
      const name = String(out.name ?? '');
      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          code: String(out.code ?? ''),
          icon: String(out.icon ?? 'landmark'),
          color: String(out.color ?? '#0066FF'),
          include_in_net_worth: out.include_in_net_worth !== false,
        }),
        key,
      );
      out.name = await encryptString(name || 'Tipo Conto', key);
      return out;
    }

    case 'transaction_types': {
      if (!('name' in out)) return out;
      const name = String(out.name ?? '');
      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          code: String(out.code ?? ''),
          applies_to: String(out.applies_to ?? 'expense'),
          icon: String(out.icon ?? 'tag'),
          color: String(out.color ?? '#0066FF'),
        }),
        key,
      );
      out.name = await encryptString(name || 'Tipo Spesa', key);
      return out;
    }

    case 'accounts': {
      if ('type' in out) {
        const rawType = String(out.type ?? 'checking');
        out.type = KNOWN_PB_ACCOUNT_TYPES.has(rawType) ? rawType : 'custom';
      }
      if (!('name' in out || 'initial_balance' in out)) return out;
      const name = String(out.name ?? '');
      const parentAccount = String(out.parent_account ?? '');
      out.parent_account = parentAccount;
      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          initial_balance: Math.trunc(Number(out.initial_balance ?? 0)),
          account_type: String(out.account_type ?? ''),
          parent_account: parentAccount,
          icon: String(out.icon ?? ''),
          include_in_net_worth:
            typeof out.include_in_net_worth === 'boolean' ? out.include_in_net_worth : true,
        }),
        key,
      );
      out.name = await encryptString(name || 'Conto', key);
      out.initial_balance = 0;
      return out;
    }

    case 'categories': {
      if (!('name' in out)) return out;
      const name = String(out.name ?? '');
      out.encrypted_payload = await encryptString(
        JSON.stringify({ name, parent: String(out.parent ?? '') }),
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
      const note = String(out.note ?? '');
      out.encrypted_payload = await encryptString(
        JSON.stringify({
          amount: Math.trunc(Number(out.amount ?? 0)),
          note,
          foreign_amount_cents: Math.trunc(Number(out.foreign_amount_cents ?? 0)),
          foreign_currency: String(out.foreign_currency ?? ''),
          expense_type: String(out.expense_type ?? ''),
          tags: parseStringArrayField(out.tags),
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
        'amount_limit' in out || 'name' in out || 'category_ids' in out || 'categories_json' in out;
      if (!hasSensitive) return out;
      const name = String(out.name ?? '');
      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          amount_limit: Math.trunc(Number(out.amount_limit ?? 0)),
          scope_type: String(out.scope_type ?? 'single_category'),
          category_ids: parseStringArrayField(out.category_ids ?? out.categories_json),
          expense_type: String(out.expense_type ?? ''),
          start_date: String(out.start_date ?? ''),
          end_date: String(out.end_date ?? ''),
          rollover_unused: Boolean(out.rollover_unused),
          icon: String(out.icon ?? ''),
          color: String(out.color ?? ''),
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
      if (!('name' in out || 'original_amount' in out || 'note' in out)) return out;
      const name = String(out.name ?? '');
      const note = String(out.note ?? '');
      out.encrypted_payload = await encryptString(
        JSON.stringify({
          name,
          original_amount: Math.trunc(Number(out.original_amount ?? 0)),
          note,
          expense_type: String(out.expense_type ?? ''),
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
  d: Record<string, unknown>,
  key: CryptoKey,
): Promise<Record<string, unknown>> {
  const fieldsByCol: Record<SyncCollectionName, Record<string, unknown>> = {
    account_types: {
      name: d.name ?? '',
      code: d.code ?? '',
      icon: d.icon ?? 'landmark',
      color: d.color ?? '#0066FF',
      include_in_net_worth: d.include_in_net_worth ?? true,
    },
    transaction_types: {
      name: d.name ?? '',
      code: d.code ?? '',
      applies_to: d.applies_to ?? 'expense',
      icon: d.icon ?? 'tag',
      color: d.color ?? '#0066FF',
    },
    accounts: {
      name: d.name ?? '',
      initial_balance: d.initial_balance ?? 0,
      account_type: d.account_type ?? '',
      parent_account: d.parent_account ?? '',
      icon: d.icon ?? '',
      include_in_net_worth: d.include_in_net_worth ?? true,
    },
    categories: { name: d.name ?? '', parent: d.parent ?? '' },
    transactions: {
      amount: d.amount ?? 0,
      note: d.note ?? '',
      foreign_amount_cents: d.foreign_amount_cents ?? 0,
      foreign_currency: d.foreign_currency ?? '',
      expense_type: d.expense_type ?? '',
      tags: d.tags ?? [],
    },
    budgets: {
      name: d.name ?? '',
      amount_limit: d.amount_limit ?? 0,
      scope_type: d.scope_type ?? 'single_category',
      category_ids: d.category_ids ?? [],
      expense_type: d.expense_type ?? '',
      start_date: d.start_date ?? '',
      end_date: d.end_date ?? '',
      rollover_unused: d.rollover_unused ?? false,
      icon: d.icon ?? '',
      color: d.color ?? '',
    },
    recurring_rules: {
      name: d.name ?? '',
      original_amount: d.original_amount ?? 0,
      note: d.note ?? '',
      expense_type: d.expense_type ?? '',
    },
  };
  return encryptRecordPayload(collection, fieldsByCol[collection], 'update', key);
}
