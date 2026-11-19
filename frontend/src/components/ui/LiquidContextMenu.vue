<script setup lang="ts">
import { ref } from 'vue';
import { useContextMenuState } from '@/composables/useContextMenuState';

const menuRef = ref<HTMLDivElement | null>(null);
const { isOpen, highlightedIndex, position, headerMeta, menuItems } = useContextMenuState(menuRef);
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen && menuItems.length > 0"
      ref="menuRef"
      role="menu"
      tabindex="-1"
      aria-label="Menu contestuale"
      class="fixed z-[80] liquid-glass liquid-glass-popover rounded-2xl p-1.5 min-w-[232px] max-w-[280px] select-none focus:outline-none"
      :style="position"
      @contextmenu.prevent
    >
      <div
        v-if="headerMeta"
        class="px-3 py-2 mb-1 border-b border-[var(--card-border)] flex items-center justify-between gap-3"
      >
        <span class="text-[11px] font-semibold text-[var(--ink-secondary)] truncate">
          {{ headerMeta.title }}
        </span>
        <span
          v-if="headerMeta.badge"
          class="tabular-nums text-[11px] font-bold shrink-0"
          :class="headerMeta.positive ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
        >
          {{ headerMeta.badge }}
        </span>
      </div>

      <template v-for="(item, idx) in menuItems" :key="item.id">
        <div v-if="item.dividerBefore" class="my-1 border-t border-[var(--card-border)]" />
        <button
          type="button"
          role="menuitem"
          class="w-full min-h-[38px] px-2.5 py-2 rounded-xl text-left text-xs sm:text-[13px] font-medium flex items-center gap-2.5 transition-colors cursor-pointer"
          :class="[
            item.destructive
              ? idx === highlightedIndex
                ? 'bg-[#E11D48]/14 text-[#E11D48]'
                : 'text-[#E11D48] hover:bg-[#E11D48]/10'
              : idx === highlightedIndex
                ? 'bg-[#0066FF]/10 dark:bg-[#3B82F6]/16 text-[#0066FF] dark:text-[#3B82F6]'
                : 'text-[var(--ink-primary)] hover:bg-[var(--card-surface)]/75 dark:hover:bg-white/10',
          ]"
          @mouseenter="highlightedIndex = idx"
          @click="item.action()"
        >
          <component :is="item.icon" class="h-4 w-4 shrink-0" />
          <span class="truncate">{{ item.label }}</span>
        </button>
      </template>
    </div>
  </Teleport>
</template>
