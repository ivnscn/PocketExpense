import { computed, ref, watch } from 'vue';
import { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import {
  DEFAULT_RATE_MICROS,
  computeConvertedAmountCents,
  formatCentsToInputString,
  formatMicrosToRateInput,
  parseCurrencyInputToCents,
  parseExchangeRateToMicros,
} from '@/domain/money';
import { todayLocalYmd } from '@/domain/recurrence';
import { clampBillingDay } from '@/domain/validation';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type {
  RecurringFrequency,
  RecurringKind,
  RecurringRuleType,
  SupportedCurrency,
} from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

export const RECURRING_CURRENCY_OPTIONS: ReadonlyArray<GlassSelectOption<SupportedCurrency>> = [
  { value: 'EUR', label: 'EUR (€)', badge: '€' },
  { value: 'USD', label: 'USD ($)', badge: '$' },
  { value: 'GBP', label: 'GBP (£)', badge: '£' },
  { value: 'CHF', label: 'CHF', badge: 'CHF' },
];

export const RECURRING_FREQUENCY_OPTIONS: ReadonlyArray<GlassSelectOption<RecurringFrequency>> = [
  { value: 'weekly', label: 'Settimanale' },
  { value: 'monthly', label: 'Mensile' },
  { value: 'quarterly', label: 'Trimestrale' },
  { value: 'yearly', label: 'Annuale' },
];

export function useRecurringRuleForm() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();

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
  const parsedRateMicros = computed<number>(() =>
    isCrossCurrency.value
      ? (parseExchangeRateToMicros(exchangeRateInput.value) ?? DEFAULT_RATE_MICROS[currency.value])
      : 1_000_000,
  );
  const estimatedAccountCents = computed<number>(() => {
    if (!parsedAmountCents.value || parsedAmountCents.value < 1) return 0;
    return computeConvertedAmountCents(
      parsedAmountCents.value,
      currency.value,
      selectedAccountCurrency.value,
      parsedRateMicros.value,
    );
  });

  watch(
    () => uiStore.isRecurringModalOpen,
    (open) => {
      if (!open) return;
      formError.value = null;
      const r = editingRule.value;
      if (r) {
        name.value = r.name;
        kind.value = r.kind;
        amountInput.value = formatCentsToInputString(r.original_amount);
        currency.value = r.original_currency;
        exchangeRateInput.value = formatMicrosToRateInput(
          r.exchange_rate_micros > 0 ? r.exchange_rate_micros : DEFAULT_RATE_MICROS[r.original_currency],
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
        billingDay.value = Number.parseInt(today.slice(8, 10), 10) || 1;
        nextRunDateYmd.value = today;
        active.value = true;
        autoPost.value = true;
        note.value = '';
      }
    },
  );

  watch(kind, () => {
    if (!availableCategories.value.find((c) => c.id === categoryId.value)) {
      categoryId.value = availableCategories.value[0]?.id ?? '';
    }
    if (!availableExpenseTypes.value.find((t) => t.id === expenseTypeId.value)) {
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
      if (day >= 1 && day <= 31) billingDay.value = day;
    }
  });

  async function submitForm(): Promise<void> {
    if (isSaving.value) return;
    formError.value = null;
    if (!name.value.trim()) { formError.value = 'Inserisci un nome per la ricorrenza.'; return; }
    const cents = parseCurrencyInputToCents(amountInput.value);
    if (!cents || cents < 1) { formError.value = 'Inserisci un importo valido maggiore di zero.'; return; }
    if (!accountId.value) { formError.value = 'Seleziona un conto.'; return; }
    if (!categoryId.value) { formError.value = 'Seleziona una categoria.'; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRunDateYmd.value)) {
      formError.value = 'Seleziona una data di prossimo addebito valida.'; return;
    }

    let rateMicros = 1_000_000;
    if (isCrossCurrency.value) {
      const parsedRate = parseExchangeRateToMicros(exchangeRateInput.value);
      if (!parsedRate || parsedRate < 1) {
        formError.value = 'Inserisci un tasso di cambio valido (es. 0,9250).'; return;
      }
      rateMicros = parsedRate;
    }

    isSaving.value = true;
    try {
      const payload = {
        account: accountId.value, category: categoryId.value, expenseType: expenseTypeId.value,
        name: name.value, kind: kind.value, type: derivedType.value,
        originalAmountCents: cents, originalCurrency: currency.value, exchangeRateMicros: rateMicros,
        frequency: frequency.value, billingDay: clampBillingDay(billingDay.value),
        nextRunDateYmd: nextRunDateYmd.value, active: active.value, autoPost: autoPost.value, note: note.value,
      };
      if (editingRule.value) await financeStore.updateRecurringRule(editingRule.value.id, payload);
      else await financeStore.createRecurringRule(payload);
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

  return {
    uiStore, name, kind, amountInput, currency, exchangeRateInput, accountId, categoryId,
    expenseTypeId, frequency, billingDay, nextRunDateYmd, active, autoPost, note,
    formError, isSaving, editingRule, availableExpenseTypes, accountOptions, categoryOptions,
    expenseTypeOptions, selectedAccountCurrency, isCrossCurrency, parsedAmountCents,
    estimatedAccountCents, submitForm, handleDeleteRule,
  };
}
