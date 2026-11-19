<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowLeftRight, Paperclip, Pencil, Repeat, Trash2, X } from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import { formatCentsToEUR, formatForeignCents } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Account } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const isDeleting = ref(false);

const tx = computed(() =>
  uiStore.inspectedTransactionId
    ? financeStore.transactions.find((t) => t.id === uiStore.inspectedTransactionId) ?? null
    : null,
);

const category = computed(() =>
  tx.value?.category ? financeStore.categoryById.get(tx.value.category) : undefined,
);
const expenseType = computed(() =>
  tx.value?.expense_type ? financeStore.transactionTypeById.get(tx.value.expense_type) : undefined,
);
const fromAccount = computed(() =>
  tx.value ? financeStore.accountById.get(tx.value.account) : undefined,
);
const toAccount = computed(() =>
  tx.value?.to_account ? financeStore.accountById.get(tx.value.to_account) : undefined,
);

function accountParentSubtitle(acc?: Account): string | null {
  if (!acc?.parent_account) return null;
  const parent = financeStore.accountById.get(acc.parent_account);
  return parent ? `Pocket di ${parent.name}` : null;
}

const txTypeLabel = computed(() => {
  if (!tx.value) return '';
  if (tx.value.type === 'income') return 'Entrata';
  if (tx.value.type === 'transfer') return 'Giroconto';
  return 'Spesa';
});

const txTitle = computed(() => {
  if (!tx.value) return '';
  if (tx.value.note.trim()) return tx.value.note.trim();
  if (tx.value.type === 'transfer') return 'Giroconto';
  return category.value?.name ?? txTypeLabel.value;
});

