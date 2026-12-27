import { createCourtMusic } from './courtMusic.js';

const music = createCourtMusic();
const win = globalThis.window, doc = globalThis.document;
const AudioCtx = win?.AudioContext || win?.webkitAudioContext;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, +v || 0));
const panFromX = x => clamp(x / 14, -1, 1);
const now = () => globalThis.performance?.now() ?? Date.now();
const rand = Math.random;
const key = 'court_boss_sound_muted';
let muted = false;
try {
  const store = win?.localStorage;
  muted = (store?.getItem(key) ?? store?.getItem('cb_sound_muted')) === '1';
} catch { /* Storage can be disabled. */ }

// 48 kHz stereo impulse, 24 kHz white and seamless brown noise.
const idle = fn => win.requestIdleCallback ? win.requestIdleCallback(fn, { timeout: 180 }) : setTimeout(fn, 12);
const raw = [];
const kit = (function* () {
  for (const n of [40800, 40800, 36000, 60000]) {
    const ir = raw.length < 2, fade = raw.length === 3 ? 2048 : 0;
    const a = new Float32Array(n + fade);
    let low = 0;
    function fill(i, end) {
      for (; i < end; i++) {
        const x = rand() * 2 - 1, t = 1 - i / n;
        if (ir) low += (x - low) * (.15 + .4 * t);
        a[i] = ir ? low * t * t * t * .14 : fade ? (low = .95 * low + .2 * x) : x;
      }
    }
    for (let i = 0; i < a.length; i += 8192) {
      fill(i, Math.min(i + 8192, a.length));
      yield;
    }
    if (ir) {
      for (const [ms, v] of [[31, .5], [58, .34], [97, .2]]) a[(ms + raw.length * 5) * 48] += v;
    }
    for (let i = 0; i < fade; i++) a[i] += (a[n + i] - a[i]) * (1 - i / fade);
    raw.push(a.subarray(0, n));
  }
})();

let ctx, master, sfxBus, wetBus, crowdBus, ambBus, duckFilter, white, pink;
let level = 0, heat = 0, duck = false, hush = false, inTimeout = false;
const beds = [];
const target = (param, value, tc) => param.setTargetAtTime(value, ctx.currentTime, tc);

function mix() {
  if (!ctx) return;
  const quiet = duck || inTimeout;
  target(duckFilter.frequency, quiet ? 750 : hush ? 1600 : 18000, .12);
  target(ambBus.gain, quiet ? .45 : hush ? .32 : 1, .2);
  target(crowdBus.gain, hush ? .35 : 1, .16);
}

function mood() {
  beds.forEach(([filter, gain], i) => {
    target(gain.gain, level * (i ? .018 + heat * .054 : .014 + heat * .009), .32);
    target(filter.frequency, i ? 520 + heat * 850 : 360 + heat * 320, .28);
  });
}

function buffer(data, right) {
  const hz = right ? ctx.sampleRate : 24000;
  const b = ctx.createBuffer(right ? 2 : 1, right ? Math.round(.85 * hz) : data.length, hz);
  for (const [c, src] of (right ? [data, right] : [data]).entries()) {
    const out = b.getChannelData(c);
    if (out.length === src.length) out.set(src);
    else for (let i = 0; i < out.length; i++) out[i] = src[Math.floor(i * 48000 / hz)];
  }
  return b;
}

function gain(v, bus) {
  const g = ctx.createGain();
  g.gain.value = v;
  if (bus) g.connect(bus);
  return g;
}

function compressor(bus, params) {
  const c = ctx.createDynamicsCompressor();
  for (const k in params) c[k].value = params[k];
  c.connect(bus);
  return c;
}

