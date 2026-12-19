// Native scrolling handles the list and its inertia. Only the distance dragged
// past an edge is rendered as an offset, keeping scrollTop and the header stable.
export function attachElasticScroll(viewport: HTMLElement, thumb: HTMLElement) {
  const motion = matchMedia('(pointer: coarse) and (prefers-reduced-motion: no-preference)');
  let list: HTMLElement | null = null;
  let lastY: number | null = null;
  let pull = 0;
  let impact = 0;
  let lastTop = 0;
  let lastTime = 0;
  let thumbHeight = 0;
  let springs: Animation[] = [];

  function reset() {
    springs.forEach(animation => animation.cancel());
    springs = [];
    if (list) list.style.transform = '';
    thumb.style.transform = '';
    pull = 0;
    impact = 0;
  }

  function cancel() {
    reset();
    lastY = null;
    list = null;
  }

  function stretch(distance: number) {
    if (!list) return;
    const limit = Math.min(140, viewport.clientHeight * .32);
    const offset = distance * .55 / (1 + Math.abs(distance) * .55 / limit);
    const compression = Math.min(.36, Math.abs(offset) / Math.max(80, thumbHeight));
    list.style.transform = `translateY(${offset}px)`;
    thumb.style.transformOrigin = offset > 0 ? 'top' : 'bottom';
    thumb.style.transform = `scaleY(${1 - compression})`;
  }

  function settle(flick = false) {
    if (!list) return;
    springs = [list, thumb].map(element => {
      const peak = element.style.transform;
      element.style.transform = '';
      const frames: Keyframe[] = [
        { transform: peak, easing: 'cubic-bezier(.18,.85,.25,1)' },
        { transform: 'none' },
      ];
      if (flick) {
        frames[0].offset = .2;
        frames.unshift({ transform: 'none', easing: 'ease-out' });
      }
      return element.animate(frames, { duration: flick ? 420 : 340 });
    });
    pull = 0;
  }

  function start(event: TouchEvent) {
    cancel();
    if (!motion.matches || event.touches.length !== 1 || viewport.scrollHeight <= viewport.clientHeight) return;
    list = viewport.querySelector('.record-list');
    lastY = event.touches[0].clientY;
    lastTop = viewport.scrollTop;
    lastTime = performance.now();
    thumbHeight = thumb.offsetHeight;
  }

  function move(event: TouchEvent) {
    if (!list || lastY === null || event.touches.length !== 1) return;
    const y = event.touches[0].clientY;
    const delta = y - lastY;
    lastY = y;
    const max = viewport.scrollHeight - viewport.clientHeight;
    const top = viewport.scrollTop;
    const next = top <= 0 ? Math.max(0, pull + delta) : top >= max - .5 ? Math.min(0, pull + delta) : 0;
    if (next === pull) return;
    pull = next;
    stretch(pull);
  }

  function release() {
    lastY = null;
    if (pull) {
      settle();
    } else if (impact && performance.now() - lastTime < 100) {
      stretch(impact);
      settle(true);
    }
    impact = 0;
  }

  function scroll() {
    if (!list) return;
    const top = viewport.scrollTop;
    const max = viewport.scrollHeight - viewport.clientHeight;
    const now = performance.now();
    const delta = lastTop - top;
    const elapsed = now - lastTime;
    lastTop = top;
    lastTime = now;
    impact = 0;
    if (top > 0 && top < max - .5) {
      if (pull || springs.length) reset();
      return;
    }
    // A flick can hit the edge just before or just after touchend.
    if (!pull && !springs.length && elapsed < 150 && Math.abs(delta) > 1) {
      impact = Math.sign(delta) * Math.min(95, Math.abs(delta) * 46 / Math.max(8, elapsed));
      if (lastY === null) release();
    }
  }

  const controller = new AbortController();
  const options = { passive: true, signal: controller.signal };
  viewport.addEventListener('touchstart', start, options);
  viewport.addEventListener('touchmove', move, options);
  viewport.addEventListener('touchend', release, options);
  viewport.addEventListener('touchcancel', cancel, options);
  viewport.addEventListener('scroll', scroll, options);
  motion.addEventListener('change', cancel, options);
  return () => {
    controller.abort();
    cancel();
  };
}
