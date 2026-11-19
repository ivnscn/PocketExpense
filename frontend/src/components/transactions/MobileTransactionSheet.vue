<script setup lang="ts">
import { Paperclip, X } from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import TactileKeypad from '@/components/ui/TactileKeypad.vue';
import type { Category, CustomTransactionType, TransactionType } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

defineProps<{
  isEditing?: boolean;
  txType: TransactionType;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  expenseTypeId: string;
  note: string;
  receiptBlob?: Blob;
  receiptFileName: string;
  keypadDisplay: string;
  errorMsg: string | null;
  isSaving: boolean;
  availableCategories: Category[];
  availableExpenseTypes: CustomTransactionType[];
  accountOptions: GlassSelectOption[];
  toAccountOptions: GlassSelectOption[];
}>();

const emit = defineEmits<{
  (e: 'update:txType', value: TransactionType): void;
  (e: 'update:accountId', value: string): void;
  (e: 'update:toAccountId', value: string): void;
  (e: 'update:categoryId', value: string): void;
  (e: 'update:expenseTypeId', value: string): void;
  (e: 'update:note', value: string): void;
  (e: 'press-keypad', key: string): void;
  (e: 'file-change', event: Event): void;
  (e: 'clear-receipt'): void;
  (e: 'submit'): void;
  (e: 'close'): void;
}>();
</script>

<template>
  <div
    class="md:hidden w-full liquid-glass rounded-t-3xl px-4 pt-3 max-h-[92dvh] overflow-y-auto"
    style="padding-bottom: max(1rem, env(safe-area-inset-bottom));"
  >
    <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/35 mb-3" />

    <div class="flex items-center justify-between mb-3">
      <div
        class="grid grid-cols-3 gap-1 p-1 rounded-2xl flex-1 mr-2"
        style="background-color: var(--surface-subtle);"
      >
        <button
          v-for="tab in (['expense', 'income', 'transfer'] as const)"
          :key="tab"
          type="button"
          class="min-h-[44px] h-11 rounded-xl text-xs font-semibold transition-colors"
          :class="
            txType === tab
              ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
              : 'text-[var(--ink-muted)]'
          "
          @click="emit('update:txType', tab)"
        >
          {{ tab === 'expense' ? 'Spesa' : tab === 'income' ? 'Entrata' : 'Giroconto' }}
        </button>
      </div>
      <button
        type="button"
        aria-label="Chiudi"
        class="h-11 w-11 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] shrink-0"
        @click="emit('close')"
      >
        <X class="h-4 w-4" />
      </button>
    </div>

    <div class="py-2 text-center">
      <div
        class="tabular-nums text-4xl font-bold tracking-tight"
        :class="txType === 'income' ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
      >
        {{ keypadDisplay }}
      </div>
    </div>

    <div v-if="txType !== 'transfer'" class="flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5">
      <button
        v-for="cat in availableCategories"
        :key="cat.id"
        type="button"
        class="tactile-btn shrink-0 min-h-[44px] h-11 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border"
        :class="
          categoryId === cat.id
            ? 'bg-[#0066FF] text-white border-[#0066FF]'
            : 'bg-[var(--card-surface)] text-[var(--ink-primary)] border-[var(--card-border)]'
        "
        @click="emit('update:categoryId', cat.id)"
      >
        <component
          :is="resolveCategoryIcon(cat.icon)"
          class="h-3.5 w-3.5"
          :style="categoryId !== cat.id ? { color: cat.color || '#0066FF' } : undefined"
        />
        <span>{{ cat.name }}</span>
      </button>
    </div>

    <div
      v-if="txType !== 'transfer' && availableExpenseTypes.length > 0"
      class="flex items-center gap-2 overflow-x-auto no-scrollbar py-1"
    >
      <button
        type="button"
        class="tactile-btn shrink-0 min-h-[44px] h-11 px-3.5 rounded-full text-[11px] font-semibold border transition-colors"
        :class="
          expenseTypeId === ''
            ? 'bg-[var(--ink-primary)] text-[var(--card-surface)] border-transparent'
            : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] border-transparent'
        "
        @click="emit('update:expenseTypeId', '')"
      >
        Standard
      </button>
      <button
        v-for="t in availableExpenseTypes"
        :key="t.id"
        type="button"
        class="tactile-btn shrink-0 min-h-[44px] h-11 px-3.5 rounded-full text-[11px] font-semibold border flex items-center gap-1 transition-colors"
        :style="
          expenseTypeId === t.id
            ? { backgroundColor: t.color || '#0066FF', color: '#FFFFFF', borderColor: t.color || '#0066FF' }
            : { backgroundColor: 'var(--card-surface)', color: 'var(--ink-secondary)', borderColor: 'var(--card-border)' }
        "
        @click="emit('update:expenseTypeId', expenseTypeId === t.id ? '' : t.id)"
      >
        <component
          :is="resolveCategoryIcon(t.icon)"
          class="h-3 w-3"
          :style="expenseTypeId !== t.id ? { color: t.color || '#0066FF' } : undefined"
        />
        <span>{{ t.name }}</span>
      </button>
    </div>

    <div class="grid grid-cols-2 gap-2 mt-2">
      <GlassSelect
        :model-value="accountId"
        :options="accountOptions"
        size="md"
        aria-label="Conto"
        :min-popover-width="230"
        @update:model-value="emit('update:accountId', $event)"
      />
      <GlassSelect
        v-if="txType === 'transfer'"
        :model-value="toAccountId"
        :options="toAccountOptions"
        size="md"
        aria-label="Conto di destinazione"
        :min-popover-width="230"
        @update:model-value="emit('update:toAccountId', $event)"
      />
      <input
        v-else
        :value="note"
        type="text"
        placeholder="Nota (es. Esselunga)"
        class="min-h-[44px] h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)]"
        @input="emit('update:note', ($event.target as HTMLInputElement).value)"
      />
    </div>

    <div v-if="txType === 'transfer'" class="mt-2">
      <input
        :value="note"
        type="text"
        placeholder="Nota giroconto"
        class="w-full min-h-[44px] h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)]"
        @input="emit('update:note', ($event.target as HTMLInputElement).value)"
      />
    </div>

    <div class="mt-2 flex items-center gap-2">
      <label
        class="tactile-btn flex-1 min-h-[44px] h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-medium text-[var(--ink-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Paperclip class="h-3.5 w-3.5 shrink-0" />
        <span class="truncate">{{ receiptFileName || 'Allega ricevuta (foto o PDF)' }}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          class="hidden"
          @change="emit('file-change', $event)"
        />
      </label>
      <button
        v-if="receiptBlob"
        type="button"
        aria-label="Rimuovi ricevuta"
        class="h-11 w-11 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] shrink-0"
        @click="emit('clear-receipt')"
      >
        <X class="h-4 w-4" />
      </button>
    </div>

    <div v-if="errorMsg" class="mt-2 rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]">
      {{ errorMsg }}
    </div>

    <TactileKeypad class="mt-3" @press="emit('press-keypad', $event)" />

    <button
      type="button"
      :disabled="isSaving"
      class="tactile-btn mt-3 w-full h-12 rounded-2xl bg-[#0066FF] text-white font-semibold text-sm shadow-md shadow-[#0066FF]/20 disabled:opacity-50"
      @click="emit('submit')"
    >
      {{ isSaving ? 'Salvataggio...' : isEditing ? 'Aggiorna movimento' : 'Salva movimento' }}
    </button>
  </div>
</template>
