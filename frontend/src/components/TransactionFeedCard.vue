<script setup lang="ts">
import { computed } from 'vue';
import { ArrowLeftRight, Paperclip, Repeat, Trash2 } from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Transaction } from '@/types/models';
import { formatCentsToEUR, formatForeignCents } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const expenseTypeFilterOptions = computed<GlassSelectOption[]>(() => [
  { value: 'all', label: 'Tutti i tipi' },
  ...financeStore.activeTransactionTypes.map((t) => ({
    value: t.id,
    label: t.name,
    icon: resolveCategoryIcon(t.icon),
    colorDot: t.color || '#0066FF',
  })),
]);

function rowTitle(tx: Transaction): string {
  if (tx.note.trim()) return tx.note.trim();
  if (tx.type === 'transfer') return 'Giroconto';
  return financeStore.categoryById.get(tx.category)?.name ?? (tx.type === 'income' ? 'Entrata' : 'Spesa');
}

function rowSubtitle(tx: Transaction): string {
  const accName = financeStore.accountById.get(tx.account)?.name ?? 'Conto';
  if (tx.type === 'transfer') {
    const destName = financeStore.accountById.get(tx.to_account)?.name ?? 'Conto';
    return `${accName} → ${destName}`;
  }
  const catName = financeStore.categoryById.get(tx.category)?.name;
  return catName ? `${catName} · ${accName}` : accName;
}

function resolveExpenseType(tx: Transaction) {
  if (!tx.expense_type) return undefined;
  return financeStore.transactionTypeById.get(tx.expense_type);
}

function formattedAmount(tx: Transaction): string {
  if (tx.type === 'income') {
    return formatCentsToEUR(tx.amount, true);
  }
  if (tx.type === 'expense') {
    return formatCentsToEUR(-tx.amount);
  }
  if (uiStore.selectedAccountId !== 'all') {
    if (tx.to_account === uiStore.selectedAccountId) {
      return formatCentsToEUR(tx.amount, true);
    }
    if (tx.account === uiStore.selectedAccountId) {
      return formatCentsToEUR(-tx.amount);
    }
  }
  return formatCentsToEUR(tx.amount);
}

function isPositiveAmount(tx: Transaction): boolean {
  if (tx.type === 'income') return true;
  if (tx.type === 'transfer' && uiStore.selectedAccountId !== 'all') {
    return tx.to_account === uiStore.selectedAccountId;
  }
  return false;
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-2.5 mb-4">
      <div class="flex items-center gap-2.5">
        <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)]">
          Transazioni
        </h2>
        <span class="tabular-nums text-xs font-medium text-[var(--ink-muted)]">
          {{ financeStore.filteredTransactions.length }}
        </span>
      </div>

      <GlassSelect
        v-if="financeStore.activeTransactionTypes.length > 0"
        v-model="financeStore.selectedExpenseTypeId"
        :options="expenseTypeFilterOptions"
        variant="pill"
        aria-label="Filtra per tipo di spesa"
        :min-popover-width="200"
      />
    </div>

    <div
      v-if="financeStore.groupedTransactions.length === 0"
      class="rounded-2xl p-6 text-center bg-[var(--surface-subtle)]"
    >
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        {{
          financeStore.selectedExpenseTypeId !== 'all'
            ? 'Nessun movimento per questo tipo di spesa'
            : 'Nessuna transazione registrata'
        }}
      </p>
      <button
        v-if="financeStore.selectedExpenseTypeId !== 'all'"
        type="button"
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)]"
        @click="financeStore.selectedExpenseTypeId = 'all'"
      >
        Mostra tutti i movimenti
      </button>
      <button
        v-else
        type="button"
        class="tactile-btn mt-3 h-10 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold"
        @click="uiStore.openQuickTransaction('expense')"
      >
        Aggiungi movimento
      </button>
    </div>

    <div v-else class="space-y-5">
      <div
        v-for="group in financeStore.groupedTransactions"
        :key="group.dateKey"
        class="space-y-2"
      >
        <div class="flex items-center justify-between px-1">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {{ group.label }}
          </h3>
          <span
            class="tabular-nums text-xs font-semibold"
            :class="
              group.netCents > 0
                ? 'text-[#0D9488]'
                : 'text-[var(--ink-muted)]'
            "
          >
            {{ formatCentsToEUR(group.netCents, group.netCents > 0) }}
          </span>
        </div>

        <div class="divide-y divide-[var(--card-border)]">
          <div
            v-for="tx in group.items"
            :key="tx.id"
            class="min-h-[56px] py-2.5 flex items-center justify-between gap-3 group"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
                :style="
                  tx.type === 'transfer'
                    ? { backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-primary)' }
                    : {
                        backgroundColor: `${financeStore.categoryById.get(tx.category)?.color || '#0066FF'}1A`,
                        color: financeStore.categoryById.get(tx.category)?.color || '#0066FF',
                      }
                "
              >
                <ArrowLeftRight v-if="tx.type === 'transfer'" class="h-4 w-4" />
                <component
                  :is="resolveCategoryIcon(financeStore.categoryById.get(tx.category)?.icon)"
                  v-else
                  class="h-4 w-4"
                />
              </div>

              <div class="min-w-0">
                <div class="flex items-center flex-wrap gap-1.5">
                  <span class="text-sm font-medium text-[var(--ink-primary)] truncate">
                    {{ rowTitle(tx) }}
                  </span>
                  <span
                    v-if="resolveExpenseType(tx)"
                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0"
                    :style="{
                      backgroundColor: `${resolveExpenseType(tx)?.color || '#0066FF'}1A`,
                      color: resolveExpenseType(tx)?.color || '#0066FF',
                    }"
                  >
                    <component
                      :is="resolveCategoryIcon(resolveExpenseType(tx)?.icon)"
                      class="h-2.5 w-2.5"
                    />
                    {{ resolveExpenseType(tx)?.name }}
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
                <div class="text-xs text-[var(--ink-muted)] truncate">
                  {{ rowSubtitle(tx) }}
                </div>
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
                <span
                  class="tabular-nums text-sm font-semibold"
                  :class="
                    isPositiveAmount(tx)
                      ? 'text-[#0D9488]'
                      : 'text-[var(--ink-primary)]'
                  "
                >
                  {{ formattedAmount(tx) }}
                </span>
                <span
                  v-if="
                    tx.foreign_currency &&
                    tx.foreign_currency.toUpperCase() !== 'EUR' &&
                    tx.foreign_amount_cents &&
                    tx.foreign_amount_cents > 0
                  "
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
        </div>
      </div>
    </div>
  </section>
</template>
