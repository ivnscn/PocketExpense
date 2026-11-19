<script lang="ts">
import type { Component } from 'vue';

export interface GlassSelectOption<T extends string = string> {
  value: T;
  label: string;
  icon?: Component;
  colorDot?: string;
  badge?: string;
  subtitle?: string;
  group?: string;
  disabled?: boolean;
  indent?: boolean;
  hasChildren?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}
</script>

<script setup lang="ts" generic="T extends string = string">
import { computed, ref, useId } from 'vue';
import { Check, ChevronDown, ChevronRight, CornerDownRight } from 'lucide-vue-next';
import { useDropdownPosition } from '@/composables/useDropdownPosition';

const props = withDefaults(
  defineProps<{
    modelValue: T;
    options: ReadonlyArray<GlassSelectOption<T>>;
    placeholder?: string;
    ariaLabel?: string;
    variant?: 'input' | 'pill';
    size?: 'sm' | 'md';
    disabled?: boolean;
    minPopoverWidth?: number;
  }>(),
  {
    placeholder: 'Seleziona...',
    ariaLabel: undefined,
    variant: 'input',
    size: 'md',
    disabled: false,
    minPopoverWidth: 190,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: T): void;
}>();

const uid = useId();
const listboxId = `glass-select-listbox-${uid}`;
const optionId = (index: number): string => `glass-select-opt-${uid}-${index}`;

const triggerRef = ref<HTMLButtonElement | null>(null);
const popoverRef = ref<HTMLDivElement | null>(null);

const selectedIndex = computed(() => props.options.findIndex((opt) => opt.value === props.modelValue));
const selectedOption = computed<GlassSelectOption<T> | undefined>(() =>
  selectedIndex.value >= 0 ? props.options[selectedIndex.value] : undefined,
);

function selectOption(opt: GlassSelectOption<T>): void {
  if (opt.disabled) return;
  emit('update:modelValue', opt.value);
  closeDropdown(true);
}

const {
  isOpen,
  highlightedIndex,
  popoverPosition,
  closeDropdown,
  toggleDropdown,
  handleTriggerKeydown,
} = useDropdownPosition({
  triggerRef,
  popoverRef,
  options: computed(() => props.options),
  selectedIndex,
  disabled: computed(() => props.disabled),
  minPopoverWidth: computed(() => props.minPopoverWidth),
  optionId,
  onSelectIndex: (idx) => {
    const opt = props.options[idx];
    if (opt && !opt.disabled) selectOption(opt);
    else closeDropdown(true);
  },
});

const highlightedOptionId = computed<string | undefined>(() =>
  highlightedIndex.value >= 0 && highlightedIndex.value < props.options.length
    ? optionId(highlightedIndex.value)
    : undefined,
);

const triggerClasses = computed(() => {
  const base =
    'inline-flex items-center justify-between gap-2 box-border border transition-colors focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#3B82F6] disabled:opacity-50 disabled:cursor-not-allowed';
  const openBorder = isOpen.value
    ? 'border-[#0066FF] dark:border-[#3B82F6] ring-2 ring-[#0066FF]/20 dark:ring-[#3B82F6]/20'
    : 'border-[var(--card-border)]';

  if (props.variant === 'pill') {
    return `${base} h-9 px-4 py-2 rounded-full bg-[var(--surface-subtle)] ${openBorder} text-xs font-semibold text-[var(--ink-primary)] cursor-pointer`;
  }
  const sizeClass = props.size === 'sm' ? 'h-10 text-xs font-medium' : 'h-11 text-sm font-medium';
  return `${base} w-full px-3.5 py-2.5 rounded-xl bg-[var(--card-surface)] ${openBorder} ${sizeClass} text-[var(--ink-primary)] cursor-pointer`;
});
</script>

