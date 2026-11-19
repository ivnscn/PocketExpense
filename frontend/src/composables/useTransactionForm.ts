import { computed, ref, watch } from 'vue';
import { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { formatCentsToEUR, parseCurrencyInputToCents } from '@/domain/money';
import { todayLocalYmd } from '@/domain/recurrence';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { TransactionType } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

export function useTransactionForm(onDesktopOpen?: () => void) {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();

  const txType = ref<TransactionType>('expense');
  const accountId = ref('');
  const toAccountId = ref('');
  const categoryId = ref('');
  const expenseTypeId = ref('');
  const note = ref('');
  const dateStr = ref('');
  const receiptBlob = ref<Blob | undefined>(undefined);
  const receiptFileName = ref('');
  const keypadRaw = ref('');
  const desktopExpr = ref('');
  const errorMsg = ref<string | null>(null);
  const isSaving = ref(false);

  const availableCategories = computed(() => {
    const target = txType.value === 'income' ? 'income' : 'expense';
    return financeStore.activeCategories
      .filter((c) => c.type === target || c.type === 'both')
      .sort((a, b) => {
        const diff = (a.type === target ? 0 : 1) - (b.type === target ? 0 : 1);
        return diff !== 0 ? diff : (a.sort_order ?? 9999) - (b.sort_order ?? 9999);
      });
  });

  const availableExpenseTypes = computed(() => {
    const target = txType.value === 'income' ? 'income' : 'expense';
    return financeStore.activeTransactionTypes.filter(
      (t) => t.applies_to === target || t.applies_to === 'both',
    );
  });

  function buildHierarchicalAccountOptions(
    excludeId?: string,
    includeGroup = true,
  ): GlassSelectOption[] {
    const sortedRoots = [...financeStore.rootActiveAccounts].sort(
      (a, b) =>
        (financeStore.isAccountIncludedInNetWorth(a) ? 0 : 1) -
        (financeStore.isAccountIncludedInNetWorth(b) ? 0 : 1),
    );
    const list: GlassSelectOption[] = [];
    for (const root of sortedRoots) {
      const group = includeGroup
        ? financeStore.isAccountIncludedInNetWorth(root)
          ? 'Nel patrimonio'
          : 'Esclusi dal patrimonio'
        : undefined;
      if (root.id !== excludeId) {
        const rootType = financeStore.resolveAccountType(root);
        list.push({
          value: root.id,
          label: root.name,
          icon: resolveCategoryIcon(root.icon || rootType?.icon || 'landmark'),
          colorDot: root.color || rootType?.color || '#0066FF',
          badge: formatCentsToEUR(financeStore.accountBalancesCents.get(root.id) ?? 0),
          group,
        });
      }
      for (const child of financeStore.childrenByParentId.get(root.id) ?? []) {
        if (child.id === excludeId) continue;
        const childType = financeStore.resolveAccountType(child);
        list.push({
          value: child.id,
          label: child.name,
          subtitle: `Pocket di ${root.name}`,
          indent: root.id !== excludeId,
          icon: resolveCategoryIcon(child.icon || childType?.icon || 'piggy-bank'),
          colorDot: child.color || childType?.color || '#059669',
          badge: formatCentsToEUR(financeStore.accountBalancesCents.get(child.id) ?? 0),
          group,
        });
      }
    }
    return list;
  }

  const accountOptions = computed<GlassSelectOption[]>(() =>
    buildHierarchicalAccountOptions(undefined, true),
  );

  const toAccountOptions = computed<GlassSelectOption[]>(() =>
    buildHierarchicalAccountOptions(accountId.value, false),
  );

  const categoryOptions = computed<GlassSelectOption[]>(() =>
    availableCategories.value.map((cat) => {
      const parentCat = cat.parent ? financeStore.categoryById.get(cat.parent) : undefined;
      return {
        value: cat.id,
        label: cat.name,
        subtitle: parentCat ? `Sottocategoria di ${parentCat.name}` : undefined,
        icon: resolveCategoryIcon(cat.icon),
        colorDot: cat.color || '#0066FF',
        group: cat.type === 'both' ? 'Entrate & Uscite' : cat.type === 'income' ? 'Entrate' : 'Uscite',
      };
    }),
  );

  const expenseTypeOptions = computed<GlassSelectOption[]>(() => [
    { value: '', label: 'Nessun tipo', group: 'Classificazione spesa' },
    ...availableExpenseTypes.value.map((t) => ({
      value: t.id,
      label: t.name,
      icon: resolveCategoryIcon(t.icon),
      colorDot: t.color || '#0066FF',
      group: t.applies_to === 'both' ? 'Generali' : 'Specifiche',
    })),
  ]);

  const mobileCents = computed(() =>
    keypadRaw.value ? parseCurrencyInputToCents(keypadRaw.value) : null,
  );
  const desktopCents = computed(() =>
    desktopExpr.value.trim() ? parseCurrencyInputToCents(desktopExpr.value) : null,
  );
  const isDesktopViewport = () => typeof window !== 'undefined' && window.innerWidth >= 768;

  const keypadDisplay = computed(() => {
    if (!keypadRaw.value) return '0,00 €';
    if (keypadRaw.value.endsWith(',')) return `${keypadRaw.value}00 €`;
    return mobileCents.value !== null ? formatCentsToEUR(mobileCents.value) : `${keypadRaw.value} €`;
  });

  function resetForm(): void {
    txType.value = uiStore.quickTxInitialType;
    const preferredAccount =
      uiStore.quickTxFromAccountId && financeStore.accountById.has(uiStore.quickTxFromAccountId)
        ? uiStore.quickTxFromAccountId
        : uiStore.selectedAccountId !== 'all'
          ? uiStore.selectedAccountId
          : financeStore.activeAccounts[0]?.id ?? '';
    accountId.value = preferredAccount;
    const presetTo =
      uiStore.quickTxToAccountId &&
      uiStore.quickTxToAccountId !== preferredAccount &&
      financeStore.accountById.has(uiStore.quickTxToAccountId)
        ? uiStore.quickTxToAccountId
        : null;
    toAccountId.value =
      presetTo ??
      financeStore.activeAccounts.find((a) => a.id !== preferredAccount)?.id ??
      preferredAccount;
    categoryId.value = availableCategories.value[0]?.id ?? '';
    expenseTypeId.value = '';
    note.value = '';
    dateStr.value = todayLocalYmd();
    keypadRaw.value = '';
    desktopExpr.value = '';
    receiptBlob.value = undefined;
    receiptFileName.value = '';
    errorMsg.value = null;
  }

  watch(
    () => uiStore.isQuickTxModalOpen,
    (open) => {
      if (!open) return;
      resetForm();
      if (isDesktopViewport()) onDesktopOpen?.();
    },
  );

  watch(txType, () => {
    if (!availableCategories.value.find((c) => c.id === categoryId.value)) {
      categoryId.value = availableCategories.value[0]?.id ?? '';
    }
    if (!availableExpenseTypes.value.find((t) => t.id === expenseTypeId.value)) {
      expenseTypeId.value = '';
    }
  });

  watch(accountId, (newAccId) => {
    if (toAccountId.value === newAccId) {
      const alt = financeStore.activeAccounts.find((a) => a.id !== newAccId);
      if (alt) toAccountId.value = alt.id;
    }
  });

  const clearReceipt = () => {
    receiptBlob.value = undefined;
    receiptFileName.value = '';
  };

  function pressKeypad(key: string): void {
    errorMsg.value = null;
    if (key === 'back') {
      keypadRaw.value = keypadRaw.value.slice(0, -1);
      return;
    }
    if (key === ',') {
      if (!keypadRaw.value.includes(',')) {
        keypadRaw.value = keypadRaw.value ? `${keypadRaw.value},` : '0,';
      }
      return;
    }
    const parts = keypadRaw.value.split(',');
    if (parts.length === 2 && (parts[1]?.length ?? 0) >= 2) return;
    if (keypadRaw.value === '0') {
      keypadRaw.value = key;
      return;
    }
    if (keypadRaw.value.length < 10) keypadRaw.value += key;
  }

  function handleFileChange(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) { clearReceipt(); return; }
    if (file.size > 5 * 1024 * 1024) {
      errorMsg.value = 'Il file allegato supera il limite di 5 MB.';
      return;
    }
    receiptBlob.value = file;
    receiptFileName.value = file.name;
  }

  async function handleSubmit(): Promise<void> {
    errorMsg.value = null;
    const cents = isDesktopViewport() ? desktopCents.value : mobileCents.value;
    if (!cents || cents < 1) {
      errorMsg.value = 'Inserisci un importo valido maggiore di 0,00 €.';
      return;
    }
    if (!accountId.value) { errorMsg.value = 'Seleziona un conto.'; return; }
    if (txType.value === 'transfer' && (!toAccountId.value || toAccountId.value === accountId.value)) {
      errorMsg.value = 'Seleziona un conto di destinazione diverso.';
      return;
    }

    isSaving.value = true;
    try {
      const todayStr = todayLocalYmd();
      const dateIso =
        dateStr.value && dateStr.value !== todayStr
          ? new Date(`${dateStr.value}T12:00:00`).toISOString()
          : new Date().toISOString();

      await financeStore.createTransaction({
        account: accountId.value,
        to_account: txType.value === 'transfer' ? toAccountId.value : '',
        category: txType.value === 'transfer' ? '' : categoryId.value,
        type: txType.value,
        expenseType: txType.value === 'transfer' ? '' : expenseTypeId.value,
        tags: txType.value === 'transfer' || !expenseTypeId.value ? [] : [expenseTypeId.value],
        amountCents: cents,
        dateIso,
        note: note.value,
        receiptBlob: receiptBlob.value,
        receiptFileName: receiptFileName.value,
      });
      uiStore.closeQuickTransaction();
    } catch (err) {
      errorMsg.value = err instanceof Error ? err.message : 'Errore nel salvataggio.';
    } finally {
      isSaving.value = false;
    }
  }

  return {
    txType, accountId, toAccountId, categoryId, expenseTypeId, note, dateStr,
    receiptBlob, receiptFileName, desktopExpr, errorMsg, isSaving,
    availableCategories, availableExpenseTypes, accountOptions, toAccountOptions,
    categoryOptions, expenseTypeOptions, keypadDisplay,
    clearReceipt, pressKeypad, handleFileChange, handleSubmit,
  };
}
