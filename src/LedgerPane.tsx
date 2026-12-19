import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';

export function LedgerPane({ label, resetKey, busy, elastic = false, children }: {
  label: string;
  resetKey: string;
  busy?: boolean;
  elastic?: boolean;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = scroller.current;
    const rows = content.current;
    const rail = track.current;
    const indicator = thumb.current;
    if (!viewport || !rows || !rail || !indicator) return;

    const update = () => {
      const { clientHeight, scrollHeight, scrollTop } = viewport;
      const maxScroll = scrollHeight - clientHeight;
      rail.hidden = maxScroll <= 0;
      if (maxScroll <= 0) return;

      const height = Math.min(clientHeight, Math.max(24, clientHeight ** 2 / scrollHeight));
      const offset = Math.min(1, Math.max(0, scrollTop / maxScroll)) * (clientHeight - height);
      indicator.style.height = `${height}px`;
      indicator.style.translate = `0 ${offset}px`;
    };

    update();
    viewport.addEventListener('scroll', update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(viewport);
    resize.observe(rows);
    return () => {
      viewport.removeEventListener('scroll', update);
      resize.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [resetKey]);

  useLayoutEffect(() => {
    const viewport = scroller.current;
    const indicator = thumb.current;
    if (!elastic || !viewport || !indicator) return;

    const motion = matchMedia('(pointer: coarse) and (prefers-reduced-motion: no-preference)');
    let startY: number | undefined;
    let spring: Animation | undefined;
    const edge = () => {
      const max = viewport.scrollHeight - viewport.clientHeight;
      if (max <= 0) return null;
      return viewport.scrollTop <= 0 ? 'top' : viewport.scrollTop >= max - 0.5 ? 'bottom' : null;
    };
    let previous = edge();

    const bounce = (end: 'top' | 'bottom') => {
      startY = undefined;
      if (!motion.matches) return;
      const height = indicator.offsetHeight;
      if (!height) return;
      spring?.cancel();
      indicator.style.transformOrigin = end;
      const scale = 1 - Math.min(0.15, 14 / height);
      spring = indicator.animate([
        { transform: 'scaleY(1)', easing: 'ease-out' },
        { transform: `scaleY(${scale})`, offset: 0.25, easing: 'cubic-bezier(.2,.8,.25,1)' },
        { transform: 'scaleY(1)' },
      ], { duration: 280 });
    };

    // A flick can reach the edge after touchend. Pulling at rest emits no scroll event.
    const onScroll = () => {
      const end = edge();
      if (!end) spring?.cancel();
      else if (end !== previous && startY !== undefined) bounce(end);
      previous = end;
    };
    const onStart = (event: TouchEvent) => {
      startY = event.touches.length === 1 ? event.touches[0].clientY : undefined;
      previous = edge();
    };
    const onMove = (event: TouchEvent) => {
      if (startY === undefined || event.touches.length !== 1) return;
      const dy = event.touches[0].clientY - startY;
      if ((previous === 'top' && dy > 6) || (previous === 'bottom' && dy < -6)) {
        bounce(previous);
      }
    };
    viewport.addEventListener('scroll', onScroll, { passive: true });
    viewport.addEventListener('touchstart', onStart, { passive: true });
    viewport.addEventListener('touchmove', onMove, { passive: true });
    return () => {
      spring?.cancel();
      viewport.removeEventListener('scroll', onScroll);
      viewport.removeEventListener('touchstart', onStart);
      viewport.removeEventListener('touchmove', onMove);
    };
  }, [elastic, resetKey]);

  return (
    <div className="ledger-pane">
      <section className="ledger-scroll" aria-label={label} aria-busy={busy} ref={scroller} tabIndex={0}>
        <div ref={content}>{children}</div>
      </section>
      <div className="ledger-scroll-track" ref={track} hidden aria-hidden="true">
        <div className="ledger-scroll-thumb" ref={thumb} />
      </div>
    </div>
  );
}
