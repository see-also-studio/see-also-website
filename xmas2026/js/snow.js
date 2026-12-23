import { createGlint } from './glint.js';

// Fine-tuning options for falling snowflakes and clickable song flakes.
export const SNOW_CONFIG = {
  genericCount: 0,         // number of legacy '*' snowflakes (0 to disable)
  songCopies: 1,           // duplicate falling buttons per song
  rareCopies: 1,           // duplicate falling elements per rare image
  rareImages: [
    { src: 'assets/images-webp/glove.webp', maxRotation: 30 },
    { src: 'assets/images-webp/sun.webp', maxRotation: 30 },
    { src: 'assets/images-webp/horse.webp', maxRotation: 30 },
    { src: 'assets/images-webp/boxgrater.webp', maxRotation: 30 },
    { src: 'assets/images-webp/cherub.webp', maxRotation: 30 },
  ],
  otherCopies: 4,          // duplicate falling elements per other image
  otherImages: [
    { src: 'assets/images-webp/snow-gold.webp', maxRotation: 180 },
    { src: 'assets/images-webp/snow-gold-small.webp', maxRotation: 180 },
  ],
  defaultMaxRotation: 10,   // fallback max degrees either way when maxRotation isn't set
  maxActive: 12,           // maximum flakes falling on screen at once (0 = all)
  laneCount: 5,            // number of horizontal lanes to cycle through
  spawnInterval: 0,        // seconds between launches (0 = auto-spaced from height, speed, and maxActive)
  minSpeed: 40,            // minimum fall speed (px/sec)
  maxSpeed: 75,            // maximum fall speed (px/sec)
  backgroundSpeed: 0.25,   // speed multiplier behind overlays (0 stops snow completely)
  speedTransition: 0.4,    // seconds to ease between normal and background speed (0 = instant)
  swayRange: 25,           // horizontal drift amplitude (px)
  swaySpeed: 0.8,          // horizontal drift frequency (rad/sec)
  edgeBuffer: 0,          // wrap distance below bottom edge (px)
  horizontalOverflow: 0.5, // fraction of flake width allowed off left/right edges (0 = inside, 0.5 = 50%)
  enableGlint: true,       // toggle sparkle glints on song buttons
  glintMinDelay: 1.2,      // min seconds between sparkle glints on song buttons
  glintMaxDelay: 2.0,      // max seconds between sparkle glints on song buttons
  glintSizeMin: 18,        // min sparkle size (px)
  glintSizeMax: 34,        // max sparkle size (px)
  enableJiggle: true,      // toggle occasional wobble on song buttons
  jiggleMinDelay: 1.2,     // min seconds between jiggles on song buttons
  jiggleMaxDelay: 2.8,     // max seconds between jiggles on song buttons
  jiggleDuration: 1.8,     // length of one jiggle (seconds)
  jiggleAngle: 3,          // peak wobble degrees either way
  jiggleShakes: 3,         // number of back-and-forth wobbles per jiggle
  jiggleScale: 0.05,       // subtle pop scale during jiggle (0 = rotation only)
  songStyles: [            // cycled CSS property overrides for song buttons without their own lyrics.json style
    // { '--shadow-color--alt': '#20A009' },
    // { '--shadow-color--alt': '#B00B0B' },
    // { '--shadow-color--alt': '#0A26A5' },
  ],
  clickSfx: 'assets/audio/click.mp3',            // optional sound effect URL on song button click (empty = off, ignores delay)
  clickSfxVolume: 0.35,       // click sound effect volume (0–1)
  clickSfxDelayMs: 300      // ms to delay karaoke song playback when clickSfx is set

  // // Temp stop snow movement
  // swayRange: 0,
  // minSpeed: 0,
  // maxSpeed: 0,
};

const rand = (min, max) => min + Math.random() * (max - min);

function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function rotatedHeight(w, h, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
}

function applyStyle(el, styleObj) {
  if (!styleObj || typeof styleObj !== 'object') return [];
  const props = [];
  for (const [prop, val] of Object.entries(styleObj)) {
    el.style.setProperty(prop, String(val));
    props.push(prop);
  }
  return props;
}

function makeDecorativeSpecs(type, images, copies) {
  if (!images.length || copies <= 0) return [];
  return images.flatMap(item =>
    Array.from({ length: copies }, () => ({
      type,
      image: item.src,
      maxRotation: item.maxRotation,
    }))
  );
}

