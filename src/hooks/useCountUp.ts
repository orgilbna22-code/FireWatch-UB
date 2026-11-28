import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from './usePersistentState';

/** Animates a number from its previous value to `target` (ease-out, rAF, ~1 s). Instant under reduced motion. */
export function useCountUp(target: number, durationMs = 1000, start = true): number {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(reduced || !start ? target : 0);
  const from = useRef(0);

  useEffect(() => {
    if (!start) return;
    if (reduced) {
      setValue(target);
      return;
    }
    const begin = performance.now();
    const v0 = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - begin) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const v = v0 + (target - v0) * eased;
      setValue(v);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, start, reduced]);

  return value;
}
