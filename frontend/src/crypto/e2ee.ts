export {
  E2EE_CIPHER_PREFIX,
  E2EE_PBKDF2_ITERATIONS,
  clearSessionVaultKey,
  createKeyVerifier,
  decryptString,
  deriveNonExtractableKey,
  deriveRecoveryKeyString,
  encryptString,
  generateSaltBase64,
  getActiveExportableMasterKey,
  getActiveVaultKey,
  importRecoveryKeyAsNonExtractable,
  isEncryptedString,
  restoreVaultKey,
  saveVaultKey,
  setActiveSessionVaultKey,
  verifyKeyWithVerifier,
} from '@/crypto/vaultKey';

export {
  buildServerEncryptionUpgradePayload,
  encryptRecordPayload,
} from '@/crypto/recordCipher';

export { decryptRecordFromServer } from '@/crypto/recordDecipher';
export { decryptReceiptBuffer, encryptReceiptBlob } from '@/crypto/receiptCipher';
