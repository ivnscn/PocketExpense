import { computed, onMounted, onUnmounted, watch } from 'vue';
import {
  BarChart3,
  Home,
  Landmark,
  Palette,
  Repeat,
  Target,
} from 'lucide-vue-next';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { useAuthStore } from '@/stores/auth';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore, type NavTab } from '@/stores/ui';

export const NAV_ITEMS: ReadonlyArray<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'recurring', label: 'Ricorrenti', icon: Repeat },
  { id: 'analytics', label: 'Analisi', icon: BarChart3 },
  { id: 'budgets', label: 'Budget', icon: Target },
  { id: 'accounts', label: 'Conti', icon: Landmark },
  { id: 'customize', label: 'Personalizza', icon: Palette },
];

function isInputFocused(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function useKeyboardShortcuts() {
  const authStore = useAuthStore();
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();
  const multiSelection = useMultiSelection();

  watch(
    () => uiStore.activeTab,
    () => {
      multiSelection.clearSelection();
    },
  );

  watch(
    () => uiStore.selectedAccountId,
    () => {
      multiSelection.closeContextMenu();
    },
  );

  watch(
    () => uiStore.customizationTab,
    () => {
      multiSelection.clearSelection();
    },
  );

  const isOffline = computed(
    () => !financeStore.syncStatus.isOnline || financeStore.syncStatus.state === 'offline',
  );

  const isSyncingOrPending = computed(
    () =>
      !isOffline.value &&
      (financeStore.syncStatus.state === 'syncing' || financeStore.syncStatus.pendingCount > 0),
  );

  const syncLabel = computed(() => {
    const s = financeStore.syncStatus;
    if (isOffline.value) {
      return s.pendingCount > 0 ? `Offline · ${s.pendingCount} in coda` : 'Offline';
    }
    return isSyncingOrPending.value ? 'Sincronizzazione...' : 'Sincronizzato';
  });

  function selectNavTab(tab: NavTab): void {
    uiStore.activeTab = tab;
    uiStore.isIpadSidebarOpen = false;
    uiStore.isMobileSettingsSheetOpen = false;
  }

  function handleGlobalKeydown(e: KeyboardEvent): void {
    if (!authStore.isAuthenticated || e.defaultPrevented) return;

    if (e.key === 'Escape') {
      if (multiSelection.contextMenu.value?.open) {
        e.preventDefault();
        multiSelection.closeContextMenu();
        return;
      }
      if (multiSelection.confirmDeleteState.value) {
        e.preventDefault();
        multiSelection.cancelDeleteConfirmation();
        return;
      }
      if (multiSelection.deleteGuardState.value) {
        e.preventDefault();
        multiSelection.closeDeleteGuard();
        return;
      }
      if (multiSelection.taxonomyEditorState.value.open) {
        e.preventDefault();
        multiSelection.closeTaxonomyEditor();
        return;
      }
      if (uiStore.hasAnyOpenModal) {
        e.preventDefault();
        uiStore.closeAllModals();
        return;
      }
      if (multiSelection.hasSelection.value) {
        e.preventDefault();
        multiSelection.clearSelection();
      }
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      uiStore.isCommandPaletteOpen = !uiStore.isCommandPaletteOpen;
      return;
    }

    if (isInputFocused(e.target)) return;

    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      uiStore.isCommandPaletteOpen = true;
      return;
    }

    if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      uiStore.openQuickTransaction('expense');
    }
  }

  onMounted(async () => {
    await authStore.init();
    window.addEventListener('keydown', handleGlobalKeydown);
  });

  onUnmounted(() => {
    window.removeEventListener('keydown', handleGlobalKeydown);
  });

  return {
    isOffline,
    isSyncingOrPending,
    syncLabel,
    selectNavTab,
  };
}
