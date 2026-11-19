<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { Paperclip, X } from 'lucide-vue-next';
import MobileTransactionSheet from '@/components/transactions/MobileTransactionSheet.vue';
import CurrencyInput from '@/components/ui/CurrencyInput.vue';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import { useTransactionForm } from '@/composables/useTransactionForm';
import { useUiStore } from '@/stores/ui';

const uiStore = useUiStore();
const desktopCurrencyRef = ref<InstanceType<typeof CurrencyInput> | null>(null);

const {
  editingTransaction, txType, accountId, toAccountId, categoryId, expenseTypeId, note, dateStr,
  receiptBlob, receiptFileName, desktopExpr, errorMsg, isSaving,
  availableCategories, availableExpenseTypes, accountOptions, toAccountOptions,
  categoryOptions, expenseTypeOptions, keypadDisplay,
  clearReceipt, pressKeypad, handleFileChange, handleSubmit,
} = useTransactionForm(() => {
  void nextTick().then(() => desktopCurrencyRef.value?.focus());
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="uiStore.isQuickTxModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="uiStore.closeQuickTransaction()"
    >
      <MobileTransactionSheet
        :is-editing="Boolean(editingTransaction)"
        :tx-type="txType"
        :account-id="accountId"
        :to-account-id="toAccountId"
        :category-id="categoryId"
        :expense-type-id="expenseTypeId"
        :note="note"
        :receipt-blob="receiptBlob"
        :receipt-file-name="receiptFileName"
        :keypad-display="keypadDisplay"
        :error-msg="errorMsg"
        :is-saving="isSaving"
        :available-categories="availableCategories"
        :available-expense-types="availableExpenseTypes"
        :account-options="accountOptions"
        :to-account-options="toAccountOptions"
        @update:tx-type="txType = $event"
        @update:account-id="accountId = $event"
        @update:to-account-id="toAccountId = $event"
        @update:category-id="categoryId = $event"
        @update:expense-type-id="expenseTypeId = $event"
        @update:note="note = $event"
        @press-keypad="pressKeypad"
        @file-change="handleFileChange"
        @clear-receipt="clearReceipt"
        @submit="handleSubmit"
        @close="uiStore.closeQuickTransaction()"
      />

      <!-- Mac / iPad Centered Liquid Glass Modal (>= 768px) -->
      <form
        class="hidden md:flex flex-col w-full max-w-[460px] liquid-glass rounded-2xl p-6 space-y-4"
        @submit.prevent="handleSubmit"
      >
        <div class="flex items-center justify-between">
          <div
            class="grid grid-cols-3 gap-1 p-1 rounded-xl flex-1 mr-3"
            style="background-color: var(--surface-subtle);"
          >
            <button
              v-for="tab in (['expense', 'income', 'transfer'] as const)"
              :key="tab"
              type="button"
              class="h-8 rounded-lg text-xs font-semibold transition-colors"
              :class="
                txType === tab
                  ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              "
              @click="txType = tab"
            >
              {{ tab === 'expense' ? 'Spesa' : tab === 'income' ? 'Entrata' : 'Giroconto' }}
            </button>
          </div>
          <button
            type="button"
            aria-label="Chiudi"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            @click="uiStore.closeQuickTransaction()"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <CurrencyInput
          ref="desktopCurrencyRef"
          v-model="desktopExpr"
          label="Importo (€ o espressione es. 12.50 + 4)"
          :positive="txType === 'income'"
          hero
        />

        <div v-if="txType !== 'transfer'" class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Categoria
            </label>
            <GlassSelect v-model="categoryId" :options="categoryOptions" size="sm" aria-label="Categoria" :min-popover-width="230" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Tipo / Natura
            </label>
            <GlassSelect v-model="expenseTypeId" :options="expenseTypeOptions" size="sm" aria-label="Tipo di spesa" :min-popover-width="210" />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              {{ txType === 'transfer' ? 'Da conto' : 'Conto' }}
            </label>
            <GlassSelect
              v-model="accountId"
              :options="accountOptions"
              size="sm"
              :aria-label="txType === 'transfer' ? 'Da conto' : 'Conto'"
              :min-popover-width="240"
            />
          </div>
          <div v-if="txType === 'transfer'">
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              A conto
            </label>
            <GlassSelect v-model="toAccountId" :options="toAccountOptions" size="sm" aria-label="A conto" :min-popover-width="240" />
          </div>
          <div v-else>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              Data
            </label>
            <input
              v-model="dateStr"
              type="date"
              class="w-full h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-medium text-[var(--ink-primary)] tabular-nums"
            />
          </div>
        </div>

        <div class="flex items-center gap-2">
          <input
            v-model="note"
            type="text"
            placeholder="Descrizione o esercente..."
            class="flex-1 h-10 px-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
          />
          <div class="flex items-center gap-1 shrink-0">
            <label
              class="tactile-btn h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-medium text-[var(--ink-secondary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              :title="receiptFileName || 'Allega ricevuta'"
            >
              <Paperclip class="h-3.5 w-3.5" />
              <span class="max-w-[90px] truncate">{{ receiptFileName || 'Ricevuta' }}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="hidden" @change="handleFileChange" />
            </label>
            <button
              v-if="receiptBlob"
              type="button"
              aria-label="Rimuovi ricevuta"
              class="h-10 w-8 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48]"
              @click="clearReceipt"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div v-if="errorMsg" class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]">
          {{ errorMsg }}
        </div>

        <div class="flex items-center justify-between pt-1">
          <span class="text-[11px] text-[var(--ink-muted)]">
            <kbd class="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] font-mono">↵</kbd> Salva ·
            <kbd class="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] font-mono">Esc</kbd> Chiudi
          </span>
          <button
            type="submit"
            :disabled="isSaving"
            class="tactile-btn h-10 px-5 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold shadow-md shadow-[#0066FF]/20 disabled:opacity-50"
          >
            {{ isSaving ? 'Salvataggio...' : editingTransaction ? 'Aggiorna' : 'Salva' }}
          </button>
        </div>
      </form>
    </div>
  </Teleport>
</template>
