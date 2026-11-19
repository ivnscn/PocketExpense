<script setup lang="ts">
import { Archive, ArchiveRestore, Pause, Play, Trash2, X } from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useBatchBarState } from '@/composables/useBatchBarState';

const {
  selectionScope,
  selectedIds,
  selectionCount,
  hasSelection,
  confirmDeleteState,
  isDeletingBatch,
  isUpdatingBatch,
  countLabel,
  activeRuleIds,
  pausedRuleIds,
  barSummary,
  showArchiveAction,
  showRestoreAction,
  confirmTitle,
  confirmAmountMeta,
  confirmBodyText,
  clearSelection,
  requestDeleteConfirmation,
  cancelDeleteConfirmation,
  executeConfirmedDelete,
  handleBatchArchive,
  handleBatchRecurringActive,
} = useBatchBarState();
</script>

<template>
  <Teleport to="body">
    <div
      v-if="hasSelection && selectionScope"
      role="region"
      aria-label="Azioni selezione multipla"
      class="fixed left-1/2 xl:left-[calc(50%+128px)] -translate-x-1/2 bottom-[calc(84px+env(safe-area-inset-bottom))] md:bottom-6 z-40 max-w-[calc(100vw-24px)] liquid-glass liquid-glass-popover rounded-full px-3 py-1.5 sm:px-4 sm:py-2 flex items-center gap-2 sm:gap-3"
    >
      <span class="tabular-nums h-7 px-2.5 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white text-xs font-semibold inline-flex items-center shrink-0">
        {{ selectionCount }} {{ countLabel }}
      </span>

      <div v-if="barSummary" class="hidden sm:flex items-center gap-1.5 pr-1 border-r border-[var(--card-border)] shrink-0">
        <span class="text-[11px] font-medium text-[var(--ink-muted)]">{{ barSummary.label }}</span>
        <span class="tabular-nums text-xs sm:text-sm font-bold" :class="barSummary.positive ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'">
          {{ barSummary.value }}
        </span>
      </div>

      <button
        v-if="showArchiveAction"
        type="button"
        :disabled="isUpdatingBatch"
        class="tactile-btn h-8 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/12 text-xs font-semibold text-[var(--ink-primary)] hover:text-[#0066FF] dark:hover:text-[#3B82F6] inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        @click="handleBatchArchive(true)"
      >
        <Archive class="h-3.5 w-3.5" />
        <span>Archivia</span>
      </button>

      <button
        v-if="showRestoreAction"
        type="button"
        :disabled="isUpdatingBatch"
        class="tactile-btn h-8 px-3 rounded-full bg-[#0D9488]/12 hover:bg-[#0D9488] text-xs font-semibold text-[#0D9488] hover:text-white inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        @click="handleBatchArchive(false)"
      >
        <ArchiveRestore class="h-3.5 w-3.5" />
        <span>Ripristina</span>
      </button>

      <template v-if="selectionScope === 'recurring'">
        <button
          v-if="activeRuleIds.length > 0"
          type="button"
          :disabled="isUpdatingBatch"
          class="tactile-btn h-8 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#D97706]/12 text-xs font-semibold text-[var(--ink-primary)] hover:text-[#D97706] inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          @click="handleBatchRecurringActive(false)"
        >
          <Pause class="h-3.5 w-3.5" />
          <span>Pausa</span>
        </button>
        <button
          v-if="pausedRuleIds.length > 0"
          type="button"
          :disabled="isUpdatingBatch"
          class="tactile-btn h-8 px-3 rounded-full bg-[#0D9488]/12 hover:bg-[#0D9488] text-xs font-semibold text-[#0D9488] hover:text-white inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          @click="handleBatchRecurringActive(true)"
        >
          <Play class="h-3.5 w-3.5" />
          <span>Riattiva</span>
        </button>
      </template>

      <button
        type="button"
        class="tactile-btn h-8 px-3 rounded-full bg-[#E11D48]/12 hover:bg-[#E11D48] text-xs font-semibold text-[#E11D48] hover:text-white inline-flex items-center gap-1.5 shrink-0 transition-colors"
        @click="requestDeleteConfirmation(selectionScope, Array.from(selectedIds))"
      >
        <Trash2 class="h-3.5 w-3.5" />
        <span>Elimina</span>
      </button>

      <button
        type="button"
        aria-label="Deseleziona tutto"
        title="Deseleziona tutto (Esc)"
        class="tactile-btn h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
        @click="clearSelection()"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </div>
  </Teleport>

  <GlassModal
    :open="Boolean(confirmDeleteState)"
    :title="confirmTitle"
    max-width-class="md:max-w-[420px]"
    :closeable="!isDeletingBatch"
    @close="cancelDeleteConfirmation()"
  >
    <div v-if="confirmDeleteState" class="space-y-4">
      <div v-if="confirmAmountMeta" class="rounded-2xl px-4 py-3 bg-[var(--surface-subtle)] flex items-center justify-between gap-3">
        <span class="text-xs font-medium text-[var(--ink-muted)]">{{ confirmAmountMeta.label }}</span>
        <span class="tabular-nums text-sm font-bold" :class="confirmAmountMeta.positive ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'">
          {{ confirmAmountMeta.formatted }}
        </span>
      </div>
      <p class="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">{{ confirmBodyText }}</p>
      <div class="flex items-center gap-2.5 pt-1">
        <button
          type="button"
          :disabled="isDeletingBatch"
          class="tactile-btn flex-1 h-11 rounded-xl bg-[var(--surface-subtle)] text-xs sm:text-sm font-semibold text-[var(--ink-primary)] disabled:opacity-50"
          @click="cancelDeleteConfirmation()"
        >
          Annulla
        </button>
        <button
          type="button"
          :disabled="isDeletingBatch"
          class="tactile-btn flex-1 h-11 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          @click="executeConfirmedDelete()"
        >
          <Trash2 class="h-4 w-4" />
          <span>{{ isDeletingBatch ? 'Eliminazione...' : 'Conferma elimina' }}</span>
        </button>
      </div>
    </div>
  </GlassModal>
</template>
