import { computed, nextTick, ref, watch } from 'vue';
import { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { formatCentsToEUR, formatCentsToInputString, parseCurrencyInputToCents } from '@/domain/money';
import { hasChildAccounts, sanitizeParentAccountId } from '@/domain/taxonomy';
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
  const parentAccountId = ref('');
  const accountCurrency = ref<SupportedCurrency>('EUR');
  const accountInitialInput = ref('0,00');
  const accountColor = ref('#0066FF');
  const accountIncludeInNetWorth = ref(true);
  const accountError = ref<string | null>(null);
  let skipTypeWatcher = false;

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
  const editingAccountHasChildren = computed<boolean>(() =>
    Boolean(editingAccount.value && hasChildAccounts(editingAccount.value.id, financeStore.accounts)),
  );
  const parentAccountOptions = computed<GlassSelectOption[]>(() => {
    const base: GlassSelectOption[] = [
      { value: '', label: 'Nessuno (Conto principale)' },
    ];
    if (editingAccountHasChildren.value) return base;
    for (const acc of financeStore.activeAccounts) {
      if (acc.parent_account || acc.id === editingAccount.value?.id) continue;
      const accType = financeStore.resolveAccountType(acc);
      base.push({
        value: acc.id,
        label: acc.name,
        icon: resolveCategoryIcon(acc.icon || accType?.icon || 'landmark'),
        colorDot: acc.color || accType?.color || '#0066FF',
        badge: formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0),
      });
    }
    return base;
  });

  function applyPocketDefaults(parentId: string): void {
    const parentAcc = financeStore.accountById.get(parentId);
    const savingsType =
      financeStore.activeAccountTypes.find((t) => t.code === 'savings') ??
      financeStore.activeAccountTypes[0];
    if (savingsType) {
      accountTypeId.value = savingsType.id;
      accountColor.value = savingsType.color || parentAcc?.color || '#059669';
    }
    if (parentAcc) {
      accountCurrency.value = normalizeSupportedCurrency(parentAcc.currency);
      accountIncludeInNetWorth.value = financeStore.isAccountIncludedInNetWorth(parentAcc);
    }
  }

  watch(
    () => uiStore.isAccountModalOpen,
    (open) => {
      if (!open) return;
      skipTypeWatcher = true;
      accountError.value = null;
      const acc = editingAccount.value;
      if (acc) {
        const resolvedType = financeStore.resolveAccountType(acc);
        accountName.value = acc.name;
        accountTypeId.value = resolvedType?.id || financeStore.activeAccountTypes[0]?.id || '';
        parentAccountId.value = sanitizeParentAccountId(acc.id, acc.parent_account, financeStore.accounts);
        accountCurrency.value = normalizeSupportedCurrency(acc.currency);
        accountInitialInput.value = formatCentsToInputString(acc.initial_balance);
        accountColor.value = acc.color || resolvedType?.color || '#0066FF';
        accountIncludeInNetWorth.value = financeStore.isAccountIncludedInNetWorth(acc);
      } else {
        const firstType = financeStore.activeAccountTypes[0];
        const initialParent = sanitizeParentAccountId(
          null,
          uiStore.accountModalParentId,
          financeStore.accounts,
        );
        accountName.value = '';
        accountTypeId.value = firstType?.id ?? '';
        parentAccountId.value = initialParent;
        accountCurrency.value = 'EUR';
        accountInitialInput.value = '0,00';
        accountColor.value = firstType?.color || '#0066FF';
        accountIncludeInNetWorth.value = firstType?.include_in_net_worth ?? true;
        if (initialParent) {
          applyPocketDefaults(initialParent);
        }
      }
      void nextTick(() => {
        skipTypeWatcher = false;
      });
    },
  );

  watch(accountTypeId, (nextId, prevId) => {
    if (skipTypeWatcher || !uiStore.isAccountModalOpen || nextId === prevId) return;
    const selectedType = financeStore.accountTypeById.get(nextId);
    if (!selectedType) return;
    if (!editingAccount.value) accountColor.value = selectedType.color || '#0066FF';
    accountIncludeInNetWorth.value = selectedType.include_in_net_worth;
  });

  watch(parentAccountId, (nextParent, prevParent) => {
    if (skipTypeWatcher || !uiStore.isAccountModalOpen || editingAccount.value) return;
    if (nextParent && !prevParent) {
      skipTypeWatcher = true;
      applyPocketDefaults(nextParent);
      void nextTick(() => {
        skipTypeWatcher = false;
      });
    }
  });

  function closeAccountModal(): void {
    uiStore.isAccountModalOpen = false;
    uiStore.editingAccountId = null;
    uiStore.accountModalParentId = null;
  }

  async function submitAccount(): Promise<void> {
    accountError.value = null;
    if (!accountName.value.trim()) { accountError.value = 'Inserisci un nome per il conto.'; return; }
    const cents = parseCurrencyInputToCents(accountInitialInput.value || '0');
    if (cents === null) { accountError.value = 'Saldo iniziale non valido.'; return; }

    const selectedTypeObj = financeStore.accountTypeById.get(accountTypeId.value);
    const sanitizedParent = sanitizeParentAccountId(
      editingAccount.value?.id,
      parentAccountId.value,
      financeStore.accounts,
    );
    const payload = {
      name: accountName.value,
      type: selectedTypeObj?.code || 'checking',
      accountTypeId: accountTypeId.value,
      parentAccountId: sanitizedParent,
      icon: selectedTypeObj?.icon || editingAccount.value?.icon || (sanitizedParent ? 'piggy-bank' : 'landmark'),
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
    uiStore, accountName, accountTypeId, parentAccountId, accountCurrency, accountInitialInput,
    accountColor, accountIncludeInNetWorth, accountError, accountTypeOptions,
    parentAccountOptions, editingAccount, editingAccountHasChildren, closeAccountModal, submitAccount,
  };
}
