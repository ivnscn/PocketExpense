<script setup lang="ts">
import { ref, watch } from 'vue';
import { Check, Copy, Download, Eye, EyeOff, KeyRound, Lock } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth';

const props = defineProps<{ isOpen: boolean }>();

const authStore = useAuthStore();
const exportPasswordInput = ref('');
const showPassword = ref(false);
const revealedRecoveryKey = ref('');
const copied = ref(false);
const isBusy = ref(false);
const errorMsg = ref<string | null>(null);

watch(
  () => props.isOpen,
  (open) => {
    if (!open) {
      exportPasswordInput.value = '';
      showPassword.value = false;
      revealedRecoveryKey.value = '';
      copied.value = false;
      errorMsg.value = null;
    }
  },
);

async function handleExportRecoveryKey(): Promise<void> {
  if (isBusy.value) return;
  errorMsg.value = null;
  copied.value = false;

  if (!exportPasswordInput.value) {
    errorMsg.value = 'Inserisci la passphrase del vault per derivare la Recovery Key.';
    return;
  }

  isBusy.value = true;
  try {
    revealedRecoveryKey.value = await authStore.exportRecoveryKey(exportPasswordInput.value);
    exportPasswordInput.value = '';
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Verifica password non riuscita.';
  } finally {
    isBusy.value = false;
  }
}

async function copyRecoveryKey(): Promise<void> {
  if (!revealedRecoveryKey.value || typeof navigator === 'undefined' || !navigator.clipboard) return;
  await navigator.clipboard.writeText(revealedRecoveryKey.value);
  copied.value = true;
  setTimeout(() => { copied.value = false; }, 2500);
}

function downloadRecoveryKey(): void {
  if (!revealedRecoveryKey.value) return;
  const email = String(authStore.user?.email ?? 'account');
  const content = [
    'PocketExpense — Zero-Knowledge Recovery Key',
    '==========================================',
    `Account: ${email}`,
    `Generata il: ${new Date().toISOString()}`,
    '',
    'RECOVERY KEY (AES-256-GCM):',
    revealedRecoveryKey.value,
    '',
    'AVVERTENZA:',
    'Conserva questa chiave in un password manager o luogo sicuro offline.',
    'Il server PocketExpense non possiede questa chiave e non può decifrare i tuoi dati.',
    'Senza password originale o Recovery Key, i dati cifrati precedenti non sono recuperabili.',
  ].join('\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pocketexpense-recovery-key.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="space-y-3 pt-1">
    <form v-if="!revealedRecoveryKey" class="space-y-3" @submit.prevent="handleExportRecoveryKey">
      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Conferma Passphrase Vault / Password per esportare la Recovery Key
        </label>
        <div class="relative">
          <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            v-model="exportPasswordInput"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            placeholder="••••••••"
            class="w-full h-11 pl-9 pr-11 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
          />
          <button
            type="button"
            :aria-label="showPassword ? 'Nascondi passphrase' : 'Mostra passphrase'"
            class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            @click="showPassword = !showPassword"
          >
            <EyeOff v-if="showPassword" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
      </div>

      <p v-if="errorMsg" class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]">
        {{ errorMsg }}
      </p>

      <button
        type="submit"
        :disabled="isBusy"
        class="tactile-btn w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <KeyRound class="h-4 w-4" />
        <span>{{ isBusy ? 'Generazione in corso...' : 'Rivela Recovery Key' }}</span>
      </button>
    </form>

    <div v-else class="space-y-3">
      <div class="rounded-2xl p-3.5 bg-[var(--card-surface)] border border-[#0D9488]/35 space-y-2">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[#0D9488]">
          La tua Recovery Key personale
        </div>
        <div class="font-mono text-xs break-all select-all text-[var(--ink-primary)] leading-relaxed">
          {{ revealedRecoveryKey }}
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="tactile-btn h-11 px-3 rounded-xl bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-1.5"
          @click="copyRecoveryKey()"
        >
          <Check v-if="copied" class="h-4 w-4 text-[#0D9488]" />
          <Copy v-else class="h-4 w-4" />
          <span>{{ copied ? 'Copiata!' : 'Copia' }}</span>
        </button>
        <button
          type="button"
          class="tactile-btn h-11 px-3 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          @click="downloadRecoveryKey()"
        >
          <Download class="h-4 w-4" />
          <span>Scarica .txt</span>
        </button>
      </div>
    </div>
  </div>
</template>
