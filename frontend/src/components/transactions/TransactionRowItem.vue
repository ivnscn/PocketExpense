<script setup lang="ts">
import { computed } from 'vue';
import { ArrowLeftRight, Check, Paperclip, Repeat } from 'lucide-vue-next';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { formatCentsToEUR, formatForeignCents } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Transaction } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const props = defineProps<{
  tx: Transaction;
  orderedIds?: ReadonlyArray<string>;
}>();

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const {
  isItemSelected,
  isItemHighlighted,
  handleItemPointerDown,
  handleItemClick,
  handleItemContextMenu,
} = useMultiSelection();

const isSelected = computed(() => isItemSelected('transactions', props.tx.id));
const isHighlighted = computed(() => isItemHighlighted('transactions', props.tx.id));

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
  if (!props.tx.note.trim()) return accName;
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
  <button
    type="button"
    :aria-selected="isSelected"
    :data-selected="isSelected || undefined"
    class="select-none w-[calc(100%+0.5rem)] -mx-1 min-h-[56px] py-2.5 px-2 flex items-center justify-between gap-3 text-left transition-all rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
    :class="
      isHighlighted
        ? 'bg-[#0066FF]/[0.08] dark:bg-[#3B82F6]/[0.15] ring-[1.5px] ring-inset ring-[#0066FF]/60 dark:ring-[#3B82F6]/70 shadow-[0_2px_10px_rgba(0,102,255,0.08)]'
        : 'hover:bg-[var(--surface-subtle)]/60 active:scale-[0.99]'
    "
    @pointerdown="handleItemPointerDown('transactions', tx.id, $event)"
    @click="
      handleItemClick(
        'transactions',
        tx.id,
        $event,
        orderedIds ?? [tx.id],
        () => uiStore.openTransactionDetail(tx.id),
      )
    "
    @contextmenu="handleItemContextMenu('transactions', tx.id, $event)"
  >
    <div class="flex items-center gap-3 min-w-0 flex-1">
      <div
        class="relative h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
        :style="
          tx.type === 'transfer'
            ? { backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-primary)' }
            : { backgroundColor: `${category?.color || '#0066FF'}1A`, color: category?.color || '#0066FF' }
        "
      >
        <ArrowLeftRight v-if="tx.type === 'transfer'" class="h-4 w-4" />
        <component :is="resolveCategoryIcon(category?.icon)" v-else class="h-4 w-4" />
        <span
          v-if="isSelected"
          class="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white ring-2 ring-[var(--card-surface)] flex items-center justify-center shadow-xs"
        >
          <Check class="h-2.5 w-2.5 stroke-[3]" />
        </span>
      </div>

      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="text-sm font-medium text-[var(--ink-primary)] truncate">{{ rowTitle }}</span>
          <Paperclip
            v-if="tx.receipt"
            aria-label="Ricevuta allegata"
            class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6] shrink-0"
          />
          <Repeat
            v-if="tx.recurring_rule"
            title="Movimento ricorrente"
            class="h-3 w-3 text-[var(--ink-muted)] shrink-0"
          />
          <span
            v-if="financeStore.pendingOutboxIds.has(tx.id)"
            title="In attesa di sincronizzazione offline"
            class="h-1.5 w-1.5 rounded-full bg-[#D97706] shrink-0"
          />
        </div>

        <div class="flex items-center gap-1.5 text-xs text-[var(--ink-muted)] min-w-0 mt-0.5">
          <span class="truncate">{{ rowSubtitle }}</span>
          <span
            v-if="expenseType"
            class="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold"
            :style="{ backgroundColor: `${expenseType.color || '#0066FF'}1A`, color: expenseType.color || '#0066FF' }"
          >
            {{ expenseType.name }}
          </span>
        </div>
      </div>
    </div>

    <div class="shrink-0 flex flex-col items-end leading-tight">
      <span
        class="tabular-nums text-sm font-semibold"
        :class="isPositive ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
      >
        {{ formattedAmount }}
      </span>
      <span
        v-if="tx.foreign_currency && tx.foreign_currency.toUpperCase() !== 'EUR' && tx.foreign_amount_cents && tx.foreign_amount_cents > 0"
        class="tabular-nums text-[11px] font-medium text-[var(--ink-muted)] mt-0.5"
      >
        {{ formatForeignCents(tx.foreign_amount_cents, tx.foreign_currency) }}
      </span>
    </div>
  </button>
</template>
