import * as T from 'three';
import { ULTIMATE_SKILLS } from '@shared/basketball-constants.js';
import { mapSimToVenueWorld as world, getVenueRimWorld } from './lnsyMapData.js';
import { registerHeadMorphFactory } from './playerSkeleton3D.js';
import {
  createCamelHeadProp, createDesertStageFX, createSignaturePropsStage,
  SIU_STOMP, SHATTER_BEAT, BUZZER_RELEASE, LEFT_CUT, RIGHT_CUT, TEMPO,
} from './ultimateProps3D.js';

registerHeadMorphFactory('camel', createCamelHeadProp);

const { sin, cos, PI, min, max, abs } = Math;
const { clamp, smoothstep, lerp } = T.MathUtils;
const V = T.Vector3,
  up = new V(0, 1, 0);
const stages = ['omen', 'cutin', 'climax', 'land'];
const seconds = [1.15, 1.45, 2.25, 0.95];
const desertSeconds = [0.95, 1.25, 4.4, 0.95];
const desertPalette = [0xe8ae3d, 0xc85024, 0xfbf0d9, 0x1b1428];
// Normalize old snapshots before looking up either skills or effects.
const legacyRoutes = new Map([
  ['shanxi_feather', 'shanxi_gravity'], ['haoxuan_piano', 'haoxuan_metronome'],
  ['yanfei_wormhole', 'yanfei_shatter'], ['messi_magic', 'messi_phantom'],
  ['bellingham_jude', 'bellingham_buzzer'],
]);
const flagshipRoutes = new Map([
  ['s03', 'shanxi_gravity'], ['s07', 'haoxuan_metronome'], ['s12', 'yanfei_shatter'],
  ['s20', 'messi_phantom'], ['s22', 'bellingham_buzzer'], ['s09', 'mabo_spike'],
  ['s05', 'tailin_oscar'], ['s21', 'desert_camel'],
]);
const canonical = (id) => legacyRoutes.get(id) ?? id;
const routes = new Map(), byPlayer = new Map();
for (const skill of Object.values(ULTIMATE_SKILLS)) {
  if (skill.choreoId) routes.set(canonical(skill.choreoId), skill);
  if (skill.playerId) byPlayer.set(skill.playerId, skill);
}
const particleLengths = [2, 4.8, 3, 1, 1.9, 1.3];
const soundRoots = [165, 440, 110, 55, 82, 261.63];
const clang = [1, 1.43, 2.68], chime = [1, 1.5, 2, 3.02], buzz = [1, 2.02, 5.37];
const chord = [0, 4, 7, 11, 14];
const signatureIds = new Set(['messi_phantom', 'bellingham_buzzer', 'shanxi_gravity', 'mabo_spike',
  'haoxuan_metronome', 'yanfei_shatter', 'tailin_oscar']);
const themes = ['lightning', 'frost', 'flame', 'quake', 'fortress', 'symphony'];
const paper = 0xfbf0d9,
  ink = 0x0d1430,
  red = 0xf2452b;
const defaultColors = [0xffd34d, 0x7be8ff, 0xff6520, 0xfaa335, 0x5394ff, 0xaa89ff];
const arc = (t, a, b) => sin(PI * clamp((t - a) / (b - a), 0, 1));
const along = (out, start, f, d, r, l, h = 0) => {
  out.copy(start).addScaledVector(f, d).addScaledVector(r, l);
  out.y += h;
  return out;
};

// Each beat owns its sources. The last node bounds every sample, including a
// simultaneous bass hit, noise transient and chord.
class ArenaSynth {
  constructor() {
    this.sources = new Set();
    this.muted = false;
  }

