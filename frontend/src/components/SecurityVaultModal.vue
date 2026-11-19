<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  AlertTriangle,
  ArrowRight,
  DatabaseBackup,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-vue-next';
import PersonalAccessTokensPanel from '@/components/modals/PersonalAccessTokensPanel.vue';
import RecoveryKeyExportPanel from '@/components/modals/RecoveryKeyExportPanel.vue';
import VaultSetupUnlockForm from '@/components/modals/VaultSetupUnlockForm.vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const authStore = useAuthStore();
const uiStore = useUiStore();

const activeTab = ref<'vault' | 'recovery' | 'tokens'>('vault');

const needsUnlock = computed(() => authStore.isAuthenticated && !authStore.isVaultUnlocked);
const isOpen = computed(() => uiStore.isSecurityVaultModalOpen || needsUnlock.value);

const headerTitle = computed(() => {
  if (authStore.needsVaultSetup) return 'Configura Vault E2EE';
  if (needsUnlock.value) return 'Sblocca Vault E2EE';
  return 'Sicurezza & Vault E2EE';
});

const headerSubtitle = computed(() => {
  if (authStore.needsVaultSetup) {
    return 'Crea una passphrase locale per cifrare i dati dopo l’accesso SSO';
  }
  if (needsUnlock.value) {
    return 'Inserisci passphrase del vault o Recovery Key per decifrare';
  }
  return 'Chiave attiva e non estraibile in IndexedDB';
});

watch(isOpen, (open) => {
  if (open) {
    activeTab.value = 'vault';
  }
});

function closeIfAllowed(): void {
  if (!needsUnlock.value) {
    uiStore.closeSecurityVaultModal();
  }
}

function openBackupPortal(): void {
  uiStore.closeSecurityVaultModal();
  uiStore.openCustomization('backup_data');
}
</script>