function graph() {
  white = buffer(raw[2]);
  pink = buffer(raw[3]);
  master = gain(muted ? 0 : 1, ctx.destination);
  const lim = compressor(master, { threshold: -9, knee: 6, ratio: 12, attack: .002, release: .16 });
  music.attach(ctx, lim);
  sfxBus = gain(1, lim);
  const reverb = ctx.createConvolver(), ir = buffer(raw[0], raw[1]);
  idle(() => { reverb.buffer = ir; }); // Defer FFT setup beyond the gesture.
  reverb.connect(lim);
  wetBus = gain(.3, reverb);
  duckFilter = ctx.createBiquadFilter();
  duckFilter.type = 'lowpass';
  duckFilter.frequency.value = 18000;
  duckFilter.Q.value = .7;
  duckFilter.connect(compressor(lim, { threshold: -20, ratio: 2.5, attack: .02, release: .3 }));
  crowdBus = gain(1, duckFilter);
  ambBus = gain(1, duckFilter);
  for (const type of ['lowpass', 'bandpass']) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = gain(0, ambBus);
    src.buffer = pink;
    src.loop = true;
    src.playbackRate.value = beds.length ? 1.04 : .73;
    f.type = type;
    f.Q.value = .8;
    src.connect(f);
    f.connect(g);
    src.start(0, rand());
    beds.push([f, g]);
  }
  raw.length = 0;
  mix();
  mood();
}

function visibility() {
  if (!ctx) return;
  if (doc?.hidden) ctx.suspend?.()?.catch(() => {});
  else if (!muted) {
    if (ctx.state !== 'running') ctx.resume?.()?.catch(() => {});
    music.enable(true);
  }
}

function wake(event) {
  if (muted || event?.target?.closest?.('[data-court-sound]')) return;
  if (event && ctx?.state === 'running') return;
  if (!ctx) {
    if (!AudioCtx) return;
    try {
      while (!kit.next().done) { /* cold start */ }
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      graph();
      ctx.onstatechange = syncButtons;
      syncButtons();
    } catch {
      ctx?.close?.()?.catch(() => {});
      ctx = null;
      beds.length = 0;
      return;
    }
  }
  visibility();
}

if (AudioCtx) {
  idle(function prepare(deadline) {
    do {
      if (ctx || kit.next().done) return;
    } while (deadline?.timeRemaining?.() > 4);
    idle(prepare);
  });
  for (const event of ['pointerdown', 'pointerup', 'keydown', 'click']) win.addEventListener?.(event, wake, true);
  doc?.addEventListener?.('visibilitychange', visibility);
}

const last = new Map();
const recent = (id, ms) => now() - last.get(id) < ms;
function canPlay(id, ms) {
  if (recent(id, ms)) return false;
  last.set(id, now());
  return true;
}

// One source, its envelope and all optional routing share a single lifetime.
let voices = 0;
function voice(from, to, dur, vol, pan = 0, at = 0, opts = {}) {
  if (!ctx || muted || doc?.hidden || voices >= 28) return;
  const { noise, wave = 'sine', attack = .003, hold, wet = .16, fm, am, crowd, repeats = 0 } = opts;
  const t = ctx.currentTime + at, end = t + dur + .247 * repeats;
  const src = noise ? ctx.createBufferSource() : ctx.createOscillator();
  const nodes = [src];
  let out = src, timer;
  function link(node) {
    nodes.push(node);
    out.connect(node);
    out = node;
    return node;
  }
  const sweep = param => {
    const jitter = .992 + rand() * .016;
    param.setValueAtTime(from * jitter, t);
    param.exponentialRampToValueAtTime(to * jitter, t + dur * (noise || fm ? .85 : .42));
  };
  if (noise) {
    src.buffer = noise;
    src.loop = true;
  } else {
    src.type = wave;
    sweep(src.frequency);
  }
  if (noise || fm) {
    const f = link(ctx.createBiquadFilter());
    f.type = 'bandpass';
    f.Q.value = opts.q ?? 1;
    sweep(f.frequency);
  }
  if (fm || am) {
    const mod = ctx.createOscillator();
    mod.frequency.value = fm ? 87 : 39 + rand() * 3;
    const depth = gain(fm || .38, fm ? src.frequency : link(gain(.82)).gain);
    nodes.push(mod, depth);
    mod.connect(depth);
    mod.start(t);
    mod.stop(end);
  }
  if (wave === 'sawtooth') link(ctx.createBiquadFilter()).frequency.value = 1900;
  const env = link(gain(0)).gain;
  // One envelope per layer, even for a triple whistle.
  for (let i = 0; i <= repeats; i++) {
    const start = t + i * .247, d = i < repeats ? .15 : dur;
    env.setValueAtTime(0, start);
    env.linearRampToValueAtTime(vol, start + attack);
    if (hold) env.setValueAtTime(vol, start + d * hold);
    env.exponentialRampToValueAtTime(vol * .012, start + d * .94);
    env.linearRampToValueAtTime(0, start + d);
  }
  if (pan && ctx.createStereoPanner) link(ctx.createStereoPanner()).pan.value = clamp(pan, -1, 1) * .7;
  out.connect(crowd ? crowdBus : sfxBus);
  if (!crowd && wet) link(gain(wet, wetBus));
  voices++;
  function cleanup() {
    if (!src.onended) return;
    src.onended = null;
    clearTimeout(timer);
    for (const node of nodes) node.disconnect();
    voices--;
  }
  src.onended = cleanup;
  timer = setTimeout(cleanup, (end - ctx.currentTime) * 1000 + 350);
  timer.unref?.();
  if (noise) src.start(t, rand());
  else src.start(t);
  src.stop(end);
}