  open() {
    if (this.muted || typeof window === 'undefined') return false;
    try {
      if (!this.ctx) {
        if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return false;
        const ctx = (this.ctx = new Context());
        const comp = (this.comp = ctx.createDynamicsCompressor()),
          limit = ctx.createWaveShaper();
        comp.threshold.value = -13;
        comp.knee.value = 5;
        comp.ratio.value = 10;
        comp.attack.value = 0.003;
        comp.release.value = 0.12;
        limit.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.91 * Math.tanh((i - 1024) / 560));
        comp.connect(limit).connect(ctx.destination);
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') {
        if (navigator.userActivation?.isActive) this.ctx.resume().catch(() => {});
        else return false;
      }
      if (!this.bus) {
        this.bus = this.ctx.createGain();
        this.bus.connect(this.comp);
      }
      return true;
    } catch {
      return false;
    }
  }

  note(shape, hz, end, dur, level, delay = 0, attack = 0.025, sustain = 0) {
    const c = this.ctx,
      at = c.currentTime + delay,
      amp = c.createGain();
    let src, filter;
    if (shape === 'noise') {
      src = c.createBufferSource();
      src.buffer = this.noise;
      filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(hz, at);
      filter.frequency.exponentialRampToValueAtTime(end, at + dur);
      src.connect(filter).connect(amp);
    } else {
      src = c.createOscillator();
      src.type = shape;
      src.frequency.setValueAtTime(hz, at);
      src.frequency.exponentialRampToValueAtTime(end, at + dur);
      src.connect(amp);
    }
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(level, at + (attack > 0.025 ? attack : min(attack, dur * 0.08)));
    if (sustain) amp.gain.setValueAtTime(level, at + sustain);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    amp.connect(this.bus);
    this.sources.add(src);
    src.onended = () => {
      src.disconnect();
      filter?.disconnect();
      amp.disconnect();
      this.sources.delete(src);
    };
    src.start(at);
    src.stop(at + dur + 0.005);
  }

  play(stage, event, index) {
    if (!this.open()) return;
    switch (stage) {
      case 'camel_transform':
        this.note('noise', 130, 4200, 0.83, 0.54, 0, 0.26);
        this.note('noise', 6300, 270, 0.51, 0.27, 0.29);
        this.note('triangle', 213, 201, 0.45, 0.32, 0.095);
        this.note('sine', 408, 403, 0.23, 0.19, 0.095);
        this.note('noise', 3200, 930, 0.054, 0.23, 0.095);
        return;
      case 'camel_elbow':
        this.note('sine', 138, 31, 0.37, 0.89);
        this.note('triangle', 326, 84, 0.127, 0.52);
        this.note('noise', 7900, 540, 0.098, 0.82);
        this.note('noise', 570, 94, 0.22, 0.48, 0.023);
        return;
      case 'camel_score':
        if (event.success === false || event.outcomeTag === 'camel_miss') {
          this.note('sine', 612, 582, 0.55, 0.29);
          this.note('sine', 1487, 1440, 0.31, 0.21);
          this.note('triangle', 321, 64, 0.34, 0.28, 0.09);
        } else {
          this.note('sine', 173, 42, 0.32, 0.57);
          this.note('noise', 5100, 570, 0.3, 0.48, 0.035);
        }
        return;
      case 'camel_siuuu':
        this.note('sine', 104, 29, 0.42, 0.86);
        this.note('noise', 5600, 180, 0.16, 0.61);
        this.note('noise', 7300, 1520, 0.39, 0.48, 0.035);
        this.note('noise', 740, 391, 0.93, 0.6, 0.052, 0.28);
        this.note('noise', 2080, 819, 0.94, 0.41, 0.073, 0.31);
        for (let i = 0; i < 5; i++)
          this.note('triangle', 183 + i * 9, 129 + i * 4, 0.82, 0.076, i * 0.026, 0.26);
        return;
      case 'slate_snap':
        this.note('noise', 6100, 680, 0.081, 0.56);
        this.note('triangle', 702, 271, 0.096, 0.36, 0.01);
        return;
      case 'metronome_tick':
        this.note('triangle', index % 2 ? 1660 : 2220, 840, 0.054, 0.38, 0, 0.001);
        this.note('noise', 6600, 1630, 0.036, 0.34, 0, 0.001);
        if (!(index % 2)) this.note('sine', 263, 94, 0.074, 0.2);
        return;
      case 'shatter_crack':
        this.note('noise', 3120, 230, 0.126, 0.84, 0, 0.001);
        this.note('triangle', 444, 72, 0.14, 0.53);
        this.note('noise', 6800, 1400, 0.067, 0.54, 0.034);
        this.note('sawtooth', 3290, 173, 0.154, 0.17, 0.021);
        return;
      case 'buzzer_horn':
        this.note('square', 181, 179, 0.52, 0.17, 0, 0.007, 0.48);
        this.note('sawtooth', 238, 237, 0.52, 0.21, 0, 0.008, 0.48);
        this.note('square', 361, 359, 0.49, 0.058, 0.004, 0.005, 0.46);
        this.note('noise', 2100, 650, 0.12, 0.15);
        return;
      case 'ice_shatter':
        this.note('noise', 8100, 2400, 0.16, 0.47);
        for (let i = 0; i < 6; i++) {
          const hz = 1480 + 317 * i + 51 * i * i;
          this.note('sine', hz, hz * 0.964, 0.43 - 0.032 * i, 0.127, 0.019 * i, 0.002);
        }
        return;
    }
    const id = event.soundId || event.theme,
      k = themes.includes(id) ? themes.indexOf(id) : index;
    let key = 0;
    const sound = String(id), player = String(event.playerId);
    for (let i = 0; i < sound.length; i++) key = (key * 31 + sound.charCodeAt(i)) % 7;
    for (let i = 0; i < player.length; i++) key = (key * 31 + player.charCodeAt(i)) % 7;
    const f = soundRoots[k] * 2 ** (key / 12);
    const hit = stage === 'impact';
    if (hit && event.success === false) {
      for (let i = 0; i < clang.length; i++) {
        const ratio = clang[i];
        this.note('sine', 420 * ratio, 397 * ratio, 0.54, 0.19);
      }
      this.note('triangle', 330, 42, 0.62, 0.29, 0.065);
      this.note('noise', 2700, 170, 0.22, 0.31);
      return;
    }
    if (hit) {
      this.note('sine', 155, 31, 0.52, 0.65);
      this.note('noise', 3900, 120, 0.31, 0.47);
    } else if (stage === 'cutin') {
      this.note('noise', 180, 4800, 0.38, 0.31);
      this.note('triangle', 164, 43, 0.19, 0.36, 0.28);
      return;
    } else if (stage === 'land') {
      if (event.success !== false) this.note('noise', 1200, 420, 0.33, 0.22);
      return;
    }
    const v = hit ? 0.26 : 0.13,
      d = stage === 'omen' ? 0.93 : 0.46;
    if (k === 0) {
      for (let i = 0; i < 6; i++)
        this.note(i % 2 ? 'noise' : 'sawtooth', f * (3 + i), f * 0.47, 0.075, v, i * d * 0.11);
    } else if (k === 1) {
      for (let i = 0; i < chime.length; i++) {
        const r = chime[i];
        this.note('sine', f * r, f * r * 1.01, d, v, r * 0.04);
      }
    } else if (k === 2) {
      this.note('noise', 220, 3800, d, v * 3);
      this.note('sawtooth', f * 0.5, f * 2, d, v);
    } else if (k === 3) {
      for (let i = 0; i < 3; i++) this.note('triangle', f * 2.7, f * 0.55, 0.46, v * 2, i * 0.105);
    } else if (k === 4) {
      for (let i = 0; i < buzz.length; i++) {
        const r = buzz[i];
        this.note('square', f * r * 1.15, f * r, d * 0.59, v * 0.52);
      }
      this.note('noise', 900, 70, 0.29, v);
    } else {
      for (let i = 0; i < chord.length; i++) {
        const pitch = f * 2 ** (chord[i] / 12);
        this.note('triangle', pitch, pitch, 0.55, v, i * (hit ? 0.025 : 0.104));
      }
    }
  }

  stop() {
    if (!this.bus) return;
    const t = this.ctx.currentTime,
      bus = this.bus;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(0, t);
    bus.disconnect();
    for (const src of this.sources) {
      src.stop(t);
      src.disconnect();
    }
    this.sources.clear();
    this.bus = null;
  }

  dispose() {
    this.stop();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

// Distance fields in the local plane keep every emblem crisp from any angle.
function printPlane(burst) {
  const material = new T.ShaderMaterial({
    uniforms: {
      uPrimary: { value: new T.Color() },
      uAccent: { value: new T.Color() },
      uInk: { value: new T.Color(ink) },
      uPaper: { value: new T.Color(paper) },
      uKind: { value: 0 },
      uTime: { value: 0 },
      uBurst: { value: burst },
    },
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform float uKind,uTime;
      uniform vec3 uPrimary,uAccent,uInk,uPaper;
      uniform bool uBurst;
      void main(){
        vec2 p=coord;
        float a=atan(p.y,p.x)+uTime*.42;
        float r=length(p);
        float d=abs(r-.84)-.025;
        float line=abs(r-.66)-.013;
        if(uBurst){
          float ray=pow(.5+.5*cos(17.*a+sin(a*9.)),5.);
          d=r-.34-ray*(.43+.21*cos(5.*a));
          line=r-.16-.38*ray;
        }else if(uKind<.5){
          float bolt=fract(a*1.27324+.5)-.5;
          line=min(line,abs(bolt-.13*sign(r-.54)+r*.29)-.051);
        }else if(uKind<1.5){
          float flake=abs(sin(3.*a))*r;
          line=min(line,min(flake,abs(flake-abs(r-.5)*1.4))-.024);
        }else if(uKind<2.5){
          float tongue=.52+.3*pow(.5+.5*sin(a*9.-r*8.+uTime*4.),2.);
          line=min(line,abs(r-tongue)-.07);
        }else if(uKind<3.5){
          float rock=r+.076*abs(sin(5.*a))+.034*cos(13.*a);
          line=min(abs(fract(rock*4.)-.5)-.1,abs(sin(a*4.+rock))-.055);
        }else if(uKind<4.5){
          vec2 g=abs(fract(3.*p+.5)-.5);
          line=min(line,min(min(g.x,g.y)-.032,abs(sin(a-uTime*2.))-.059));
        }else{
          float ticks=abs(fract(a*3.81972)-.5)-.11;
          line=min(abs(r-.71)-.028,max(ticks,abs(r-.5)-.12));
          if(cos(a*12.)>.84) line=min(line,abs(r-.81)-.105);
        }
        if(!uBurst && (r>.96 || r<.19)) discard;
        if(min(d,line)>.018) discard;
        vec3 c=d<0.?uPrimary:uInk;
        if(line<0.) c=mix(uAccent,uPaper,step(.4,sin(a*7.+r*4.)));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(new T.PlaneGeometry(2, 2), material);
}

const segments = 28;
function ribbonGeometry() {
  const g = new T.BufferGeometry(),
    idx = [],
    uv = [];
  for (let i = 0; i <= segments; i++) {
    uv.push(i / segments, 0, i / segments, 1);
    const k = i * 2;
    if (i) idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
  }
  g.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array((segments + 1) * 6), 3).setUsage(T.DynamicDrawUsage)
  );
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const basic = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide });
const batch = (geometry, count) => {
  const m = new T.InstancedMesh(geometry, basic(0xffffff), count);
  m.setColorAt(0, new T.Color());
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return m;
};

function place(mesh, stamp, i, color) {
  stamp.updateMatrix();
  mesh.setMatrixAt(i, stamp.matrix);
  mesh.setColorAt(i, color);
}

function flush(mesh, count) {
  mesh.visible = count > 0;
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
}

class ElementalEffects {
  constructor(scene) {
    this.sigil = printPlane(false);
    this.sigil.rotation.x = -PI / 2;
    this.burst = printPlane(true);
    this.shards = batch(new T.OctahedronGeometry(1), 64);
    this.bars = batch(new T.BoxGeometry(), 128);
    this.bolts = batch(new T.CylinderGeometry(0.65, 1, 1, 4), 66);
    this.ring = new T.Mesh(new T.RingGeometry(0.925, 1, 64), basic(paper));
    this.ribbon = new T.Mesh(ribbonGeometry(), basic(paper));
    this.all = [this.sigil, this.shards, this.bars, this.ribbon, this.bolts, this.ring, this.burst];
    for (const m of this.all) {
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
    }
    this.stamp = new T.Object3D();
    this.a = new V();
    this.b = new V();
    this.delta = new V();
    this.side = new V();
    this.history = Array.from({ length: segments + 1 }, () => new V());
    this.palette = Array.from({ length: 4 }, () => new T.Color());
    this.red = new T.Color(red);
    this.paper = new T.Color(paper);
  }

  configure(event, k, camel) {
    const defaults = camel ? desertPalette : [defaultColors[k], paper, 0xffd34d, ink];
    this.palette.forEach((c, i) => c.set(event.palette?.[i] ?? defaults[i]));
    for (const plane of [this.sigil, this.burst]) {
      const u = plane.material.uniforms;
      u.uKind.value = k;
      u.uPrimary.value.copy(this.palette[0]);
      u.uAccent.value.copy(this.palette[1]);
      u.uInk.value.copy(this.palette[3]);
    }
    this.ribbon.material.color.copy(this.palette[k === 2 ? 2 : 0]);
    this.samples = 0;
  }

  hide() {
    for (let i = 0; i < this.all.length; i++) this.all[i].visible = false;
  }

  trail(ball, camera, width, frozen) {
    const { history: h, ribbon: m, delta, side } = this;
    if (!frozen || !this.samples) {
      for (let i = segments; i > 0; i--) h[i].copy(h[i - 1]);
      h[0].copy(ball);
      this.samples = min(segments + 1, this.samples + 1);
    }
    const p = m.geometry.attributes.position;
    for (let i = 0; i < this.samples; i++) {
      const q = h[i],
        a = h[max(0, i - 1)],
        b = h[min(this.samples - 1, i + 1)];
      side.subVectors(q, camera.position).cross(delta.subVectors(b, a)).normalize();
      side.multiplyScalar(width * (1 - i / this.samples));
      p.setXYZ(i * 2, q.x + side.x, q.y + side.y, q.z + side.z);
      p.setXYZ(i * 2 + 1, q.x - side.x, q.y - side.y, q.z - side.z);
    }
    m.geometry.setDrawRange(0, 6 * (this.samples - 1));
    p.needsUpdate = true;
    m.visible = this.samples > 1;
  }

  particles(center, k, time, strength) {
    const { shards: m, stamp: s, palette: c } = this;
    for (let i = 0; i < 64; i++) {
      const u = (i * 0.618 + time * (0.5 + 0.09 * (i % 5))) % 1;
      const a = i * 2.4 + time * (k === 2 ? 2.6 : 0.54),
        r = (0.4 + (i % 9) * 0.13) * strength;
      const h = u * (1 + (i % 6) * 0.23) * strength;
      s.position.set(center.x + cos(a) * r, center.y + h, center.z + sin(a) * r);
      const size = (0.018 + 0.035 * sin(PI * u)) * strength;
      s.scale.set(size, size * particleLengths[k], size * 0.55);
      s.rotation.set(0.22 * sin(a), a, k === 2 ? 0.55 : 0.27 * cos(i + time));
      place(m, s, i, i % 5 ? c[i % 3] : this.paper);
    }
    flush(m, 64);
  }

  accents(d, p) {
    const { bars: m, bolts, stamp: s, palette: c, a, b, delta } = this;
    const { k, heroPos: h, forward: f, right: r, rim, elapsed: t, ball, point, hitAge } = d;
    const center = hitAge >= 0 ? point : h;
    let count = 0,
      n = 0;
    if (k === 0) {
      for (let i = 0; i < 6; i++) {
        const az = (i * PI) / 3 + t * 0.67;
        a.copy(ball.position);
        for (let j = 1; j <= 10; j++) {
          const u = j * 0.1,
            jitter = 0.14 * sin(i * 14 + j * 58 + Math.floor(t * 19));
          b.copy(ball.position);
          b.x += cos(az) * u * 2.2 + sin(az) * jitter;
          b.z += sin(az) * u * 2.2 - cos(az) * jitter;
          b.y += u * (i % 2 ? 1.5 : -1.1) + jitter;
          s.position.lerpVectors(a, b, 0.5);
          delta.subVectors(b, a);
          s.scale.set(0.022, delta.length() + 0.018, 0.022);
          s.quaternion.setFromUnitVectors(up, delta.normalize());
          place(bolts, s, n++, i % 2 ? c[0] : this.paper);
          a.copy(b);
        }
      }
    } else if (k === 1) {
      // Broken ice crosshair tracks the basket through the entire shot.
      for (let i = 0; i < 40; i++) {
        const angle = (i * PI) / 20 + t * 0.63;
        along(s.position, rim, f, -0.16, r, 0.76 * cos(angle), 0.76 * sin(angle));
        s.rotation.set(0, d.yaw, angle, 'YXZ');
        s.scale.set(i % 10 ? 0.055 : 0.52, 0.028, 0.04);
        place(m, s, count++, i % 5 ? c[0] : this.paper);
      }
    } else if (k === 2) {
      for (let i = 0; i < 18; i++) {
        const u = i / 18;
        along(
          s.position,
          ball.position,
          f,
          -1.33 * u,
          r,
          0.14 * sin(13 * u + 9 * t),
          -0.62 * u + 0.3 * u * sin(i + t * 11)
        );
        s.rotation.set(0.85, d.yaw, 0.32 * sin(i + t), 'YXZ');
        s.scale.set(0.064, 0.43 * (1 - u), 0.067);
        place(m, s, count++, i % 2 ? c[2] : c[0]);
      }
    } else if (k === 3) {
      for (let i = 0; i < 22; i++) {
        const angle = i * 2.4,
          radius = 0.91 + (i % 5) * 0.23 + smoothstep(p, 0.1, 0.65) * 0.53;
        const rise = (0.28 + (i % 4) * 0.18) * arc(p, 0.015, 0.98);
        s.position.set(h.x + cos(angle) * radius, d.floor + rise * 0.35, h.z + sin(angle) * radius);
        s.rotation.set(0.24 * sin(i), angle, 0.37 * cos(i));
        s.scale.set(0.38, rise + 0.05, 0.31);
        place(m, s, count++, i % 3 ? c[3] : c[0]);
      }
    } else if (k === 4) {
      for (let j = -6; j <= 6; j++) {
        along(s.position, center, f, 0.45, r, j * 0.29);
        s.position.y = d.floor + 1.85;
        s.rotation.set(0, d.yaw, 0);
        s.scale.set(0.026, 3.5, 0.034);
        place(m, s, count++, j % 3 ? c[0] : this.paper);
        along(s.position, center, f, 0.45, r, 0);
        s.position.y = d.floor + 1.85 + j * 0.29;
        s.scale.set(3.5, 0.026, 0.034);
        place(m, s, count++, j % 3 ? c[0] : c[1]);
      }
    } else {
      // Rhythm accents for non-signature playmakers.
      for (let i = 0; i < 24; i++) {
        const beat = 0.15 + 0.53 * max(0, cos(i * 0.59 - t * 9)) ** 3;
        along(s.position, h, f, (i - 11.5) * 0.16, r, 1.08, 0.08 + beat / 2);
        s.rotation.set(0, d.yaw, 0);
        s.scale.set(0.062, beat, 0.083);
        place(m, s, count++, c[i % 3]);
      }
    }
    flush(m, count);
    flush(bolts, n);
  }

  render(d, p) {
    const { sigil, burst, ring, palette: c } = this;
    const { stage, k, elapsed, heroPos, point, camera, hitAge, miss } = d;
    const play = stage === 'climax';
    this.hide();
    if (!(play && (d.camel || d.signature))) {
      sigil.visible = true;
      sigil.position.copy(heroPos);
      sigil.position.y = d.floor + 0.034;
      sigil.scale.setScalar(
        (stage === 'omen' ? 0.34 + 1.35 * smoothstep(p, 0, 0.86) : 1.69) + 0.081 * sin(7 * elapsed)
      );
      sigil.material.uniforms.uTime.value = elapsed;
      this.particles(sigil.position, k, elapsed, sigil.scale.x * 0.68);
    }
    const rail = !d.guard && d.choreoId === 'shanxi_gravity';
    const customImpact = !miss && (rail || (d.choreoId === 'mabo_spike' && d.guard && !d.steal && !d.boxout) ||
      (d.choreoId === 'bellingham_buzzer' && !d.guard));
    if (play) {
      const trail = d.camel ? p >= 0.44 && p < 0.73 :
        !d.signature || d.choreoId === 'tailin_oscar' || (!rail && p >= (d.deep ? BUZZER_RELEASE : 0.53));
      if (trail) this.trail(d.ball.position, camera, d.camel ? 0.156 : k === 2 ? 0.146 : 0.075, d.frozen);
      if (!d.camel && !d.signature) this.accents(d, p);
    }
    if (play && !customImpact && hitAge >= 0 && hitAge < 0.32) {
      burst.position.copy(point).addScaledVector(this.a.subVectors(point, camera.position).normalize(), 0.33);
      burst.quaternion.copy(camera.quaternion);
      burst.visible = true;
      burst.material.uniforms.uTime.value = elapsed;
      burst.material.uniforms.uPrimary.value.copy(miss && !d.camel ? this.red : c[0]);
      burst.scale.setScalar((1.36 + hitAge * 3) * (1 - smoothstep(hitAge, 0.12, 0.32)));
    }
    if (!d.camel && !customImpact && ((play && hitAge >= 0 && hitAge < 0.55) || (play && !d.signature && k === 3 && p < 0.42))) {
      const ground = play && hitAge < 0;
      ring.visible = true;
      ring.position.copy(ground ? sigil.position : point);
      if (ground) ring.rotation.set(-PI / 2, 0, 0);
      else ring.quaternion.copy(camera.quaternion);
      ring.scale.setScalar(0.24 + (ground ? p * 6 : hitAge * 4));
      ring.material.color.copy(miss && !ground ? this.red : c[0]);
    }
  }

  dispose() {
    for (const m of this.all) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
      m.dispose?.();
    }
  }
}

