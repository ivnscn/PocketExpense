import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import type { RecurringKind, TransactionType } from '@/types/models';

export type ThemeMode = 'system' | 'light' | 'dark';
export type NavTab =
  | 'home'
  | 'transactions'
  | 'recurring'
  | 'analytics'
  | 'budgets'
  | 'accounts'
  | 'customize'
  | 'settings';
export type CustomizationTab =
  | 'categories'
  | 'account_types'
  | 'transaction_types'
  | 'budget_types';
export type SettingsTab = 'security' | 'tokens' | 'backup';

const THEME_STORAGE_KEY = 'pocketexpense_theme';

export const useUiStore = defineStore('ui', () => {
  const savedTheme = (typeof localStorage !== 'undefined'
    ? localStorage.getItem(THEME_STORAGE_KEY)
    : null) as ThemeMode | null;

  const themeMode = ref<ThemeMode>(
    savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system'
      ? savedTheme
      : 'system',
  );

  const systemPrefersDark = ref<boolean>(
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );

  if (typeof window !== 'undefined') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', (ev) => {
      systemPrefersDark.value = ev.matches;
    });
  }

  const isDark = computed<boolean>(() => {
    if (themeMode.value === 'dark') return true;
    if (themeMode.value === 'light') return false;
    return systemPrefersDark.value;
  });

  function applyTheme(dark: boolean): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', dark ? '#0B0D10' : '#F4F5F7');
    }
  }

  watch(
    isDark,
    (dark) => {
      applyTheme(dark);
    },
    { immediate: true },
  );

  function setThemeMode(mode: ThemeMode): void {
    themeMode.value = mode;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  }

  function cycleThemeMode(): void {
    if (themeMode.value === 'system') {
      setThemeMode(isDark.value ? 'light' : 'dark');
    } else if (themeMode.value === 'dark') {
      setThemeMode('light');
    } else {
      setThemeMode('dark');
    }
  }

  const activeTab = ref<NavTab>('home');
  const previousTab = ref<NavTab>('home');
  const customizationTab = ref<CustomizationTab>('categories');
  const settingsTab = ref<SettingsTab>('security');
  const selectedAccountId = ref<string>('all');
  const includeChildAccountsInView = ref<boolean>(true);
  const isIpadSidebarOpen = ref<boolean>(false);
  const isMobileSettingsSheetOpen = ref<boolean>(false);

  const isQuickTxModalOpen = ref<boolean>(false);
  const editingTransactionId = ref<string | null>(null);
  const quickTxInitialType = ref<TransactionType>('expense');
  const quickTxFromAccountId = ref<string | null>(null);
  const quickTxToAccountId = ref<string | null>(null);

  const isCommandPaletteOpen = ref<boolean>(false);
  const isBudgetModalOpen = ref<boolean>(false);
  const editingBudgetId = ref<string | null>(null);
  const isAccountModalOpen = ref<boolean>(false);
  const editingAccountId = ref<string | null>(null);
  const accountModalParentId = ref<string | null>(null);
  const isRecurringModalOpen = ref<boolean>(false);
  const editingRecurringRuleId = ref<string | null>(null);
  const recurringModalInitialKind = ref<RecurringKind>('subscription');
  const previewReceiptTxId = ref<string | null>(null);
  const inspectedTransactionId = ref<string | null>(null);
  const isSecurityVaultModalOpen = ref<boolean>(false);
  const isDashboardCustomizerOpen = ref<boolean>(false);

  const hasAnyOpenModal = computed<boolean>(
    () =>
      isQuickTxModalOpen.value ||
      isCommandPaletteOpen.value ||
      isBudgetModalOpen.value ||
      isAccountModalOpen.value ||
      isRecurringModalOpen.value ||
      Boolean(previewReceiptTxId.value) ||
      Boolean(inspectedTransactionId.value) ||
      isSecurityVaultModalOpen.value ||
      isDashboardCustomizerOpen.value ||
      isIpadSidebarOpen.value ||
      isMobileSettingsSheetOpen.value,
  );

  function openAllTransactions(fromTab?: NavTab): void {
    previousTab.value = fromTab ?? (activeTab.value !== 'transactions' ? activeTab.value : 'home');
    activeTab.value = 'transactions';
    isIpadSidebarOpen.value = false;
    isMobileSettingsSheetOpen.value = false;
  }

  function closeAllTransactions(): void {
    activeTab.value = previousTab.value || 'home';
  }

  function openTransactionDetail(txId: string): void { inspectedTransactionId.value = txId; }
  function closeTransactionDetail(): void { inspectedTransactionId.value = null; }

  function openCustomization(tab?: CustomizationTab): void {
    if (tab) customizationTab.value = tab;
    activeTab.value = 'customize';
    isIpadSidebarOpen.value = false;
    isMobileSettingsSheetOpen.value = false;
  }

  function openSettings(tab?: SettingsTab): void {
    if (tab) settingsTab.value = tab;
    activeTab.value = 'settings';
    isIpadSidebarOpen.value = false;
    isMobileSettingsSheetOpen.value = false;
    isSecurityVaultModalOpen.value = false;
  }

  function openQuickTransaction(
    type: TransactionType = 'expense',
    preset?: { fromAccountId?: string; toAccountId?: string },
  ): void {
    editingTransactionId.value = null;
    quickTxInitialType.value = type;
    quickTxFromAccountId.value = preset?.fromAccountId ?? null;
    quickTxToAccountId.value = preset?.toAccountId ?? null;
    isQuickTxModalOpen.value = true;
  }

  function openEditTransaction(txId: string): void {
    inspectedTransactionId.value = null;
    editingTransactionId.value = txId;
    quickTxFromAccountId.value = null;
    quickTxToAccountId.value = null;
    isQuickTxModalOpen.value = true;
  }

  function closeQuickTransaction(): void {
    isQuickTxModalOpen.value = false;
    editingTransactionId.value = null;
    quickTxFromAccountId.value = null;
    quickTxToAccountId.value = null;
  }

  function openBudgetModal(budgetId: string | null = null): void {
    editingBudgetId.value = budgetId;
    isBudgetModalOpen.value = true;
  }

  function openAccountModal(accountId: string | null = null, parentAccountId: string | null = null): void {
    editingAccountId.value = accountId;
    accountModalParentId.value = accountId ? null : parentAccountId;
    isAccountModalOpen.value = true;
  }

  function openRecurringModal(ruleId: string | null = null, initialKind: RecurringKind = 'subscription'): void {
    editingRecurringRuleId.value = ruleId;
    recurringModalInitialKind.value = initialKind;
    isRecurringModalOpen.value = true;
  }

  function closeRecurringModal(): void {
    isRecurringModalOpen.value = false;
    editingRecurringRuleId.value = null;
  }

  function openReceiptPreview(txId: string): void { previewReceiptTxId.value = txId; }
  function closeReceiptPreview(): void { previewReceiptTxId.value = null; }
  function openSecurityVaultModal(): void { openSettings('security'); }
  function closeSecurityVaultModal(): void { isSecurityVaultModalOpen.value = false; }
  function openDashboardCustomizer(): void { isDashboardCustomizerOpen.value = true; }
  function closeDashboardCustomizer(): void { isDashboardCustomizerOpen.value = false; }

  function closeAllModals(): void {
    isQuickTxModalOpen.value = false;
    editingTransactionId.value = null;
    quickTxFromAccountId.value = null;
    quickTxToAccountId.value = null;
    isCommandPaletteOpen.value = false;
    isBudgetModalOpen.value = false;
    editingBudgetId.value = null;
    isAccountModalOpen.value = false;
    editingAccountId.value = null;
    accountModalParentId.value = null;
    isRecurringModalOpen.value = false;
    editingRecurringRuleId.value = null;
    previewReceiptTxId.value = null;
    inspectedTransactionId.value = null;
    isSecurityVaultModalOpen.value = false;
    isDashboardCustomizerOpen.value = false;
    isIpadSidebarOpen.value = false;
    isMobileSettingsSheetOpen.value = false;
  }

  return {
    themeMode, isDark, setThemeMode, cycleThemeMode,
    activeTab, previousTab, customizationTab, settingsTab, selectedAccountId, includeChildAccountsInView,
    isIpadSidebarOpen, isMobileSettingsSheetOpen,
    isQuickTxModalOpen, editingTransactionId, quickTxInitialType, quickTxFromAccountId, quickTxToAccountId,
    isCommandPaletteOpen, isBudgetModalOpen, editingBudgetId,
    isAccountModalOpen, editingAccountId, accountModalParentId,
    isRecurringModalOpen, editingRecurringRuleId, recurringModalInitialKind,
    previewReceiptTxId, inspectedTransactionId, isSecurityVaultModalOpen, isDashboardCustomizerOpen,
    hasAnyOpenModal,
    openAllTransactions, closeAllTransactions, openTransactionDetail, closeTransactionDetail,
    openCustomization, openSettings, openQuickTransaction, openEditTransaction, closeQuickTransaction,
    openBudgetModal, openAccountModal, openRecurringModal, closeRecurringModal,
    openReceiptPreview, closeReceiptPreview, openSecurityVaultModal, closeSecurityVaultModal,
    openDashboardCustomizer, closeDashboardCustomizer, closeAllModals,
  };
});
