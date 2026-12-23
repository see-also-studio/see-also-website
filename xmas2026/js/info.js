import { showOverlay, hideOverlay, isOverlayOpen, getFadeMs } from './overlay.js';

export const INFO_SCROLL_SPEED = 60;     // auto-scroll speed (px/sec)
export const INFO_START_DELAY_MS = 100;   // delay before auto-scroll starts (ms)
export const INFO_RESUME_DELAY_MS = 100; // pause after manual scroll before resuming (ms)
export const INFO_AUDIO_VOLUME = 0.15;      // background music volume (0–1)

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

const INFO_AUDIO = 'assets/audio/info.mp3';

// Wraps each word inside #info <p> elements in .w spans so auto-wrapped visual rows wipe left-to-right one at a time.
function wrapInfoWords(info) {
  const words = [];
  function wrapNode(node, out) {
    if (node.nodeType === 3) {
      // Split on regular whitespace only so &nbsp; pairs (like "See,&nbsp;Also") stay together.
      for (const part of node.textContent.split(/([ \t\r\n]+)/)) {
        if (!part) continue;
        if (/^[ \t\r\n]+$/.test(part)) {
          out.push(document.createTextNode(part));
        } else {
          const span = document.createElement('span');
          span.className = 'w';
          span.textContent = part;
          out.push(span);
          words.push(span);
        }
      }
    } else if (node.nodeName === 'BR' || node.nodeType !== 1) {
      out.push(node);
    } else {
      const inner = [];
      for (const child of Array.from(node.childNodes)) wrapNode(child, inner);
      node.textContent = '';
      for (const child of inner) node.appendChild(child);
      out.push(node);
    }
  }

  for (const p of info.querySelectorAll('p')) {
    const out = [];
    for (const node of Array.from(p.childNodes)) wrapNode(node, out);
    p.textContent = '';
    for (const node of out) p.appendChild(node);
  }
  return words;
}

