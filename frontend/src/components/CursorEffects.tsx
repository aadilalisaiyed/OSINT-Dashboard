import { useEffect, useRef } from 'react';

const surfaces =
  '.glass-panel, .feature-card, .workflow-card, .capabilities > div, .preview-evidence';

export function CursorEffects() {
  const aura = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposeTracking = () => {};

    function configure() {
      disposeTracking();
      if (!finePointer.matches || reducedMotion.matches || !aura.current) return;
      const element = aura.current;
      let activeSurface: HTMLElement | null = null;
      let frame = 0;
      let pointerX = 0;
      let pointerY = 0;
      let target: Element | null = null;

      function clear() {
        cancelAnimationFrame(frame);
        frame = 0;
        element.classList.remove('visible');
        activeSurface?.classList.remove('is-pointer-active');
        activeSurface = null;
      }
      function paint() {
        frame = 0;
        element.style.setProperty('--cursor-x', `${pointerX}px`);
        element.style.setProperty('--cursor-y', `${pointerY}px`);
        element.classList.add('visible');
        const surface = target?.closest<HTMLElement>(surfaces) ?? null;
        if (activeSurface !== surface) activeSurface?.classList.remove('is-pointer-active');
        activeSurface = surface;
        if (surface) {
          const bounds = surface.getBoundingClientRect();
          surface.style.setProperty('--pointer-x', `${pointerX - bounds.left}px`);
          surface.style.setProperty('--pointer-y', `${pointerY - bounds.top}px`);
          surface.classList.add('is-pointer-active');
        }
      }
      function move(event: PointerEvent) {
        if (event.pointerType === 'touch') return;
        pointerX = event.clientX;
        pointerY = event.clientY;
        target = event.target instanceof Element ? event.target : null;
        // At most one visual update per frame; pointer movement never rerenders React.
        if (!frame) frame = requestAnimationFrame(paint);
      }
      document.addEventListener('pointermove', move, { passive: true });
      document.documentElement.addEventListener('pointerleave', clear);
      window.addEventListener('blur', clear);
      window.addEventListener('scroll', clear, { passive: true });
      disposeTracking = () => {
        document.removeEventListener('pointermove', move);
        document.documentElement.removeEventListener('pointerleave', clear);
        window.removeEventListener('blur', clear);
        window.removeEventListener('scroll', clear);
        clear();
      };
    }
    configure();
    finePointer.addEventListener('change', configure);
    reducedMotion.addEventListener('change', configure);
    return () => {
      disposeTracking();
      finePointer.removeEventListener('change', configure);
      reducedMotion.removeEventListener('change', configure);
    };
  }, []);
  return <div ref={aura} className="cursor-aura" aria-hidden="true" />;
}
