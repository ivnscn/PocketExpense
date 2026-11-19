import type {
  Account,
  Budget,
  BudgetScopeType,
  CustomAccountType,
  Transaction,
} from '@/types/models';

export const KNOWN_PB_ACCOUNT_TYPES = new Set([
  'checking',
  'cash',
  'card',
  'savings',
  'investments',
  'meal_vouchers',
  'custom',
]);

export const DEFAULT_ACCOUNT_TYPES_SEED = [
  { code: 'checking', name: 'Conto Corrente', icon: 'landmark', color: '#0066FF', include_in_net_worth: true, sort_order: 1 },
  { code: 'card', name: 'Carta di Debito/Credito', icon: 'credit-card', color: '#0284C7', include_in_net_worth: true, sort_order: 2 },
  { code: 'cash', name: 'Contanti', icon: 'wallet', color: '#0D9488', include_in_net_worth: true, sort_order: 3 },
  { code: 'savings', name: 'Risparmio / Salvadanaio', icon: 'piggy-bank', color: '#059669', include_in_net_worth: true, sort_order: 4 },
  { code: 'investments', name: 'Investimenti / Liquidità', icon: 'trending-up', color: '#D97706', include_in_net_worth: true, sort_order: 5 },
  { code: 'meal_vouchers', name: 'Buoni Pasto', icon: 'utensils', color: '#EA580C', include_in_net_worth: false, sort_order: 6 },
] as const;

export const DEFAULT_TRANSACTION_TYPES_SEED = [
  { code: 'fixed', name: 'Spesa Fissa', applies_to: 'expense' as const, icon: 'lock', color: '#0066FF', sort_order: 1 },
  { code: 'variable', name: 'Spesa Variabile', applies_to: 'expense' as const, icon: 'sliders-horizontal', color: '#0284C7', sort_order: 2 },
  { code: 'need', name: 'Necessità', applies_to: 'expense' as const, icon: 'shield-check', color: '#0D9488', sort_order: 3 },
  { code: 'want', name: 'Svago / Desideri', applies_to: 'expense' as const, icon: 'sparkles', color: '#D97706', sort_order: 4 },
  { code: 'reimbursable', name: 'Rimborsabile', applies_to: 'both' as const, icon: 'receipt', color: '#EA580C', sort_order: 5 },
  { code: 'work', name: 'Lavoro / P.IVA', applies_to: 'both' as const, icon: 'briefcase', color: '#475569', sort_order: 6 },
] as const;

export function sortOrderCompare<T extends { sort_order?: number; name: string }>(a: T, b: T): number {
  const orderA = Number.isFinite(a.sort_order) && (a.sort_order ?? 0) > 0 ? (a.sort_order ?? 9999) : 9999;
  const orderB = Number.isFinite(b.sort_order) && (b.sort_order ?? 0) > 0 ? (b.sort_order ?? 9999) : 9999;
  if (orderA !== orderB) return orderA - orderB;
  return a.name.localeCompare(b.name, 'it');
}

export function resolveAccountTypeFromMaps(
  account: Account,
  byId: Map<string, CustomAccountType>,
  byCode: Map<string, CustomAccountType>,
): CustomAccountType | undefined {
  if (account.account_type) {
    const match = byId.get(account.account_type);
    if (match) return match;
  }
  if (account.type) {
    return byId.get(account.type) ?? byCode.get(account.type);
  }
  return undefined;
}

export function isAccountIncludedInNetWorthFromMaps(
  account: Account,
  byId: Map<string, CustomAccountType>,
  byCode: Map<string, CustomAccountType>,
): boolean {
  if (typeof account.include_in_net_worth === 'boolean') {
    return account.include_in_net_worth;
  }
  const resolvedType = resolveAccountTypeFromMaps(account, byId, byCode);
  return resolvedType ? resolvedType.include_in_net_worth : account.type !== 'meal_vouchers';
}

export function doesTxMatchBudgetScope(tx: Transaction, budget: Budget): boolean {
  if (tx.deleted_at || tx.type !== 'expense') return false;
  const scope: BudgetScopeType = budget.scope_type || 'single_category';

  if (scope === 'expense_type') {
    if (!budget.expense_type) return false;
    return (
      tx.expense_type === budget.expense_type ||
      (tx.tags?.includes(budget.expense_type) ?? false)
    );
  }

  if (scope === 'multi_category') {
    const ids =
      budget.category_ids && budget.category_ids.length > 0
        ? budget.category_ids
        : budget.category
          ? [budget.category]
          : [];
    return ids.includes(tx.category);
  }

  return tx.category === budget.category;
}

export function swapOrderIds(ids: string[], id: string, direction: -1 | 1): string[] | null {
  const idx = ids.indexOf(id);
  const targetIdx = idx + direction;
  if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return null;
  const swapped = [...ids];
  const tmp = swapped[idx]!;
  swapped[idx] = swapped[targetIdx]!;
  swapped[targetIdx] = tmp;
  return swapped;
}

export function hasChildAccounts(accountId: string, accounts: ReadonlyArray<Account>): boolean {
  if (!accountId) return false;
  return accounts.some((a) => a.parent_account === accountId);
}

/**
 * Enforces single-level nesting (parent -> child) and rejects cycles or archived/child parents.
 */
export function sanitizeParentAccountId(
  accountId: string | null | undefined,
  candidateParentId: string | null | undefined,
  accounts: ReadonlyArray<Account>,
): string {
  const candidate = (candidateParentId ?? '').trim();
  if (!candidate || candidate === accountId) return '';
  if (accountId && hasChildAccounts(accountId, accounts)) return '';

  const parent = accounts.find((a) => a.id === candidate);
  if (!parent || parent.archived || parent.parent_account) return '';
  return parent.id;
}

export function buildAccountTree(accounts: ReadonlyArray<Account>): {
  rootAccounts: Account[];
  childrenByParentId: Map<string, Account[]>;
} {
  const byId = new Map<string, Account>();
  for (const acc of accounts) byId.set(acc.id, acc);

  const rootAccounts: Account[] = [];
  const childrenByParentId = new Map<string, Account[]>();

  for (const acc of accounts) {
    const parentId = acc.parent_account ?? '';
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent && parent.id !== acc.id && !parent.parent_account) {
      const list = childrenByParentId.get(parent.id) ?? [];
      list.push(acc);
      childrenByParentId.set(parent.id, list);
    } else {
      rootAccounts.push(acc);
    }
  }

  rootAccounts.sort(sortOrderCompare);
  for (const list of childrenByParentId.values()) {
    list.sort(sortOrderCompare);
  }

  return { rootAccounts, childrenByParentId };
}
