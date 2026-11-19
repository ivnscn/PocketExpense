import type { Table } from 'dexie';
import type { ComputedRef, Ref } from 'vue';
import type { UsageStats } from '@/composables/useAnalyticsMetrics';
import { db } from '@/db/dexie';
import { KNOWN_PB_ACCOUNT_TYPES } from '@/domain/taxonomy';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import type { Account, CustomAccountType } from '@/types/models';
import { generatePbId } from '@/utils/id';

export async function setEntitiesArchived<T extends { archived?: boolean; updated: string }>(
  table: Table<T, string>,
  collection: 'categories' | 'account_types' | 'transaction_types',
  ids: string[],
  archived: boolean,
  loadFromDexie: () => Promise<void>,
): Promise<number> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;

  const nowIso = new Date().toISOString();
  let updatedCount = 0;

  for (const id of uniqueIds) {
    const existing = await table.get(id);
    if (!existing || Boolean(existing.archived) === archived) continue;
    await table.put({ ...existing, archived, updated: nowIso });
    await syncEngine.enqueueMutation({ id, collection, operation: 'update', payload: { archived } });
    updatedCount += 1;
  }

  if (updatedCount > 0) await loadFromDexie();
  return updatedCount;
}

export async function toggleArchiveEntity<T extends { archived: boolean; updated: string }>(
  table: Table<T, string>,
  collection: 'account_types' | 'transaction_types',
  id: string,
  loadFromDexie: () => Promise<void>,
): Promise<void> {
  const existing = await table.get(id);
  if (!existing) return;
  await setEntitiesArchived(table, collection, [id], !existing.archived, loadFromDexie);
}

export async function reorderEntityList<T extends { sort_order: number; updated: string }>(
  table: Table<T, string>,
  collection: 'account_types' | 'transaction_types',
  orderedIds: string[],
  loadFromDexie: () => Promise<void>,
): Promise<void> {
  const nowIso = new Date().toISOString();
  for (let i = 0; i < orderedIds.length; i += 1) {
    const entityId = orderedIds[i];
    if (!entityId) continue;
    const existing = await table.get(entityId);
    const nextOrder = i + 1;
    if (!existing || existing.sort_order === nextOrder) continue;
    await table.put({ ...existing, sort_order: nextOrder, updated: nowIso });
    await syncEngine.enqueueMutation({ id: entityId, collection, operation: 'update', payload: { sort_order: nextOrder } });
  }
  await loadFromDexie();
}

