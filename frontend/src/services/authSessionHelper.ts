import type { RecordModel } from 'pocketbase';
import {
  createKeyVerifier,
  deriveNonExtractableKey,
  deriveRecoveryKeyString,
  encryptString,
  generateSaltBase64,
  importRecoveryKeyAsNonExtractable,
  saveVaultKey,
  verifyKeyWithVerifier,
} from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import type { OAuthProviderInfo } from '@/types/models';

export async function fetchUserAuthMethods(): Promise<{
  oauth2Enabled: boolean;
  providers: OAuthProviderInfo[];
}> {
  const methods = await pb.collection('users').listAuthMethods();
  const rawOauth = (
    methods as { oauth2?: { enabled?: boolean; providers?: OAuthProviderInfo[] } }
  )?.oauth2;
  const providers = Array.isArray(rawOauth?.providers) ? rawOauth.providers : [];
  return {
    oauth2Enabled: rawOauth?.enabled !== false,
    providers: providers.map((p) => ({
      name: String(p.name || ''),
      displayName: String(p.displayName || p.name || 'SSO'),
    })),
  };
}

export async function refreshCurrentUserRecord(userId: string): Promise<RecordModel | null> {
  if (!navigator.onLine) return null;
  try {
    const fresh = await pb.collection('users').getOne(userId);
    pb.authStore.save(pb.authStore.token, fresh);
    return fresh;
  } catch {
    return null;
  }
}

export async function registerUserWithVault(
  name: string,
  email: string,
  password: string,
  passwordConfirm: string,
): Promise<RecordModel> {
  const salt = generateSaltBase64();
  const key = await deriveNonExtractableKey(password, salt);
  const recoveryKeyStr = await deriveRecoveryKeyString(password, salt);
  const verifier = await createKeyVerifier(key);
  const wrappedKey = await encryptString(recoveryKeyStr, key);

  await pb.collection('users').create({
    name: name.trim(),
    email: email.trim(),
    password,
    passwordConfirm,
    crypto_salt: salt,
    e2ee_verifier: verifier,
    vault_wrapped_key: wrappedKey,
    auth_method: 'password',
  });

  const authData = await pb.collection('users').authWithPassword(email.trim(), password);
  await saveVaultKey(authData.record.id, key, salt, recoveryKeyStr);
  return authData.record;
}

export async function unlockVaultViaRecoveryKey(
  userId: string,
  recoveryKeyStr: string,
  cryptoSalt: string,
  e2eeVerifier: string,
): Promise<void> {
  const cleanKey = recoveryKeyStr.trim().toUpperCase();
  const key = await importRecoveryKeyAsNonExtractable(cleanKey);
  if (e2eeVerifier && !(await verifyKeyWithVerifier(key, e2eeVerifier))) {
    throw new Error('Recovery Key non corrispondente a questo account.');
  }

  const salt = cryptoSalt || (await db.vault_keys.get(userId))?.salt || '';
  await saveVaultKey(userId, key, salt, cleanKey.startsWith('PKEX-') ? cleanKey : undefined);
}
