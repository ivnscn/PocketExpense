<script setup lang="ts">
import { computed } from 'vue';
import {
  DatabaseBackup,
  KeyRound,
  LockKeyhole,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-vue-next';
import WorkspaceBackupView from '@/components/backup/WorkspaceBackupView.vue';
import PersonalAccessTokensPanel from '@/components/modals/PersonalAccessTokensPanel.vue';
import RecoveryKeyExportPanel from '@/components/modals/RecoveryKeyExportPanel.vue';
import VaultSetupUnlockForm from '@/components/modals/VaultSetupUnlockForm.vue';
import { useAuthStore } from '@/stores/auth';
import { useUiStore, type SettingsTab } from '@/stores/ui';

const authStore = useAuthStore();
const uiStore = useUiStore();

const needsUnlock = computed(() => authStore.isAuthenticated && !authStore.isVaultUnlocked);

const vaultStatusMeta = computed(() => {
  if (authStore.isVaultUnlocked) {
    return {
      label: 'Cifrato & Sbloccato',
      badgeClass: 'bg-[#0D9488]/12 text-[#0D9488]',
      iconClass: 'bg-[#0D9488]/12 text-[#0D9488]',
    };
  }
  if (authStore.needsVaultSetup) {
    return {
      label: 'Setup Richiesto',
      badgeClass: 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]',
      iconClass: 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]',
    };
  }
  return {
    label: 'Bloccato',
    badgeClass: 'bg-[#D97706]/15 text-[#D97706]',
    iconClass: 'bg-[#D97706]/15 text-[#D97706]',
  };
});

const identityMethodLabel = computed(() =>
  authStore.authMethod === 'oidc' ? 'SSO / OIDC' : 'Email & Password',
);

const TABS = computed<
  ReadonlyArray<{ id: SettingsTab; label: string; shortLabel: string; icon: typeof ShieldCheck }>
>(() => [
  {
    id: 'security',
    label: 'Sicurezza & Vault E2EE',
    shortLabel: 'Sicurezza',
    icon: authStore.isVaultUnlocked ? ShieldCheck : ShieldAlert,
  },
  { id: 'tokens', label: 'Accessi & Token (PAT)', shortLabel: 'Token PAT', icon: KeyRound },
  { id: 'backup', label: 'Backup & Dati', shortLabel: 'Backup', icon: DatabaseBackup },
]);
</script>

