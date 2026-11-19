<script setup lang="ts">
import { computed } from 'vue';
import { AlertTriangle, Loader2, ShieldCheck, Upload } from 'lucide-vue-next';
import BackupProgressBar from '@/components/backup/BackupProgressBar.vue';
import type {
  BackupImportMode,
  BackupProgressState,
  BackupValidationResult,
} from '@/types/backup';

const props = defineProps<{
  validation: BackupValidationResult;
  importMode: BackupImportMode;
  confirmApply: boolean;
  isVaultUnlocked: boolean;
  isImporting: boolean;
  progress: BackupProgressState | null;
}>();

const emit = defineEmits<{
  (e: 'update:importMode', mode: BackupImportMode): void;
  (e: 'update:confirmApply', val: boolean): void;
  (e: 'submit'): void;
}>();

const previewItems = computed(() => {
  const c = props.validation.counts;
  if (!c) return [];
  return [
    { label: 'Conti', count: c.accounts },
    { label: 'Sottoconti', count: c.sub_accounts },
    { label: 'Categorie', count: c.categories },
    { label: 'Tipi Conto/Spesa', count: c.account_types + c.transaction_types },
    { label: 'Budget', count: c.budgets },
    { label: 'Ricorrenti', count: c.recurring_rules },
    { label: 'Movimenti', count: c.transactions },
    { label: 'Ricevute', count: c.receipts },
  ];
});

const formattedExportDate = computed(() => {
  const iso = props.validation.manifest?.exported_at;
  if (!iso) return '';
  return new Date(iso).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' });
});
</script>

<template>
  <div v-if="validation.valid && validation.manifest" class="space-y-3.5">
    <div class="rounded-2xl p-3.5 bg-[var(--surface-subtle)]/70 border border-[var(--card-border)] space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0D9488]/12 text-[#0D9488] text-[11px] font-semibold">
          <ShieldCheck class="h-3.5 w-3.5" />
          Schema v{{ validation.manifest.schema_version }} · SHA-256 Verificato
        </span>
        <span class="text-[11px] text-[var(--ink-muted)] tabular-nums">{{ formattedExportDate }}</span>
      </div>

      <div v-if="validation.manifest.source_user_email" class="text-[11px] text-[var(--ink-muted)]">
        Origine: <span class="font-medium text-[var(--ink-primary)]">{{ validation.manifest.source_user_email }}</span>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div
          v-for="item in previewItems"
          :key="item.label"
          class="rounded-xl px-2.5 py-2 bg-[var(--card-surface)] border border-[var(--card-border)]"
        >
          <div class="text-sm font-bold text-[var(--ink-primary)] tabular-nums">{{ item.count }}</div>
          <div class="text-[10px] font-medium text-[var(--ink-muted)] truncate">{{ item.label }}</div>
        </div>
      </div>
    </div>

    <div
      v-if="validation.warnings.length > 0"
      class="rounded-2xl p-3 bg-[#D97706]/10 border border-[#D97706]/25 text-xs text-[var(--ink-primary)] space-y-1"
    >
      <div v-for="(w, idx) in validation.warnings" :key="idx" class="flex items-start gap-2">
        <AlertTriangle class="h-3.5 w-3.5 text-[#D97706] shrink-0 mt-0.5" />
        <span>{{ w }}</span>
      </div>
    </div>

    <div class="space-y-1.5">
      <div class="text-xs font-semibold text-[var(--ink-muted)]">Modalità di ripristino</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          class="tactile-btn min-h-[48px] px-3 py-2 rounded-2xl border text-left"
          :class="importMode === 'merge' ? 'border-[#0066FF] bg-[#0066FF]/8' : 'border-[var(--card-border)]'"
          @click="emit('update:importMode', 'merge')"
        >
          <div class="text-xs font-semibold text-[var(--ink-primary)]">Unisci &amp; Deduplica</div>
          <div class="text-[11px] text-[var(--ink-muted)]">Mantiene i dati esistenti ed evita duplicati.</div>
        </button>
        <button
          type="button"
          class="tactile-btn min-h-[48px] px-3 py-2 rounded-2xl border text-left"
          :class="importMode === 'replace' ? 'border-[#E11D48] bg-[#E11D48]/8' : 'border-[var(--card-border)]'"
          @click="emit('update:importMode', 'replace')"
        >
          <div class="text-xs font-semibold text-[var(--ink-primary)]">Sostituisci Workspace</div>
          <div class="text-[11px] text-[var(--ink-muted)]">Sovrascrive conti, budget, ricorrenze e movimenti.</div>
        </button>
      </div>
    </div>

    <label class="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-[var(--surface-subtle)]/70 flex items-start gap-2.5 cursor-pointer">
      <input
        :checked="confirmApply"
        type="checkbox"
        class="mt-0.5 h-4 w-4 accent-[#0066FF] rounded shrink-0"
        @change="emit('update:confirmApply', ($event.target as HTMLInputElement).checked)"
      />
      <span class="text-xs text-[var(--ink-primary)] leading-snug">
        Confermo il ripristino in modalità <strong>{{ importMode === 'merge' ? 'Unisci' : 'Sostituisci' }}</strong> e la ricifratura automatica con la chiave MEK del vault attivo.
      </span>
    </label>

    <BackupProgressBar v-if="isImporting" :progress="progress" color-class="bg-[#0D9488]" />

    <button
      type="button"
      :disabled="!confirmApply || !isVaultUnlocked || isImporting"
      class="tactile-btn w-full h-11 rounded-2xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
      @click="emit('submit')"
    >
      <Loader2 v-if="isImporting" class="h-4 w-4 animate-spin" />
      <Upload v-else class="h-4 w-4" />
      <span>{{ isImporting ? 'Importazione & Ricifratura...' : 'Importa e Ricifra nel Vault' }}</span>
    </button>
  </div>
</template>
