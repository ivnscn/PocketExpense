<script setup lang="ts">
import { ref } from 'vue';
import {
  Archive,
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Pencil,
} from 'lucide-vue-next';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Account } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

defineProps<{
  parentAccount: Account;
  pockets: Account[];
}>();

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const isExpanded = ref(true);

function pocketIcon(acc: Account) {
  const customType = financeStore.resolveAccountType(acc);
  return resolveCategoryIcon(acc.icon || customType?.icon || 'piggy-bank');
}
</script>

<template>
  <div class="mt-3 pt-2.5 border-t border-[var(--card-border)]">
    <button
      type="button"
      class="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] hover:text-[var(--ink-primary)] py-1"
      @click="isExpanded = !isExpanded"
    >
      <span class="inline-flex items-center gap-1">
        <ChevronDown v-if="isExpanded" class="h-3.5 w-3.5" />
        <ChevronRight v-else class="h-3.5 w-3.5" />
        Pocket / Sottoconti ({{ pockets.length }})
      </span>
    </button>

    <div
      v-if="isExpanded"
      class="mt-2 ml-2 pl-3 border-l-2 border-[var(--card-border)] space-y-2"
    >
      <div
        v-for="pocket in pockets"
        :key="pocket.id"
        class="rounded-xl p-2.5 border transition-colors"
        :class="
          uiStore.selectedAccountId === pocket.id
            ? 'bg-[#0066FF]/10 border-[#0066FF]/40'
            : 'bg-[var(--card-surface)] border-[var(--card-border)]'
        "
      >
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="flex items-center gap-2 min-w-0 flex-1 text-left"
            @click="
              uiStore.selectedAccountId =
                uiStore.selectedAccountId === pocket.id ? 'all' : pocket.id
            "
          >
            <CornerDownRight class="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
            <span
              class="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${pocket.color || '#059669'}1A`,
                color: pocket.color || '#059669',
              }"
            >
              <component :is="pocketIcon(pocket)" class="h-3.5 w-3.5" />
            </span>
            <span class="text-xs font-semibold text-[var(--ink-primary)] truncate">
              {{ pocket.name }}
            </span>
            <span
              v-if="!financeStore.isAccountIncludedInNetWorth(pocket)"
              class="px-1.5 py-0.5 rounded bg-[#D97706]/12 text-[#D97706] text-[9px] font-semibold shrink-0"
            >
              Escluso
            </span>
          </button>

          <span class="tabular-nums text-xs font-bold text-[var(--ink-primary)] shrink-0">
            {{ formatCentsToEUR(financeStore.accountBalancesCents.get(pocket.id) ?? 0) }}
          </span>
        </div>

        <div class="flex items-center justify-end gap-1 mt-2 pt-1.5 border-t border-[var(--card-border)]">
          <button
            type="button"
            class="tactile-btn h-7 px-2.5 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0D9488]/12 hover:text-[#0D9488] text-[11px] font-semibold text-[var(--ink-secondary)] inline-flex items-center gap-1"
            @click="
              uiStore.openQuickTransaction('transfer', {
                fromAccountId: parentAccount.id,
                toAccountId: pocket.id,
              })
            "
          >
            <ArrowLeftRight class="h-3 w-3" />
            Alimenta Pocket
          </button>
          <button
            type="button"
            aria-label="Modifica pocket"
            class="tactile-btn h-7 w-7 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#0066FF] hover:bg-[var(--surface-subtle)]"
            @click="uiStore.openAccountModal(pocket.id)"
          >
            <Pencil class="h-3 w-3" />
          </button>
          <button
            type="button"
            aria-label="Archivia pocket"
            class="tactile-btn h-7 w-7 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#D97706] hover:bg-[var(--surface-subtle)]"
            @click="financeStore.toggleArchiveAccount(pocket.id)"
          >
            <Archive class="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
