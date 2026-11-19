<script setup lang="ts">
import {
  BarChart3,
  CheckCircle2,
  Home,
  Landmark,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  Sun,
  Target,
  Wallet,
  WifiOff,
} from 'lucide-vue-next';
import MobileSettingsSheet from '@/components/layout/MobileSettingsSheet.vue';
import { NAV_ITEMS } from '@/composables/useKeyboardShortcuts';
import { syncEngine } from '@/services/syncEngine';
import { useAuthStore } from '@/stores/auth';
import { useUiStore, type NavTab } from '@/stores/ui';

defineProps<{
  isOffline: boolean;
  isSyncingOrPending: boolean;
  syncLabel: string;
}>();

const emit = defineEmits<{
  (e: 'select-tab', tab: NavTab): void;
}>();

const authStore = useAuthStore();
const uiStore = useUiStore();

const LEFT_MOBILE_TABS: ReadonlyArray<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'recurring', label: 'Ricorrenti', icon: Repeat },
];

const RIGHT_MOBILE_TABS: ReadonlyArray<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'analytics', label: 'Analisi', icon: BarChart3 },
  { id: 'budgets', label: 'Budget', icon: Target },
  { id: 'accounts', label: 'Conti', icon: Landmark },
];
</script>

<template>
  <!-- Mobile & iPad Top Glass Header (< 1200px) -->
  <header
    class="sticky top-0 z-30 xl:hidden liquid-glass border-x-0 border-t-0 rounded-none px-3.5 sm:px-6"
    style="padding-top: env(safe-area-inset-top);"
  >
    <div class="h-14 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <button
          type="button"
          aria-label="Apri menu"
          class="hidden md:flex h-11 w-11 rounded-full items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] shrink-0"
          @click="uiStore.isIpadSidebarOpen = true"
        >
          <Menu class="h-5 w-5" />
        </button>
        <div class="h-8 w-8 rounded-xl bg-[#0066FF] text-white flex items-center justify-center md:hidden shrink-0">
          <Wallet class="h-4 w-4" />
        </div>
        <span class="font-bold text-base tracking-tight text-[var(--ink-primary)] truncate">
          {{
            NAV_ITEMS.find((n) => n.id === uiStore.activeTab)?.label
            || (uiStore.activeTab === 'transactions'
              ? 'Tutte le transazioni'
              : uiStore.activeTab === 'settings'
                ? 'Impostazioni'
                : 'PocketExpense')
          }}
        </span>
      </div>

      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          aria-label="Cerca"
          class="tactile-btn h-11 w-11 md:w-auto md:px-3.5 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center gap-2 text-xs font-medium text-[var(--ink-secondary)] shrink-0"
          @click="uiStore.isCommandPaletteOpen = true"
        >
          <Search class="h-4 w-4" />
          <span class="hidden md:inline">Cerca</span>
        </button>

        <button
          type="button"
          aria-label="Sincronizza"
          class="tactile-btn h-11 px-2.5 sm:px-3 rounded-full flex items-center gap-1.5 text-[11px] sm:text-xs font-medium shrink-0 transition-colors"
          :class="
            isOffline
              ? 'bg-[#E11D48]/10 text-[#E11D48] dark:text-rose-500 font-semibold'
              : isSyncingOrPending
                ? 'bg-[#D97706]/10 text-[#D97706] dark:text-amber-500 font-semibold'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
          "
          @click="syncEngine.syncAll()"
        >
          <WifiOff v-if="isOffline" class="h-3.5 w-3.5 text-[#E11D48] dark:text-rose-500 shrink-0" />
          <RefreshCw v-else-if="isSyncingOrPending" class="h-3.5 w-3.5 animate-spin text-[#D97706] dark:text-amber-500 shrink-0" />
          <CheckCircle2 v-else class="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
          <span class="whitespace-nowrap" :class="isOffline || isSyncingOrPending ? 'inline' : 'hidden sm:inline'">
            {{ syncLabel }}
          </span>
        </button>

        <button
          type="button"
          aria-label="Impostazioni"
          class="hidden md:flex relative tactile-btn h-11 w-11 rounded-full items-center justify-center shrink-0 transition-colors"
          :class="
            uiStore.activeTab === 'settings'
              ? 'bg-[#0066FF] text-white shadow-xs'
              : 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]'
          "
          @click="uiStore.openSettings()"
        >
          <Settings class="h-4 w-4" />
          <span
            v-if="!authStore.isVaultUnlocked"
            class="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#D97706] ring-2 ring-[var(--card-surface)]"
          />
        </button>

        <button
          type="button"
          aria-label="Cambia tema"
          class="tactile-btn h-11 w-11 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-primary)] shrink-0"
          @click="uiStore.cycleThemeMode()"
        >
          <Sun v-if="uiStore.isDark" class="h-4 w-4" />
          <Moon v-else class="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label="Personalizza e Impostazioni"
          class="md:hidden relative tactile-btn h-11 w-11 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center shrink-0 transition-colors"
          :class="
            uiStore.activeTab === 'settings' || uiStore.activeTab === 'customize'
              ? 'text-[#0066FF] dark:text-[#3B82F6]'
              : 'text-[var(--ink-primary)]'
          "
          @click="uiStore.isMobileSettingsSheetOpen = true"
        >
          <Settings class="h-4 w-4" />
          <span
            v-if="!authStore.isVaultUnlocked"
            class="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#D97706] ring-2 ring-[var(--card-surface)]"
          />
        </button>
      </div>
    </div>
  </header>

  <!-- iPhone Floating Bottom Liquid Glass Pill Tab Bar (< 768px) -->
  <nav
    aria-label="Navigazione principale"
    class="md:hidden fixed left-3 right-3 z-30 liquid-glass rounded-full px-1.5 h-16 flex items-center justify-between"
    style="bottom: calc(12px + env(safe-area-inset-bottom));"
  >
    <button
      v-for="tab in LEFT_MOBILE_TABS"
      :key="tab.id"
      type="button"
      class="tactile-btn flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
      :class="uiStore.activeTab === tab.id ? 'text-[#0066FF] dark:text-[#3B82F6]' : 'text-[var(--ink-muted)]'"
      @click="emit('select-tab', tab.id)"
    >
      <component :is="tab.icon" class="h-4.5 w-4.5" />
      <span>{{ tab.label }}</span>
    </button>

    <button
      type="button"
      aria-label="Nuova transazione"
      class="tactile-btn -mt-5 mx-1 h-13 w-13 shrink-0 rounded-full bg-[#0066FF] text-white flex items-center justify-center shadow-lg shadow-[#0066FF]/35 border-2 border-white/60 dark:border-white/20"
      @click="uiStore.openQuickTransaction('expense')"
    >
      <Plus class="h-6 w-6" />
    </button>

    <button
      v-for="tab in RIGHT_MOBILE_TABS"
      :key="tab.id"
      type="button"
      class="tactile-btn flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
      :class="uiStore.activeTab === tab.id ? 'text-[#0066FF] dark:text-[#3B82F6]' : 'text-[var(--ink-muted)]'"
      @click="emit('select-tab', tab.id)"
    >
      <component :is="tab.icon" class="h-4.5 w-4.5" />
      <span>{{ tab.label }}</span>
    </button>
  </nav>

  <MobileSettingsSheet />
</template>
