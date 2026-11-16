<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { Delete, Paperclip, X } from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { TransactionType } from '@/types/models';
import { formatCentsToEUR, parseCurrencyInputToCents } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const txType = ref<TransactionType>('expense');
const accountId = ref<string>('');
const toAccountId = ref<string>('');
const categoryId = ref<string>('');
const expenseTypeId = ref<string>('');
const note = ref<string>('');
const dateStr = ref<string>('');
const receiptBlob = ref<Blob | undefined>(undefined);
const receiptFileName = ref<string>('');

// Mobile 4x3 keypad state
const keypadRaw = ref<string>('');

// Desktop math expression input state
const desktopExpr = ref<string>('');
const desktopInputRef = ref<HTMLInputElement | null>(null);
const errorMsg = ref<string | null>(null);
const isSaving = ref<boolean>(false);

const availableCategories = computed(() => {
  const targetType = txType.value === 'income' ? 'income' : 'expense';
  return financeStore.activeCategories
    .filter((c) => c.type === targetType || c.type === 'both')
    .sort((a, b) => {
      const aExact = a.type === targetType ? 0 : 1;
      const bExact = b.type === targetType ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      return (a.sort_order ?? 9999) - (b.sort_order ?? 9999);
    });
});

const availableExpenseTypes = computed(() => {
  const targetType = txType.value === 'income' ? 'income' : 'expense';
  return financeStore.activeTransactionTypes.filter(
    (t) => t.applies_to === targetType || t.applies_to === 'both',
  );
});

const accountOptions = computed<GlassSelectOption[]>(() =>
  [...financeStore.activeAccounts]
    .sort((a, b) => {
      const aInc = financeStore.isAccountIncludedInNetWorth(a) ? 0 : 1;
      const bInc = financeStore.isAccountIncludedInNetWorth(b) ? 0 : 1;
      return aInc - bInc;
    })
    .map((acc) => {
      const accType = financeStore.resolveAccountType(acc);
      return {
        value: acc.id,
        label: acc.name,
        icon: resolveCategoryIcon(acc.icon || accType?.icon || 'landmark'),
        colorDot: acc.color || accType?.color || '#0066FF',
        badge: formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0),
        group: financeStore.isAccountIncludedInNetWorth(acc)
          ? 'Nel patrimonio'
          : 'Esclusi dal patrimonio',
      };
    }),
);

const toAccountOptions = computed<GlassSelectOption[]>(() =>
  financeStore.activeAccounts
    .filter((a) => a.id !== accountId.value)
    .map((acc) => {
      const accType = financeStore.resolveAccountType(acc);
      return {
        value: acc.id,
        label: acc.name,
        icon: resolveCategoryIcon(acc.icon || accType?.icon || 'landmark'),
        colorDot: acc.color || accType?.color || '#0066FF',
        badge: formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0),
      };
    }),
);

const categoryOptions = computed<GlassSelectOption[]>(() =>
  availableCategories.value.map((cat) => {
    const parentCat = cat.parent ? financeStore.categoryById.get(cat.parent) : undefined;
    return {
      value: cat.id,
      label: cat.name,
      subtitle: parentCat ? `Sottocategoria di ${parentCat.name}` : undefined,
      icon: resolveCategoryIcon(cat.icon),
      colorDot: cat.color || '#0066FF',
      group:
        cat.type === 'both'
          ? 'Entrate & Uscite'
          : cat.type === 'income'
            ? 'Entrate'
            : 'Uscite',
    };
  }),
);

const expenseTypeOptions = computed<GlassSelectOption[]>(() => [
  {
    value: '',
    label: 'Nessun tipo',
    group: 'Classificazione spesa',
  },
  ...availableExpenseTypes.value.map((t) => ({
    value: t.id,
    label: t.name,
    icon: resolveCategoryIcon(t.icon),
    colorDot: t.color || '#0066FF',
    group: t.applies_to === 'both' ? 'Generali' : 'Specifiche',
  })),
]);

const mobileCents = computed<number | null>(() => {
  if (!keypadRaw.value) return null;
  return parseCurrencyInputToCents(keypadRaw.value);
});

