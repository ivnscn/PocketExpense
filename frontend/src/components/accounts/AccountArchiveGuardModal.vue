<script setup lang="ts">
import { AlertTriangle } from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import type { Account } from '@/types/models';

defineProps<{
  account: Account | null;
  children: Account[];
  canArchiveAll: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'confirm', strategy: 'detach' | 'archive'): void;
}>();
</script>

<template>
  <GlassModal
    :open="Boolean(account)"
    title="Archivia conto principale"
    max-width-class="md:max-w-[420px]"
    @close="emit('close')"
  >
    <div v-if="account" class="space-y-4">
      <div class="rounded-2xl p-3.5 bg-[#D97706]/10 border border-[#D97706]/25 flex items-start gap-2.5">
        <AlertTriangle class="h-4.5 w-4.5 text-[#D97706] shrink-0 mt-0.5" />
        <div class="text-xs text-[var(--ink-primary)] space-y-1">
          <p class="font-semibold">
            "{{ account.name }}" contiene {{ children.length }} Pocket / Sottoconti attivi.
          </p>
          <p class="text-[var(--ink-muted)]">
            Scegli come gestire i sottoconti collegati prima di procedere con l'archiviazione.
          </p>
        </div>
      </div>

      <div class="space-y-2">
        <button
          v-if="canArchiveAll"
          type="button"
          class="tactile-btn w-full h-11 px-4 rounded-xl bg-[#D97706] text-white text-xs font-semibold"
          @click="emit('confirm', 'archive')"
        >
          Archivia conto e Pocket
        </button>
        <button
          type="button"
          class="tactile-btn w-full h-11 px-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)]"
          @click="emit('confirm', 'detach')"
        >
          Archivia e scollega Pocket (rendi conti principali)
        </button>
        <button
          type="button"
          class="tactile-btn w-full h-10 px-4 rounded-xl text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          @click="emit('close')"
        >
          Annulla
        </button>
      </div>
    </div>
  </GlassModal>
</template>
