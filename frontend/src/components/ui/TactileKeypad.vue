<script setup lang="ts">
import { Delete } from 'lucide-vue-next';

const emit = defineEmits<{
  (e: 'press', key: string): void;
}>();

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'] as const;
</script>

<template>
  <div class="grid grid-cols-3 gap-2">
    <button
      v-for="key in KEYS"
      :key="key"
      type="button"
      class="tactile-btn h-13 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xl font-semibold tabular-nums text-[var(--ink-primary)] flex items-center justify-center"
      @click="emit('press', key)"
    >
      {{ key }}
    </button>
    <button
      type="button"
      aria-label="Cancella cifra"
      class="tactile-btn h-13 rounded-2xl bg-[var(--surface-subtle)] text-[var(--ink-primary)] flex items-center justify-center"
      @click="emit('press', 'back')"
    >
      <Delete class="h-5 w-5" />
    </button>
  </div>
</template>
