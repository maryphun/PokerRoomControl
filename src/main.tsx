import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const root = document.getElementById('root')!;

// Safari can allow pinch zoom even with a fixed viewport. Keep single-finger
// scrolling and rapid taps on the keypad available.
function preventPinch(event: Event) {
  if (event.cancelable) event.preventDefault();
}

if (navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches) {
  root.addEventListener('gesturestart', preventPinch, { passive: false });
  root.addEventListener('gesturechange', preventPinch, { passive: false });
  root.addEventListener('touchmove', event => {
    if (event.touches.length > 1) preventPinch(event);
  }, { passive: false });
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
