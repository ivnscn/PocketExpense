<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { Check, Eye, EyeOff, KeyRound, Lock, LogOut } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth';

const props = defineProps<{ mode: 'setup' | 'unlock' | 'rotate' }>();
const emit = defineEmits<{ (e: 'success'): void }>();

const authStore = useAuthStore();
const tab = ref<'passphrase' | 'recovery'>('passphrase');
const currentPassphrase = ref('');
const passphrase = ref('');
const passphraseConfirm = ref('');
const recoveryKey = ref('');

const showCurrent = ref(false);
const showPassphrase = ref(false);
const showConfirm = ref(false);
const showRecovery = ref(false);
const needsCurrentConfirm = ref(false);
const isBusy = ref(false);
const errorMsg = ref<string | null>(null);
const successMsg = ref<string | null>(null);

async function syncCachedState(): Promise<void> {
  needsCurrentConfirm.value = props.mode === 'rotate' ? !(await authStore.hasCachedMasterKey()) : false;
}

function resetFields(): void {
  currentPassphrase.value = '';
  passphrase.value = '';
  passphraseConfirm.value = '';
  recoveryKey.value = '';
  errorMsg.value = null;
}

onMounted(() => void syncCachedState());
watch(
  () => props.mode,
  () => {
    resetFields();
    successMsg.value = null;
    tab.value = 'passphrase';
    void syncCachedState();
  },
);

