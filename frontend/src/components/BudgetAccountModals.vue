<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Trash2, X } from 'lucide-vue-next';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { AccountType, BudgetPeriod } from '@/types/models';
import { formatCentsToInputString, parseCurrencyInputToCents } from '@/utils/currency';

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

const editingBudget = computed(() =>
  uiStore.editingBudgetId
    ? financeStore.budgets.find((b) => b.id === uiStore.editingBudgetId) ?? null
    : null,
);

watch(
  () => uiStore.isBudgetModalOpen,
  (open) => {
    if (open) {
      budgetError.value = null;
      if (editingBudget.value) {
        budgetCategoryId.value = editingBudget.value.category;
        budgetLimitInput.value = formatCentsToInputString(editingBudget.value.amount_limit);
        budgetPeriod.value = editingBudget.value.period;
      } else {
        budgetCategoryId.value = expenseCategories.value[0]?.id ?? '';
        budgetLimitInput.value = '';
        budgetPeriod.value = 'monthly';
      }
    }
  },
);

function closeBudgetModal(): void {
  uiStore.isBudgetModalOpen = false;
  uiStore.editingBudgetId = null;
}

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
    id: editingBudget.value?.id,
    category: budgetCategoryId.value,
    amountLimitCents: cents,
    period: budgetPeriod.value,
  });
  closeBudgetModal();
}

async function handleDeleteEditingBudget(): Promise<void> {
  if (!editingBudget.value) return;
  await financeStore.deleteBudget(editingBudget.value.id);
  closeBudgetModal();
}

// Account form
const accountName = ref('');
const accountType = ref<AccountType>('checking');
const accountInitialInput = ref('0,00');
const accountColor = ref('#0066FF');
const accountError = ref<string | null>(null);

const ACCOUNT_COLORS = ['#0066FF', '#0D9488', '#D97706', '#0284C7', '#E11D48', '#111827'];

const editingAccount = computed(() =>
  uiStore.editingAccountId
    ? financeStore.accounts.find((a) => a.id === uiStore.editingAccountId) ?? null
    : null,
);

watch(
  () => uiStore.isAccountModalOpen,
  (open) => {
    if (open) {
      accountError.value = null;
      if (editingAccount.value) {
        accountName.value = editingAccount.value.name;
        accountType.value = editingAccount.value.type;
        accountInitialInput.value = formatCentsToInputString(
          editingAccount.value.initial_balance,
        );
        accountColor.value = editingAccount.value.color || '#0066FF';
      } else {
        accountName.value = '';
        accountType.value = 'checking';
        accountInitialInput.value = '0,00';
        accountColor.value = '#0066FF';
      }
    }
  },
);

function closeAccountModal(): void {
  uiStore.isAccountModalOpen = false;
  uiStore.editingAccountId = null;
}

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

  if (editingAccount.value) {
    await financeStore.updateAccount(editingAccount.value.id, {
      name: accountName.value,
      type: accountType.value,
      initialBalanceCents: cents,
      color: accountColor.value,
    });
  } else {
    await financeStore.createAccount({
      name: accountName.value,
      type: accountType.value,
      initialBalanceCents: cents,
      color: accountColor.value,
    });
  }
  closeAccountModal();
}
</script>

<template>
  <Teleport to="body">
    <!-- Budget Modal -->
    <div
      v-if="uiStore.isBudgetModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="closeBudgetModal()"
    >
      <form
        class="w-full md:max-w-[420px] liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4 shadow-2xl"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @submit.prevent="submitBudget"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[var(--ink-primary)]">
            {{ editingBudget ? 'Modifica Budget' : 'Imposta Budget' }}
          </h3>
          <button
            type="button"
            aria-label="Chiudi"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
            @click="closeBudgetModal()"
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

        <div class="flex items-center gap-2">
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
    </div>

    <!-- Account Modal -->
    <div
      v-if="uiStore.isAccountModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="closeAccountModal()"
    >
      <form
        class="w-full md:max-w-[420px] liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4 shadow-2xl"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @submit.prevent="submitAccount"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[var(--ink-primary)]">
            {{ editingAccount ? 'Modifica Conto' : 'Nuovo Conto' }}
          </h3>
          <button
            type="button"
            aria-label="Chiudi"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
            @click="closeAccountModal()"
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
          {{ editingAccount ? 'Salva modifiche' : 'Crea conto' }}
        </button>
      </form>
    </div>
  </Teleport>
</template>
