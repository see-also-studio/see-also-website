import { createAudioPlayer } from './audio.js';
import { createKaraoke } from './karaoke.js';
import { createInfo } from './info.js';
import { createScreensaver } from './screensaver.js';
import { createSnow, SNOW_CONFIG } from './snow.js';
import { createGlint } from './glint.js';
import { fade } from './overlay.js';

export const BG_GLINT_CONFIG = {
  enabled: true,   // toggle background sparkles
  minDelay: 2,  // min seconds between background sparkles
  maxDelay: 2.5,   // max seconds between background sparkles
  sizeMin: 60,     // min sparkle size (px)
  sizeMax: 80,     // max sparkle size (px)
};

// Layout: songs/index.json = ["id", ...]; songs/<id>/lyrics.json plus the audio file it names.
// lyrics.json = { title, image?, maxRotation?, style?, audio?, segments?, volume?, offset?, screens }. segments (array of raw chunk filenames) takes priority over audio (defaults to "audio.mp3"). volume is 0–1 (defaults to 1). title is the button label (falls back to id). style is an optional object of CSS properties/variables for the song button.
const player = createAudioPlayer();
const start = document.getElementById('start');
const startText = document.getElementById('start-text');
const nav = document.getElementById('nav');
let snow = null;

function onOverlayOpen() {
  screensaver.stop();
  snow?.setBackground(true);
  fade(startText, false);
}

function onOverlayClose() {
  screensaver.start();
  snow?.setBackground(false);
  fade(startText, true);
}

const screensaver = createScreensaver({
  start,
  screensaver: document.getElementById('screensaver'),
  onOpen: () => {
    snow?.setBackground(true);
    startText.classList.add('is-karaoke');
  },
  onClose: () => {
    snow?.setBackground(false);
    startText.classList.remove('is-karaoke');
  },
});

const karaoke = createKaraoke({
  player,
  start,
  karaoke: document.getElementById('karaoke'),
  titleEl: document.getElementById('songTitle'),
  container: document.getElementById('k'),
  onOpen: onOverlayOpen,
  onClose: onOverlayClose,
});

createInfo({
  player,
  start,
  info: document.getElementById('info'),
  openBtn: document.getElementById('infoBtn'),
  closeBtn: document.getElementById('infoClose'),
  onOpen: onOverlayOpen,
  onClose: onOverlayClose,
});

const ids = await (await fetch('songs/index.json', {
  cache: 'no-cache',
})).json();
const all = await Promise.all(ids.map(karaoke.getSong)); // titles live in each lyrics.json, so fetch them all up front
const songs = ids.map((id, i) => ({
  id,
  title: all[i].title ?? id,
  image: all[i].image ? `songs/${id}/${all[i].image}` : null,
  maxRotation: all[i].maxRotation,
  style: all[i].style,
}));

songs.forEach(({ id, title }) => {
  const b = nav.appendChild(document.createElement('button'));
  b.type = 'button';
  b.textContent = title;
  b.onclick = () => karaoke.load(id);
});

const hasClickSfx = Boolean(SNOW_CONFIG.clickSfx);
if (hasClickSfx) player.preloadSfx(SNOW_CONFIG.clickSfx).catch(() => {});

snow = createSnow({
  container: document.getElementById('snow'),
  songs,
  onSongSelect: id => karaoke.load(id, {
    delayMs: hasClickSfx ? SNOW_CONFIG.clickSfxDelayMs : 0,
  }),
  onSongSfx: hasClickSfx
    ? () => player.playSfx(SNOW_CONFIG.clickSfx, { volume: SNOW_CONFIG.clickSfxVolume })
    : null,
  onUnlock: player.unlock,
});

const bgGlintsContainer = document.getElementById('bg-glints');
const bgGlints = createGlint({
  container: bgGlintsContainer,
  className: 'glint glint--bg',
  config: BG_GLINT_CONFIG,
  getPosition: () => ({
    x: Math.random() * (bgGlintsContainer.clientWidth || innerWidth),
    y: Math.random() * (bgGlintsContainer.clientHeight || innerHeight),
  }),
});

snow.start();
bgGlints.start();
screensaver.start();
