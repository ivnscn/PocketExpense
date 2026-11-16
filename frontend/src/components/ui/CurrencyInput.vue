<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatCentsToEUR, parseCurrencyInputToCents } from '@/domain/money';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    label?: string;
    placeholder?: string;
    positive?: boolean;
    hero?: boolean;
  }>(),
  {
    label: undefined,
    placeholder: '0,00',
    positive: false,
    hero: false,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const inputRef = ref<HTMLInputElement | null>(null);

const resolvedCents = computed<number | null>(() => {
  if (!props.modelValue.trim()) return null;
  return parseCurrencyInputToCents(props.modelValue);
});

function focus(): void {
  inputRef.value?.focus();
}

defineExpose({ focus });
</script>

<template>
  <div>
    <label
      v-if="label"
      class="block mb-1"
      :class="
        hero
          ? 'text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5'
          : 'text-xs font-semibold text-[var(--ink-muted)]'
      "
    >
      {{ label }}
    </label>
    <div class="relative">
      <input
        ref="inputRef"
        :value="modelValue"
        type="text"
        :inputmode="hero ? 'text' : 'decimal'"
        :placeholder="placeholder"
        :class="
          hero
            ? 'w-full h-14 px-4 pr-28 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] text-2xl font-bold tabular-nums text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]'
            : 'w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm font-semibold tabular-nums text-[var(--ink-primary)]'
        "
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      />
      <span
        v-if="hero && resolvedCents !== null"
        class="tabular-nums absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg text-xs font-semibold"
        :class="
          positive
            ? 'bg-[#0D9488]/12 text-[#0D9488]'
            : 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]'
        "
      >
        = {{ formatCentsToEUR(resolvedCents) }}
      </span>
    </div>
  </div>
</template>
