import type { ComputedRef, Ref } from 'vue';
import { db } from '@/db/dexie';
import { KNOWN_PB_ACCOUNT_TYPES, sanitizeParentAccountId } from '@/domain/taxonomy';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import type {
  Account,
  AccountType,
  CustomAccountType,
  SupportedCurrency,
} from '@/types/models';
import { generatePbId } from '@/utils/id';

function buildAccountUpdatePayload(acc: Account): Record<string, unknown> {
  return {
    name: acc.name,
    type: acc.type,
    account_type: acc.account_type ?? '',
    parent_account: acc.parent_account ?? '',
    icon: acc.icon ?? 'landmark',
    include_in_net_worth: acc.include_in_net_worth ?? true,
    initial_balance: acc.initial_balance,
    currency: acc.currency,
    color: acc.color,
    archived: acc.archived,
  };
}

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
    parentAccountId?: string;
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
    const parentAccount = sanitizeParentAccountId(null, input.parentAccountId, deps.accounts.value);

    const account: Account = {
      id,
      user: uid,
      name: input.name.trim().slice(0, 60),
      type: pbSelectType,
      account_type: resolvedTypeObj?.id || input.accountTypeId || '',
      parent_account: parentAccount,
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
        sort_order: account.sort_order ?? nextOrder,
        ...buildAccountUpdatePayload(account),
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
      parentAccountId?: string;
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
    const rawParent = input.parentAccountId !== undefined ? input.parentAccountId : existing.parent_account;
    const parentAccount = sanitizeParentAccountId(existing.id, rawParent, deps.accounts.value);

    const updated: Account = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      type: pbSelectType,
      account_type: resolvedTypeObj?.id || input.accountTypeId || existing.account_type || '',
      parent_account: parentAccount,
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
      payload: buildAccountUpdatePayload(updated),
    });
    await deps.loadFromDexie();
    return updated;
  }

  async function toggleArchiveAccount(
    id: string,
    childStrategy: 'detach' | 'archive' = 'detach',
  ): Promise<void> {
    const existing = await db.accounts.get(id);
    if (!existing) return;

    const nowIso = new Date().toISOString();
    const nextArchived = !existing.archived;
    const userAccounts = await db.accounts.where('user').equals(existing.user).toArray();

    let nextParent = existing.parent_account ?? '';
    if (!nextArchived && nextParent) {
      const parentAcc = userAccounts.find((a) => a.id === nextParent);
      if (!parentAcc || parentAcc.archived || parentAcc.parent_account) {
        nextParent = '';
      }
    }

    const updatedSelf: Account = {
      ...existing,
      parent_account: nextParent,
      archived: nextArchived,
      updated: nowIso,
    };
    await db.accounts.put(updatedSelf);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'accounts',
      operation: 'update',
      payload: buildAccountUpdatePayload(updatedSelf),
    });

    const childAccounts = userAccounts.filter((a) => a.parent_account === id);
    if (nextArchived && childAccounts.length > 0) {
      for (const child of childAccounts) {
        const updatedChild: Account =
          childStrategy === 'archive'
            ? { ...child, archived: true, updated: nowIso }
            : { ...child, parent_account: '', updated: nowIso };
        await db.accounts.put(updatedChild);
        await syncEngine.enqueueMutation({
          id: child.id,
          collection: 'accounts',
          operation: 'update',
          payload: buildAccountUpdatePayload(updatedChild),
        });
      }
    }

    if (
      nextArchived &&
      (deps.selectedAccountId.value === id ||
        (childStrategy === 'archive' && childAccounts.some((c) => c.id === deps.selectedAccountId.value)))
    ) {
      deps.selectedAccountId.value = 'all';
    }
    await deps.loadFromDexie();
  }

  return { createAccount, updateAccount, toggleArchiveAccount };
}
