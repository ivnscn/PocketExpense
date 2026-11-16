<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Check, Trash2, X } from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { BudgetPeriod, BudgetScopeType, SupportedCurrency } from '@/types/models';
import { formatCentsToInputString, parseCurrencyInputToCents } from '@/utils/currency';
import { FINTECH_COLOR_PALETTE, resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

// Budget form
const budgetName = ref('');
const budgetScope = ref<BudgetScopeType>('single_category');
const budgetCategoryId = ref('');
const budgetCategoryIds = ref<string[]>([]);
const budgetExpenseTypeId = ref('');
const budgetLimitInput = ref('');
const budgetPeriod = ref<BudgetPeriod>('monthly');
const budgetStartDate = ref('');
const budgetEndDate = ref('');
const budgetRollover = ref(false);
const budgetColor = ref('');
const budgetError = ref<string | null>(null);

const expenseCategories = computed(() =>
  financeStore.activeCategories.filter((c) => c.type === 'expense' || c.type === 'both'),
);

const expenseTypeTargets = computed(() =>
  financeStore.activeTransactionTypes.filter(
    (t) => t.applies_to === 'expense' || t.applies_to === 'both',
  ),
);

const budgetCategoryOptions = computed<GlassSelectOption[]>(() =>
  expenseCategories.value.map((cat) => ({
    value: cat.id,
    label: cat.name,
    icon: resolveCategoryIcon(cat.icon),
    colorDot: cat.color || '#0066FF',
  })),
);

const budgetExpenseTypeOptions = computed<GlassSelectOption[]>(() =>
  expenseTypeTargets.value.map((t) => ({
    value: t.id,
    label: t.name,
    icon: resolveCategoryIcon(t.icon),
    colorDot: t.color || '#0066FF',
  })),
);

const budgetScopeOptions: ReadonlyArray<GlassSelectOption<BudgetScopeType>> = [
  { value: 'single_category', label: 'Categoria singola' },
  { value: 'multi_category', label: 'Multi-categoria' },
  { value: 'expense_type', label: 'Tipo di spesa' },
];

const budgetPeriodOptions: ReadonlyArray<GlassSelectOption<BudgetPeriod>> = [
  { value: 'weekly', label: 'Settimanale' },
  { value: 'monthly', label: 'Mensile' },
  { value: 'quarterly', label: 'Trimestrale' },
  { value: 'yearly', label: 'Annuale' },
  { value: 'custom_range', label: 'Intervallo personalizzato' },
];

const editingBudget = computed(() =>
  uiStore.editingBudgetId
    ? financeStore.budgets.find((b) => b.id === uiStore.editingBudgetId) ?? null
    : null,
);

function defaultMonthRange(): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const start = new Date(y, m, 1);
  const end = new Date(y, m + 1, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}

watch(
  () => uiStore.isBudgetModalOpen,
  (open) => {
    if (!open) return;
    budgetError.value = null;
    const defRange = defaultMonthRange();

    if (editingBudget.value) {
      const b = editingBudget.value;
      budgetName.value = b.name || '';
      budgetScope.value = b.scope_type || 'single_category';
      budgetCategoryId.value = b.category || expenseCategories.value[0]?.id || '';
      budgetCategoryIds.value =
        b.category_ids && b.category_ids.length > 0
          ? [...b.category_ids]
          : b.category
            ? [b.category]
            : [];
      budgetExpenseTypeId.value = b.expense_type || expenseTypeTargets.value[0]?.id || '';
      budgetLimitInput.value = formatCentsToInputString(b.amount_limit);
      budgetPeriod.value = b.period;
      budgetStartDate.value = b.start_date || defRange.start;
      budgetEndDate.value = b.end_date || defRange.end;
      budgetRollover.value = Boolean(b.rollover_unused);
      budgetColor.value = b.color || '';
    } else {
      budgetName.value = '';
      budgetScope.value = 'single_category';
      budgetCategoryId.value = expenseCategories.value[0]?.id ?? '';
      budgetCategoryIds.value = expenseCategories.value[0]?.id ? [expenseCategories.value[0].id] : [];
      budgetExpenseTypeId.value = expenseTypeTargets.value[0]?.id ?? '';
      budgetLimitInput.value = '';
      budgetPeriod.value = 'monthly';
      budgetStartDate.value = defRange.start;
      budgetEndDate.value = defRange.end;
      budgetRollover.value = false;
      budgetColor.value = '';
    }
  },
);

function toggleMultiCategory(catId: string): void {
  if (budgetCategoryIds.value.includes(catId)) {
    budgetCategoryIds.value = budgetCategoryIds.value.filter((id) => id !== catId);
  } else {
    budgetCategoryIds.value = [...budgetCategoryIds.value, catId];
  }
}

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

  if (budgetScope.value === 'single_category' && !budgetCategoryId.value) {
    budgetError.value = 'Seleziona una categoria.';
    return;
  }
  if (budgetScope.value === 'multi_category' && budgetCategoryIds.value.length === 0) {
    budgetError.value = 'Seleziona almeno una categoria.';
    return;
  }
  if (budgetScope.value === 'expense_type' && !budgetExpenseTypeId.value) {
    budgetError.value = 'Seleziona un tipo di spesa.';
    return;
  }

  if (budgetPeriod.value === 'custom_range') {
    if (!budgetStartDate.value || !budgetEndDate.value) {
      budgetError.value = 'Specifica data di inizio e fine per il budget personalizzato.';
      return;
    }
    if (budgetEndDate.value < budgetStartDate.value) {
      budgetError.value = 'La data di fine deve essere successiva alla data di inizio.';
      return;
    }
  }

  await financeStore.upsertBudget({
    id: editingBudget.value?.id,
    name: budgetName.value,
    color: budgetColor.value,
    scopeType: budgetScope.value,
    category: budgetCategoryId.value,
    categoryIds: budgetCategoryIds.value,
    expenseType: budgetExpenseTypeId.value,
    amountLimitCents: cents,
    period: budgetPeriod.value,
    startDate: budgetStartDate.value,
    endDate: budgetEndDate.value,
    rolloverUnused: budgetRollover.value,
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
const accountTypeId = ref<string>('');
const accountCurrency = ref<SupportedCurrency>('EUR');
const accountInitialInput = ref('0,00');
const accountColor = ref('#0066FF');
const accountIncludeInNetWorth = ref(true);
const accountError = ref<string | null>(null);

const ACCOUNT_COLOR_CHOICES = FINTECH_COLOR_PALETTE.slice(0, 10);

const accountTypeOptions = computed<GlassSelectOption[]>(() =>
  financeStore.activeAccountTypes.map((t) => ({
    value: t.id,
    label: t.name,
    icon: resolveCategoryIcon(t.icon),
    colorDot: t.color || '#0066FF',
    badge: t.include_in_net_worth ? 'Patrimonio' : 'Escluso',
  })),
);

const currencyOptions: ReadonlyArray<GlassSelectOption<SupportedCurrency>> = [
  { value: 'EUR', label: 'EUR (€)', badge: '€' },
  { value: 'USD', label: 'USD ($)', badge: '$' },
  { value: 'GBP', label: 'GBP (£)', badge: '£' },
  { value: 'CHF', label: 'CHF', badge: 'CHF' },
];

function normalizeSupportedCurrency(val?: string): SupportedCurrency {
  const upper = (val || 'EUR').toUpperCase();
  if (upper === 'USD' || upper === 'GBP' || upper === 'CHF') return upper;
  return 'EUR';
}

const editingAccount = computed(() =>
  uiStore.editingAccountId
    ? financeStore.accounts.find((a) => a.id === uiStore.editingAccountId) ?? null
    : null,
);

watch(
  () => uiStore.isAccountModalOpen,
  (open) => {
    if (!open) return;
    accountError.value = null;
    if (editingAccount.value) {
      const resolvedType = financeStore.resolveAccountType(editingAccount.value);
      accountName.value = editingAccount.value.name;
      accountTypeId.value =
        resolvedType?.id || financeStore.activeAccountTypes[0]?.id || '';
      accountCurrency.value = normalizeSupportedCurrency(editingAccount.value.currency);
      accountInitialInput.value = formatCentsToInputString(editingAccount.value.initial_balance);
      accountColor.value = editingAccount.value.color || resolvedType?.color || '#0066FF';
      accountIncludeInNetWorth.value = financeStore.isAccountIncludedInNetWorth(
        editingAccount.value,
      );
    } else {
      const firstType = financeStore.activeAccountTypes[0];
      accountName.value = '';
      accountTypeId.value = firstType?.id ?? '';
      accountCurrency.value = 'EUR';
      accountInitialInput.value = '0,00';
      accountColor.value = firstType?.color || '#0066FF';
      accountIncludeInNetWorth.value = firstType?.include_in_net_worth ?? true;
    }
  },
);

watch(accountTypeId, (nextId, prevId) => {
  if (!uiStore.isAccountModalOpen || nextId === prevId) return;
  const selectedType = financeStore.accountTypeById.get(nextId);
  if (!selectedType) return;
  if (!editingAccount.value) {
    accountColor.value = selectedType.color || '#0066FF';
  }
  accountIncludeInNetWorth.value = selectedType.include_in_net_worth;
});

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

  const selectedTypeObj = financeStore.accountTypeById.get(accountTypeId.value);
  const typeCode = selectedTypeObj?.code || 'checking';

  if (editingAccount.value) {
    await financeStore.updateAccount(editingAccount.value.id, {
      name: accountName.value,
      type: typeCode,
      accountTypeId: accountTypeId.value,
      icon: selectedTypeObj?.icon || editingAccount.value.icon,
      includeInNetWorth: accountIncludeInNetWorth.value,
      initialBalanceCents: cents,
      currency: accountCurrency.value,
      color: accountColor.value,
    });
  } else {
    await financeStore.createAccount({
      name: accountName.value,
      type: typeCode,
      accountTypeId: accountTypeId.value,
      icon: selectedTypeObj?.icon || 'landmark',
      includeInNetWorth: accountIncludeInNetWorth.value,
      initialBalanceCents: cents,
      currency: accountCurrency.value,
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
        class="w-full md:max-w-[480px] max-h-[92dvh] overflow-y-auto liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @submit.prevent="submitBudget"
      >
        <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/30 md:hidden -mt-2 mb-1" />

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

        <!-- Custom Budget Name -->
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

        <!-- Scope Selector -->
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
            Ambito di applicazione
          </label>
          <GlassSelect
            v-model="budgetScope"
            :options="budgetScopeOptions"
            aria-label="Ambito budget"
          />
        </div>

        <!-- Single Category -->
        <div v-if="budgetScope === 'single_category'">
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Categoria</label>
          <GlassSelect
            v-model="budgetCategoryId"
            :options="budgetCategoryOptions"
            aria-label="Categoria"
          />
        </div>

        <!-- Multi Category Picker -->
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
                :style="
                  !budgetCategoryIds.includes(cat.id)
                    ? { color: cat.color || '#0066FF' }
                    : undefined
                "
              />
              <span>{{ cat.name }}</span>
              <Check v-if="budgetCategoryIds.includes(cat.id)" class="h-3 w-3" />
            </button>
          </div>
        </div>

        <!-- Expense Type Target -->
        <div v-else>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
            Tipo di spesa
          </label>
          <GlassSelect
            v-model="budgetExpenseTypeId"
            :options="budgetExpenseTypeOptions"
            aria-label="Tipo di spesa"
          />
        </div>

        <!-- Limit & Period -->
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
              :options="budgetPeriodOptions"
              aria-label="Periodo"
              :min-popover-width="200"
            />
          </div>
        </div>

        <!-- Custom Range Dates -->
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

        <!-- Rollover Toggle -->
        <label
          v-if="budgetPeriod !== 'custom_range'"
          class="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)] cursor-pointer"
        >
          <div>
            <div class="text-xs font-semibold text-[var(--ink-primary)]">
              Rollover saldo non speso
            </div>
            <div class="text-[11px] text-[var(--ink-muted)]">
              Riporta l'importo residuo nel periodo successivo
            </div>
          </div>
          <input
            v-model="budgetRollover"
            type="checkbox"
            class="h-4 w-4 accent-[#0066FF] rounded shrink-0"
          />
        </label>

        <p v-if="budgetError" class="text-xs font-medium text-[#E11D48]">
          {{ budgetError }}
        </p>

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
    </div>

    <!-- Account Modal -->
    <div
      v-if="uiStore.isAccountModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="closeAccountModal()"
    >
      <form
        class="w-full md:max-w-[440px] max-h-[92dvh] overflow-y-auto liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @submit.prevent="submitAccount"
      >
        <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/30 md:hidden -mt-2 mb-1" />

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
            placeholder="Es. Carta Revolut, Buoni Pasto Edenred"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Tipo di conto</label>
          <GlassSelect
            v-model="accountTypeId"
            :options="accountTypeOptions"
            aria-label="Tipo conto"
          />
        </div>

        <div class="grid grid-cols-3 gap-3">
          <div class="col-span-2">
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
              Saldo iniziale ({{ accountCurrency }})
            </label>
            <input
              v-model="accountInitialInput"
              type="text"
              inputmode="decimal"
              placeholder="0,00"
              class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm tabular-nums text-[var(--ink-primary)]"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Valuta</label>
            <GlassSelect
              v-model="accountCurrency"
              :options="currencyOptions"
              aria-label="Valuta conto"
              :min-popover-width="150"
            />
          </div>
        </div>

        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">Colore</label>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="swatch in ACCOUNT_COLOR_CHOICES"
              :key="swatch.hex"
              type="button"
              :aria-label="swatch.label"
              class="h-8 w-8 rounded-full border-2 transition-transform"
              :class="accountColor === swatch.hex ? 'scale-110 border-[var(--ink-primary)]' : 'border-transparent'"
              :style="{ backgroundColor: swatch.hex }"
              @click="accountColor = swatch.hex"
            />
          </div>
        </div>

        <label class="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)] cursor-pointer">
          <div>
            <div class="text-xs font-semibold text-[var(--ink-primary)]">
              Includi nel patrimonio netto
            </div>
            <div class="text-[11px] text-[var(--ink-muted)]">
              Disattiva per buoni pasto o salvadanai separati
            </div>
          </div>
          <input
            v-model="accountIncludeInNetWorth"
            type="checkbox"
            class="h-4 w-4 accent-[#0066FF] rounded shrink-0"
          />
        </label>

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
