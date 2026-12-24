/* Godze City: scrolling drives the car. Words and screens belong to the street. */
{
const $ = s => document.querySelector(s);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
let IH = innerHeight, VW = 0, VH = 0, RW = 0, END = 0, SY = scrollY; // sizes, measured only when the window changes
const fade = s => clamp(.3 * IH / s.len, .03, .2); // how much of a stop its light-streak change takes
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, mouse = matchMedia('(hover:hover) and (pointer:fine)').matches;
const small = Math.min(innerWidth, innerHeight) < 600;
const view = $('#view'), route = $('#route'), drive = $('#drive'), auto = $('#auto'), speed = $('#speed'), line = $('#line');

/* matrix3d that maps a w by h box onto four corners (tl, tr, br, bl) */
function warp(w, h, [x0, y0, x1, y1, x2, y2, x3, y3]) {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, k = (dx1 * sy - sx * dy1) / d;
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map(v => +v.toFixed(7)).join()})`;
}
/* the little looping clips are drawn onto a canvas: a second video on the page makes browsers drop everything to 30 frames a second */
function toCanvas(v) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }); let live = 0;
  c.width = 640; c.height = v.closest('.screen') ? 400 : 280; c.className = v.className; c.setAttribute('aria-hidden', 'true');
  const still = new Image(); if (v.poster) { still.onload = () => live || g.drawImage(still, 0, 0, c.width, c.height); c.wake = () => { if (!still.src) still.src = v.poster; }; }
  const paint = () => { live = 1; g.drawImage(v, 0, 0, c.width, c.height); };
  if (v.requestVideoFrameCallback) { const f = () => { paint(); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); } else v.addEventListener('timeupdate', paint);
  v.muted = v.playsInline = true; v.wake = c.wake; v.replaceWith(c); return v;
}
function makeScreen(o) {
  const el = document.createElement('div'); el.className = 'screen ' + (o.style || '');
  const add = (tag, text) => { const n = document.createElement(tag); if (text) n.textContent = text; el.append(n); return n; };
  if (o.video) Object.assign(add('video'), { preload: 'none', src: o.video, muted: true, loop: true, playsInline: true });
  else if (o.image) Object.assign(add('img'), { src: o.image, alt: o.alt || '' });
  if (o.big) add('b', o.big); if (o.small) add('small', o.small);
  if (o.video) el.classList.add('film');
  el.style.transform = warp(640, 400, o.at);
  return el;
}

const secs = [...document.querySelectorAll('.stop')];
const stops = secs.map((sec, i) => {
  const d = sec.dataset, world = document.createElement('div'), cam = document.createElement('div');
  world.className = 'world'; world.style.zIndex = i; cam.className = 'cam'; world.append(cam);
  const at = (d.at || '.5,.5').split(','); cam.style.transformOrigin = `${at[0] * 100}% ${at[1] * 100}%`;
  const img = new Image(); img.alt = ''; img.className = 'plate'; img.decoding = 'async'; cam.append(img);
  let vid = null;
  if ('video' in d) { vid = document.createElement('video'); Object.assign(vid, { muted: true, playsInline: true, preload: 'auto' }); vid.setAttribute('aria-hidden', 'true'); cam.append(vid); }
  const board = document.createElement('canvas'); board.width = small ? 848 : 1280; board.height = small ? 480 : 720; board.className = 'board'; cam.append(board);
  const track = vid && window.TRACKS?.[d.clip], screens = (window.SCREENS[d.clip] || []).map((o, n) => makeScreen(track ? { ...o, at: track[n][0] } : o));
  cam.append(...screens);
  /* city badge: locked to one spot of the picture in every scene */
  const gc = document.createElement('i'); gc.className = 'gc'; gc.innerHTML = '<b>GC</b><small>Godze City</small>'; if (i === secs.length - 1) gc.classList.add('last'); gc.setAttribute('aria-hidden', 'true'); if (d.clip === '01-skyline') { gc.style.left = '1204px'; } cam.append(gc);
  view.append(world);
  sec.style.setProperty('--c', d.c);
  const btn = document.createElement('button'); btn.type = 'button'; btn.style.setProperty('--k', d.c);
  const tag = document.createElement('span'); tag.textContent = d.name; btn.append(document.createElement('i'), tag); route.append(btn);
  const cues = [...sec.querySelectorAll('[data-in]')].map(el => { const [a, b] = el.dataset.in.split(',').map(Number); return { el, a, b, kind: el.classList[0], len: 1e4, clip: el.querySelector('video') && toCanvas(el.querySelector('video')) }; });
  const films = screens.flatMap(el => [...el.querySelectorAll('video')].map(toCanvas));
  const s = { sec, name: d.name, c: d.c, clip: d.clip, world, cam, img, vid, board, btn, cues, track, screens, cap: sec.querySelector('.cap'), films, clips: cues.map(c => c.clip).filter(Boolean), focus: +d.focus, state: 0, p: 0 };
  btn.onclick = () => { setAuto(false); jump(s.top + s.len * (i ? .14 : 0)); };
  return s;
});
const sweep = document.createElement('div'); sweep.id = 'sweep'; sweep.innerHTML = '<div><i></i><i></i><i></i><i></i></div><b></b><u></u>'; view.append(sweep);
const jump = top => scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });

/* keep the street screens stuck to their buildings in the frame that is showing */
function pin(s, t) { s.track?.forEach((f, n) => { s.screens[n].style.transform = warp(640, 400, f[clamp(Math.floor(t * 24 + .01), 0, f.length - 1)]); }); }

/* pictures load early; clips download whole so moving through them is instant. Only the clips near the car stay in the video player */
function pic(s) { if (!s.img.src) { s.img.src = `media/${s.clip}.webp`; [...s.films, ...s.clips].forEach(v => { v.wake?.(); }); s.films.forEach(v => { v.preload = 'auto'; }); } return s.img.decode().catch(() => {}); }
/* the frame player. Clips are unpacked here and decoded a few groups ahead of the car, so any frame is ready the moment it is needed,
   forwards or backwards, and slow movement blends from one frame into the next. Browsers without it use the plain video player */
const frames = 'VideoDecoder' in window && 'EncodedVideoChunk' in window && !location.search.includes('plain');
function unpack(buf) {
  const d = new DataView(buf), u = o => d.getUint32(o), box = {};
  const walk = (a, b) => { while (a < b - 8) { const n = u(a) || b - a, k = String.fromCharCode(d.getUint8(a + 4), d.getUint8(a + 5), d.getUint8(a + 6), d.getUint8(a + 7)); if (/^(moov|trak|mdia|minf|stbl)$/.test(k)) walk(a + 8, a + n); else box[k] = a + 8; a += n; } };
  walk(0, buf.byteLength);
  const e = box.stsd + 8, c = e + 86, cl = u(c), desc = new Uint8Array(buf, c + 8, cl - 8), hex = v => v.toString(16).padStart(2, '0');
  if (d.getUint32(c + 4) !== 0x61766343) throw 'no avcC';
  const n = u(box.stsz + 8), one = u(box.stsz + 4), size = i => one || u(box.stsz + 12 + i * 4), keys = new Set(Array.from({ length: u(box.stss + 4) }, (_, i) => u(box.stss + 8 + i * 4) - 1));
  const late = []; if (box.ctts) for (let i = 0, o = box.ctts + 8; i < u(box.ctts + 4); i++, o += 8) for (let k = 0; k < u(o); k++) late.push(d.getInt32(o + 4));
  const step = u(box.stts + 12), runs = u(box.stsc + 4), run = i => [u(box.stsc + 8 + i * 12) - 1, u(box.stsc + 12 + i * 12)], parts = [];
  for (let c = 0, q = 0, i = 0; c < u(box.stco + 4); c++) { while (q + 1 < runs && run(q + 1)[0] <= c) q++; let o = u(box.stco + 8 + c * 4); for (let k = 0; k < run(q)[1] && i < n; k++, i++) { parts.push({ o, size: size(i), key: keys.has(i), pts: i * step + (late[i] || 0) }); o += size(i); } }
  const groups = []; parts.forEach((p, i) => { if (p.key) groups.push({ from: i, parts: [] }); groups.at(-1).parts.push(p); });
  groups.forEach(g => [...g.parts].sort((a, b) => a.pts - b.pts).forEach((p, i) => { p.n = g.from + i; }));
  return { buf, n, groups, config: { codec: 'avc1.' + hex(desc[1]) + hex(desc[2]) + hex(desc[3]), description: desc, codedWidth: d.getUint16(e + 32), codedHeight: d.getUint16(e + 34) } };
}
function reel(s) {
  const f = s.film, pic = new Map(), have = new Set(); let dec = null, busy = false, want = [], dead = false, bad = 0;
  const group = i => { let g = f.groups.length - 1; while (g && f.groups[g].from > i) g--; return g; };
  const drop = g => { have.delete(g); f.groups[g].parts.forEach(p => { pic.get(p.n)?.close(); pic.delete(p.n); }); };
  const open = () => { dec = new VideoDecoder({ output: v => { const n = v.timestamp; if (dead) return v.close(); pic.get(n)?.close(); pic.set(n, v); if (small) createImageBitmap(v).then(b => { if (pic.get(n) === v) { pic.set(n, b); v.close(); } else b.close(); }).catch(() => {}); }, error: () => { bad++; dec = null; } }); dec.configure(f.config); };
  async function run() {
    if (busy) return; busy = true;
    for (let g; !dead && (g = want.find(g => !have.has(g))) !== undefined;) {
      try {
        if (!dec) open(); have.add(g);
        for (const p of f.groups[g].parts) dec.decode(new EncodedVideoChunk({ type: p.key ? 'key' : 'delta', timestamp: p.n, data: new Uint8Array(f.buf, p.o, p.size) }));
        await dec.flush();
      } catch { have.delete(g); dec = null; if (++bad > 3) { if (!dead) plain(s); break; } }
      for (const h of [...have]) if (!want.includes(h)) drop(h);
    }
    busy = false;
  }
  return {
    pic, aim(i, dir) { const g = group(i), w = [g, g + dir, g - dir, g + 2 * dir].filter((v, k, a) => f.groups[v] && a.indexOf(v) === k), key = w.join(); if (key !== this.key) { this.key = key; want = w; run(); } },
    ready(end) { this.key = ''; const n = f.groups.length; want = end ? [n - 1, n - 2] : [0, 1]; run(); },
    close() { dead = true; pic.forEach(v => v.close()); pic.clear(); try { dec?.close(); } catch {} }
  };
}
const ink = s => s.pen ||= s.board.getContext('2d', { alpha: false });
function paint(s, x) { // x: which frame, with a fraction
  const i = Math.floor(x), a = x - i, one = s.reel.pic.get(i) || s.reel.pic.get(i + 1), two = a > .04 && s.reel.pic.get(i + 1);
  if (!one) return; const key = i + (two ? Math.round(a * 32) / 32 : 0); if (key === s.drawn) return; s.drawn = key;
  const g = ink(s), W = s.board.width, H = s.board.height; g.globalAlpha = 1; g.drawImage(one, 0, 0, W, H); if (two && two !== one) { g.globalAlpha = a; g.drawImage(two, 0, 0, W, H); }
  if (!s.lit) { s.lit = true; s.board.classList.add('ready'); }
  s.track?.forEach((f, n) => { const A = f[clamp(i, 0, f.length - 1)], B = f[clamp(i + 1, 0, f.length - 1)]; s.screens[n].style.transform = warp(640, 400, two ? A.map((v, k) => v + (B[k] - v) * a) : A); });
}
function plain(s) { s.reel?.close(); s.reel = null; s.film = null; s.board.classList.remove('ready'); s.lit = false; s.url ||= URL.createObjectURL(new Blob([s.bytes], { type: 'video/mp4' })); attach(s).catch(() => { s.state = 3; }); }
async function attach(s) {
  if (s.film) { s.reel = reel(s); s.drawn = -1; s.state = 2; s.reel.ready(stops.indexOf(s) < now); return; }
  const v = s.vid; s.state = 1; v.src = s.url;
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; v.load(); setTimeout(ok, 4000); });
  if (small) await v.play().then(() => v.pause()).catch(() => {}); // phones only draw a paused clip after it has run once
  v.currentTime = .001; s.state = 2;
}
function park(s) { if (s.state !== 2) return; s.state = 4; if (s.reel) { s.reel.close(); s.reel = null; s.lit = false; s.board.classList.remove('ready'); return; } s.vid.pause(); s.vid.classList.remove('ready'); s.vid.removeAttribute('src'); s.vid.load(); }
function load(s, onBytes) {
  if (s.state === 4) return s.ready = attach(s).catch(() => { s.state = 3; });
  if (s.state) return s.ready; s.state = 1;
  return s.ready = (async () => {
    await pic(s);
    if (!s.vid) return;
    try {
      const r = await fetch(`media/${s.clip}${small ? '-s' : ''}.mp4`); if (!r.ok) throw r.status;
      const total = +r.headers.get('content-length') || 0, parts = [], rd = r.body.getReader(); let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onBytes?.(got, total); }
      s.bytes = await new Blob(parts).arrayBuffer();
      if (frames) try { const f = unpack(s.bytes); if ((await VideoDecoder.isConfigSupported(f.config)).supported) s.film = f; } catch {}
      if (!s.film) s.url = URL.createObjectURL(new Blob([s.bytes], { type: 'video/mp4' }));
      s.vid.addEventListener('seeked', () => { s.vid.classList.add('ready'); if (!s.vid.requestVideoFrameCallback) pin(s, s.vid.currentTime); });
      if (s.track && s.vid.requestVideoFrameCallback) { const tick = (_, m) => { pin(s, m.mediaTime); s.vid.requestVideoFrameCallback(tick); }; s.vid.requestVideoFrameCallback(tick); }
      await attach(s);
    } catch (e) { s.state = 3; } // the still picture stays up
  })();
}
/* where we are loads at once; the places around it follow one at a time, so downloads never fight each other */
let feeding = false, opened = false, got01 = 0, loaded = false;
async function feed() {
  stops.forEach((s, i) => { if (Math.abs(i - now) > 2) park(s); });
  if (feeding || !opened) return; feeding = true;
  for (;;) { const s = [now + 1, now - 1, now + 2].map(i => stops[i]).find(s => s && (!s.state || s.state === 4)); if (!s) break; await load(s); await new Promise(ok => setTimeout(ok, 60)); }
  feeding = false;
}

/* the picture follows the car. When the car rests it settles on one whole, sharp frame */
function steer(s, p, vel, dt) {
  if (s.state !== 2) return;
  // one clip hands over to the next halfway through the change, so the picture never stands still
  const prev = stops[stops.indexOf(s) - 1], early = prev ? prev.len * fade(prev) * .5 : 0;
  const at = calm ? .6 : clamp((pos - s.top + early) / (s.len * (1 - fade(s) * .5) + early));
  if (s.reel) {
    const x = at * (s.film.n - 1), pace = Math.abs(vel) / s.len * s.film.n; // frames a second
    s.rest = (s.rest ?? 1) + ((pace < 3 ? 1 : 0) - (s.rest ?? 1)) * (1 - Math.exp(-dt * 7));
    if (vel) s.dir = vel < 0 ? -1 : 1;
    s.reel.aim(Math.round(x), s.dir || 1);
    paint(s, pace > 70 || calm ? Math.round(x) : x + (Math.round(x) - x) * s.rest);
  } else if (!s.vid.seeking) { const to = at * (s.vid.duration - .05); if (Math.abs(to - s.vid.currentTime) > .02) s.vid.currentTime = to; }
}

/* the route line: colours blend from stop to stop, and it lights up as far as the car has come */
let dots = [];
function plot() {
  const w = RW; dots = stops.map(s => s.btn.offsetLeft + s.btn.offsetWidth / 2);
  line.style.background = `linear-gradient(90deg,${stops.map((s, i) => `${s.c} ${dots[i]}px`).join()})`;
  $('#track').style.left = dots[0] + 'px'; $('#track').style.right = w - dots.at(-1) + 'px';
}

let tall = false;
function measure() {
  const vw = VW = view.clientWidth, vh = VH = view.clientHeight, k = Math.max(vw / 1280, vh / 720);
  IH = innerHeight; RW = route.clientWidth; END = document.documentElement.scrollHeight - IH;
  tall = innerWidth / innerHeight <= .8;
  plot();
  let y = drive.getBoundingClientRect().top + scrollY;
  stops.forEach((s, i) => {
    const h = s.sec.offsetHeight; s.top = y; s.len = h - (i === stops.length - 1 ? innerHeight : 0); y += h; s.cues.forEach(c => c.len = s.len);
    s.k = k; s.tx = clamp(vw / 2 - 1280 * k * s.focus, vw - 1280 * k, 0); s.ty = (vh - 720 * k) * .5; s.world.style.transform = `translate(${s.tx}px,${s.ty}px) scale(${k})`;
    /* the frosted picture inside each card lines up with the scene behind it (on phones the card sits below the scene, so it just fills) */
    s.cues.forEach(c => { if (c.kind !== 'card') return; const e = c.el, st = e.style; st.setProperty('--glass', `url(media/${s.clip}-glass.webp)`); st.setProperty('--gw', (tall ? Math.max(1280 * k * .8, 700) : 1280 * k) + 'px'); st.setProperty('--gx', (tall ? -120 : s.tx - e.offsetLeft) + 'px'); st.setProperty('--gy', (tall ? -120 : s.ty - e.offsetTop) + 'px'); });
    /* the GC logo stays just above the bar, and the area name just above the logo, whatever the window shape */
    if (!tall && IH > 500) { const gc = s.world.querySelector('.gc'), low = innerHeight - 92, y = Math.min(s === stops[0] ? 588 : 594, (low - s.ty) / k - 43); gc.style.top = y + 'px'; if (s === stops[1]) $('#area').style.bottom = innerHeight - (s.ty + (y - 43) * k) + 10 + 'px'; }
  });
}

/* driving: keys, on-screen pedals and autopilot all push the same pedal */
let pedal = 0, driving = false, v = 0, y = scrollY;
function setAuto(on) { driving = on; auto.setAttribute('aria-pressed', on); }
auto.onclick = () => { if (!driving && scrollY > drive.offsetHeight - innerHeight - 40) scrollTo(0, 0); setAuto(!driving); };
const press = (dir, on) => { pedal = on ? dir : pedal === dir ? 0 : pedal; if (on) setAuto(false); };
for (const [id, dir] of [['#fwd', 1], ['#rev', -1]]) {
  const b = $(id);
  b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); press(dir, true); });
  for (const e of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(e, () => press(dir, false));
  b.addEventListener('click', e => { if (!e.detail) { setAuto(false); jump(scrollY + dir * innerHeight); } }); // keyboard and screen readers
  b.addEventListener('contextmenu', e => e.preventDefault());
}
const KEY = { ArrowUp: 1, w: 1, W: 1, ArrowDown: -1, s: -1, S: -1 };
addEventListener('keydown', e => { if ((e.key === 'a' || e.key === 'A') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) auto.click(); if (KEY[e.key] && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); press(KEY[e.key], true); } });
addEventListener('keyup', e => { if (KEY[e.key]) press(KEY[e.key], false); });
addEventListener('blur', () => press(pedal, false));
for (const e of ['wheel', 'touchmove']) addEventListener(e, () => driving && setAuto(false), { passive: true });

/* dissolve: soft grain masks, from almost nothing to almost everything */
const grain = [], GRAINS = 18;
if (!calm) {
  const n = 256, rnd = k => { const g = Float32Array.from({ length: k * k }, Math.random), q = v => v * v * (3 - 2 * v); return (x, y) => { x = x / n * k; y = y / n * k; const a = x | 0, b = y | 0, u = q(x - a), v = q(y - b), A = (a + 1) % k, B = (b + 1) % k; return (g[b * k + a] * (1 - u) + g[b * k + A] * u) * (1 - v) + (g[B * k + a] * (1 - u) + g[B * k + A] * u) * v; }; };
  const big = rnd(12), mid = rnd(40), fine = rnd(128), h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) h[i] = big(i % n, i / n | 0) * .5 + mid(i % n, i / n | 0) * .24 + fine(i % n, i / n | 0) * .26;
  const rank = Float32Array.from(h).sort(), cv = document.createElement('canvas'); cv.width = cv.height = n;
  const cx = cv.getContext('2d'), px = cx.createImageData(n, n);
  for (let f = 0; f < GRAINS; f++) {
    const cut = rank[Math.min(h.length - 1, Math.floor((f + 1) / (GRAINS + 1) * h.length))];
    for (let i = 0; i < h.length; i++) px.data[i * 4 + 3] = clamp((cut - h[i]) / .6 + .5) * 255;
    cx.putImageData(px, 0, 0); const url = cv.toDataURL(); grain[f] = `url(${url})`; const im = new Image(); im.src = url; im.decode().catch(() => {}); grain.keep = [...(grain.keep || []), im];
  }
}
function dissolve(c, o) {
  const f = calm || o >= .995 ? -1 : Math.min(GRAINS - 1, Math.floor(o * GRAINS));
  if (f === c.grain) return; c.grain = f;
  c.el.style.webkitMaskImage = c.el.style.maskImage = f < 0 ? '' : grain[f];
}

/* how each kind of lettering arrives and is driven past */
function show(c, p) {
  const f = Math.min(.1, .36 * IH / c.len, .45 * (c.b - c.a)), inn = c.a <= 0 ? 1 : clamp((p - c.a) / f * 2 - 1), out = c.b >= 1 ? 0 : clamp((p - c.b) / f * 2);
  const o = inn * (1 - out); if (c.kind === 'pass' && o > .5 !== !!c.rang) { c.rang = o > .5; if (c.rang && pos >= SY - IH) chime(); } if (c.o === o && c.p === p) return; c.p = p; if (c.o !== o) { c.o = o; c.el.classList.toggle('on', o > .01); c.el.style.opacity = calm ? o : Math.min(1, o * 1.35); dissolve(c, o); }
  const clip = c.clip; if (clip && !calm) { if (o > .01) clip.paused && clip.play().catch(() => {}); else if (!clip.paused) clip.pause(); }
  if (o <= .01) return;
  const e = 1 - (1 - inn) ** 3, life = clamp((p - c.a) / (Math.min(c.b, 1) + f - c.a));
  let t = '';
  if (!calm && !tall) {
    if (c.kind === 'chapter') t = `translate3d(${(e - 1) * 30 - out * 40}vw,0,${life * 60 + out * 260}px) rotateY(${8 - e * 8}deg)`;
    else if (c.kind === 'title') t = `translate3d(${(e - 1) * 14}vw,0,${life * 50}px) rotateY(${6 - e * 6}deg)`;
    else if (c.kind === 'road') t = `translate3d(${c.el.classList.contains('left') ? (e - 1) * 30 : (1 - e) * 40}vw,${life * 3}vh,0) rotateX(38deg) rotateZ(${c.el.classList.contains('left') ? -4 : 4}deg) scale(${.9 + life * .25})`;
    else if (c.kind === 'card') t = `translateY(${(1 - e) * 60 - out * 60}px) scale(${.96 + e * .04})`;
    else if (c.kind === 'pass') t = `scale(${1.25 - e * .25 + life * .04})`;
    else if (c.kind === 'sign') t = `scale(${.75 + e * .15 + life * .1})`;
  }
  c.el.style.transform = t;
}

/* the name of a new place, for a moment */
let areaLast = -1, areaT = 0;
function area(name) { const el = $('#area'); el.classList.remove('on'); clearTimeout(areaT); if (!name) return; areaT = setTimeout(() => { el.textContent = name; el.classList.add('on'); areaT = setTimeout(() => el.classList.remove('on'), 2400); }, 350); }

/* a car goes by: its lights cross the view and the next place is behind them. Both places lean into the move */
let swept = false;
function streak(from, s, q0) {
  const q = q0 * q0 * (3 - 2 * q0), W = VW, H = VH, lean = H * .24, pad = W * .16, x = -pad - lean + q * (W + lean + pad * 2); // the edge at the bottom of the view
  const u = v => (v - s.tx) / s.k, Y = v => (v - s.ty) / s.k;
  s.world.style.clipPath = `polygon(-9999px ${Y(-2)}px,${u(x + lean)}px ${Y(-2)}px,${u(x)}px ${Y(H + 2)}px,-9999px ${Y(H + 2)}px)`;
  s.push = [1.12 - .12 * q, (q - 1) * 1.6]; from.push = [1 + .07 * q, q * 1.6]; from.cut = s.cut = true;
  sweep.style.transform = `translateX(${x + lean / 2}px)`; sweep.style.opacity = clamp(Math.sin(Math.PI * q) * 2.4);
  sweep.style.setProperty('--lean', `${-Math.atan(lean / H)}rad`); sweep.style.setProperty('--q', (q - .5).toFixed(4)); sweep.style.setProperty('--up', (.6 + .4 * Math.sin(Math.PI * q)).toFixed(3));
}
function settle(s) { if (!s.cut) return; s.cut = false; s.push = null; s.world.style.opacity = 1; s.world.style.clipPath = ''; }

/* the camera: it leans a little towards the mouse, and closes in slightly with speed */
let mx = 0, my = 0, ex = 0, ey = 0, zip = 0;
if (mouse && !calm) { addEventListener('pointermove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / IH - .5; }, { passive: true }); document.addEventListener('mouseleave', () => { mx = my = 0; }); }
/* the cursor is the computer's own. Behind it runs a thin streak, like tail lights on a night road:
   it lives a quarter of a second, so it only shows while the mouse moves */
const tail = mouse && !calm && document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'tail' })), LIFE = 260;
let trail = [], inked = null;
if (tail) {
  const size = () => { tail.width = innerWidth; tail.height = innerHeight; inked = null; }; size(); addEventListener('resize', size);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) trail.push([c.clientX + 5, c.clientY + 9, performance.now()]); }, { passive: true });
  document.addEventListener('mouseleave', () => { trail = []; });
}
function streakTail() {
  if (!tail || (!trail.length && !inked)) return;
  const g = tail.getContext('2d'), t = performance.now(); if (inked) g.clearRect(...inked); inked = null;
  trail = trail.filter(p => t - p[2] < LIFE); if (trail.length < 3) return;
  // round off the corners, then lay a ribbon along the path that narrows to nothing at the far end
  let q = trail; for (let k = 0; k < 2; k++) { const o = [q[0]]; for (let i = 0; i < q.length - 1; i++) for (const f of [.25, .75]) o.push(q[i].map((v, n) => v + (q[i + 1][n] - v) * f)); o.push(q.at(-1)); q = o; }
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]), a = Math.min(...xs) - 12, b = Math.min(...ys) - 12, w = Math.max(...xs) + 12 - a, h = Math.max(...ys) + 12 - b;
  if (w + h < 60) return; inked = [a, b, w, h];
  const [x0, y0] = q[0], [x1, y1] = q.at(-1), c = g.createLinearGradient(x0, y0, x1, y1); c.addColorStop(0, '#a45cff00'); c.addColorStop(.45, '#ff4fa3b0'); c.addColorStop(1, '#ffc46b');
  g.fillStyle = c;
  for (const [wide, alpha] of [[9, .16], [5, .22], [1.7, 1]]) {
    const L = [], R = [];
    q.forEach((p, i) => { const m = q[Math.max(0, i - 1)], n = q[Math.min(q.length - 1, i + 1)], dx = n[0] - m[0], dy = n[1] - m[1], d = Math.hypot(dx, dy) || 1, r = wide * (1 - (t - p[2]) / LIFE); L.push([p[0] - dy / d * r, p[1] + dx / d * r]); R.unshift([p[0] + dy / d * r, p[1] - dx / d * r]); });
    g.globalAlpha = alpha; g.beginPath(); [...L, ...R].forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.fill();
  }
}
function look(s) {
  const [z, x] = s.push || [1, 0], a = mouse ? 1.016 : 1, t = `translate3d(${(x - ex * 1.3).toFixed(3)}%,${(-ey * 1.1).toFixed(3)}%,0) scale(${(z * (a + zip * .022)).toFixed(4)})`;
  if (t !== s.seen) s.cam.style.transform = s.seen = t;
}

const car = $('#car'); let face = 1;
let pos = scrollY, now = -1, last = 0, kmh = 0, way = 0, shown = -1, held = 0, carX = -1, carF = 0, pace = 1;
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; SY = scrollY; streakTail();
  const want = driving ? IH * .5 * pace : pedal * IH * 1.1;
  v += (want - v) * (1 - Math.exp(-dt * (driving ? 2.6 : 5)));
  if (Math.abs(v) > 2 && (want || Math.abs(v) > 20)) {
    if (Math.abs(y - SY) > 3) y = SY;
    y = clamp(y + v * dt, 0, END); scrollTo({ top: y, behavior: 'instant' }); SY = y;
    if (driving && y >= stops.at(-1).top + stops.at(-1).len - 1) setAuto(false);
  } else { v = 0; y = SY; }
  const was = pos;
  pos += (SY - pos) * (calm ? 1 : 1 - Math.exp(-dt * 24)); // just enough to round off wheel steps; any softer and the city feels late
  if (Math.abs(SY - pos) < .3) pos = SY;
  const vel = (pos - was) / dt;
  kmh += (Math.min(180, Math.abs(vel) / IH * 180) - kmh) * (1 - Math.exp(-dt * 7.5));
  hum(kmh);
  const n = Math.round(kmh); if (n !== shown) { shown = n; speed.textContent = String(n).padStart(3, '0'); }
  const dir = kmh < 2 ? 0 : Math.sign(SY - pos) || way; way = dir;
  const lit = pedal || dir; if (lit !== held) { held = lit; $('#fwd').classList.toggle('down', lit > 0); $('#rev').classList.toggle('down', lit < 0); }
  if (!calm) { const g = 1 - Math.exp(-dt * 3.5); ex += (mx - ex) * g; ey += (my - ey) * g; zip += (kmh / 180 - zip) * g; }

  let cur = stops.findIndex(s => pos < s.top + s.len); if (cur < 0) cur = stops.length - 1;
  const here = stops[cur], F = fade(here), there = stops[cur + 1], q = there ? clamp((clamp((pos - here.top) / here.len) - 1 + F) / F) : 0, moving = q > 0 && !calm;
  if (moving) { streak(here, there, q); if (!swept) whoosh(dir || 1); }
  stops.forEach((s, i) => {
    const p = s.p = clamp((pos - s.top) / s.len), next = i === cur + 1 && q > 0, on = i === cur || next;
    if (s.on !== on) { s.on = on; s.world.classList.toggle('on', on); if (on && !calm) s.films.forEach(v => v.play().catch(() => {})); else { s.films.forEach(v => v.pause()); } }
    if (!(moving && on)) settle(s); if (next && calm) { s.world.style.opacity = q; s.cut = true; }
    if (!on) return;
    if (s.vid) steer(s, p, vel, dt);
    if (!calm) look(s);
    if (i === cur) s.cues.forEach(c => show(c, p));
  });
  // autopilot takes its time while there is something to read, and speeds up between places
  if (driving) pace += ((moving ? 1.5 : here.cues.some(c => c.o > .97) ? .8 : 1.15) - pace) * (1 - Math.exp(-dt * 2));
  if (moving !== swept) { swept = moving; sweep.classList.toggle('on', moving); }
  const x = dots[cur] + ((dots[cur + 1] ?? dots[cur]) - dots[cur]) * here.p;
  if (dir) face = dir; if (x !== carX || face !== carF) { carX = x; carF = face; line.style.clipPath = `inset(-12px ${RW - x}px -12px 0)`; car.style.transform = `translateX(${x}px) translateX(-50%) scaleX(${face})`; }
  if (opened && cur !== areaLast) { areaLast = cur; area(here.sec.dataset.area); }
  if (cur !== now) {
    stops.forEach((s, i) => { if (i !== cur) s.clips.forEach(v => v.pause()); s.cap.classList.toggle('on', i === cur); s.cap.classList.toggle('near', i === cur || i === cur + 1); });
    now = cur;
    $('#skip').classList.toggle('off', cur === stops.length - 1);
    stops.forEach((s, i) => { s.btn.className = i < cur ? 'past' : i === cur ? 'now' : ''; i === cur ? s.btn.setAttribute('aria-current', 'true') : s.btn.removeAttribute('aria-current'); });
    load(here); if (opened) [cur + 1, cur - 1, cur + 2].forEach(i => stops[i] && pic(stops[i])); feed();
  }
  requestAnimationFrame(loop);
}

/* sound: a night-drive loop made for this site (music/make_track.py), with a low engine under it that follows the speed.
   No website can read a phone's silent mode or volume. So: 'ambient' makes an iPhone's silent switch mute us, the phone's own
   volume buttons set the level, browsers hold sound until the first tap, and a visitor who mutes stays muted next time. */
let snd = null, wants = true; try { wants = localStorage.getItem('sound') !== 'off'; } catch {}
const soundBtn = $('#sound'), LOOP = 96, SPARE = .5;
try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}
function buildSound() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  const ac = new AC(), G = v => { const g = ac.createGain(); g.gain.value = v; return g; }, L = f => { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; return b; };
  const out = G(0), low = L(130), eng = G(.02), air = G(.012), airF = L(420), music = G(0), tone = L(5200);
  const osc = [1, 1.5, 2.01].map((m, i) => { const o = ac.createOscillator(), g = G([.7, .5, .3][i]); o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = 42 * m; o.connect(g).connect(low); o.start(); return [o, m]; });
  const buf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = buf.getChannelData(0); let b = 0;
  for (let i = 0; i < d.length; i++) { b = (b + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
  for (let i = 0; i < 4000; i++) d[d.length - 4000 + i] = d[d.length - 4000 + i] * (1 - i / 4000) + d[i] * (i / 4000);
  const n = ac.createBufferSource(); n.buffer = buf; n.loop = true; n.loopStart = 4000 / ac.sampleRate; n.connect(airF).connect(air); n.start();
  low.connect(eng).connect(out); air.connect(out); music.connect(tone).connect(out); out.connect(ac.destination);
  fetch('media/night-drive.m4a').then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then(a => new Promise((ok, no) => ac.decodeAudioData(a, ok, no))).then(track => {
    const m = ac.createBufferSource(); m.buffer = track; m.loop = true; m.loopStart = SPARE / 2; m.loopEnd = SPARE / 2 + LOOP; m.connect(music); m.start(0, SPARE); music.gain.setTargetAtTime(.48, ac.currentTime, .9);
  }).catch(() => {}); // the engine still runs without it
  return { ac, out, low, eng, air, tone, osc, noise: buf, on: false };
}
function setSound(on) {
  if (on && !snd) snd = buildSound(); if (!snd) return;
  snd.on = on; if (on) snd.ac.resume();
  snd.out.gain.setTargetAtTime(on ? 1 : 0, snd.ac.currentTime, .15); label();
}
function label() { const on = !!snd?.on; soundBtn.setAttribute('aria-pressed', on); soundBtn.textContent = on ? 'Mute' : 'Play music'; }
soundBtn.onclick = () => { const on = !snd?.on; wants = on; try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch {} setSound(on); };
const FIRST = ['pointerup', 'touchend', 'keydown'];
function first(e) { if (e.target.closest?.('#sound')) return off(); if (e.key === 'Escape' || e.metaKey || e.ctrlKey) return; off(); if (wants && !snd?.on) setSound(true); }
function off() { FIRST.forEach(k => removeEventListener(k, first, true)); }
FIRST.forEach(k => addEventListener(k, first, { capture: true, passive: true })); label();
document.addEventListener('visibilitychange', () => { if (snd) document.hidden ? snd.ac.suspend() : snd.on && snd.ac.resume(); });
function hum(k) {
  if (!snd?.on) return; const t = snd.ac.currentTime, r = k / 180;
  snd.osc.forEach(([o, m]) => o.frequency.setTargetAtTime((42 + r * 78) * m, t, .12));
  snd.low.frequency.setTargetAtTime(130 + r * 520, t, .12); snd.eng.gain.setTargetAtTime(.02 + r * .1, t, .12); snd.air.gain.setTargetAtTime(.012 + r * .07, t, .2);
  snd.tone.frequency.setTargetAtTime(5200 + r * 12000, t, .3); // the music opens up as the car goes faster
}
function whoosh(dir) { // the same car, heard going by
  if (!snd?.on) return; const { ac, out } = snd, t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner?.();
  n.buffer = snd.noise; n.loop = true; f.type = 'bandpass'; f.Q.value = .7; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(900, t + .35); f.frequency.exponentialRampToValueAtTime(200, t + 1.1);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .35); g.gain.exponentialRampToValueAtTime(.0001, t + 1.15);
  n.connect(f).connect(g); if (p) { p.pan.setValueAtTime(-.7 * dir, t); p.pan.linearRampToValueAtTime(.7 * dir, t + 1); g.connect(p).connect(out); } else g.connect(out);
  n.start(); n.stop(t + 1.2);
}
function chime() {
  if (!snd?.on) return; const { ac, out } = snd, t = ac.currentTime;
  [69, 72, 76, 81, 84].forEach((m, i) => { const o = ac.createOscillator(), g = ac.createGain(), at = t + i * .11; o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((m - 69) / 12); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.12, at + .015); g.gain.exponentialRampToValueAtTime(.0005, at + (i > 3 ? 1.6 : .6)); o.connect(g).connect(out); o.start(at); o.stop(at + 1.7); });
}

/* the last stop: links, and reaching any hidden link by keyboard drives there */
$('#again').onclick = () => { setAuto(false); jump(0); };
$('#copy').onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText('contact@godzemohan.in'); b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 2000); } catch { getSelection().selectAllChildren(b.previousElementSibling); } };
$('.skip').onclick = $('#skip').onclick = e => { e.preventDefault(); setAuto(false); const s = stops.at(-1); scrollTo({ top: s.top + s.len, behavior: 'instant' }); };

/* phones only draw a paused video after it has been touched once */
addEventListener('touchstart', () => stops.forEach(s => { if (s.vid && s.state === 2 && !s.reel) s.vid.play().then(() => s.vid.pause()).catch(() => {}); }), { once: true, passive: true });
new ResizeObserver(measure).observe(document.body); addEventListener('resize', measure); document.fonts?.ready.then(measure); measure();

/* the opening: the sun comes up inside the letters while the city loads, light runs over them, then the camera goes through */
const gate = $('#gate'), root = document.documentElement;
function done() { if (opened) return; opened = true; [now + 1, now - 1, now + 2].forEach(i => stops[i] && pic(stops[i])); feed(); view.style.transform = ''; $('#load').classList.add('done'); root.classList.remove('opening'); }
function opening() {
  const g = gate.getContext('2d'), sky = new Image(), haze = document.createElement('canvas'), ink = document.createElement('canvas');
  const soft = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  let W, H, D, lines, size, box, fill = 0, clock = 0, t0 = 0, hurry = false, prev = performance.now();
  sky.onload = () => { haze.width = 60; haze.height = 34; haze.getContext('2d').drawImage(sky, sky.naturalWidth * .38, 0, sky.naturalHeight * 1.76, sky.naturalHeight, 0, 0, 60, 34); };
  sky.src = 'media/in-city.jpg';
  const font = (c, px) => { c.font = `900 ${px}px Archivo, "Arial Black", Arial, sans-serif`; if ('fontStretch' in c) c.fontStretch = 'extra-condensed'; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; };
  const fit = () => {
    D = Math.min(devicePixelRatio || 1, small ? 1.5 : 2); W = innerWidth; H = innerHeight; gate.width = W * D; gate.height = H * D;
    lines = W / H < .9 ? ['GODZE', 'CITY'] : ['GODZE CITY']; font(g, 100);
    size = Math.min(100 * W * .8 / Math.max(...lines.map(t => g.measureText(t).width)), H * .42); font(g, size);
    const lh = size * .84, top = H * .48 - lh * lines.length / 2;
    lines = lines.map((t, n) => ({ t, w: g.measureText(t).width, x: (W - g.measureText(t).width) / 2, y: top + lh * n + size * .75 }));
    const l = lines.at(-1), before = g.measureText(l.t.slice(0, l.t.indexOf('I'))).width, wide = g.measureText('I').width;
    box = { x: l.x + before + wide / 2, y: l.y - size * .35, top: lines[0].y - size * .74, bottom: l.y + size * .04 }; // the middle of the I is the way in
    // a soft rim of light round the letters, drawn once
    ink.width = gate.width; ink.height = gate.height; const c = ink.getContext('2d'); c.scale(D, D); font(c, size); c.fillStyle = '#ffb28a';
    for (const [blur, col] of [[size * .3, '#ff4fa38c'], [size * .06, '#ffcf9ab3']]) { c.shadowBlur = blur * D; c.shadowColor = col; lines.forEach(l => c.fillText(l.t, l.x, l.y)); }
  };
  fit(); addEventListener('resize', fit); document.fonts?.load('900 100px Archivo').then(() => t0 || fit()).catch(() => {});
  const rush = () => { hurry = true; }; ['pointerdown', 'wheel', 'keydown', 'touchmove'].forEach(e => addEventListener(e, rush, { passive: true })); // in a hurry: go straight in
  const end = () => { removeEventListener('resize', fit); ['pointerdown', 'wheel', 'keydown', 'touchmove'].forEach(e => removeEventListener(e, rush)); done(); };
  setTimeout(() => { if (!opened) end(); }, 16000); // never trap anyone here
  (function draw(t) {
    if (opened) return;
    const dt = Math.min(.05, (t - prev) / 1000); prev = t; clock += dt;
    const goal = loaded ? 1 : .92 * got01; fill += Math.max(0, goal - fill) * (1 - Math.exp(-dt * (hurry ? 14 : 2.6))) + (goal > fill ? dt * .12 : 0); fill = Math.min(goal, fill);
    $('#loadBar').style.transform = `scaleX(${fill})`;
    if (fill >= .999 && !t0 && (clock > 1.6 || hurry)) { t0 = t; $('#credit').classList.add('off'); }
    const a = t0 ? (t - t0) / 1000 + (hurry ? .7 : 0) : 0, shine = clamp(a / .95), clear = soft(.75, 1.5, a), z = clamp((a - .9) / 1.9), e = z * z * z * (z * (6 * z - 15) + 10);
    const zoom = Math.exp(e * Math.log(170)), mv = soft(0, .55, e), cx = box.x + (W / 2 - box.x) * mv, cy = box.y + (H / 2 - box.y) * mv, drift = 1 + clock * .006;
    const place = (o = 1) => g.setTransform(D * zoom * o, 0, 0, D * zoom * o, D * (cx - box.x * zoom * o), D * (cy - box.y * zoom * o));
    const flat = () => g.setTransform(D, 0, 0, D, 0, 0), op = m => { g.globalCompositeOperation = m; };
    view.style.transform = `scale(${1.24 - .24 * soft(.15, 1, e)})`; // the city comes to meet us, slower than the letters
    // dusk behind the letters
    flat(); op('source-over'); g.globalAlpha = 1; g.fillStyle = '#12071f'; g.fillRect(0, 0, W, H);
    const near = zoom > 10; if (haze.width === 60 && !near) { const sc = Math.max(W / 60, H / 34) * drift * (1 + e * .6); g.globalAlpha = .34 + .16 * fill; g.imageSmoothingQuality = 'high'; g.drawImage(haze, (W - 60 * sc) / 2, (H - 34 * sc) / 2, 60 * sc, 34 * sc); g.globalAlpha = 1; }
    const sunY = box.bottom + size * .1 - (box.bottom - box.top) * fill * .8, sun = g.createRadialGradient(W / 2, sunY, 0, W / 2, sunY, Math.max(W, H) * .55);
    sun.addColorStop(0, `rgba(255,150,96,${.34 * fill})`); sun.addColorStop(.35, `rgba(255,79,163,${.17 * fill})`); sun.addColorStop(1, 'rgba(255,79,163,0)'); if (!near) { g.fillStyle = sun; g.fillRect(0, 0, W, H); }
    const edge = g.createRadialGradient(W / 2, H * .48, Math.min(W, H) * .3, W / 2, H * .48, Math.hypot(W, H) * .56); edge.addColorStop(0, 'rgba(12,5,22,0)'); edge.addColorStop(1, 'rgba(12,5,22,.86)'); if (!near) { g.fillStyle = edge; g.fillRect(0, 0, W, H); }
    // light round the letters, then the letters are cut right through
    if (zoom < 5) { g.globalAlpha = (.25 + .75 * fill) * (1 - soft(2, 5, zoom)); g.setTransform(zoom, 0, 0, zoom, D * (cx - box.x * zoom), D * (cy - box.y * zoom)); g.drawImage(ink, 0, 0); g.globalAlpha = 1; }
    op('destination-out'); g.fillStyle = '#000'; place(); font(g, size); lines.forEach(l => g.fillText(l.t, l.x, l.y));
    if (clear < 1) {
      op('destination-over'); const show = 1 - clear, bw = Math.max(...lines.map(l => l.w)) * 1.04, bh = box.bottom - box.top, bx = (W - bw) / 2, level = box.bottom - bh * fill;
      const wave = x => level + (fill < .999 ? Math.sin(x / size * 2.6 + clock * 2.4) * size * .022 + Math.sin(x / size * 5.1 - clock * 1.7) * size * .012 : -9);
      const path = () => { g.beginPath(); for (let x = 0; x <= 40; x++) g.lineTo(bx + bw * x / 40, wave(bx + bw * x / 40)); };
      if (shine > 0 && shine < 1) { const x = bx - size + (bw + size * 2) * soft(0, 1, shine), l = g.createLinearGradient(x - size * .55, 0, x + size * .55, size * .3); l.addColorStop(0, 'rgba(255,250,235,0)'); l.addColorStop(.5, 'rgba(255,250,235,.82)'); l.addColorStop(1, 'rgba(255,250,235,0)'); g.globalAlpha = show; g.fillStyle = l; g.fillRect(bx, box.top, bw, bh); }
      g.globalAlpha = show;
      if (fill < .999 && fill > .01) { path(); g.lineWidth = Math.max(2, size * .02); g.strokeStyle = '#fff3cf'; g.stroke(); }
      if (sky.complete && sky.naturalWidth) {
        g.save(); path(); g.lineTo(bx + bw, box.bottom + 9); g.lineTo(bx, box.bottom + 9); g.closePath(); g.clip();
        const sc = Math.max(bw / sky.naturalWidth, bh / sky.naturalHeight) * (1.06 + clock * .008), sw = bw / sc, sh = bh / sc; g.drawImage(sky, (sky.naturalWidth - sw) * .12, (sky.naturalHeight - sh) / 2, sw, sh, bx, box.top, bw, bh); g.restore();
      }
      const dim = g.createLinearGradient(0, box.top, 0, box.bottom); dim.addColorStop(0, '#3b1c52'); dim.addColorStop(1, '#6a2f68'); g.fillStyle = dim; g.fillRect(bx, box.top, bw, bh); g.globalAlpha = 1;
    }
    // warm light as we pass through
    const warm = Math.sin(Math.PI * soft(.62, 1, e)) * .34; if (warm > .01) { flat(); op('source-over'); const b = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) * .55); b.addColorStop(0, `rgba(255,226,178,${warm})`); b.addColorStop(1, `rgba(255,120,130,${warm * .5})`); g.fillStyle = b; g.fillRect(0, 0, W, H); }
    if (z >= 1) return end();
    requestAnimationFrame(draw);
  })(prev);
}
const start = stops.findIndex(s => scrollY < s.top + s.len);
if (!calm) { root.classList.add('opening'); opening(); } else { gate.remove(); setTimeout(done, 9000); }
setTimeout(() => { loaded = true; }, 5000); // slow connection: go in on the still picture, the clip joins when it is here
load(stops[start < 0 ? 0 : start], (got, all) => {
  if (all) got01 = got / all;
}).then(() => { loaded = true; if (calm) done(); });
requestAnimationFrame(loop);
}
