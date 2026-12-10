// Global click animation for the 4LE rebrand.
//
// A brief expanding ring at the exact point of every click, anywhere in the
// app. It is purely visual: a fixed overlay with `pointer-events: none`, so it
// can never block, swallow, or reorder a click, and a single passive window
// listener, so no existing click handler is touched. Mounted once in
// `SPAGlobalProvider`; respects `prefers-reduced-motion` by rendering nothing.

'use client';

import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, useEffect, useState } from 'react';

const rippleExpand = stylex.keyframes({
  from: { opacity: 0.55, transform: 'translate(-50%, -50%) scale(0.35)' },
  to: { opacity: 0, transform: 'translate(-50%, -50%) scale(1)' },
});

/** Ring lifetime; the removal timer runs slightly past the animation. */
const RIPPLE_MS = 650;
/** Cap so a burst of clicks never grows the overlay without bound. */
const MAX_RIPPLES = 12;

const styles = stylex.create({
  container: {
    position: 'fixed',
    inset: '0',
    zIndex: 9999,
    pointerEvents: 'none',
  },
  ripple: {
    position: 'fixed',
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    borderWidth: '2px',
    borderStyle: 'solid',
    borderColor: cssVar.colorPrimary,
    pointerEvents: 'none',
    animationName: { default: rippleExpand, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationDuration: { default: '600ms', '@media (prefers-reduced-motion: reduce)': '0s' },
    animationTimingFunction: 'ease-out',
    animationFillMode: 'forwards',
  },
});

interface Ripple {
  id: number;
  x: number;
  y: number;
}

const ClickRipple = memo(() => {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let nextId = 0;
    const timers = new Set<number>();
    const onPointerDown = (event: PointerEvent) => {
      // Right- and middle-clicks get no ring; touch and pen always do.
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const id = ++nextId;
      setRipples((prev) => [...prev.slice(-(MAX_RIPPLES - 1)), { id, x: event.clientX, y: event.clientY }]);
      const timer = window.setTimeout(() => {
        setRipples((prev) => prev.filter((ripple) => ripple.id !== id));
        timers.delete(timer);
      }, RIPPLE_MS);
      timers.add(timer);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  if (ripples.length === 0) return null;

  return (
    <div aria-hidden {...stylex.props(styles.container)}>
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          {...stylex.props(styles.ripple)}
          style={{ left: ripple.x, top: ripple.y }}
        />
      ))}
    </div>
  );
});

ClickRipple.displayName = 'ClickRipple';

export default ClickRipple;
