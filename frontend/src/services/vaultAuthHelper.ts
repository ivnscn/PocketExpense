import type { RecordModel } from 'pocketbase';
import {
  createKeyVerifier,
  decryptString,
  deriveNonExtractableKey,
  deriveRecoveryKeyString,
  encryptString,
  generateSaltBase64,
  getActiveExportableMasterKey,
  importRecoveryKeyAsNonExtractable,
  isEncryptedString,
  saveVaultKey,
  verifyKeyWithVerifier,
} from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';

interface UnwrappedMasterKey {
  mek: CryptoKey;
  recoveryKeyStr: string;
}

async function unwrapOrDeriveMasterKey(
  passphrase: string,
  salt: string,
  wrappedKey: string,
): Promise<UnwrappedMasterKey | null> {
  const kek = await deriveNonExtractableKey(passphrase, salt);
  if (wrappedKey && isEncryptedString(wrappedKey)) {
    try {
      const recoveryKeyStr = await decryptString(wrappedKey, kek);
      const mek = await importRecoveryKeyAsNonExtractable(recoveryKeyStr);
      return { mek, recoveryKeyStr };
    } catch {
      return null;
    }
  }
  const recoveryKeyStr = await deriveRecoveryKeyString(passphrase, salt);
  return { mek: kek, recoveryKeyStr };
}

export async function initializeOrVerifyLoginVault(
  record: RecordModel,
  password: string,
): Promise<{ record: RecordModel; unlocked: boolean }> {
  let currentRecord = record;
  let salt = String(record.crypto_salt ?? '').trim();
  let verifier = String(record.e2ee_verifier ?? '').trim();
  let wrappedKey = String(record.vault_wrapped_key ?? '').trim();
  const isOidcAccount = String(record.auth_method ?? '').trim().toLowerCase() === 'oidc';

  if (isOidcAccount && !verifier) {
    return { record: currentRecord, unlocked: false };
  }

  if (!salt) {
    salt = generateSaltBase64();
    const key = await deriveNonExtractableKey(password, salt);
    const recoveryKeyStr = await deriveRecoveryKeyString(password, salt);
    verifier = await createKeyVerifier(key);
    wrappedKey = await encryptString(recoveryKeyStr, key);
    const updatedRecord = await pb.collection('users').update(record.id, {
      crypto_salt: salt,
      e2ee_verifier: verifier,
      vault_wrapped_key: wrappedKey,
      auth_method: String(record.auth_method || 'password'),
    });
    pb.authStore.save(pb.authStore.token, updatedRecord);
    currentRecord = updatedRecord;
    await saveVaultKey(record.id, key, salt, recoveryKeyStr);
    return { record: currentRecord, unlocked: true };
  }

  const derived = await unwrapOrDeriveMasterKey(password, salt, wrappedKey);
  if (!derived) {
    return { record: currentRecord, unlocked: false };
  }

  const ok = await verifyKeyWithVerifier(derived.mek, verifier);
  if (!ok) {
    return { record: currentRecord, unlocked: false };
  }

  const patch: Record<string, string> = {};
  if (!verifier) {
    patch.e2ee_verifier = await createKeyVerifier(derived.mek);
  }
  if (!wrappedKey) {
    patch.vault_wrapped_key = await encryptString(derived.recoveryKeyStr, derived.mek);
  }
  if (Object.keys(patch).length > 0) {
    const updatedRecord = await pb.collection('users').update(record.id, patch);
    pb.authStore.save(pb.authStore.token, updatedRecord);
    currentRecord = updatedRecord;
  }

  await saveVaultKey(currentRecord.id, derived.mek, salt, derived.recoveryKeyStr);
  return { record: currentRecord, unlocked: true };
}

