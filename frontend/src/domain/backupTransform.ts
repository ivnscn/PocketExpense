import type { BackupEntityCounts, BackupReceiptAttachment, PortableWorkspaceData } from '@/types/backup';
import type {
  Account,
  Budget,
  Category,
  CustomAccountType,
  CustomTransactionType,
  RecurringRule,
  Transaction,
} from '@/types/models';

const byId = <T extends { id: string }>(a: T, b: T): number => a.id.localeCompare(b.id);
const toInt = (val: unknown, fallback = 0): number => {
  const num = Number(val);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
};
const toStr = (val: unknown, fallback = ''): string =>
  typeof val === 'string' ? val : val == null ? fallback : String(val);
const toBool = (val: unknown, fallback = false): boolean =>
  typeof val === 'boolean' ? val : fallback;
const toStrList = (val: unknown): string[] =>
  Array.isArray(val) ? val.map((x) => toStr(x).trim()).filter(Boolean) : [];

function normalizeAccountType(r: CustomAccountType): CustomAccountType {
  return {
    id: toStr(r.id), user: toStr(r.user), code: toStr(r.code, 'custom'), name: toStr(r.name),
    icon: toStr(r.icon, 'landmark'), color: toStr(r.color, '#0066FF'),
    include_in_net_worth: toBool(r.include_in_net_worth, true),
    sort_order: toInt(r.sort_order, 0), archived: toBool(r.archived, false),
    created: toStr(r.created), updated: toStr(r.updated),
  };
}

function normalizeTransactionType(r: CustomTransactionType): CustomTransactionType {
  const applies = r.applies_to === 'income' || r.applies_to === 'both' ? r.applies_to : 'expense';
  return {
    id: toStr(r.id), user: toStr(r.user), code: toStr(r.code, 'custom'), name: toStr(r.name),
    applies_to: applies, icon: toStr(r.icon, 'tag'), color: toStr(r.color, '#0066FF'),
    sort_order: toInt(r.sort_order, 0), archived: toBool(r.archived, false),
    created: toStr(r.created), updated: toStr(r.updated),
  };
}

function normalizeAccount(r: Account): Account {
  return {
    id: toStr(r.id), user: toStr(r.user), name: toStr(r.name), type: toStr(r.type, 'checking'),
    account_type: toStr(r.account_type), parent_account: toStr(r.parent_account),
    icon: toStr(r.icon), include_in_net_worth: toBool(r.include_in_net_worth, true),
    sort_order: toInt(r.sort_order, 0), initial_balance: toInt(r.initial_balance, 0),
    currency: toStr(r.currency, 'EUR'), color: toStr(r.color, '#0066FF'),
    archived: toBool(r.archived, false), created: toStr(r.created), updated: toStr(r.updated),
  };
}

function normalizeCategory(r: Category): Category {
  const catType = r.type === 'income' || r.type === 'both' ? r.type : 'expense';
  return {
    id: toStr(r.id), user: toStr(r.user), name: toStr(r.name), type: catType,
    icon: toStr(r.icon, 'tag'), color: toStr(r.color, '#0066FF'), parent: toStr(r.parent),
    sort_order: toInt(r.sort_order, 0), archived: toBool(r.archived, false),
    created: toStr(r.created), updated: toStr(r.updated),
  };
}

function normalizeBudget(r: Budget): Budget {
  return {
    id: toStr(r.id), user: toStr(r.user), name: toStr(r.name), icon: toStr(r.icon),
    color: toStr(r.color), scope_type: r.scope_type ?? 'single_category',
    category: toStr(r.category), category_ids: toStrList(r.category_ids),
    expense_type: toStr(r.expense_type), amount_limit: toInt(r.amount_limit, 0),
    period: r.period ?? 'monthly', start_date: toStr(r.start_date), end_date: toStr(r.end_date),
    rollover_unused: toBool(r.rollover_unused, false), sort_order: toInt(r.sort_order, 0),
    archived: toBool(r.archived, false), created: toStr(r.created), updated: toStr(r.updated),
  };
}

