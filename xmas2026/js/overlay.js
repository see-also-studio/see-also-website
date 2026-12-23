// Shared helpers for fading overlays in and out opposite the starting screen.
export const FADE_MS = 400;

const animations = new WeakMap();

export function getFadeMs() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FADE_MS;
}

export function fade(el, show, onDone) {
  const prev = animations.get(el);
  const from = show && el.hidden ? 0 : parseFloat(getComputedStyle(el).opacity);
  if (prev) {
    prev.cancel();
    animations.delete(el);
  }

  if (show) el.hidden = false;
  el.inert = !show;

  const duration = getFadeMs();
  const to = show ? 1 : 0;

  if (duration <= 0 || from === to) {
    if (!show) el.hidden = true;
    onDone?.();
    return;
  }

  const anim = el.animate(
    [{ opacity: from }, { opacity: to }],
    { duration, easing: 'ease', fill: show ? 'none' : 'forwards' }
  );
  animations.set(el, anim);

  anim.onfinish = () => {
    if (animations.get(el) !== anim) return;
    animations.delete(el);
    if (!show) {
      el.hidden = true;
      anim.cancel();
    }
    onDone?.();
  };
}

export function showOverlay(overlay, start) {
  fade(start, false);
  fade(overlay, true);
}

export function hideOverlay(overlay, start, onDone) {
  fade(overlay, false, onDone);
  fade(start, true);
}

export function isOverlayOpen(overlay) {
  return !overlay.hidden && !overlay.inert;
}
