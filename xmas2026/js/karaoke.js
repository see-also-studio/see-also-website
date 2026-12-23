import { build, update } from './engine.js';
import { showOverlay, hideOverlay, isOverlayOpen } from './overlay.js';

export const KARAOKE_END_FADE_MS = 2000; // automatic audio fade-out at the end of a karaoke song (ms)

// Manages song loading, audio playback, and the karaoke overlay.
export function createKaraoke({ player, start, karaoke, titleEl, container, onOpen, onClose }) {
  let song = { offset: 0 }, screens = [], cur = -1, req = 0, delayTimer = 0;
  const cache = {};
  const getSong = id => cache[id] ??= fetch(`songs/${id}/lyrics.json`, {
    cache: 'no-cache',
  }).then(r => r.json());

  function clearDelay() {
    clearTimeout(delayTimer);
    delayTimer = 0;
  }

  function close() {
    if (!isOverlayOpen(karaoke)) return;
    req++;
    clearDelay();
    player.fadeOut();
    onClose?.();
    hideOverlay(karaoke, start, () => {
      screens = [];
      cur = -1;
      titleEl.textContent = '';
      container.replaceChildren();
    });
  }

  async function load(id, { delayMs = 0 } = {}) {
    player.unlock?.();
    clearDelay();
    onOpen?.();
    const n = ++req;
    const s = await getSong(id);
    if (n !== req) return; // a newer click or close superseded this one
    song = s;
    cur = -1;
    titleEl.textContent = s.title ?? id;
    screens = build(s, container);
    showOverlay(karaoke, start);
    onOpen?.();
    const src = s.segments?.length
      ? s.segments.map(file => `songs/${id}/${file}`)
      : `songs/${id}/${s.audio ?? 'audio.mp3'}`;
    const wait = Math.max(0, Number(delayMs) || 0);
    if (wait > 0) {
      player.stop(); // keep player.getTime() at 0 during the delay without cutting off SFX
      delayTimer = setTimeout(() => {
        delayTimer = 0;
        if (n !== req) return;
        player.play(src, { volume: s.volume, fadeOutMs: KARAOKE_END_FADE_MS, onEnded: close });
      }, wait);
    } else {
      player.play(src, { volume: s.volume, fadeOutMs: KARAOKE_END_FADE_MS, onEnded: close });
    }
  }

  karaoke.addEventListener('click', close);

  (function tick() {
    if (isOverlayOpen(karaoke)) {
      cur = update(screens, player.getTime() + (song.offset ?? 0), cur);
    }
    requestAnimationFrame(tick);
  })();

  return { load, close, getSong };
}
