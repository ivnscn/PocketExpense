import type { ComputedRef, Ref } from 'vue';
import { db } from '@/db/dexie';
import { KNOWN_PB_ACCOUNT_TYPES } from '@/domain/taxonomy';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import type {
  Account,
  AccountType,
  CustomAccountType,
  SupportedCurrency,
} from '@/types/models';
import { generatePbId } from '@/utils/id';

export function createAccountActions(deps: {
  accounts: Ref<Account[]>;
  accountTypeById: ComputedRef<Map<string, CustomAccountType>>;
  accountTypeByCode: ComputedRef<Map<string, CustomAccountType>>;
  resolveAccountType: (account: Account) => CustomAccountType | undefined;
  loadFromDexie: () => Promise<void>;
  selectedAccountId: Ref<string>;
}) {
  async function createAccount(input: {
    name: string;
    type?: AccountType;
    accountTypeId?: string;
    icon?: string;
    includeInNetWorth?: boolean;
    initialBalanceCents: number;
    currency?: SupportedCurrency;
    color: string;
  }): Promise<Account> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const resolvedTypeObj = input.accountTypeId
      ? deps.accountTypeById.value.get(input.accountTypeId)
      : input.type
        ? deps.accountTypeByCode.value.get(input.type)
        : undefined;

    const rawCode = resolvedTypeObj?.code || input.type || 'checking';
    const pbSelectType = KNOWN_PB_ACCOUNT_TYPES.has(rawCode) ? rawCode : 'custom';
    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder = deps.accounts.value.reduce((max, a) => Math.max(max, a.sort_order ?? 0), 0) + 1;

    const account: Account = {
      id,
      user: uid,
      name: input.name.trim().slice(0, 60),
      type: pbSelectType,
      account_type: resolvedTypeObj?.id || input.accountTypeId || '',
      icon: input.icon || resolvedTypeObj?.icon || 'landmark',
      include_in_net_worth:
        typeof input.includeInNetWorth === 'boolean'
          ? input.includeInNetWorth
          : (resolvedTypeObj?.include_in_net_worth ?? true),
      sort_order: nextOrder,
      initial_balance: Math.trunc(input.initialBalanceCents),
      currency: input.currency || 'EUR',
      color: input.color || resolvedTypeObj?.color || '#0066FF',
      archived: false,
      created: nowIso,
      updated: nowIso,
    };

    await db.accounts.put(account);
    await syncEngine.enqueueMutation({
      id,
      collection: 'accounts',
      operation: 'create',
      payload: {
        id: account.id,
        user: account.user,
        name: account.name,
        type: account.type,
        account_type: account.account_type ?? '',
        icon: account.icon ?? 'landmark',
        include_in_net_worth: account.include_in_net_worth ?? true,
        sort_order: account.sort_order ?? nextOrder,
        initial_balance: account.initial_balance,
        currency: account.currency,
        color: account.color,
        archived: account.archived,
      },
    });
    await deps.loadFromDexie();
    return account;
  }

  async function updateAccount(
    id: string,
    input: {
      name: string;
      type?: AccountType;
      accountTypeId?: string;
      icon?: string;
      includeInNetWorth?: boolean;
      initialBalanceCents: number;
      currency?: SupportedCurrency;
      color: string;
      archived?: boolean;
    },
  ): Promise<Account | null> {
    const existing = await db.accounts.get(id);
    if (!existing) return null;

    const resolvedTypeObj = input.accountTypeId
      ? deps.accountTypeById.value.get(input.accountTypeId)
      : input.type
        ? deps.accountTypeByCode.value.get(input.type)
        : deps.resolveAccountType(existing);

    const rawCode = resolvedTypeObj?.code || input.type || existing.type || 'checking';
    const pbSelectType = KNOWN_PB_ACCOUNT_TYPES.has(rawCode) ? rawCode : 'custom';

    const updated: Account = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      type: pbSelectType,
      account_type: resolvedTypeObj?.id || input.accountTypeId || existing.account_type || '',
      icon: input.icon || resolvedTypeObj?.icon || existing.icon || 'landmark',
      include_in_net_worth:
        typeof input.includeInNetWorth === 'boolean'
          ? input.includeInNetWorth
          : (existing.include_in_net_worth ?? resolvedTypeObj?.include_in_net_worth ?? true),
      initial_balance: Math.trunc(input.initialBalanceCents),
      currency: input.currency || existing.currency || 'EUR',
      color: input.color || existing.color || '#0066FF',
      archived: input.archived ?? existing.archived,
      updated: new Date().toISOString(),
    };

    await db.accounts.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'accounts',
      operation: 'update',
      payload: {
        name: updated.name,
        type: updated.type,
        account_type: updated.account_type ?? '',
        icon: updated.icon ?? 'landmark',
        include_in_net_worth: updated.include_in_net_worth ?? true,
        initial_balance: updated.initial_balance,
        currency: updated.currency,
        color: updated.color,
        archived: updated.archived,
      },
    });
    await deps.loadFromDexie();
    return updated;
  }

  async function toggleArchiveAccount(id: string): Promise<void> {
    const existing = await db.accounts.get(id);
    if (!existing) return;

    const nextArchived = !existing.archived;
    await db.accounts.put({ ...existing, archived: nextArchived, updated: new Date().toISOString() });
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'accounts',
      operation: 'update',
      payload: { archived: nextArchived },
    });
    if (nextArchived && deps.selectedAccountId.value === id) {
      deps.selectedAccountId.value = 'all';
    }
    await deps.loadFromDexie();
  }

  return { createAccount, updateAccount, toggleArchiveAccount };
}
