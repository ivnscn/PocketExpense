<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const authStore = useAuthStore();
const uiStore = useUiStore();

const unlockMode = ref<'password' | 'recovery'>('password');
const passwordInput = ref('');
const recoveryInput = ref('');
const exportPasswordInput = ref('');
const revealedRecoveryKey = ref('');
const copied = ref(false);
const isBusy = ref(false);
const errorMsg = ref<string | null>(null);

const needsUnlock = computed(
  () => authStore.isAuthenticated && !authStore.isVaultUnlocked,
);

const isOpen = computed(
  () => uiStore.isSecurityVaultModalOpen || needsUnlock.value,
);

function resetLocalState(): void {
  passwordInput.value = '';
  recoveryInput.value = '';
  exportPasswordInput.value = '';
  revealedRecoveryKey.value = '';
  copied.value = false;
  errorMsg.value = null;
}

watch(
  () => isOpen.value,
  (open) => {
    if (!open) {
      resetLocalState();
    } else {
      errorMsg.value = null;
      unlockMode.value = 'password';
    }
  },
);

function closeIfAllowed(): void {
  if (needsUnlock.value) return;
  uiStore.closeSecurityVaultModal();
}

async function handleUnlock(): Promise<void> {
  if (isBusy.value) return;
  errorMsg.value = null;
  isBusy.value = true;

  try {
    if (unlockMode.value === 'password') {
      if (!passwordInput.value) {
        errorMsg.value = 'Inserisci la password del tuo account.';
        return;
      }
      await authStore.unlockVaultWithPassword(passwordInput.value);
    } else {
      if (!recoveryInput.value.trim()) {
        errorMsg.value = 'Inserisci la tua Recovery Key (PKEX-...).';
        return;
      }
      await authStore.unlockVaultWithRecoveryKey(recoveryInput.value);
    }
    resetLocalState();
    uiStore.closeSecurityVaultModal();
  } catch (err) {
    errorMsg.value =
      err instanceof Error ? err.message : 'Impossibile sbloccare il vault E2EE.';
  } finally {
    isBusy.value = false;
  }
}

async function handleExportRecoveryKey(): Promise<void> {
  if (isBusy.value) return;
  errorMsg.value = null;
  copied.value = false;

  if (!exportPasswordInput.value) {
    errorMsg.value = 'Inserisci la tua password per derivare la Recovery Key.';
    return;
  }

  isBusy.value = true;
  try {
    revealedRecoveryKey.value = await authStore.exportRecoveryKey(exportPasswordInput.value);
    exportPasswordInput.value = '';
  } catch (err) {
    errorMsg.value =
      err instanceof Error ? err.message : 'Verifica password non riuscita.';
  } finally {
    isBusy.value = false;
  }
}

