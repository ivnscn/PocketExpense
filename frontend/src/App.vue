<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue';
import {
  BarChart3,
  CheckCircle2,
  Home,
  Landmark,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Tag,
  Target,
  Wallet,
  WifiOff,
  X,
} from 'lucide-vue-next';
import AccountsOverviewCard from '@/components/AccountsOverviewCard.vue';
import AnalyticsView from '@/components/AnalyticsView.vue';
import AuthView from '@/components/AuthView.vue';
import BudgetAccountModals from '@/components/BudgetAccountModals.vue';
import BudgetProgressCard from '@/components/BudgetProgressCard.vue';
import CashflowChartCard from '@/components/CashflowChartCard.vue';
import CommandPaletteModal from '@/components/CommandPaletteModal.vue';
import CustomizationView from '@/components/CustomizationView.vue';
import HeroBalanceCard from '@/components/HeroBalanceCard.vue';
import QuickTransactionModal from '@/components/QuickTransactionModal.vue';
import ReceiptPreviewModal from '@/components/ReceiptPreviewModal.vue';
import RecurringRuleModal from '@/components/RecurringRuleModal.vue';
import RecurringView from '@/components/RecurringView.vue';
import SecurityVaultModal from '@/components/SecurityVaultModal.vue';
import TransactionFeedCard from '@/components/TransactionFeedCard.vue';
import { syncEngine } from '@/services/syncEngine';
import { useAuthStore } from '@/stores/auth';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore, type NavTab } from '@/stores/ui';
import { formatCentsToEUR } from '@/utils/currency';

const authStore = useAuthStore();
const financeStore = useFinanceStore();
const uiStore = useUiStore();

const NAV_ITEMS: ReadonlyArray<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'recurring', label: 'Ricorrenti', icon: Repeat },
  { id: 'analytics', label: 'Analisi', icon: BarChart3 },
  { id: 'budgets', label: 'Budget', icon: Target },
  { id: 'accounts', label: 'Conti', icon: Landmark },
  { id: 'settings', label: 'Personalizza', icon: SlidersHorizontal },
];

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
  if (isSyncingOrPending.value) {
    return 'Sincronizzazione...';
  }
  return 'Sincronizzato';
});

