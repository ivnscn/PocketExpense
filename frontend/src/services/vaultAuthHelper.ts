import type { RecordModel } from 'pocketbase';
import {
  createKeyVerifier,
  deriveNonExtractableKey,
  generateSaltBase64,
  saveVaultKey,
  verifyKeyWithVerifier,
} from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';

export async function initializeOrVerifyLoginVault(
  record: RecordModel,
  password: string,
): Promise<{ record: RecordModel; unlocked: boolean }> {
  let currentRecord = record;
  let salt = String(record.crypto_salt ?? '').trim();
  let verifier = String(record.e2ee_verifier ?? '').trim();

  if (!salt) {
    salt = generateSaltBase64();
    const key = await deriveNonExtractableKey(password, salt);
    verifier = await createKeyVerifier(key);
    const updatedRecord = await pb.collection('users').update(record.id, {
      crypto_salt: salt,
      e2ee_verifier: verifier,
    });
    pb.authStore.save(pb.authStore.token, updatedRecord);
    currentRecord = updatedRecord;
    await saveVaultKey(record.id, key, salt);
    return { record: currentRecord, unlocked: true };
  }

  const key = await deriveNonExtractableKey(password, salt);
  const ok = await verifyKeyWithVerifier(key, verifier);
  if (!ok) {
    return { record: currentRecord, unlocked: false };
  }

  if (!verifier) {
    verifier = await createKeyVerifier(key);
    const updatedRecord = await pb.collection('users').update(record.id, {
      e2ee_verifier: verifier,
    });
    pb.authStore.save(pb.authStore.token, updatedRecord);
    currentRecord = updatedRecord;
  }

  await saveVaultKey(record.id, key, salt);
  return { record: currentRecord, unlocked: true };
}

export async function resolveUserSaltAndVerifier(
  currentUser: RecordModel,
  currentSalt: string,
  currentVerifier: string,
): Promise<{ freshRecord: RecordModel | null; salt: string; verifier: string }> {
  let freshRecord: RecordModel | null = null;
  let salt = currentSalt;
  let verifier = currentVerifier;

  if (!salt && navigator.onLine) {
    try {
      const fresh = await pb.collection('users').getOne(currentUser.id);
      pb.authStore.save(pb.authStore.token, fresh);
      freshRecord = fresh;
      salt = String(fresh.crypto_salt ?? '');
      verifier = String(fresh.e2ee_verifier ?? '');
    } catch {
      // Ignore network errors and try local salt
    }
  }

  if (!salt) {
    const stored = await db.vault_keys.get(currentUser.id);
    salt = stored?.salt ?? '';
  }

  return { freshRecord, salt, verifier };
}

export async function verifyPasswordForVault(
  password: string,
  salt: string,
  verifier: string,
  errorMessage: string,
): Promise<CryptoKey> {
  const key = await deriveNonExtractableKey(password, salt);
  const ok = await verifyKeyWithVerifier(key, verifier);
  if (!ok) {
    throw new Error(errorMessage);
  }
  return key;
}
