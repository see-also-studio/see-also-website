import { FADE_MS } from './overlay.js';

export const AUDIO_FADE_MS = FADE_MS;

// Shared Web Audio playback and fade-out controller.
// Accepts either a single audio URL string or an array of raw byte-chunk URLs.
export function createAudioPlayer() {
  let ctx = null;
  let source = null;
  let gain = null;
  let startTime = 0;
  let fadeTimer = 0;
  let token = 0;
  const sfxRawCache = new Map();
  const sfxBufferCache = new Map();

  function ensureContext() {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }

  function unlock() {
    const c = ensureContext();
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    return c;
  }

  function stop() {
    token++;
    clearTimeout(fadeTimer);
    fadeTimer = 0;
    if (source) {
      source.onended = null;
      try {
        source.stop();
      } catch {}
      source.disconnect();
      source = null;
    }
    if (gain) {
      gain.disconnect();
      gain = null;
    }
    startTime = 0;
  }

  async function fetchJoined(urls) {
    const buffers = await Promise.all(
      urls.map(async url => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
        return res.arrayBuffer();
      })
    );
    if (buffers.length === 1) return buffers[0];
    const total = buffers.reduce((sum, b) => sum + b.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const b of buffers) {
      merged.set(new Uint8Array(b), offset);
      offset += b.byteLength;
    }
    return merged.buffer;
  }

  function getTime() {
    return source && ctx ? Math.max(0, ctx.currentTime - startTime) : 0;
  }

  async function play(src, { loop = false, volume = 1, fadeOutMs = 0, onEnded } = {}) {
    stop();
    const n = token;
    const c = unlock();
    const urls = Array.isArray(src) ? src : [src];
    const vol = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;

    try {
      const raw = await fetchJoined(urls);
      if (n !== token) return;
      const buffer = await c.decodeAudioData(raw);
      if (n !== token) return;

      const startAt = c.currentTime;
      const nextGain = c.createGain();
      nextGain.gain.setValueAtTime(vol, startAt);
      if (!loop && fadeOutMs > 0 && buffer.duration > 0) {
        const fadeSec = Math.min(fadeOutMs / 1000, buffer.duration);
        nextGain.gain.setValueAtTime(vol, startAt + buffer.duration - fadeSec);
        nextGain.gain.linearRampToValueAtTime(0, startAt + buffer.duration);
      }
      nextGain.connect(c.destination);

      const nextSource = c.createBufferSource();
      nextSource.buffer = buffer;
      nextSource.loop = loop;
      nextSource.connect(nextGain);

      nextSource.onended = () => {
        if (n !== token) return;
        stop();
        onEnded?.();
      };

      gain = nextGain;
      source = nextSource;
      startTime = startAt;
      nextSource.start(0);
    } catch (err) {
      if (n === token) {
        console.error('Audio playback failed:', err);
      }
    }
  }

  function fadeOut(duration = AUDIO_FADE_MS) {
    if (!source || !gain || !ctx) {
      stop();
      return;
    }
    if (duration <= 0) {
      stop();
      return;
    }

    const n = ++token;
    clearTimeout(fadeTimer);

    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + duration / 1000);

    fadeTimer = setTimeout(() => {
      if (n === token) stop();
    }, duration);
  }

  function preloadSfx(src) {
    if (!src || sfxRawCache.has(src)) return sfxRawCache.get(src) ?? null;
    const p = fetch(src)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading ${src}`);
        return res.arrayBuffer();
      })
      .catch(err => {
        sfxRawCache.delete(src);
        throw err;
      });
    sfxRawCache.set(src, p);
    return p;
  }

  // Plays a short independent sound effect without interrupting main playback.
  async function playSfx(src, { volume = 1 } = {}) {
    if (!src) return;
    const c = unlock();
    const vol = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;

    try {
      let bufferPromise = sfxBufferCache.get(src);
      if (!bufferPromise) {
        const raw = await preloadSfx(src);
        // Copy the buffer before decoding so the cached bytes stay intact if needed again.
        bufferPromise = c.decodeAudioData(raw.slice(0));
        sfxBufferCache.set(src, bufferPromise);
      }
      const buffer = await bufferPromise;

      const sfxGain = c.createGain();
      sfxGain.gain.setValueAtTime(vol, c.currentTime);
      sfxGain.connect(c.destination);

      const sfxSource = c.createBufferSource();
      sfxSource.buffer = buffer;
      sfxSource.connect(sfxGain);
      sfxSource.onended = () => {
        sfxSource.disconnect();
        sfxGain.disconnect();
      };
      sfxSource.start(0);
    } catch (err) {
      sfxBufferCache.delete(src);
      console.error('SFX playback failed:', err);
    }
  }

  return { unlock, play, playSfx, preloadSfx, stop, fadeOut, getTime };
}