<template>
  <GlassModal
    :open="isOpen"
    max-width-class="md:max-w-[540px]"
    :closeable="!needsUnlock"
    backdrop-class="bg-black/50"
    @close="closeIfAllowed"
  >
    <template #header>
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
            :class="
              authStore.isVaultUnlocked
                ? 'bg-[#0D9488]/12 text-[#0D9488]'
                : authStore.needsVaultSetup
                  ? 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]'
                  : 'bg-[#D97706]/15 text-[#D97706]'
            "
          >
            <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-5 w-5" />
            <ShieldAlert v-else class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <h3 class="text-base font-semibold text-[var(--ink-primary)] leading-tight">
              {{ headerTitle }}
            </h3>
            <p class="text-xs font-medium text-[var(--ink-muted)] leading-snug mt-0.5">
              {{ headerSubtitle }}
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
    </template>

    <div class="rounded-2xl p-3.5 bg-[var(--card-surface)] border border-[var(--card-border)] space-y-2">
      <div class="flex items-center justify-between text-xs gap-2">
        <span class="text-[var(--ink-muted)]">Stato Vault</span>
        <span
          class="px-2 py-0.5 rounded-full font-semibold"
          :class="
            authStore.isVaultUnlocked
              ? 'bg-[#0D9488]/12 text-[#0D9488]'
              : authStore.needsVaultSetup
                ? 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]'
                : 'bg-[#D97706]/15 text-[#D97706]'
          "
        >
          {{
            authStore.isVaultUnlocked
              ? 'Cifrato & Sbloccato'
              : authStore.needsVaultSetup
                ? 'Setup Richiesto'
                : 'Bloccato'
          }}
        </span>
      </div>
      <div class="flex items-center justify-between text-xs gap-2">
        <span class="text-[var(--ink-muted)]">Metodo Identità</span>
        <span class="font-medium text-[var(--ink-primary)]">
          {{ authStore.authMethod === 'oidc' ? 'SSO / OIDC' : 'Email & Password' }}
        </span>
      </div>
      <div class="flex items-center justify-between text-xs gap-2">
        <span class="text-[var(--ink-muted)]">Cifrario</span>
        <span class="font-medium text-[var(--ink-primary)] tabular-nums">AES-GCM 256-bit</span>
      </div>
      <div class="flex items-center justify-between text-xs gap-2">
        <span class="text-[var(--ink-muted)]">Derivazione Chiave</span>
        <span class="font-medium text-[var(--ink-primary)] tabular-nums">PBKDF2 SHA-256 · 600.000 iterazioni</span>
      </div>
    </div>

    <template v-if="needsUnlock">
      <div class="rounded-2xl p-3.5 bg-[#D97706]/10 border border-[#D97706]/25 flex items-start gap-2.5 text-xs text-[var(--ink-primary)]">
        <AlertTriangle class="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
        <p class="leading-relaxed">
          <template v-if="authStore.needsVaultSetup">
            <strong class="font-semibold">Separazione Identità & Crittografia:</strong>
            il tuo provider SSO verifica chi sei, mentre questa passphrase locale deriva la chiave Zero-Knowledge per cifrare conti e movimenti. Il server non la riceve mai.
          </template>
          <template v-else>
            <strong class="font-semibold">Crittografia Zero-Knowledge:</strong>
            importi, note, nomi di conti/categorie e ricevute sono cifrati sul tuo dispositivo. Il server non possiede la chiave di decifratura.
          </template>
        </p>
      </div>

      <VaultSetupUnlockForm
        :mode="authStore.needsVaultSetup ? 'setup' : 'unlock'"
        @success="closeIfAllowed"
      />
    </template>

    <template v-else>
      <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--surface-subtle)]">
        <button
          type="button"
          class="h-9 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap"
          :class="activeTab === 'vault' ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs' : 'text-[var(--ink-muted)]'"
          @click="activeTab = 'vault'"
        >
          Vault
        </button>
        <button
          type="button"
          class="h-9 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap"
          :class="activeTab === 'recovery' ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs' : 'text-[var(--ink-muted)]'"
          @click="activeTab = 'recovery'"
        >
          Recovery Key
        </button>
        <button
          type="button"
          class="h-9 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap"
          :class="activeTab === 'tokens' ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs' : 'text-[var(--ink-muted)]'"
          @click="activeTab = 'tokens'"
        >
          Token &amp; MCP
        </button>
      </div>

      <div v-if="activeTab === 'vault'" class="space-y-3 pt-1">
        <div class="rounded-2xl p-3 bg-[#0066FF]/8 border border-[#0066FF]/20 text-xs text-[var(--ink-primary)] leading-relaxed">
          <strong class="font-semibold">Passphrase Vault Disaccoppiata:</strong>
          puoi aggiornare la passphrase usata per sbloccare il vault (es. dopo cambio password o accesso SSO) senza dover ricifrare i dati esistenti.
        </div>
        <VaultSetupUnlockForm mode="rotate" />
        <button
          type="button"
          class="tactile-btn w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-between gap-3 text-left"
          @click="openBackupPortal()"
        >
          <span class="flex items-center gap-2.5 min-w-0">
            <DatabaseBackup class="h-4 w-4 text-[#0D9488] shrink-0" />
            <span class="min-w-0">
              <span class="block text-xs font-semibold text-[var(--ink-primary)]">Backup &amp; Migrazione Portatile E2EE</span>
              <span class="block text-[11px] text-[var(--ink-muted)] truncate">Esporta o ripristina workspace e ricevute tra istanze</span>
            </span>
          </span>
          <ArrowRight class="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
        </button>
      </div>

      <RecoveryKeyExportPanel v-else-if="activeTab === 'recovery'" :is-open="isOpen && activeTab === 'recovery'" />
      <PersonalAccessTokensPanel v-else :is-open="isOpen && activeTab === 'tokens'" />
    </template>
  </GlassModal>
</template>
