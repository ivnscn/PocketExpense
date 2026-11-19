<script setup lang="ts">
import { ref } from 'vue';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileUp,
  Lock,
  Upload,
} from 'lucide-vue-next';
import BackupImportPreview from '@/components/backup/BackupImportPreview.vue';
import { executeWorkspaceImport } from '@/services/backup/backupImporter';
import {
  parseBackupFileJson,
  verifyAndUnlockBackupArchive,
} from '@/services/backup/backupParser';
import { useAuthStore } from '@/stores/auth';
import { useFinanceStore } from '@/stores/finance';
import type {
  BackupArchiveFile,
  BackupImportMode,
  BackupImportSummary,
  BackupProgressState,
  BackupValidationResult,
} from '@/types/backup';

const authStore = useAuthStore();
const financeStore = useFinanceStore();

const fileInputRef = ref<HTMLInputElement | null>(null);
const selectedFileName = ref('');
const rawArchive = ref<BackupArchiveFile | null>(null);
const isEncryptedArchive = ref(false);
const importPassphrase = ref('');
const showPassphrase = ref(false);

const isVerifying = ref(false);
const validation = ref<BackupValidationResult | null>(null);
const importMode = ref<BackupImportMode>('merge');
const confirmApply = ref(false);
const isImporting = ref(false);
const progress = ref<BackupProgressState | null>(null);
const errorMsg = ref<string | null>(null);
const importSummary = ref<BackupImportSummary | null>(null);

function resetFileState(): void {
  rawArchive.value = null;
  isEncryptedArchive.value = false;
  importPassphrase.value = '';
  validation.value = null;
  confirmApply.value = false;
  errorMsg.value = null;
  importSummary.value = null;
}

async function processSelectedFile(file: File): Promise<void> {
  resetFileState();
  selectedFileName.value = file.name;
  try {
    const text = await file.text();
    const parsed = parseBackupFileJson(text);
    rawArchive.value = parsed.rawArchive;
    isEncryptedArchive.value = parsed.isEncrypted;
    if (!parsed.isEncrypted) await runVerify();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'File backup non leggibile.';
  }
}

function handleFileInput(ev: Event): void {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void processSelectedFile(file);
  input.value = '';
}

function handleDrop(ev: DragEvent): void {
  const file = ev.dataTransfer?.files?.[0];
  if (file) void processSelectedFile(file);
}

async function runVerify(): Promise<void> {
  if (!rawArchive.value || isVerifying.value) return;
  errorMsg.value = null;
  isVerifying.value = true;
  try {
    const res = await verifyAndUnlockBackupArchive(rawArchive.value, importPassphrase.value);
    validation.value = res;
    if (!res.valid) {
      errorMsg.value = res.errors[0] || 'Verifica del backup non riuscita.';
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Decifratura archivio non riuscita.';
  } finally {
    isVerifying.value = false;
  }
}

async function runImport(): Promise<void> {
  if (!validation.value?.valid || !validation.value.data || !confirmApply.value || isImporting.value) return;
  errorMsg.value = null;
  importSummary.value = null;
  isImporting.value = true;
  progress.value = { phase: 'start', current: 0, total: 1, label: 'Preparazione importazione...' };
  try {
    const summary = await executeWorkspaceImport(
      validation.value.data,
      importMode.value,
      (p) => { progress.value = p; },
    );
    await financeStore.loadFromDexie();
    importSummary.value = summary;
    confirmApply.value = false;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Importazione non riuscita.';
  } finally {
    isImporting.value = false;
    progress.value = null;
  }
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
    <div class="flex items-center gap-3 min-w-0">
      <div class="h-10 w-10 rounded-2xl bg-[#0D9488]/12 text-[#0D9488] flex items-center justify-center shrink-0">
        <Upload class="h-5 w-5" />
      </div>
      <div class="min-w-0">
        <h2 class="text-base font-bold text-[var(--ink-primary)] leading-tight">Importa &amp; Ripristina</h2>
        <p class="text-xs text-[var(--ink-muted)] mt-0.5">
          Validazione schema, rimappatura ID e ricifratura con il MEK attivo
        </p>
      </div>
    </div>

    <input
      ref="fileInputRef"
      type="file"
      accept=".json,application/json"
      class="hidden"
      @change="handleFileInput"
    />

    <button
      type="button"
      class="tactile-btn w-full min-h-[84px] px-4 py-4 rounded-2xl border-2 border-dashed border-[var(--card-border)] hover:border-[#0066FF]/50 bg-[var(--surface-subtle)]/50 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
      @click="fileInputRef?.click()"
      @dragover.prevent
      @drop.prevent="handleDrop"
    >
      <FileUp class="h-5 w-5 text-[#0066FF] dark:text-[#3B82F6]" />
      <span class="text-xs font-semibold text-[var(--ink-primary)]">
        {{ selectedFileName || 'Seleziona o trascina un file backup (.json)' }}
      </span>
      <span class="text-[11px] text-[var(--ink-muted)]">
        Supporta archivi cifrati AES-256-GCM e portatili in chiaro
      </span>
    </button>

    <form
      v-if="isEncryptedArchive && !validation?.valid"
      class="rounded-2xl p-3.5 bg-[var(--surface-subtle)]/70 space-y-2.5"
      @submit.prevent="runVerify()"
    >
      <div class="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
        <Lock class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
        <span>Archivio protetto da passphrase</span>
      </div>
      <div class="flex flex-col sm:flex-row gap-2">
        <div class="relative flex-1">
          <input
            v-model="importPassphrase"
            :type="showPassphrase ? 'text' : 'password'"
            autocomplete="current-password"
            placeholder="Passphrase del backup..."
            class="w-full h-11 pl-3.5 pr-10 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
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
        <button
          type="submit"
          :disabled="isVerifying || !importPassphrase"
          class="tactile-btn h-11 px-4 rounded-xl bg-[#0066FF] text-white text-xs font-semibold shrink-0 disabled:opacity-45"
        >
          {{ isVerifying ? 'Verifica...' : 'Sblocca & Verifica' }}
        </button>
      </div>
    </form>

    <BackupImportPreview
      v-if="validation?.valid"
      :validation="validation"
      :import-mode="importMode"
      :confirm-apply="confirmApply"
      :is-vault-unlocked="authStore.isVaultUnlocked"
      :is-importing="isImporting"
      :progress="progress"
      @update:import-mode="importMode = $event"
      @update:confirm-apply="confirmApply = $event"
      @submit="runImport()"
    />

    <p v-if="errorMsg" class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]">{{ errorMsg }}</p>

    <div
      v-if="importSummary"
      class="rounded-2xl p-3.5 bg-[#0D9488]/12 border border-[#0D9488]/25 text-xs text-[#0D9488] space-y-1 tabular-nums"
    >
      <div class="flex items-center gap-2 font-semibold">
        <CheckCircle2 class="h-4 w-4 shrink-0" />
        <span>Ripristino completato e cifrato nel Vault attivo</span>
      </div>
      <div class="text-[var(--ink-primary)]">
        Importati {{ importSummary.accounts }} conti, {{ importSummary.sub_accounts }} sottoconti,
        {{ importSummary.budgets }} budget, {{ importSummary.recurring_rules }} ricorrenti,
        {{ importSummary.transactions }} movimenti e {{ importSummary.receipts }} ricevute.
        <span v-if="importSummary.pending_outbox > 0">
          ({{ importSummary.pending_outbox }} elementi in coda sync offline)
        </span>
      </div>
    </div>
  </section>
</template>
