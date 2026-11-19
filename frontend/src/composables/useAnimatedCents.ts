import { onBeforeUnmount, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';

export interface AnimatedCentsOptions {
  durationMs?: number;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

/**
 * Smoothly interpolates integer cents using requestAnimationFrame while strictly
 * maintaining integer-only outputs and honoring prefers-reduced-motion.
 */
export function useAnimatedCents(
  source: MaybeRefOrGetter<number>,
  options: AnimatedCentsOptions = {},
) {
  const durationMs = options.durationMs ?? 380;
  const readSafeCents = (): number => {
    const val = Math.trunc(toValue(source) || 0);
    return Number.isFinite(val) ? val : 0;
  };

  const animatedCents = ref<number>(readSafeCents());

  const reducedMotionMq =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const prefersReducedMotion = ref<boolean>(reducedMotionMq?.matches ?? false);

  const handleReducedMotionChange = (ev: MediaQueryListEvent): void => {
    prefersReducedMotion.value = ev.matches;
    if (ev.matches) {
      cancelActiveFrame();
      animatedCents.value = readSafeCents();
    }
  };

  reducedMotionMq?.addEventListener('change', handleReducedMotionChange);

  let rafId: number | null = null;

  function cancelActiveFrame(): void {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  watch(
    readSafeCents,
    (target) => {
      cancelActiveFrame();

      const startValue = animatedCents.value;
      if (
        prefersReducedMotion.value ||
        startValue === target ||
        durationMs <= 0 ||
        typeof requestAnimationFrame !== 'function' ||
        typeof performance === 'undefined'
      ) {
        animatedCents.value = target;
        return;
      }

      const startTime = performance.now();
      const delta = target - startValue;

      const step = (now: number): void => {
        const elapsed = now - startTime;
        const progress = Math.min(1, Math.max(0, elapsed / durationMs));
        if (progress >= 1) {
          animatedCents.value = target;
          rafId = null;
          return;
        }
        animatedCents.value = Math.round(startValue + delta * easeOutQuart(progress));
        rafId = requestAnimationFrame(step);
      };

      rafId = requestAnimationFrame(step);
    },
    { flush: 'post' },
  );

  onBeforeUnmount(() => {
    cancelActiveFrame();
    reducedMotionMq?.removeEventListener('change', handleReducedMotionChange);
  });

  return animatedCents;
}