async function copyRecoveryKey(): Promise<void> {
  if (!revealedRecoveryKey.value || typeof navigator === 'undefined' || !navigator.clipboard) {
    return;
  }
  await navigator.clipboard.writeText(revealedRecoveryKey.value);
  copied.value = true;
  setTimeout(() => {
    copied.value = false;
  }, 2500);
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
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-xs"
      @click.self="closeIfAllowed()"
    >
      <div
        class="w-full md:max-w-[480px] max-h-[92dvh] overflow-y-auto liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
      >
        <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/30 md:hidden -mt-2 mb-1" />

        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
              :class="
                authStore.isVaultUnlocked
                  ? 'bg-[#0D9488]/12 text-[#0D9488]'
                  : 'bg-[#D97706]/15 text-[#D97706]'
              "
            >
              <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-5 w-5" />
              <ShieldAlert v-else class="h-5 w-5" />
            </div>
            <div class="min-w-0">
              <h3 class="text-base font-semibold text-[var(--ink-primary)] truncate">
                {{
                  needsUnlock
                    ? 'Sblocca Vault Zero-Knowledge'
                    : 'Sicurezza & Crittografia E2EE'
                }}
              </h3>
              <p class="text-xs font-medium text-[var(--ink-muted)]">
                {{
                  authStore.isVaultUnlocked
                    ? 'Chiave attiva e non estraibile in IndexedDB'
                    : 'Inserisci password o Recovery Key per decifrare'
                }}
              </p>
            </div>
          </div>

          <button
            v-if="!needsUnlock"
            type="button"
            aria-label="Chiudi"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
            @click="closeIfAllowed()"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Status Specs -->
        <div class="rounded-2xl p-3.5 bg-[var(--card-surface)] border border-[var(--card-border)] space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="text-[var(--ink-muted)]">Stato Vault</span>
            <span
              class="px-2 py-0.5 rounded-full font-semibold"
              :class="
                authStore.isVaultUnlocked
                  ? 'bg-[#0D9488]/12 text-[#0D9488]'
                  : 'bg-[#D97706]/15 text-[#D97706]'
              "
            >
              {{ authStore.isVaultUnlocked ? 'Cifrato & Sbloccato' : 'Bloccato' }}
            </span>
          </div>
          <div class="flex items-center justify-between text-xs">
            <span class="text-[var(--ink-muted)]">Cifrario</span>
            <span class="font-medium text-[var(--ink-primary)] tabular-nums">
              AES-GCM 256-bit
            </span>
          </div>
          <div class="flex items-center justify-between text-xs">
            <span class="text-[var(--ink-muted)]">Derivazione Chiave</span>
            <span class="font-medium text-[var(--ink-primary)] tabular-nums">
              PBKDF2 SHA-256 · 600.000 iterazioni
            </span>
          </div>
          <div class="flex items-center justify-between text-xs">
            <span class="text-[var(--ink-muted)]">Protezione Browser</span>
            <span class="font-medium text-[var(--ink-primary)]">
              CryptoKey non estraibile
            </span>
          </div>
        </div>

        <!-- Zero-Knowledge Warning Banner -->
        <div
          class="rounded-2xl p-3.5 bg-[#D97706]/10 border border-[#D97706]/25 flex items-start gap-2.5 text-xs text-[var(--ink-primary)]"
        >
          <AlertTriangle class="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
          <p class="leading-relaxed">
            <strong class="font-semibold">Crittografia Zero-Knowledge:</strong>
            importi, note, nomi di conti/categorie e ricevute sono cifrati sul tuo dispositivo.
            Il server non riceve mai la chiave.
            <strong class="font-semibold">
              Se reimposti la password senza aver esportato la Recovery Key, i record cifrati precedenti non saranno più recuperabili.
            </strong>
          </p>
        </div>

        <!-- Unlock Vault Flow when locked -->
        <form v-if="needsUnlock" class="space-y-3" @submit.prevent="handleUnlock">
          <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--surface-subtle)]">
            <button
              type="button"
              class="h-9 rounded-lg text-xs font-semibold transition-colors"
              :class="
                unlockMode === 'password'
                  ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              "
              @click="unlockMode = 'password'; errorMsg = null"
            >
              Password E2EE
            </button>
            <button
              type="button"
              class="h-9 rounded-lg text-xs font-semibold transition-colors"
              :class="
                unlockMode === 'recovery'
                  ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              "
              @click="unlockMode = 'recovery'; errorMsg = null"
            >
              Recovery Key
            </button>
          </div>

          <div v-if="unlockMode === 'password'">
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
              Password per decifrare il vault
            </label>
            <div class="relative">
              <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                v-model="passwordInput"
                type="password"
                autocomplete="current-password"
                placeholder="••••••••"
                class="w-full h-11 pl-9 pr-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div v-else>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
              Recovery Key (PKEX-...)
            </label>
            <div class="relative">
              <KeyRound class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                v-model="recoveryInput"
                type="text"
                placeholder="PKEX-XXXX-XXXX-XXXX-..."
                class="w-full h-11 pl-9 pr-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-mono text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <p
            v-if="errorMsg"
            class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]"
          >
            {{ errorMsg }}
          </p>

          <div class="flex items-center gap-2 pt-1">
            <button
              type="button"
              class="tactile-btn h-11 px-4 rounded-xl bg-[var(--surface-subtle)] text-xs font-semibold text-[#E11D48] inline-flex items-center gap-1.5"
              @click="authStore.logout()"
            >
              <LogOut class="h-4 w-4" />
              <span>Esci</span>
            </button>
            <button
              type="submit"
              :disabled="isBusy"
              class="tactile-btn flex-1 h-11 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold disabled:opacity-50"
            >
              {{ isBusy ? 'Derivazione chiave...' : 'Sblocca Vault' }}
            </button>
          </div>
        </form>

        <!-- Recovery Key Export Flow when unlocked -->
        <div v-else class="space-y-3 pt-1">
          <form v-if="!revealedRecoveryKey" class="space-y-3" @submit.prevent="handleExportRecoveryKey">
            <div>
              <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
                Conferma password per esportare la Recovery Key
              </label>
              <div class="relative">
                <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  v-model="exportPasswordInput"
                  type="password"
                  autocomplete="current-password"
                  placeholder="••••••••"
                  class="w-full h-11 pl-9 pr-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
                />
              </div>
            </div>

            <p
              v-if="errorMsg"
              class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]"
            >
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
      </div>
    </div>
  </Teleport>
</template>
