import * as T from 'three';
import { mapSimToVenueWorld as world, getVenueRimWorld } from './lnsyMapData.js';

const { sin, cos, PI, min, max, abs } = Math;
const { clamp, smoothstep, lerp } = T.MathUtils;
const V = T.Vector3,
  up = new V(0, 1, 0);
const stages = ['omen', 'cutin', 'climax', 'land'];
const seconds = [1.15, 1.45, 2.25, 0.95];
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

  note(shape, hz, end, dur, level, delay = 0) {
    const c = this.ctx,
      at = c.currentTime + delay,
      amp = c.createGain();
    let src;
    if (shape === 'noise') {
      src = c.createBufferSource();
      src.buffer = this.noise;
      const filter = c.createBiquadFilter();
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
    amp.gain.exponentialRampToValueAtTime(level, at + min(0.025, dur * 0.08));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    amp.connect(this.bus);
    this.sources.add(src);
    src.onended = () => {
      src.disconnect();
      amp.disconnect();
      this.sources.delete(src);
    };
    src.start(at);
    src.stop(at + dur + 0.005);
  }

  play(stage, event, index) {
    if (!this.open()) return;
    const id = event.soundId || event.theme,
      k = themes.includes(id) ? themes.indexOf(id) : index;
    let key = 0;
    for (const c of String(id) + event.playerId) key = (key * 31 + c.charCodeAt(0)) % 7;
    const f = [165, 440, 110, 55, 82, 261.63][k] * 2 ** (key / 12);
    const hit = stage === 'impact';
    if (hit && event.success === false) {
      for (const ratio of [1, 1.43, 2.68]) this.note('sine', 420 * ratio, 397 * ratio, 0.54, 0.19);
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
      for (const r of [1, 1.5, 2, 3.02]) this.note('sine', f * r, f * r * 1.01, d, v, r * 0.04);
    } else if (k === 2) {
      this.note('noise', 220, 3800, d, v * 3);
      this.note('sawtooth', f * 0.5, f * 2, d, v);
    } else if (k === 3) {
      for (let i = 0; i < 3; i++) this.note('triangle', f * 2.7, f * 0.55, 0.46, v * 2, i * 0.105);
    } else if (k === 4) {
      for (const r of [1, 2.02, 5.37]) this.note('square', f * r * 1.15, f * r, d * 0.59, v * 0.52);
      this.note('noise', 900, 70, 0.29, v);
    } else {
      [0, 4, 7, 11, 14].forEach((n, i) => {
        const pitch = f * 2 ** (n / 12);
        this.note('triangle', pitch, pitch, 0.55, v, i * (hit ? 0.025 : 0.104));
      });
    }
  }

  stop() {
    if (!this.bus) return;
    const t = this.ctx.currentTime,
      bus = this.bus;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(0, t, 0.003);
    for (const src of this.sources) src.stop(t + 0.016);
    this.sources.clear();
    this.bus = null;
    setTimeout(() => bus.disconnect(), 25);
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
          float staff=abs(fract(r*13.)-.5)-.11;
          line=min(abs(r-.71)-.028,max(staff,abs(r-.5)-.18));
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

  configure(event, k) {
    const defaults = [defaultColors[k], paper, 0xffd34d, ink];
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
    for (const m of this.all) m.visible = false;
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

  particles(center, k, time, strength, land = false) {
    const { shards: m, stamp: s, palette: c } = this;
    for (let i = 0; i < 64; i++) {
      const u = land ? strength : (i * 0.618 + time * (0.5 + 0.09 * (i % 5))) % 1;
      const a = i * 2.4 + (land ? 0 : time * (k === 2 ? 2.6 : 0.54)),
        r = land ? u * (0.6 + (i % 7) * 0.36) : (0.4 + (i % 9) * 0.13) * strength;
      const h = land ? u * (1.6 + (i % 8) * 0.48 - 6 * u) : u * (1 + (i % 6) * 0.23) * strength;
      s.position.set(center.x + cos(a) * r, center.y + h, center.z + sin(a) * r);
      const size = land ? 0.073 * (1 - u * u) : (0.018 + 0.035 * sin(PI * u)) * strength;
      s.scale.set(size, land ? size * 1.45 : size * [2, 4.8, 3, 1, 1.9, 1.3][k], size * (land ? 0.065 : 0.55));
      s.rotation.set(land ? time * 7 + i : 0.22 * sin(a), a, k === 2 ? 0.55 : 0.27 * cos(i + time));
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
    const bar = (w, y, z, col) => {
      s.scale.set(w, y, z);
      place(m, s, count++, col);
    };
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
        bar(i % 10 ? 0.055 : 0.52, 0.028, 0.04, i % 5 ? c[0] : this.paper);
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
        bar(0.064, 0.43 * (1 - u), 0.067, i % 2 ? c[2] : c[0]);
      }
    } else if (k === 3) {
      for (let i = 0; i < 22; i++) {
        const angle = i * 2.4,
          radius = 0.91 + (i % 5) * 0.23 + smoothstep(p, 0.1, 0.65) * 0.53;
        const rise = (0.28 + (i % 4) * 0.18) * arc(p, 0.015, 0.98);
        s.position.set(h.x + cos(angle) * radius, d.floor + rise * 0.35, h.z + sin(angle) * radius);
        s.rotation.set(0.24 * sin(i), angle, 0.37 * cos(i));
        bar(0.38, rise + 0.05, 0.31, i % 3 ? c[3] : c[0]);
      }
    } else if (k === 4) {
      for (let j = -6; j <= 6; j++) {
        along(s.position, center, f, 0.45, r, j * 0.29);
        s.position.y = d.floor + 1.85;
        s.rotation.set(0, d.yaw, 0);
        bar(0.026, 3.5, 0.034, j % 3 ? c[0] : this.paper);
        along(s.position, center, f, 0.45, r, 0);
        s.position.y = d.floor + 1.85 + j * 0.29;
        bar(3.5, 0.026, 0.034, j % 3 ? c[0] : c[1]);
      }
    } else {
      // Five curved staff lines paired with alternating ivory and ebony keys.
      for (let i = 0; i < 20; i++) {
        const u = i / 19,
          y = 0.84 + 0.57 * sin(5 * u + t * 2.2);
        for (let j = 0; j < 6; j++) {
          along(s.position, h, f, (u - 0.5) * 5, r, 1.08 + 0.48 * cos(5 * u + t), y + j * 0.072);
          s.rotation.set(-0.52 * cos(5 * u + t * 2.2), d.yaw, 0.22 * sin(t + i), 'YXZ');
          if (j === 5) bar(i % 3 ? 0.32 : 0.49, 0.092, 0.19, i % 3 ? this.paper : c[3]);
          else bar(0.021, 0.016, 0.345, c[j % 2]);
        }
      }
    }
    flush(m, count);
    flush(bolts, n);
  }

  render(d, p) {
    const { sigil, burst, ring, palette: c } = this;
    const { stage, k, elapsed, heroPos, point, camera, hitAge, rim, miss } = d;
    const land = stage === 'land',
      play = stage === 'climax';
    this.hide();
    if (!land) {
      sigil.visible = true;
      sigil.position.copy(heroPos);
      sigil.position.y = d.floor + 0.034;
      sigil.scale.setScalar(
        (stage === 'omen' ? 0.34 + 1.35 * smoothstep(p, 0, 0.86) : 1.69) + 0.081 * sin(7 * elapsed)
      );
      sigil.material.uniforms.uTime.value = elapsed;
      this.particles(sigil.position, k, elapsed, sigil.scale.x * 0.68);
    }
    if (play) {
      this.trail(d.ball.position, camera, k === 2 ? 0.146 : 0.075, d.frozen);
      this.accents(d, p);
    }
    if (land && !miss && !d.guard) this.particles(rim, k, elapsed, p, true);
    if (play && hitAge >= 0 && hitAge < 0.32) {
      burst.position.copy(point).addScaledVector(this.a.subVectors(point, camera.position).normalize(), 0.33);
      burst.quaternion.copy(camera.quaternion);
      burst.visible = true;
      burst.material.uniforms.uTime.value = elapsed;
      burst.material.uniforms.uPrimary.value.copy(miss ? this.red : c[0]);
      burst.scale.setScalar((1.36 + hitAge * 3) * (1 - smoothstep(hitAge, 0.12, 0.32)));
    }
    if ((play && hitAge >= 0 && hitAge < 0.55) || (land && miss && p < 0.6) || (play && k === 3 && p < 0.42)) {
      const ground = play && hitAge < 0;
      ring.visible = true;
      ring.position.copy(ground ? sigil.position : land ? rim : point);
      if (ground || land) ring.rotation.set(-PI / 2, 0, 0);
      else ring.quaternion.copy(camera.quaternion);
      ring.scale.setScalar(0.24 + (land ? p * 2 : ground ? p * 6 : hitAge * 4));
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
const actorPose = () => ({ position: new V(), y: 0, action: 'idle_ready', actionTime: 0, yaw: 0 });
const idle = { cameraControlled: false, ballControlled: false, suppressLiveEffects: false };
const controlled = { cameraControlled: true, ballControlled: true, suppressLiveEffects: true };
const returning = { cameraControlled: true, ballControlled: false, suppressLiveEffects: true };

export class UltimateDirector3D {
  constructor({ scene, camera, arena, pipe, rigs, ball, speedlines }) {
    Object.assign(this, { camera, arena, pipe, rigs, ball, speedlines });
    this.fx = new ElementalEffects(scene);
    this.audio = new ArenaSynth();
    this.start = cameraPose();
    this.end = cameraPose();
    this.live = cameraPose();
    this.attacker = actorPose();
    this.defender = actorPose();
    this.heroPos = this.attacker.position;
    this.origin = new V();
    this.other = new V();
    this.rim = new V();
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
    this.occluders = new Set();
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
    this.notify = onPhaseChange;
    this.audio.stop();
    this.durations = stages.map((s, i) => {
      const t = Number(event.durations?.[s + 'Sec']);
      return Number.isFinite(t) && t >= 0 ? max(0.001, t) : seconds[i];
    });
    const tag = event.outcomeTag,
      arch = String(event.archetype || '').toLowerCase();
    // A coach can activate an offensive star on defense (and vice versa).
    // The resolved play determines ball ownership and the basket to use.
    this.boxout = tag === 'boxout' || tag === 'contested';
    this.guard =
      this.boxout ||
      ['steal', 'escape', 'block', 'beaten'].includes(tag) ||
      (event.kind === 'guard' && !['made', 'miss'].includes(tag));
    this.steal = this.guard && (tag === 'steal' || tag === 'escape' || arch.includes('steal'));
    this.miss = event.success === false;
    const k = themes.indexOf(event.theme);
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
    this.deep = !this.guard && (this.k === 1 || /three|stepback/.test(arch));
    this.putback = !this.guard && this.k === 3;
    this.dunk = this.putback || this.k === 2 || (!this.guard && this.k === 4);
    this.iso = arch.includes('iso');
    this.floor = v.floorY;
    this.venueId = v.id;
    const sign = ((event.side || this.hero.side) === 'away' ? -1 : 1) * (this.guard ? -1 : 1);
    getVenueRimWorld(v, sign, this.rim);
    const locate = (out, pos, p) => {
      if (pos) world(v, pos.x ?? pos[0], 0, pos.z ?? pos[2], out);
      else out.copy(p?.root.position || this.rim);
      out.y = v.floorY;
    };
    locate(this.origin, event.worldOrigin, this.hero);
    locate(this.other, event.targetPos, this.target);
    const f = this.forward.subVectors(this.rim, this.origin);
    f.y = 0;
    if (f.lengthSq() < 0.01) f.set(v.alongX ? sign : 0, 0, v.alongX ? 0 : -sign);
    f.normalize();
    this.right.crossVectors(up, f);
    this.yaw = Math.atan2(f.x, f.z);
    this.elapsed = this.age = this.index = 0;
    this.frozen = this.struck = this.slammed = false;
    this.hitAge = -1;
    this.hold = min(0.13, this.durations[2] * 0.18);
    this.beat = (this.durations[2] - this.hold) * 0.72;
    this.fx.configure(event, this.k);
    copyPose(this.start, this.camera);
    copyPose(this.live, this.camera);
    this.liveBall.copy(this.ball.position);
    this.attacker.position.copy(this.origin);
    this.defender.position.copy(this.other);
    this.attacker.moveClip = this.defender.moveClip = null;
    this.defender.mirror = false;
    this.attacker.armsAim = this.defender.armsAim = null;
    this.attacker.ballHand = this.defender.ballHand = 'R';
    this.attacker.y = this.defender.y = 0;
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
    for (const player of this.rigs.players) {
      if (player === this.hero || player === this.target) continue;
      const hidden = this.occluders.has(player);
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
      if (blocked) this.occluders.add(player);
      else this.occluders.delete(player);
    }
  }

  releasePoses() {
    for (const player of this.occluders) player.root.visible = true;
    this.occluders.clear();
    for (const p of this.rigs.players) {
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
      if (!this.miss && !this.guard) this.arena.triggerNetSwish(this.rim, 1.5);
      this.ball.position.copy(this.liveBall);
      this.pipe.setCinemaPost();
    }
    this.audio.play(stage, this.event, this.k);
    this.notify?.({ phase: stage, progress: 0, event: this.event });
  }

  finish(skipped) {
    const event = this.event,
      notify = this.notify;
    if (!event) return;
    this.event = this.notify = null;
    this.stage = null;
    this.frozen = false;
    this.fx.hide();
    this.releasePoses();
    this.speedlines.update(2);
    this.pipe.setCinemaPost();
    if (skipped) {
      this.audio.stop();
      this.arena.triggerNetSwish(this.rim, 0);
    }
    copyPose(this.camera, this.live);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.ball.position.copy(this.liveBall);
    this.hero = this.target = null;
    notify?.({ phase: 'done', progress: 1, skipped, event });
  }

  skip() {
    this.finish(true);
  }
  dispose() {
    this.skip();
    this.fx.dispose();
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
    if (this.boxout) {
      a.action = b.action = 'rebound_boxout';
      this.ball.position.copy(this.rim);
    } else along(this.ball.position, origin, this.forward, 0.39, this.right, -0.36, 0.18 + 0.96 * a.phase);
    if (cut && !this.slammed && p >= 0.29) {
      this.slammed = true;
      this.speedlines.life = 0.61;
    }
    this.pipe.setCinemaPost({ inkMode: cut && p >= 0.29 && p < 0.34 ? 1 : 0, chromatic: cut ? 0.24 : 0.08 });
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
    a.yaw = this.yaw;
    b.yaw = this.yaw + PI;
    a.lookTarget = rim;
    b.lookTarget = h;
    a.actionTime = time;
    b.actionTime = time;
    a.moveClip = b.moveClip = null;
    a.armsAim = b.armsAim = null;
    a.y = b.y = 0;
    a.ballHand = 'R';
    a.twoHand = this.putback;
    a.phase = abs(cos(p * PI * 6));
    b.phase = a.phase;
    point.copy(rim).addScaledVector(f, this.miss ? -0.211 : 0);
    point.y += this.miss ? 0.113 : 0.04;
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
      a.y = this.steal ? 0 : 0.88 * rise;
      b.y = this.steal ? 0 : 0.77 * arc(p, 0.39, 0.98);
      this.reach.copy(point).addScaledVector(r, this.miss ? 0.57 : 0);
      if (p > 0.5 && p < 0.86) a.armsAim = this.reach;
      if (p > 0.44 && p < 0.73) b.armsAim = point;
      a.lookTarget = ball.position;
      releaseAt = 0.59;
      loft = 0.11;
      along(release, point, f, -0.26, r, -0.21, this.steal ? -0.23 : -0.47);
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
      releaseAt = 0.424;
      loft = 1.48 + 0.047 * o.distanceTo(rim);
      along(release, o, f, -0.69, r, 0.21, 1.94 * height + 0.59);
    } else {
      const euro = this.k === 5,
        run = smoothstep(p, this.putback ? 0.31 : 0.13, 0.68);
      const shift = euro
        ? 0.78 * sin(PI * 3.5 * p) * arc(p, 0, 0.78)
        : this.putback
          ? -0.2 * sin(PI * 4 * p)
          : -0.57 * arc(p, 0.04, 0.32) + 0.68 * arc(p, 0.25, 0.67);
      along(this.temp, rim, f, this.dunk ? -0.4 : -0.62, r, 0.16);
      this.temp.y = this.floor;
      h.lerpVectors(o, this.temp, run).addScaledVector(r, shift);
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
      a.ballHand = p < 0.21 && !this.dunk ? 'L' : 'R';
      a.y = arc(p, this.dunk ? 0.444 : 0.469, 0.996) * (this.dunk ? max(0.74, 3.12 - height * 1.9) : 0.77);
      if (p > 0.55 && p < 0.805) {
        if (this.putback) {
          this.reach.copy(point).addScaledVector(r, 0.16);
          a.armsAim = { R: point, L: this.reach };
        } else a.armsAim = point;
      }
      b.action = 'defensive_slide';
      along(this.temp, o, f, 0.89, r, -0.45);
      b.position.lerpVectors(other, this.temp, smoothstep(p, 0, 0.255));
      if (p > 0.255) {
        const recoil = smoothstep(p, 0.255, 0.54);
        b.position.addScaledVector(f, 0.78 * recoil).addScaledVector(r, -0.9 * recoil);
        b.moveClip = this.putback || this.iso ? 'flop' : 'stumble';
        b.moveTime = (p - 0.255) * 2.1;
        b.mirror = true;
        b.action = 'screen_hit_stagger';
      }
      if (this.dunk) {
        releaseAt = 0.665;
        loft = 0.065;
      }
      along(release, point, f, this.dunk ? -0.24 : -0.52, r, -0.1, this.dunk ? 0.19 : -0.07);
    }

    if (this.boxout) {
      ball.position.lerpVectors(rim, point, fly);
      ball.position.y += 0.73 * arc(p, 0.18, 0.71) - 1.25 * q;
      a.lookTarget = b.lookTarget = ball.position;
      if (p > 0.49) (this.miss ? b : a).armsAim = ball.position;
    } else if (p < releaseAt) {
      const owner = this.guard ? b : a;
      const gather = this.dunk && !this.guard ? smoothstep(p, 0.31, 0.57) : smoothstep(p, releaseAt - 0.24, releaseAt);
      const side = owner.ballHand === 'R' ? -1 : 1;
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
      if (gather > 0.04) owner.armsAim = ball.position;
    } else if (p <= 0.72) {
      const u = (p - releaseAt) / (0.72 - releaseAt);
      ball.position.lerpVectors(release, point, u);
      ball.position.y += 4 * loft * u * (1 - u);
      if (this.k === 5) ball.position.addScaledVector(r, 0.28 * sin(u * PI));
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
    if (this.hitAge >= 0 && !this.struck) {
      this.struck = true;
      this.speedlines.life = 0.5;
      this.audio.play('impact', this.event, this.k);
    }
    this.pipe.setCinemaPost({
      inkMode: this.frozen && this.hitAge < 0.065 ? 2 : 0,
      inkTone: this.miss ? red : this.fx.palette[2],
      chromatic: this.frozen ? 1 : 0.12 + 0.47 * arc(p, 0.46, 0.92),
    });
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
    } else {
      const opening = stage === 'omen',
        play = stage === 'climax';
      const u = opening ? smoothstep(p, 0, 1) : 1;
      const zoom = opening ? 0 : play ? 1 - smoothstep(p, 0, 0.24) : smoothstep(p, 0, 1);
      const face = this.guard ? -1 : 1;
      let angle = opening ? 1.54 - 0.63 * u : play ? 0.53 + 1.59 * smoothstep(p, 0, 0.84) : 0.91 - 0.38 * p;
      if (play && this.k === 2) angle -= 0.47 * arc(p, 0, 1);
      if (this.dunk) angle = -angle;
      // On a portrait canvas, sight farther along the shot line so the
      // rim and shooter remain in the same frame through impact.
      if (play && this.deep) angle += (0.29 + 0.58 * (1 - smoothstep(c.aspect, 0.42, 1.33))) * smoothstep(p, 0.3, 0.66);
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
    if (this.stage === 'climax') {
      this.hitAge = this.age - this.beat;
      this.frozen = this.hitAge >= 0 && this.hitAge < this.hold;
      const actionTime = this.age - clamp(this.hitAge, 0, this.hold);
      this.play(actionTime / (this.durations[2] - this.hold));
    } else if (this.stage !== 'land') this.windup(p);
    if (this.stage !== 'land') {
      this.hero.setCinemaPose(this.attacker);
      this.target?.setCinemaPose(this.defender);
    }
    this.frameCamera(p);
    if (this.stage !== 'land') this.clearSightline();
    this.fx.render(this, p);
    this.notify?.({ phase: this.stage, progress: p, event: this.event });
    return !this.event ? idle : this.stage === 'land' ? returning : controlled;
  }
}