function copyPose(dst, src) {
  dst.position.copy(src.position);
  dst.quaternion.copy(src.quaternion);
  dst.fov = src.fov;
}
const cameraPose = () => ({ position: new V(), quaternion: new T.Quaternion(), fov: 46 });
const actorPose = () => ({
  position: new V(), y: 0, action: 'idle_ready', actionTime: 0, yaw: 0, phase: 1,
  moveClip: null, moveTime: 0, armsAim: null, mirror: false, ballHand: 'R',
  elbowStrike: 0, elbowTarget: null, camelRoar: 0, morphTime: 0,
});

function fallPose(pose, clip, t) {
  const end = clip === 'trip' ? 0.82 : clip === 'slip' ? 2.02 : 1.3;
  const start = clip === 'trip' ? 0.06 : clip === 'slip' ? 0.12 : 0.08;
  pose.action = 'screen_hit_stagger';
  pose.armsAim = null;
  pose.moveClip = t < 1 ? clip : 'writhe';
  pose.moveTime = t < 1 ? lerp(start, end, t) : min(1.6, (t - 1) * 1.16);
}
const idle = { cameraControlled: false, ballControlled: false, suppressLiveEffects: false };
const controlled = { cameraControlled: true, ballControlled: true, suppressLiveEffects: true };
const returning = { cameraControlled: true, ballControlled: false, suppressLiveEffects: true };

export class UltimateDirector3D {
  constructor({ scene, camera, arena, pipe, rigs, ball, speedlines }) {
    Object.assign(this, { camera, arena, pipe, rigs, ball, speedlines });
    this.scene = scene;
    this.fx = new ElementalEffects(scene);
    this.desertFX = null;
    this.sigProps = createSignaturePropsStage(scene);
    this.warmed = new WeakMap();
    this.post = { inkMode: 0, inkTone: paper, chromatic: 0 };
    this.phaseState = { phase: null, progress: 0, event: null };
    this.audio = new ArenaSynth();
    this.start = cameraPose();
    this.end = cameraPose();
    this.live = cameraPose();
    this.attacker = actorPose();
    this.defender = actorPose();
    this.bystanderPose = actorPose();
    this.secondFoePose = actorPose();
    this.poses = [this.attacker, this.defender, this.bystanderPose, this.secondFoePose];
    this.startAnchor = new V();
    this.sideline = new V();
    this.contact = new V();
    this.pickup = new V();
    this.dunkSpot = new V();
    this.arms = { L: new V(), R: new V() };
    this.heroPos = this.attacker.position;
    this.origin = new V();
    this.other = new V();
    this.rim = new V();
    this.basketAxis = new V();
    this.leftCut = new V();
    this.rightCut = new V();
    this.forward = new V();
    this.right = new V();
    this.point = new V();
    this.release = new V();
    this.aim = new V();
    this.eye = new V();
    this.focus = new V();
    this.temp = new V();
    this.liveBall = new V();
    this.reach = new V();
    this.carry = new V();
    this.event = null;
    // The renderer reuses the same ten rig slots for substitutions.
    this.occluders = new Uint8Array(rigs.players.length);
  }

  getWarmupMeshes() {
    return this.fx.all;
  }

  ensureDesertFX() {
    return this.desertFX ??= createDesertStageFX(this.scene);
  }

  // Hidden props never enter the render list. Compile their materials against
  // the same output color space as the live scene, without drawing a frame.
  warmProps(meshes, head) {
    const { renderer, enabled, composer } = this.pipe;
    if (!renderer?.compile) return;
    const target = enabled ? composer.readBuffer : null;
    if (this.warmed.get(meshes) === target && (!head || this.warmed.get(head) === target)) return;
    const previous = renderer.getRenderTarget();
    if (previous !== target) renderer.setRenderTarget(target);
    try {
      for (const mesh of meshes) renderer.compile(mesh, this.camera, this.scene);
      if (head) renderer.compile(head, this.camera, this.scene);
      this.warmed.set(meshes, target);
      if (head) this.warmed.set(head, target);
    } finally {
      if (previous !== target) renderer.setRenderTarget(previous);
    }
  }

  hideAllEffects() {
    this.fx.hide();
    this.desertFX?.hide();
    this.sigProps.hideAll();
    return true;
  }

  releaseLazyProps() {
    if (this.event) this.skip();
    this.desertFX?.hide();
    this.desertFX?.dispose();
    this.desertFX = null;
    this.sigProps.dispose();
    for (const player of this.rigs.players) player.disposeMorphs?.();
  }

  setPost(inkMode, tone, chromatic) {
    this.post.inkMode = inkMode;
    this.post.inkTone = tone;
    this.post.chromatic = chromatic;
    this.pipe.setCinemaPost(this.post);
  }

  report(progress) {
    this.phaseState.phase = this.stage;
    this.phaseState.event = this.event;
    this.phaseState.progress = progress;
    this.notify?.(this.phaseState);
  }