function air(from, to, dur, vol, pan, at, opts) {
  voice(from, to, dur, vol, pan, at, { noise: white, ...opts });
}

function notes(freqs, step = .09, dur = .24, vol = .055, at = 0, wave = 'triangle') {
  freqs.forEach((f, i) => voice(f, f, dur, vol, 0, at + i * step, { wave, attack: .009, wet: .5 }));
}

function thud(f, vol, pan, at = 0) {
  voice(f, 57, .21, vol, pan, at);
  air(1250, 430, .083, vol * .62, pan, at);
}

let detach, scene;
const controls = [
  ['.cs-trigger,.comic-dd-trigger', 'dropdownOpen'],
  ['.cs-option,.comic-dd-opt', 'dropdownPick'],
  ['.card-3d-stage,[data-mode="front"],[data-mode="back"]', 'cardFlip'],
  ['#auth-cover button[type="submit"]', 'uiTap'],
  ['.btn-racing,#topbar-live-cta', 'uiBig'],
  ['button,[role="button"],.nav-btn,.hud-tool-btn,.classic-choice', 'uiTap'],
];
const interactive = controls.map(([selector]) => selector).join(',');
function syncButtons() {
  const active = !muted && ctx?.state === 'running';
  for (const button of doc?.querySelectorAll('[data-court-sound]') || []) {
    const label = active ? '关闭音乐和音效' : '开启音乐和音效';
    button.textContent = active ? '♫' : muted ? '静音' : '▶';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
  }
}

function uiEvent(e) {
  const el = e.target?.closest?.(interactive);
  if (!el) return;
  if (el.hasAttribute('data-court-sound')) {
    if (e.type === 'click') s.setMuted(!muted && ctx?.state === 'running');
    return;
  }
  if (el.matches(':disabled,[aria-disabled="true"]')) {
    if (e.type === 'pointerdown' || !e.detail) s.uiDeny();
    return;
  }
  if (e.type !== 'click') return;
  const action = controls.find(([selector]) => el.matches(selector))[1];
  if (action === 'uiTap' && /开赛|开球决战|生成|接受|赌上胜负|TIP-OFF/i.test(el.textContent)) s.uiBig();
  else s[action]();
}

const chimes = {
  lobby: [330, 494], classic: [392, 523], online: [440, 659], tactics: [294, 440],
  cards: [523, 784], trade: [587, 440], analytics: [494, 740], pass: [659, 880],
  prematch: [262, 392, 523], live: [330, 494, 659],
};
const formants = {
  roar: [530, 1320, 2.3], cheer: [740, 1940, 1.6], applause: [950, 2500, 1.35],
  ooh: [400, 850, .78], boo: [365, 680, 1.8], groan: [490, 1060, 1.25],
};

let matchId, simToEnd, finalPlayed, peakUntil = 0;
const seen = new Set();
function fresh(kind, id) {
  if (id == null) return true;
  const tag = kind + ':' + id;
  if (seen.has(tag)) return false;
  seen.add(tag);
  if (seen.size > 256) seen.delete(seen.values().next().value);
  return true;
}

function spike(v) {
  peakUntil = now() + v * 1700;
  s.setHeat(v);
}

