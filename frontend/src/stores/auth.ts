import { defineStore } from 'pinia';
import { ClientResponseError, type RecordModel } from 'pocketbase';
import { computed, ref } from 'vue';
import {
  clearSessionVaultKey,
  getActiveExportableMasterKey,
  restoreVaultKey,
} from '@/crypto/e2ee';
import { clearUserLocalData } from '@/db/dexie';
import {
  fetchUserAuthMethods,
  refreshCurrentUserRecord,
  registerUserWithVault,
  unlockVaultViaRecoveryKey,
} from '@/services/authSessionHelper';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import {
  initializeOrVerifyLoginVault,
  setupOrRotateVaultPassphrase,
  unlockWithVaultPassphrase,
} from '@/services/vaultAuthHelper';
import { useFinanceStore } from '@/stores/finance';
import type { OAuthProviderInfo } from '@/types/models';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<RecordModel | null>(pb.authStore.record);
  const isValid = ref<boolean>(pb.authStore.isValid);
  const isSubmitting = ref<boolean>(false);
  const authError = ref<string | null>(null);
  const isVaultUnlocked = ref<boolean>(false);
  const cryptoSalt = ref<string>(String(pb.authStore.record?.crypto_salt ?? ''));
  const e2eeVerifier = ref<string>(String(pb.authStore.record?.e2ee_verifier ?? ''));
  const oauthProviders = ref<OAuthProviderInfo[]>([]);
  const oauth2Enabled = ref<boolean>(true);
  let initialized = false;

  const isAuthenticated = computed<boolean>(() => isValid.value && user.value !== null);
  const needsVaultSetup = computed<boolean>(
    () => isAuthenticated.value && !isVaultUnlocked.value && !e2eeVerifier.value,
  );
  const authMethod = computed<'oidc' | 'password'>(() =>
    String(user.value?.auth_method ?? '').toLowerCase() === 'oidc' ? 'oidc' : 'password',
  );

  function applyUserRecord(record: RecordModel | null): void {
    user.value = record;
    isValid.value = pb.authStore.isValid;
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

    pb.authStore.onChange((_token, record) => applyUserRecord(record));
    const financeStore = useFinanceStore();
    financeStore.initSyncListener();

    if (pb.authStore.isValid && pb.authStore.record) {
      applyUserRecord(pb.authStore.record);
      if (!pb.authStore.record.e2ee_verifier) {
        const fresh = await refreshCurrentUserRecord(pb.authStore.record.id);
        if (fresh) applyUserRecord(fresh);
      }
      const restored = await restoreVaultKey(pb.authStore.record.id);
      isVaultUnlocked.value = Boolean(restored);
      await financeStore.loadFromDexie();
      if (restored) {
        await syncEngine.startRealtimeSync();
        void syncEngine.syncAll();
      }
    }
  }

  async function loadAuthMethods(): Promise<void> {
    try {
      const res = await fetchUserAuthMethods();
      oauth2Enabled.value = res.oauth2Enabled;
      oauthProviders.value = res.providers;
    } catch {
      oauthProviders.value = [];
    }
  }

  async function login(email: string, password: string): Promise<boolean> {
    isSubmitting.value = true;
    authError.value = null;
    try {
      const authData = await pb.collection('users').authWithPassword(email.trim(), password);
      const vaultRes = await initializeOrVerifyLoginVault(authData.record, password);
      applyUserRecord(vaultRes.record);
      isVaultUnlocked.value = vaultRes.unlocked;
      await useFinanceStore().loadFromDexie();
      if (isVaultUnlocked.value) await syncPostUnlock();
      return true;
    } catch (err) {
      authError.value =
        err instanceof Error ? err.message : 'Credenziali non valide o server irraggiungibile.';
      return false;
    } finally {
      isSubmitting.value = false;
    }
  }

  async function loginWithOAuth2(providerName: string): Promise<boolean> {
    isSubmitting.value = true;
    authError.value = null;
    try {
      const authData = await pb.collection('users').authWithOAuth2({ provider: providerName });
      applyUserRecord(authData.record);
      const restored = await restoreVaultKey(authData.record.id);
      isVaultUnlocked.value = Boolean(restored);
      await useFinanceStore().loadFromDexie();
      if (restored) await syncPostUnlock();
      return true;
    } catch (err) {
      authError.value =
        err instanceof ClientResponseError && err.status === 403
          ? 'Registrazione SSO disabilitata dall’amministratore.'
          : err instanceof Error
            ? err.message
            : 'Autenticazione OIDC/SSO non riuscita.';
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
      const record = await registerUserWithVault(name, email, password, passwordConfirm);
      applyUserRecord(record);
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

  async function unlockVaultWithPassword(passphrase: string): Promise<boolean> {
    if (!user.value) return false;
    await exportRecoveryKey(passphrase, 'Passphrase non corretta per sbloccare il vault E2EE.');
    isVaultUnlocked.value = true;
    await syncPostUnlock();
    return true;
  }

  async function unlockVaultWithRecoveryKey(recoveryKeyStr: string): Promise<boolean> {
    if (!user.value) return false;
    await unlockVaultViaRecoveryKey(
      user.value.id,
      recoveryKeyStr,
      cryptoSalt.value,
      e2eeVerifier.value,
    );
    isVaultUnlocked.value = true;
    await syncPostUnlock();
    return true;
  }

  async function setupOrChangeVaultPassphrase(newPassphrase: string): Promise<void> {
    if (!user.value) throw new Error('Utente non autenticato.');
    const wasUnlocked = isVaultUnlocked.value;
    applyUserRecord(await setupOrRotateVaultPassphrase(user.value, newPassphrase));
    isVaultUnlocked.value = true;
    if (!wasUnlocked) await syncPostUnlock();
  }

  async function hasCachedMasterKey(): Promise<boolean> {
    return Boolean(await getActiveExportableMasterKey(user.value?.id));
  }

  async function exportRecoveryKey(
    passphrase: string,
    errorMsg = 'Passphrase del vault non valida.',
  ): Promise<string> {
    if (!user.value) throw new Error('Utente non autenticato.');
    const res = await unlockWithVaultPassphrase(
      user.value,
      passphrase,
      cryptoSalt.value,
      e2eeVerifier.value,
      errorMsg,
    );
    if (res.freshRecord) applyUserRecord(res.freshRecord);
    return res.recoveryKeyStr;
  }

  async function logout(): Promise<void> {
    await syncEngine.stopRealtimeSync();
    pb.authStore.clear();
    applyUserRecord(null);
    isVaultUnlocked.value = false;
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
    needsVaultSetup,
    authMethod,
    cryptoSalt,
    e2eeVerifier,
    oauthProviders,
    oauth2Enabled,
    init,
    loadAuthMethods,
    login,
    loginWithOAuth2,
    register,
    unlockVaultWithPassword,
    unlockVaultWithRecoveryKey,
    setupOrChangeVaultPassphrase,
    hasCachedMasterKey,
    exportRecoveryKey,
    logout,
  };
});
