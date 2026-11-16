<script setup lang="ts">
import { computed } from 'vue';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { formatCentsToEUR, formatHeroBalance } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const heroParts = computed(() =>
  formatHeroBalance(financeStore.displayedBalanceCents),
);

const monthlyDelta = computed(() => financeStore.currentMonthStats.netDeltaCents);
const isPositiveDelta = computed(() => monthlyDelta.value >= 0);

const accountOptions = computed<GlassSelectOption[]>(() => [
  {
    value: 'all',
    label: 'Patrimonio netto',
    badge: formatCentsToEUR(financeStore.totalNetWorthCents),
    group: 'Riepilogo',
  },
  ...financeStore.activeAccounts.map((acc) => {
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
]);

const selectedAccountLabel = computed(() => {
  if (uiStore.selectedAccountId === 'all') {
    return financeStore.excludedNetWorthCents !== 0
      ? `Esclusi: ${formatCentsToEUR(financeStore.excludedNetWorthCents)}`
      : 'Patrimonio netto';
  }
  return financeStore.accountById.get(uiStore.selectedAccountId)?.name ?? 'Conto';
});
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
    <!-- Top Account Selector Pill -->
    <div class="flex items-center justify-between gap-3 mb-5">
      <GlassSelect
        v-model="uiStore.selectedAccountId"
        :options="accountOptions"
        variant="pill"
        aria-label="Seleziona conto"
        :min-popover-width="250"
      />

      <span class="tabular-nums text-xs font-medium text-[var(--ink-muted)] truncate">
        {{ selectedAccountLabel }}
      </span>
    </div>

    <!-- Hero Balance (Centered on iPhone, Left-aligned on iPad/Mac) -->
    <div class="text-center md:text-left">
      <div class="tabular-nums tracking-tight font-bold text-[var(--ink-primary)] leading-none">
        <span class="text-4xl sm:text-[44px]">{{ heroParts.sign }}{{ heroParts.integerPart }}</span>
        <span class="text-2xl sm:text-3xl opacity-70 font-semibold">{{ heroParts.decimalPart }}</span>
      </div>

      <!-- Monthly Net Cashflow Badge -->
      <div class="mt-3 flex items-center justify-center md:justify-start gap-2">
        <span
          class="tabular-nums inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
          :class="
            isPositiveDelta
              ? 'text-[#0D9488] bg-[#0D9488]/12'
              : 'text-[var(--ink-primary)] bg-[var(--surface-subtle)]'
          "
        >
          <TrendingUp v-if="isPositiveDelta" class="h-3.5 w-3.5" />
          <TrendingDown v-else class="h-3.5 w-3.5" />
          {{ formatCentsToEUR(monthlyDelta, true) }} questo mese
        </span>
      </div>
    </div>

    <!-- Monthly Inflow / Outflow Mini Summary -->
    <div class="grid grid-cols-2 gap-2.5 mt-5">
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Entrate
        </div>
        <div class="tabular-nums text-sm font-bold text-[#0D9488] mt-0.5">
          {{ formatCentsToEUR(financeStore.currentMonthStats.incomeCents, true) }}
        </div>
      </div>
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Uscite
        </div>
        <div class="tabular-nums text-sm font-bold text-[var(--ink-primary)] mt-0.5">
          {{ formatCentsToEUR(-financeStore.currentMonthStats.expenseCents) }}
        </div>
      </div>
    </div>

    <!-- Revolut-style Circular Quick-Action Cluster -->
    <div class="grid grid-cols-4 gap-2 mt-6">
      <button
        type="button"
        class="tactile-btn flex flex-col items-center gap-1.5 group min-h-[44px]"
        @click="uiStore.openQuickTransaction('expense')"
      >
        <span class="h-12 w-12 rounded-full bg-[#0066FF] text-white flex items-center justify-center shadow-md shadow-[#0066FF]/20">
          <ArrowUpRight class="h-5 w-5" />
        </span>
        <span class="text-xs font-semibold text-[var(--ink-primary)]">+ Spesa</span>
      </button>

      <button
        type="button"
        class="tactile-btn flex flex-col items-center gap-1.5 group min-h-[44px]"
        @click="uiStore.openQuickTransaction('income')"
      >
        <span class="h-12 w-12 rounded-full bg-[#0D9488]/12 text-[#0D9488] border border-[#0D9488]/20 flex items-center justify-center">
          <ArrowDownLeft class="h-5 w-5" />
        </span>
        <span class="text-xs font-semibold text-[var(--ink-primary)]">+ Entrata</span>
      </button>

      <button
        type="button"
        class="tactile-btn flex flex-col items-center gap-1.5 group min-h-[44px]"
        @click="uiStore.openQuickTransaction('transfer')"
      >
        <span class="h-12 w-12 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-primary)] border border-[var(--card-border)] flex items-center justify-center">
          <ArrowLeftRight class="h-5 w-5" />
        </span>
        <span class="text-xs font-semibold text-[var(--ink-primary)]">Giroconto</span>
      </button>

      <button
        type="button"
        class="tactile-btn flex flex-col items-center gap-1.5 group min-h-[44px]"
        @click="uiStore.openBudgetModal(null)"
      >
        <span class="h-12 w-12 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-primary)] border border-[var(--card-border)] flex items-center justify-center">
          <Target class="h-5 w-5" />
        </span>
        <span class="text-xs font-semibold text-[var(--ink-primary)]">Budget</span>
      </button>
    </div>
  </section>
</template>
