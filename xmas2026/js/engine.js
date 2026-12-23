const LEAD = 1, TAIL = 0.5;

export function build(song, k) {
  k.replaceChildren();
  return song.screens.map(sc => {
    const el = k.appendChild(document.createElement('div'));
    el.hidden = true;
    const toks = [];
    sc.text.forEach((row, r) => {
      if (r) el.append(document.createElement('br'));
      row.forEach(w => {
        const n = el.appendChild(document.createElement('span'));
        n.className = 'w';
        n.textContent = w.t;
        toks.push({ el: n, s: w.s, e: w.e });
        if (w.b) {
          const br = el.appendChild(document.createElement('br'));
          br.className = 'mob-break';
        }
      });
    });
    toks.forEach((w, i) => w.e ??= toks[i + 1]?.s ?? sc.end ?? w.s + 0.5);
    return { el, toks,
      from: sc.start ?? Math.max(0, toks[0].s - LEAD),
      to:   sc.end   ?? toks.at(-1).e + TAIL };
  });
}

export function update(screens, t, cur) {
  const i = screens.findIndex(s => t >= s.from && t < s.to);
  if (i !== cur) {
    if (screens[cur]) screens[cur].el.hidden = true;
    if (i >= 0) screens[i].el.hidden = false;
  }
  if (i >= 0) for (const w of screens[i].toks)
    w.el.style.setProperty('--p', Math.min(1, Math.max(0, (t - w.s) / (w.e - w.s))) * 100 + '%');
  return i;
}
