<script setup lang="ts">
import { computed } from 'vue';
import { ArrowLeftRight, Paperclip, Repeat, Trash2 } from 'lucide-vue-next';
import { formatCentsToEUR, formatForeignCents } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Transaction } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const props = defineProps<{ tx: Transaction }>();

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const category = computed(() => financeStore.categoryById.get(props.tx.category));
const expenseType = computed(() =>
  props.tx.expense_type ? financeStore.transactionTypeById.get(props.tx.expense_type) : undefined,
);

const rowTitle = computed(() => {
  if (props.tx.note.trim()) return props.tx.note.trim();
  if (props.tx.type === 'transfer') return 'Giroconto';
  return category.value?.name ?? (props.tx.type === 'income' ? 'Entrata' : 'Spesa');
});

const rowSubtitle = computed(() => {
  const accName = financeStore.accountById.get(props.tx.account)?.name ?? 'Conto';
  if (props.tx.type === 'transfer') {
    const destName = financeStore.accountById.get(props.tx.to_account)?.name ?? 'Conto';
    return `${accName} → ${destName}`;
  }
  return category.value?.name ? `${category.value.name} · ${accName}` : accName;
});

const formattedAmount = computed(() => {
  const tx = props.tx;
  if (tx.type === 'income') return formatCentsToEUR(tx.amount, true);
  if (tx.type === 'expense') return formatCentsToEUR(-tx.amount);
  if (uiStore.selectedAccountId !== 'all') {
    const scope = financeStore.selectedAccountScopeIds;
    const fromIn = scope.has(tx.account);
    const toIn = Boolean(tx.to_account && scope.has(tx.to_account));
    if (toIn && !fromIn) return formatCentsToEUR(tx.amount, true);
    if (fromIn && !toIn) return formatCentsToEUR(-tx.amount);
  }
  return formatCentsToEUR(tx.amount);
});

const isPositive = computed(() => {
  if (props.tx.type === 'income') return true;
  if (props.tx.type === 'transfer' && uiStore.selectedAccountId !== 'all') {
    const scope = financeStore.selectedAccountScopeIds;
    const fromIn = scope.has(props.tx.account);
    const toIn = Boolean(props.tx.to_account && scope.has(props.tx.to_account));
    return toIn && !fromIn;
  }
  return false;
});
</script>

<template>
  <div class="min-h-[56px] py-2.5 flex items-center justify-between gap-3 group">
    <div class="flex items-center gap-3 min-w-0">
      <div
        class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
        :style="
          tx.type === 'transfer'
            ? { backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-primary)' }
            : { backgroundColor: `${category?.color || '#0066FF'}1A`, color: category?.color || '#0066FF' }
        "
      >
        <ArrowLeftRight v-if="tx.type === 'transfer'" class="h-4 w-4" />
        <component :is="resolveCategoryIcon(category?.icon)" v-else class="h-4 w-4" />
      </div>

      <div class="min-w-0">
        <div class="flex items-center flex-wrap gap-1.5">
          <span class="text-sm font-medium text-[var(--ink-primary)] truncate">{{ rowTitle }}</span>
          <span
            v-if="expenseType"
            class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0"
            :style="{ backgroundColor: `${expenseType.color || '#0066FF'}1A`, color: expenseType.color || '#0066FF' }"
          >
            <component :is="resolveCategoryIcon(expenseType.icon)" class="h-2.5 w-2.5" />
            {{ expenseType.name }}
          </span>
          <span
            v-if="tx.recurring_rule"
            title="Movimento ricorrente"
            class="inline-flex items-center justify-center h-4 px-1.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-muted)] shrink-0"
          >
            <Repeat class="h-2.5 w-2.5" />
          </span>
          <span
            v-if="financeStore.pendingOutboxIds.has(tx.id)"
            title="In attesa di sincronizzazione offline"
            class="h-1.5 w-1.5 rounded-full bg-[#D97706] shrink-0"
          />
        </div>
        <div class="text-xs text-[var(--ink-muted)] truncate">{{ rowSubtitle }}</div>
      </div>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <button
        v-if="tx.receipt"
        type="button"
        aria-label="Apri ricevuta"
        class="tactile-btn h-7 px-2 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-[11px] font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1"
        @click="uiStore.openReceiptPreview(tx.id)"
      >
        <Paperclip class="h-3 w-3" />
        <span class="hidden sm:inline">Ricevuta</span>
      </button>

      <div class="flex flex-col items-end leading-tight">
        <span class="tabular-nums text-sm font-semibold" :class="isPositive ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'">
          {{ formattedAmount }}
        </span>
        <span
          v-if="tx.foreign_currency && tx.foreign_currency.toUpperCase() !== 'EUR' && tx.foreign_amount_cents && tx.foreign_amount_cents > 0"
          class="tabular-nums text-[11px] font-medium text-[var(--ink-muted)] mt-0.5"
        >
          {{ formatForeignCents(tx.foreign_amount_cents, tx.foreign_currency) }}
        </span>
      </div>

      <button
        type="button"
        aria-label="Elimina transazione"
        class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10 opacity-70 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity"
        @click="financeStore.softDeleteTransaction(tx.id)"
      >
        <Trash2 class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
</template>
