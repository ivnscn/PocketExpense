import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { RecordModel } from 'pocketbase';
import { pb } from '@/services/pocketbase';
import { clearUserLocalData } from '@/db/dexie';
import { syncEngine } from '@/services/syncEngine';
import { useFinanceStore } from '@/stores/finance';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<RecordModel | null>(pb.authStore.record);
  const isValid = ref<boolean>(pb.authStore.isValid);
  const isSubmitting = ref<boolean>(false);
  const authError = ref<string | null>(null);
  let initialized = false;

  const isAuthenticated = computed<boolean>(() => isValid.value && user.value !== null);

  async function init(): Promise<void> {
    if (initialized) return;
    initialized = true;

    pb.authStore.onChange((_token, record) => {
      user.value = record;
      isValid.value = pb.authStore.isValid;
    });

    const financeStore = useFinanceStore();
    financeStore.initSyncListener();

    if (pb.authStore.isValid) {
      await financeStore.loadFromDexie();
      await syncEngine.startRealtimeSync();
      void syncEngine.syncAll();
    }
  }

  async function login(email: string, password: string): Promise<boolean> {
    isSubmitting.value = true;
    authError.value = null;
    try {
      await pb.collection('users').authWithPassword(email.trim(), password);
      user.value = pb.authStore.record;
      isValid.value = pb.authStore.isValid;

      const financeStore = useFinanceStore();
      await financeStore.loadFromDexie();
      await syncEngine.startRealtimeSync();
      await syncEngine.syncAll();
      await financeStore.loadFromDexie();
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
      await pb.collection('users').create({
        name: name.trim(),
        email: email.trim(),
        password,
        passwordConfirm,
      });

      await pb.collection('users').authWithPassword(email.trim(), password);
      user.value = pb.authStore.record;
      isValid.value = pb.authStore.isValid;

      const financeStore = useFinanceStore();
      await syncEngine.startRealtimeSync();
      await syncEngine.syncAll();
      await financeStore.loadFromDexie();
      return true;
    } catch (err) {
      authError.value =
        err instanceof Error ? err.message : 'Registrazione non riuscita. Verifica i dati.';
      return false;
    } finally {
      isSubmitting.value = false;
    }
  }

  async function logout(): Promise<void> {
    await syncEngine.stopRealtimeSync();
    pb.authStore.clear();
    user.value = null;
    isValid.value = false;
    await clearUserLocalData();

    const financeStore = useFinanceStore();
    financeStore.resetState();
  }

  return {
    user,
    isAuthenticated,
    isSubmitting,
    authError,
    init,
    login,
    register,
    logout,
  };
});