export function createAccountTypeActions(deps: {
  accountTypes: Ref<CustomAccountType[]>;
  accounts: Ref<Account[]>;
  accountTypeById: ComputedRef<Map<string, CustomAccountType>>;
  resolveAccountType: (acc: Account) => CustomAccountType | undefined;
  loadFromDexie: () => Promise<void>;
}) {
  async function createAccountType(input: {
    name: string;
    icon: string;
    color: string;
    includeInNetWorth: boolean;
  }): Promise<CustomAccountType> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');
    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const nextOrder = deps.accountTypes.value.reduce((max, t) => Math.max(max, t.sort_order ?? 0), 0) + 1;
    const record: CustomAccountType = {
      id,
      user: uid,
      code: 'custom',
      name: input.name.trim().slice(0, 60),
      icon: input.icon || 'landmark',
      color: input.color || '#0066FF',
      include_in_net_worth: input.includeInNetWorth,
      sort_order: nextOrder,
      archived: false,
      created: nowIso,
      updated: nowIso,
    };
    await db.account_types.put(record);
    await syncEngine.enqueueMutation({
      id,
      collection: 'account_types',
      operation: 'create',
      payload: {
        id: record.id,
        user: record.user,
        code: record.code,
        name: record.name,
        icon: record.icon,
        color: record.color,
        include_in_net_worth: record.include_in_net_worth,
        sort_order: record.sort_order,
        archived: false,
      },
    });
    await deps.loadFromDexie();
    return record;
  }

  async function updateAccountType(
    id: string,
    input: { name: string; icon: string; color: string; includeInNetWorth: boolean },
  ): Promise<CustomAccountType | null> {
    const existing = await db.account_types.get(id);
    if (!existing) return null;
    const nowIso = new Date().toISOString();
    const updated: CustomAccountType = {
      ...existing,
      name: input.name.trim().slice(0, 60),
      icon: input.icon || existing.icon || 'landmark',
      color: input.color || existing.color || '#0066FF',
      include_in_net_worth: input.includeInNetWorth,
      updated: nowIso,
    };
    await db.account_types.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'account_types',
      operation: 'update',
      payload: { code: updated.code, name: updated.name, icon: updated.icon, color: updated.color, include_in_net_worth: updated.include_in_net_worth },
    });
    for (const acc of deps.accounts.value.filter((a) => deps.resolveAccountType(a)?.id === id)) {
      const updatedAcc: Account = { ...acc, include_in_net_worth: updated.include_in_net_worth, icon: updated.icon, updated: nowIso };
      await db.accounts.put(updatedAcc);
      await syncEngine.enqueueMutation({
        id: acc.id,
        collection: 'accounts',
        operation: 'update',
        payload: {
          name: updatedAcc.name,
          initial_balance: updatedAcc.initial_balance,
          account_type: updatedAcc.account_type ?? id,
          parent_account: updatedAcc.parent_account ?? '',
          icon: updated.icon,
          include_in_net_worth: updated.include_in_net_worth,
        },
      });
    }
    await deps.loadFromDexie();
    return updated;
  }

  const setAccountTypesArchived = (ids: string[], archived: boolean) =>
    setEntitiesArchived(db.account_types, 'account_types', ids, archived, deps.loadFromDexie);
  const toggleArchiveAccountType = (id: string) =>
    toggleArchiveEntity(db.account_types, 'account_types', id, deps.loadFromDexie);
  const reorderAccountTypes = (orderedIds: string[]) =>
    reorderEntityList(db.account_types, 'account_types', orderedIds, deps.loadFromDexie);

  function getAccountTypeUsageStats(accountTypeId: string): UsageStats {
    const accountsCount = deps.accounts.value.filter((a) => deps.resolveAccountType(a)?.id === accountTypeId).length;
    return { transactionsCount: 0, recurringRulesCount: 0, budgetsCount: 0, accountsCount, totalCount: accountsCount };
  }

  async function deleteAccountType(id: string, reassignToAccountTypeId?: string): Promise<void> {
    if (!(await db.account_types.get(id))) return;
    if (getAccountTypeUsageStats(id).totalCount > 0 && !reassignToAccountTypeId) {
      throw new Error('Impossibile eliminare: questo tipo di conto è collegato a conti attivi.');
    }
    if (reassignToAccountTypeId) {
      const nowIso = new Date().toISOString();
      const targetType = deps.accountTypeById.value.get(reassignToAccountTypeId);
      for (const acc of deps.accounts.value.filter((a) => deps.resolveAccountType(a)?.id === id)) {
        const pbType = targetType?.code && KNOWN_PB_ACCOUNT_TYPES.has(targetType.code) ? targetType.code : 'custom';
        const updatedAcc: Account = {
          ...acc,
          type: pbType,
          account_type: reassignToAccountTypeId,
          icon: targetType?.icon || acc.icon,
          include_in_net_worth: targetType?.include_in_net_worth ?? acc.include_in_net_worth,
          updated: nowIso,
        };
        await db.accounts.put(updatedAcc);
        await syncEngine.enqueueMutation({
          id: acc.id,
          collection: 'accounts',
          operation: 'update',
          payload: {
            name: updatedAcc.name,
            type: updatedAcc.type,
            account_type: reassignToAccountTypeId,
            parent_account: updatedAcc.parent_account ?? '',
            icon: updatedAcc.icon ?? 'landmark',
            include_in_net_worth: updatedAcc.include_in_net_worth ?? true,
            initial_balance: updatedAcc.initial_balance,
          },
        });
      }
    }
    await db.account_types.delete(id);
    await syncEngine.enqueueMutation({ id, collection: 'account_types', operation: 'delete', payload: {} });
    await deps.loadFromDexie();
  }

  return {
    createAccountType,
    updateAccountType,
    setAccountTypesArchived,
    toggleArchiveAccountType,
    reorderAccountTypes,
    getAccountTypeUsageStats,
    deleteAccountType,
  };
}
