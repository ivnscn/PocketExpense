<script setup lang="ts">
import {
  DatabaseBackup,
  KeyRound,
  LogOut,
  Palette,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Target,
  Wallet,
  X,
} from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth';
import { useUiStore, type CustomizationTab } from '@/stores/ui';

const authStore = useAuthStore();
const uiStore = useUiStore();

const CUSTOMIZATION_ITEMS: ReadonlyArray<{
  tab: CustomizationTab;
  label: string;
  icon: typeof Tag;
  iconClass: string;
}> = [
  { tab: 'categories', label: 'Categorie', icon: Tag, iconClass: 'text-[#0066FF]' },
  { tab: 'account_types', label: 'Tipi di Conto', icon: Wallet, iconClass: 'text-[#0284C7]' },
  { tab: 'transaction_types', label: 'Tipi di Spesa', icon: SlidersHorizontal, iconClass: 'text-[#0D9488]' },
  { tab: 'budget_types', label: 'Tipi di Budget', icon: Target, iconClass: 'text-[#D97706]' },
];
</script>

<template>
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
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-sm font-bold text-[var(--ink-primary)] truncate">
              {{ authStore.user?.name || authStore.user?.email || 'Profilo' }}
            </div>
            <div class="text-xs text-[var(--ink-muted)] truncate">{{ authStore.user?.email }}</div>
          </div>
          <button
            type="button"
            aria-label="Chiudi menu"
            class="h-11 w-11 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] shrink-0"
            @click="uiStore.isMobileSettingsSheetOpen = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="space-y-2">
          <div class="px-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            <Palette class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
            <span>Personalizza</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="item in CUSTOMIZATION_ITEMS"
              :key="item.tab"
              type="button"
              class="tactile-btn min-h-[48px] px-3.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center gap-2.5 text-xs font-semibold text-[var(--ink-primary)]"
              @click="uiStore.openCustomization(item.tab)"
            >
              <component :is="item.icon" class="h-4 w-4 shrink-0" :class="item.iconClass" />
              <span class="truncate">{{ item.label }}</span>
            </button>
          </div>
        </div>

        <div class="space-y-2 pt-2 border-t border-[var(--card-border)]">
          <div class="px-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            <Settings class="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            <span>Impostazioni</span>
          </div>

          <button
            type="button"
            class="tactile-btn w-full min-h-[44px] px-4 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ink-primary)]"
            @click="uiStore.openSettings('security')"
          >
            <span class="inline-flex items-center gap-2.5 min-w-0">
              <ShieldCheck v-if="authStore.isVaultUnlocked" class="h-4 w-4 text-[#0D9488] shrink-0" />
              <ShieldAlert v-else class="h-4 w-4 text-[#D97706] shrink-0" />
              <span class="truncate">Sicurezza &amp; Vault E2EE</span>
            </span>
            <span
              class="text-[11px] font-semibold shrink-0"
              :class="authStore.isVaultUnlocked ? 'text-[#0D9488]' : 'text-[#D97706]'"
            >
              {{ authStore.isVaultUnlocked ? 'Sbloccato' : 'Bloccato' }}
            </span>
          </button>

          <button
            type="button"
            class="tactile-btn w-full min-h-[44px] px-4 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ink-primary)]"
            @click="uiStore.openSettings('tokens')"
          >
            <span class="inline-flex items-center gap-2.5 min-w-0">
              <KeyRound class="h-4 w-4 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
              <span class="truncate">Accessi &amp; Token (PAT)</span>
            </span>
            <span class="text-[11px] font-medium text-[var(--ink-muted)] shrink-0">API · MCP</span>
          </button>

          <button
            type="button"
            class="tactile-btn w-full min-h-[44px] px-4 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ink-primary)]"
            @click="uiStore.openSettings('backup')"
          >
            <span class="inline-flex items-center gap-2.5 min-w-0">
              <DatabaseBackup class="h-4 w-4 text-[#0D9488] shrink-0" />
              <span class="truncate">Backup &amp; Dati Portatili</span>
            </span>
            <span class="text-[11px] font-medium text-[var(--ink-muted)] shrink-0">JSON · AES-256</span>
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
</template>
