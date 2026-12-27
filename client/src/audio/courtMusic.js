import { MATCH_RULES, ULTIMATE_SKILLS, getUltimateForPlayer } from '../../../shared/basketball-constants.js';

const scenes = {
  auth: 'cover', lobby: 'lobby', classic: 'duel', prematch: 'duel', live: 'court',
  cards: 'studio', tactics: 'studio', trade: 'studio', analytics: 'studio', pass: 'studio',
};
const levels = { court: .31, clutch: .46, victory: .52, defeat: .46 };
const url = name => `/assets/music/v1/${name}.mp3`;

export function gameTrack({ quarter, clock }) {
  return quarter > MATCH_RULES.quarters ||
    (quarter === MATCH_RULES.quarters && clock != null && clock <= 60) ? 'clutch' : 'court';
}

export function createCourtMusic() {
  let ctx, bus, backing, track, current, cue;
  let quiet = false, enabled = false, live = false, result;
  let warming = false;
  const queue = new Set();
  const warmed = new Set();
  const requests = new Map();
  const decoding = new Map();

  // Only compressed responses go into the HTTP cache. A gesture and a scene
  // are both required before decoding, and only the playing voices keep PCM.
  function read(name, priority) {
    if (requests.has(name)) return requests.get(name);
    const request = fetch(url(name), { priority, cache: 'force-cache' }).then(response => {
      if (!response.ok) throw new Error(`Music ${name}: ${response.status}`);
      return response.arrayBuffer();
    }).finally(() => requests.delete(name));
    requests.set(name, request);
    return request;
  }

  function warmNext() {
    if (warming || !queue.size || !enabled || document.hidden) return;
    warming = true;
    const idle = window.requestIdleCallback || (fn => setTimeout(fn, 120));
    idle(async () => {
      const [name] = queue;
      if (name && enabled && !document.hidden) {
        queue.delete(name);
        try {
          await read(name, 'low');
          warmed.add(name);
        } catch { /* A foreground request can retry. */ }
      }
      warming = false;
      warmNext();
    }, { timeout: 1500 });
  }

  function prefetch(name) {
    if (warmed.has(name) || name === track || navigator.connection?.saveData) return;
    queue.add(name);
    warmNext();
  }

  function decode(name) {
    if (decoding.has(name)) return decoding.get(name);
    queue.delete(name);
    const job = read(name, 'auto').then(bytes => {
      warmed.add(name);
      if (!enabled || (name !== track && name !== cue?.id)) return null;
      return ctx.decodeAudioData(bytes);
    }).finally(() => decoding.delete(name));
    decoding.set(name, job);
    return job;
  }

  function play(buffer, loop, volume, offset = 0) {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    // The first four bars are a one-off tip-off fanfare at 120 BPM.
    if (loop && track === 'court') source.loopStart = 8;
    source.connect(gain);
    gain.connect(loop ? backing : bus);
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + (loop ? .32 : .025));
    source.start(0, offset);
    return { source, gain };
  }

  function fade(voice, seconds) {
    if (!voice) return;
    const t = ctx.currentTime;
    const level = voice.gain.gain;
    level.cancelScheduledValues(t);
    level.setValueAtTime(level.value, t);
    level.linearRampToValueAtTime(0, t + seconds);
    voice.source.stop(t + seconds);
  }

  async function sync() {
    if (!enabled || !track || document.hidden) return;
    warmNext();
    if (current?.name === track || decoding.has(track)) return;
    const name = track;
    try {
      const buffer = await decode(name);
      if (!buffer || name !== track || !enabled || current?.name === name) return;
      fade(current, .35);
      current = { name, ...play(buffer, true, levels[name] ?? .43) };
    } catch (error) {
      console.warn('[Music]', error);
    }
  }

  function select(name) {
    if (track === name) return;
    track = name;
    sync();
  }

  function mix() {
    if (backing) backing.gain.setTargetAtTime(cue?.voice ? .12 : quiet ? .55 : 1, ctx.currentTime, .07);
  }

  function stopCue() {
    if (!cue) return;
    fade(cue.voice, .075);
    cue = null;
    mix();
  }

  async function ultimate(id) {
    stopCue();
    if (!enabled || document.hidden || !Object.hasOwn(ULTIMATE_SKILLS, id)) return;
    const event = cue = { id, start: ctx.currentTime };
    try {
      const buffer = await decode(id);
      if (!buffer || cue !== event) return;
      const offset = ctx.currentTime - event.start;
      if (offset >= buffer.duration) return stopCue();
      event.voice = play(buffer, false, .7, offset);
      event.voice.source.onended = () => {
        if (cue === event) {
          cue = null;
          mix();
        }
      };
      mix();
    } catch {
      if (event === cue) stopCue();
    }
  }

  return {
    attach(context, output) {
      ctx = context;
      bus = output;
      backing = ctx.createGain();
      backing.connect(bus);
    },
    enable(value) {
      enabled = value && !!ctx;
      if (enabled) sync();
      else {
        stopCue();
        fade(current, .05);
        current = null;
      }
    },
    scene(id) {
      queue.clear();
      stopCue();
      live = id === 'live';
      quiet = false;
      mix();
      const report = id === 'analytics' && result;
      result = null;
      select(report || scenes[id] || 'lobby');
      if (id === 'prematch' || id === 'classic') prefetch('court');
    },
    snapshot(snap, previous, paused) {
      if (!live || result) return;
      if (quiet !== paused) {
        quiet = paused;
        mix();
      }
      select(gameTrack(snap));
      if (snap.quarter !== previous?.quarter && snap.quarter >= MATCH_RULES.quarters) {
        prefetch('clutch');
        prefetch('victory');
        prefetch('defeat');
      }
      const players = snap.players;
      if (!players || players === previous?.players || navigator.connection?.saveData) return;
      for (let index = 0; index < players.length; index++) {
        const p = players[index];
        if (p.id !== previous?.players?.[index]?.id) prefetch(getUltimateForPlayer(p).id);
      }
    },
    finish(won) {
      stopCue();
      queue.clear();
      quiet = false;
      mix();
      result = won ? 'victory' : 'defeat';
      select(result);
    },
    ultimate, stopCue,
  };
}
