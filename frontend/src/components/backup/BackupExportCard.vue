<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileJson,
  Info,
  Loader2,
  Lock,
  ShieldAlert,
} from 'lucide-vue-next';
import BackupProgressBar from '@/components/backup/BackupProgressBar.vue';
import {
  downloadBackupArchiveFile,
  exportWorkspaceBackup,
} from '@/services/backup/backupExporter';
import { useAuthStore } from '@/stores/auth';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { BackupProgressState } from '@/types/backup';

const authStore = useAuthStore();
const financeStore = useFinanceStore();
const uiStore = useUiStore();

const exportMode = ref<'encrypted' | 'plaintext'>('encrypted');
const passphrase = ref('');
const passphraseConfirm = ref('');
const showPassphrase = ref(false);
const includeReceipts = ref(true);
const includeSoftDeleted = ref(false);

const isExporting = ref(false);
const progress = ref<BackupProgressState | null>(null);
const errorMsg = ref<string | null>(null);
const successMsg = ref<string | null>(null);

const inventory = computed(() => {
  const rootAccounts = financeStore.accounts.filter((a) => !a.parent_account).length;
  const subAccounts = financeStore.accounts.length - rootAccounts;
  const receiptTxs = financeStore.transactions.filter((t) => Boolean(t.receipt)).length;
  return [
    { label: 'Conti', count: rootAccounts },
    { label: 'Sottoconti', count: subAccounts },
    { label: 'Categorie', count: financeStore.categories.length },
    { label: 'Budget', count: financeStore.budgets.length },
    { label: 'Ricorrenti', count: financeStore.recurringRules.length },
    { label: 'Movimenti', count: financeStore.transactions.length },
    { label: 'Ricevute', count: receiptTxs },
  ];
});

const canExport = computed(() => {
  if (!authStore.isVaultUnlocked || isExporting.value) return false;
  if (exportMode.value === 'encrypted') {
    return passphrase.value.trim().length >= 8 && passphrase.value === passphraseConfirm.value;
  }
  return true;
});

