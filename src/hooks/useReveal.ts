import { useEffect, type RefObject } from 'react';

/**
 * Fade-in-on-scroll for `.fw-reveal` children of `root`.
 * - Content is visible by default; the hidden start state only applies once this
 *   hook has added `fw-reveal-on` to <html> (no JS / reduced motion = no hiding).
 * - opacity + transform only (no layout → no CLS); each element animates once.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>('.fw-reveal'));
    // Anything already on screen shows immediately (no flash on load).
    const vh = window.innerHeight;
    for (const it of items) if (it.getBoundingClientRect().top < vh * 0.92) it.classList.add('is-in');
    document.documentElement.classList.add('fw-reveal-on');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    for (const it of items) if (!it.classList.contains('is-in')) io.observe(it);
    return () => io.disconnect();
  }, [root]);
}