export async function resolveUserVaultMeta(
  currentUser: RecordModel,
  currentSalt: string,
  currentVerifier: string,
): Promise<{ freshRecord: RecordModel | null; salt: string; verifier: string; wrappedKey: string }> {
  let freshRecord: RecordModel | null = null;
  let salt = currentSalt;
  let verifier = currentVerifier;
  let wrappedKey = String(currentUser.vault_wrapped_key ?? '');

  if ((!salt || !verifier || !wrappedKey) && navigator.onLine) {
    try {
      const fresh = await pb.collection('users').getOne(currentUser.id);
      pb.authStore.save(pb.authStore.token, fresh);
      freshRecord = fresh;
      salt = String(fresh.crypto_salt ?? '');
      verifier = String(fresh.e2ee_verifier ?? '');
      wrappedKey = String(fresh.vault_wrapped_key ?? '');
    } catch {
      // Ignore offline errors and use local cached metadata
    }
  }

  if (!salt) {
    const stored = await db.vault_keys.get(currentUser.id);
    salt = stored?.salt ?? '';
  }

  return { freshRecord, salt, verifier, wrappedKey };
}

export async function unlockWithVaultPassphrase(
  currentUser: RecordModel,
  passphrase: string,
  currentSalt: string,
  currentVerifier: string,
  errorMessage: string,
): Promise<{ freshRecord: RecordModel | null; recoveryKeyStr: string; salt: string }> {
  const meta = await resolveUserVaultMeta(currentUser, currentSalt, currentVerifier);
  if (!meta.salt) {
    throw new Error('Sale crittografico non disponibile. Effettua nuovamente il login.');
  }
  const derived = await unwrapOrDeriveMasterKey(passphrase, meta.salt, meta.wrappedKey);
  if (!derived) {
    throw new Error(errorMessage);
  }
  const ok = await verifyKeyWithVerifier(derived.mek, meta.verifier);
  if (!ok) {
    throw new Error(errorMessage);
  }

  let freshRecord = meta.freshRecord;
  if (!meta.wrappedKey && navigator.onLine) {
    try {
      const kek = await deriveNonExtractableKey(passphrase, meta.salt);
      const updated = await pb.collection('users').update(currentUser.id, {
        vault_wrapped_key: await encryptString(derived.recoveryKeyStr, kek),
      });
      pb.authStore.save(pb.authStore.token, updated);
      freshRecord = updated;
    } catch {
      // Best-effort upgrade of vault_wrapped_key
    }
  }

  await saveVaultKey(currentUser.id, derived.mek, meta.salt, derived.recoveryKeyStr);
  return { freshRecord, recoveryKeyStr: derived.recoveryKeyStr, salt: meta.salt };
}

export async function setupOrRotateVaultPassphrase(
  currentUser: RecordModel,
  newPassphrase: string,
): Promise<RecordModel> {
  const hasVerifier = Boolean(String(currentUser.e2ee_verifier ?? '').trim());
  const existingMasterKey = await getActiveExportableMasterKey(currentUser.id);

  if (hasVerifier) {
    if (!existingMasterKey) {
      throw new Error(
        'Chiave master non presente in cache locale. Conferma la passphrase attuale per aggiornare il vault.',
      );
    }
    const newSalt = generateSaltBase64();
    const newKek = await deriveNonExtractableKey(newPassphrase, newSalt);
    const newWrappedKey = await encryptString(existingMasterKey, newKek);
    const mek = await importRecoveryKeyAsNonExtractable(existingMasterKey);
    const verifier = String(currentUser.e2ee_verifier || '') || (await createKeyVerifier(mek));

    const updated = await pb.collection('users').update(currentUser.id, {
      crypto_salt: newSalt,
      vault_wrapped_key: newWrappedKey,
      e2ee_verifier: verifier,
    });
    pb.authStore.save(pb.authStore.token, updated);
    await saveVaultKey(updated.id, mek, newSalt, existingMasterKey);
    return updated;
  }

  const salt = String(currentUser.crypto_salt ?? '').trim() || generateSaltBase64();
  const mek = await deriveNonExtractableKey(newPassphrase, salt);
  const recoveryKeyStr = await deriveRecoveryKeyString(newPassphrase, salt);
  const verifier = await createKeyVerifier(mek);
  const wrappedKey = await encryptString(recoveryKeyStr, mek);

  const updated = await pb.collection('users').update(currentUser.id, {
    crypto_salt: salt,
    e2ee_verifier: verifier,
    vault_wrapped_key: wrappedKey,
  });
  pb.authStore.save(pb.authStore.token, updated);
  await saveVaultKey(updated.id, mek, salt, recoveryKeyStr);
  return updated;
}
