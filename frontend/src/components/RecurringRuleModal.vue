<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Trash2, X } from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type {
  RecurringFrequency,
  RecurringKind,
  RecurringRuleType,
  SupportedCurrency,
} from '@/types/models';
import {
  computeConvertedAmountCents,
  formatCentsToEUR,
  formatCentsToInputString,
  formatForeignCents,
  formatMicrosToRateInput,
  parseCurrencyInputToCents,
  parseExchangeRateToMicros,
} from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const DEFAULT_RATE_MICROS: Record<SupportedCurrency, number> = {
  EUR: 1_000_000,
  USD: 925_000,
  GBP: 1_180_000,
  CHF: 1_060_000,
};

const name = ref('');
const kind = ref<RecurringKind>('subscription');
const amountInput = ref('');
const currency = ref<SupportedCurrency>('EUR');
const exchangeRateInput = ref('0,9250');
const accountId = ref('');
const categoryId = ref('');
const expenseTypeId = ref('');
const frequency = ref<RecurringFrequency>('monthly');
const billingDay = ref<number>(1);
const nextRunDateYmd = ref('');
const active = ref(true);
const autoPost = ref(true);
const note = ref('');
const formError = ref<string | null>(null);
const isSaving = ref(false);

const editingRule = computed(() =>
  uiStore.editingRecurringRuleId
    ? financeStore.recurringRules.find((r) => r.id === uiStore.editingRecurringRuleId) ?? null
    : null,
);

const derivedType = computed<RecurringRuleType>(() =>
  kind.value === 'recurring_income' ? 'income' : 'expense',
);

const availableCategories = computed(() =>
  financeStore.activeCategories.filter(
    (c) => c.type === derivedType.value || c.type === 'both',
  ),
);

const availableExpenseTypes = computed(() =>
  financeStore.activeTransactionTypes.filter(
    (t) => t.applies_to === derivedType.value || t.applies_to === 'both',
  ),
);

const currencyOptions: ReadonlyArray<GlassSelectOption<SupportedCurrency>> = [
  { value: 'EUR', label: 'EUR (€)', badge: '€' },
  { value: 'USD', label: 'USD ($)', badge: '$' },
  { value: 'GBP', label: 'GBP (£)', badge: '£' },
  { value: 'CHF', label: 'CHF', badge: 'CHF' },
];

const frequencyOptions: ReadonlyArray<GlassSelectOption<RecurringFrequency>> = [
  { value: 'weekly', label: 'Settimanale' },
  { value: 'monthly', label: 'Mensile' },
  { value: 'quarterly', label: 'Trimestrale' },
  { value: 'yearly', label: 'Annuale' },
];

const accountOptions = computed<GlassSelectOption[]>(() =>
  financeStore.activeAccounts.map((acc) => {
    const accType = financeStore.resolveAccountType(acc);
    return {
      value: acc.id,
      label: acc.name,
      icon: resolveCategoryIcon(acc.icon || accType?.icon || 'landmark'),
      colorDot: acc.color || accType?.color || '#0066FF',
      badge: (acc.currency || 'EUR').toUpperCase(),
    };
  }),
);

const categoryOptions = computed<GlassSelectOption[]>(() =>
  availableCategories.value.map((cat) => ({
    value: cat.id,
    label: cat.name,
    icon: resolveCategoryIcon(cat.icon),
    colorDot: cat.color || '#0066FF',
    group: cat.type === 'both' ? 'Entrate & Uscite' : undefined,
  })),
);

const expenseTypeOptions = computed<GlassSelectOption[]>(() => [
  { value: '', label: 'Nessuna classificazione' },
  ...availableExpenseTypes.value.map((t) => ({
    value: t.id,
    label: t.name,
    icon: resolveCategoryIcon(t.icon),
    colorDot: t.color || '#0066FF',
  })),
]);

const selectedAccountCurrency = computed<string>(
  () => (financeStore.accountById.get(accountId.value)?.currency || 'EUR').toUpperCase(),
);

const isCrossCurrency = computed<boolean>(
  () => currency.value.toUpperCase() !== selectedAccountCurrency.value,
);

const parsedAmountCents = computed<number | null>(() =>
  parseCurrencyInputToCents(amountInput.value),
);

