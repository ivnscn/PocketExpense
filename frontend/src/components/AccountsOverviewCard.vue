<script setup lang="ts">
import { CreditCard, Landmark, PiggyBank, Plus, Wallet } from 'lucide-vue-next';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { AccountType } from '@/types/models';
import { formatCentsToEUR } from '@/utils/currency';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

function accountTypeLabel(type: AccountType): string {
  switch (type) {
    case 'checking':
      return 'Conto corrente';
    case 'card':
      return 'Carta';
    case 'cash':
      return 'Contanti';
    case 'savings':
      return 'Risparmi';
  }
}

function accountIcon(type: AccountType) {
  switch (type) {
    case 'card':
      return CreditCard;
    case 'savings':
      return PiggyBank;
    case 'cash':
      return Wallet;
    case 'checking':
    default:
      return Landmark;
  }
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6">
    <div class="flex items-center justify-between gap-3 mb-4">
      <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
        Conti
      </h2>
      <button
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1"
        @click="uiStore.isAccountModalOpen = true"
      >
        <Plus class="h-3.5 w-3.5" />
        Nuovo conto
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <button
        v-for="acc in financeStore.activeAccounts"
        :key="acc.id"
        type="button"
        class="interactive-card tactile-btn text-left rounded-2xl p-4 border transition-colors min-h-[76px]"
        :class="
          uiStore.selectedAccountId === acc.id
            ? 'bg-[#0066FF]/8 border-[#0066FF]/40'
            : 'bg-[var(--surface-subtle)] border-transparent'
        "
        @click="
          uiStore.selectedAccountId =
            uiStore.selectedAccountId === acc.id ? 'all' : acc.id
        "
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${acc.color || '#0066FF'}1A`,
                color: acc.color || '#0066FF',
              }"
            >
              <component :is="accountIcon(acc.type)" class="h-4 w-4" />
            </span>
            <div class="min-w-0">
              <div class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                {{ acc.name }}
              </div>
              <div class="text-[11px] font-medium text-[var(--ink-muted)]">
                {{ accountTypeLabel(acc.type) }}
              </div>
            </div>
          </div>

          <div class="tabular-nums text-sm font-bold text-[var(--ink-primary)] shrink-0">
            {{ formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0) }}
          </div>
        </div>
      </button>
    </div>
  </section>
</template>
