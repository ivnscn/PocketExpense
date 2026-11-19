import type { SelectionScope } from '@/composables/useMultiSelection';

const LONG_PRESS_MS = 440;
const MOVE_THRESHOLD_PX = 14;

export function createTouchLongPressController(
  onLongPress: (scope: SelectionScope, id: string, clientX: number, clientY: number) => void,
) {
  let timer: number | null = null;
  let suppressClickUntil = 0;
  let activePointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let lastPointerType = 'mouse';

  function detachListeners(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('pointermove', handleMove, true);
    window.removeEventListener('pointerup', handleEnd, true);
    window.removeEventListener('pointercancel', handleEnd, true);
    window.removeEventListener('scroll', handleEnd, true);
  }

  function cancel(suppressTouchClick = false): void {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
    timer = null;
    activePointerId = null;
    detachListeners();
    if (suppressTouchClick && lastPointerType === 'touch') {
      suppressClickUntil = Date.now() + 650;
    }
  }

  function handleMove(e: PointerEvent): void {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    const dx = Math.abs(e.clientX - startX);
    const dy = Math.abs(e.clientY - startY);
    if (dx > MOVE_THRESHOLD_PX || dy > MOVE_THRESHOLD_PX) {
      cancel();
    }
  }

  function handleEnd(): void {
    cancel();
  }

  function handlePointerDown(scope: SelectionScope, id: string, event: PointerEvent): void {
    lastPointerType = event.pointerType || 'mouse';
    if (lastPointerType !== 'touch' || event.isPrimary === false || typeof window === 'undefined') {
      return;
    }

    cancel();
    startX = event.clientX;
    startY = event.clientY;
    activePointerId = event.pointerId;

    window.addEventListener('pointermove', handleMove, true);
    window.addEventListener('pointerup', handleEnd, true);
    window.addEventListener('pointercancel', handleEnd, true);
    window.addEventListener('scroll', handleEnd, { capture: true, passive: true });

    timer = window.setTimeout(() => {
      timer = null;
      activePointerId = null;
      detachListeners();
      suppressClickUntil = Date.now() + 650;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
      onLongPress(scope, id, startX, startY);
    }, LONG_PRESS_MS);
  }

  function isTouchClick(event: MouseEvent): boolean {
    const ptrType = (event as PointerEvent).pointerType;
    return ptrType ? ptrType === 'touch' : lastPointerType === 'touch';
  }

  function shouldSuppressClick(): boolean {
    return Date.now() < suppressClickUntil;
  }

  return {
    handlePointerDown,
    cancel,
    isTouchClick,
    shouldSuppressClick,
  };
}