// Manages opening, auto-scrolling, and closing the info overlay.
export function createInfo({ player, start, info, openBtn, closeBtn, onOpen, onClose }) {
  const words = wrapInfoWords(info);
  const lastPct = new Map();
  let rafId = 0, startTimer = 0, resumeTimer = 0;
  let lastTime = 0, scrollPos = 0, expectedScrollTop = 0, paused = false, closing = false;

  function setProgress(el, pct) {
    const val = `${pct.toFixed(1)}%`;
    if (lastPct.get(el) === val) return;
    lastPct.set(el, val);
    el.style.setProperty('--p', val);
  }

  const getCloseBuffer = () => Math.max(1, INFO_SCROLL_SPEED * (getFadeMs() / 1000));

  function updateKaraoke() {
    if (!words.length) return;

    // Group words into visual rows from their rendered screen positions (adapts to wrapping & resize).
    const rows = [];
    for (const el of words) {
      const rect = el.getBoundingClientRect();
      if (!rect.width && !rect.height) continue;
      const centerY = rect.top + rect.height / 2;
      const prev = rows.at(-1);
      if (prev && Math.abs(centerY - prev.centerY) < Math.min(rect.height, prev.height) * 0.5) {
        prev.left = Math.min(prev.left, rect.left);
        prev.right = Math.max(prev.right, rect.right);
        prev.items.push({ el, rect });
      } else {
        rows.push({
          centerY,
          height: rect.height,
          left: rect.left,
          right: rect.right,
          items: [{ el, rect }],
        });
      }
    }

    if (!rows.length) return;
    const maxScroll = info.scrollHeight - info.clientHeight;
    const fadeStart = Math.max(1, maxScroll - getCloseBuffer());
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, info.scrollTop / fadeStart)) : 0;

    // Sweep one visual row at a time from scroll 0 to fade-out, weighted by row width for steady speed.
    const totalWidth = rows.reduce((sum, r) => sum + Math.max(1, r.right - r.left), 0);
    const targetDist = progress * totalWidth;
    let cursor = 0;

    for (const row of rows) {
      const rowWidth = Math.max(1, row.right - row.left);
      if (targetDist <= cursor) {
        for (const { el } of row.items) setProgress(el, 0);
      } else if (targetDist >= cursor + rowWidth) {
        for (const { el } of row.items) setProgress(el, 100);
      } else {
        const wipeX = row.left + (targetDist - cursor);
        for (const { el, rect } of row.items) {
          const p = rect.width > 0 ? (wipeX - rect.left) / rect.width : 0;
          setProgress(el, Math.min(1, Math.max(0, p)) * 100);
        }
      }
      cursor += rowWidth;
    }
  }

  function stopScrollLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
    lastTime = 0;
  }

  function clearScrollTimers() {
    clearTimeout(startTimer);
    clearTimeout(resumeTimer);
    startTimer = 0;
    resumeTimer = 0;
    paused = false;
  }

  function stopTimers() {
    stopScrollLoop();
    clearScrollTimers();
    closing = false;
  }

  function frame(now) {
    if ((!isOverlayOpen(info) && !closing) || paused) {
      stopScrollLoop();
      return;
    }

    if (!lastTime) lastTime = now;
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    const maxScroll = info.scrollHeight - info.clientHeight;
    if (maxScroll > 0) {
      scrollPos = Math.min(maxScroll, scrollPos + INFO_SCROLL_SPEED * dt);
      expectedScrollTop = scrollPos;
      info.scrollTop = scrollPos;
      updateKaraoke();
      if (!closing) {
        const buffer = getCloseBuffer();
        if (info.scrollTop >= maxScroll - buffer) {
          close({ keepScrolling: true });
          if (!closing) return;
        }
      }
    }

    rafId = requestAnimationFrame(frame);
  }

  function startScrollLoop() {
    if (rafId || paused || !isOverlayOpen(info)) return;
    lastTime = 0;
    rafId = requestAnimationFrame(frame);
  }

  function pauseForManualScroll() {
    if (!isOverlayOpen(info)) return;
    paused = true;
    stopScrollLoop();
    clearTimeout(startTimer);
    startTimer = 0;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      if (!isOverlayOpen(info)) return;
      paused = false;
      scrollPos = info.scrollTop;
      expectedScrollTop = scrollPos;
      startScrollLoop();
    }, INFO_RESUME_DELAY_MS);
  }

  function open() {
    onOpen?.();
    stopTimers();
    scrollPos = 0;
    expectedScrollTop = 0;
    showOverlay(info, start);
    info.scrollTop = 0;
    updateKaraoke();
    player.play(INFO_AUDIO, { loop: true, volume: INFO_AUDIO_VOLUME });

    if (INFO_START_DELAY_MS > 0) {
      paused = true;
      startTimer = setTimeout(() => {
        startTimer = 0;
        paused = false;
        startScrollLoop();
      }, INFO_START_DELAY_MS);
    } else {
      startScrollLoop();
    }
  }

  function close({ keepScrolling = false } = {}) {
    if (closing || !isOverlayOpen(info)) return;
    if (keepScrolling) {
      closing = true;
      clearScrollTimers();
      player.fadeOut();
      hideOverlay(info, start, stopTimers);
    } else {
      stopTimers();
      player.fadeOut();
      hideOverlay(info, start);
    }
    onClose?.();
  }

  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', () => close());

  info.addEventListener('click', e => {
    if (e.target.closest('a') || e.clientX > info.clientWidth || getSelection()?.toString()) return;
    close();
  });

  info.addEventListener('wheel', pauseForManualScroll, { passive: true });
  info.addEventListener('touchmove', pauseForManualScroll, { passive: true });
  info.addEventListener('scroll', () => {
    if (!isOverlayOpen(info)) return;
    updateKaraoke();
    if ((paused && !startTimer) || Math.abs(info.scrollTop - expectedScrollTop) > 3) {
      pauseForManualScroll();
    }
  }, { passive: true });

  addEventListener('keydown', e => {
    if (!isOverlayOpen(info)) return;
    if (e.key === 'Escape') close();
    else if (SCROLL_KEYS.has(e.key)) pauseForManualScroll();
  });

  return { open, close };
}
