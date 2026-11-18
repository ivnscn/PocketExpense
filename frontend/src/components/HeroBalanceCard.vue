<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CornerDownRight,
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

const collapsedHeroParentIds = ref<Set<string>>(new Set());

function toggleHeroParentCollapse(parentId: string): void {
  const next = new Set(collapsedHeroParentIds.value);
  if (next.has(parentId)) next.delete(parentId);
  else next.add(parentId);
  collapsedHeroParentIds.value = next;
}

const heroParts = computed(() =>
  formatHeroBalance(financeStore.displayedBalanceCents),
);

const monthlyDelta = computed(() => financeStore.currentMonthStats.netDeltaCents);
const isPositiveDelta = computed(() => monthlyDelta.value >= 0);

const selectedAccount = computed(() =>
  uiStore.selectedAccountId === 'all'
    ? null
    : financeStore.accountById.get(uiStore.selectedAccountId) ?? null,
);

const selectedAccountChildren = computed(() =>
  selectedAccount.value
    ? financeStore.childrenByParentId.get(selectedAccount.value.id) ?? []
    : [],
);

const selectedParentAccount = computed(() =>
  selectedAccount.value?.parent_account
    ? financeStore.accountById.get(selectedAccount.value.parent_account) ?? null
    : null,
);

const accountOptions = computed<GlassSelectOption[]>(() => {
  const opts: GlassSelectOption[] = [
    {
      value: 'all',
      label: 'Patrimonio netto',
      badge: formatCentsToEUR(financeStore.totalNetWorthCents),
      group: 'Riepilogo',
    },
  ];
  const sortedRoots = [...financeStore.rootActiveAccounts].sort(
    (a, b) =>
      (financeStore.isAccountIncludedInNetWorth(a) ? 0 : 1) -
      (financeStore.isAccountIncludedInNetWorth(b) ? 0 : 1),
  );
  for (const root of sortedRoots) {
    const rootType = financeStore.resolveAccountType(root);
    const children = financeStore.childrenByParentId.get(root.id) ?? [];
    const hasChildren = children.length > 0;
    const group = financeStore.isAccountIncludedInNetWorth(root)
      ? 'Nel patrimonio'
      : 'Esclusi dal patrimonio';
    const ownCents = financeStore.accountBalancesCents.get(root.id) ?? 0;
    const totalCents = financeStore.accountTotalWithChildrenCents.get(root.id) ?? ownCents;
    opts.push({
      value: root.id,
      label: root.name,
      icon: resolveCategoryIcon(root.icon || rootType?.icon || 'landmark'),
      colorDot: root.color || rootType?.color || '#0066FF',
      badge: formatCentsToEUR(hasChildren ? totalCents : ownCents),
      subtitle: hasChildren ? `Disponibile: ${formatCentsToEUR(ownCents)}` : undefined,
      group,
      hasChildren,
      isCollapsed: collapsedHeroParentIds.value.has(root.id),
      onToggleCollapse: () => toggleHeroParentCollapse(root.id),
    });
    if (hasChildren && !collapsedHeroParentIds.value.has(root.id)) {
      for (const child of children) {
        const childType = financeStore.resolveAccountType(child);
        opts.push({
          value: child.id,
          label: child.name,
          icon: resolveCategoryIcon(child.icon || childType?.icon || 'piggy-bank'),
          colorDot: child.color || childType?.color || '#059669',
          badge: formatCentsToEUR(financeStore.accountBalancesCents.get(child.id) ?? 0),
          subtitle: !financeStore.isAccountIncludedInNetWorth(child)
            ? 'Escluso dal patrimonio'
            : undefined,
          group,
          indent: true,
        });
      }
    }
  }
  return opts;
});

const selectedAccountLabel = computed(() => {
  if (uiStore.selectedAccountId === 'all') {
    return financeStore.excludedNetWorthCents !== 0
      ? `Esclusi: ${formatCentsToEUR(financeStore.excludedNetWorthCents)}`
      : 'Patrimonio netto';
  }
  return selectedAccount.value?.name ?? 'Conto';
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
      <div class="mt-3 flex flex-wrap items-center justify-center md:justify-start gap-2">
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

        <button
          v-if="selectedParentAccount"
          type="button"
          class="tactile-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          @click="uiStore.selectedAccountId = selectedParentAccount.id"
        >
          <CornerDownRight class="h-3 w-3" />
          Pocket di {{ selectedParentAccount.name }}
        </button>
      </div>

      <!-- Parent Rollup & Scope Toggle when a Parent Account with Pockets is selected -->
      <div
        v-if="selectedAccount && selectedAccountChildren.length > 0"
        class="mt-3.5 rounded-2xl p-2.5 bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2 text-left"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-xs">
          <div>
            <span class="text-[var(--ink-muted)] font-medium">Consolidato: </span>
            <span class="font-bold text-[var(--ink-primary)]">
              {{ formatCentsToEUR(financeStore.accountTotalWithChildrenCents.get(selectedAccount.id) ?? 0) }}
            </span>
          </div>
          <div>
            <span class="text-[var(--ink-muted)] font-medium">Disponibile: </span>
            <span class="font-semibold text-[var(--ink-primary)]">
              {{ formatCentsToEUR(financeStore.accountBalancesCents.get(selectedAccount.id) ?? 0) }}
            </span>
          </div>
        </div>

        <div class="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)]">
          <button
            type="button"
            class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors"
            :class="
              uiStore.includeChildAccountsInView
                ? 'bg-[#0066FF] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="uiStore.includeChildAccountsInView = true"
          >
            Consolidato
          </button>
          <button
            type="button"
            class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors"
            :class="
              !uiStore.includeChildAccountsInView
                ? 'bg-[#0066FF] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="uiStore.includeChildAccountsInView = false"
          >
            Solo conto
          </button>
        </div>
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
