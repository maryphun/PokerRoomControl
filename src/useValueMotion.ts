import { useLayoutEffect, useRef } from 'react';

// Keep live regions mounted and animate only a change, never the initial render.
export function useValueMotion<T extends HTMLElement>(value: string | number | null, axis: 'x' | 'y') {
  const ref = useRef<T>(null);
  const previous = useRef(value);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === null || value === null || from === value || !ref.current) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const direction = value > from ? 1 : -1;
    const start = axis === 'x' ? `translateX(${direction * 12}px)` : `translateY(${direction * 6}px)`;
    const arrival = ref.current.animate(
      [{ transform: start }, { transform: 'none' }],
      { duration: 180, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    );
    return () => arrival.cancel();
  }, [value, axis]);

  return ref;
}
