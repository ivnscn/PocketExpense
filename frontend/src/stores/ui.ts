import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import type { TransactionType } from '@/types/models';

export type ThemeMode = 'system' | 'light' | 'dark';
export type NavTab = 'home' | 'analytics' | 'budgets' | 'accounts';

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
  const selectedAccountId = ref<string>('all');
  const isIpadSidebarOpen = ref<boolean>(false);

  const isQuickTxModalOpen = ref<boolean>(false);
  const quickTxInitialType = ref<TransactionType>('expense');

  const isCommandPaletteOpen = ref<boolean>(false);
  const isBudgetModalOpen = ref<boolean>(false);
  const isAccountModalOpen = ref<boolean>(false);

  function openQuickTransaction(type: TransactionType = 'expense'): void {
    quickTxInitialType.value = type;
    isQuickTxModalOpen.value = true;
  }

  function closeQuickTransaction(): void {
    isQuickTxModalOpen.value = false;
  }

  function closeAllModals(): void {
    isQuickTxModalOpen.value = false;
    isCommandPaletteOpen.value = false;
    isBudgetModalOpen.value = false;
    isAccountModalOpen.value = false;
    isIpadSidebarOpen.value = false;
  }

  return {
    themeMode,
    isDark,
    setThemeMode,
    cycleThemeMode,
    activeTab,
    selectedAccountId,
    isIpadSidebarOpen,
    isQuickTxModalOpen,
    quickTxInitialType,
    isCommandPaletteOpen,
    isBudgetModalOpen,
    isAccountModalOpen,
    openQuickTransaction,
    closeQuickTransaction,
    closeAllModals,
  };
});