const desktopCents = computed<number | null>(() => {
  if (!desktopExpr.value.trim()) return null;
  return parseCurrencyInputToCents(desktopExpr.value);
});

const isDesktopViewport = (): boolean =>
  typeof window !== 'undefined' && window.innerWidth >= 768;

const activeResolvedCents = computed<number | null>(() =>
  isDesktopViewport() ? desktopCents.value : mobileCents.value,
);

function todayLocalInputDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function resetForm(): void {
  txType.value = uiStore.quickTxInitialType;
  const preferredAccount =
    uiStore.selectedAccountId !== 'all'
      ? uiStore.selectedAccountId
      : financeStore.activeAccounts[0]?.id ?? '';
  accountId.value = preferredAccount;
  toAccountId.value =
    financeStore.activeAccounts.find((a) => a.id !== preferredAccount)?.id ?? preferredAccount;
  categoryId.value = availableCategories.value[0]?.id ?? '';
  expenseTypeId.value = '';
  note.value = '';
  dateStr.value = todayLocalInputDate();
  keypadRaw.value = '';
  desktopExpr.value = '';
  receiptBlob.value = undefined;
  receiptFileName.value = '';
  errorMsg.value = null;
}

watch(
  () => uiStore.isQuickTxModalOpen,
  async (open) => {
    if (open) {
      resetForm();
      await nextTick();
      if (isDesktopViewport()) {
        desktopInputRef.value?.focus();
      }
    }
  },
);

watch(txType, () => {
  const match = availableCategories.value.find((c) => c.id === categoryId.value);
  if (!match) {
    categoryId.value = availableCategories.value[0]?.id ?? '';
  }
  const typeMatch = availableExpenseTypes.value.find((t) => t.id === expenseTypeId.value);
  if (!typeMatch) {
    expenseTypeId.value = '';
  }
});

watch(accountId, (newAccId) => {
  if (toAccountId.value === newAccId) {
    const alternative = financeStore.activeAccounts.find((a) => a.id !== newAccId);
    if (alternative) {
      toAccountId.value = alternative.id;
    }
  }
});

function clearReceipt(): void {
  receiptBlob.value = undefined;
  receiptFileName.value = '';
}

function pressKeypad(key: string): void {
  errorMsg.value = null;
  if (key === 'back') {
    keypadRaw.value = keypadRaw.value.slice(0, -1);
    return;
  }
  if (key === ',') {
    if (keypadRaw.value.includes(',')) return;
    keypadRaw.value = keypadRaw.value ? `${keypadRaw.value},` : '0,';
    return;
  }
  const parts = keypadRaw.value.split(',');
  if (parts.length === 2 && (parts[1]?.length ?? 0) >= 2) {
    return;
  }
  if (keypadRaw.value === '0') {
    keypadRaw.value = key;
    return;
  }
  if (keypadRaw.value.length >= 10) return;
  keypadRaw.value += key;
}

function handleFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) {
    receiptBlob.value = undefined;
    receiptFileName.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    errorMsg.value = 'Il file allegato supera il limite di 5 MB.';
    return;
  }
  receiptBlob.value = file;
  receiptFileName.value = file.name;
}

async function handleSubmit(): Promise<void> {
  errorMsg.value = null;
  const cents = activeResolvedCents.value;

  if (!cents || cents < 1) {
    errorMsg.value = 'Inserisci un importo valido maggiore di 0,00 €.';
    return;
  }
  if (!accountId.value) {
    errorMsg.value = 'Seleziona un conto.';
    return;
  }
  if (txType.value === 'transfer' && (!toAccountId.value || toAccountId.value === accountId.value)) {
    errorMsg.value = 'Seleziona un conto di destinazione diverso.';
    return;
  }

  isSaving.value = true;
  try {
    const now = new Date();
    const todayStr = todayLocalInputDate();
    const dateIso =
      dateStr.value && dateStr.value !== todayStr
        ? new Date(`${dateStr.value}T12:00:00`).toISOString()
        : now.toISOString();

    await financeStore.createTransaction({
      account: accountId.value,
      to_account: txType.value === 'transfer' ? toAccountId.value : '',
      category: txType.value === 'transfer' ? '' : categoryId.value,
      type: txType.value,
      expenseType: txType.value === 'transfer' ? '' : expenseTypeId.value,
      tags: txType.value === 'transfer' || !expenseTypeId.value ? [] : [expenseTypeId.value],
      amountCents: cents,
      dateIso,
      note: note.value,
      receiptBlob: receiptBlob.value,
      receiptFileName: receiptFileName.value,
    });

    uiStore.closeQuickTransaction();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Errore nel salvataggio.';
  } finally {
    isSaving.value = false;
  }
}