// Creates and animates falling song buttons and decorative flakes inside container.
export function createSnow({ container, songs, onSongSelect, onSongSfx, onUnlock, config = SNOW_CONFIG }) {
  const songSpecs = songs.flatMap(song =>
    Array.from({ length: config.songCopies }, (_, copy) => ({ type: 'song', song, copy }))
  );
  const rareSpecs = makeDecorativeSpecs('rare', config.rareImages, config.rareCopies);
  const otherSpecs = makeDecorativeSpecs('other', config.otherImages, config.otherCopies);
  const genericSpecs = Array.from({ length: config.genericCount }, () => ({ type: 'generic' }));
  const specs = [...songSpecs, ...rareSpecs, ...otherSpecs, ...genericSpecs];

  const width = () => container.clientWidth || innerWidth;
  const height = () => container.clientHeight || innerHeight;

  const flakes = specs.map(spec => {
    let el;
    if (spec.type === 'song') {
      el = document.createElement('button');
      el.type = 'button';
      el.className = 'flake flake--song';
      if (spec.copy > 0) {
        el.tabIndex = -1;
        el.setAttribute('aria-hidden', 'true');
      }
      el.dataset.songId = spec.song.id;
      el.title = spec.song.title;
    } else if (spec.type === 'rare' || spec.type === 'other') {
      el = document.createElement('div');
      el.className = `flake flake--${spec.type}`;
      el.setAttribute('aria-hidden', 'true');
    } else {
      el = document.createElement('span');
      el.className = 'flake flake--generic';
      el.setAttribute('aria-hidden', 'true');
      el.textContent = '*';
    }

    el.style.visibility = 'hidden';
    container.appendChild(el);

    const customStyle = spec.type === 'song' && spec.song.style && typeof spec.song.style === 'object';
    if (customStyle) applyStyle(el, spec.song.style);

    const flake = {
      el,
      type: spec.type,
      hasCustomStyle: customStyle,
      appliedStyleProps: [],
      w: el.offsetWidth,
      h: el.offsetHeight,
      maxRotation: Math.abs((spec.type === 'song' ? spec.song.maxRotation : spec.maxRotation) ?? config.defaultMaxRotation),
      rotation: 0,
      rotH: el.offsetHeight,
      lane: 0,
      xRatio: 0.5,
      x: 0,
      y: 0,
      speed: 0,
      phase: 0,
      jiggleTime: -1,
    };

    const imgSrc = spec.type === 'song' ? spec.song.image : spec.image;
    if (imgSrc) {
      const img = document.createElement('img');
      img.src = imgSrc;
      img.alt = '';
      img.addEventListener('load', () => {
        flake.w = el.offsetWidth;
        flake.h = el.offsetHeight;
        flake.rotH = rotatedHeight(flake.w, flake.h, flake.rotation);
      }, { once: true });
      el.appendChild(img);
    }

    return flake;
  });

  function measure() {
    for (const f of flakes) {
      f.w = f.el.offsetWidth;
      f.h = f.el.offsetHeight;
      f.rotH = rotatedHeight(f.w, f.h, f.rotation);
    }
  }

  // Shuffle bag so every lane is used evenly and consecutive launches spread across the width.
  const laneCount = Math.max(1, config.laneCount);
  let laneBag = [];
  let lastLane = -1;

  function takeLane(activeList) {
    if (!laneBag.length) {
      laneBag = shuffle(Array.from({ length: laneCount }, (_, i) => i));
      // Avoid immediately repeating the previous lane after a reshuffle.
      if (laneBag.length > 1 && laneBag[0] === lastLane) {
        const swap = 1 + Math.floor(Math.random() * (laneBag.length - 1));
        [laneBag[0], laneBag[swap]] = [laneBag[swap], laneBag[0]];
      }
    }
    // Prefer a lane that doesn't already have another flake still entering at the top.
    let idx = laneBag.findIndex(lane => !activeList.some(f => f.lane === lane && f.y + (f.h - f.rotH) / 2 < f.rotH));
    if (idx === -1) idx = 0;
    const [lane] = laneBag.splice(idx, 1);
    lastLane = lane;
    return lane;
  }

  function getMaxActive() {
    return config.maxActive > 0 ? Math.min(config.maxActive, flakes.length) : flakes.length;
  }

  function getSpawnInterval() {
    if (config.spawnInterval > 0) return config.spawnInterval;
    const count = getMaxActive();
    if (!count) return 1;
    const avgSpeed = Math.max(1, (config.minSpeed + config.maxSpeed) / 2);
    const avgH = flakes.reduce((sum, f) => sum + f.h, 0) / flakes.length;
    const travel = height() + avgH + config.edgeBuffer;
    return travel / (avgSpeed * count);
  }

  function positionFlake(f, w, time) {
    const overflow = f.w * config.horizontalOverflow;
    const minX = -overflow;
    const maxX = Math.max(minX, w - f.w + overflow);
    const baseX = minX + f.xRatio * (maxX - minX);
    const sway = Math.sin(time * config.swaySpeed + f.phase) * config.swayRange;
    const x = baseX + sway;
    f.x = x;
    let angle = f.rotation;
    let scale = 1;
    if (f.jiggleTime >= 0 && config.jiggleDuration > 0) {
      const p = Math.min(1, f.jiggleTime / config.jiggleDuration);
      angle += Math.sin(p * Math.PI * 2 * (config.jiggleShakes ?? 3)) * (1 - p) * (config.jiggleAngle ?? 7);
      scale += Math.sin(p * Math.PI) * (config.jiggleScale ?? 0);
    }
    const scalePart = scale !== 1 ? ` scale(${scale.toFixed(3)})` : '';
    f.el.style.transform = `translate3d(${x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg)${scalePart}`;
  }

  const reducedMotion = typeof matchMedia === 'function'
    ? matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function visibleSongFlakes(h) {
    return active.filter(
      f => f.type === 'song' && f.y + f.h * 0.25 > 0 && f.y + f.h * 0.75 < h
    );
  }

  function nextJiggleDelay() {
    if (!config.enableJiggle || !(config.jiggleDuration > 0)) return 0;
    const min = Math.max(0, config.jiggleMinDelay ?? 0);
    const max = Math.max(min, config.jiggleMaxDelay ?? 0);
    return max > 0 ? rand(min, max) : 0;
  }

  function triggerJiggle(h) {
    if (container.inert || reducedMotion?.matches) return;
    const candidates = visibleSongFlakes(h).filter(f => f.jiggleTime < 0);
    if (!candidates.length) return;
    const f = candidates[Math.floor(Math.random() * candidates.length)];
    f.jiggleTime = 0;
  }

  const glints = createGlint({
    container,
    className: 'glint glint--flake',
    config: {
      enabled: config.enableGlint,
      minDelay: config.glintMinDelay,
      maxDelay: config.glintMaxDelay,
      sizeMin: config.glintSizeMin,
      sizeMax: config.glintSizeMax,
    },
    getPosition: () => {
      const candidates = visibleSongFlakes(height());
      if (!candidates.length) return null;
      const f = candidates[Math.floor(Math.random() * candidates.length)];
      return {
        x: f.x + f.w * rand(0.15, 0.85),
        y: f.y + f.h * rand(0.4, 0.9),
      };
    },
  });

  const active = [];
  const waiting = shuffle(flakes);

  // Shuffle bag for cycling songStyles without repeating the same style back-to-back.
  const songStyles = Array.isArray(config.songStyles) ? config.songStyles : [];
  let styleBag = [];
  let lastStyleIdx = -1;

  function takeSongStyle() {
    if (!styleBag.length) {
      styleBag = shuffle(Array.from({ length: songStyles.length }, (_, i) => i));
      if (styleBag.length > 1 && styleBag[0] === lastStyleIdx) {
        const swap = 1 + Math.floor(Math.random() * (styleBag.length - 1));
        [styleBag[0], styleBag[swap]] = [styleBag[swap], styleBag[0]];
      }
    }
    const idx = styleBag.shift();
    lastStyleIdx = idx;
    return songStyles[idx];
  }

  function launchFlake(f, y, time, w) {
    if (f.type === 'song' && !f.hasCustomStyle && songStyles.length) {
      for (const prop of f.appliedStyleProps) f.el.style.removeProperty(prop);
      f.appliedStyleProps = applyStyle(f.el, takeSongStyle());
    }
    f.lane = takeLane(active);
    f.xRatio = (f.lane + rand(0.15, 0.85)) / laneCount;
    f.rotation = f.maxRotation > 0 ? rand(-f.maxRotation, f.maxRotation) : 0;
    f.rotH = rotatedHeight(f.w, f.h, f.rotation);
    const topY = -(f.h + f.rotH) / 2;
    f.y = y === null ? topY : Math.max(topY, y);
    f.speed = rand(config.minSpeed, config.maxSpeed);
    f.phase = rand(0, Math.PI * 2);
    f.jiggleTime = -1;
    f.el.style.visibility = '';
    active.push(f);
    positionFlake(f, w, time);
  }

  // Spread the starting screenful into even vertical bands so it looks balanced from frame 1.
  function seedInitial() {
    const initialCount = getMaxActive();
    if (!initialCount) return;
    const w = width();
    const h = height();
    const avgH = flakes.reduce((sum, f) => sum + f.h, 0) / flakes.length;
    const minY = -avgH;
    const maxY = h + config.edgeBuffer;
    const band = (maxY - minY) / initialCount;
    for (let i = 0; i < initialCount; i++) {
      const f = waiting.shift();
      const y = minY + (i + rand(0.15, 0.85)) * band;
      launchFlake(f, y, 0, w);
    }
  }

  measure();
  seedInitial();

  let suppressClick = false;
  let suppressTimer = 0;
  let pendingSfx = false;

  function firePendingSfx() {
    if (!pendingSfx) return;
    pendingSfx = false;
    onSongSfx?.();
  }

  function clearSuppressClick() {
    suppressClick = false;
    pendingSfx = false;
    clearTimeout(suppressTimer);
    suppressTimer = 0;
  }

  function scheduleSuppressClear() {
    clearTimeout(suppressTimer);
    suppressTimer = setTimeout(clearSuppressClick, 400);
  }

  container.addEventListener('pointerdown', e => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const btn = e.target.closest('button[data-song-id]');
    if (!btn) return;
    suppressClick = true;
    pendingSfx = true;
    clearTimeout(suppressTimer);
    onSongSelect(btn.dataset.songId);
  });

  // Unlock audio and play click SFX on pointer release (iOS Safari often ignores pointerdown for Web Audio).
  document.addEventListener('pointerup', () => {
    if (!suppressClick) return;
    onUnlock?.();
    firePendingSfx();
    scheduleSuppressClear();
  }, true);

  document.addEventListener('pointercancel', () => {
    if (suppressClick) clearSuppressClick();
  }, true);

  // Swallow the trailing click so it doesn't land on #karaoke and immediately close it.
  document.addEventListener('click', e => {
    if (!suppressClick) return;
    onUnlock?.();
    firePendingSfx();
    clearSuppressClick();
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // Keep keyboard activation (Enter/Space) working on the <button> elements.
  container.addEventListener('click', e => {
    if (e.detail !== 0) return;
    const btn = e.target.closest('button[data-song-id]');
    if (btn) {
      onSongSfx?.();
      onSongSelect(btn.dataset.songId);
    }
  });

  addEventListener('resize', measure, { passive: true });

  let rafId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let spawnTimer = getSpawnInterval();
  let jiggleTimer = nextJiggleDelay();
  let speedScale = 1;
  let targetSpeed = 1;

  function stepSpeed(rawDt) {
    if (speedScale === targetSpeed) return;
    const span = Math.abs(1 - config.backgroundSpeed);
    const step = config.speedTransition > 0 && span > 0
      ? (rawDt / config.speedTransition) * span
      : Infinity;
    speedScale = speedScale < targetSpeed
      ? Math.min(targetSpeed, speedScale + step)
      : Math.max(targetSpeed, speedScale - step);
  }

  function frame(now) {
    if (!lastTime) lastTime = now;
    const rawDt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    stepSpeed(rawDt);

    const dt = rawDt * speedScale;
    elapsed += dt;

    const w = width();
    const h = height();

    for (let i = active.length - 1; i >= 0; i--) {
      const f = active[i];
      f.y += f.speed * dt;
      if (f.jiggleTime >= 0) {
        f.jiggleTime += dt;
        if (f.jiggleTime >= config.jiggleDuration) f.jiggleTime = -1;
      }
      if (f.y + (f.h - f.rotH) / 2 > h + config.edgeBuffer) {
        f.jiggleTime = -1;
        f.el.style.visibility = 'hidden';
        active.splice(i, 1);
        waiting.push(f);
      } else {
        positionFlake(f, w, elapsed);
      }
    }

    spawnTimer = Math.max(0, spawnTimer - dt);
    if (waiting.length && active.length < getMaxActive() && spawnTimer <= 0) {
      const next = waiting.shift();
      launchFlake(next, null, elapsed, w);
      spawnTimer = getSpawnInterval();
    }

    if (jiggleTimer > 0) {
      jiggleTimer -= dt;
      if (jiggleTimer <= 0) {
        triggerJiggle(h);
        jiggleTimer = nextJiggleDelay();
      }
    }

    glints.step(dt);

    if (speedScale === 0 && targetSpeed === 0) {
      stop();
      return;
    }

    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (rafId) return;
    lastTime = 0;
    measure();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    if (!rafId) return;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function setBackground(active) {
    container.inert = active;
    targetSpeed = active ? config.backgroundSpeed : 1;
    if (config.speedTransition <= 0) speedScale = targetSpeed;
    if (speedScale === 0 && targetSpeed === 0) stop();
    else start();
  }

  return { start, stop, setBackground };
}