<template>
  <div class="space-y-5">
    <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="h-10 w-10 rounded-2xl bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center shrink-0">
            <Settings class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <h1 class="text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
              Impostazioni
            </h1>
            <p class="text-xs text-[var(--ink-muted)] mt-0.5">
              Sicurezza Zero-Knowledge E2EE, token API/MCP e portabilità dati
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span
            class="px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
            :class="vaultStatusMeta.badgeClass"
          >
            <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-3.5 w-3.5 shrink-0" />
            <ShieldAlert v-else class="h-3.5 w-3.5 shrink-0" />
            <span>{{ vaultStatusMeta.label }}</span>
          </span>
          <span class="px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-xs font-medium text-[var(--ink-secondary)]">
            {{ identityMethodLabel }}
          </span>
        </div>
      </div>

      <div class="grid grid-cols-3 md:flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--surface-subtle)]">
        <button
          v-for="tab in TABS"
          :key="tab.id"
          type="button"
          class="tactile-btn md:flex-1 h-10 px-2 md:px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 md:gap-2 transition-colors whitespace-nowrap"
          :class="
            uiStore.settingsTab === tab.id
              ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          "
          @click="uiStore.settingsTab = tab.id"
        >
          <component :is="tab.icon" class="h-3.5 w-3.5 shrink-0" />
          <span class="md:hidden">{{ tab.shortLabel }}</span>
          <span class="hidden md:inline">{{ tab.label }}</span>
        </button>
      </div>
    </section>

    <template v-if="uiStore.settingsTab === 'security'">
      <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div class="flex items-center gap-3 min-w-0">
          <div class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0" :class="vaultStatusMeta.iconClass">
            <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-5 w-5" />
            <ShieldAlert v-else class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <h2 class="text-base font-bold text-[var(--ink-primary)] leading-tight">
              Telemetria Crittografica &amp; Identità
            </h2>
            <p class="text-xs text-[var(--ink-muted)] truncate mt-0.5">
              {{ authStore.user?.email || 'Account attivo' }}
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="rounded-2xl p-3.5 bg-[var(--surface-subtle)]/70 space-y-1">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Stato Vault</div>
            <div>
              <span class="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold" :class="vaultStatusMeta.badgeClass">
                {{ vaultStatusMeta.label }}
              </span>
            </div>
          </div>
          <div class="rounded-2xl p-3.5 bg-[var(--surface-subtle)]/70 space-y-1">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Metodo Identità</div>
            <div class="text-xs font-semibold text-[var(--ink-primary)]">{{ identityMethodLabel }}</div>
          </div>
          <div class="rounded-2xl p-3.5 bg-[var(--surface-subtle)]/70 space-y-1">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Cifrario</div>
            <div class="text-xs font-semibold text-[var(--ink-primary)] tabular-nums">AES-GCM 256-bit</div>
          </div>
          <div class="rounded-2xl p-3.5 bg-[var(--surface-subtle)]/70 space-y-1">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Derivazione Chiave</div>
            <div class="text-xs font-semibold text-[var(--ink-primary)] tabular-nums">PBKDF2 SHA-256 · 600.000</div>
          </div>
        </div>
      </section>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div class="flex items-center gap-3">
            <div class="h-10 w-10 rounded-2xl bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center shrink-0">
              <LockKeyhole class="h-5 w-5" />
            </div>
            <div>
              <h2 class="text-base font-bold text-[var(--ink-primary)] leading-tight">
                {{ needsUnlock ? (authStore.needsVaultSetup ? 'Configura Passphrase Vault' : 'Sblocca Vault E2EE') : 'Passphrase Vault Disaccoppiata' }}
              </h2>
              <p class="text-xs text-[var(--ink-muted)] mt-0.5">
                Aggiorna o gestisci la passphrase locale senza ricifrare i dati esistenti
              </p>
            </div>
          </div>

          <div class="rounded-2xl p-3.5 bg-[#0066FF]/8 border border-[#0066FF]/20 text-xs text-[var(--ink-primary)] leading-relaxed">
            La Master Encryption Key non lascia mai il tuo dispositivo. Puoi ruotare la passphrase del vault in qualsiasi momento
            mantenendo intatti tutti i record cifrati.
          </div>

          <VaultSetupUnlockForm
            :mode="needsUnlock ? (authStore.needsVaultSetup ? 'setup' : 'unlock') : 'rotate'"
          />
        </section>

        <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div class="flex items-center gap-3">
            <div class="h-10 w-10 rounded-2xl bg-[#0D9488]/12 text-[#0D9488] flex items-center justify-center shrink-0">
              <KeyRound class="h-5 w-5" />
            </div>
            <div>
              <h2 class="text-base font-bold text-[var(--ink-primary)] leading-tight">
                Recovery Key Zero-Knowledge
              </h2>
              <p class="text-xs text-[var(--ink-muted)] mt-0.5">
                Chiave di ripristino di emergenza a 256-bit per sbloccare il vault offline
              </p>
            </div>
          </div>

          <div class="rounded-2xl p-3.5 bg-[var(--surface-subtle)]/70 text-xs text-[var(--ink-secondary)] leading-relaxed">
            Conserva la Recovery Key in un password manager o archivio sicuro offline. È l’unico modo per recuperare l’accesso
            ai dati cifrati in caso di smarrimento della passphrase.
          </div>

          <RecoveryKeyExportPanel
            :is-open="uiStore.activeTab === 'settings' && uiStore.settingsTab === 'security'"
          />
        </section>
      </div>
    </template>

    <section v-else-if="uiStore.settingsTab === 'tokens'" class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div class="flex items-center gap-3">
        <div class="h-10 w-10 rounded-2xl bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center shrink-0">
          <KeyRound class="h-5 w-5" />
        </div>
        <div>
          <h2 class="text-base font-bold text-[var(--ink-primary)] leading-tight">
            Accessi &amp; Personal Access Token (PAT)
          </h2>
          <p class="text-xs text-[var(--ink-muted)] mt-0.5">
            Genera token con scope granulare e bundle di credenziali per client MCP e automazioni CLI
          </p>
        </div>
      </div>

      <PersonalAccessTokensPanel
        :is-open="uiStore.activeTab === 'settings' && uiStore.settingsTab === 'tokens'"
      />
    </section>

    <WorkspaceBackupView v-else />
  </div>
</template>