function normalizeRecurringRule(r: RecurringRule): RecurringRule {
  return {
    id: toStr(r.id), user: toStr(r.user), account: toStr(r.account), category: toStr(r.category),
    expense_type: toStr(r.expense_type), name: toStr(r.name), kind: r.kind, type: r.type,
    original_amount: toInt(r.original_amount, 0), original_currency: r.original_currency ?? 'EUR',
    exchange_rate_micros: toInt(r.exchange_rate_micros, 1_000_000), frequency: r.frequency,
    billing_day: toInt(r.billing_day, 1), next_run_date: toStr(r.next_run_date),
    active: toBool(r.active, true), auto_post: toBool(r.auto_post, true),
    note: toStr(r.note), created: toStr(r.created), updated: toStr(r.updated),
  };
}

function normalizeTransaction(r: Transaction): Transaction {
  return {
    id: toStr(r.id), user: toStr(r.user), account: toStr(r.account), to_account: toStr(r.to_account),
    category: toStr(r.category), type: r.type, expense_type: toStr(r.expense_type),
    tags: toStrList(r.tags), amount: toInt(r.amount, 0), date: toStr(r.date),
    note: toStr(r.note), receipt: toStr(r.receipt), recurring_rule: toStr(r.recurring_rule),
    occurrence_date: toStr(r.occurrence_date),
    foreign_amount_cents: toInt(r.foreign_amount_cents, 0),
    foreign_currency: toStr(r.foreign_currency), deleted_at: toStr(r.deleted_at),
    created: toStr(r.created), updated: toStr(r.updated),
  };
}

function normalizeReceipt(r: BackupReceiptAttachment): BackupReceiptAttachment {
  return {
    transaction_id: toStr(r.transaction_id), file_name: toStr(r.file_name, 'ricevuta.jpg'),
    mime_type: toStr(r.mime_type, 'image/jpeg'), size_bytes: toInt(r.size_bytes, 0),
    sha256: toStr(r.sha256).toLowerCase(), data_base64: toStr(r.data_base64),
  };
}

export function canonicalizeWorkspaceData(raw: PortableWorkspaceData): PortableWorkspaceData {
  return {
    account_types: raw.account_types.map(normalizeAccountType).sort(byId),
    transaction_types: raw.transaction_types.map(normalizeTransactionType).sort(byId),
    accounts: raw.accounts.map(normalizeAccount).sort(byId),
    categories: raw.categories.map(normalizeCategory).sort(byId),
    budgets: raw.budgets.map(normalizeBudget).sort(byId),
    recurring_rules: raw.recurring_rules.map(normalizeRecurringRule).sort(byId),
    transactions: raw.transactions.map(normalizeTransaction).sort(byId),
    receipts: raw.receipts.map(normalizeReceipt).sort((a, b) => a.transaction_id.localeCompare(b.transaction_id)),
  };
}

export function computeBackupEntityCounts(data: PortableWorkspaceData): BackupEntityCounts {
  const rootAccounts = data.accounts.filter((a) => !a.parent_account).length;
  return {
    account_types: data.account_types.length,
    transaction_types: data.transaction_types.length,
    accounts: rootAccounts,
    sub_accounts: data.accounts.length - rootAccounts,
    categories: data.categories.length,
    budgets: data.budgets.length,
    recurring_rules: data.recurring_rules.length,
    transactions: data.transactions.length,
    receipts: data.receipts.length,
  };
}

const REQUIRED_KEYS: ReadonlyArray<keyof PortableWorkspaceData> = [
  'account_types', 'transaction_types', 'accounts', 'categories',
  'budgets', 'recurring_rules', 'transactions', 'receipts',
];

