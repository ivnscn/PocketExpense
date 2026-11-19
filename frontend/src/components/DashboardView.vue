<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ArrowUpDown, Check, SlidersHorizontal, X } from 'lucide-vue-next';
import DashboardWidgetSlot from '@/components/dashboard/DashboardWidgetSlot.vue';
import { useDashboardLayout } from '@/composables/useDashboardLayout';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const {
  visibleWidgets,
  packedLayout,
  visibleCount,
  hiddenCount,
  totalCount,
  canHideMore,
  toggleWidgetVisibility,
  moveVisibleWidget,
  showAllWidgets,
} = useDashboardLayout();

const isInlineReorderMode = ref(false);
const isMultiColumn = ref(
  typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
);

let multiColMq: MediaQueryList | null = null;
const handleMqChange = (ev: MediaQueryListEvent): void => {
  isMultiColumn.value = ev.matches;
};

onMounted(() => {
  if (typeof window === 'undefined') return;
  multiColMq = window.matchMedia('(min-width: 768px)');
  isMultiColumn.value = multiColMq.matches;
  multiColMq.addEventListener('change', handleMqChange);
});

onUnmounted(() => {
  multiColMq?.removeEventListener('change', handleMqChange);
});

const effectiveReorderMode = computed(
  () => isInlineReorderMode.value && visibleWidgets.value.length > 1,
);

const activeAccountName = computed(() => {
  if (uiStore.selectedAccountId === 'all') return null;
  return financeStore.accountById.get(uiStore.selectedAccountId)?.name ?? 'Conto';
});
</script>

<template>
  <div class="space-y-4 md:space-y-5">
    <!-- Home Action Bar (Single Customization Entry Point) -->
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
      </div>

      <div class="flex items-center gap-2 ml-auto">
        <button
          v-if="visibleWidgets.length > 1"
          type="button"
          class="tactile-btn h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          :class="
            effectiveReorderMode
              ? 'bg-[#0066FF] text-white shadow-sm'
              : 'bg-[var(--card-surface)] border border-[var(--card-border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          "
          @click="isInlineReorderMode = !isInlineReorderMode"
        >
          <Check v-if="effectiveReorderMode" class="h-3.5 w-3.5" />
          <ArrowUpDown v-else class="h-3.5 w-3.5" />
          <span>{{ effectiveReorderMode ? 'Fine riordino' : 'Riordina' }}</span>
        </button>

        <button
          type="button"
          class="tactile-btn h-9 px-3.5 rounded-full bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5"
          @click="uiStore.openDashboardCustomizer()"
        >
          <SlidersHorizontal class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
          <span>Personalizza</span>
          <span
            v-if="hiddenCount > 0"
            class="tabular-nums px-1.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[10px] font-semibold text-[var(--ink-muted)]"
          >
            {{ visibleCount }}/{{ totalCount }}
          </span>
        </button>
      </div>
    </div>

    <!-- Space-Aware Multi-Column Independent Bento Stacks (iPad & Mac) -->
    <div
      v-if="isMultiColumn && visibleWidgets.length > 1"
      class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 md:gap-5 items-start"
    >
      <TransitionGroup
        name="dashboard-grid"
        tag="div"
        class="md:col-span-1 xl:col-span-5 flex flex-col gap-4 md:gap-5"
      >
        <DashboardWidgetSlot
          v-for="widget in packedLayout.leftColumn"
          :key="widget.id"
          :widget="widget"
          :is-inline-reorder-mode="effectiveReorderMode"
          :visible-count="visibleCount"
          :can-hide-more="canHideMore"
          @move="moveVisibleWidget"
          @hide="toggleWidgetVisibility"
        />
      </TransitionGroup>

      <TransitionGroup
        name="dashboard-grid"
        tag="div"
        class="md:col-span-1 xl:col-span-7 flex flex-col gap-4 md:gap-5"
      >
        <DashboardWidgetSlot
          v-for="widget in packedLayout.rightColumn"
          :key="widget.id"
          :widget="widget"
          :is-inline-reorder-mode="effectiveReorderMode"
          :visible-count="visibleCount"
          :can-hide-more="canHideMore"
          @move="moveVisibleWidget"
          @hide="toggleWidgetVisibility"
        />
      </TransitionGroup>

      <div
        v-if="packedLayout.fullWidthBottom.length > 0"
        class="md:col-span-2 xl:col-span-12 space-y-4 md:space-y-5"
      >
        <DashboardWidgetSlot
          v-for="widget in packedLayout.fullWidthBottom"
          :key="widget.id"
          :widget="widget"
          :is-inline-reorder-mode="effectiveReorderMode"
          :visible-count="visibleCount"
          :can-hide-more="canHideMore"
          @move="moveVisibleWidget"
          @hide="toggleWidgetVisibility"
        />
      </div>
    </div>

    <!-- Single-Column Stack (iPhone / Split View / Single Visible Widget) -->
    <TransitionGroup
      v-else
      name="dashboard-grid"
      tag="div"
      class="flex flex-col gap-4"
    >
      <DashboardWidgetSlot
        v-for="widget in visibleWidgets"
        :key="widget.id"
        :widget="widget"
        :is-inline-reorder-mode="effectiveReorderMode"
        :visible-count="visibleCount"
        :can-hide-more="canHideMore"
        @move="moveVisibleWidget"
        @hide="toggleWidgetVisibility"
      />
    </TransitionGroup>

    <!-- Compact Prompt When All Optional Widgets Are Hidden -->
    <div
      v-if="visibleWidgets.length === 1 && hiddenCount > 0"
      class="rounded-2xl px-4 py-3 bg-[var(--card-surface)] border border-[var(--card-border)] flex flex-wrap items-center justify-between gap-3"
    >
      <span class="text-xs font-medium text-[var(--ink-secondary)] tabular-nums">
        Hai nascosto gli altri {{ hiddenCount }} widget dalla Home
      </span>
      <button
        type="button"
        class="tactile-btn h-8 px-3.5 rounded-full bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6] text-xs font-semibold"
        @click="showAllWidgets()"
      >
        Mostra tutti i widget
      </button>
    </div>
  </div>
</template>
