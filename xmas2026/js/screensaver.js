import { showOverlay, hideOverlay, isOverlayOpen } from './overlay.js';

// Manages starting-screen inactivity detection and the screensaver overlay.
export function createScreensaver({ start, screensaver, idleMs = 60000, onOpen, onClose }) {
  let idleTimer = 0, suppressClick = false;
  const isStartVisible = () => !start.hidden && !start.inert;

  function stop() {
    clearTimeout(idleTimer);
    idleTimer = 0;
  }

  function reset() {
    stop();
    if (isStartVisible() && !document.hidden) {
      idleTimer = setTimeout(open, idleMs);
    }
  }

  function open() {
    stop();
    showOverlay(screensaver, start);
    onOpen?.();
  }

  function close() {
    if (!isOverlayOpen(screensaver)) return;
    hideOverlay(screensaver, start);
    onClose?.();
    reset();
  }

  function onActivity(e) {
    if (isOverlayOpen(screensaver)) {
      if (e.type === 'pointerdown') {
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 400);
      }
      close();
      return;
    }
    reset();
  }

  document.addEventListener('click', e => {
    if (suppressClick) {
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onActivity(e);
  }, true);

  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown']) {
    addEventListener(ev, onActivity, { passive: true });
  }
  addEventListener('scroll', onActivity, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else reset();
  });

  return { start: reset, stop, open, close };
}