export function validatePortableWorkspaceData(candidate: unknown): {
  valid: boolean;
  errors: string[];
  warnings: string[];
  data?: PortableWorkspaceData;
  counts?: BackupEntityCounts;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!candidate || typeof candidate !== 'object') {
    return { valid: false, errors: ['Payload dati del backup non valido.'], warnings };
  }

  const rawObj = candidate as Record<string, unknown>;
  for (const key of REQUIRED_KEYS) {
    if (!Array.isArray(rawObj[key])) {
      errors.push(`Sezione "${key}" mancante o non valida nel file di backup.`);
    }
  }
  if (errors.length > 0) return { valid: false, errors, warnings };

  const data = canonicalizeWorkspaceData(rawObj as unknown as PortableWorkspaceData);
  const checkIds = (list: ReadonlyArray<{ id: string }>, label: string): Set<string> => {
    const ids = new Set<string>();
    for (const item of list) {
      if (!item.id) errors.push(`Record in "${label}" privo di identificativo ID.`);
      else if (ids.has(item.id)) errors.push(`ID duplicato "${item.id}" in "${label}".`);
      else ids.add(item.id);
    }
    return ids;
  };

  const accTypeIds = checkIds(data.account_types, 'account_types');
  const txTypeIds = checkIds(data.transaction_types, 'transaction_types');
  const accountIds = checkIds(data.accounts, 'accounts');
  const categoryIds = checkIds(data.categories, 'categories');
  checkIds(data.budgets, 'budgets');
  const ruleIds = checkIds(data.recurring_rules, 'recurring_rules');
  const txIds = checkIds(data.transactions, 'transactions');

  const accountById = new Map(data.accounts.map((a) => [a.id, a]));
  for (const acc of data.accounts) {
    if (!Number.isSafeInteger(acc.initial_balance)) {
      errors.push(`Saldo iniziale non intero sul conto "${acc.name || acc.id}".`);
    }
    if (acc.parent_account) {
      const parent = accountById.get(acc.parent_account);
      if (!parent || acc.parent_account === acc.id) {
        errors.push(`Sottoconto "${acc.name || acc.id}" punta a un conto padre inesistente.`);
      } else if (parent.parent_account) {
        errors.push(`Gerarchia multi-livello non consentita per il sottoconto "${acc.name || acc.id}".`);
      }
    }
    if (acc.account_type && !accTypeIds.has(acc.account_type)) {
      warnings.push(`Tipo conto "${acc.account_type}" mancante per "${acc.name}": verrà associato via codice.`);
    }
  }

  for (const b of data.budgets) {
    if (!Number.isSafeInteger(b.amount_limit) || b.amount_limit < 1) {
      errors.push(`Limite budget non valido su "${b.name || b.id}".`);
    }
    const scope = b.scope_type || 'single_category';
    if (scope === 'expense_type') {
      if (!b.expense_type || !txTypeIds.has(b.expense_type)) {
        errors.push(`Budget "${b.name || b.id}" riferisce un tipo spesa inesistente.`);
      }
    } else {
      const refs = b.category_ids?.length ? b.category_ids : b.category ? [b.category] : [];
      if (refs.length === 0 || refs.some((cid) => !categoryIds.has(cid))) {
        errors.push(`Budget "${b.name || b.id}" riferisce una o più categorie inesistenti.`);
      }
    }
  }

  for (const rule of data.recurring_rules) {
    if (!Number.isSafeInteger(rule.original_amount) || rule.original_amount < 1) {
      errors.push(`Importo non valido sulla regola ricorrente "${rule.name || rule.id}".`);
    }
    if (!accountIds.has(rule.account)) errors.push(`Ricorrenza "${rule.name || rule.id}" punta a un conto inesistente.`);
    if (!categoryIds.has(rule.category)) errors.push(`Ricorrenza "${rule.name || rule.id}" punta a una categoria inesistente.`);
  }

  let clearedOptionalRefs = 0;
  for (const tx of data.transactions) {
    if (!Number.isSafeInteger(tx.amount) || tx.amount < 1) {
      errors.push(`Importo non valido sul movimento "${tx.id}".`);
    }
    if (!accountIds.has(tx.account)) errors.push(`Movimento "${tx.id}" punta a un conto inesistente.`);
    if (tx.type === 'transfer' && (!tx.to_account || !accountIds.has(tx.to_account))) {
      errors.push(`Giroconto "${tx.id}" privo di conto di destinazione valido.`);
    }
    if (tx.category && !categoryIds.has(tx.category)) clearedOptionalRefs += 1;
    if (tx.recurring_rule && !ruleIds.has(tx.recurring_rule)) clearedOptionalRefs += 1;
    if (tx.expense_type && !txTypeIds.has(tx.expense_type)) clearedOptionalRefs += 1;
  }
  if (clearedOptionalRefs > 0) {
    warnings.push(`${clearedOptionalRefs} riferimenti storici opzionali non presenti verranno scollegati in sicurezza.`);
  }

  for (const rec of data.receipts) {
    if (!txIds.has(rec.transaction_id)) {
      errors.push(`Ricevuta "${rec.file_name}" collegata al movimento inesistente "${rec.transaction_id}".`);
    }
    if (!rec.data_base64 || !rec.sha256) {
      errors.push(`Ricevuta "${rec.file_name}" priva di dati o checksum.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    data: errors.length === 0 ? data : undefined,
    counts: errors.length === 0 ? computeBackupEntityCounts(data) : undefined,
  };
}
