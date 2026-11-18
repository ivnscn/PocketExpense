<script setup lang="ts">
import { X } from 'lucide-vue-next';

withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    maxWidthClass?: string;
    closeable?: boolean;
    backdropClass?: string;
  }>(),
  {
    title: undefined,
    maxWidthClass: 'md:max-w-[480px]',
    closeable: true,
    backdropClass: 'bg-black/45',
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
}>();
</script>

<template>
  <Teleport to="body">
    <Transition name="glass-modal">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-end md:items-center justify-center backdrop-blur-xs"
        :class="backdropClass"
        @click.self="closeable && emit('close')"
      >
        <div
          class="glass-modal-panel w-full max-h-[92dvh] overflow-y-auto liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4"
          :class="maxWidthClass"
          style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        >
          <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/30 md:hidden -mt-2 mb-1" />

          <slot name="header">
            <div v-if="title" class="flex items-center justify-between">
              <h3 class="text-base font-semibold text-[var(--ink-primary)]">{{ title }}</h3>
              <button
                v-if="closeable"
                type="button"
                aria-label="Chiudi"
                class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                @click="emit('close')"
              >
                <X class="h-4 w-4" />
              </button>
            </div>
          </slot>

          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
