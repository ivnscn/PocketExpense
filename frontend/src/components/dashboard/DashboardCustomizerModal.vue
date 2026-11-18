<script setup lang="ts">
import { ref, type Component } from 'vue';
import {
  BarChart3,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Landmark,
  PieChart,
  Receipt,
  RotateCcw,
  Target,
  Wallet,
} from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import { useDashboardLayout, type WidgetIconId } from '@/composables/useDashboardLayout';
import { useUiStore } from '@/stores/ui';

const uiStore = useUiStore();
const {
  orderedWidgets,
  visibleCount,
  hiddenCount,
  totalCount,
  canHideMore,
  isCustomized,
  toggleWidgetVisibility,
  moveWidget,
  reorderWidgets,
  showAllWidgets,
  resetDashboardLayout,
} = useDashboardLayout();

const WIDGET_ICONS: Record<WidgetIconId, Component> = {
  wallet: Wallet,
  'bar-chart-3': BarChart3,
  landmark: Landmark,
  'calendar-clock': CalendarClock,
  target: Target,
  'pie-chart': PieChart,
  receipt: Receipt,
};

const draggedIndex = ref<number | null>(null);
const dragOverIndex = ref<number | null>(null);

function handleDragStart(index: number, event: DragEvent): void {
  draggedIndex.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  }
}

function handleDragOver(index: number): void {
  if (draggedIndex.value === null) return;
  dragOverIndex.value = index;
}

function handleDrop(targetIndex: number): void {
  if (draggedIndex.value !== null && draggedIndex.value !== targetIndex) {
    reorderWidgets(draggedIndex.value, targetIndex);
  }
  draggedIndex.value = null;
  dragOverIndex.value = null;
}

function handleDragEnd(): void {
  draggedIndex.value = null;
  dragOverIndex.value = null;
}
</script>

<template>
  <GlassModal
    :open="uiStore.isDashboardCustomizerOpen"
    title="Personalizza Home"
    max-width-class="md:max-w-[520px]"
    @close="uiStore.closeDashboardCustomizer()"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 pb-1">
      <span class="tabular-nums text-xs font-medium text-[var(--ink-muted)]">
        {{ visibleCount }} di {{ totalCount }} widget visibili
      </span>

      <div class="flex items-center gap-1.5">
        <button
          v-if="hiddenCount > 0"
          type="button"
          class="tactile-btn h-8 px-3 rounded-full bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6] text-xs font-semibold"
          @click="showAllWidgets()"
        >
          Mostra tutti
        </button>
        <button
          v-if="isCustomized"
          type="button"
          class="tactile-btn h-8 px-3 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1"
          @click="resetDashboardLayout()"
        >
          <RotateCcw class="h-3 w-3" />
          Ripristina
        </button>
      </div>
    </div>

    <TransitionGroup name="customizer-list" tag="div" class="space-y-2">
      <div
        v-for="(item, idx) in orderedWidgets"
        :key="item.id"
        draggable="true"
        class="rounded-2xl p-3 border transition-colors flex items-center justify-between gap-2.5 select-none"
        :class="[
          dragOverIndex === idx && draggedIndex !== idx
            ? 'border-[#0066FF] bg-[#0066FF]/8'
            : item.visible
              ? 'bg-[var(--card-surface)] border-[var(--card-border)]'
              : 'bg-[var(--surface-subtle)]/70 border-transparent opacity-75',
        ]"
        @dragstart="handleDragStart(idx, $event)"
        @dragover.prevent="handleDragOver(idx)"
        @drop.prevent="handleDrop(idx)"
        @dragend="handleDragEnd"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            class="text-[var(--ink-muted)] cursor-grab active:cursor-grabbing shrink-0 hidden sm:inline-flex"
          >
            <GripVertical class="h-4 w-4" />
          </span>

          <span
            class="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
            :class="
              item.visible
                ? 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]'
            "
          >
            <component :is="WIDGET_ICONS[item.meta.icon]" class="h-4 w-4" />
          </span>

          <div class="min-w-0">
            <div class="text-sm font-semibold text-[var(--ink-primary)] truncate">
              {{ item.meta.title }}
            </div>
            <div class="text-[11px] text-[var(--ink-muted)] line-clamp-1">
              {{ item.meta.description }}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <div class="flex items-center gap-0.5">
            <button
              type="button"
              :disabled="idx === 0"
              :aria-label="`Sposta ${item.meta.title} in alto`"
              class="tactile-btn h-8 w-8 rounded-lg bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-30"
              @click="moveWidget(item.id, 'up')"
            >
              <ChevronUp class="h-4 w-4" />
            </button>
            <button
              type="button"
              :disabled="idx === orderedWidgets.length - 1"
              :aria-label="`Sposta ${item.meta.title} in basso`"
              class="tactile-btn h-8 w-8 rounded-lg bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-30"
              @click="moveWidget(item.id, 'down')"
            >
              <ChevronDown class="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            role="switch"
            :aria-checked="item.visible"
            :aria-label="`Mostra ${item.meta.title}`"
            :disabled="item.visible && !canHideMore"
            :title="item.visible && !canHideMore ? 'Almeno un widget deve restare visibile' : ''"
            class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-50"
            :class="item.visible ? 'bg-[#0066FF]' : 'bg-[var(--ink-muted)]/30'"
            @click="toggleWidgetVisibility(item.id)"
          >
            <span
              class="inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200"
              :class="item.visible ? 'translate-x-5' : 'translate-x-0'"
            />
          </button>
        </div>
      </div>
    </TransitionGroup>

    <div class="flex items-center justify-between gap-3 pt-2 border-t border-[var(--card-border)]">
      <button
        type="button"
        :disabled="!isCustomized"
        class="tactile-btn h-10 px-3.5 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1.5 disabled:opacity-40"
        @click="resetDashboardLayout()"
      >
        <RotateCcw class="h-3.5 w-3.5" />
        Ripristina predefiniti
      </button>

      <button
        type="button"
        class="tactile-btn h-10 px-5 rounded-full bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold"
        @click="uiStore.closeDashboardCustomizer()"
      >
        Fatto
      </button>
    </div>
  </GlassModal>
</template>
