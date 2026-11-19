import { nextTick, onUnmounted, ref, watch, type ComputedRef, type Ref } from 'vue';

export interface PopoverPositionStyle {
  top?: string;
  bottom?: string;
  left: string;
  width: string;
  maxHeight: string;
}

export function useDropdownPosition<T extends { disabled?: boolean }>(deps: {
  triggerRef: Ref<HTMLButtonElement | null>;
  popoverRef: Ref<HTMLDivElement | null>;
  options: ComputedRef<ReadonlyArray<T>> | Ref<ReadonlyArray<T>>;
  selectedIndex: ComputedRef<number>;
  disabled: ComputedRef<boolean>;
  minPopoverWidth: ComputedRef<number>;
  optionId: (index: number) => string;
  onSelectIndex: (index: number) => void;
}) {
  const isOpen = ref(false);
  const highlightedIndex = ref(-1);
  const popoverPosition = ref<PopoverPositionStyle>({
    top: '0px',
    left: '0px',
    width: '200px',
    maxHeight: '340px',
  });

  const findFirstEnabled = (): number => deps.options.value.findIndex((o) => !o.disabled);
  const findLastEnabled = (): number => {
    for (let i = deps.options.value.length - 1; i >= 0; i -= 1) {
      if (!deps.options.value[i]?.disabled) return i;
    }
    return -1;
  };

  function updatePosition(): void {
    const trigger = deps.triggerRef.value;
    if (!trigger || typeof window === 'undefined') return;

    const rect = trigger.getBoundingClientRect();
    const estimatedHeight = Math.min(Math.max(deps.options.value.length, 1) * 46 + 20, 340);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const maxAllowedWidth = Math.min(420, Math.max(120, window.innerWidth - 32));
    let naturalWidth = 0;
    const popoverEl = deps.popoverRef.value;
    if (popoverEl) {
      popoverEl.style.width = 'max-content';
      naturalWidth = Math.ceil(popoverEl.scrollWidth) + 2;
    }

    const width = Math.min(
      Math.max(rect.width, deps.minPopoverWidth.value, naturalWidth),
      maxAllowedWidth,
    );
    const edgeMargin = window.innerWidth < 640 ? 16 : 8;
    const left = Math.min(
      Math.max(edgeMargin, rect.left),
      Math.max(edgeMargin, window.innerWidth - width - edgeMargin),
    );
    const widthPx = `${Math.round(width)}px`;
    if (popoverEl) {
      popoverEl.style.width = widthPx;
    }

    if (openUpward) {
      popoverPosition.value = {
        bottom: `${Math.round(window.innerHeight - rect.top + 6)}px`,
        left: `${Math.round(left)}px`,
        width: widthPx,
        maxHeight: `${Math.round(Math.min(340, Math.max(120, spaceAbove - 6)))}px`,
      };
    } else {
      popoverPosition.value = {
        top: `${Math.round(rect.bottom + 6)}px`,
        left: `${Math.round(left)}px`,
        width: widthPx,
        maxHeight: `${Math.round(Math.min(340, Math.max(120, spaceBelow - 6)))}px`,
      };
    }
  }

  function scrollHighlightedIntoView(): void {
    if (highlightedIndex.value < 0) return;
    document.getElementById(deps.optionId(highlightedIndex.value))?.scrollIntoView({ block: 'nearest' });
  }

  async function openDropdown(initialDirection: 'current' | 'first' | 'last' = 'current'): Promise<void> {
    if (deps.disabled.value || deps.options.value.length === 0) return;
    if (initialDirection === 'first') {
      highlightedIndex.value = findFirstEnabled();
    } else if (initialDirection === 'last') {
      highlightedIndex.value = findLastEnabled();
    } else {
      const cur = deps.selectedIndex.value;
      highlightedIndex.value = cur >= 0 && !deps.options.value[cur]?.disabled ? cur : findFirstEnabled();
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
    if (restoreFocus) deps.triggerRef.value?.focus();
  }

  function toggleDropdown(): void {
    if (isOpen.value) closeDropdown(true);
    else void openDropdown('current');
  }

  function moveHighlight(delta: 1 | -1): void {
    const len = deps.options.value.length;
    if (len === 0) return;
    let idx = highlightedIndex.value;
    if (idx < 0 || idx >= len) idx = delta > 0 ? -1 : 0;
    for (let step = 0; step < len; step += 1) {
      idx = (idx + delta + len) % len;
      if (!deps.options.value[idx]?.disabled) {
        highlightedIndex.value = idx;
        scrollHighlightedIntoView();
        return;
      }
    }
  }

  function handleTriggerKeydown(e: KeyboardEvent): void {
    if (e.defaultPrevented || deps.disabled.value || isOpen.value) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void openDropdown('current');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      void openDropdown('last');
    }
  }

  function handleOpenKeydown(e: KeyboardEvent): void {
    if (!isOpen.value) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeDropdown(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      e.stopPropagation();
      const first = findFirstEnabled();
      if (first >= 0) { highlightedIndex.value = first; scrollHighlightedIntoView(); }
    } else if (e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      const last = findLastEnabled();
      if (last >= 0) { highlightedIndex.value = last; scrollHighlightedIntoView(); }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      if (highlightedIndex.value >= 0) deps.onSelectIndex(highlightedIndex.value);
      else closeDropdown(true);
    } else if (e.key === 'Tab') {
      closeDropdown(false);
    }
  }

  function handleOutsidePointerDown(e: PointerEvent): void {
    if (!isOpen.value) return;
    const target = e.target as Node | null;
    if (!target || deps.triggerRef.value?.contains(target) || deps.popoverRef.value?.contains(target)) return;
    closeDropdown(false);
  }

  const handleViewportChange = (): void => { if (isOpen.value) updatePosition(); };

  function setListeners(attach: boolean): void {
    if (typeof window === 'undefined') return;
    const fn = attach ? window.addEventListener : window.removeEventListener;
    fn('keydown', handleOpenKeydown, true);
    fn('pointerdown', handleOutsidePointerDown, true);
    fn('resize', handleViewportChange);
    fn('scroll', handleViewportChange, true);
  }

  watch(isOpen, (open) => setListeners(open));
  watch(() => deps.options.value, () => { if (isOpen.value) void nextTick().then(updatePosition); });
  onUnmounted(() => setListeners(false));

  return {
    isOpen,
    highlightedIndex,
    popoverPosition,
    closeDropdown,
    toggleDropdown,
    handleTriggerKeydown,
  };
}
