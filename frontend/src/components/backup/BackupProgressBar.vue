<script setup lang="ts">
import { computed } from 'vue';
import type { BackupProgressState } from '@/types/backup';

const props = withDefaults(
  defineProps<{
    progress: BackupProgressState | null;
    colorClass?: string;
  }>(),
  { colorClass: 'bg-[#0066FF]' },
);

const percent = computed(() => {
  if (!props.progress || props.progress.total <= 0) return 0;
  return Math.min(100, Math.round((props.progress.current / props.progress.total) * 100));
});
</script>

<template>
  <div v-if="progress" class="space-y-1.5">
    <div class="flex items-center justify-between text-xs text-[var(--ink-muted)] tabular-nums">
      <span class="truncate">{{ progress.label }}</span>
      <span>{{ percent }}%</span>
    </div>
    <div class="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
      <div
        class="budget-track-fill h-full rounded-full"
        :class="colorClass"
        :style="{ width: `${Math.max(10, percent)}%` }"
      />
    </div>
  </div>
</template>