function isInputFocused(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

function handleGlobalKeydown(e: KeyboardEvent): void {
  if (!authStore.isAuthenticated || e.defaultPrevented) return;

  if (e.key === 'Escape') {
    uiStore.closeAllModals();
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

function selectNavTab(tab: NavTab): void {
  uiStore.activeTab = tab;
  uiStore.isIpadSidebarOpen = false;
  uiStore.isMobileSettingsSheetOpen = false;
}
</script>

<template>
  <AuthView v-if="!authStore.isAuthenticated" />

  <div v-else class="min-h-dvh w-full flex">
    <!-- Mac Persistent Liquid Glass Sidebar (>= 1200px) -->
    <aside
      class="hidden xl:flex flex-col justify-between w-[240px] shrink-0 sticky top-0 h-dvh p-4 border-r border-[var(--card-border)] liquid-glass rounded-none"
    >
      <div class="space-y-6 overflow-y-auto no-scrollbar pr-0.5">
        <div class="flex items-center justify-between px-2 pt-1">
          <div class="flex items-center gap-2.5">
            <div class="h-9 w-9 rounded-xl bg-[#0066FF] text-white flex items-center justify-center shadow-sm">
              <Wallet class="h-4.5 w-4.5" />
            </div>
            <span class="font-bold text-base tracking-tight text-[var(--ink-primary)]">
              PocketExpense
            </span>
          </div>
        </div>

        <!-- Quick Command Palette Trigger -->
        <button
          type="button"
          class="tactile-btn w-full h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-muted)] flex items-center justify-between"
          @click="uiStore.isCommandPaletteOpen = true"
        >
          <span class="inline-flex items-center gap-2">
            <Search class="h-3.5 w-3.5" />
            Cerca...
          </span>
          <kbd class="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[10px] font-mono text-[var(--ink-secondary)]">
            ⌘K
          </kbd>
        </button>

        <!-- Primary Navigation -->
        <nav class="space-y-1">
          <button
            v-for="item in NAV_ITEMS"
            :key="item.id"
            type="button"
            class="tactile-btn w-full h-11 px-3 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors"
            :class="
              uiStore.activeTab === item.id
                ? 'bg-[#0066FF] text-white shadow-sm'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]'
            "
            @click="selectNavTab(item.id)"
          >
            <component :is="item.icon" class="h-4 w-4 shrink-0" />
            <span>{{ item.label }}</span>
          </button>
        </nav>

        <!-- Quick Account Switcher -->
        <div class="space-y-1.5">
          <div class="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Conti
          </div>
          <button
            type="button"
            class="w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center justify-between transition-colors"
            :class="
              uiStore.selectedAccountId === 'all'
                ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] font-semibold'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="uiStore.selectedAccountId = 'all'"
          >
            <span>Tutti i conti</span>
          </button>
          <button
            v-for="acc in financeStore.activeAccounts"
            :key="acc.id"
            type="button"
            class="w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-colors"
            :class="
              uiStore.selectedAccountId === acc.id
                ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] font-semibold'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="uiStore.selectedAccountId = acc.id"
          >
            <span class="truncate">{{ acc.name }}</span>
            <span class="tabular-nums shrink-0">
              {{ formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0) }}
            </span>
          </button>
        </div>
      </div>

      <div class="space-y-2.5 pt-4 border-t border-[var(--card-border)]">
        <button
          type="button"
          class="tactile-btn w-full h-10 px-3 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold flex items-center justify-between"
          @click="uiStore.openQuickTransaction('expense')"
        >
          <span class="inline-flex items-center gap-1.5">
            <Plus class="h-4 w-4" />
            Nuovo movimento
          </span>
          <kbd class="px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-mono">N</kbd>
        </button>

        <div class="w-full flex items-center justify-between gap-1">
          <button
            type="button"
            class="tactile-btn min-w-0 shrink h-7 px-1.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
            :class="
              isOffline
                ? 'bg-[#E11D48]/10 text-[#E11D48] dark:text-rose-500 font-semibold'
                : isSyncingOrPending
                  ? 'bg-[#D97706]/10 text-[#D97706] dark:text-amber-500 font-semibold'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="syncEngine.syncAll()"
          >
            <WifiOff
              v-if="isOffline"
              class="h-3.5 w-3.5 text-[#E11D48] dark:text-rose-500 shrink-0"
            />
            <RefreshCw
              v-else-if="isSyncingOrPending"
              class="h-3.5 w-3.5 animate-spin text-[#D97706] dark:text-amber-500 shrink-0"
            />
            <CheckCircle2 v-else class="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
            <span class="truncate">{{ syncLabel }}</span>
          </button>

          <div class="shrink-0 flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Sicurezza Zero-Knowledge E2EE"
              title="Sicurezza Zero-Knowledge (E2EE)"
              class="tactile-btn h-7 w-7 rounded-lg shrink-0 flex items-center justify-center hover:bg-[var(--surface-subtle)]"
              :class="authStore.isVaultUnlocked ? 'text-[#0D9488]' : 'text-[#D97706]'"
              @click="uiStore.openSecurityVaultModal()"
            >
              <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-4 w-4" />
              <ShieldAlert v-else class="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Cambia tema"
              class="tactile-btn h-7 w-7 rounded-lg shrink-0 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
              @click="uiStore.cycleThemeMode()"
            >
              <Sun v-if="uiStore.isDark" class="h-4 w-4" />
              <Moon v-else class="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Esci"
              class="tactile-btn h-7 w-7 rounded-lg shrink-0 flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
              @click="authStore.logout()"
            >
              <LogOut class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>

    <!-- iPad Collapsible Liquid Glass Sidebar Drawer (768px - 1199px) -->
    <Teleport to="body">
      <div
        v-if="uiStore.isIpadSidebarOpen"
        class="fixed inset-0 z-40 hidden md:flex xl:hidden bg-black/40 backdrop-blur-xs"
        @click.self="uiStore.isIpadSidebarOpen = false"
      >
        <aside class="w-64 h-full liquid-glass p-4 flex flex-col justify-between rounded-r-3xl">
          <div class="space-y-5">
            <div class="flex items-center gap-2.5 px-2 pt-2">
              <div class="h-10 w-10 rounded-xl bg-[#0066FF] text-white flex items-center justify-center">
                <Wallet class="h-5 w-5" />
              </div>
              <span class="font-bold text-base text-[var(--ink-primary)]">PocketExpense</span>
            </div>

            <nav class="space-y-1.5">
              <button
                v-for="item in NAV_ITEMS"
                :key="item.id"
                type="button"
                class="tactile-btn w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3"
                :class="
                  uiStore.activeTab === item.id
                    ? 'bg-[#0066FF] text-white'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
                "
                @click="selectNavTab(item.id)"
              >
                <component :is="item.icon" class="h-4 w-4" />
                <span>{{ item.label }}</span>
              </button>
            </nav>
          </div>

          <div class="space-y-2 border-t border-[var(--card-border)] pt-3">
            <button
              type="button"
              class="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[var(--ink-secondary)] flex items-center gap-3 hover:bg-[var(--surface-subtle)]"
              @click="uiStore.isIpadSidebarOpen = false; uiStore.openSecurityVaultModal()"
            >
              <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-4 w-4 text-[#0D9488]" />
              <ShieldAlert v-else class="h-4 w-4 text-[#D97706]" />
              <span>Sicurezza E2EE</span>
            </button>
            <button
              type="button"
              class="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[var(--ink-secondary)] flex items-center gap-3 hover:bg-[var(--surface-subtle)]"
              @click="uiStore.cycleThemeMode()"
            >
              <Sun v-if="uiStore.isDark" class="h-4 w-4" />
              <Moon v-else class="h-4 w-4" />
              <span>{{ uiStore.isDark ? 'Tema chiaro' : 'Tema scuro' }}</span>
            </button>
            <button
              type="button"
              class="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium text-[#E11D48] flex items-center gap-3 hover:bg-[#E11D48]/10"
              @click="authStore.logout()"
            >
              <LogOut class="h-4 w-4" />
              <span>Esci</span>
            </button>
          </div>
        </aside>
      </div>
    </Teleport>

    <!-- Main Content Canvas -->
    <div class="flex-1 min-w-0 flex flex-col">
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
              {{ NAV_ITEMS.find((n) => n.id === uiStore.activeTab)?.label || 'PocketExpense' }}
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
              <WifiOff
                v-if="isOffline"
                class="h-3.5 w-3.5 text-[#E11D48] dark:text-rose-500 shrink-0"
              />
              <RefreshCw
                v-else-if="isSyncingOrPending"
                class="h-3.5 w-3.5 animate-spin text-[#D97706] dark:text-amber-500 shrink-0"
              />
              <CheckCircle2 v-else class="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
              <span
                class="whitespace-nowrap"
                :class="isOffline || isSyncingOrPending ? 'inline' : 'hidden sm:inline'"
              >
                {{ syncLabel }}
              </span>
            </button>

            <button
              type="button"
              aria-label="Sicurezza Zero-Knowledge E2EE"
              class="hidden md:flex tactile-btn h-11 w-11 rounded-full bg-[var(--surface-subtle)] items-center justify-center shrink-0"
              :class="authStore.isVaultUnlocked ? 'text-[#0D9488]' : 'text-[#D97706]'"
              @click="uiStore.openSecurityVaultModal()"
            >
              <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-4 w-4" />
              <ShieldAlert v-else class="h-4 w-4" />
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
              aria-label="Personalizzazione e profilo"
              class="md:hidden tactile-btn h-11 w-11 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center shrink-0"
              :class="
                uiStore.activeTab === 'settings'
                  ? 'text-[#0066FF] dark:text-[#3B82F6]'
                  : 'text-[var(--ink-primary)]'
              "
              @click="uiStore.isMobileSettingsSheetOpen = true"
            >
              <SlidersHorizontal class="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <!-- Responsive Dashboard / Tab Views -->
      <main
        class="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 xl:px-8 py-5 sm:py-6 pb-28 md:pb-8"
      >
        <!-- HOME TAB: Single Unified Responsive Bento (Mac 12-col, iPad 2-col, iPhone 1-col) -->
        <div
          v-if="uiStore.activeTab === 'home'"
          class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 md:gap-5 items-start"
        >
          <div class="md:col-span-1 xl:col-span-5 space-y-4 md:space-y-5">
            <HeroBalanceCard />
            <BudgetProgressCard />
          </div>
          <div class="md:col-span-1 xl:col-span-7 space-y-4 md:space-y-5">
            <CashflowChartCard />
            <TransactionFeedCard />
          </div>
        </div>

        <!-- RECURRING TAB -->
        <RecurringView v-else-if="uiStore.activeTab === 'recurring'" />

        <!-- ANALYTICS TAB -->
        <AnalyticsView v-else-if="uiStore.activeTab === 'analytics'" />

        <!-- BUDGETS TAB -->
        <div v-else-if="uiStore.activeTab === 'budgets'" class="max-w-3xl mx-auto">
          <BudgetProgressCard />
        </div>

        <!-- ACCOUNTS TAB -->
        <div v-else-if="uiStore.activeTab === 'accounts'" class="max-w-4xl mx-auto space-y-5">
          <AccountsOverviewCard />
          <TransactionFeedCard />
        </div>

        <!-- SETTINGS / PERSONALIZZAZIONE TAB -->
        <CustomizationView v-else-if="uiStore.activeTab === 'settings'" class="max-w-5xl mx-auto" />
      </main>
    </div>

    <!-- iPhone Floating Bottom Liquid Glass Pill Tab Bar (< 768px) -->
    <nav
      aria-label="Navigazione principale"
      class="md:hidden fixed left-3 right-3 z-30 liquid-glass rounded-full px-1.5 h-16 flex items-center justify-between"
      style="bottom: calc(12px + env(safe-area-inset-bottom));"
    >
      <button
        type="button"
        class="tactile-btn flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
        :class="uiStore.activeTab === 'home' ? 'text-[#0066FF] dark:text-[#3B82F6]' : 'text-[var(--ink-muted)]'"
        @click="selectNavTab('home')"
      >
        <Home class="h-4.5 w-4.5" />
        <span>Home</span>
      </button>

      <button
        type="button"
        class="tactile-btn flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
        :class="uiStore.activeTab === 'recurring' ? 'text-[#0066FF] dark:text-[#3B82F6]' : 'text-[var(--ink-muted)]'"
        @click="selectNavTab('recurring')"
      >
        <Repeat class="h-4.5 w-4.5" />
        <span>Ricorrenti</span>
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
        type="button"
        class="tactile-btn flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
        :class="uiStore.activeTab === 'analytics' ? 'text-[#0066FF] dark:text-[#3B82F6]' : 'text-[var(--ink-muted)]'"
        @click="selectNavTab('analytics')"
      >
        <BarChart3 class="h-4.5 w-4.5" />
        <span>Analisi</span>
      </button>

      <button
        type="button"
        class="tactile-btn flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
        :class="uiStore.activeTab === 'budgets' ? 'text-[#0066FF] dark:text-[#3B82F6]' : 'text-[var(--ink-muted)]'"
        @click="selectNavTab('budgets')"
      >
        <Target class="h-4.5 w-4.5" />
        <span>Budget</span>
      </button>

      <button
        type="button"
        class="tactile-btn flex-1 min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
        :class="uiStore.activeTab === 'accounts' ? 'text-[#0066FF] dark:text-[#3B82F6]' : 'text-[var(--ink-muted)]'"
        @click="selectNavTab('accounts')"
      >
        <Landmark class="h-4.5 w-4.5" />
        <span>Conti</span>
      </button>
    </nav>

    <!-- iPhone Profile / Impostazioni & Personalizzazione Sheet -->
    <Teleport to="body">
      <div
        v-if="uiStore.isMobileSettingsSheetOpen"
        class="md:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-xs"
        @click.self="uiStore.isMobileSettingsSheetOpen = false"
      >
        <div
          class="w-full liquid-glass rounded-t-3xl px-5 pt-3 space-y-4 max-h-[85dvh] overflow-y-auto"
          style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        >
          <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/35" />

          <div class="flex items-center justify-between">
            <div class="min-w-0">
              <div class="text-sm font-bold text-[var(--ink-primary)] truncate">
                {{ authStore.user?.name || authStore.user?.email || 'Profilo' }}
              </div>
              <div class="text-xs text-[var(--ink-muted)] truncate">
                {{ authStore.user?.email }}
              </div>
            </div>
            <button
              type="button"
              aria-label="Chiudi impostazioni"
              class="h-9 w-9 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
              @click="uiStore.isMobileSettingsSheetOpen = false"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div class="space-y-1.5">
            <div class="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Personalizzazione
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class="tactile-btn min-h-[48px] px-3.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center gap-2.5 text-xs font-semibold text-[var(--ink-primary)]"
                @click="uiStore.openCustomization('categories')"
              >
                <Tag class="h-4 w-4 text-[#0066FF]" />
                <span>Categorie</span>
              </button>
              <button
                type="button"
                class="tactile-btn min-h-[48px] px-3.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center gap-2.5 text-xs font-semibold text-[var(--ink-primary)]"
                @click="uiStore.openCustomization('account_types')"
              >
                <Wallet class="h-4 w-4 text-[#0284C7]" />
                <span>Tipi di Conto</span>
              </button>
              <button
                type="button"
                class="tactile-btn min-h-[48px] px-3.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center gap-2.5 text-xs font-semibold text-[var(--ink-primary)]"
                @click="uiStore.openCustomization('transaction_types')"
              >
                <SlidersHorizontal class="h-4 w-4 text-[#0D9488]" />
                <span>Tipi di Spesa</span>
              </button>
              <button
                type="button"
                class="tactile-btn min-h-[48px] px-3.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center gap-2.5 text-xs font-semibold text-[var(--ink-primary)]"
                @click="uiStore.openCustomization('budget_types')"
              >
                <Target class="h-4 w-4 text-[#D97706]" />
                <span>Tipi di Budget</span>
              </button>
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t border-[var(--card-border)]">
            <button
              type="button"
              class="tactile-btn w-full min-h-[44px] px-4 rounded-2xl bg-[var(--surface-subtle)] flex items-center justify-between text-xs font-semibold text-[var(--ink-primary)]"
              @click="uiStore.isMobileSettingsSheetOpen = false; uiStore.openSecurityVaultModal()"
            >
              <span class="inline-flex items-center gap-2.5">
                <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-4 w-4 text-[#0D9488]" />
                <ShieldAlert v-else class="h-4 w-4 text-[#D97706]" />
                Sicurezza Zero-Knowledge E2EE
              </span>
              <span class="text-[11px] font-medium text-[var(--ink-muted)]">
                {{ authStore.isVaultUnlocked ? 'Sbloccato' : 'Bloccato' }}
              </span>
            </button>

            <button
              type="button"
              class="tactile-btn w-full min-h-[44px] px-4 rounded-2xl bg-[#E11D48]/10 text-[#E11D48] flex items-center justify-center gap-2 text-xs font-semibold"
              @click="uiStore.isMobileSettingsSheetOpen = false; authStore.logout()"
            >
              <LogOut class="h-4 w-4" />
              <span>Esci dall’account</span>
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <QuickTransactionModal />
    <CommandPaletteModal />
    <BudgetAccountModals />
    <RecurringRuleModal />
    <ReceiptPreviewModal />
    <SecurityVaultModal />
  </div>
</template>