  isActive() {
    return !!this.event;
  }
  getTimeScale() {
    if (!this.event || this.stage === 'land') return 1;
    if (this.stage === 'omen') return 0.18;
    if (this.stage === 'cutin') return 0.04;
    return this.frozen ? 0 : 0.35;
  }
  setSoundMuted(muted) {
    this.audio.muted = !!muted;
    if (muted) this.audio.stop();
  }

  subscribe(listener) {
    const previous = this.notify;
    this.notify = (state) => {
      previous?.(state);
      listener(state);
    };
    listener({ phase: this.stage, progress: this.age / this.durations[this.index], event: this.event });
  }

  trigger(event, v, onPhaseChange) {
    this.skip();
    if (!event || !v) return false;
    const players = this.rigs.players;
    this.hero = players.find((p) => String(p.playerId) === String(event.playerId));
    if (!this.hero) {
      onPhaseChange?.({ phase: 'done', progress: 1, event, skipped: true });
      return false;
    }
    this.target =
      players.find((p) => p !== this.hero && String(p.playerId) === String(event.targetId)) ||
      players.find((p) => p.side !== this.hero.side);
    this.event = event;
    const requested = canonical(event.choreoId);
    const playerRoute = flagshipRoutes.get(event.playerId);
    const skill = routes.get(requested) ?? byPlayer.get(event.playerId) ?? routes.get(canonical(event.archetype));
    const arch = canonical(String(event.archetype || skill?.archetype || '').toLowerCase());
    const explicit = signatureIds.has(requested) || requested === 'desert_camel' ? requested :
      signatureIds.has(arch) || arch === 'desert_camel' ? arch : null;
    this.choreoId = explicit ?? playerRoute ?? canonical(skill?.choreoId) ?? arch;
    this.camel = this.choreoId === 'desert_camel';
    this.signature = signatureIds.has(this.choreoId);
    this.bystander = this.secondFoe = null;
    if (this.camel || this.choreoId === 'messi_phantom') {
      let near = Infinity;
      for (const player of players) {
        if (player.side === this.hero.side || player === this.target) continue;
        const distance = player.root.position.distanceToSquared(this.target?.root.position ?? this.hero.root.position);
        if (distance >= near) continue;
        near = distance;
        if (this.camel) this.bystander = player;
        else this.secondFoe = player;
      }
    }
    this.notify = onPhaseChange;
    this.audio.stop();
    this.durations = stages.map((s, i) => {
      const t = Number(event.durations?.[s + 'Sec']);
      return Number.isFinite(t) && t >= 0 ? max(0.001, t) : (this.camel ? desertSeconds : seconds)[i];
    });
    const tag = event.outcomeTag;
    // A coach can activate an offensive star on defense (and vice versa).
    // The resolved play determines ball ownership and the basket to use.
    this.boxout = !this.camel && (tag === 'boxout' || tag === 'contested');
    this.guard = !this.camel && (
      this.boxout ||
      ['steal', 'escape', 'block', 'beaten'].includes(tag) ||
      ((event.kind === 'guard' || (!event.kind && (skill?.kind === 'guard' || this.choreoId === 'mabo_spike'))) &&
        !['made', 'miss'].includes(tag)));
    this.steal = this.guard && (tag === 'steal' || tag === 'escape' || arch.includes('steal'));
    this.miss = event.success === false || tag === 'camel_miss' ||
      (event.success == null && (tag === 'miss' || tag === 'beaten' || tag === 'escape' || tag === 'contested'));
    if (this.guard) this.secondFoe = null;
    const k = themes.indexOf(event.theme || skill?.theme);
    this.k =
      k >= 0
        ? k
        : this.guard
          ? 4
          : /three|stepback|sg/.test(arch)
            ? 1
            : /dunk|tomahawk|sf/.test(arch)
              ? 2
              : /putback|quake|pf/.test(arch)
                ? 3
                : /symphony/.test(arch)
                  ? 5
                  : 0;
    this.deep = !this.guard && (this.signature
      ? this.choreoId === 'bellingham_buzzer' || this.choreoId === 'shanxi_gravity'
      : this.k === 1 || /three|stepback/.test(arch));
    this.putback = !this.guard && !this.signature && this.k === 3;
    this.dunk = this.putback || (!this.signature && this.k === 2) ||
      (!this.guard && this.k === 4 && (!this.signature || this.choreoId === 'mabo_spike'));
    this.iso = arch.includes('iso');
    this.floor = v.floorY;
    this.venueId = v.id;
    const attacking = (event.side || this.hero.side) === 'away' ? -1 : 1;
    const sign = this.camel ? (event.camelRimSign ?? attacking) : attacking * (this.guard ? -1 : 1);
    getVenueRimWorld(v, sign, this.rim);
    this.basketAxis.set(v.alongX ? sign : 0, 0, v.alongX ? 0 : -sign);
    this.boardYaw = Math.atan2(-this.basketAxis.x, -this.basketAxis.z);
    const locate = (out, pos, p) => {
      if (pos) world(v, pos.x ?? pos[0], 0, pos.z ?? pos[2], out);
      else out.copy(p?.root.position || this.rim);
      out.y = v.floorY;
    };
    locate(this.origin, event.worldOrigin, this.hero);
    locate(this.other, event.targetPos, this.target);
    if (this.camel || (this.choreoId === 'shanxi_gravity' && !this.guard)) {
      // Keep the runway on the long axis, even on the narrower north/south courts.
      const depth = this.camel ? clamp(Math.hypot(this.rim.x - this.origin.x, this.rim.z - this.origin.z), 7.5, 15.5)
        : v.length * 0.5 - 2.55;
      this.origin.copy(this.rim);
      this.origin.y = this.floor;
      if (v.alongX) this.origin.x -= depth * sign;
      else this.origin.z += depth * sign;
    }
    if (this.deep && this.choreoId === 'bellingham_buzzer' && this.origin.distanceToSquared(this.rim) < 45) {
      this.origin.copy(this.rim).addScaledVector(this.basketAxis, -6.45);
      this.origin.y = this.floor;
    }
    if (!this.guard && (this.choreoId === 'messi_phantom' ||
      this.choreoId === 'yanfei_shatter' || this.choreoId === 'haoxuan_metronome')) {
      // Leave space for both plants and the trailing props on a sideline catch.
      const margin = v.width * 0.5 - 2.12;
      if (v.alongX) this.origin.z = clamp(this.origin.z, v.cz - margin, v.cz + margin);
      else this.origin.x = clamp(this.origin.x, v.cx - margin, v.cx + margin);
    }
    this.startAnchor.copy(this.origin);
    const f = this.forward.subVectors(this.rim, this.origin);
    f.y = 0;
    if (f.lengthSq() < 0.01) f.set(v.alongX ? sign : 0, 0, v.alongX ? 0 : -sign);
    f.normalize();
    this.right.crossVectors(up, f);
    this.yaw = Math.atan2(f.x, f.z);
    if (this.signature && !this.guard && !this.deep) {
      // Leave room for the two cuts even if the trigger arrived at the rim.
      if (Math.hypot(this.origin.x - this.rim.x, this.origin.z - this.rim.z) < 4.2) {
        f.set(v.alongX ? sign : 0, 0, v.alongX ? 0 : -sign);
        this.right.crossVectors(up, f);
        this.yaw = Math.atan2(f.x, f.z);
        this.origin.copy(this.rim).addScaledVector(f, -5.1);
        this.origin.y = this.floor;
      }
      along(this.contact, this.origin, f, 0.89, this.right, -0.45);
      if (this.choreoId === 'messi_phantom') {
        this.euroStep(this.leftCut, LEFT_CUT);
        this.euroStep(this.rightCut, RIGHT_CUT);
      }
    }
    if (this.camel) {
      this.ensureDesertFX();
      along(this.other, this.origin, f, 2.36, this.right, -0.51);
      along(this.contact, this.origin, f, 1.28, this.right, -0.42, 1.43);
      along(this.pickup, this.origin, f, 1.49, this.right, -0.19);
      along(this.dunkSpot, this.rim, f, -0.41, this.right, 0.13);
      this.dunkSpot.y = this.floor;
      along(this.sideline, this.dunkSpot, f, -1.36, this.right, v.width * 0.5 - 0.88);
      along(this.bystanderPose.position, this.origin, f, 2.65, this.right, 1.31);
      this.bystanderPose.yaw = this.yaw + PI + 0.65;
      this.bystanderPose.lookTarget = this.contact;
      this.hero.setHeadMorph('camel');
      const head = this.hero.headMorph?.group;
      this.hero.setHeadMorph(null);
      this.warmProps(this.desertFX.all, head);
    } else if (this.signature) {
      const fx = this.sigProps.prepare(this.choreoId);
      this.warmProps(fx.meshes);
      if (this.choreoId === 'messi_phantom' && this.secondFoe) {
        this.secondFoePose.position.copy(this.secondFoe.root.position);
        this.secondFoePose.yaw = this.yaw + PI;
        this.secondFoePose.lookTarget = this.heroPos;
      }
    }
    this.playProgress = 0;
    this.scored = this.stomped = this.snapped = this.buzzed = this.cracked = false;
    this.lastTick = this.shotProgress = -1;
    this.elapsed = this.age = this.index = 0;
    this.frozen = this.struck = this.slammed = false;
    this.hitAge = -1;
    this.hold = min(this.camel ? 0.065 : 0.13, this.durations[2] * 0.18);
    this.beat = (this.durations[2] - this.hold) * (this.camel ? 0.27 : 0.72);
    this.fx.configure(event, this.k, this.camel);
    copyPose(this.start, this.camera);
    copyPose(this.live, this.camera);
    this.liveBall.copy(this.ball.position);
    this.attacker.position.copy(this.origin);
    this.defender.position.copy(this.other);
    for (const pose of this.poses) {
      pose.moveClip = pose.armsAim = pose.elbowTarget = null;
      pose.mirror = false;
      pose.action = 'idle_ready';
      pose.ballHand = 'R';
      pose.y = pose.moveTime = pose.elbowStrike = pose.camelRoar = pose.morphTime = 0;
    }
    this.enter('omen');
    return true;
  }

