<script setup lang="ts">
import { ChevronDown, ChevronUp, EyeOff } from 'lucide-vue-next';
import BudgetProgressCard from '@/components/BudgetProgressCard.vue';
import CashflowChartCard from '@/components/CashflowChartCard.vue';
import HeroBalanceCard from '@/components/HeroBalanceCard.vue';
import TransactionFeedCard from '@/components/TransactionFeedCard.vue';
import AccountsSnapshotWidget from '@/components/dashboard/AccountsSnapshotWidget.vue';
import TopCategoriesWidget from '@/components/dashboard/TopCategoriesWidget.vue';
import UpcomingRecurringWidget from '@/components/dashboard/UpcomingRecurringWidget.vue';
import type { DashboardWidgetId, VisibleDashboardWidget } from '@/domain/dashboardLayout';

defineProps<{
  widget: VisibleDashboardWidget;
  isInlineReorderMode: boolean;
  visibleCount: number;
  canHideMore: boolean;
}>();

const emit = defineEmits<{
  (e: 'move', id: DashboardWidgetId, direction: 'up' | 'down'): void;
  (e: 'hide', id: DashboardWidgetId): void;
}>();
</script>

<template>
  <div
    class="rounded-3xl transition-all duration-200"
    :class="
      isInlineReorderMode
        ? 'ring-2 ring-[#0066FF]/40 bg-[#0066FF]/[0.03] overflow-hidden'
        : ''
    "
  >
    <div
      v-if="isInlineReorderMode"
      class="px-4 py-2 bg-[#0066FF]/8 border-b border-[#0066FF]/15 flex items-center justify-between gap-2"
    >
      <div class="flex items-center gap-2 min-w-0">
        <span class="tabular-nums px-1.5 py-0.5 rounded-md bg-[#0066FF] text-white text-[10px] font-bold shrink-0">
          #{{ widget.visibleIndex + 1 }}
        </span>
        <span class="text-xs font-semibold text-[var(--ink-primary)] truncate">
          {{ widget.meta.title }}
        </span>
      </div>

      <div class="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          :disabled="widget.visibleIndex === 0"
          :aria-label="`Sposta ${widget.meta.title} prima`"
          class="tactile-btn h-7 w-7 rounded-full flex items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--card-surface)] disabled:opacity-30"
          @click="emit('move', widget.id, 'up')"
        >
          <ChevronUp class="h-4 w-4" />
        </button>
        <button
          type="button"
          :disabled="widget.visibleIndex === visibleCount - 1"
          :aria-label="`Sposta ${widget.meta.title} dopo`"
          class="tactile-btn h-7 w-7 rounded-full flex items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--card-surface)] disabled:opacity-30"
          @click="emit('move', widget.id, 'down')"
        >
          <ChevronDown class="h-4 w-4" />
        </button>
        <button
          type="button"
          :disabled="!canHideMore"
          :aria-label="`Nascondi ${widget.meta.title}`"
          class="tactile-btn h-7 w-7 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10 disabled:opacity-30"
          @click="emit('hide', widget.id)"
        >
          <EyeOff class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <HeroBalanceCard v-if="widget.id === 'hero_balance'" />
    <CashflowChartCard v-else-if="widget.id === 'cashflow_chart'" />
    <AccountsSnapshotWidget v-else-if="widget.id === 'accounts_snapshot'" />
    <UpcomingRecurringWidget v-else-if="widget.id === 'upcoming_recurring'" />
    <BudgetProgressCard v-else-if="widget.id === 'budget_progress'" />
    <TopCategoriesWidget v-else-if="widget.id === 'top_categories'" />
    <TransactionFeedCard v-else-if="widget.id === 'recent_transactions'" :dashboard-limit="8" />
  </div>
</template>
