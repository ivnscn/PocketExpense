import { computed, ref, watch } from 'vue';
import { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { formatCentsToInputString, parseCurrencyInputToCents } from '@/domain/money';
import { normalizeSupportedCurrency } from '@/domain/validation';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { SupportedCurrency } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

export const CURRENCY_OPTIONS: ReadonlyArray<GlassSelectOption<SupportedCurrency>> = [
  { value: 'EUR', label: 'EUR (€)', badge: '€' },
  { value: 'USD', label: 'USD ($)', badge: '$' },
  { value: 'GBP', label: 'GBP (£)', badge: '£' },
  { value: 'CHF', label: 'CHF', badge: 'CHF' },
];

export function useAccountForm() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();

  const accountName = ref('');
  const accountTypeId = ref('');
  const accountCurrency = ref<SupportedCurrency>('EUR');
  const accountInitialInput = ref('0,00');
  const accountColor = ref('#0066FF');
  const accountIncludeInNetWorth = ref(true);
  const accountError = ref<string | null>(null);

  const accountTypeOptions = computed<GlassSelectOption[]>(() =>
    financeStore.activeAccountTypes.map((t) => ({
      value: t.id,
      label: t.name,
      icon: resolveCategoryIcon(t.icon),
      colorDot: t.color || '#0066FF',
      badge: t.include_in_net_worth ? 'Patrimonio' : 'Escluso',
    })),
  );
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
      const acc = editingAccount.value;
      if (acc) {
        const resolvedType = financeStore.resolveAccountType(acc);
        accountName.value = acc.name;
        accountTypeId.value = resolvedType?.id || financeStore.activeAccountTypes[0]?.id || '';
        accountCurrency.value = normalizeSupportedCurrency(acc.currency);
        accountInitialInput.value = formatCentsToInputString(acc.initial_balance);
        accountColor.value = acc.color || resolvedType?.color || '#0066FF';
        accountIncludeInNetWorth.value = financeStore.isAccountIncludedInNetWorth(acc);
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
    if (!editingAccount.value) accountColor.value = selectedType.color || '#0066FF';
    accountIncludeInNetWorth.value = selectedType.include_in_net_worth;
  });

  function closeAccountModal(): void {
    uiStore.isAccountModalOpen = false;
    uiStore.editingAccountId = null;
  }

  async function submitAccount(): Promise<void> {
    accountError.value = null;
    if (!accountName.value.trim()) { accountError.value = 'Inserisci un nome per il conto.'; return; }
    const cents = parseCurrencyInputToCents(accountInitialInput.value || '0');
    if (cents === null) { accountError.value = 'Saldo iniziale non valido.'; return; }

    const selectedTypeObj = financeStore.accountTypeById.get(accountTypeId.value);
    const payload = {
      name: accountName.value,
      type: selectedTypeObj?.code || 'checking',
      accountTypeId: accountTypeId.value,
      icon: selectedTypeObj?.icon || editingAccount.value?.icon || 'landmark',
      includeInNetWorth: accountIncludeInNetWorth.value,
      initialBalanceCents: cents,
      currency: accountCurrency.value,
      color: accountColor.value,
    };

    if (editingAccount.value) {
      await financeStore.updateAccount(editingAccount.value.id, payload);
    } else {
      await financeStore.createAccount(payload);
    }
    closeAccountModal();
  }

  return {
    uiStore, accountName, accountTypeId, accountCurrency, accountInitialInput,
    accountColor, accountIncludeInNetWorth, accountError, accountTypeOptions,
    editingAccount, closeAccountModal, submitAccount,
  };
}