const s = {
  wake, panFromX, syncButtons,
  startUltimate: music.ultimate,
  stopUltimate: music.stopCue,
  isMuted: () => muted,
  toggleMuted: () => s.setMuted(!muted),
  setMuted(value) {
    muted = !!value;
    try { win?.localStorage?.setItem(key, muted ? '1' : '0'); } catch { /* Session only. */ }
    if (!muted) wake();
    else music.enable(false);
    if (ctx) {
      target(master.gain, muted ? 0 : 1, .015);
    }
    syncButtons();
    return muted;
  },
  setAmbience(v) { level = clamp(v); mood(); },
  setHeat(v) {
    if (v === heat) return;
    heat = clamp(v, 0, 1.2);
    mood();
  },
  setDucking(active) { duck = !!active; mix(); },
  resetMatchState() {
    seen.clear();
    last.clear();
    matchId = null;
    peakUntil = 0;
    hush = inTimeout = simToEnd = finalPlayed = false;
    s.setHeat(0);
    s.setDucking(false);
  },
  attachGlobalUiListeners() {
    if (detach) return detach;
    for (const type of ['pointerdown', 'click']) doc?.addEventListener?.(type, uiEvent, true);
    detach = () => {
      for (const type of ['pointerdown', 'click']) doc?.removeEventListener?.(type, uiEvent, true);
      detach = null;
    };
    return detach;
  },
  setScene(id) {
    const next = id === 'online' ? 'classic' : id;
    if (next === scene) return;
    if (scene === 'live') {
      hush = inTimeout = false;
      s.setDucking(false);
    }
    scene = next;
    music.scene(scene);
    s.setAmbience(scene === 'live' ? 1 : 0);
    s.sceneSwitch(id);
  },
  sceneSwitch(id) { notes(Object.hasOwn(chimes, id) ? chimes[id] : [392, 587], .074, .27, .038); },
  uiTap() {
    notes([705, 1210], 0, .069, .055);
    air(3500, 1500, .026, .06);
  },
  uiBig() {
    voice(245, 83, .16, .18);
    voice(530, 215, .13, .12, 0, .068);
    air(550, 3100, .2, .16, 0, 0, { attack: .05 });
  },
  uiDeny() { thud(138, .1); thud(108, .09, 0, .095); },
  dropdownOpen() { air(850, 4400, .14, .14); voice(420, 690, .063, .045); },
  dropdownPick() { air(4200, 1850, .06, .17); voice(890, 540, .081, .075); },
  cardFlip() {
    air(600, 3650, .25, .19, -.23, 0, { attack: .071 });
    air(4100, 840, .096, .18, .25, .128);
    voice(470, 190, .1, .08, .25, .13);
  },
  challengeIncoming() { notes([587, 880], .14, .48, .09); },
  rpsSlam() { thud(172, .34); air(2800, 700, .13, .28); },
  rpsWin() { notes([392, 523, 659, 784], .098, .41, .085); },
  rpsTie() { voice(330, 510, .17, .1); voice(330, 460, .19, .1, 0, .14); },
  rpsLose() { notes([392, 311, 220], .13, .35, .075); },
  draftStamp() { thud(221, .23); air(3100, 1200, .08, .23, 0, .023); },
  draftTick(urgent = false) { notes(urgent ? [970, 1510] : [640, 915], 0, urgent ? .065 : .1); },
  inviteGenerated() {
    notes([440, 554, 659, 880], .087, .32);
    for (let i = 0; i < 4; i++) air(2300, 870, .04, .12, 0, i * .087);
  },

  crowd(kind = 'cheer', intensity = .6, opts = {}) {
    if (!Object.hasOwn(formants, kind)) kind = 'cheer';
    const [low, high, dur] = formants[kind];
    const at = opts.at ?? .075, v = clamp(intensity, 0, 1.2);
    const rise = kind === 'roar' || kind === 'cheer';
    if (!v || !canPlay(kind + (at > .3 ? ':late' : ''), 210)) return;
    const pan = opts.pan ?? opts.x ?? rand() * .5 - .25;
    const formant = { noise: pink, crowd: true, attack: dur * .13, hold: .36, q: 1.65 };
    voice(low, low * (rise ? 1.42 : .71), dur, v * .41, pan, at, formant);
    air(high, high * (rise ? 1.28 : .77), dur * .88, v * .21, -pan, at + .04,
      { ...formant, noise: rise || kind === 'applause' ? white : pink });
    if (kind === 'applause') {
      for (let i = 0; i < 7; i++) {
        air(1800 + rand() * 1600, 850, .108, v * .33, rand() - .5, at + (i + rand()) * .13, { crowd: true });
      }
    }
  },
  dribble(pan = 0, hard = false) {
    voice(hard ? 130 : 115, hard ? 50 : 52, .19, hard ? .23 : .16, pan);
    voice(221, 147, .095, .05, pan);
    air(hard ? 2900 : 1650, 630, .062, hard ? .19 : .09, pan);
  },
  squeak(pan = 0) {
    voice(2600 + rand() * 220, 3400 - rand() * 260, .07 + rand() * .074, .026, pan, 0,
      { fm: 142, q: 9, attack: .011, hold: .36 });
  },
  pass(pan = 0, speed = 1) {
    air(680, 2360, .15, .1 * clamp(speed, .6, 1.6), pan, 0, { attack: .03 });
    voice(226, 93, .115, .13, pan);
    air(2540, 940, .059, .12, pan);
  },
  shotRelease(pan = 0) { air(1700, 4200, .16, .082, pan, 0, { attack: .029 }); },
  swish(pan = 0, isThree = false) {
    air(2200, 4800, .28, .32, pan, 0, { attack: .043, hold: .38 });
    air(4200, 1200, .19, .17, pan, .094);
    s.crowd('roar', isThree ? 1 : .68);
    if (isThree) {
      horn(294, .34, .16);
      s.crowd('cheer', .85, { at: .51 });
      spike(1.1);
    }
  },
  rimClank(pan = 0) { rim(pan); s.crowd('ooh', .57); },
  dunk(pan = 0) {
    rim(pan);
    thud(114, .4, pan);
    voice(592, 570, .31, .095, pan, .086, { wet: .6 });
    s.crowd('roar', 1.2);
    s.crowd('cheer', .98, { at: .42 });
    spike(1.2);
  },
  block(pan = 0) {
    air(3400, 980, .124, .36, pan);
    thud(209, .23, pan, .028);
    s.crowd('ooh', .96);
  },
  steal(pan = 0) {
    air(520, 3800, .17, .31, pan, 0, { attack: .048 });
    thud(237, .13, pan, .055);
    s.crowd('cheer', .64);
  },
  contact(pan = 0, kind = 'body_bump') {
    if (kind === 'block') return s.block(pan);
    const fall = kind === 'knockdown' || kind === 'elbow';
    if (!canPlay(fall ? 'fall' : 'bump', fall ? 415 : 140)) return;
    if (fall) {
      air(2760, 870, .115, .32, pan);
      thud(103, .3, pan, .24);
      s.crowd('ooh', .86);
    }
    thud(kind === 'screen' ? 116 : kind === 'boxout' ? 144 : 185, kind === 'screen' ? .22 : .15, pan);
  },
  whistle(pattern = 'foul') {
    const repeats = pattern === 'end' ? 2 : pattern === 'timeout' ? 1 : 0;
    if (!repeats && !canPlay('whistle', 650)) return;
    const d = pattern === 'ft' ? .6 : .35;
    for (const f of [2850, 3080]) {
      voice(f * .97, f, d, .042, 0, 0, { am: true, attack: .017, hold: .79, wet: .83, repeats });
    }
    air(3800, 2250, d, .074, 0, 0, { hold: .63, repeats });
  },
  buzzer(kind = 'quarter') {
    const final = kind === 'final', shot = kind === 'shotclock';
    if (canPlay(final ? 'final' : shot ? '24' : 'quarter', 950)) {
      horn(shot ? 247 : 155, final ? 1.48 : shot ? .43 : .91);
    }
  },
  ftPrep() { hush = true; mix(); },
  ftResult(made, pan = 0) {
    hush = false;
    mix();
    if (made) s.swish(pan, false);
    else s.rimClank(pan);
    s.crowd(made ? 'applause' : 'groan', made ? .55 : .48);
  },
  timeoutEnter() {
    if (inTimeout) return;
    inTimeout = true;
    mix();
    s.whistle('timeout');
  },
  timeoutResume() { inTimeout = false; mix(); },
  matchEnd(won = true) {
    s.buzzer('final');
    s.whistle('end');
    notes(won ? [262, 392, 523, 659, 784] : [196, 233, 294], won ? .128 : 0, 1.14, .062, .86, won ? 'sawtooth' : 'triangle');
  },

  onLiveSnapshot(prev, snap, { paused = false, cinemaActive = false } = {}) {
    if (!snap) return;
    const first = !prev || (matchId ?? prev.matchId) !== snap.matchId;
    const { status, ball, playContext: play } = snap;
    const timeout = status === 'timeout', live = status === 'live';
    if (first) {
      s.resetMatchState();
      s.setAmbience(1);
      inTimeout = timeout;
    } else {
      if (timeout && prev.status !== 'timeout') s.timeoutEnter();
      if (live && prev.status === 'timeout') s.timeoutResume();
      if (snap.quarter > prev.quarter) s.buzzer('quarter');
      if (live && prev.shotClock > 0 && snap.shotClock <= 0) s.buzzer('shotclock');
    }
    matchId = snap.matchId;
    music.snapshot(snap, prev, paused);
    simToEnd = !!snap.simToEnd;
    const quiet = paused || cinemaActive || timeout;
    if (first || quiet !== duck) s.setDucking(quiet);

    const old = prev?.ball || {}, before = prev?.playContext || {};
    const { x, z, state } = ball || {}, pan = panFromX(x ?? old.x);
    foulSounds(first ? {} : before, play || {}, pan, first);
    const dist = Math.hypot(Math.abs(x || 0) - 12.425, z || 0);
    const close = snap.quarter >= 4 && Math.abs(margin(snap)) <= 6;
    const energy = .09 + .45 * clamp(1 - dist / 12) + (state === 'shot' ? .39 : 0)
      + (close ? .22 : 0) + .21 * clamp(Math.abs(snap.momentum) / 100);
    s.setHeat(hush ? .04 : Math.max(energy, (peakUntil - now()) / 1700));

    const skip = first || quiet || !live || snap.speed >= 4 || simToEnd || muted;
    for (const c of snap.contacts || []) {
      if (fresh('contact', c.id) && !skip) s.contact(panFromX(c.x), c.kind);
    }
    if (skip) return;
    const lane = play?.passLane, lastLane = before.passLane, players = snap.players || [];
    const changed = state !== old.state;
    if (state === 'pass' && (changed || lane?.fromId !== lastLane?.fromId || lane?.toId !== lastLane?.toId)) {
      s.pass(pan, Math.hypot(x - old.x, z - old.z) * 1.25 || 1);
    }
    if (state === 'shot' && changed && !play?.freeThrow) s.shotRelease(pan);
    if (state === 'dribble' && (old.y >= .36 && ball.y < .36 || old.progress < .5 && ball.progress >= .5)) {
      const p = players.find(p => p.id === ball.carrierId || p.hasBall);
      s.dribble(pan, /dribble_drive|crossover/.test(p?.action) || speed(p) > 4);
    }
    if (recent('squeak', 630)) return;
    for (const p of players) {
      const q = prev.players?.find(q => q.id === p.id);
      const cut = speed(q) > 3 && (speed(q) - speed(p) > 1.8 || p.vx * q.vx + p.vz * q.vz < 0);
      if ((cut || /crossover|defensive_slide|closeout_contest/.test(p.action)) && rand() < (cut ? .28 : .025)) {
        s.squeak(panFromX(p.x));
        break;
      }
    }
  },
  onShotEvent(ev) {
    if (!ev || simToEnd || ev.simToEnd || muted || !fresh('shot', ev.id)) return;
    const pan = panFromX(ev.courtX ?? ev.x ?? (ev.side === 'away' ? -11 : 11));
    if (!ev.made) {
      if (!ev.blocked && !recent('block', 480)) s.rimClank(pan);
      return;
    }
    if (ev.isDunk) s.dunk(pan);
    else s.swish(pan, +ev.points === 3 || ev.zone === 'three' || ev.zone === 'corner');
    if (ev.buzzerBeater) {
      s.buzzer('quarter');
      s.crowd('roar', 1.2, { at: .58 });
    }
  },
  onCallout(ev) {
    if (!ev || !fresh('log', ev.id) || simToEnd || muted) return;
    const pan = panFromX(ev.worldPos?.[0]);
    const text = [ev.category, ev.popText, ev.headline].join(' ');
    if (/steal|\bSTL\b|抢断/i.test(text)) s.steal(pan);
    else if (/block|\bBLK\b|盖帽|封盖|大帽/i.test(text)) s.block(pan);
    else if (/24\s*(秒|s).*?(违例|超时|violation)|shot.?clock/i.test(text + ' ' + (ev.detail || ''))) s.buzzer('shotclock');
    else if (/foul|犯规/i.test(text) && !recent('whistle', 650) &&
      !/零吹罚|走上罚球线|执行技术罚球|打成加罚/.test(text + ev.detail)) s.whistle('foul');
  },
  onFinal(res) {
    if (finalPlayed && (!res?.matchId || res.matchId === matchId)) return;
    matchId = res?.matchId ?? matchId;
    finalPlayed = true;
    const won = typeof res?.won === 'boolean' ? res.won : margin(res) * (res?.mySide === 'away' ? -1 : 1) >= 0;
    music.finish(won);
    s.matchEnd(won);
    s.setAmbience(.14);
  },
};

