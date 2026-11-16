<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import {
  RECURRING_CURRENCY_OPTIONS,
  RECURRING_FREQUENCY_OPTIONS,
  useRecurringRuleForm,
} from '@/composables/useRecurringRuleForm';
import { formatCentsToEUR, formatForeignCents } from '@/domain/money';

const {
  uiStore, name, kind, amountInput, currency, exchangeRateInput, accountId, categoryId,
  expenseTypeId, frequency, billingDay, nextRunDateYmd, active, autoPost, note,
  formError, isSaving, editingRule, availableExpenseTypes, accountOptions, categoryOptions,
  expenseTypeOptions, selectedAccountCurrency, isCrossCurrency, parsedAmountCents,
  estimatedAccountCents, submitForm, handleDeleteRule,
} = useRecurringRuleForm();
</script>

<template>
  <GlassModal
    :open="uiStore.isRecurringModalOpen"
    :title="editingRule ? 'Modifica Ricorrenza' : 'Nuova Ricorrenza'"
    @close="uiStore.closeRecurringModal()"
  >
    <form class="space-y-4" @submit.prevent="submitForm">
      <div class="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[var(--surface-subtle)]">
        <button
          v-for="opt in [
            { id: 'subscription', label: 'Abbonamento' },
            { id: 'direct_debit', label: 'Domiciliazione' },
            { id: 'recurring_income', label: 'Entrata fissa' },
          ] as const"
          :key="opt.id"
          type="button"
          class="h-9 px-2 rounded-xl text-xs font-semibold transition-colors truncate"
          :class="
            kind === opt.id
              ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          "
          @click="kind = opt.id"
        >
          {{ opt.label }}
        </button>
      </div>

      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Nome</label>
        <input
          v-model="name"
          type="text"
          maxlength="80"
          placeholder="Es. iCloud+ 2TB, Affitto, Claude Pro"
          class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
        />
      </div>

      <div class="grid grid-cols-3 gap-3">
        <div class="col-span-2">
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Importo</label>
          <input
            v-model="amountInput"
            type="text"
            inputmode="decimal"
            placeholder="20,00"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm font-semibold tabular-nums text-[var(--ink-primary)]"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Valuta</label>
          <GlassSelect
            v-model="currency"
            :options="RECURRING_CURRENCY_OPTIONS"
            aria-label="Valuta"
            :min-popover-width="150"
          />
        </div>
      </div>

      <div
        v-if="isCrossCurrency"
        class="rounded-2xl p-3.5 bg-[var(--card-surface)] border border-[var(--card-border)] space-y-2.5"
      >
        <div class="flex items-center justify-between gap-3">
          <label class="text-xs font-semibold text-[var(--ink-secondary)]">
            Tasso {{ currency }} → {{ selectedAccountCurrency }}
          </label>
          <input
            v-model="exchangeRateInput"
            type="text"
            inputmode="decimal"
            placeholder="0,9250"
            class="w-28 h-9 px-2.5 rounded-xl bg-[var(--surface-subtle)] text-right text-sm font-semibold tabular-nums text-[var(--ink-primary)]"
          />
        </div>
        <div
          v-if="parsedAmountCents && parsedAmountCents > 0"
          class="flex items-center justify-between text-xs pt-1 border-t border-[var(--card-border)]"
        >
          <span class="text-[var(--ink-muted)]">Addebito stimato sul conto</span>
          <span class="tabular-nums font-bold text-[#0066FF] dark:text-[#3B82F6]">
            {{ formatForeignCents(parsedAmountCents, currency) }} → ~{{ formatCentsToEUR(estimatedAccountCents) }}
          </span>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Conto</label>
          <GlassSelect v-model="accountId" :options="accountOptions" aria-label="Conto" :min-popover-width="220" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Categoria</label>
          <GlassSelect v-model="categoryId" :options="categoryOptions" aria-label="Categoria" :min-popover-width="220" />
        </div>
      </div>

      <div v-if="availableExpenseTypes.length > 0">
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Tipo / Classificazione (opzionale)
        </label>
        <GlassSelect v-model="expenseTypeId" :options="expenseTypeOptions" aria-label="Tipo di spesa" :min-popover-width="220" />
      </div>

      <div class="grid grid-cols-3 gap-2.5">
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Frequenza</label>
          <GlassSelect
            v-model="frequency"
            :options="RECURRING_FREQUENCY_OPTIONS"
            aria-label="Frequenza"
            :min-popover-width="170"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Giorno (1-31)</label>
          <input
            v-model.number="billingDay"
            type="number"
            min="1"
            max="31"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm tabular-nums text-[var(--ink-primary)]"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Prossima data</label>
          <input
            v-model="nextRunDateYmd"
            type="date"
            class="w-full h-11 px-2 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs tabular-nums text-[var(--ink-primary)]"
          />
        </div>
      </div>

      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Note (opzionale)</label>
        <input
          v-model="note"
          type="text"
          maxlength="240"
          placeholder="Es. Mandato SEPA, Rinnovo annuale"
          class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
        />
      </div>

      <div class="space-y-2 pt-1">
        <label class="flex items-center justify-between gap-3 cursor-pointer">
          <span class="text-xs font-medium text-[var(--ink-secondary)]">Registra automaticamente alla scadenza</span>
          <input v-model="autoPost" type="checkbox" class="h-4 w-4 accent-[#0066FF] rounded" />
        </label>
        <label class="flex items-center justify-between gap-3 cursor-pointer">
          <span class="text-xs font-medium text-[var(--ink-secondary)]">Regola attiva</span>
          <input v-model="active" type="checkbox" class="h-4 w-4 accent-[#0066FF] rounded" />
        </label>
      </div>

      <p v-if="formError" class="text-xs font-medium text-[#E11D48]">{{ formError }}</p>

      <div class="flex items-center gap-2 pt-1">
        <button
          v-if="editingRule"
          type="button"
          class="tactile-btn h-11 px-4 rounded-xl bg-[#E11D48]/10 text-[#E11D48] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
          @click="handleDeleteRule"
        >
          <Trash2 class="h-4 w-4" />
          <span>Elimina</span>
        </button>
        <button
          type="submit"
          :disabled="isSaving"
          class="tactile-btn flex-1 h-11 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold disabled:opacity-50"
        >
          {{ editingRule ? 'Aggiorna ricorrenza' : 'Salva ricorrenza' }}
        </button>
      </div>
    </form>
  </GlassModal>
</template>
