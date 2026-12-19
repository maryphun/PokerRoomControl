import type { ReactNode } from 'react';

// A direct tap on a native switch label can give a system tick on touch
// WebKit, which lacks navigator.vibrate. The active tab stays silent.
const nativeTick = !navigator.vibrate && 'switch' in HTMLInputElement.prototype
  && (navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches);

export function TabButton({ active, onSelect, children }: {
  active: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  const current = active ? 'page' : undefined;
  if (nativeTick) {
    return (
      <label className="nav-button" role="button" tabIndex={0} aria-current={current}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          if (!active) onSelect();
        }}>
        <input type="checkbox" {...{ switch: '' }} className="visually-hidden" tabIndex={-1}
          aria-hidden="true" checked={active} disabled={active} onChange={onSelect} />
        {children}
      </label>
    );
  }

  return (
    <button className="nav-button" type="button" aria-current={current} onClick={() => {
      if (active) return;
      onSelect();
      navigator.vibrate?.(12);
    }}>
      {children}
    </button>
  );
}