<template>
  <button
    ref="triggerRef"
    type="button"
    role="combobox"
    aria-haspopup="listbox"
    :aria-expanded="isOpen"
    :aria-controls="listboxId"
    :aria-activedescendant="isOpen ? highlightedOptionId : undefined"
    :aria-label="ariaLabel || selectedOption?.label || placeholder"
    :disabled="disabled"
    :class="triggerClasses"
    @click="toggleDropdown"
    @keydown="handleTriggerKeydown"
  >
    <span class="flex items-center gap-2 min-w-0">
      <component
        :is="selectedOption.icon"
        v-if="selectedOption?.icon"
        class="h-4 w-4 shrink-0"
        :style="selectedOption.colorDot ? { color: selectedOption.colorDot } : undefined"
      />
      <span
        v-else-if="selectedOption?.colorDot"
        class="h-2.5 w-2.5 rounded-full shrink-0"
        :style="{ backgroundColor: selectedOption.colorDot }"
      />
      <span class="truncate" :class="{ 'text-[var(--ink-muted)]': !selectedOption }">
        {{ selectedOption?.label ?? placeholder }}
      </span>
    </span>
    <ChevronDown
      class="h-4 w-4 shrink-0 pointer-events-none text-[var(--ink-muted)] transition-transform duration-200"
      :class="{ 'rotate-180 text-[#0066FF] dark:text-[#3B82F6]': isOpen }"
    />
  </button>

  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="popoverRef"
      :id="listboxId"
      role="listbox"
      tabindex="-1"
      :aria-label="ariaLabel || placeholder"
      class="fixed z-50 liquid-glass liquid-glass-popover backdrop-blur-2xl rounded-2xl p-1.5 overflow-y-auto no-scrollbar"
      :style="{ ...popoverPosition, zIndex: 70 }"
    >
      <template v-for="(opt, idx) in options" :key="opt.value">
        <div
          v-if="opt.group && (idx === 0 || options[idx - 1]?.group !== opt.group)"
          class="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]"
        >
          {{ opt.group }}
        </div>
        <div
          :class="
            opt.indent
              ? 'ml-3 pl-2 border-l-2 border-[#0066FF]/30 dark:border-[#3B82F6]/35'
              : ''
          "
        >
          <div
            class="min-h-[44px] md:min-h-[40px] w-full rounded-xl flex items-center gap-1 transition-colors"
            :class="
              opt.disabled
                ? 'opacity-45 cursor-not-allowed'
                : opt.value === modelValue
                  ? 'font-semibold text-[var(--ink-primary)] bg-[var(--card-surface)] dark:bg-white/14 shadow-xs'
                  : idx === highlightedIndex
                    ? 'bg-[var(--card-surface)]/70 dark:bg-white/8 text-[var(--ink-primary)]'
                    : 'text-[var(--ink-primary)] hover:bg-[var(--card-surface)]/70 dark:hover:bg-white/8'
            "
            @mouseenter="highlightedIndex = idx"
          >
            <button
              v-if="opt.hasChildren"
              type="button"
              :aria-label="opt.isCollapsed ? 'Espandi sottoconti' : 'Comprimi sottoconti'"
              class="ml-1.5 h-6 w-6 rounded-lg flex items-center justify-center shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
              @click.stop="opt.onToggleCollapse?.()"
            >
              <ChevronRight v-if="opt.isCollapsed" class="h-3.5 w-3.5" />
              <ChevronDown v-else class="h-3.5 w-3.5" />
            </button>
            <button
              :id="optionId(idx)"
              type="button"
              role="option"
              :aria-selected="opt.value === modelValue"
              :disabled="opt.disabled"
              class="flex-1 min-w-0 py-2 pr-2.5 text-left text-xs sm:text-sm flex items-center justify-between gap-3"
              :class="opt.hasChildren ? 'pl-1' : opt.indent ? 'pl-1.5' : 'pl-3'"
              @click="selectOption(opt)"
            >
              <span class="flex items-center gap-2.5 min-w-0">
                <CornerDownRight
                  v-if="opt.indent && !opt.icon"
                  class="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]"
                />
                <span
                  v-if="opt.icon && opt.colorDot"
                  class="h-6 w-6 rounded-lg flex items-center justify-center shrink-0"
                  :style="{ backgroundColor: `${opt.colorDot}1F`, color: opt.colorDot }"
                >
                  <component :is="opt.icon" class="h-3.5 w-3.5 shrink-0" />
                </span>
                <component :is="opt.icon" v-else-if="opt.icon" class="h-4 w-4 shrink-0" />
                <span
                  v-else-if="opt.colorDot"
                  class="h-2.5 w-2.5 rounded-full shrink-0"
                  :style="{ backgroundColor: opt.colorDot }"
                />
                <span class="min-w-0 flex flex-col">
                  <span class="truncate leading-snug">{{ opt.label }}</span>
                  <span v-if="opt.subtitle" class="text-[11px] font-normal text-[var(--ink-muted)] truncate leading-tight mt-0.5">
                    {{ opt.subtitle }}
                  </span>
                </span>
              </span>

              <span class="flex items-center gap-2 shrink-0">
                <span
                  v-if="opt.badge"
                  class="tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--ink-secondary)] shrink-0"
                >
                  {{ opt.badge }}
                </span>
                <span class="w-4 flex items-center justify-center shrink-0">
                  <Check
                    v-if="opt.value === modelValue"
                    class="h-4 w-4 text-[#0066FF] dark:text-[#3B82F6]"
                  />
                </span>
              </span>
            </button>
          </div>
        </div>
      </template>
    </div>
  </Teleport>
</template>
