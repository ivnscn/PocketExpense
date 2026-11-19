import type {
  Account,
  Budget,
  Category,
  CustomAccountType,
  CustomTransactionType,
  RecurringRule,
  Transaction,
} from '@/types/models';

export const BACKUP_FORMAT_ID = 'pocketexpense-portable-backup' as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;
export const BACKUP_KDF_ITERATIONS = 600_000 as const;

export interface BackupReceiptAttachment {
  transaction_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  data_base64: string;
}

export interface PortableWorkspaceData {
  account_types: CustomAccountType[];
  transaction_types: CustomTransactionType[];
  accounts: Account[];
  categories: Category[];
  budgets: Budget[];
  recurring_rules: RecurringRule[];
  transactions: Transaction[];
  receipts: BackupReceiptAttachment[];
}

export interface BackupEntityCounts {
  account_types: number;
  transaction_types: number;
  accounts: number;
  sub_accounts: number;
  categories: number;
  budgets: number;
  recurring_rules: number;
  transactions: number;
  receipts: number;
}

export interface BackupManifest {
  app: 'PocketExpense';
  format: typeof BACKUP_FORMAT_ID;
  schema_version: typeof BACKUP_SCHEMA_VERSION;
  exported_at: string;
  source_user_id: string;
  source_user_email?: string;
  includes_receipts: boolean;
  includes_soft_deleted: boolean;
  counts: BackupEntityCounts;
  integrity_sha256: string;
}

export interface PlaintextBackupArchive {
  app: 'PocketExpense';
  format: typeof BACKUP_FORMAT_ID;
  schema_version: typeof BACKUP_SCHEMA_VERSION;
  encrypted: false;
  manifest: BackupManifest;
  data: PortableWorkspaceData;
}

export interface EncryptedBackupArchive {
  app: 'PocketExpense';
  format: typeof BACKUP_FORMAT_ID;
  schema_version: typeof BACKUP_SCHEMA_VERSION;
  encrypted: true;
  exported_at: string;
  includes_receipts: boolean;
  kdf: {
    algorithm: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt_base64: string;
  };
  cipher: {
    algorithm: 'AES-GCM';
    key_bits: 256;
    iv_base64: string;
  };
  ciphertext_base64: string;
}

export type BackupArchiveFile = PlaintextBackupArchive | EncryptedBackupArchive;

export interface BackupExportOptions {
  mode: 'encrypted' | 'plaintext';
  passphrase?: string;
  includeReceipts: boolean;
  includeSoftDeleted: boolean;
}

export type BackupImportMode = 'merge' | 'replace';

export interface BackupProgressState {
  phase: string;
  current: number;
  total: number;
  label: string;
}

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  manifest?: BackupManifest;
  data?: PortableWorkspaceData;
  counts?: BackupEntityCounts;
}

export interface BackupImportSummary {
  account_types: number;
  transaction_types: number;
  accounts: number;
  sub_accounts: number;
  categories: number;
  budgets: number;
  recurring_rules: number;
  transactions: number;
  receipts: number;
  reused_defaults: number;
  synced_online: boolean;
  pending_outbox: number;
}