  // A broadcast camera sees all ten athletes. A tracking camera may pass
  // through a third player. Cut away only that foreground body, with a small
  // margin on re-entry so silhouettes do not flicker at the frame edge.
  clearSightline() {
    const eye = this.camera.position,
      center = this.focus;
    const dx = center.x - eye.x,
      dz = center.z - eye.z,
      lengthSq = max(0.001, dx * dx + dz * dz);
    const players = this.rigs.players;
    for (let i = 0; i < players.length; i++) {
      const player = players[i];
      if (player === this.hero || player === this.target || player === this.bystander || player === this.secondFoe) continue;
      const hidden = this.occluders[i] === 1;
      if (!player.root.visible && !hidden) continue;
      const pos = player.root.position,
        x = pos.x - eye.x,
        z = pos.z - eye.z;
      const t = (x * dx + z * dz) / lengthSq;
      const blocked =
        t > -0.08 &&
        t < 0.99 &&
        eye.y + t * (center.y - eye.y) < pos.y + 2.4 &&
        (x - dx * t) ** 2 + (z - dz * t) ** 2 < (hidden ? 1.22 : 0.89);
      if (blocked === hidden) continue;
      player.root.visible = !blocked;
      this.occluders[i] = blocked ? 1 : 0;
    }
  }