async function handleSubmit(): Promise<void> {
  if (isBusy.value) return;
  errorMsg.value = null;
  successMsg.value = null;
  isBusy.value = true;

  try {
    if (props.mode === 'rotate') {
      if (needsCurrentConfirm.value) {
        if (!currentPassphrase.value) {
          errorMsg.value = 'Inserisci la passphrase attuale per autorizzare la rotazione.';
          return;
        }
        await authStore.exportRecoveryKey(currentPassphrase.value);
      }
      if (passphrase.value.length < 8) {
        errorMsg.value = 'La nuova passphrase deve avere almeno 8 caratteri.';
        return;
      }
      if (passphrase.value !== passphraseConfirm.value) {
        errorMsg.value = 'Le passphrase non corrispondono.';
        return;
      }
      await authStore.setupOrChangeVaultPassphrase(passphrase.value);
      resetFields();
      needsCurrentConfirm.value = false;
      successMsg.value = 'Passphrase Vault aggiornata. I dati cifrati restano intatti.';
      emit('success');
      return;
    }

    if (tab.value === 'recovery') {
      if (!recoveryKey.value.trim()) {
        errorMsg.value = 'Inserisci la tua Recovery Key (PKEX-...).';
        return;
      }
      await authStore.unlockVaultWithRecoveryKey(recoveryKey.value);
      resetFields();
      emit('success');
      return;
    }

    if (props.mode === 'setup') {
      if (passphrase.value.length < 8) {
        errorMsg.value = 'La passphrase del vault deve avere almeno 8 caratteri.';
        return;
      }
      if (passphrase.value !== passphraseConfirm.value) {
        errorMsg.value = 'Le passphrase non corrispondono.';
        return;
      }
      await authStore.setupOrChangeVaultPassphrase(passphrase.value);
      resetFields();
      emit('success');
      return;
    }

    if (!passphrase.value) {
      errorMsg.value = 'Inserisci la passphrase del tuo vault.';
      return;
    }
    await authStore.unlockVaultWithPassword(passphrase.value);
    resetFields();
    emit('success');
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Operazione sul vault non riuscita.';
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <form class="space-y-3" @submit.prevent="handleSubmit">
    <div v-if="mode !== 'rotate'" class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--surface-subtle)]">
      <button type="button" class="h-9 rounded-lg text-xs font-semibold transition-colors" :class="tab === 'passphrase' ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs' : 'text-[var(--ink-muted)]'" @click="tab = 'passphrase'; errorMsg = null">
        {{ mode === 'setup' ? 'Nuova Passphrase' : 'Passphrase Vault' }}
      </button>
      <button type="button" class="h-9 rounded-lg text-xs font-semibold transition-colors" :class="tab === 'recovery' ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs' : 'text-[var(--ink-muted)]'" @click="tab = 'recovery'; errorMsg = null">
        {{ mode === 'setup' ? 'Ripristina Key' : 'Recovery Key' }}
      </button>
    </div>

    <div v-if="mode === 'rotate' && needsCurrentConfirm">
      <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Passphrase Vault Attuale</label>
      <div class="relative">
        <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
        <input v-model="currentPassphrase" :type="showCurrent ? 'text' : 'password'" autocomplete="current-password" placeholder="••••••••" class="w-full h-11 pl-9 pr-11 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]" />
        <button type="button" :aria-label="showCurrent ? 'Nascondi passphrase attuale' : 'Mostra passphrase attuale'" class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]" @click="showCurrent = !showCurrent">
          <EyeOff v-if="showCurrent" class="h-4 w-4" />
          <Eye v-else class="h-4 w-4" />
        </button>
      </div>
    </div>

    <template v-if="mode === 'rotate' || tab === 'passphrase'">
      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          {{ mode === 'unlock' ? 'Passphrase per decifrare il vault' : mode === 'rotate' ? 'Nuova Passphrase Vault (min. 8 caratteri)' : 'Passphrase Vault E2EE (min. 8 caratteri)' }}
        </label>
        <div class="relative">
          <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input v-model="passphrase" :type="showPassphrase ? 'text' : 'password'" :autocomplete="mode === 'unlock' ? 'current-password' : 'new-password'" placeholder="••••••••" class="w-full h-11 pl-9 pr-11 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]" />
          <button type="button" :aria-label="showPassphrase ? 'Nascondi passphrase' : 'Mostra passphrase'" class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]" @click="showPassphrase = !showPassphrase">
            <EyeOff v-if="showPassphrase" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div v-if="mode === 'setup' || mode === 'rotate'">
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Conferma Passphrase Vault</label>
        <div class="relative">
          <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input v-model="passphraseConfirm" :type="showConfirm ? 'text' : 'password'" autocomplete="new-password" placeholder="••••••••" class="w-full h-11 pl-9 pr-11 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]" />
          <button type="button" :aria-label="showConfirm ? 'Nascondi conferma passphrase' : 'Mostra conferma passphrase'" class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]" @click="showConfirm = !showConfirm">
            <EyeOff v-if="showConfirm" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
      </div>
    </template>

    <div v-else>
      <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Recovery Key (PKEX-...)</label>
      <div class="relative">
        <KeyRound class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
        <input v-model="recoveryKey" :type="showRecovery ? 'text' : 'password'" placeholder="PKEX-XXXX-XXXX-XXXX-..." class="w-full h-11 pl-9 pr-11 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-mono text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]" />
        <button type="button" :aria-label="showRecovery ? 'Nascondi Recovery Key' : 'Mostra Recovery Key'" class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]" @click="showRecovery = !showRecovery">
          <EyeOff v-if="showRecovery" class="h-4 w-4" />
          <Eye v-else class="h-4 w-4" />
        </button>
      </div>
    </div>

    <p v-if="errorMsg" class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]">{{ errorMsg }}</p>
    <p v-if="successMsg" class="rounded-xl px-3 py-2 text-xs font-medium bg-[#0D9488]/12 text-[#0D9488] flex items-center gap-1.5">
      <Check class="h-3.5 w-3.5 shrink-0" />
      <span>{{ successMsg }}</span>
    </p>

    <div class="flex items-center gap-2 pt-1">
      <button v-if="mode !== 'rotate'" type="button" class="tactile-btn h-11 px-4 rounded-xl bg-[var(--surface-subtle)] text-xs font-semibold text-[#E11D48] inline-flex items-center gap-1.5" @click="authStore.logout()">
        <LogOut class="h-4 w-4" />
        <span>Esci</span>
      </button>
      <button type="submit" :disabled="isBusy" class="tactile-btn flex-1 h-11 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold disabled:opacity-50">
        {{ isBusy ? 'Derivazione chiave...' : mode === 'rotate' ? 'Aggiorna Passphrase Vault' : mode === 'setup' && tab === 'passphrase' ? 'Inizializza & Sblocca Vault' : 'Sblocca Vault' }}
      </button>
    </div>
  </form>
</template>
