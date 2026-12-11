import { useEffect } from 'react';

export function SmoothScroll({ reducedMotion }) {
  useEffect(() => {
    if (reducedMotion) return undefined;

    let cancelled = false;
    let cleanup = null;

    const timer = window.setTimeout(async () => {
      const [{ default: Lenis }, { default: gsap }, { ScrollTrigger }] = await Promise.all([
        import('lenis'),
        import('gsap'),
        import('gsap/ScrollTrigger')
      ]);
      if (cancelled) return;

      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({
        duration: 1.05,
        smoothWheel: true,
        touchMultiplier: 1.5
      });

      lenis.on('scroll', ScrollTrigger.update);

      const tick = time => {
        lenis.raf(time * 1000);
      };

      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      cleanup = () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cleanup?.();
    };
  }, [reducedMotion]);

  return null;
}
