<script setup lang="ts">
import { Check, Trash2 } from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import {
  BUDGET_PERIOD_OPTIONS,
  BUDGET_SCOPE_OPTIONS,
  useBudgetForm,
} from '@/composables/useBudgetForm';
import { resolveCategoryIcon } from '@/utils/icons';

const {
  uiStore,
  budgetName,
  budgetScope,
  budgetCategoryId,
  budgetCategoryIds,
  budgetExpenseTypeId,
  budgetLimitInput,
  budgetPeriod,
  budgetStartDate,
  budgetEndDate,
  budgetRollover,
  budgetError,
  expenseCategories,
  budgetCategoryOptions,
  budgetExpenseTypeOptions,
  editingBudget,
  toggleMultiCategory,
  closeBudgetModal,
  submitBudget,
  handleDeleteEditingBudget,
} = useBudgetForm();
</script>

<template>
  <GlassModal
    :open="uiStore.isBudgetModalOpen"
    :title="editingBudget ? 'Modifica Budget' : 'Imposta Budget'"
    @close="closeBudgetModal"
  >
    <form class="space-y-4" @submit.prevent="submitBudget">
      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Nome budget (opzionale)
        </label>
        <input
          v-model="budgetName"
          type="text"
          maxlength="80"
          placeholder="Es. Cibo & Ristoranti, Viaggio Estero..."
          class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Ambito di applicazione
        </label>
        <GlassSelect v-model="budgetScope" :options="BUDGET_SCOPE_OPTIONS" aria-label="Ambito budget" />
      </div>

      <div v-if="budgetScope === 'single_category'">
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Categoria</label>
        <GlassSelect v-model="budgetCategoryId" :options="budgetCategoryOptions" aria-label="Categoria" />
      </div>

      <div v-else-if="budgetScope === 'multi_category'">
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
          Seleziona categorie ({{ budgetCategoryIds.length }})
        </label>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="cat in expenseCategories"
            :key="cat.id"
            type="button"
            class="tactile-btn h-9 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors"
            :class="
              budgetCategoryIds.includes(cat.id)
                ? 'bg-[#0066FF] text-white border-[#0066FF]'
                : 'bg-[var(--card-surface)] text-[var(--ink-primary)] border-[var(--card-border)]'
            "
            @click="toggleMultiCategory(cat.id)"
          >
            <component
              :is="resolveCategoryIcon(cat.icon)"
              class="h-3.5 w-3.5"
              :style="!budgetCategoryIds.includes(cat.id) ? { color: cat.color || '#0066FF' } : undefined"
            />
            <span>{{ cat.name }}</span>
            <Check v-if="budgetCategoryIds.includes(cat.id)" class="h-3 w-3" />
          </button>
        </div>
      </div>

      <div v-else>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Tipo di spesa
        </label>
        <GlassSelect v-model="budgetExpenseTypeId" :options="budgetExpenseTypeOptions" aria-label="Tipo di spesa" />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Limite (€)</label>
          <input
            v-model="budgetLimitInput"
            type="text"
            inputmode="decimal"
            placeholder="300,00"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm tabular-nums text-[var(--ink-primary)]"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Periodo</label>
          <GlassSelect
            v-model="budgetPeriod"
            :options="BUDGET_PERIOD_OPTIONS"
            aria-label="Periodo"
            :min-popover-width="200"
          />
        </div>
      </div>

      <div v-if="budgetPeriod === 'custom_range'" class="grid grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Data inizio</label>
          <input
            v-model="budgetStartDate"
            type="date"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs tabular-nums text-[var(--ink-primary)]"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Data fine</label>
          <input
            v-model="budgetEndDate"
            type="date"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs tabular-nums text-[var(--ink-primary)]"
          />
        </div>
      </div>

      <label
        v-if="budgetPeriod !== 'custom_range'"
        class="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)] cursor-pointer"
      >
        <div>
          <div class="text-xs font-semibold text-[var(--ink-primary)]">Rollover saldo non speso</div>
          <div class="text-[11px] text-[var(--ink-muted)]">
            Riporta l'importo residuo nel periodo successivo
          </div>
        </div>
        <input v-model="budgetRollover" type="checkbox" class="h-4 w-4 accent-[#0066FF] rounded shrink-0" />
      </label>

      <p v-if="budgetError" class="text-xs font-medium text-[#E11D48]">{{ budgetError }}</p>

      <div class="flex items-center gap-2 pt-1">
        <button
          v-if="editingBudget"
          type="button"
          class="tactile-btn h-11 px-4 rounded-xl bg-[#E11D48]/10 text-[#E11D48] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
          @click="handleDeleteEditingBudget"
        >
          <Trash2 class="h-4 w-4" />
          Elimina
        </button>
        <button
          type="submit"
          class="tactile-btn flex-1 h-11 rounded-xl bg-[#0066FF] text-white text-sm font-semibold"
        >
          {{ editingBudget ? 'Aggiorna budget' : 'Salva budget' }}
        </button>
      </div>
    </form>
  </GlassModal>
</template>