function rim(pan) {
  for (const f of [390, 615, 1140]) voice(f, f, .47, 47 / f, pan, 0, { wet: .61 });
  air(3200, 1360, .057, .23, pan);
}

function horn(f, d, at = 0) {
  for (const hz of [f, f * 1.027, f * 1.5]) {
    voice(hz * .96, hz, d, .066, 0, at, { wave: 'sawtooth', attack: .036, hold: .81, wet: .63 });
  }
}

const speed = p => Math.hypot(p?.vx || 0, p?.vz || 0);
const margin = r => (r?.homeScore ?? r?.score?.home ?? 0) - (r?.awayScore ?? r?.score?.away ?? 0);
const attempt = p => [p.foulCall?.id, p.freeThrow?.shooterId, p.freeThrow?.attemptIndex].join(':');

function foulSounds(prev, play, pan, first) {
  const { foulCall: foul, freeThrow: ft } = play, old = prev.freeThrow;
  if (foul && fresh('foul', foul.id) && !first) {
    if (foul.noCall) s.crowd('ooh', .28);
    else s.whistle(foul.ftsTotal > 0 ? 'ft' : 'foul');
  }
  // On a live final miss the server skips the result stage.
  const miss = !ft && old?.stage === 'flight' && old.attemptIndex === old.totalAttempts && play.phase === 'rebound_battle';
  if (ft?.stage === 'result' || miss) {
    if (fresh('result', attempt(miss ? prev : play)) && !first) s.ftResult(ft?.lastResult === 'made', pan);
  } else if (ft || play.phase === 'free_throw') {
    if (!hush || (ft?.stage === 'prep' && attempt(play) !== attempt(prev))) {
      s.ftPrep();
      if (!first && !foul && !old && !recent('whistle', 650)) s.whistle('ft');
    }
    if (old?.stage === 'prep' && (ft?.stage === 'release' || ft?.stage === 'flight')) s.shotRelease(pan);
  } else if (hush) {
    hush = false;
    mix();
  }
}

// Shared gates also coalesce a block reported by both callout and contact.
for (const [name, gap] of Object.entries({
  uiTap: 48, uiDeny: 260, uiBig: 105, cardFlip: 110, dropdownOpen: 70, dropdownPick: 70,
  draftTick: 90, dribble: 135, squeak: 630, pass: 105, shotRelease: 155,
  block: 480, steal: 410, swish: 230, rimClank: 200, dunk: 330,
})) {
  const play = s[name];
  s[name] = (...args) => { if (canPlay(name, gap)) play(...args); };
}

export const courtSfx = s;
export default courtSfx;
