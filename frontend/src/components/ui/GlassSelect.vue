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
}
</script>

<script setup lang="ts" generic="T extends string = string">
import { computed, nextTick, onUnmounted, ref, useId, watch } from 'vue';
import { Check, ChevronDown } from 'lucide-vue-next';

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
const isOpen = ref(false);
const highlightedIndex = ref(-1);

const popoverPosition = ref<{
  top?: string;
  bottom?: string;
  left: string;
  width: string;
  maxHeight: string;
}>({
  top: '0px',
  left: '0px',
  width: '200px',
  maxHeight: '264px',
});

const selectedIndex = computed(() =>
  props.options.findIndex((opt) => opt.value === props.modelValue),
);

const selectedOption = computed<GlassSelectOption<T> | undefined>(() =>
  selectedIndex.value >= 0 ? props.options[selectedIndex.value] : undefined,
);

const highlightedOptionId = computed<string | undefined>(() => {
  if (highlightedIndex.value < 0 || highlightedIndex.value >= props.options.length) {
    return undefined;
  }
  return optionId(highlightedIndex.value);
});

const triggerClasses = computed(() => {
  const base =
    'inline-flex items-center justify-between gap-2 box-border border transition-colors focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#3B82F6] disabled:opacity-50 disabled:cursor-not-allowed';

  const openBorder = isOpen.value
    ? 'border-[#0066FF] dark:border-[#3B82F6] ring-2 ring-[#0066FF]/20 dark:ring-[#3B82F6]/20'
    : 'border-[var(--card-border)]';

  if (props.variant === 'pill') {
    return `${base} h-9 px-4 py-2 rounded-full bg-[var(--surface-subtle)] ${openBorder} text-xs font-semibold text-[var(--ink-primary)] cursor-pointer`;
  }

  const sizeClass =
    props.size === 'sm' ? 'h-10 text-xs font-medium' : 'h-11 text-sm font-medium';

  return `${base} w-full px-3.5 py-2.5 rounded-xl bg-[var(--card-surface)] ${openBorder} ${sizeClass} text-[var(--ink-primary)] cursor-pointer`;
});

function findFirstEnabledIndex(): number {
  return props.options.findIndex((opt) => !opt.disabled);
}

function findLastEnabledIndex(): number {
  for (let i = props.options.length - 1; i >= 0; i -= 1) {
    if (!props.options[i]?.disabled) return i;
  }
  return -1;
}

function updatePosition(): void {
  const trigger = triggerRef.value;
  if (!trigger || typeof window === 'undefined') return;

  const rect = trigger.getBoundingClientRect();
  const estimatedHeight = Math.min(Math.max(props.options.length, 1) * 44 + 16, 264);
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const spaceAbove = rect.top - 12;
  const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

  const maxAllowedWidth = Math.max(120, window.innerWidth - 16);
  const width = Math.min(Math.max(rect.width, props.minPopoverWidth), maxAllowedWidth);
  const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));

  if (openUpward) {
    const maxHeight = Math.min(264, Math.max(120, spaceAbove - 6));
    popoverPosition.value = {
      bottom: `${Math.round(window.innerHeight - rect.top + 6)}px`,
      left: `${Math.round(left)}px`,
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
    };
  } else {
    const maxHeight = Math.min(264, Math.max(120, spaceBelow - 6));
    popoverPosition.value = {
      top: `${Math.round(rect.bottom + 6)}px`,
      left: `${Math.round(left)}px`,
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
    };
  }
}

function scrollHighlightedIntoView(): void {
  if (highlightedIndex.value < 0) return;
  const el = document.getElementById(optionId(highlightedIndex.value));
  el?.scrollIntoView({ block: 'nearest' });
}

async function openDropdown(initialDirection: 'current' | 'first' | 'last' = 'current'): Promise<void> {
  if (props.disabled || props.options.length === 0) return;

  if (initialDirection === 'first') {
    highlightedIndex.value = findFirstEnabledIndex();
  } else if (initialDirection === 'last') {
    highlightedIndex.value = findLastEnabledIndex();
  } else {
    const current = selectedIndex.value;
    highlightedIndex.value =
      current >= 0 && !props.options[current]?.disabled ? current : findFirstEnabledIndex();
  }

  isOpen.value = true;
  await nextTick();
  updatePosition();
  scrollHighlightedIntoView();
}

function closeDropdown(restoreFocus = false): void {
  if (!isOpen.value) return;
  isOpen.value = false;
  highlightedIndex.value = -1;
  if (restoreFocus) {
    triggerRef.value?.focus();
  }
}

function toggleDropdown(): void {
  if (isOpen.value) {
    closeDropdown(true);
  } else {
    void openDropdown('current');
  }
}

function selectOption(opt: GlassSelectOption<T>): void {
  if (opt.disabled) return;
  emit('update:modelValue', opt.value);
  closeDropdown(true);
}

