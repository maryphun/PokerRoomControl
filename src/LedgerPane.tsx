import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useValueMotion } from './useValueMotion';
import { attachElasticScroll } from './elasticScroll';

export function LedgerPane({ label, resetKey, busy, elastic = false, filterIndex, children }: {
  label: string;
  resetKey: string;
  busy?: boolean;
  elastic?: boolean;
  filterIndex?: number;
  children: ReactNode;
}) {
  const scroller = useValueMotion<HTMLElement>(filterIndex ?? null, 'x');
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

    return attachElasticScroll(viewport, indicator);
  }, [elastic, resetKey]);

  return (
    <div className="ledger-pane">
      <section className="ledger-scroll" aria-label={label} aria-busy={busy} ref={scroller} tabIndex={0}>
        <div ref={content} className={elastic ? 'elastic-content' : undefined}>{children}</div>
      </section>
      <div className="ledger-scroll-track" ref={track} hidden aria-hidden="true">
        <div className="ledger-scroll-thumb" ref={thumb} />
      </div>
    </div>
  );
}
