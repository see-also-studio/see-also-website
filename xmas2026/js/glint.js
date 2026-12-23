const rand = (min, max) => min + Math.random() * (max - min);

const reducedMotion = typeof matchMedia === 'function'
  ? matchMedia('(prefers-reduced-motion: reduce)')
  : null;

// Reusable sparkle glint spawner. Call step(dt) from an existing loop, or start() to run its own.
export function createGlint({ container, getPosition, className = 'glint', config = {} }) {
  function nextDelay() {
    if (!config.enabled) return 0;
    const min = Math.max(0, config.minDelay ?? 0);
    const max = Math.max(min, config.maxDelay ?? 0);
    return max > 0 ? rand(min, max) : 0;
  }

  let timer = nextDelay();
  let rafId = 0;
  let lastTime = 0;

  function spawn() {
    if (reducedMotion?.matches) return;
    const pos = getPosition();
    if (!pos) return;
    const size = rand(config.sizeMin ?? 18, config.sizeMax ?? 34);

    const el = document.createElement('span');
    el.className = className;
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${pos.x.toFixed(1)}px`;
    el.style.top = `${pos.y.toFixed(1)}px`;
    el.style.width = `${size.toFixed(1)}px`;
    el.style.height = `${size.toFixed(1)}px`;
    el.addEventListener('animationend', () => el.remove(), { once: true });
    container.appendChild(el);
  }

  function step(dt) {
    if (timer <= 0) return;
    timer -= dt;
    if (timer <= 0) {
      spawn();
      timer = nextDelay();
    }
  }

  function frame(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    step(dt);
    if (timer <= 0) {
      stop();
      return;
    }
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (rafId || timer <= 0) return;
    lastTime = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    if (!rafId) return;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  return { step, start, stop };
}