const keypadDisplay = computed(() => {
  if (!keypadRaw.value) return '0,00 €';
  const cents = mobileCents.value;
  if (keypadRaw.value.endsWith(',')) return `${keypadRaw.value}00 €`;
  return cents !== null ? formatCentsToEUR(cents) : `${keypadRaw.value} €`;
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="uiStore.isQuickTxModalOpen"
      class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
      @click.self="uiStore.closeQuickTransaction()"
    >
      <!-- iPhone / Mobile Bottom Sheet (< 768px) -->
      <div
        class="md:hidden w-full liquid-glass rounded-t-3xl px-4 pt-3 max-h-[92dvh] overflow-y-auto"
        style="padding-bottom: max(1rem, env(safe-area-inset-bottom));"
      >
        <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/35 mb-3" />

        <div class="flex items-center justify-between mb-3">
          <div
            class="grid grid-cols-3 gap-1 p-1 rounded-2xl flex-1 mr-2"
            style="background-color: var(--surface-subtle);"
          >
            <button
              v-for="tab in (['expense', 'income', 'transfer'] as const)"
              :key="tab"
              type="button"
              class="h-9 rounded-xl text-xs font-semibold transition-colors"
              :class="
                txType === tab
                  ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              "
              @click="txType = tab"
            >
              {{ tab === 'expense' ? 'Spesa' : tab === 'income' ? 'Entrata' : 'Giroconto' }}
            </button>
          </div>
          <button
            type="button"
            aria-label="Chiudi"
            class="h-9 w-9 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
            @click="uiStore.closeQuickTransaction()"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Hero Amount Display -->
        <div class="py-2 text-center">
          <div
            class="tabular-nums text-4xl font-bold tracking-tight"
            :class="txType === 'income' ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
          >
            {{ keypadDisplay }}
          </div>
        </div>

        <!-- Horizontal Category Pill Scroller -->
        <div
          v-if="txType !== 'transfer'"
          class="flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5"
        >
          <button
            v-for="cat in availableCategories"
            :key="cat.id"
            type="button"
            class="tactile-btn shrink-0 h-10 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border"
            :class="
              categoryId === cat.id
                ? 'bg-[#0066FF] text-white border-[#0066FF]'
                : 'bg-[var(--card-surface)] text-[var(--ink-primary)] border-[var(--card-border)]'
            "
            @click="categoryId = cat.id"
          >
            <component
              :is="resolveCategoryIcon(cat.icon)"
              class="h-3.5 w-3.5"
              :style="categoryId !== cat.id ? { color: cat.color || '#0066FF' } : undefined"
            />
            <span>{{ cat.name }}</span>
          </button>
        </div>

        <!-- Horizontal Expense Type / Tag Scroller -->
        <div
          v-if="txType !== 'transfer' && availableExpenseTypes.length > 0"
          class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1"
        >
          <button
            type="button"
            class="tactile-btn shrink-0 h-8 px-3 rounded-full text-[11px] font-semibold border transition-colors"
            :class="
              expenseTypeId === ''
                ? 'bg-[var(--ink-primary)] text-[var(--card-surface)] border-transparent'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] border-transparent'
            "
            @click="expenseTypeId = ''"
          >
            Standard
          </button>
          <button
            v-for="t in availableExpenseTypes"
            :key="t.id"
            type="button"
            class="tactile-btn shrink-0 h-8 px-3 rounded-full text-[11px] font-semibold border flex items-center gap-1 transition-colors"
            :style="
              expenseTypeId === t.id
                ? {
                    backgroundColor: t.color || '#0066FF',
                    color: '#FFFFFF',
                    borderColor: t.color || '#0066FF',
                  }
                : {
                    backgroundColor: 'var(--card-surface)',
                    color: 'var(--ink-secondary)',
                    borderColor: 'var(--card-border)',
                  }
            "
            @click="expenseTypeId = expenseTypeId === t.id ? '' : t.id"
          >
            <component
              :is="resolveCategoryIcon(t.icon)"
              class="h-3 w-3"
              :style="expenseTypeId !== t.id ? { color: t.color || '#0066FF' } : undefined"
            />
            <span>{{ t.name }}</span>
          </button>
        </div>

        <!-- Account + Note Compact Row -->
        <div class="grid grid-cols-2 gap-2 mt-2">
          <GlassSelect
            v-model="accountId"
            :options="accountOptions"
            size="sm"
            aria-label="Conto"
            :min-popover-width="230"
          />

          <GlassSelect
            v-if="txType === 'transfer'"
            v-model="toAccountId"
            :options="toAccountOptions"
            size="sm"
            aria-label="Conto di destinazione"
            :min-popover-width="230"
          />

          <input
            v-else
            v-model="note"
            type="text"
            placeholder="Nota (es. Esselunga)"
            class="h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)]"
          />
        </div>

        <div v-if="txType === 'transfer'" class="mt-2">
          <input
            v-model="note"
            type="text"
            placeholder="Nota giroconto"
            class="w-full h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)]"
          />
        </div>

        <!-- Mobile Receipt Attachment Row -->
        <div class="mt-2 flex items-center gap-2">
          <label
            class="tactile-btn flex-1 h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-medium text-[var(--ink-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Paperclip class="h-3.5 w-3.5 shrink-0" />
            <span class="truncate">{{ receiptFileName || 'Allega ricevuta (foto o PDF)' }}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              class="hidden"
              @change="handleFileChange"
            />
          </label>
          <button
            v-if="receiptBlob"
            type="button"
            aria-label="Rimuovi ricevuta"
            class="h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] shrink-0"
            @click="clearReceipt"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div
          v-if="errorMsg"
          class="mt-2 rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]"
        >
          {{ errorMsg }}
        </div>

        <!-- Custom 4x3 Tactile Numeric Keypad -->
        <div class="grid grid-cols-3 gap-2 mt-3">
          <button
            v-for="key in ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0']"
            :key="key"
            type="button"
            class="tactile-btn h-13 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xl font-semibold tabular-nums text-[var(--ink-primary)] flex items-center justify-center"
            @click="pressKeypad(key)"
          >
            {{ key }}
          </button>
          <button
            type="button"
            aria-label="Cancella cifra"
            class="tactile-btn h-13 rounded-2xl bg-[var(--surface-subtle)] text-[var(--ink-primary)] flex items-center justify-center"
            @click="pressKeypad('back')"
          >
            <Delete class="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          :disabled="isSaving"
          class="tactile-btn mt-3 w-full h-12 rounded-2xl bg-[#0066FF] text-white font-semibold text-sm shadow-md shadow-[#0066FF]/20 disabled:opacity-50"
          @click="handleSubmit"
        >
          {{ isSaving ? 'Salvataggio...' : 'Salva movimento' }}
        </button>
      </div>

      <!-- Mac / iPad Centered Liquid Glass Modal (>= 768px) -->
      <form
        class="hidden md:flex flex-col w-full max-w-[460px] liquid-glass rounded-2xl p-6 space-y-4"
        @submit.prevent="handleSubmit"
      >
        <div class="flex items-center justify-between">
          <div
            class="grid grid-cols-3 gap-1 p-1 rounded-xl flex-1 mr-3"
            style="background-color: var(--surface-subtle);"
          >
            <button
              v-for="tab in (['expense', 'income', 'transfer'] as const)"
              :key="tab"
              type="button"
              class="h-8 rounded-lg text-xs font-semibold transition-colors"
              :class="
                txType === tab
                  ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              "
              @click="txType = tab"
            >
              {{ tab === 'expense' ? 'Spesa' : tab === 'income' ? 'Entrata' : 'Giroconto' }}
            </button>
          </div>
          <button
            type="button"
            aria-label="Chiudi"
            class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            @click="uiStore.closeQuickTransaction()"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Keyboard-First Expression Input (supports e.g. "12.50 + 4") -->
        <div>
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
            Importo (€ o espressione es. 12.50 + 4)
          </label>
          <div class="relative">
            <input
              ref="desktopInputRef"
              v-model="desktopExpr"
              type="text"
              inputmode="text"
              placeholder="0,00"
              class="w-full h-14 px-4 pr-28 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] text-2xl font-bold tabular-nums text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
            />
            <span
              v-if="desktopCents !== null"
              class="tabular-nums absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg text-xs font-semibold"
              :class="
                txType === 'income'
                  ? 'bg-[#0D9488]/12 text-[#0D9488]'
                  : 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]'
              "
            >
              = {{ formatCentsToEUR(desktopCents) }}
            </span>
          </div>
        </div>

        <!-- Categories & Custom Expense Type -->
        <div v-if="txType !== 'transfer'" class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Categoria
            </label>
            <GlassSelect
              v-model="categoryId"
              :options="categoryOptions"
              size="sm"
              aria-label="Categoria"
              :min-popover-width="230"
            />
          </div>

          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Tipo / Natura
            </label>
            <GlassSelect
              v-model="expenseTypeId"
              :options="expenseTypeOptions"
              size="sm"
              aria-label="Tipo di spesa"
              :min-popover-width="210"
            />
          </div>
        </div>

        <!-- Accounts & Date -->
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              {{ txType === 'transfer' ? 'Da conto' : 'Conto' }}
            </label>
            <GlassSelect
              v-model="accountId"
              :options="accountOptions"
              size="sm"
              :aria-label="txType === 'transfer' ? 'Da conto' : 'Conto'"
              :min-popover-width="240"
            />
          </div>

          <div v-if="txType === 'transfer'">
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              A conto
            </label>
            <GlassSelect
              v-model="toAccountId"
              :options="toAccountOptions"
              size="sm"
              aria-label="A conto"
              :min-popover-width="240"
            />
          </div>

          <div v-else>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              Data
            </label>
            <input
              v-model="dateStr"
              type="date"
              class="w-full h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-medium text-[var(--ink-primary)] tabular-nums"
            />
          </div>
        </div>

        <!-- Note & Optional Receipt -->
        <div class="flex items-center gap-2">
          <input
            v-model="note"
            type="text"
            placeholder="Descrizione o esercente..."
            class="flex-1 h-10 px-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
          />
          <div class="flex items-center gap-1 shrink-0">
            <label
              class="tactile-btn h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-medium text-[var(--ink-secondary)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              :title="receiptFileName || 'Allega ricevuta'"
            >
              <Paperclip class="h-3.5 w-3.5" />
              <span class="max-w-[90px] truncate">{{ receiptFileName || 'Ricevuta' }}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                class="hidden"
                @change="handleFileChange"
              />
            </label>
            <button
              v-if="receiptBlob"
              type="button"
              aria-label="Rimuovi ricevuta"
              class="h-10 w-8 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48]"
              @click="clearReceipt"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div
          v-if="errorMsg"
          class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]"
        >
          {{ errorMsg }}
        </div>

        <div class="flex items-center justify-between pt-1">
          <span class="text-[11px] text-[var(--ink-muted)]">
            <kbd class="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] font-mono">↵</kbd> Salva ·
            <kbd class="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] font-mono">Esc</kbd> Chiudi
          </span>
          <button
            type="submit"
            :disabled="isSaving"
            class="tactile-btn h-10 px-5 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold shadow-md shadow-[#0066FF]/20 disabled:opacity-50"
          >
            {{ isSaving ? 'Salvataggio...' : 'Salva' }}
          </button>
        </div>
      </form>
    </div>
  </Teleport>
</template>