function moveHighlight(delta: 1 | -1): void {
  const len = props.options.length;
  if (len === 0) return;

  let idx = highlightedIndex.value;
  if (idx < 0 || idx >= len) {
    idx = delta > 0 ? 0 : len - 1;
    if (!props.options[idx]?.disabled) {
      highlightedIndex.value = idx;
      scrollHighlightedIntoView();
      return;
    }
  }

  for (let step = 0; step < len; step += 1) {
    idx = (idx + delta + len) % len;
    if (!props.options[idx]?.disabled) {
      highlightedIndex.value = idx;
      scrollHighlightedIntoView();
      return;
    }
  }
}

function handleTriggerKeydown(e: KeyboardEvent): void {
  if (e.defaultPrevented || props.disabled || isOpen.value) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    void openDropdown('current');
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    void openDropdown('last');
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    void openDropdown('current');
  }
}

function handleOpenKeydown(e: KeyboardEvent): void {
  if (!isOpen.value) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeDropdown(true);
    return;
  }

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    e.stopPropagation();
    moveHighlight(1);
    return;
  }

  if (e.key === 'ArrowUp') {
    e.preventDefault();
    e.stopPropagation();
    moveHighlight(-1);
    return;
  }

  if (e.key === 'Home') {
    e.preventDefault();
    e.stopPropagation();
    const first = findFirstEnabledIndex();
    if (first >= 0) {
      highlightedIndex.value = first;
      scrollHighlightedIntoView();
    }
    return;
  }

  if (e.key === 'End') {
    e.preventDefault();
    e.stopPropagation();
    const last = findLastEnabledIndex();
    if (last >= 0) {
      highlightedIndex.value = last;
      scrollHighlightedIntoView();
    }
    return;
  }

  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    e.stopPropagation();
    const opt = props.options[highlightedIndex.value];
    if (opt && !opt.disabled) {
      selectOption(opt);
    } else {
      closeDropdown(true);
    }
    return;
  }

  if (e.key === 'Tab') {
    closeDropdown(false);
  }
}

function handleOutsidePointerDown(e: PointerEvent): void {
  if (!isOpen.value) return;
  const target = e.target as Node | null;
  if (!target) return;
  if (triggerRef.value?.contains(target) || popoverRef.value?.contains(target)) {
    return;
  }
  closeDropdown(false);
}

function handleViewportChange(): void {
  if (isOpen.value) {
    updatePosition();
  }
}

function attachGlobalListeners(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('keydown', handleOpenKeydown, true);
  window.addEventListener('pointerdown', handleOutsidePointerDown, true);
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('scroll', handleViewportChange, true);
}

function detachGlobalListeners(): void {
  if (typeof window === 'undefined') return;
  window.removeEventListener('keydown', handleOpenKeydown, true);
  window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
  window.removeEventListener('resize', handleViewportChange);
  window.removeEventListener('scroll', handleViewportChange, true);
}

watch(isOpen, (open) => {
  if (open) {
    attachGlobalListeners();
  } else {
    detachGlobalListeners();
  }
});

watch(
  () => props.options,
  () => {
    if (isOpen.value) {
      void nextTick().then(updatePosition);
    }
  },
);

onUnmounted(() => {
  detachGlobalListeners();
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
        <button
          :id="optionId(idx)"
          type="button"
          role="option"
          :aria-selected="opt.value === modelValue"
          :disabled="opt.disabled"
          class="w-full min-h-[44px] md:min-h-[40px] px-3 py-2 rounded-xl text-left text-xs sm:text-sm flex items-center justify-between gap-2.5 transition-colors"
          :class="[
            opt.disabled
              ? 'opacity-45 cursor-not-allowed'
              : opt.value === modelValue
                ? 'font-semibold text-[var(--ink-primary)] bg-[var(--card-surface)] dark:bg-white/14 shadow-xs'
                : idx === highlightedIndex
                  ? 'bg-[var(--card-surface)]/70 dark:bg-white/8 text-[var(--ink-primary)]'
                  : 'text-[var(--ink-primary)] hover:bg-[var(--card-surface)]/70 dark:hover:bg-white/8',
          ]"
          @mouseenter="highlightedIndex = idx"
          @click="selectOption(opt)"
        >
          <span class="flex items-center gap-2.5 min-w-0">
            <span
              v-if="opt.icon && opt.colorDot"
              class="h-6 w-6 rounded-lg flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${opt.colorDot}1F`,
                color: opt.colorDot,
              }"
            >
              <component :is="opt.icon" class="h-3.5 w-3.5 shrink-0" />
            </span>
            <component
              :is="opt.icon"
              v-else-if="opt.icon"
              class="h-4 w-4 shrink-0"
            />
            <span
              v-else-if="opt.colorDot"
              class="h-2.5 w-2.5 rounded-full shrink-0"
              :style="{ backgroundColor: opt.colorDot }"
            />
            <span class="min-w-0 flex flex-col">
              <span class="truncate">{{ opt.label }}</span>
              <span
                v-if="opt.subtitle"
                class="text-[10px] font-normal text-[var(--ink-muted)] truncate"
              >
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
            <Check
              v-if="opt.value === modelValue"
              class="h-4 w-4 shrink-0 text-[#0066FF] dark:text-[#3B82F6]"
            />
          </span>
        </button>
      </template>
    </div>
  </Teleport>
</template>