const formattedDate = computed(() => {
  if (!tx.value) return '';
  const raw = tx.value.date;
  const parsed = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
  const label = parsed.toLocaleDateString('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
});

const isPositive = computed(() => {
  if (!tx.value) return false;
  if (tx.value.type === 'income') return true;
  if (tx.value.type === 'transfer' && uiStore.selectedAccountId !== 'all') {
    const scope = financeStore.selectedAccountScopeIds;
    const fromIn = scope.has(tx.value.account);
    const toIn = Boolean(tx.value.to_account && scope.has(tx.value.to_account));
    return toIn && !fromIn;
  }
  return false;
});

const formattedAmount = computed(() => {
  const current = tx.value;
  if (!current) return '';
  if (current.type === 'income') return formatCentsToEUR(current.amount, true);
  if (current.type === 'expense') return formatCentsToEUR(-current.amount);
  if (uiStore.selectedAccountId !== 'all') {
    const scope = financeStore.selectedAccountScopeIds;
    const fromIn = scope.has(current.account);
    const toIn = Boolean(current.to_account && scope.has(current.to_account));
    if (toIn && !fromIn) return formatCentsToEUR(current.amount, true);
    if (fromIn && !toIn) return formatCentsToEUR(-current.amount);
  }
  return formatCentsToEUR(current.amount);
});

const isPendingSync = computed(() =>
  Boolean(tx.value && financeStore.pendingOutboxIds.has(tx.value.id)),
);

async function handleDelete(): Promise<void> {
  if (!tx.value || isDeleting.value) return;
  isDeleting.value = true;
  try {
    await financeStore.softDeleteTransaction(tx.value.id);
    uiStore.closeTransactionDetail();
  } finally {
    isDeleting.value = false;
  }
}
</script>

<template>
  <GlassModal
    :open="Boolean(tx)"
    max-width-class="md:max-w-[460px]"
    @close="uiStore.closeTransactionDetail()"
  >
    <template #header>
      <div v-if="tx" class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <div
            class="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0"
            :style="
              tx.type === 'transfer'
                ? { backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-primary)' }
                : { backgroundColor: `${category?.color || '#0066FF'}1A`, color: category?.color || '#0066FF' }
            "
          >
            <ArrowLeftRight v-if="tx.type === 'transfer'" class="h-5 w-5" />
            <component :is="resolveCategoryIcon(category?.icon)" v-else class="h-5 w-5" />
          </div>
          <span
            class="px-2.5 py-1 rounded-full text-xs font-semibold"
            :class="
              tx.type === 'income'
                ? 'bg-[#0D9488]/12 text-[#0D9488]'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
            "
          >
            {{ txTypeLabel }}
          </span>
        </div>

        <button
          type="button"
          aria-label="Chiudi dettaglio"
          class="tactile-btn h-11 w-11 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
          @click="uiStore.closeTransactionDetail()"
        >
          <X class="h-4.5 w-4.5" />
        </button>
      </div>
    </template>

    <div v-if="tx" class="space-y-4">
      <div class="text-center py-1">
        <div
          class="tabular-nums text-3xl font-bold tracking-tight"
          :class="isPositive ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
        >
          {{ formattedAmount }}
        </div>
        <div
          v-if="tx.foreign_currency && tx.foreign_currency.toUpperCase() !== 'EUR' && tx.foreign_amount_cents && tx.foreign_amount_cents > 0"
          class="tabular-nums text-xs font-medium text-[var(--ink-muted)] mt-1"
        >
          {{ formatForeignCents(tx.foreign_amount_cents, tx.foreign_currency) }}
        </div>
        <h3 class="text-base font-semibold text-[var(--ink-primary)] mt-2 break-words">
          {{ txTitle }}
        </h3>
        <p class="tabular-nums text-xs text-[var(--ink-muted)] mt-0.5">
          {{ formattedDate }}
        </p>
      </div>

      <div class="rounded-2xl bg-[var(--surface-subtle)] px-4 divide-y divide-[var(--card-border)] text-xs">
        <template v-if="tx.type === 'transfer'">
          <div class="py-3 flex items-center justify-between gap-3">
            <span class="text-[var(--ink-muted)] font-medium">Da conto</span>
            <div class="text-right min-w-0">
              <div class="font-semibold text-[var(--ink-primary)] truncate">{{ fromAccount?.name ?? 'Conto' }}</div>
              <div v-if="accountParentSubtitle(fromAccount)" class="text-[11px] text-[var(--ink-muted)]">
                {{ accountParentSubtitle(fromAccount) }}
              </div>
            </div>
          </div>
          <div class="py-3 flex items-center justify-between gap-3">
            <span class="text-[var(--ink-muted)] font-medium">A conto</span>
            <div class="text-right min-w-0">
              <div class="font-semibold text-[var(--ink-primary)] truncate">{{ toAccount?.name ?? 'Conto' }}</div>
              <div v-if="accountParentSubtitle(toAccount)" class="text-[11px] text-[var(--ink-muted)]">
                {{ accountParentSubtitle(toAccount) }}
              </div>
            </div>
          </div>
        </template>

        <template v-else>
          <div class="py-3 flex items-center justify-between gap-3">
            <span class="text-[var(--ink-muted)] font-medium">Conto / Pocket</span>
            <div class="text-right min-w-0">
              <div class="font-semibold text-[var(--ink-primary)] truncate">{{ fromAccount?.name ?? 'Conto' }}</div>
              <div v-if="accountParentSubtitle(fromAccount)" class="text-[11px] text-[var(--ink-muted)]">
                {{ accountParentSubtitle(fromAccount) }}
              </div>
            </div>
          </div>

          <div class="py-3 flex items-center justify-between gap-3">
            <span class="text-[var(--ink-muted)] font-medium">Categoria</span>
            <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
              <span
                class="h-5 w-5 rounded-md flex items-center justify-center shrink-0"
                :style="{ backgroundColor: `${category?.color || '#0066FF'}1A`, color: category?.color || '#0066FF' }"
              >
                <component :is="resolveCategoryIcon(category?.icon)" class="h-3 w-3" />
              </span>
              {{ category?.name ?? 'Senza categoria' }}
            </span>
          </div>

          <div v-if="expenseType" class="py-3 flex items-center justify-between gap-3">
            <span class="text-[var(--ink-muted)] font-medium">Tipo / Natura</span>
            <span
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold"
              :style="{ backgroundColor: `${expenseType.color || '#0066FF'}1A`, color: expenseType.color || '#0066FF' }"
            >
              <component :is="resolveCategoryIcon(expenseType.icon)" class="h-3 w-3" />
              {{ expenseType.name }}
            </span>
          </div>
        </template>

        <div v-if="tx.recurring_rule" class="py-3 flex items-center justify-between gap-3">
          <span class="text-[var(--ink-muted)] font-medium">Origine</span>
          <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
            <Repeat class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
            Movimento ricorrente
          </span>
        </div>

        <div class="py-3 flex items-center justify-between gap-3">
          <span class="text-[var(--ink-muted)] font-medium">Sincronizzazione</span>
          <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
            <span
              class="h-2 w-2 rounded-full shrink-0"
              :class="isPendingSync ? 'bg-[#D97706]' : 'bg-[#0D9488]'"
            />
            {{ isPendingSync ? 'In attesa di sincronizzazione offline' : 'Sincronizzato' }}
          </span>
        </div>
      </div>

      <div class="space-y-2.5 pt-1">
        <button
          type="button"
          class="tactile-btn h-11 w-full rounded-2xl bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-[var(--ink-primary)] hover:text-[#0066FF] dark:hover:text-[#3B82F6] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
          @click="uiStore.openEditTransaction(tx.id)"
        >
          <Pencil class="h-4 w-4" />
          Modifica transazione
        </button>

        <button
          v-if="tx.receipt"
          type="button"
          class="tactile-btn h-11 w-full rounded-2xl bg-[#0066FF]/10 hover:bg-[#0066FF]/15 text-[#0066FF] dark:text-[#3B82F6] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
          @click="uiStore.openReceiptPreview(tx.id)"
        >
          <Paperclip class="h-4 w-4" />
          Visualizza ricevuta
        </button>

        <button
          type="button"
          :disabled="isDeleting"
          class="tactile-btn h-11 w-full rounded-2xl bg-[#E11D48]/10 hover:bg-[#E11D48]/15 text-[#E11D48] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          @click="handleDelete"
        >
          <Trash2 class="h-4 w-4" />
          {{ isDeleting ? 'Eliminazione...' : 'Elimina transazione' }}
        </button>
      </div>
    </div>
  </GlassModal>
</template>
