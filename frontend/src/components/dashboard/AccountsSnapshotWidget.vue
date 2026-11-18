<script setup lang="ts">
import { ArrowLeftRight, ChevronRight, Folder, Plus } from 'lucide-vue-next';
import { useAnimatedCents } from '@/composables/useAnimatedCents';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Account } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const animatedNetWorthCents = useAnimatedCents(() => financeStore.totalNetWorthCents);

function accountColor(acc: Account): string {
  return acc.color || financeStore.resolveAccountType(acc)?.color || '#0066FF';
}

function accountIcon(acc: Account) {
  const customType = financeStore.resolveAccountType(acc);
  return resolveCategoryIcon(acc.icon || customType?.icon || 'landmark');
}

function accountTypeLabel(acc: Account): string {
  const customType = financeStore.resolveAccountType(acc);
  if (customType) return customType.name;
  switch (acc.type) {
    case 'checking': return 'Conto corrente';
    case 'card': return 'Carta';
    case 'cash': return 'Contanti';
    case 'savings': return 'Risparmi';
    case 'investments': return 'Investimenti';
    case 'meal_vouchers': return 'Buoni pasto';
    default: return 'Conto';
  }
}

function pocketCount(parentId: string): number {
  return financeStore.childrenByParentId.get(parentId)?.length ?? 0;
}

function displayBalanceCents(acc: Account): number {
  if (pocketCount(acc.id) > 0) {
    return financeStore.accountTotalWithChildrenCents.get(acc.id) ?? 0;
  }
  return financeStore.accountBalancesCents.get(acc.id) ?? 0;
}

function toggleAccountFilter(accountId: string): void {
  uiStore.selectedAccountId = uiStore.selectedAccountId === accountId ? 'all' : accountId;
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
    <div class="flex items-center justify-between gap-3 mb-4">
      <div class="min-w-0">
        <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
          Conti & Pocket
        </h2>
        <div class="mt-0.5 flex items-center gap-2 text-xs text-[var(--ink-muted)] tabular-nums">
          <span>Patrimonio:</span>
          <span class="font-semibold text-[var(--ink-primary)]">
            {{ formatCentsToEUR(animatedNetWorthCents) }}
          </span>
        </div>
      </div>

      <button
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1 shrink-0"
        @click="uiStore.activeTab = 'accounts'"
      >
        <span>Tutti i conti</span>
        <ChevronRight class="h-3.5 w-3.5" />
      </button>
    </div>

    <div
      v-if="financeStore.rootActiveAccounts.length === 0"
      class="rounded-2xl p-5 text-center bg-[var(--surface-subtle)]"
    >
      <p class="text-sm font-medium text-[var(--ink-secondary)]">Nessun conto attivo</p>
      <button
        type="button"
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold"
        @click="uiStore.openAccountModal(null)"
      >
        Crea primo conto
      </button>
    </div>

    <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <button
        v-for="acc in financeStore.rootActiveAccounts"
        :key="acc.id"
        type="button"
        class="interactive-card tactile-btn rounded-2xl p-3.5 border text-left transition-colors min-h-[64px]"
        :class="
          uiStore.selectedAccountId === acc.id
            ? 'bg-[#0066FF]/8 border-[#0066FF]/40'
            : 'bg-[var(--surface-subtle)] border-transparent hover:border-[var(--card-border)]'
        "
        @click="toggleAccountFilter(acc.id)"
      >
        <div class="flex items-start justify-between gap-2.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${accountColor(acc)}1A`,
                color: accountColor(acc),
              }"
            >
              <component :is="accountIcon(acc)" class="h-4 w-4" />
            </span>
            <div class="min-w-0">
              <div class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                {{ acc.name }}
              </div>
              <div class="flex items-center flex-wrap gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
                <span v-if="pocketCount(acc.id) > 0" class="inline-flex items-center gap-1 tabular-nums">
                  <Folder class="h-3 w-3 text-[#0066FF] dark:text-[#3B82F6]" />
                  {{ pocketCount(acc.id) }} pocket
                </span>
                <span v-else class="truncate">{{ accountTypeLabel(acc) }}</span>
                <span
                  v-if="!financeStore.isAccountIncludedInNetWorth(acc)"
                  class="px-1.5 py-0.2 rounded bg-[#D97706]/12 text-[#D97706] text-[10px] font-semibold"
                >
                  Escluso
                </span>
              </div>
            </div>
          </div>

          <div class="text-right shrink-0 tabular-nums">
            <div class="text-sm font-bold text-[var(--ink-primary)]">
              {{ formatCentsToEUR(displayBalanceCents(acc)) }}
            </div>
            <div v-if="pocketCount(acc.id) > 0" class="text-[10px] text-[var(--ink-muted)]">
              Disp. {{ formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0) }}
            </div>
          </div>
        </div>
      </button>
    </div>

    <div class="mt-4 pt-3 border-t border-[var(--card-border)] flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1"
        @click="uiStore.openAccountModal(null)"
      >
        <Plus class="h-3.5 w-3.5" />
        Conto
      </button>

      <button
        v-if="financeStore.activeAccounts.length >= 2"
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5"
        @click="uiStore.openQuickTransaction('transfer')"
      >
        <ArrowLeftRight class="h-3.5 w-3.5 text-[var(--ink-muted)]" />
        Giroconto
      </button>
    </div>
  </section>
</template>