const parsedRateMicros = computed<number>(() => {
  if (!isCrossCurrency.value) return 1_000_000;
  return parseExchangeRateToMicros(exchangeRateInput.value) ?? DEFAULT_RATE_MICROS[currency.value];
});

const estimatedAccountCents = computed<number>(() => {
  if (!parsedAmountCents.value || parsedAmountCents.value < 1) return 0;
  return computeConvertedAmountCents(
    parsedAmountCents.value,
    currency.value,
    selectedAccountCurrency.value,
    parsedRateMicros.value,
  );
});

function todayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

watch(
  () => uiStore.isRecurringModalOpen,
  (open) => {
    if (!open) return;
    formError.value = null;

    if (editingRule.value) {
      const r = editingRule.value;
      name.value = r.name;
      kind.value = r.kind;
      amountInput.value = formatCentsToInputString(r.original_amount);
      currency.value = r.original_currency;
      exchangeRateInput.value = formatMicrosToRateInput(
        r.exchange_rate_micros > 0
          ? r.exchange_rate_micros
          : DEFAULT_RATE_MICROS[r.original_currency],
      );
      accountId.value = r.account;
      categoryId.value = r.category;
      expenseTypeId.value = r.expense_type || '';
      frequency.value = r.frequency;
      billingDay.value = r.billing_day || 1;
      nextRunDateYmd.value = r.next_run_date.slice(0, 10);
      active.value = r.active;
      autoPost.value = r.auto_post;
      note.value = r.note || '';
    } else {
      const today = todayLocalYmd();
      const todayDay = Number.parseInt(today.slice(8, 10), 10) || 1;
      name.value = '';
      kind.value = uiStore.recurringModalInitialKind;
      amountInput.value = '';
      currency.value = 'EUR';
      exchangeRateInput.value = formatMicrosToRateInput(DEFAULT_RATE_MICROS.USD);
      accountId.value =
        uiStore.selectedAccountId !== 'all'
          ? uiStore.selectedAccountId
          : financeStore.activeAccounts[0]?.id ?? '';
      categoryId.value = availableCategories.value[0]?.id ?? '';
      expenseTypeId.value = '';
      frequency.value = 'monthly';
      billingDay.value = todayDay;
      nextRunDateYmd.value = today;
      active.value = true;
      autoPost.value = true;
      note.value = '';
    }
  },
);

watch(kind, () => {
  const match = availableCategories.value.find((c) => c.id === categoryId.value);
  if (!match) {
    categoryId.value = availableCategories.value[0]?.id ?? '';
  }
  const typeMatch = availableExpenseTypes.value.find((t) => t.id === expenseTypeId.value);
  if (!typeMatch) {
    expenseTypeId.value = '';
  }
});

watch(currency, (nextCur, prevCur) => {
  if (nextCur !== prevCur && nextCur !== 'EUR') {
    if (!editingRule.value || editingRule.value.original_currency !== nextCur) {
      exchangeRateInput.value = formatMicrosToRateInput(DEFAULT_RATE_MICROS[nextCur]);
    }
  }
});

watch(nextRunDateYmd, (val) => {
  if (!editingRule.value && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const day = Number.parseInt(val.slice(8, 10), 10);
    if (day >= 1 && day <= 31) {
      billingDay.value = day;
    }
  }
});

