import { computed, ref, watch } from 'vue';
import { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { formatCentsToInputString, parseCurrencyInputToCents } from '@/domain/money';
import { defaultMonthRange } from '@/domain/recurrence';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { BudgetPeriod, BudgetScopeType } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

export const BUDGET_SCOPE_OPTIONS: ReadonlyArray<GlassSelectOption<BudgetScopeType>> = [
  { value: 'single_category', label: 'Categoria singola' },
  { value: 'multi_category', label: 'Multi-categoria' },
  { value: 'expense_type', label: 'Tipo di spesa' },
];

export const BUDGET_PERIOD_OPTIONS: ReadonlyArray<GlassSelectOption<BudgetPeriod>> = [
  { value: 'weekly', label: 'Settimanale' },
  { value: 'monthly', label: 'Mensile' },
  { value: 'quarterly', label: 'Trimestrale' },
  { value: 'yearly', label: 'Annuale' },
  { value: 'custom_range', label: 'Intervallo personalizzato' },
];

export function useBudgetForm() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();
  const { requestDeleteConfirmation } = useMultiSelection();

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
  const editingBudget = computed(() =>
    uiStore.editingBudgetId
      ? financeStore.budgets.find((b) => b.id === uiStore.editingBudgetId) ?? null
      : null,
  );

  watch(
    () => uiStore.isBudgetModalOpen,
    (open) => {
      if (!open) return;
      budgetError.value = null;
      const defRange = defaultMonthRange();
      const b = editingBudget.value;
      if (b) {
        budgetName.value = b.name || '';
        budgetScope.value = b.scope_type || 'single_category';
        budgetCategoryId.value = b.category || expenseCategories.value[0]?.id || '';
        budgetCategoryIds.value = b.category_ids?.length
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
    budgetCategoryIds.value = budgetCategoryIds.value.includes(catId)
      ? budgetCategoryIds.value.filter((id) => id !== catId)
      : [...budgetCategoryIds.value, catId];
  }

  function closeBudgetModal(): void {
    uiStore.isBudgetModalOpen = false;
    uiStore.editingBudgetId = null;
  }

  async function submitBudget(): Promise<void> {
    budgetError.value = null;
    const cents = parseCurrencyInputToCents(budgetLimitInput.value);
    if (!cents || cents < 1) { budgetError.value = 'Inserisci un limite valido.'; return; }
    if (budgetScope.value === 'single_category' && !budgetCategoryId.value) {
      budgetError.value = 'Seleziona una categoria.'; return;
    }
    if (budgetScope.value === 'multi_category' && budgetCategoryIds.value.length === 0) {
      budgetError.value = 'Seleziona almeno una categoria.'; return;
    }
    if (budgetScope.value === 'expense_type' && !budgetExpenseTypeId.value) {
      budgetError.value = 'Seleziona un tipo di spesa.'; return;
    }
    if (budgetPeriod.value === 'custom_range') {
      if (!budgetStartDate.value || !budgetEndDate.value) {
        budgetError.value = 'Specifica data di inizio e fine per il budget personalizzato.'; return;
      }
      if (budgetEndDate.value < budgetStartDate.value) {
        budgetError.value = 'La data di fine deve essere successiva alla data di inizio.'; return;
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

  const isEditingArchived = computed(() => Boolean(editingBudget.value?.archived));

  async function handleToggleArchiveEditingBudget(): Promise<void> {
    if (!editingBudget.value) return;
    const budgetId = editingBudget.value.id;
    await financeStore.toggleArchiveBudget(budgetId);
    closeBudgetModal();
  }

  function handleDeleteEditingBudget(): void {
    if (!editingBudget.value) return;
    const budgetId = editingBudget.value.id;
    closeBudgetModal();
    requestDeleteConfirmation('budgets', [budgetId]);
  }

  return {
    uiStore, budgetName, budgetScope, budgetCategoryId, budgetCategoryIds, budgetExpenseTypeId,
    budgetLimitInput, budgetPeriod, budgetStartDate, budgetEndDate, budgetRollover, budgetError,
    expenseCategories, budgetCategoryOptions, budgetExpenseTypeOptions, editingBudget,
    isEditingArchived,
    toggleMultiCategory, closeBudgetModal, submitBudget,
    handleToggleArchiveEditingBudget, handleDeleteEditingBudget,
  };
}
