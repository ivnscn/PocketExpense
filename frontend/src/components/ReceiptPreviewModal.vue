<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';
import { ExternalLink, FileText, Loader2, X } from 'lucide-vue-next';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const isLoading = ref(false);
const errorMsg = ref<string | null>(null);
const previewUrl = ref<string | null>(null);
const isPdf = ref(false);
const fileName = ref('');
const shouldRevoke = ref(false);

function cleanupPreviewUrl(): void {
  if (previewUrl.value && shouldRevoke.value) {
    URL.revokeObjectURL(previewUrl.value);
  }
  previewUrl.value = null;
  shouldRevoke.value = false;
}

watch(
  () => uiStore.previewReceiptTxId,
  async (txId) => {
    cleanupPreviewUrl();
    errorMsg.value = null;
    isPdf.value = false;
    fileName.value = '';

    if (!txId) return;

    isLoading.value = true;
    try {
      const source = await financeStore.getReceiptPreviewSource(txId);
      // Guard against stale async resolution if modal closed or changed
      if (uiStore.previewReceiptTxId !== txId) {
        if (source.revoke) URL.revokeObjectURL(source.url);
        return;
      }
      previewUrl.value = source.url;
      isPdf.value = source.isPdf;
      fileName.value = source.fileName;
      shouldRevoke.value = source.revoke;
    } catch (err) {
      errorMsg.value = err instanceof Error ? err.message : 'Errore nel caricamento ricevuta.';
    } finally {
      isLoading.value = false;
    }
  },
);

onUnmounted(() => {
  cleanupPreviewUrl();
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="uiStore.previewReceiptTxId"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-xs p-0 md:p-4"
      @click.self="uiStore.closeReceiptPreview()"
    >
      <div
        class="w-full md:max-w-[680px] liquid-glass rounded-t-3xl md:rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90dvh]"
        style="padding-bottom: env(safe-area-inset-bottom);"
      >
        <div class="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--card-border)]">
          <div class="flex items-center gap-2 min-w-0">
            <FileText class="h-4 w-4 text-[#0066FF] shrink-0" />
            <h3 class="text-sm font-semibold text-[var(--ink-primary)] truncate">
              {{ fileName || 'Ricevuta allegata' }}
            </h3>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <a
              v-if="previewUrl"
              :href="previewUrl"
              target="_blank"
              rel="noopener noreferrer"
              :download="fileName || 'ricevuta'"
              class="tactile-btn h-8 px-3 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5"
            >
              <ExternalLink class="h-3.5 w-3.5" />
              Apri
            </a>
            <button
              type="button"
              aria-label="Chiudi anteprima"
              class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              @click="uiStore.closeReceiptPreview()"
            >
              <X class="h-4 w-4" />
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[280px] bg-black/5 dark:bg-black/25">
          <div v-if="isLoading" class="flex flex-col items-center gap-2 text-xs text-[var(--ink-muted)]">
            <Loader2 class="h-6 w-6 animate-spin text-[#0066FF]" />
            <span>Caricamento ricevuta protetta...</span>
          </div>

          <div
            v-else-if="errorMsg"
            class="rounded-2xl px-4 py-3 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48] text-center max-w-sm"
          >
            {{ errorMsg }}
          </div>

          <iframe
            v-else-if="previewUrl && isPdf"
            :src="previewUrl"
            title="Anteprima PDF ricevuta"
            class="w-full h-[65dvh] rounded-xl bg-white"
          />

          <img
            v-else-if="previewUrl"
            :src="previewUrl"
            :alt="fileName || 'Ricevuta'"
            class="max-w-full max-h-[68dvh] rounded-xl object-contain shadow-md"
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>