  releasePoses() {
    this.hideAllEffects();
    const players = this.rigs.players;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (this.occluders[i]) {
        p.root.visible = true;
        this.occluders[i] = 0;
      }
      p.setHeadMorph(null);
      if (p.silhouette) p.setSilhouette(false);
      if (p.cinema) p.setCinemaPose(null);
    }
  }

  enter(stage) {
    this.stage = stage;
    this.frozen = false;
    if (stage === 'climax') {
      for (const p of this.rigs.players) if (p.side !== this.hero.side) p.setSilhouette(true, this.fx.palette[0]);
    }
    if (stage === 'land') {
      copyPose(this.end, this.camera);
      this.releasePoses();
      if (!this.miss && !this.guard && !this.scored) this.arena.triggerNetSwish(this.rim, 1.5);
      this.ball.position.copy(this.liveBall);
      this.pipe.setCinemaPost();
    }
    this.audio.play(this.camel && stage === 'climax' ? 'camel_transform' : stage, this.event, this.k);
    this.report(0);
  }

  finish(skipped) {
    const event = this.event,
      notify = this.notify;
    this.releasePoses();
    if (skipped) this.audio.stop();
    if (!event) return;
    this.event = this.notify = null;
    this.stage = null;
    this.frozen = false;
    this.phaseState.event = null;
    this.speedlines.update(2);
    this.pipe.setCinemaPost();
    if (skipped) {
      this.arena.triggerNetSwish(this.rim, 0);
    }
    copyPose(this.camera, this.live);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.ball.position.copy(this.liveBall);
    this.hero = this.target = this.bystander = this.secondFoe = null;
    notify?.({ phase: 'done', progress: 1, skipped, event });
  }

  skip() {
    this.finish(true);
  }
  dispose() {
    this.skip();
    this.fx.dispose();
    this.releaseLazyProps();
    this.audio.dispose();
  }

  windup(p) {
    const a = this.attacker,
      b = this.defender,
      cut = this.stage === 'cutin';
    a.yaw = this.yaw + (this.guard ? PI : 0) + 0.16 * sin(this.elapsed * 3);
    a.lookTarget = this.guard ? this.other : this.rim;
    a.action = this.guard ? 'defensive_slide' : this.putback ? 'rebound_boxout' : 'dribble_drive';
    a.actionTime = this.elapsed * 0.32;
    a.phase = 0.68 + 0.3 * cos(this.elapsed * 5);
    a.twoHand = this.putback;
    b.yaw = this.yaw + (this.guard ? 0 : PI);
    b.action = this.guard ? 'dribble_drive' : 'defensive_slide';
    b.actionTime = a.actionTime;
    b.lookTarget = this.origin;
    b.phase = a.phase;
    const origin = this.guard ? this.other : this.origin;
    if (this.camel) {
      a.action = 'idle_ready';
      a.lookTarget = this.other;
      b.action = 'dribble_drive';
      along(this.ball.position, this.other, this.forward, -0.32, this.right, 0.31, 0.14 + 0.98 * b.phase);
    } else if (this.boxout) {
      a.action = b.action = 'rebound_boxout';
      this.ball.position.copy(this.rim);
    } else along(this.ball.position, origin, this.forward, 0.39, this.right, -0.36, 0.18 + 0.96 * a.phase);
    if (cut && !this.slammed && p >= 0.29) {
      this.slammed = true;
      this.speedlines.life = 0.61;
    }
    this.setPost(cut && p >= 0.29 && p < 0.34 ? 1 : 0, paper, cut ? 0.24 : 0.08);
  }

  playCamel(p) {
    const { attacker: a, defender: b, bystanderPose: witness, startAnchor: start, forward: f,
      right: r, heroPos: h, contact, rim, floor, yaw, pickup, dunkSpot, sideline } = this;
    const ball = this.ball.position, t = p * (this.durations[2] - this.hold);
    const pop = smoothstep(p, 0, 0.12);
    this.hero.setHeadMorph('camel', 0.76 + 0.24 * pop + 0.28 * sin(pop * PI));
    a.morphTime = t;
    a.yaw = yaw;
    a.y = 0;
    a.moveClip = a.armsAim = null;
    a.actionTime = b.actionTime = t;
    a.lookTarget = p < 0.42 ? b.position : rim;
    a.elbowTarget = contact;
    a.elbowStrike = smoothstep(p, 0.207, 0.27) * (1 - smoothstep(p, 0.27, 0.345));
    a.phase = abs(cos(PI * (p - 0.44) * 16));
    b.phase = abs(cos(PI * (0.27 - p) * 9));
    b.action = 'dribble_drive';
    b.yaw = yaw + PI;
    b.lookTarget = h;
    b.moveClip = null;
    b.position.copy(this.other).addScaledVector(f, -0.89 * smoothstep(p, 0, 0.27));
    this.point.copy(contact);
    witness.actionTime = t;
    if (p >= 0.27) {
      const launch = 1 - (1 - clamp((p - 0.27) / 0.19, 0, 1)) ** 3;
      b.position.addScaledVector(f, launch * 1.9).addScaledVector(r, -launch * 1.73);
      b.yaw = yaw - 0.74;
      b.y = 0.29 * arc(p, 0.27, 0.354);
      fallPose(b, 'flop', (p - 0.27) / 0.193);
      witness.moveClip = p < 0.53 ? 'appeal' : 'headhands';
      witness.moveTime = p < 0.53 ? (p - 0.27) * 4.82 : (p - 0.53) * 5.2;
    } else b.y = 0;

    if (p < 0.44) {
      const lunge = smoothstep(p, 0.18, 0.27), gather = smoothstep(p, 0.32, 0.44);
      along(h, start, f, 0.96 * lunge, r, -0.085 * lunge);
      h.lerp(pickup, gather);
      a.action = p < 0.18 ? 'idle_ready' : p < 0.345 ? 'sprint' : 'dribble_drive';
      a.yaw += 0.27 * arc(p, 0.17, 0.24) - 0.32 * a.elbowStrike;
      if (p < 0.18) {
        const flex = arc(p, 0, 0.18);
        along(this.arms.L, h, f, 0.29, r, 0.41 + flex * 0.11, 1.11 + flex * 0.37);
        along(this.arms.R, h, f, 0.29, r, -0.41 - flex * 0.11, 1.11 + flex * 0.37);
        a.armsAim = this.arms;
      }
      if (p < 0.27) along(ball, b.position, f, -0.32, r, 0.31, 0.14 + 0.98 * b.phase);
      else {
        const u = (p - 0.27) / 0.17;
        along(ball, start, f, 1.15 + 0.68 * u, r, -0.2 - 0.33 * u,
          0.125 + abs(cos(u * PI)) * (0.99 - 0.09 * u));
        if (p > 0.355) a.armsAim = ball;
      }
    } else if (p < 0.745) {
      const drive = clamp((p - 0.44) / 0.28, 0, 1);
      const gather = smoothstep(p, 0.586, 0.684);
      h.lerpVectors(pickup, dunkSpot, drive * (1.24 - 0.24 * drive));
      a.action = p < 0.59 ? 'dribble_drive' : 'dunk';
      a.actionTime = p < 0.59 ? t : (p - 0.59) * 3.61;
      a.y = max(0.86, 3.14 - 1.91 * this.hero.root.scale.y) *
        (p <= 0.72 ? smoothstep(p, 0.611, 0.72) : 1 - smoothstep(p, 0.72, 0.778));
      if (p < 0.72) {
        along(ball, h, f, 0.34 - 0.45 * arc(p, 0.61, 0.699), r, -0.34 + 0.17 * gather,
          lerp(0.125 + 0.9 * a.phase, 1.98 * this.hero.root.scale.y, gather) + a.y);
        this.release.copy(rim);
        this.release.y += 0.112;
        if (this.miss) this.release.addScaledVector(f, -0.21);
        ball.lerp(this.release, smoothstep(p, 0.675, 0.72));
        if (p >= 0.59) a.armsAim = ball;
      } else a.armsAim = rim;
    } else {
      const run = smoothstep(p, 0.745, 0.8);
      h.lerpVectors(dunkSpot, sideline, run);
      a.y = max(0.86, 3.14 - 1.91 * this.hero.root.scale.y) * (1 - smoothstep(p, 0.72, 0.778));
      a.action = p < 0.8 ? 'sprint' : 'idle_ready';
      a.yaw = yaw + PI / 2 + 0.21;
      a.lookTarget = this.eye;
      if (p >= 0.8) {
        a.moveClip = this.miss ? 'headhands' : 'siu';
        // The clip supplies the turn. Its .80 s plant faces local +Z.
        a.moveTime = this.miss ? (p - 0.8) * 8.6 :
          p < SIU_STOMP ? 0.06 + ((p - 0.8) / 0.085) * 0.74 :
            0.8 + ((p - SIU_STOMP) / 0.115) * 0.85;
        a.yaw = yaw - PI / 2 - 0.28;
        a.camelRoar = this.miss || p < SIU_STOMP ? 0 : 1 - 0.42 * smoothstep(p, 0.958, 1);
      }
    }
    if (p >= 0.72) {
      const q = (p - 0.72) / 0.28;
      if (this.miss) along(ball, rim, f, -0.21 - 3.52 * q, r, -1.56 * q, 0.112 + 2.8 * q - 6.66 * q * q);
      else along(ball, rim, f, 0.09 * q, r, -0.22 * q, 0.112 - 10.2 * q * q);
      ball.y = max(floor + 0.125, ball.y);
    }
    const flash = p >= 0.27 && !this.struck;
    if (flash) {
      this.struck = true;
      this.speedlines.life = 0.48;
      this.audio.play('camel_elbow', this.event, this.k);
    }
    if (p >= 0.72 && !this.scored) {
      this.scored = true;
      if (!this.miss) this.arena.triggerNetSwish(rim, 1.6);
      this.audio.play('camel_score', this.event, this.k);
    }
    if (p >= SIU_STOMP && !this.stomped && !this.miss) {
      this.stomped = true;
      this.speedlines.life = 0.31;
      this.audio.play('camel_siuuu', this.event, this.k);
    }
    this.setPost(flash ? 2 : 0, this.fx.palette[2], this.frozen ? 1 : 0.11 + 0.49 * arc(p, 0.44, 0.74));
  }

  // Sample the same two cuts for both the live pose and the frozen doubles.
  euroStep(out, p) {
    const side = -0.93 * smoothstep(p, 0.045, 0.2) + 1.96 * smoothstep(p, LEFT_CUT, 0.362)
      - 1.53 * smoothstep(p, RIGHT_CUT, 0.508) + 0.5 * smoothstep(p, 0.508, 0.68);
    along(this.temp, this.rim, this.forward, -0.62, this.right, 0.16);
    this.temp.y = this.floor;
    out.lerpVectors(this.origin, this.temp, smoothstep(p, 0.13, 0.68)).addScaledVector(this.right, side);
  }

  // Choreography lives in court metres. The timed pause is subtracted from
  // action time so the jump, ball and opponent all stop on the same frame.
  play(p) {
    const {
      attacker: a,
      defender: b,
      origin: o,
      other,
      rim,
      forward: f,
      right: r,
      point,
      release,
      ball,
      heroPos: h,
    } = this;
    const time = p * (this.durations[2] - this.hold),
      after = max(0, p - 0.72),
      q = clamp(after / 0.28, 0, 1);
    const fly = smoothstep(p, 0.18, 0.71);
    const id = this.choreoId;
    const phantom = id === 'messi_phantom', meter = id === 'haoxuan_metronome';
    const shatter = id === 'yanfei_shatter', buzzer = id === 'bellingham_buzzer';
    a.yaw = this.yaw;
    b.yaw = this.yaw + PI;
    a.lookTarget = rim;
    b.lookTarget = h;
    a.actionTime = time;
    b.actionTime = time;
    a.moveClip = b.moveClip = null;
    a.armsAim = b.armsAim = null;
    a.y = b.y = 0;
    a.ballHand = id === 'southpaw_cannon' || id === 'lefty_clean' ? 'L' : 'R';
    a.twoHand = this.putback;
    a.phase = abs(cos(p * PI * 6));
    b.phase = a.phase;
    point.copy(rim).addScaledVector(f, this.miss ? -0.211 : 0);
    point.y += this.miss ? 0.113 : 0.04;
    let dribbleSide = null;
    let releaseAt = 0.63,
      loft = 0.29;
    const height = this.hero.root.scale.y;
    if (this.boxout) {
      // An already released shot stays live. Contest its rebound, never
      // manufacture another basket or swish when the outcome is a box-out.
      a.action = b.action = 'rebound_boxout';
      a.yaw = this.yaw;
      b.yaw = this.yaw;
      along(h, o, f, 0.36 * fly, r, 0.13 * fly);
      along(this.temp, h, f, -0.58, r, 0.21);
      b.position.lerpVectors(other, this.temp, smoothstep(p, 0, 0.45));
      b.position.addScaledVector(f, (this.miss ? 0.34 : -0.68) * fly);
      a.y = 0.4 * arc(p, 0.46, 0.98);
      b.y = (this.miss ? 0.45 : 0.19) * arc(p, 0.47, 0.96);
      along(point, this.miss ? b.position : h, f, 0.23, r, -0.17, 1.8 * height + 0.37);
    } else if (this.guard) {
      a.yaw = this.yaw + PI;
      b.yaw = this.yaw;
      b.lookTarget = rim;
      if (this.steal) {
        point.lerpVectors(o, other, 0.5);
        point.y = this.floor + 0.94;
      } else if (id === 'mabo_spike') {
        along(point, rim, this.basketAxis, -0.19, r, -0.29, 0.15);
      } else {
        along(point, rim, f, -0.53, r, -0.14, -0.05);
      }
      along(this.temp, point, f, 0.34, r, 0.14);
      this.temp.y = this.floor;
      h.lerpVectors(o, this.temp, fly);
      along(this.temp, point, f, -0.49, r, -0.14);
      this.temp.y = this.floor;
      b.position.lerpVectors(other, this.temp, smoothstep(p, 0.03, 0.66));
      const rise = arc(p, 0.455, 0.985);
      a.action = this.steal ? 'defensive_slide' : 'closeout_contest';
      b.action = this.steal ? 'dribble_drive' : 'dunk';
      a.actionTime = max(0, p - 0.38) * 1.36;
      b.actionTime = max(0, p - 0.35) * 1.42;
      a.y = this.steal ? 0 : (id === 'mabo_spike' ? 1.13 : 0.88) * rise;
      b.y = this.steal ? 0 : 0.77 * arc(p, 0.39, 0.98);
      this.reach.copy(point).addScaledVector(r, this.miss ? 0.57 : 0);
      if (p > 0.5 && p < 0.86) a.armsAim = this.reach;
      if (p > 0.44 && p < 0.73) b.armsAim = point;
      a.lookTarget = ball.position;
      releaseAt = 0.59;
      loft = 0.11;
      along(release, point, f, -0.26, r, -0.21, this.steal ? -0.23 : -0.47);
      if (id === 'mabo_spike' && !this.steal && !this.miss && p >= 0.72) {
        const u = smoothstep(p, 0.72, 0.93);
        along(b.position, point, f, -0.49 - 1.74 * u, r, -0.14 - 1.03 * u);
        b.position.y = this.floor;
        b.y = 0.77 * arc(0.72, 0.39, 0.98) * (1 - smoothstep(p, 0.72, 0.86));
        b.yaw = this.yaw + PI + 0.53;
        fallPose(b, 'flop', (p - 0.72) / 0.21);
        this.reach.y -= 0.72 * u;
      }
    } else if (this.deep) {
      const step = smoothstep(p, 0.045, 0.26);
      along(h, o, f, -1.06 * step + 0.24 * smoothstep(p, 0.31, 0.54), r, 0.32 * step);
      a.action = p < 0.17 ? 'crossover' : 'jump_shot';
      a.actionTime = max(0, p - 0.17) * 1.5;
      a.y = 0.61 * arc(p, 0.24, 0.67);
      b.action = 'closeout_contest';
      b.y = 0.28 * arc(p, 0.32, 0.62);
      along(this.temp, o, f, 0.58, r, 0.41);
      b.position.lerpVectors(other, this.temp, smoothstep(p, 0, 0.4));
      if (id === 'shanxi_gravity') {
        // The closeout overshoots the plant and drags the defender across the logo.
        const pull = smoothstep(p, 0.14, 0.39);
        along(this.temp, o, f, 1.96 - 2.65 * pull, r, 0.26 - 1.12 * pull);
        b.position.lerpVectors(other, this.temp, smoothstep(p, 0, 0.16));
        b.y = 0.12 * arc(p, 0.22, 0.38);
        if (p >= 0.205) {
          b.action = 'screen_hit_stagger';
          b.moveClip = 'stumble';
          b.moveTime = min(1.47, (p - 0.205) * 3.47);
          b.yaw += 0.84 * pull;
        }
      } else if (buzzer) {
        a.yaw += PI * (1 - smoothstep(p, 0.015, 0.329));
        if (p >= BUZZER_RELEASE && !this.buzzed) {
          this.buzzed = true;
          this.audio.play('buzzer_horn', this.event, this.k);
        }
      }
      releaseAt = buzzer ? BUZZER_RELEASE : 0.424;
      loft = 1.48 + 0.047 * o.distanceTo(rim);
      this.shotLoft = loft;
      this.shotProgress = (p - releaseAt) / (0.72 - releaseAt);
      along(release, o, f, -0.69, r, 0.21, 1.94 * height + 0.59);
    } else {
      let run = smoothstep(p, this.putback ? 0.31 : 0.13, 0.68);
      let shift = this.k === 5 ? 0.78 * sin(PI * 3.5 * p) * arc(p, 0, 0.78) :
        this.putback ? -0.2 * sin(PI * 4 * p) :
          -0.57 * arc(p, 0.04, 0.32) + 0.68 * arc(p, 0.25, 0.67);
      if (meter) {
        // Two short advances with a hesitation, then accelerate on the fourth tick.
        const beat = Math.floor(p * TEMPO);
        if (beat > this.lastTick && beat <= 5) {
          this.lastTick = beat;
          this.audio.play('metronome_tick', this.event, beat);
        }
        run = 0.105 * smoothstep(p, 0, 0.119) + 0.118 * smoothstep(p, 0.164, 0.25) +
          0.777 * smoothstep(p, 0.353, 0.657);
        shift = 0.65 * sin(PI * TEMPO * p) * arc(p, 0, 0.49) + 0.49 * arc(p, 0.37, 0.66);
        dribbleSide = cos(min(p * TEMPO, 3) * PI);
        a.phase = abs(dribbleSide);
        a.yaw += 0.47 * shift;
      } else if (shatter) {
        run = 0.092 * smoothstep(p, 0, SHATTER_BEAT) + 0.908 * smoothstep(p, SHATTER_BEAT, 0.661);
        shift = -0.72 * smoothstep(p, 0.044, 0.149) + 1.62 * smoothstep(p, 0.162, SHATTER_BEAT)
          - 0.9 * smoothstep(p, 0.317, 0.6);
        a.yaw += 0.54 * shift;
        dribbleSide = -sin((min(p, 0.375) - 0.097) * PI * 9);
        a.phase = abs(dribbleSide);
      }
      if (phantom) this.euroStep(h, p);
      else {
        along(this.temp, rim, f, this.dunk ? -0.4 : -0.62, r, 0.16);
        this.temp.y = this.floor;
        h.lerpVectors(o, this.temp, run).addScaledVector(r, shift);
      }
      const gather = this.dunk ? 0.36 : 0.43;
      a.action =
        p < gather
          ? this.putback
            ? 'rebound_boxout'
            : this.iso
              ? 'post_up'
              : this.dunk
                ? 'dribble_drive'
                : 'crossover'
          : this.dunk
            ? 'dunk'
            : 'jump_shot';
      a.actionTime = p < gather ? time : (p - gather) * 1.39;
      a.ballHand = (p < 0.21 && !this.dunk) || id === 'lefty_clean' || id === 'point_center' ? 'L' : 'R';
      a.y = arc(p, this.dunk ? 0.444 : 0.469, 0.996) * (this.dunk ? max(0.74, 3.12 - height * 1.9) : 0.77);
      if (meter) {
        // Integrate the change of pace so the animation never rewinds on a tick.
        if (p < gather) a.actionTime = (this.durations[2] - this.hold) *
          (0.84 * p - 0.38 * sin(p * PI * TEMPO) / (PI * TEMPO));
      } else if (phantom) {
        dribbleSide = 1 - 2 * smoothstep(p, 0.064, 0.179) + 2 * smoothstep(p, LEFT_CUT, 0.339)
          - 2 * smoothstep(p, RIGHT_CUT, 0.46);
        a.phase = 0.76 * abs(dribbleSide);
        a.y = 0.47 * arc(p, 0.45, 0.91);
        a.yaw += 0.36 * sin(PI * p * 5.7) * (1 - smoothstep(p, 0.46, 0.61));
      }
      if (dribbleSide !== null) a.ballHand = dribbleSide > 0 ? 'L' : 'R';
      if (p > 0.55 && p < 0.805) {
        if (this.putback) {
          this.arms.L.copy(point).addScaledVector(r, 0.16);
          this.arms.R.copy(point);
          a.armsAim = this.arms;
        } else a.armsAim = point;
      }
      b.action = 'defensive_slide';
      along(this.temp, o, f, 0.89, r, -0.45);
      b.position.lerpVectors(other, this.temp, smoothstep(p, 0, phantom ? LEFT_CUT : SHATTER_BEAT));
      if (!phantom && p > SHATTER_BEAT) {
        const recoil = smoothstep(p, 0.255, 0.54);
        b.position.addScaledVector(f, 0.78 * recoil).addScaledVector(r, -0.9 * recoil);
        b.moveClip = this.putback || this.iso ? 'flop' : 'stumble';
        b.moveTime = (p - 0.255) * 2.1;
        b.mirror = true;
        b.action = 'screen_hit_stagger';
      }
      if (phantom) {
        const c = this.secondFoePose;
        c.action = 'defensive_slide';
        c.actionTime = time;
        c.moveClip = null;
        c.position.lerpVectors(o, rim, 0.52);
        c.position.y = this.floor;
        c.position.addScaledVector(r, 0.57 + 0.47 * smoothstep(p, 0.23, RIGHT_CUT));
        if (p >= LEFT_CUT) {
          const u = smoothstep(p, LEFT_CUT, 0.5);
          along(b.position, this.contact, f, 0.65 * u, r, -1.39 * u);
          b.yaw = this.yaw + 1.97;
          fallPose(b, 'slip', (p - LEFT_CUT) / 0.43);
        }
        if (p >= RIGHT_CUT) {
          const u = smoothstep(p, RIGHT_CUT, 0.54);
          c.position.addScaledVector(r, 1.19 * u).addScaledVector(f, 0.66 * u);
          c.yaw = this.yaw + 1.15;
          fallPose(c, 'flop', (p - RIGHT_CUT) / 0.32);
        }
      } else if (shatter && p >= SHATTER_BEAT) {
        if (!this.cracked) {
          this.cracked = true;
          this.audio.play('shatter_crack', this.event, this.k);
          this.speedlines.life = 0.26;
        }
        b.yaw = this.yaw - 0.84;
        fallPose(b, 'trip', (p - SHATTER_BEAT) / 0.268);
      } else if (id === 'tailin_oscar') {
        const hit = arc(p, 0.31, 0.45);
        const push = smoothstep(p, 0.38, 0.55);
        b.action = 'closeout_contest';
        b.moveClip = null;
        along(this.temp, h, f, 0.44, r, -0.26);
        b.position.lerpVectors(other, this.temp, smoothstep(p, 0.04, 0.33));
        b.position.addScaledVector(r, -1.1 * push);
        b.y = 0.33 * arc(p, 0.24, 0.49);
        a.yaw -= 0.62 * hit;
        a.y += 0.18 * hit;
        h.addScaledVector(r, 0.53 * push);
        if (p >= 0.38 && !this.snapped) {
          this.snapped = true;
          this.audio.play('slate_snap', this.event, this.k);
          this.speedlines.life = 0.32;
        }
      }
      if (this.dunk) {
        releaseAt = 0.665;
        loft = 0.065;
      }
      along(release, point, f, this.dunk ? -0.24 : -0.52, r, -0.1, this.dunk ? 0.19 : -0.07);
      if (id === 'messi_phantom') {
        along(release, point, f, -0.74, r, -0.37, -0.49);
        loft = 0.45;
      }
    }

    if (this.boxout) {
      ball.position.lerpVectors(rim, point, fly);
      ball.position.y += 0.73 * arc(p, 0.18, 0.71) - 1.25 * q;
      a.lookTarget = b.lookTarget = ball.position;
      if (p > 0.49) (this.miss ? b : a).armsAim = ball.position;
    } else if (p < releaseAt) {
      const owner = this.guard ? b : a;
      const gather = this.dunk && !this.guard ? smoothstep(p, 0.31, 0.57) : smoothstep(p, releaseAt - 0.24, releaseAt);
      const side = dribbleSide ?? (owner.ballHand === 'R' ? -1 : 1);
      along(ball.position, owner.position, f, 0.39, r, side * 0.36, 0.14 + owner.phase * 0.96);
      if (this.putback) ball.position.y = this.floor + 1.48 + 0.45 * arc(p, 0, 0.4);
      // Gather in the moving player's frame. Only transfer to the fixed
      // release point during the final wrist flick, never across the court.
      const scale = this.guard ? (this.target?.root.scale.y ?? height) : height;
      const tuck = this.dunk && !this.guard && !this.putback ? 0.57 * arc(p, 0.41, 0.661) : 0;
      along(
        this.carry,
        owner.position,
        f,
        0.35 - tuck,
        r,
        side * 0.19,
        owner.y + scale * (this.steal ? 0.96 : 1.18 + 0.72 * gather)
      );
      ball.position.lerp(this.carry, gather).lerp(release, smoothstep(p, releaseAt - 0.051, releaseAt));
      if (id === 'messi_phantom' && !this.guard && p > 0.43) {
        const scoop = smoothstep(p, 0.43, releaseAt);
        along(this.carry, h, f, 0.29 + 0.26 * scoop, r, -0.34, 0.89 + a.y + 1.18 * scoop);
        ball.position.lerp(this.carry, arc(p, 0.43, releaseAt));
      }
      if (gather > 0.04) owner.armsAim = ball.position;
    } else if (p <= 0.72) {
      const u = (p - releaseAt) / (0.72 - releaseAt);
      ball.position.lerpVectors(release, point, u);
      ball.position.y += 4 * loft * u * (1 - u);
      if (this.k === 5 && !this.deep) ball.position.addScaledVector(r, 0.28 * sin(u * PI));
    } else if (this.guard) {
      if (this.miss && !this.steal) {
        ball.position.lerpVectors(point, rim, min(1, 2 * q));
        ball.position.y += 0.36 * arc(q, 0, 0.5) - 1.44 * max(0, 2 * q - 1) ** 2;
      } else
        along(
          ball.position,
          point,
          f,
          this.miss ? 1.4 * q : -2.4 * q,
          r,
          (this.miss ? -0.85 : 2.6) * q,
          1.05 * q - 1.54 * q * q
        );
    } else if (this.miss) {
      along(ball.position, point, f, -2.25 * q, r, 0.94 * q, 1.67 * q - 3.03 * q * q);
    } else {
      ball.position.copy(point);
      ball.position.y = max(this.floor + 0.125, point.y - 2.77 * q * q);
    }
    if (p > 0.84) {
      a.armsAim = null;
      a.action = 'idle_ready';
      if (this.miss) {
        a.moveClip = 'headhands';
        a.moveTime = (p - 0.84) * 4.8;
      }
    }
    if (buzzer && p > 0.74 && !this.guard && !this.miss) {
      a.action = 'idle_ready';
      const open = smoothstep(p, 0.74, 0.85);
      a.yaw = this.yaw + 1.08 * open;
      const span = 0.32 + 0.65 * open;
      this.arms.L.set(cos(a.yaw) * span, height * (1.29 + 0.16 * open), -sin(a.yaw) * span).add(h);
      this.arms.R.set(-cos(a.yaw) * span, height * (1.29 + 0.16 * open), sin(a.yaw) * span).add(h);
      a.armsAim = this.arms;
      a.lookTarget = this.eye;
    }
    if (this.hitAge >= 0 && !this.struck) {
      this.struck = true;
      this.speedlines.life = 0.5;
      this.audio.play(buzzer && !this.miss && !this.guard ? 'ice_shatter' : 'impact', this.event, this.k);
      if (this.signature && !this.miss && !this.guard) {
        this.scored = true;
        this.arena.triggerNetSwish(rim, 1.5);
      }
    }
    this.setPost(this.frozen && this.hitAge < 0.065 ? 2 : 0, this.miss ? red : this.fx.palette[2],
      this.frozen ? 1 : 0.12 + 0.47 * arc(p, 0.46, 0.92));
  }

  camelCamera(p) {
    const { camera: c, heroPos: h, eye, focus, floor, right: r, forward: f } = this;
    const portrait = clamp(1.15 / c.aspect, 1, 2.2);
    focus.copy(h);
    focus.y = floor + 1.27 + 0.48 * this.attacker.y;
    if (p < 0.18) {
      const angle = lerp(-0.91, 0.55, smoothstep(p, 0, 0.18));
      const distance = (2.23 - 0.58 * arc(p, 0, 0.18)) * Math.sqrt(portrait);
      along(eye, h, f, distance * cos(angle), r, distance * sin(angle), 0.85);
      focus.y = floor + 1.62;
      c.fov = 44;
    } else if (p < 0.44) {
      // Strike side. Pull back with the falling player to keep the witness in frame.
      const spread = smoothstep(p, 0.27, 0.42);
      focus.lerp(this.defender.position, 0.38);
      focus.y = floor + 1.24 - 0.26 * spread;
      along(eye, focus, f, -0.66 + 1.52 * spread, r, -(3.01 + 2.69 * spread) * portrait, 0.17 + spread * 1.17);
      c.fov = 49;
    } else if (p < 0.745) {
      const rise = smoothstep(p, 0.59, 0.715);
      along(eye, h, f, 2.29 - 4.07 * rise, r, -(3.14 + 0.98 * rise) * portrait, 0.72 + 0.69 * rise);
      focus.addScaledVector(f, 0.35);
      focus.y += rise * 0.44;
      c.fov = 51;
    } else {
      const run = smoothstep(p, 0.745, 0.8);
      const settle = smoothstep(p, 0.855, SIU_STOMP);
      const distance = (4.51 - 0.53 * settle) * Math.sqrt(portrait);
      // The planted chest points down -right, rotated .28 rad toward midcourt.
      along(eye, h, f, -sin(0.28) * distance, r, -cos(0.28) * distance, 0.72);
      focus.y = floor + 1.24 + (this.miss ? 0 : 0.42 * arc(p, 0.81, SIU_STOMP));
      if (run < 1) {
        along(this.temp, h, f, -1.78, r, -4.12 * portrait, 1.41);
        eye.lerp(this.temp, 1 - run);
        focus.addScaledVector(f, 0.35 * (1 - run));
        focus.y += (0.47 + 0.48 * this.attacker.y) * (1 - run);
      }
      c.fov = 51 - run - 0.5 * settle;
    }
    const shake = this.frozen ? 0.048 : this.miss || p < SIU_STOMP ? 0 :
      0.035 * (1 - smoothstep(p, SIU_STOMP, 0.912));
    eye.x += shake * sin(this.elapsed * 102);
    eye.y += shake * cos(this.elapsed * 83);
    c.position.copy(eye);
    c.lookAt(focus);
  }

  frameCamera(p) {
    const {
      stage,
      camera: c,
      eye,
      focus,
      heroPos: h,
      right: r,
      forward: f,
      start,
      end,
      live,
      floor,
      elapsed: t,
    } = this;
    if (stage === 'land') {
      const u = smoothstep(p, 0, 1);
      c.position.lerpVectors(end.position, live.position, u);
      c.quaternion.slerpQuaternions(end.quaternion, live.quaternion, u);
      c.fov = lerp(end.fov, live.fov, u);
    } else if (this.camel && stage === 'climax') {
      this.camelCamera(p);
    } else {
      const opening = stage === 'omen',
        play = stage === 'climax';
      const u = opening ? smoothstep(p, 0, 1) : 1;
      const zoom = opening ? 0 : play ? 1 - smoothstep(p, 0, 0.24) : smoothstep(p, 0, 1);
      const face = this.guard ? -1 : 1;
      let angle = opening ? 1.54 - 0.63 * u : play ? 0.53 + 1.59 * smoothstep(p, 0, 0.84) : 0.91 - 0.38 * p;
      if (play && this.k === 2) angle -= 0.47 * arc(p, 0, 1);
      if (this.dunk) angle = -angle;
      const meter = this.choreoId === 'haoxuan_metronome', phantom = this.choreoId === 'messi_phantom';
      if (play && !this.guard && (meter || phantom)) {
        // Look down the open lane between the props instead of across its near bank.
        const lane = smoothstep(p, 0, 0.12) * (1 - smoothstep(p, 0.455, 0.71));
        angle = lerp(angle, meter ? 0.24 : 0.13, lane);
      }
      // On a portrait canvas, sight farther along the shot line so the
      // rim and shooter remain in the same frame through impact.
      if (play && this.deep) angle += (0.29 + 0.58 * (1 - smoothstep(c.aspect, 0.42, 1.33))) * smoothstep(p, 0.3, 0.66);
      if (play && this.deep && this.choreoId === 'bellingham_buzzer' && !this.miss)
        angle = lerp(angle, 1.08, smoothstep(p, 0.72, 0.85));
      const dist =
        3.76 +
        (play ? 0.49 * (1 - zoom) : 0) -
        2.33 * zoom +
        0.16 * sin(3.1 * t) +
        (play ? 0.53 * smoothstep(p, 0.21, 0.62) : 0);
      const height = this.hero.root.scale.y;
      focus.copy(h);
      focus.y = floor + height * (0.99 + 0.42 * zoom) + this.attacker.y;
      if (play) focus.lerp(this.ball.position, this.deep ? 0.15 * arc(p, 0.4, 0.92) : 0.23 * smoothstep(p, 0.43, 0.68));
      along(eye, h, f, face * dist * cos(angle), r, dist * sin(angle), 0.53 + 0.43 * zoom + 0.13 * cos(t * 3));
      if (play) eye.y += 0.56 * this.attacker.y + 0.37 * smoothstep(p, 0.73, 1);
      if (play && this.deep && this.signature) {
        const track = smoothstep(p, 0.405, 0.58) * (1 - smoothstep(p, 0.745, 0.885));
        along(this.temp, this.ball.position, f, -2.62, r, 4.69, -0.61);
        eye.lerp(this.temp, track);
        focus.lerp(this.ball.position, track);
      }
      if (play && this.signature && !this.deep) {
        const wide = arc(p, 0, 0.89) * clamp(1 / c.aspect, 0.55, 1.5);
        eye.addScaledVector(r, wide * 1.29);
        eye.y += wide * 1.53;
      }
      if (play && !this.guard && this.choreoId === 'shanxi_gravity')
        eye.y += 1.19 * arc(p, 0, 0.46);
      if (play && !this.guard && (meter || phantom || this.choreoId === 'yanfei_shatter')) {
        const wide = smoothstep(p, 0, 0.15) * (1 - smoothstep(p, 0.455, 0.68));
        if (meter || phantom) {
          const distance = (phantom ? 5.75 : 5.24) * clamp(1.15 / c.aspect, 1, 1.9);
          along(this.temp, h, f, distance * cos(angle), r, distance * sin(angle), phantom ? 3.12 : 2.32);
          eye.lerp(this.temp, wide);
          focus.addScaledVector(r, -0.58 * wide * (phantom ? sin(PI * (p - 0.29) * 6) : 0));
        } else {
          focus.lerp(this.contact, 0.34 * wide);
          eye.y += wide * 1.44;
        }
      }
      if (play && this.guard && this.choreoId === 'mabo_spike' && !this.boxout && !this.steal) {
        const window = smoothstep(p, 0.19, 0.56) * (1 - smoothstep(p, 0.815, 1));
        const distance = 5.94 * clamp(1 / c.aspect, 1, 1.7);
        const axis = this.basketAxis;
        this.temp.copy(this.point).addScaledVector(axis, -0.84 * distance);
        this.temp.x += axis.z * 0.54 * distance;
        this.temp.z -= axis.x * 0.54 * distance;
        this.temp.y = floor + 1.88;
        eye.lerp(this.temp, window);
        focus.lerp(this.point, window * 0.47);
      }
      const shake = this.frozen ? 0.064 : stage === 'cutin' ? 0.012 : 0.008;
      eye.x += shake * sin(107 * t);
      eye.y += shake * cos(91 * t);
      c.position.copy(eye);
      c.lookAt(focus);
      const fov = 47 - 8 * zoom + clamp((1.25 - c.aspect) * 10, 0, 9);
      c.fov = lerp(start.fov, fov, u);
      if (opening) {
        c.position.lerpVectors(start.position, eye, u);
        c.quaternion.slerp(start.quaternion, 1 - u);
      }
    }
    c.position.y = max(c.position.y, floor + 0.35);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  update(rawDt, venue, defaultCamState) {
    if (!this.event) return idle;
    if (venue.id !== this.venueId || venue.floorY !== this.floor) {
      this.skip();
      return idle;
    }
    if (defaultCamState?.quaternion) copyPose(this.live, defaultCamState);
    else if (defaultCamState?.position && defaultCamState.focus) {
      this.live.position.copy(defaultCamState.position);
      this.live.fov = defaultCamState.fov ?? this.start.fov;
      this.camera.position.copy(this.live.position);
      this.camera.lookAt(defaultCamState.focus);
      this.live.quaternion.copy(this.camera.quaternion);
    }
    if (defaultCamState?.ball) this.liveBall.copy(defaultCamState.ball);
    const dt = max(0, rawDt);
    this.elapsed += dt;
    this.age += dt;
    while (this.age >= this.durations[this.index]) {
      this.age -= this.durations[this.index++];
      if (this.index === stages.length) {
        this.finish(false);
        return idle;
      }
      this.enter(stages[this.index]);
      if (!this.event) return idle;
    }
    const p = this.age / this.durations[this.index];
    let frame = p;
    if (this.stage === 'climax') {
      this.hitAge = this.age - this.beat;
      this.frozen = this.hitAge >= 0 && this.hitAge < this.hold;
      const actionTime = this.age - clamp(this.hitAge, 0, this.hold);
      frame = this.playProgress = this.frozen ? (this.camel ? 0.27 : 0.72) : actionTime / (this.durations[2] - this.hold);
      if (this.camel) this.playCamel(frame);
      else this.play(frame);
    } else if (this.stage !== 'land') this.windup(p);
    if (this.stage !== 'land') {
      const marginX = (venue.alongX ? venue.length : venue.width) * 0.5 - 0.49;
      const marginZ = (venue.alongX ? venue.width : venue.length) * 0.5 - 0.49;
      for (let i = 0; i < this.poses.length; i++) {
        const pos = this.poses[i].position;
        pos.x = clamp(pos.x, venue.cx - marginX, venue.cx + marginX);
        pos.z = clamp(pos.z, venue.cz - marginZ, venue.cz + marginZ);
      }
      this.hero.setCinemaPose(this.attacker);
      this.target?.setCinemaPose(this.defender);
      this.bystander?.setCinemaPose(this.bystanderPose);
      this.secondFoe?.setCinemaPose(this.secondFoePose);
    }
    this.frameCamera(frame);
    if (this.stage !== 'land') {
      this.clearSightline();
      this.fx.render(this, frame);
      if (this.stage === 'climax') {
        if (this.camel) this.desertFX.update(this);
        else if (this.signature && !this.boxout && !this.steal && (!this.guard || this.choreoId === 'mabo_spike'))
          this.sigProps.update(this.choreoId, this);
      }
    }
    this.report(p);
    return !this.event ? idle : this.stage === 'land' ? returning : controlled;
  }
}
