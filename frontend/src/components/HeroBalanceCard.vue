<script setup lang="ts">
import { computed } from 'vue';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CornerDownRight,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-vue-next';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import { useAnimatedCents } from '@/composables/useAnimatedCents';
import { useHeroAccountOptions } from '@/composables/useHeroAccountOptions';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { formatCentsToEUR, formatHeroBalance } from '@/utils/currency';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const {
  selectedAccount,
  selectedAccountChildren,
  selectedParentAccount,
  accountOptions,
  selectedAccountLabel,
} = useHeroAccountOptions();

const animatedBalanceCents = useAnimatedCents(() => financeStore.displayedBalanceCents);
const animatedMonthlyDeltaCents = useAnimatedCents(
  () => financeStore.currentMonthStats.netDeltaCents,
);
const animatedIncomeCents = useAnimatedCents(() => financeStore.currentMonthStats.incomeCents);
const animatedExpenseCents = useAnimatedCents(() => financeStore.currentMonthStats.expenseCents);

const heroParts = computed(() => formatHeroBalance(animatedBalanceCents.value));
const isPositiveDelta = computed(() => financeStore.currentMonthStats.netDeltaCents >= 0);

const ownBalanceCents = computed(() =>
  selectedAccount.value
    ? financeStore.accountBalancesCents.get(selectedAccount.value.id) ?? 0
    : 0,
);

const pocketsBalanceCents = computed(() =>
  selectedAccountChildren.value.reduce(
    (sum, child) => sum + (financeStore.accountBalancesCents.get(child.id) ?? 0),
    0,
  ),
);
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
    <div class="flex items-center justify-between gap-3 mb-5">
      <GlassSelect
        v-model="uiStore.selectedAccountId"
        :options="accountOptions"
        variant="pill"
        aria-label="Seleziona conto"
        :min-popover-width="340"
      />

      <span class="tabular-nums text-xs font-medium text-[var(--ink-muted)] truncate">
        {{ selectedAccountLabel }}
      </span>
    </div>

    <div class="text-center md:text-left">
      <div class="tabular-nums tracking-tight font-bold text-[var(--ink-primary)] leading-none">
        <span class="text-4xl sm:text-[44px]">{{ heroParts.sign }}{{ heroParts.integerPart }}</span>
        <span class="text-2xl sm:text-3xl opacity-70 font-semibold">{{ heroParts.decimalPart }}</span>
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-center md:justify-start gap-2">
        <span
          class="tabular-nums inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-colors duration-200"
          :class="
            isPositiveDelta
              ? 'text-[#0D9488] bg-[#0D9488]/12'
              : 'text-[var(--ink-primary)] bg-[var(--surface-subtle)]'
          "
        >
          <TrendingUp v-if="isPositiveDelta" class="h-3.5 w-3.5" />
          <TrendingDown v-else class="h-3.5 w-3.5" />
          {{ formatCentsToEUR(animatedMonthlyDeltaCents, true) }} questo mese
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

      <div
        v-if="selectedAccount && selectedAccountChildren.length > 0"
        class="mt-4 rounded-2xl p-1.5 bg-[var(--surface-subtle)] border border-[var(--card-border)] flex flex-wrap items-center justify-between gap-2.5 text-left"
      >
        <div class="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-black/5 dark:bg-white/5">
          <button
            type="button"
            class="px-3 py-1 rounded-lg text-[11px] font-semibold transition-all"
            :class="
              uiStore.includeChildAccountsInView
                ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="uiStore.includeChildAccountsInView = true"
          >
            Consolidato
          </button>
          <button
            type="button"
            class="px-3 py-1 rounded-lg text-[11px] font-semibold transition-all"
            :class="
              !uiStore.includeChildAccountsInView
                ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="uiStore.includeChildAccountsInView = false"
          >
            Solo conto
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 tabular-nums text-[11px] px-1">
          <span class="px-2 py-0.5 rounded-lg bg-[var(--card-surface)] border border-[var(--card-border)] text-[var(--ink-secondary)] font-medium">
            Sul conto:
            <strong class="font-semibold text-[var(--ink-primary)]">
              {{ formatCentsToEUR(ownBalanceCents) }}
            </strong>
          </span>
          <span class="px-2 py-0.5 rounded-lg bg-[var(--card-surface)] border border-[var(--card-border)] text-[var(--ink-secondary)] font-medium">
            Nei pocket ({{ selectedAccountChildren.length }}):
            <strong class="font-semibold text-[var(--ink-primary)]">
              {{ formatCentsToEUR(pocketsBalanceCents) }}
            </strong>
          </span>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2.5 mt-5">
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Entrate
        </div>
        <div class="tabular-nums text-sm font-bold text-[#0D9488] mt-0.5">
          {{ formatCentsToEUR(animatedIncomeCents, true) }}
        </div>
      </div>
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Uscite
        </div>
        <div class="tabular-nums text-sm font-bold text-[var(--ink-primary)] mt-0.5">
          {{ formatCentsToEUR(-animatedExpenseCents) }}
        </div>
      </div>
    </div>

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
