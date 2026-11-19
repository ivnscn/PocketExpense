<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  LayoutGrid,
  Moon,
  Paperclip,
  Repeat,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Target,
  X,
} from 'lucide-vue-next';
import { formatCentsToEUR, parseCurrencyInputToCents } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Transaction } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const query = ref('');
const searchInputRef = ref<HTMLInputElement | null>(null);

watch(
  () => uiStore.isCommandPaletteOpen,
  async (open) => {
    if (open) {
      query.value = '';
      await nextTick();
      searchInputRef.value?.focus();
    }
  },
);

const matchingTransactions = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = financeStore.transactions;
  if (!q) return list.slice(0, 6);

  const parsedQueryCents = parseCurrencyInputToCents(q);

  return list
    .filter((tx) => {
      const cat = financeStore.categoryById.get(tx.category)?.name.toLowerCase() ?? '';
      const acc = financeStore.accountById.get(tx.account)?.name.toLowerCase() ?? '';
      const toAcc = financeStore.accountById.get(tx.to_account)?.name.toLowerCase() ?? '';
      const formattedEur = formatCentsToEUR(tx.amount).toLowerCase();
      const dotAmount = (tx.amount / 100).toFixed(2);
      const commaAmount = dotAmount.replace('.', ',');
      const wholeEuros = String(Math.floor(tx.amount / 100));

      const textMatch =
        tx.note.toLowerCase().includes(q) ||
        cat.includes(q) ||
        acc.includes(q) ||
        toAcc.includes(q) ||
        formattedEur.includes(q) ||
        dotAmount.includes(q) ||
        commaAmount.includes(q) ||
        (wholeEuros.includes(q) && /^\d+$/.test(q));

      return textMatch || (parsedQueryCents !== null && parsedQueryCents === tx.amount);
    })
    .slice(0, 8);
});

const quickActions = computed(() => [
  {
    id: 'expense',
    label: '+ Nuova spesa',
    icon: ArrowUpRight,
    iconClass: 'text-[#0066FF]',
    run: () => { uiStore.isCommandPaletteOpen = false; uiStore.openQuickTransaction('expense'); },
  },
  {
    id: 'income',
    label: '+ Nuova entrata',
    icon: ArrowDownLeft,
    iconClass: 'text-[#0D9488]',
    run: () => { uiStore.isCommandPaletteOpen = false; uiStore.openQuickTransaction('income'); },
  },
  {
    id: 'budget',
    label: 'Nuovo budget',
    icon: Target,
    iconClass: 'text-[#0066FF]',
    run: () => { uiStore.isCommandPaletteOpen = false; uiStore.openBudgetModal(null); },
  },
  {
    id: 'recurring',
    label: '+ Nuova ricorrenza',
    icon: Repeat,
    iconClass: 'text-[#0066FF]',
    run: () => { uiStore.isCommandPaletteOpen = false; uiStore.openRecurringModal(null, 'subscription'); },
  },
  {
    id: 'theme',
    label: 'Cambia tema',
    icon: uiStore.isDark ? Sun : Moon,
    iconClass: uiStore.isDark ? 'text-[#D97706]' : 'text-[#0066FF]',
    run: () => { uiStore.cycleThemeMode(); uiStore.isCommandPaletteOpen = false; },
  },
  {
    id: 'transfer',
    label: 'Giroconto tra conti',
    icon: ArrowLeftRight,
    iconClass: '',
    run: () => { uiStore.isCommandPaletteOpen = false; uiStore.openQuickTransaction('transfer'); },
  },
  {
    id: 'vault',
    label: 'Sicurezza E2EE',
    icon: ShieldCheck,
    iconClass: 'text-[#0D9488]',
    run: () => { uiStore.isCommandPaletteOpen = false; uiStore.openSecurityVaultModal(); },
  },
  {
    id: 'home-layout',
    label: 'Layout Home',
    icon: LayoutGrid,
    iconClass: 'text-[#0066FF]',
    run: () => {
      uiStore.isCommandPaletteOpen = false;
      uiStore.activeTab = 'home';
      uiStore.openDashboardCustomizer();
    },
  },
  {
    id: 'customize',
    label: 'Personalizza',
    icon: SlidersHorizontal,
    iconClass: 'text-[#0066FF]',
    run: () => { uiStore.isCommandPaletteOpen = false; uiStore.openCustomization('categories'); },
  },
]);

function selectTransaction(tx: Transaction): void {
  uiStore.isCommandPaletteOpen = false;
  if (tx.receipt) { uiStore.openReceiptPreview(tx.id); return; }
  uiStore.activeTab = 'home';
  if (tx.account) uiStore.selectedAccountId = tx.account;
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="uiStore.isCommandPaletteOpen"
      class="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/45 backdrop-blur-xs"
      @click.self="uiStore.isCommandPaletteOpen = false"
    >
      <div class="w-full max-w-[540px] liquid-glass rounded-2xl overflow-hidden shadow-2xl">
        <div class="flex items-center gap-3 px-4 h-13 border-b border-[var(--card-border)]">
          <Search class="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
          <input
            ref="searchInputRef"
            v-model="query"
            type="text"
            placeholder="Cerca per nota, categoria, conto o importo (es. 24,50)..."
            class="flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <button
            type="button"
            aria-label="Chiudi ricerca"
            class="h-7 w-7 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            @click="uiStore.isCommandPaletteOpen = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="p-3 space-y-3 max-h-[65dvh] overflow-y-auto">
          <div>
            <div class="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Azioni rapide
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                v-for="action in quickActions"
                :key="action.id"
                type="button"
                class="tactile-btn h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
                @click="action.run()"
              >
                <component :is="action.icon" class="h-3.5 w-3.5" :class="action.iconClass" />
                {{ action.label }}
              </button>
            </div>
          </div>

          <div>
            <div class="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Movimenti
            </div>
            <div v-if="matchingTransactions.length === 0" class="px-3 py-4 text-center text-xs text-[var(--ink-muted)]">
              Nessun risultato trovato
            </div>
            <div v-else class="space-y-1">
              <button
                v-for="tx in matchingTransactions"
                :key="tx.id"
                type="button"
                class="w-full h-12 px-2.5 rounded-xl flex items-center justify-between gap-3 hover:bg-[var(--surface-subtle)] text-left"
                @click="selectTransaction(tx)"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <span class="h-8 w-8 rounded-xl flex items-center justify-center shrink-0 bg-[var(--surface-subtle)]">
                    <ArrowLeftRight v-if="tx.type === 'transfer'" class="h-4 w-4 text-[var(--ink-primary)]" />
                    <component
                      :is="resolveCategoryIcon(financeStore.categoryById.get(tx.category)?.icon)"
                      v-else
                      class="h-4 w-4 text-[var(--ink-primary)]"
                    />
                  </span>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="text-xs font-medium text-[var(--ink-primary)] truncate">
                        {{ tx.note || (tx.type === 'transfer' ? 'Giroconto' : financeStore.categoryById.get(tx.category)?.name) || 'Movimento' }}
                      </span>
                      <Paperclip v-if="tx.receipt" class="h-3 w-3 text-[#0066FF] shrink-0" />
                    </div>
                    <div class="text-[11px] text-[var(--ink-muted)] truncate">
                      {{ financeStore.accountById.get(tx.account)?.name }} · {{ tx.date.slice(0, 10) }}
                    </div>
                  </div>
                </div>
                <span
                  class="tabular-nums text-xs font-semibold shrink-0"
                  :class="tx.type === 'income' ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
                >
                  {{ formatCentsToEUR(tx.type === 'expense' ? -tx.amount : tx.amount, tx.type === 'income') }}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
