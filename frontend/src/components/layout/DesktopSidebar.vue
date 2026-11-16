<script setup lang="ts">
import {
  CheckCircle2,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Wallet,
  WifiOff,
} from 'lucide-vue-next';
import { NAV_ITEMS } from '@/composables/useKeyboardShortcuts';
import { formatCentsToEUR } from '@/domain/money';
import { syncEngine } from '@/services/syncEngine';
import { useAuthStore } from '@/stores/auth';
import { useFinanceStore } from '@/stores/finance';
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
const financeStore = useFinanceStore();
const uiStore = useUiStore();
</script>

<template>
  <!-- Mac Persistent Liquid Glass Sidebar (>= 1200px) -->
  <aside
    class="hidden xl:flex flex-col justify-between w-[240px] shrink-0 sticky top-0 h-dvh p-4 border-r border-[var(--card-border)] liquid-glass rounded-none"
  >
    <div class="space-y-6 overflow-y-auto no-scrollbar pr-0.5">
      <div class="flex items-center gap-2.5 px-2 pt-1">
        <div class="h-9 w-9 rounded-xl bg-[#0066FF] text-white flex items-center justify-center shadow-sm">
          <Wallet class="h-4.5 w-4.5" />
        </div>
        <span class="font-bold text-base tracking-tight text-[var(--ink-primary)]">
          PocketExpense
        </span>
      </div>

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
          @click="emit('select-tab', item.id)"
        >
          <component :is="item.icon" class="h-4 w-4 shrink-0" />
          <span>{{ item.label }}</span>
        </button>
      </nav>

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
          <WifiOff v-if="isOffline" class="h-3.5 w-3.5 text-[#E11D48] dark:text-rose-500 shrink-0" />
          <RefreshCw v-else-if="isSyncingOrPending" class="h-3.5 w-3.5 animate-spin text-[#D97706] dark:text-amber-500 shrink-0" />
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
              @click="emit('select-tab', item.id)"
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
</template>
