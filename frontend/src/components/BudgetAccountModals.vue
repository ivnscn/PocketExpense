<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { X } from 'lucide-vue-next';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { AccountType, BudgetPeriod } from '@/types/models';
import { parseCurrencyInputToCents } from '@/utils/currency';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

// Budget form
const budgetCategoryId = ref('');
const budgetLimitInput = ref('');
const budgetPeriod = ref<BudgetPeriod>('monthly');
const budgetError = ref<string | null>(null);

const expenseCategories = computed(() =>
  financeStore.categories.filter((c) => c.type === 'expense'),
);

watch(
  () => uiStore.isBudgetModalOpen,
  (open) => {
    if (open) {
      budgetCategoryId.value = expenseCategories.value[0]?.id ?? '';
      budgetLimitInput.value = '';
      budgetPeriod.value = 'monthly';
      budgetError.value = null;
    }
  },
);

async function submitBudget(): Promise<void> {
  budgetError.value = null;
  const cents = parseCurrencyInputToCents(budgetLimitInput.value);
  if (!cents || cents < 1) {
    budgetError.value = 'Inserisci un limite valido.';
    return;
  }
  if (!budgetCategoryId.value) {
    budgetError.value = 'Seleziona una categoria.';
    return;
  }
  await financeStore.upsertBudget({
    category: budgetCategoryId.value,
    amountLimitCents: cents,
    period: budgetPeriod.value,
  });
  uiStore.isBudgetModalOpen = false;
}

// Account form
const accountName = ref('');
const accountType = ref<AccountType>('checking');
const accountInitialInput = ref('0');
const accountColor = ref('#0066FF');
const accountError = ref<string | null>(null);

const ACCOUNT_COLORS = ['#0066FF', '#0D9488', '#D97706', '#0284C7', '#E11D48', '#111827'];

watch(
  () => uiStore.isAccountModalOpen,
  (open) => {
    if (open) {
      accountName.value = '';
      accountType.value = 'checking';
      accountInitialInput.value = '0';
      accountColor.value = '#0066FF';
      accountError.value = null;
    }
  },
);

async function submitAccount(): Promise<void> {
  accountError.value = null;
  if (!accountName.value.trim()) {
    accountError.value = 'Inserisci un nome per il conto.';
    return;
  }
  const cents = parseCurrencyInputToCents(accountInitialInput.value || '0');
  if (cents === null) {
    accountError.value = 'Saldo iniziale non valido.';
    return;
  }
  await financeStore.createAccount({
    name: accountName.value,
    type: accountType.value,
    initialBalanceCents: cents,
    color: accountColor.value,
  });
  uiStore.isAccountModalOpen = false;
}
</script>

<template>
  <Teleport to="body">
    <!-- Budget Modal -->
    <div
      v-if="uiStore.isBudgetModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="uiStore.isBudgetModalOpen = false"
    >
      <form
        class="w-full md:max-w-[420px] liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4 shadow-2xl"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @submit.prevent="submitBudget"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[var(--ink-primary)]">
            Imposta Budget
          </h3>
          <button
            type="button"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
            @click="uiStore.isBudgetModalOpen = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Categoria</label>
          <select
            v-model="budgetCategoryId"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
          >
            <option v-for="cat in expenseCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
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
            <select
              v-model="budgetPeriod"
              class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
            >
              <option value="monthly">Mensile</option>
              <option value="weekly">Settimanale</option>
            </select>
          </div>
        </div>

        <p v-if="budgetError" class="text-xs font-medium text-[#E11D48]">
          {{ budgetError }}
        </p>

        <button
          type="submit"
          class="tactile-btn w-full h-11 rounded-xl bg-[#0066FF] text-white text-sm font-semibold"
        >
          Salva budget
        </button>
      </form>
    </div>

    <!-- Account Modal -->
    <div
      v-if="uiStore.isAccountModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="uiStore.isAccountModalOpen = false"
    >
      <form
        class="w-full md:max-w-[420px] liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4 shadow-2xl"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @submit.prevent="submitAccount"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[var(--ink-primary)]">
            Nuovo Conto
          </h3>
          <button
            type="button"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
            @click="uiStore.isAccountModalOpen = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Nome conto</label>
          <input
            v-model="accountName"
            type="text"
            placeholder="Es. Carta Revolut"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Tipo</label>
            <select
              v-model="accountType"
              class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
            >
              <option value="checking">Conto corrente</option>
              <option value="card">Carta</option>
              <option value="cash">Contanti</option>
              <option value="savings">Risparmi</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Saldo iniziale (€)</label>
            <input
              v-model="accountInitialInput"
              type="text"
              inputmode="decimal"
              placeholder="0,00"
              class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm tabular-nums text-[var(--ink-primary)]"
            />
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">Colore</label>
          <div class="flex items-center gap-2">
            <button
              v-for="color in ACCOUNT_COLORS"
              :key="color"
              type="button"
              class="h-8 w-8 rounded-full border-2 transition-transform"
              :class="accountColor === color ? 'scale-110 border-[var(--ink-primary)]' : 'border-transparent'"
              :style="{ backgroundColor: color }"
              @click="accountColor = color"
            />
          </div>
        </div>

        <p v-if="accountError" class="text-xs font-medium text-[#E11D48]">
          {{ accountError }}
        </p>

        <button
          type="submit"
          class="tactile-btn w-full h-11 rounded-xl bg-[#0066FF] text-white text-sm font-semibold"
        >
          Crea conto
        </button>
      </form>
    </div>
  </Teleport>
</template>
