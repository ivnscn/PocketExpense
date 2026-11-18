<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-vue-next';
import BudgetProgressCard from '@/components/BudgetProgressCard.vue';
import CashflowChartCard from '@/components/CashflowChartCard.vue';
import HeroBalanceCard from '@/components/HeroBalanceCard.vue';
import TransactionFeedCard from '@/components/TransactionFeedCard.vue';
import AccountsSnapshotWidget from '@/components/dashboard/AccountsSnapshotWidget.vue';
import TopCategoriesWidget from '@/components/dashboard/TopCategoriesWidget.vue';
import UpcomingRecurringWidget from '@/components/dashboard/UpcomingRecurringWidget.vue';
import { useDashboardLayout } from '@/composables/useDashboardLayout';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const {
  visibleWidgets,
  hiddenCount,
  canHideMore,
  isCustomized,
  toggleWidgetVisibility,
  moveVisibleWidget,
  resetDashboardLayout,
} = useDashboardLayout();

const isInlineReorderMode = ref(false);

const activeAccountName = computed(() => {
  if (uiStore.selectedAccountId === 'all') return null;
  return financeStore.accountById.get(uiStore.selectedAccountId)?.name ?? 'Conto';
});
</script>

<template>
  <div class="space-y-4 md:space-y-5">
    <!-- Home Action Bar -->
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <div class="flex flex-wrap items-center gap-2 min-h-[36px]">
        <button
          v-if="activeAccountName"
          type="button"
          class="tactile-btn h-9 px-3 rounded-full bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6] text-xs font-semibold inline-flex items-center gap-1.5"
          @click="uiStore.selectedAccountId = 'all'"
        >
          <span>Filtro: {{ activeAccountName }}</span>
          <X class="h-3.5 w-3.5" />
        </button>

        <button
          v-if="hiddenCount > 0"
          type="button"
          class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] tabular-nums"
          @click="uiStore.openDashboardCustomizer()"
        >
          {{ hiddenCount === 1 ? '1 widget nascosto' : `${hiddenCount} widget nascosti` }}
        </button>
      </div>

      <div class="flex items-center gap-2 ml-auto">
        <button
          v-if="visibleWidgets.length > 1"
          type="button"
          class="tactile-btn h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          :class="
            isInlineReorderMode
              ? 'bg-[#0066FF] text-white shadow-sm'
              : 'bg-[var(--card-surface)] border border-[var(--card-border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          "
          @click="isInlineReorderMode = !isInlineReorderMode"
        >
          <Check v-if="isInlineReorderMode" class="h-3.5 w-3.5" />
          <ArrowUpDown v-else class="h-3.5 w-3.5" />
          <span>{{ isInlineReorderMode ? 'Fine riordino' : 'Riordina' }}</span>
        </button>

        <button
          type="button"
          class="tactile-btn h-9 px-3.5 rounded-full bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5"
          @click="uiStore.openDashboardCustomizer()"
        >
          <SlidersHorizontal class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
          <span>Personalizza</span>
        </button>
      </div>
    </div>

    <!-- Customizable Bento Grid -->
    <TransitionGroup
      name="dashboard-grid"
      tag="div"
      class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 md:gap-5 items-start"
    >
      <div
        v-for="(widget, idx) in visibleWidgets"
        :key="widget.id"
        class="relative rounded-3xl transition-shadow duration-200"
        :class="[
          widget.spanClass,
          isInlineReorderMode ? 'ring-2 ring-[#0066FF]/35' : '',
        ]"
      >
        <div
          v-if="isInlineReorderMode"
          class="absolute top-3 right-3 z-20 liquid-glass rounded-full px-1.5 py-1 flex items-center gap-0.5 shadow-md"
        >
          <button
            type="button"
            :disabled="idx === 0"
            :aria-label="`Sposta ${widget.meta.title} prima`"
            class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
            @click="moveVisibleWidget(widget.id, 'up')"
          >
            <ChevronUp class="h-4 w-4" />
          </button>
          <button
            type="button"
            :disabled="idx === visibleWidgets.length - 1"
            :aria-label="`Sposta ${widget.meta.title} dopo`"
            class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
            @click="moveVisibleWidget(widget.id, 'down')"
          >
            <ChevronDown class="h-4 w-4" />
          </button>
          <button
            type="button"
            :disabled="!canHideMore"
            :aria-label="`Nascondi ${widget.meta.title}`"
            class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10 disabled:opacity-30"
            @click="toggleWidgetVisibility(widget.id)"
          >
            <EyeOff class="h-3.5 w-3.5" />
          </button>
        </div>

        <HeroBalanceCard v-if="widget.id === 'hero_balance'" />
        <CashflowChartCard v-else-if="widget.id === 'cashflow_chart'" />
        <AccountsSnapshotWidget v-else-if="widget.id === 'accounts_snapshot'" />
        <UpcomingRecurringWidget v-else-if="widget.id === 'upcoming_recurring'" />
        <BudgetProgressCard v-else-if="widget.id === 'budget_progress'" />
        <TopCategoriesWidget v-else-if="widget.id === 'top_categories'" />
        <TransactionFeedCard v-else-if="widget.id === 'recent_transactions'" :dashboard-limit="8" />
      </div>
    </TransitionGroup>

    <!-- Footer Personalization Controls -->
    <div class="pt-1 flex flex-wrap items-center justify-center gap-2.5">
      <button
        type="button"
        class="tactile-btn h-10 px-4 rounded-full liquid-glass text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-2"
        @click="uiStore.openDashboardCustomizer()"
      >
        <SlidersHorizontal class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
        <span>Personalizza Home</span>
      </button>

      <button
        v-if="isCustomized"
        type="button"
        class="tactile-btn h-10 px-4 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1.5"
        @click="resetDashboardLayout()"
      >
        <RotateCcw class="h-3.5 w-3.5" />
        <span>Ripristina predefiniti</span>
      </button>
    </div>
  </div>
</template>
