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

function accountColor(acc: Account, fallback = '#0066FF'): string {
  return acc.color || financeStore.resolveAccountType(acc)?.color || fallback;
}

function accountIcon(acc: Account, fallback = 'landmark') {
  const customType = financeStore.resolveAccountType(acc);
  return resolveCategoryIcon(acc.icon || customType?.icon || fallback);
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

function childPockets(parentId: string): Account[] {
  return financeStore.childrenByParentId.get(parentId) ?? [];
}

function displayBalanceCents(acc: Account): number {
  if (childPockets(acc.id).length > 0) {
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

    <div v-else class="space-y-2.5">
      <div
        v-for="acc in financeStore.rootActiveAccounts"
        :key="acc.id"
        class="rounded-2xl p-3.5 border transition-colors"
        :class="
          uiStore.selectedAccountId === acc.id
            ? 'bg-[#0066FF]/8 border-[#0066FF]/40'
            : 'bg-[var(--surface-subtle)] border-transparent'
        "
      >
        <button
          type="button"
          class="tactile-btn w-full flex items-center justify-between gap-3 text-left"
          @click="toggleAccountFilter(acc.id)"
        >
          <div class="flex items-center gap-3 min-w-0">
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
              <div class="flex items-center flex-wrap gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
                <span v-if="childPockets(acc.id).length > 0" class="inline-flex items-center gap-1 tabular-nums">
                  <Folder class="h-3 w-3 text-[#0066FF] dark:text-[#3B82F6]" />
                  {{ childPockets(acc.id).length }} pocket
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
            <div v-if="childPockets(acc.id).length > 0" class="text-[11px] text-[var(--ink-muted)]">
              Disp. {{ formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0) }}
            </div>
          </div>
        </button>

        <div
          v-if="childPockets(acc.id).length > 0"
          class="mt-2.5 pt-2 border-t border-[var(--card-border)]/80 space-y-1"
        >
          <button
            v-for="pocket in childPockets(acc.id)"
            :key="pocket.id"
            type="button"
            class="tactile-btn w-full min-h-[38px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors"
            :class="
              uiStore.selectedAccountId === pocket.id
                ? 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6] font-semibold'
                : 'hover:bg-[var(--card-surface)]/80 text-[var(--ink-secondary)]'
            "
            @click="toggleAccountFilter(pocket.id)"
          >
            <span class="flex items-center gap-2 min-w-0">
              <span
                class="h-6 w-6 rounded-lg flex items-center justify-center shrink-0"
                :style="{
                  backgroundColor: `${accountColor(pocket, '#059669')}1A`,
                  color: accountColor(pocket, '#059669'),
                }"
              >
                <component :is="accountIcon(pocket, 'piggy-bank')" class="h-3.5 w-3.5" />
              </span>
              <span class="text-xs font-medium truncate text-[var(--ink-primary)]">
                {{ pocket.name }}
              </span>
              <span
                v-if="!financeStore.isAccountIncludedInNetWorth(pocket)"
                class="px-1.5 rounded bg-[#D97706]/12 text-[#D97706] text-[10px] font-semibold shrink-0"
              >
                Escluso
              </span>
            </span>

            <span class="tabular-nums text-xs font-semibold text-[var(--ink-primary)] shrink-0">
              {{ formatCentsToEUR(financeStore.accountBalancesCents.get(pocket.id) ?? 0) }}
            </span>
          </button>
        </div>
      </div>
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