async function handleExport(): Promise<void> {
  if (isExporting.value) return;
  errorMsg.value = null;
  successMsg.value = null;

  if (exportMode.value === 'encrypted') {
    if (passphrase.value.trim().length < 8) {
      errorMsg.value = 'Usa una passphrase di almeno 8 caratteri per proteggere il backup.';
      return;
    }
    if (passphrase.value !== passphraseConfirm.value) {
      errorMsg.value = 'Le due passphrase non coincidono.';
      return;
    }
  }

  isExporting.value = true;
  progress.value = { phase: 'start', current: 0, total: 1, label: 'Avvio esportazione...' };

  try {
    const result = await exportWorkspaceBackup(
      {
        mode: exportMode.value,
        passphrase: exportMode.value === 'encrypted' ? passphrase.value : undefined,
        includeReceipts: includeReceipts.value,
        includeSoftDeleted: includeSoftDeleted.value,
      },
      (p) => { progress.value = p; },
    );
    downloadBackupArchiveFile(result.archive, result.filename);
    const receiptInfo = result.manifest.counts.receipts > 0
      ? ` con ${result.manifest.counts.receipts} ricevute`
      : '';
    const skippedInfo = result.skippedReceipts > 0
      ? ` (${result.skippedReceipts} ricevute non scaricate offline)`
      : '';
    successMsg.value = `Esportazione completata: ${result.filename}${receiptInfo}${skippedInfo}.`;
    passphrase.value = '';
    passphraseConfirm.value = '';
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Esportazione non riuscita.';
  } finally {
    isExporting.value = false;
    progress.value = null;
  }
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
    <div class="flex items-center gap-3 min-w-0">
      <div class="h-10 w-10 rounded-2xl bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center shrink-0">
        <Download class="h-5 w-5" />
      </div>
      <div class="min-w-0">
        <h2 class="text-base font-bold text-[var(--ink-primary)] leading-tight">Esporta Workspace</h2>
        <p class="text-xs text-[var(--ink-muted)] mt-0.5">Archivio portatile JSON v1 con checksum SHA-256</p>
      </div>
    </div>

    <div class="flex flex-wrap gap-1.5">
      <span
        v-for="item in inventory"
        :key="item.label"
        class="px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums"
      >
        <strong class="font-semibold text-[var(--ink-primary)]">{{ item.count }}</strong> {{ item.label }}
      </span>
    </div>

    <div
      v-if="!authStore.isVaultUnlocked"
      class="rounded-2xl p-3.5 bg-[#D97706]/10 border border-[#D97706]/25 flex items-center justify-between gap-3 text-xs"
    >
      <div class="flex items-center gap-2 text-[var(--ink-primary)]">
        <ShieldAlert class="h-4 w-4 text-[#D97706] shrink-0" />
        <span>Sblocca il Vault E2EE per decifrare ed esportare il workspace.</span>
      </div>
      <button
        type="button"
        class="tactile-btn h-9 px-3 rounded-xl bg-[#D97706] text-white text-xs font-semibold shrink-0"
        @click="uiStore.openSettings('security')"
      >
        Sblocca
      </button>
    </div>

    <div class="space-y-2">
      <div class="text-xs font-semibold text-[var(--ink-muted)]">Formato di protezione</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          class="tactile-btn min-h-[52px] px-3.5 py-2.5 rounded-2xl border text-left transition-colors"
          :class="exportMode === 'encrypted' ? 'border-[#0066FF] bg-[#0066FF]/8 dark:bg-[#3B82F6]/12' : 'border-[var(--card-border)] bg-[var(--surface-subtle)]/60'"
          @click="exportMode = 'encrypted'; errorMsg = null"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)] whitespace-nowrap">
              <Lock class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
              AES-256-GCM
            </span>
            <span class="px-1.5 py-0.5 rounded-full bg-[#0D9488]/12 text-[#0D9488] text-[10px] font-semibold whitespace-nowrap">Consigliato</span>
          </div>
          <p class="text-[11px] text-[var(--ink-muted)] mt-1">Cifrato, ideale per cloud o disco.</p>
        </button>

        <button
          type="button"
          class="tactile-btn min-h-[52px] px-3.5 py-2.5 rounded-2xl border text-left transition-colors"
          :class="exportMode === 'plaintext' ? 'border-[#0066FF] bg-[#0066FF]/8 dark:bg-[#3B82F6]/12' : 'border-[var(--card-border)] bg-[var(--surface-subtle)]/60'"
          @click="exportMode = 'plaintext'; errorMsg = null"
        >
          <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)] whitespace-nowrap">
            <FileJson class="h-3.5 w-3.5 text-[#D97706] shrink-0" />
            JSON in Chiaro
          </div>
          <p class="text-[11px] text-[var(--ink-muted)] mt-1">Ispezione diretta o migrazione rapida.</p>
        </button>
      </div>
    </div>

    <div v-if="exportMode === 'encrypted'" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
      <div>
        <label for="backup-export-pass" class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Passphrase (min. 8 car.)
        </label>
        <div class="relative">
          <input
            id="backup-export-pass"
            v-model="passphrase"
            :type="showPassphrase ? 'text' : 'password'"
            autocomplete="new-password"
            placeholder="••••••••"
            class="w-full h-11 pl-3.5 pr-10 rounded-xl bg-[var(--surface-subtle)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
          />
          <button
            type="button"
            :aria-label="showPassphrase ? 'Nascondi passphrase' : 'Mostra passphrase'"
            class="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)]"
            @click="showPassphrase = !showPassphrase"
          >
            <EyeOff v-if="showPassphrase" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
      </div>
      <div>
        <label for="backup-export-pass-confirm" class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Conferma passphrase
        </label>
        <input
          id="backup-export-pass-confirm"
          v-model="passphraseConfirm"
          :type="showPassphrase ? 'text' : 'password'"
          autocomplete="new-password"
          placeholder="••••••••"
          class="w-full h-11 px-3.5 rounded-xl bg-[var(--surface-subtle)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
        />
      </div>
    </div>

    <div
      v-else
      class="rounded-2xl p-3 bg-[#D97706]/10 border border-[#D97706]/25 flex items-start gap-2.5 text-xs text-[var(--ink-primary)] leading-relaxed"
    >
      <Info class="h-4 w-4 text-[#D97706] shrink-0 mt-0.5" />
      <span>
        L’archivio in chiaro contiene importi, nomi di conti/categorie, note e ricevute in JSON leggibile.
        Conservalo su supporto fidato ed elimina le copie temporanee dopo la migrazione.
      </span>
    </div>

    <div class="space-y-2 pt-1">
      <label class="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[var(--surface-subtle)]/70 flex items-center justify-between gap-3 cursor-pointer">
        <span class="text-xs font-medium text-[var(--ink-primary)]">Includi ricevute allegate decifrate</span>
        <input v-model="includeReceipts" type="checkbox" class="h-4 w-4 accent-[#0066FF] rounded" />
      </label>
      <label class="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[var(--surface-subtle)]/70 flex items-center justify-between gap-3 cursor-pointer">
        <span class="text-xs font-medium text-[var(--ink-primary)]">Includi movimenti cestinati (soft-delete)</span>
        <input v-model="includeSoftDeleted" type="checkbox" class="h-4 w-4 accent-[#0066FF] rounded" />
      </label>
    </div>

    <BackupProgressBar v-if="isExporting" :progress="progress" color-class="bg-[#0066FF]" />

    <p v-if="errorMsg" class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]">{{ errorMsg }}</p>
    <div v-if="successMsg" class="rounded-xl px-3 py-2.5 text-xs font-medium bg-[#0D9488]/12 text-[#0D9488] flex items-start gap-2">
      <CheckCircle2 class="h-4 w-4 shrink-0 mt-0.5" />
      <span class="break-all">{{ successMsg }}</span>
    </div>

    <button
      type="button"
      :disabled="!canExport"
      class="tactile-btn w-full h-11 rounded-2xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
      @click="handleExport()"
    >
      <Loader2 v-if="isExporting" class="h-4 w-4 animate-spin" />
      <Download v-else class="h-4 w-4" />
      <span>{{ isExporting ? 'Esportazione in corso...' : 'Esporta Backup Portatile' }}</span>
    </button>
  </section>
</template>