async function submitForm(): Promise<void> {
  if (isSaving.value) return;
  formError.value = null;

  if (!name.value.trim()) {
    formError.value = 'Inserisci un nome per la ricorrenza.';
    return;
  }

  const cents = parseCurrencyInputToCents(amountInput.value);
  if (!cents || cents < 1) {
    formError.value = 'Inserisci un importo valido maggiore di zero.';
    return;
  }

  if (!accountId.value) {
    formError.value = 'Seleziona un conto.';
    return;
  }

  if (!categoryId.value) {
    formError.value = 'Seleziona una categoria.';
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRunDateYmd.value)) {
    formError.value = 'Seleziona una data di prossimo addebito valida.';
    return;
  }

  let rateMicros = 1_000_000;
  if (isCrossCurrency.value) {
    const parsedRate = parseExchangeRateToMicros(exchangeRateInput.value);
    if (!parsedRate || parsedRate < 1) {
      formError.value = 'Inserisci un tasso di cambio valido (es. 0,9250).';
      return;
    }
    rateMicros = parsedRate;
  }

  isSaving.value = true;
  try {
    const payload = {
      account: accountId.value,
      category: categoryId.value,
      expenseType: expenseTypeId.value,
      name: name.value,
      kind: kind.value,
      type: derivedType.value,
      originalAmountCents: cents,
      originalCurrency: currency.value,
      exchangeRateMicros: rateMicros,
      frequency: frequency.value,
      billingDay: Math.min(31, Math.max(1, Math.trunc(billingDay.value || 1))),
      nextRunDateYmd: nextRunDateYmd.value,
      active: active.value,
      autoPost: autoPost.value,
      note: note.value,
    };

    if (editingRule.value) {
      await financeStore.updateRecurringRule(editingRule.value.id, payload);
    } else {
      await financeStore.createRecurringRule(payload);
    }
    uiStore.closeRecurringModal();
  } catch (err) {
    formError.value = err instanceof Error ? err.message : 'Errore nel salvataggio della regola.';
  } finally {
    isSaving.value = false;
  }
}

async function handleDeleteRule(): Promise<void> {
  if (!editingRule.value) return;
  await financeStore.deleteRecurringRule(editingRule.value.id);
  uiStore.closeRecurringModal();
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="uiStore.isRecurringModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="uiStore.closeRecurringModal()"
    >
      <form
        class="w-full md:max-w-[480px] max-h-[92dvh] overflow-y-auto liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4"
        style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @submit.prevent="submitForm"
      >
        <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/30 md:hidden -mt-2 mb-1" />

        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-[var(--ink-primary)]">
            {{ editingRule ? 'Modifica Ricorrenza' : 'Nuova Ricorrenza' }}
          </h3>
          <button
            type="button"
            aria-label="Chiudi"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
            @click="uiStore.closeRecurringModal()"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Kind Segmented Toggle -->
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

        <!-- Name -->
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

        <!-- Amount + Currency -->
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
              :options="currencyOptions"
              aria-label="Valuta"
              :min-popover-width="150"
            />
          </div>
        </div>

        <!-- Exchange Rate & Live Conversion Preview when foreign currency selected -->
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
              {{ formatForeignCents(parsedAmountCents, currency) }} → ~{{
                formatCentsToEUR(estimatedAccountCents)
              }}
            </span>
          </div>
        </div>

        <!-- Account & Category -->
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Conto</label>
            <GlassSelect
              v-model="accountId"
              :options="accountOptions"
              aria-label="Conto"
              :min-popover-width="220"
            />
          </div>
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Categoria</label>
            <GlassSelect
              v-model="categoryId"
              :options="categoryOptions"
              aria-label="Categoria"
              :min-popover-width="220"
            />
          </div>
        </div>

        <!-- Expense Type Classification -->
        <div v-if="availableExpenseTypes.length > 0">
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
            Tipo / Classificazione (opzionale)
          </label>
          <GlassSelect
            v-model="expenseTypeId"
            :options="expenseTypeOptions"
            aria-label="Tipo di spesa"
            :min-popover-width="220"
          />
        </div>

        <!-- Frequency, Billing Day & Next Date -->
        <div class="grid grid-cols-3 gap-2.5">
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Frequenza</label>
            <GlassSelect
              v-model="frequency"
              :options="frequencyOptions"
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

        <!-- Note -->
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

        <!-- Behavior Toggles -->
        <div class="space-y-2 pt-1">
          <label class="flex items-center justify-between gap-3 cursor-pointer">
            <span class="text-xs font-medium text-[var(--ink-secondary)]">
              Registra automaticamente alla scadenza
            </span>
            <input
              v-model="autoPost"
              type="checkbox"
              class="h-4 w-4 accent-[#0066FF] rounded"
            />
          </label>
          <label class="flex items-center justify-between gap-3 cursor-pointer">
            <span class="text-xs font-medium text-[var(--ink-secondary)]">
              Regola attiva
            </span>
            <input
              v-model="active"
              type="checkbox"
              class="h-4 w-4 accent-[#0066FF] rounded"
            />
          </label>
        </div>

        <p v-if="formError" class="text-xs font-medium text-[#E11D48]">
          {{ formError }}
        </p>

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
    </div>
  </Teleport>
</template>
