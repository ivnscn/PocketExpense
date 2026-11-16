import { defineStore } from 'pinia';
import { ClientResponseError, type RecordModel } from 'pocketbase';
import { computed, ref } from 'vue';
import {
  clearSessionVaultKey,
  createKeyVerifier,
  deriveNonExtractableKey,
  deriveRecoveryKeyString,
  generateSaltBase64,
  importRecoveryKeyAsNonExtractable,
  restoreVaultKey,
  saveVaultKey,
  verifyKeyWithVerifier,
} from '@/crypto/e2ee';
import { clearUserLocalData, db } from '@/db/dexie';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import {
  initializeOrVerifyLoginVault,
  resolveUserSaltAndVerifier,
  verifyPasswordForVault,
} from '@/services/vaultAuthHelper';
import { useFinanceStore } from '@/stores/finance';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<RecordModel | null>(pb.authStore.record);
  const isValid = ref<boolean>(pb.authStore.isValid);
  const isSubmitting = ref<boolean>(false);
  const authError = ref<string | null>(null);
  const isVaultUnlocked = ref<boolean>(false);
  const cryptoSalt = ref<string>(String(pb.authStore.record?.crypto_salt ?? ''));
  const e2eeVerifier = ref<string>(String(pb.authStore.record?.e2ee_verifier ?? ''));
  let initialized = false;

  const isAuthenticated = computed<boolean>(() => isValid.value && user.value !== null);

  function syncUserCryptoMeta(record: RecordModel | null): void {
    cryptoSalt.value = String(record?.crypto_salt ?? '');
    e2eeVerifier.value = String(record?.e2ee_verifier ?? '');
  }

  async function syncPostUnlock(): Promise<void> {
    const financeStore = useFinanceStore();
    await syncEngine.startRealtimeSync();
    await syncEngine.syncAll();
    await financeStore.loadFromDexie();
  }

  async function init(): Promise<void> {
    if (initialized) return;
    initialized = true;

    pb.authStore.onChange((_token, record) => {
      user.value = record;
      isValid.value = pb.authStore.isValid;
      syncUserCryptoMeta(record);
    });

    const financeStore = useFinanceStore();
    financeStore.initSyncListener();

    if (pb.authStore.isValid && pb.authStore.record) {
      syncUserCryptoMeta(pb.authStore.record);
      const restored = await restoreVaultKey(pb.authStore.record.id);
      isVaultUnlocked.value = Boolean(restored);
      await financeStore.loadFromDexie();
      if (restored) {
        await syncEngine.startRealtimeSync();
        void syncEngine.syncAll();
      }
    }
  }

  async function login(email: string, password: string): Promise<boolean> {
    isSubmitting.value = true;
    authError.value = null;
    try {
      const authData = await pb.collection('users').authWithPassword(email.trim(), password);
      user.value = authData.record;
      isValid.value = pb.authStore.isValid;

      const vaultRes = await initializeOrVerifyLoginVault(authData.record, password);
      user.value = vaultRes.record;
      isVaultUnlocked.value = vaultRes.unlocked;
      syncUserCryptoMeta(user.value);

      const financeStore = useFinanceStore();
      await financeStore.loadFromDexie();
      if (isVaultUnlocked.value) {
        await syncPostUnlock();
      }
      return true;
    } catch (err) {
      authError.value =
        err instanceof Error ? err.message : 'Credenziali non valide o server irraggiungibile.';
      return false;
    } finally {
      isSubmitting.value = false;
    }
  }

  async function register(
    name: string,
    email: string,
    password: string,
    passwordConfirm: string,
  ): Promise<boolean> {
    isSubmitting.value = true;
    authError.value = null;
    try {
      const salt = generateSaltBase64();
      const key = await deriveNonExtractableKey(password, salt);
      const verifier = await createKeyVerifier(key);

      await pb.collection('users').create({
        name: name.trim(),
        email: email.trim(),
        password,
        passwordConfirm,
        crypto_salt: salt,
        e2ee_verifier: verifier,
      });

      const authData = await pb.collection('users').authWithPassword(email.trim(), password);
      user.value = authData.record;
      isValid.value = pb.authStore.isValid;
      syncUserCryptoMeta(authData.record);

      await saveVaultKey(authData.record.id, key, salt);
      isVaultUnlocked.value = true;
      await syncPostUnlock();
      return true;
    } catch (err) {
      authError.value =
        err instanceof ClientResponseError && err.status === 403
          ? 'Registrazione pubblica disabilitata dall’amministratore.'
          : err instanceof Error
            ? err.message
            : 'Registrazione non riuscita. Verifica i dati.';
      return false;
    } finally {
      isSubmitting.value = false;
    }
  }

  async function unlockVaultWithPassword(password: string): Promise<boolean> {
    const currentUser = user.value;
    if (!currentUser) return false;

    const resolved = await resolveUserSaltAndVerifier(
      currentUser,
      cryptoSalt.value,
      e2eeVerifier.value,
    );
    if (resolved.freshRecord) {
      user.value = resolved.freshRecord;
      syncUserCryptoMeta(resolved.freshRecord);
    }
    if (!resolved.salt) {
      throw new Error('Sale crittografico non disponibile. Effettua nuovamente il login.');
    }

    const key = await verifyPasswordForVault(
      password,
      resolved.salt,
      resolved.verifier,
      'Password non corretta per sbloccare il vault E2EE.',
    );
    await saveVaultKey(currentUser.id, key, resolved.salt);
    isVaultUnlocked.value = true;
    await syncPostUnlock();
    return true;
  }

  async function unlockVaultWithRecoveryKey(recoveryKeyStr: string): Promise<boolean> {
    const currentUser = user.value;
    if (!currentUser) return false;

    const key = await importRecoveryKeyAsNonExtractable(recoveryKeyStr);
    if (e2eeVerifier.value && !(await verifyKeyWithVerifier(key, e2eeVerifier.value))) {
      throw new Error('Recovery Key non corrispondente a questo account.');
    }

    let salt = cryptoSalt.value;
    if (!salt) {
      salt = (await db.vault_keys.get(currentUser.id))?.salt ?? '';
    }

    await saveVaultKey(currentUser.id, key, salt);
    isVaultUnlocked.value = true;
    await syncPostUnlock();
    return true;
  }

  async function exportRecoveryKey(password: string): Promise<string> {
    const currentUser = user.value;
    if (!currentUser) throw new Error('Utente non autenticato.');

    const salt = cryptoSalt.value || (await db.vault_keys.get(currentUser.id))?.salt || '';
    if (!salt) throw new Error('Salt crittografico non disponibile.');

    await verifyPasswordForVault(password, salt, e2eeVerifier.value, 'Password non valida.');
    return deriveRecoveryKeyString(password, salt);
  }

  async function logout(): Promise<void> {
    await syncEngine.stopRealtimeSync();
    pb.authStore.clear();
    user.value = null;
    isValid.value = false;
    isVaultUnlocked.value = false;
    cryptoSalt.value = '';
    e2eeVerifier.value = '';
    await clearSessionVaultKey();
    await clearUserLocalData();
    useFinanceStore().resetState();
  }

  return {
    user,
    isAuthenticated,
    isSubmitting,
    authError,
    isVaultUnlocked,
    cryptoSalt,
    e2eeVerifier,
    init,
    login,
    register,
    unlockVaultWithPassword,
    unlockVaultWithRecoveryKey,
    exportRecoveryKey,
    logout,
  };
});
