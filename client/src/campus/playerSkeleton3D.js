import * as T from 'three';
import { SHIYAN_24, canonicalPlayerId } from '@shared/basketball-constants.js';
import { mapSimDirToWorld, mapSimToVenueWorld } from './lnsyMapData.js';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import {
  preparePlayerGeometry,
  highTops,
  makeFoldCanvas,
  buildPlayerParts,
  createPlayerCelMaterial,
  getPlayerVisualProfile,
  paintKitAtlas,
  paintFaceTexture,
  buildHairTexture,
  tallScale,
  skullOf,
} from './playerProfiles.js';
import {
  preloadMoves,
  restoreMovePose,
  applyMovePose,
  solveTwoBoneWorld,
  worldRotation,
  aimBoneWorld,
} from './movesPlayer.js';
const { sin, cos, atan2, PI, max, min, abs } = Math;
const { clamp } = T.MathUtils;
const ink = '#0d1430',
  paper = '#fbf0d9';
const aliases = {
  idle: 'idle_ready',
  run: 'jog',
  shoot: 'jump_shot',
  defend: 'defensive_slide',
  dribble: 'dribble_drive',
};
const temp = new T.Vector3(),
  stamp = new T.Object3D(),
  gold = new T.Color(0xffd34d),
  _atlasColor = new T.Color();

export function sticker(color, width) {
  const mat = new T.MeshBasicMaterial({ color, side: T.BackSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uRimWidth = { value: width };
    s.vertexShader =
      'uniform float uRimWidth;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed += normalize(normal) * uRimWidth;'
      );
    // Recess only the inverted hull in eye space. Fine features, eyelashes
    // and folds otherwise stencil flecks of the outline over the face.
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      #ifdef USE_SKINNING
        mvPosition.z -= .016;
        gl_Position = projectionMatrix * mvPosition;
      #endif
    `
    );
  };
  mat.customProgramCacheKey = () => 'court-sticker-v3';
  return mat;
}

// Repaint in place on substitutions, retaining both the canvas and GL texture.
export function createPlayerAtlas(teamHex, jerseyNum, isHome, skinHex, hairHex, trimHex, map) {
  if (!map) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
  }
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = T.LinearFilter;
  const ctx = map.image.getContext('2d'),
    css = (c) => _atlasColor.set(c ?? 0xffffff).getStyle();
  const team = css(teamHex),
    trim = css(trimHex);
  ctx.fillStyle = team;
  ctx.fillRect(0, 0, 256, 256);
  ctx.textAlign = 'center';
  ctx.font = '1000 102px Impact, sans-serif';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  for (const x of [64, 192]) {
    ctx.fillStyle = trim;
    for (const i of [-1, 1]) {
      ctx.fillRect(x + i * 51 - 3, 0, 7, 192);
      ctx.fillRect(x + i * 60 - 1, 0, 2, 192);
    }
    ctx.fillRect(x - 64, 171, 128, 6);
    ctx.fillRect(x - 64, 182, 128, 3);
    ctx.strokeStyle = ink;
    ctx.strokeText(jerseyNum, x, 137, 80);
    ctx.fillStyle = isHome ? paper : '#fff5de';
    ctx.fillText(jerseyNum, x, 137, 80);
  }
  [skinHex, hairHex, team, trim, paper, ink, isHome ? paper : ink, '#ffd34d'].forEach((c, i) => {
    ctx.fillStyle = css(c);
    ctx.fillRect(i * 32, 192, 32, 64);
  });
  map.needsUpdate = true;
  return map;
}

// Elliptic sections in bind space. The seam runs under the left arm.
// Rows are [height, half width, half depth, forward offset, lateral offset].
function uniformGeometry() {
  const p = [],
    uv = [],
    ids = [],
    weights = [],
    faces = [];
  function part(b, color, x, rows, n = 10, parent = b, joint = 0) {
    const start = p.length / 3;
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d = w, z = 0, dx = 0] = rows[j];
      const t = clamp(0.5 + (y - joint) * (b === 2 ? -4 : 8), 0, 1);
      for (let i = 0; i <= n; i++) {
        const a = ((2 * i) / n - 0.5) * PI,
          k = p.length / 3;
        p.push(x + dx + w * sin(a), y, z + d * cos(a));
        if (color < 0) uv.push(i / n, 0.26 + (0.73 * (y - 0.98)) / 0.59);
        else uv.push((color + 0.5) / 8, 0.125);
        ids.push(b, parent, 0, 0);
        weights.push(1 - t, t, 0, 0);
        if (i && j) faces.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
      }
    }
    for (let i = 1, end = p.length / 3 - n - 1; i < n - 1; i++)
      faces.push(start, start + i + 1, start + i, end, end + i, end + i + 1);
  }
  part(0, 2, 0, [
    [0.84, 0.185, 0.122],
    [0.96, 0.19, 0.138],
    [1.04, 0.16, 0.105],
  ]);
  part(
    2,
    -1,
    0,
    [
      [0.98, 0.18, 0.136],
      [1.14, 0.16, 0.117],
      [1.32, 0.21, 0.134],
      [1.47, 0.247, 0.15],
      [1.54, 0.18, 0.12],
      [1.57, 0.087, 0.09],
    ],
    20,
    1,
    1.28
  );
  part(3, 0, 0, [
    [1.51, 0.075],
    [1.69, 0.077],
  ]);
  part(
    4,
    0,
    0,
    [
      [1.596, 0.055, 0.065, 0.036],
      [1.65, 0.112, 0.122, 0.016],
      [1.75, 0.13, 0.135],
      [1.83, 0.096, 0.111],
    ],
    14
  );
  part(4, 1, 0, [
    [1.74, 0.133, 0.14],
    [1.82, 0.144, 0.151],
    [1.88, 0.095, 0.102, -0.018],
  ]);
  part(4, 3, 0, [
    [1.736, 0.139, 0.146],
    [1.772, 0.144, 0.15],
  ]);
  for (let i = -2; i <= 2; i++)
    part(
      4,
      1,
      i * 0.046,
      [
        [1.815, 0.055, 0.102, 0.011],
        [1.934 - abs(i) * 0.027, 0.002, 0.004, -0.065, 0.035],
      ],
      5
    );
  for (const s of [1, -1]) {
    const a = s > 0 ? 5 : 8,
      h = a + 6,
      x = 0.239 * s,
      u = 0.099 * s;
    part(
      4,
      5,
      0.054 * s,
      [
        [1.689, 0.018, 0.006, 0.136],
        [1.712, 0.025, 0.009, 0.135],
      ],
      6
    );
    part(a, 0, x, [
      [1.14, 0.055],
      [1.21, 0.064],
      [1.36, 0.082],
      [1.47, 0.097],
      [1.53, 0.076],
      [1.559, 0.028],
    ]);
    part(
      a + 1,
      s > 0 ? 0 : 6,
      x,
      [
        [0.865, 0.043],
        [1.055, 0.069],
        [1.15, 0.058],
        [1.21, 0.05],
      ],
      10,
      a,
      1.17
    );
    part(a + 1, 3, x, [
      [0.892, 0.054],
      [0.955, 0.06],
    ]);
    part(
      a + 2,
      0,
      x,
      [
        [0.744, 0.028, 0.037],
        [0.786, 0.049, 0.077],
        [0.854, 0.044, 0.068],
        [0.894, 0.037],
      ],
      8
    );
    part(h, 0, u, [
      [0.478, 0.073],
      [0.56, 0.085],
      [0.82, 0.113],
    ]);
    part(
      h,
      2,
      u,
      [
        [0.615, 0.12, 0.129],
        [0.825, 0.114, 0.145],
        [0.97, 0.096, 0.127],
      ],
      12,
      0,
      0.92
    );
    part(h, 3, u, [
      [0.63, 0.124, 0.136],
      [0.66, 0.124, 0.137],
    ]);
    part(
      h + 1,
      0,
      u,
      [
        [0.157, 0.043],
        [0.358, 0.076],
        [0.45, 0.063],
        [0.533, 0.075],
        [0.58, 0.063],
      ],
      10,
      h,
      0.52
    );
    part(h + 1, 4, u, [
      [0.1, 0.048],
      [0.292, 0.072],
    ]);
    part(h + 1, 2, u, [
      [0.24, 0.069],
      [0.262, 0.072],
    ]);
    part(h + 2, 6, u, [
      [0.021, 0.08, 0.157, 0.057],
      [0.083, 0.079, 0.15, 0.056],
      [0.122, 0.07, 0.096],
      [0.17, 0.064, 0.077],
    ]);
    part(h + 2, 5, u, [
      [0, 0.079, 0.157, 0.058],
      [0.03, 0.084, 0.162, 0.058],
    ]);
    part(h + 2, 7, u, [
      [0.033, 0.083, 0.158, 0.058],
      [0.055, 0.082, 0.157, 0.058],
    ]);
  }
  const g = new T.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function fallbackRig(index, geometry, gradientMap) {
  const root = (this.root = new T.Group()),
    bones = (this.bones = []);
  const bone = (name, parent, y, x = 0) => {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, 0);
    (bones[parent] || root).add(b);
    bones.push(b);
  };
  bone('pelvis', -1, 0.94);
  bone('spine', 0, 0.13);
  bone('chest', 1, 0.23);
  bone('neck', 2, 0.24);
  bone('head', 3, 0.16);
  for (const s of ['L', 'R']) {
    bone('shoulder' + s, 2, 0.18, s === 'L' ? 0.239 : -0.239);
    bone('elbow' + s, bones.length - 1, -0.31);
    bone('hand' + s, bones.length - 1, -0.3);
  }
  for (const s of ['L', 'R']) {
    bone('hip' + s, 0, 0, s === 'L' ? 0.099 : -0.099);
    bone('knee' + s, bones.length - 1, -0.42);
    bone('ankle' + s, bones.length - 1, -0.42);
  }
  root.updateMatrixWorld();
  this.skeleton = new T.Skeleton(bones);
  this.index = index;
  this.side = index < 5 ? 'home' : 'away';
  this.matRim = sticker(0x1b56e0, 0.0095);
  this.mat = new T.MeshToonMaterial({ gradientMap: gradientMap ?? null });
  for (const m of [this.mat, this.matRim]) {
    const mesh = new T.SkinnedMesh(geometry, m);
    mesh.frustumCulled = false;
    mesh.boundingSphere = geometry.boundingSphere;
    mesh.bind(this.skeleton, root.matrixWorld);
    root.add(mesh);
  }
  this.fallback = true;
}

const V = T.Vector3,
  Q = T.Quaternion;
const { lerp, smoothstep } = T.MathUtils;
const wrap = (a) => atan2(sin(a), cos(a));
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const sat = (t) => clamp(t, 0, 1);
const vec = new V(),
  foot = new V(),
  toe = new V(),
  goal = new V(),
  pole = new V(),
  axis = new V(),
  rim = new V();
const rotation = new Q(),
  tilt = new Q(),
  delta = new Q(),
  parent = new Q(),
  up = new V(0, 1, 0);
const ankle = new V(),
  hipWorld = new V(),
  ankleOffset = new V(),
  rollAxis = new V(),
  restFoot = new Q();
const GAIT = { walk: { v: 1.1 }, jog: { v: 2.78 }, run: { v: 3.63 } };
const SOLE_CLEARANCE = 0.014;
const walkKeys = ['walk', 'jog', 'run'];
const sides = ['Left', 'Right'];
const facingActions = new Set(['jump_shot', 'dunk', 'post_up', 'pass', 'closeout_contest']);
const floorClips = new Set(['flop', 'trip', 'slip', 'writhe', 'upback', 'upfront']);
const airClips = new Set(['siu', 'jumpfist', 'backflip']);
const celebrations = ['jumpfist', 'sky', 'siu'];
const gaitStyle = { dribbler: 0.86, playmaker: 0.95, slasher: 1.03, power: 1.12, rim: 1.15 };
const morphFactories = new Map();
const defaultFall = { clip: 'flop', start: 0.08, end: 1.30, split: 0.56, rest: 1.60 };
const falls = {
  charge: defaultFall, elbow: defaultFall,
  hard_foul: { clip: 'trip', start: 0.06, end: 0.82, split: 0.52, rest: 1.55 },
  screen_hit: { clip: 'slip', start: 0.12, end: 2.02, split: 0.68, rest: 1.35 },
};
let assets, preloading;

// The card viewer loads the rig without loading the arena chunk.
export function registerHeadMorphFactory(kind, factory) {
  morphFactories.set(kind, factory);
}

let camelGeometry, camelRefs = 0;
function fallbackCamel() {
  const group = new T.Group(), g = camelGeometry ??= new T.SphereGeometry(1, 12, 8);
  camelRefs++;
  const mat = new T.MeshBasicMaterial({ color: 0xe5b35c });
  const head = new T.Mesh(g, mat), nose = new T.Mesh(g, mat);
  head.scale.set(0.15, 0.16, 0.15);
  nose.scale.set(0.1, 0.083, 0.16);
  nose.position.set(0, -0.035, 0.16);
  group.add(head, nose);
  return {
    group,
    setSilhouette(on) { mat.color.set(on ? ink : 0xe5b35c); },
    dispose() {
      group.removeFromParent();
      mat.dispose();
      if (--camelRefs === 0) {
        g.dispose();
        camelGeometry = null;
      }
    },
  };
}

function gait(model, clips) {
  const mixer = new T.AnimationMixer(model),
    toes = sides.map((s) => model.getObjectByName(s + 'ToeBase'));
  const head = model.getObjectByName('Head'),
    hip = model.getObjectByName('LeftUpLeg');
  for (const name of [...walkKeys, 'idle']) {
    const action = mixer.clipAction(clips[name]).play(),
      d = clips[name].duration,
      N = 48;
    action.timeScale = 0;
    const Z = [[], []],
      Y = [[], []];
    let lean = Infinity;
    for (let i = 0; i < N; i++) {
      action.time = (d * i) / N;
      mixer.update(0);
      model.updateMatrixWorld(true);
      toes.forEach((bone, j) => {
        vec.setFromMatrixPosition(bone.matrixWorld);
        Z[j].push(vec.z);
        Y[j].push(vec.y);
      });
      const z = head.matrixWorld.elements[14] - hip.matrixWorld.elements[14];
      if (name === 'idle' && z < lean) {
        lean = z;
        GAIT.up = action.time;
        GAIT.feet = toes.map((toe) => ({
          q: worldRotation(toe.parent, new Q()), toeQ: toe.quaternion.clone(),
        }));
      }
    }
    action.stop();
    if (name === 'idle') break;
    const g = GAIT[name],
      start = Z[0].indexOf(max(...Z[0])),
      low = min(...Y[0], ...Y[1]);
    g.stride = d * g.v;
    g.off = start / N;
    g.st = Z.map((z, j) =>
      z.map((_, i) => {
        const k = (i + start) % N;
        return ((z[(k + 1) % N] - z[(k + N - 1) % N]) * N) / (2 * d) < -0.55 * g.v && Y[j][k] < low + 0.045;
      })
    );
  }
  let x = 0,
    z = 0;
  GAIT.run.st[0].forEach((on, i) => {
    if (on) {
      x += cos((i * PI) / 24);
      z += sin((i * PI) / 24);
    }
  });
  GAIT.mid = atan2(z, x) / (2 * PI);
  mixer.uncacheRoot(model);
  model.updateMatrixWorld(true);
}

// Shoe vertices blend shin, ankle and toe influences. Precompute weighted
// bind-space coordinates so checking the real outsole only needs three Y rows.
function solePoints(g, skeleton) {
  const { position, skinIndex, skinWeight } = g.attributes;
  return sides.map((side) => {
    const ids = ['Leg', 'Foot', 'ToeBase'].map((part) =>
      skeleton.bones.findIndex((b) => b.name === side + part)
    );
    const points = [];
    for (let i = 0; i < position.count; i++) {
      if (!ids.includes(skinIndex.getX(i))) continue;
      const start = points.length;
      for (let n = 0; n < 12; n++) points.push(0);
      for (let k = 0; k < 4; k++) {
        const weight = skinWeight.getComponent(i, k);
        if (!weight) continue;
        const id = skinIndex.getComponent(i, k),
          offset = start + 4 * ids.indexOf(id);
        vec.fromBufferAttribute(position, i).applyMatrix4(skeleton.boneInverses[id]).multiplyScalar(weight);
        points[offset] = vec.x;
        points[offset + 1] = vec.y;
        points[offset + 2] = vec.z;
        points[offset + 3] = weight;
      }
    }
    return new Float64Array(points);
  });
}

async function loadModel() {
  try {
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const { scene, animations } = await loader.loadAsync('/models/player.glb');
    scene.updateMatrixWorld(true);
    const body = scene.getObjectByName('body'),
      base = { body };
    for (const name of ['body', 'eyes', 'jersey', 'shorts', 'shoes', 'socks']) {
      const geo = preparePlayerGeometry(scene.getObjectByName(name).geometry);
      if (name === 'body') body.geometry = geo;
      else base[name] = name === 'shoes' ? highTops(geo) : geo;
    }
    const clips = Object.fromEntries(animations.map((clip) => [clip.name, clip]));
    gait(scene, clips);
    skullOf(body);
    const soles = solePoints(base.shoes, body.skeleton);
    // Keep one skinned template for SkeletonUtils. No original maps are rendered.
    const parts = [];
    scene.traverse((o) => {
      if (o.isMesh) parts.push(o);
    });
    for (const o of parts) {
      if (o !== body) o.removeFromParent();
      o.material.map?.dispose();
      o.material.dispose();
    }
    body.material = new T.MeshBasicMaterial();
    return { scene, base, clips, soles, foldCanvas: makeFoldCanvas() };
  } catch {
    return null;
  }
}

export function preloadPlayerAssets() {
  return (preloading ||= Promise.all([loadModel(), preloadMoves('/models/')]).then(([model]) => (assets = model)));
}

const idOf = (p) => canonicalPlayerId(p?.id ?? p?.playerId);
function offset(d, a, b, t, u, h, ok) {
  return clamp(d * t + (ok ? u * t * (u * (a * h - d) - t * (b * h - d)) : 0), min(0, d), max(0, d));
}

export function blendSnapshotPlayer(prev, next, t, h = 1 / 15, out) {
  if (!prev || !next || idOf(prev) !== idOf(next) || h <= 0 || h > 8 / 15 || t >= 1) return next;
  const px = prev.simX ?? prev.x,
    pz = prev.simZ ?? prev.z;
  const x = (next.simX ?? next.x) - px,
    z = (next.simZ ?? next.z) - pz;
  if (!(Math.hypot(x, z) <= 12 * h + 0.14)) return next;
  t = sat(t);
  const u = 1 - t,
    ax = prev.vx ?? x / h,
    bx = next.vx ?? x / h,
    az = prev.vz ?? z / h,
    bz = next.vz ?? z / h;
  const ok = Math.hypot(x - (ax + bx) * h * 0.5, z - (az + bz) * h * 0.5) < 0.06;
  const facing = prev.facing ?? next.facing ?? 0;
  const result = out || { ...next };
  result.x = px + offset(x, ax, bx, t, u, h, ok);
  result.z = pz + offset(z, az, bz, t, u, h, ok);
  result.vx = lerp(ax, bx, t);
  result.vz = lerp(az, bz, t);
  result.facing = facing + wrap((next.facing ?? facing) - facing) * t;
  result.y = lerp(prev.y ?? 0, next.y ?? 0, t);
  if (out) {
    result.ballHand = next.ballHand;
    result.defRole = next.defRole;
    result.knockdownDir = next.knockdownDir;
    result.knockdownKind = next.knockdownKind;
    result.knockdownProgress = next.knockdownProgress;
  }
  if (out || next.simX != null) result.simX = result.x;
  if (out || next.simZ != null) result.simZ = result.z;
  if (prev.action === next.action && prev.knockdownProgress != null &&
      next.knockdownProgress >= prev.knockdownProgress)
    result.knockdownProgress = lerp(prev.knockdownProgress, next.knockdownProgress, t);
  return result;
}

function stride(v, d, F, w, sw) {
  if (v < 0.05) return d;
  let cadence = v / d;
  cadence = lerp(cadence, 1.35 + 0.095 * v, (sw ? w.run / sw : 0) * sat((v - 2.4) / 1.2));
  return max(0.25, v / max(cadence, 2.15 * F.go, 2.3 * F.stop * sat(v / 1.5)));
}

function spin(bone, axis, angle) {
  worldRotation(bone.parent, parent);
  bone.quaternion.premultiply(
    delta.copy(parent).invert().multiply(tilt.setFromAxisAngle(axis, angle)).multiply(parent)
  );
}

// Resize once, before the original texture has ever been uploaded to WebGL.
function compactCanvasTexture(tex, maxW, maxH, { flipY = tex.flipY, wrapS = tex.wrapS } = {}) {
  const oldCanvas = tex.image;
  const scale = min(1, maxW / oldCanvas.width, maxH / oldCanvas.height);
  let map = tex;
  if (scale < 1) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(oldCanvas.width * scale);
    canvas.height = Math.round(oldCanvas.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(oldCanvas, 0, 0, canvas.width, canvas.height);
    map = new T.CanvasTexture(canvas);
    tex.dispose();
    oldCanvas.width = oldCanvas.height = 0;
  }
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = flipY;
  map.wrapS = wrapS;
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = T.LinearFilter;
  return map;
}

// Static bind geometry and maps may be shared. Skeletons and cel uniforms belong to one rig.
class OutfitCache {
  entries = new Map();

  acquire(key, f, lettering) {
    let item = this.entries.get(key);
    if (!item) {
      const kit = compactCanvasTexture(paintKitAtlas(f, lettering, assets.foldCanvas), 512, 512, { flipY: false });
      kit.anisotropy = 2;
      const hair = compactCanvasTexture(buildHairTexture(f, f.id), 256, 64, { wrapS: T.RepeatWrapping });
      item = {
        refs: 0, parts: buildPlayerParts(assets.base, f),
        // The face has its own hand-painted mip chain with scale-specific ink widths.
        maps: { kit, face: paintFaceTexture(f), hair },
      };
    }
    this.entries.delete(key);
    this.entries.set(key, item);
    item.refs++;
    this.trim(12);
    return item;
  }

  trim(limit) {
    for (const [key, item] of this.entries) {
      if (this.entries.size <= limit) break;
      if (item.refs) continue;
      Object.values(item.parts).forEach((g) => g.dispose());
      Object.values(item.maps).forEach((map) => map.dispose());
      this.entries.delete(key);
    }
  }
}

export class PlayerSkeleton3D {
  constructor(index, geometry, gradientMap, cache, initialPlayer = SHIYAN_24[index]) {
    this.cache = cache || new OutfitCache();
    this.ownsCache = !cache;
    this.sideColor = index < 5 ? '#1b56e0' : '#e2311f';
    this.sideTint = new T.Color(this.tintSource = this.sideColor);
    this.index = index;
    this.side = index < 5 ? 'home' : 'away';
    this.root = new T.Group();
    this.lock = [0, 1].map(() => ({
      p: new V(), last: new V(), from: new V(), offset: new V(), ankle: new V(), q: new Q(), toeQ: new Q(),
    }));
    this.materials = [];
    this.meshes = [];
    this.morphs = new Map();
    this.morphSun = new V(-0.38, 0.8, 0.47).normalize();
    this.blendedSample = {};
    this.segmentStart = {};
    this.moveOptions = { mirror: false, cut: false, weight: 1 };
    if (!assets) {
      this.ownedGeometry = geometry ? null : uniformGeometry();
      fallbackRig.call(this, index, geometry || this.ownedGeometry, gradientMap);
    } else {
      const m = (this.model = skClone(assets.scene)),
        body = m.getObjectByName('body');
      this.root.add(m);
      this.mount = body.parent;
      this.bind = body.bindMatrix;
      this.skeleton = body.skeleton;
      body.removeFromParent();
      this.bones = this.skeleton.bones;
      const bone = (n) => m.getObjectByName(n);
      this.hip = bone('Hips');
      this.head = bone('Head');
      this.neck = bone('Neck1');
      this.chest = bone('Spine1');
      this.spine = bone('Spine');
      this.legs = sides.map((s) => ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => bone(s + n)));
      this.arms = sides.map((s) => ['Arm', 'ForeArm', 'Hand', 'FingerBase'].map((n) => bone(s + n)));
      this.mixer = new T.AnimationMixer(m);
      this.actions = {};
      for (const k of ['idle', ...walkKeys]) {
        const a = (this.actions[k] = this.mixer.clipAction(assets.clips[k]).play());
        a.timeScale = 0;
        a.setEffectiveWeight(k === 'idle' ? 1 : 0);
      }
      this.saved = this.bones.map(() => new Q());
      this.lastPose = this.bones.map(() => new Q());
      this.savedHip = new V();
      this.lastHip = new V();
      this.matRim = sticker(this.sideColor, 0.0095);
    }
    this.head ??= this.bones[4];
    const mount = this.headMorphMount = new T.Group();
    const headIdx = this.skeleton.bones.indexOf(this.head);
    const localM = new T.Matrix4().makeTranslation(0, this.fallback ? 1.72 : 1.615, 0.025);
    localM.premultiply(this.skeleton.boneInverses[headIdx]);
    localM.decompose(mount.position, mount.quaternion, mount.scale);
    this.head.add(mount);
    this.setIdentity(initialPlayer);
    this.reset();
    if (!this.fallback) {
      // Build the mocap lookup once, before the first collision.
      applyMovePose(this, 'stumble', 0, 0, this.moveOptions);
      this.resetMotion();
    }
  }

  reset() {
    this.setHeadMorph(null);
    this.knockdownKind = this.knockdownDir = null;
    this.fromPrep = this.freeThrow = false;
    this.ftBounce = this.ftGather = this.ftLift = this.ftRelease = this.heelLift = 0;
    const i = this.index % 5,
      s = this.index < 5 ? 1 : -1;
    this.x = this.simX = -s * [4, 2, 2, 6, 1][i];
    this.z = this.simZ = s * [0, -4, 4, 2, 0][i];
    this.yaw = this.facing = (s * PI) / 2;
    this.age = this.speed = this.jumpHeight = this.vx = this.vz = this.height = 0;
    this.action = 'idle_ready';
    this.defRole = null;
    this.hasBall = !this.index;
    this.ballHand = this.baseHand = 'R';
    this.awakened = this.hardHit = this.airborne = false;
    this.bump = this.cinema = this.sample = null;
    this.setSilhouette(false);
    this.resetMotion();
  }

  resetMotion() {
    restoreMovePose(this);
    if (this.moveRig) {
      this.moveRig.key = '';
      this.moveRig.fade = 1;
      this.moveRig.had = false;
    }
    this.cut = true;
    this.bumpAge = 0;
    this.reverse = false;
    this.sliding = false;
    this.leadDir = 1;
    this.contestSide = 'L';
    this.prevJumpHeight = this.peakJump = this.landingAmp = this.landingT = this.landingDip = 0;
    this.w ??= {};
    this.w.idle = 1;
    this.w.walk = this.w.jog = this.w.run = 0;
    this.phi = (this.index * 0.317) % 1;
    this.look = this.pitch = this.twist = this.ys = this.shuffle = this.recoil = this.recoilX = this.recoilZ = 0;
    const F = this.F ??= {};
    F.ax = F.az = F.x = F.z = F.ux = F.uz = F.go = F.stop = F.rev = F.low = F.fast = F.air = 0;
    for (const l of this.lock) {
      l.on = l.placed = false;
      l.w = l.st = l.up = l.step = l.width = 0;
      l.offset.setScalar(0);
    }
    this.prevSample = null;
    this.renderedSample = null;
  }

  setIdentity(p, teamColorOverride, secondaryColorOverride) {
    // Academy faces can require hashing the id. Reuse the lookup until its
    // inputs change, even when the server sends a fresh object every tick.
    const sourceId = idOf(p);
    const f = sourceId != null && sourceId === this.playerId && p.id === this._sourceId &&
      p.visualProfileId === this._visualProfileId ? this.profile : getPlayerVisualProfile(p);
    const id = sourceId ?? f.id;
    this._sourceId = p.id;
    this._visualProfileId = p.visualProfileId;
    const teamColor = f.kit?.primary ?? teamColorOverride ?? p.teamColor ?? f.teamColor,
      jerseyNum = f.kit ? f.jerseyNum : p.jerseyNum ?? p.jersey ?? p.num ?? p.number ?? f.jerseyNum;
    const pos = p.pos || p.position || f.pos;
    const heightCm = f.kit ? f.heightCm : p.heightCm || p.h || 190;
    const scale = tallScale(heightCm, pos);
    this.root.scale.setScalar(this.fallback ? heightCm / 190 : scale);
    this.pos = pos;
    this.hv = sat(((p.weightKg || f.weightKg) - 79) / 40);
    // Check the raw lettering fields before formatting names or building a cache key.
    const label = p.nameCn || p.name || p.playerName || (f.id === id ? f.name : p.nameEn);
    const mark = f.kit ? f.wordmark : p.wordmark || p.teamNameEn;
    const teamId = !f.kit && !mark ? p.teamId : null;
    const trim = f.kit?.secondary || secondaryColorOverride || p.secondaryColor || f.trim;
    if (this.playerId === id && this.profile === f && this.teamColor === teamColor &&
        this.jerseyNum === jerseyNum && this._label === label && this._mark === mark &&
        this._teamId === teamId && this._trim === trim) return;
    this._label = label;
    this._mark = mark;
    this._teamId = teamId;
    this._trim = trim;
    const name = label || String(jerseyNum);
    const wordmark = mark || teamId?.slice(teamId.lastIndexOf('_') + 1).toUpperCase() || f.wordmark;
    const key = [id, f.visualProfileId, teamColor, jerseyNum, name, wordmark, trim].join('|');
    if (key === this.identity) return;
    this.identity = key;
    this.profile = f;
    this.playerId = id;
    this.jerseyNum = jerseyNum;
    this.teamColor = teamColor;
    this.matRim.color.set(this.sideColor);
    if (this.fallback) {
      if (typeof document !== 'undefined')
        this.mat.map = createPlayerAtlas(teamColor, jerseyNum, this.index < 5, f.skin, ink, trim, this.mat.map);
      else this.mat.color.set(teamColor);
      return;
    }
    this.clearMeshes();
    this.outfit = this.cache.acquire(key, f, { name, jerseyNum, teamColor, wordmark, trim });
    const { parts, maps } = this.outfit;
    for (const [kind, geometry] of Object.entries(parts)) {
      const mat =
        kind === 'rim' ? this.matRim : createPlayerCelMaterial(kind, maps[kind] ?? null, kind === 'body' ? f.skin : 0xffffff);
      const mesh = new T.SkinnedMesh(geometry, mat);
      mesh.name = kind + 'Mesh';
      mesh.frustumCulled = false;
      mesh.bind(this.skeleton, this.bind);
      this.mount.add(mesh);
      this.meshes.push(mesh);
      if (kind !== 'rim') this.materials.push(mat);
      if (kind === 'kit') this.mat = mat;
      if (kind === 'face') this.faceMesh = mesh;
      if (kind === 'hair') this.hairMesh = mesh;
      if (kind === 'face' || kind === 'hair') mesh.visible = !this.headMorph;
    }
    this.setSilhouette(this.silhouette, this.silColor);
  }

  clearMeshes() {
    for (const m of this.meshes) m.removeFromParent();
    for (const m of this.materials) m.dispose();
    if (this.outfit) this.outfit.refs--;
    this.outfit = null;
    this.meshes.length = this.materials.length = 0;
  }

  setHeadMorph(kind, scale = 1) {
    const factory = morphFactories.get(kind) || (kind === 'camel' ? fallbackCamel : null);
    let morph = factory ? this.morphs.get(kind) : null;
    if (factory && !morph) {
      morph = factory();
      this.morphs.set(kind, morph);
      this.headMorphMount.add(morph.group);
    }
    if (morph !== this.headMorph) {
      if (this.headMorph) this.headMorph.group.visible = false;
      this.headMorph = morph;
      if (this.faceMesh) this.faceMesh.visible = !morph;
      if (this.hairMesh) this.hairMesh.visible = !morph;
      if (morph) {
        morph.group.visible = true;
        morph.setSun?.(this.morphSun);
        morph.setSilhouette?.(this.silhouette, this.silColor);
      }
    }
    if (morph) morph.group.scale.setScalar(scale);
  }

  disposeMorphs() {
    if (!this.morphs.size) return;
    this.setHeadMorph(null);
    for (const morph of this.morphs.values()) morph.dispose();
    this.morphs.clear();
  }

  setSilhouette(on, rimHex = 0xfbf0d9) {
    this.silhouette = !!on;
    this.silColor = rimHex;
    this.headMorph?.setSilhouette?.(on, rimHex);
    if (this.fallback) this.mat.color.set(on ? ink : this.mat.map ? 0xffffff : this.teamColor);
    for (const mat of this.materials) {
      mat.userData.cel.uSil.value = on ? 1 : 0;
      mat.userData.cel.uSilRim.value.set(rimHex);
    }
    this.matRim.color.set(on ? rimHex : this.sideColor);
  }

  setCinemaPose(o) {
    if (!!o !== !!this.cinema) this.resetMotion();
    this.cinema = o;
    if (!o) {
      this.simX = this.x;
      this.simZ = this.z;
      this.yaw = this.facing;
    }
  }

  sync(p, ball, first, speed = 1, teamColor, secondaryColor, newStep = true) {
    const changed = this.playerId !== idOf(p);
    if (changed) this.reset();
    this.setIdentity(p, teamColor, secondaryColor);
    const x = p.simX ?? p.x ?? this.x,
      z = p.simZ ?? p.z ?? this.z;
    const jump =
      first || changed || (!this.cinema && Math.hypot(x - this.x, z - this.z) > (12 * max(1, speed)) / 15 + 0.14);
    if (jump) this.resetMotion();
    if (newStep && this.renderedSample && !jump) {
      const last = this.renderedSample;
      const start = this.prevSample = this.segmentStart;
      start.id = this.playerId;
      start.x = this.simX;
      start.z = this.simZ;
      start.y = last.y;
      start.vx = last.vx;
      start.vz = last.vz;
      start.facing = last.facing;
      start.action = this.sample?.action;
      start.knockdownProgress = last.knockdownProgress;
    }
    this.sample = p;
    this.defRole = p.defRole ?? null;
    this.x = x;
    this.z = z;
    this.facing = p.facing ?? this.facing;
    if (jump) {
      this.simX = x;
      this.simZ = z;
      this.yaw = this.facing;
    }
    this.vx = p.vx || 0;
    this.vz = p.vz || 0;
    this.height = p.y || 0;
    const carrier = ball?.carrierId;
    this.hasBall = carrier == null ? !!p.hasBall : this.playerId === carrier ||
      (typeof this.playerId !== typeof carrier && String(this.playerId) === String(carrier));
    this.baseHand = p.ballHand === 'L' ? 'L' : 'R';
    this.awakened = !!p.awakened || p.hot > 0;
    const action = aliases[p.action] || p.action || (this.hasBall ? 'dribble_drive' : 'idle_ready');
    if (action === 'knockdown' || action === 'get_up') {
      this.knockdownKind = p.knockdownKind ?? this.knockdownKind;
      this.knockdownDir = p.knockdownDir ?? this.knockdownDir;
    } else this.knockdownKind = this.knockdownDir = null;
    if (action !== this.action) {
      this.fromPrep = this.action === 'free_throw_prep' && action === 'free_throw_shot';
      this.age = 0;
      this.airborne = false;
    }
    if (this.height > 0) this.airborne = true;
    this.action = action;
    if (p.contactBump && !this.bump) {
      const { dx, dz, intensity } = p.contactBump;
      this.triggerRecoil(dx, dz, intensity);
    }
    this.bump = p.contactBump;
  }

  triggerRecoil(dx = 0, dz = 0, intensity = 1) {
    const scale = intensity / (Math.hypot(dx, dz) || 1);
    this.recoil = intensity;
    this.bumpAge = 0;
    this.recoilX = dx * scale;
    this.recoilZ = dz * scale;
    this.hardHit = intensity > 0.87;
  }

  feel(vx, vz, dt) {
    const F = this.F,
      v = this.speed;
    if (this.cut || !dt) {
      F.vx = vx;
      F.vz = vz;
      return F;
    }
    let ax = (vx - F.vx) / dt,
      az = (vz - F.vz) / dt;
    const m = Math.hypot(ax, az),
      turn = (F.vx * vx + F.vz * vz) / max(0.01, v * Math.hypot(F.vx, F.vz)),
      rev = m > 3 ? max(
        ax * vx + az * vz < 0 ? sat((m * 0.11 - v - 0.1) / 0.3) : 0,
        sat(0.65 - turn) * sat(v / 2)
      ) : 0;
    F.vx = vx;
    F.vz = vz;
    if (m > 11) {
      ax *= 11 / m;
      az *= 11 / m;
    }
    F.ax = damp(F.ax, ax, 16, dt);
    F.az = damp(F.az, az, 16, dt);
    const a = Math.hypot(F.ax, F.az),
      q = max(0, a - 1) / max(1, a) / 9.8;
    const K = 210 - 70 * this.hv,
      c = 19 - 4 * this.hv;
    for (let h = dt; h > 1e-6; h -= 0.02) {
      const e = min(0.02, h);
      F.ux += ((F.ax * q - F.x) * K - F.ux * c) * e;
      F.uz += ((F.az * q - F.z) * K - F.uz * c) * e;
      F.x += F.ux * e;
      F.z += F.uz * e;
    }
    const f = (F.ax * vx + F.az * vz) / max(v, 0.15);
    F.go = damp(F.go, sat((f - 1.5) / 5) * sat((6.5 - v) / 3), 14, dt);
    F.stop = damp(F.stop, sat((-f - 1.8) / 5) * sat(0.1 + v / 3.5), 14, dt);
    F.rev = damp(F.rev, rev, 14, dt);
    F.fast = damp(F.fast, sat((v - 4) / 4), 14, dt);
    F.low = max(F.stop, F.rev * 0.9);
    F.air = 0.3 * F.fast * (1 - F.stop);
    return F;
  }

  locomotion(dt, action, face, vx, vz) {
    const fSin = sin(face),
      fCos = cos(face),
      fwdVel = vx * fSin + vz * fCos,
      latVel = vx * fCos - vz * fSin,
      v = (this.speed = action === 'set_screen' ? 0 : Math.hypot(vx, vz)),
      F = this.feel(vx, vz, dt);
    const defending = action === 'defensive_slide',
      activeSlide = defending && v <= 3.4 && !(abs(fwdVel) > abs(latVel) * 1.35 && v > 2.2);
    this.sliding = activeSlide;
    this.sealing = action === 'post_up' || (action === 'rebound_boxout' && this.jumpHeight <= 0.04);
    if (activeSlide || this.sealing) {
      this.latVel = latVel;
      this.fwdVel = fwdVel;
      if (abs(latVel) > 0.05 && Math.sign(latVel) !== this.leadDir) {
        // A change of direction must not swap the support and swing legs mid-step.
        if (!this.cut) this.shuffle = (this.shuffle + 0.5) % 1;
        this.leadDir = Math.sign(latVel);
      }
      const slideStride = (this.slideStride = (0.36 + 0.105 * min(v, 3.4)) * this.root.scale.y);
      this.shuffle = (this.shuffle + (dt * v) / max(0.28, slideStride)) % 1;
    }
    const vd = atan2(vx, vz),
      diff = abs(wrap(vd - face));
    this.reverse = !defending && diff > (this.reverse ? 1.65 : 2.05) && v < 3.3;
    const back = this.reverse ? -1 : 1;
    let body = face;
    if (
      !activeSlide &&
      !this.cinema &&
      v > 0.4 &&
      !facingActions.has(action)
    )
      body += wrap(vd + (back < 0 ? PI : 0) - face) * sat((v - 0.4) / 0.8);
    const d = wrap(body - this.yaw);
    if (this.cut || this.cinema) this.yaw = body;
    else if (dt) {
      const rate = this.profile.style === 'dribbler' ? 12.5 : 9;
      this.ys = clamp(clamp((d * (1 - Math.exp(-rate * dt))) / dt, -11, 11), this.ys - 150 * dt, this.ys + 150 * dt);
      this.yaw += this.ys * dt;
    }
    this.root.rotation.y = this.yaw;
    this.twist = damp(this.twist, clamp(wrap(face - this.yaw), -0.85, 0.85), 9, dt);
    if (this.fallback) return;
    restoreMovePose(this);
    if (this.savedValid) {
      for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.copy(this.saved[i]);
      this.hip.position.copy(this.savedHip);
    }
    const w = this.w,
      // The shuffle has its own two-axis foot cycle. Chase uses the full gait.
      g = activeSlide ? 0 : v / this.root.scale.y,
      walk = sat((g - 0.07) / 0.81),
      jog = sat((g - 1.12) / 1.55),
      run = sat((g - 2.8) / 1.0);
    const fade = this.cut ? 1 : 1 - Math.exp(-13 * dt);
    w.idle = lerp(w.idle, 1 - walk, fade);
    w.walk = lerp(w.walk, walk - jog, fade);
    w.jog = lerp(w.jog, jog - run, fade);
    w.run = lerp(w.run, run, fade);
    const sw = w.walk + w.jog + w.run;
    const base =
      (sw ? (w.walk * GAIT.walk.stride + w.jog * GAIT.jog.stride + w.run * GAIT.run.stride) / sw : GAIT.walk.stride) *
      this.root.scale.y;
    const style = gaitStyle[this.profile.style];
    const length = (stride(v, base, F, w, sw) * style) / (1 + 0.16 * this.hv);
    let cadence = min(3.15, v / length / (1 - F.air * cos((this.phi - GAIT.mid) * 4 * PI)));
    if (action === 'closeout_contest' && this.jumpHeight < 0.018 && v > 0.35) cadence *= 1.3;
    this.phi = (this.phi + back * cadence * dt + 2) % 1;
    for (const k of walkKeys) {
      const a = this.actions[k];
      a.setEffectiveWeight(w[k]);
      a.time = ((this.phi + GAIT[k].off) % 1) * assets.clips[k].duration;
    }
    const idle = this.actions.idle;
    idle.setEffectiveWeight(w.idle);
    idle.time = GAIT.up + 0.06 * (1 + sin(this.age * 2 + this.index));
    this.mixer.update(dt);
    for (let i = 0; i < this.bones.length; i++) this.saved[i].copy(this.bones[i].quaternion);
    this.savedHip.copy(this.hip.position);
    this.savedValid = true;
    this.head.scale.setScalar(1.16 / Math.sqrt(this.root.scale.y));
  }

  weigh(action, t, ball, dt, phase) {
    const F = this.F,
      sy = sin(this.yaw),
      cy = cos(this.yaw),
      k = this.hv * sat(this.speed / 3);
    const cross = action === 'crossover',
      drive = action === 'dribble_drive' || cross || (this.hasBall && action === 'idle_ready'),
      post = action === 'post_up',
      screen = action === 'set_screen',
      shoot = action === 'jump_shot';
    const shift = cross ? sin(PI * 2.5 * t) * smoothstep(t, 0, 0.08) : 0;
    const dip = shoot ? 0.145 * (1 - smoothstep(t, 0.06, 0.20))
      : action === 'dunk' ? 0.145 * (1 - smoothstep(t, 0.075, 0.245)) : 0;
    let low = (this.deny ? 0.058 : 0.045) * this.roleW;
    if (this.sliding) low = 0.088 + 0.012 * abs(sin(2 * PI * this.shuffle)) * sat(this.speed / 0.6);
    else if (screen) low = 0.088;
    else if (post || (action === 'rebound_boxout' && this.jumpHeight <= 0.04)) low = 0.095;
    else if (action === 'closeout_contest') low = 0.068 * (1 - sat(this.jumpHeight / 0.08));
    else if (drive) low = 0.063 + 0.022 * (1 - phase);
    const drop = this.freeThrow
      ? 0.042 + 0.025 * (1 - phase) + 0.093 * this.ftDip - 0.058 * this.ftLift
      : low + dip + this.landingDip + 0.075 * this.recoil +
      0.045 * F.go +
      0.11 * F.low +
      0.03 * F.fast +
      k * (0.018 + 0.017 * cos(4 * PI * (this.phi - GAIT.mid)));
    this.hip.position.y -= drop;
    this.hip.position.x += shift * 0.086;
    // During posing only refresh the ancestors read by the next rotation.
    // follow() propagates the final pose to the legs before foot placement.
    this.hip.parent.updateWorldMatrix(true, false);
    const forward = F.x * sy + F.z * cy,
      lateral = F.x * cy - F.z * sy,
      bank = F.rev * clamp(lateral * 2 + this.ys * 0.07, -1, 1);
    if (bank) spin(this.hip, up, 0.12 * bank);
    this.hip.updateWorldMatrix(false, false);
    this.spine.parent.updateWorldMatrix(false, false);
    axis.set(cy, 0, -sy);
    const hitSide = this.hitX * cy - this.hitZ * sy;
    const lean = this.freeThrow ? 0.06 + 0.09 * this.ftDip - 0.065 * this.ftLift :
      clamp(0.32 * forward, -0.28, 0.32) +
      (cross ? 0.27 : drive ? 0.24 : post ? -0.15 : screen ? 0.12 : 0.045) +
      0.08 * (this.landingDip / 0.12) + (screen ? 0.13 * this.recoil : 0) +
      0.46 * (this.hitX * sy + this.hitZ * cy);
    spin(this.spine, axis, lean);
    axis.set(sy, 0, cy);
    spin(
      this.spine,
      axis,
      this.freeThrow ? 0 : -0.33 * lateral - 0.32 * shift - 0.09 * bank - 0.47 * hitSide
    );
    const ballYaw = atan2(this.ballLocalX, this.ballLocalZ);
    const twist = this.freeThrow ? 0 : 0.7 * this.twist + 0.44 * shift + 0.08 * bank +
      0.33 * hitSide + 0.15 * this.recoil - 0.43 * (this.cinema?.elbowStrike || 0) +
      (post ? 0.42 : shoot ? 0.16 * (this.ballHand === 'R' ? 1 : -1) : 0) +
      clamp(ballYaw * 0.24, -0.26, 0.26) * this.roleW;
    this.spine.updateWorldMatrix(false, false);
    spin(this.chest, up, twist);
    this.chest.updateMatrixWorld(true);
    if (action === 'dunk' && this.jumpHeight > 0.14) {
      const tuckW = sat((this.jumpHeight - 0.14) / 0.45);
      axis.set(cy, 0, -sy);
      for (let j = 0; j < 2; j++) {
        // A positive rotation about local X carries a downward shin back toward -Z.
        this.legs[j][0].parent.updateWorldMatrix(false, false);
        spin(this.legs[j][0], axis, -(j ? 0.34 : 0.20) * tuckW);
        this.legs[j][0].updateWorldMatrix(false, false);
        spin(this.legs[j][1], axis, (j ? 0.58 : 0.44) * tuckW);
      }
    }
    if (!ball) return;
    vec.setFromMatrixPosition(this.head.matrixWorld);
    const dx = (ball.x ?? ball[0]) - vec.x,
      dz = (ball.z ?? ball[2]) - vec.z,
      far = Math.hypot(dx, dz);
    const yaw = wrap(atan2(dx, dz) - this.yaw - twist),
      range = 1.05 + 0.16 * this.roleW;
    this.look = damp(this.look, far < 0.35 ? 0 : clamp(yaw, -range, range) * (abs(yaw) > 2.4 ? 0.35 : 1), 8, dt);
    this.pitch = damp(this.pitch, clamp(atan2(vec.y - (ball.y ?? ball[1]), far), -0.55, 0.42) - lean * 0.62, 9, dt);
    spin(this.neck, up, 0.45 * this.look);
    this.neck.updateWorldMatrix(false, false);
    spin(this.head, up, 0.55 * this.look);
    spin(this.neck, axis.set(cy, 0, -sy), this.pitch);
  }

  basketball(action, t, phase) {
    const cross = action === 'crossover',
      shoot = action === 'jump_shot',
      dunk = action === 'dunk',
      aiming = this.cinema?.armsAim;
    const two = this.cinema?.twoHand ?? (this.pos === 'C' || this.pos === 'PF');
    for (let j = 0; j < 2; j++) {
      const [arm, elbow, hand, fingers] = this.arms[j],
        s = j ? -1 : 1,
        side = j ? 'R' : 'L',
        main = side === this.ballHand,
        contest = side === this.contestSide;
      const target = aiming?.[side] ?? (main && (aiming?.isVector3 || Array.isArray(aiming)) ? aiming : null);
      let x = 0.19, y = 1.14, z = 0.32,
        px = s * 0.44, py = -1, pz = -0.55,
        wrist = 0, flick = 0, weight = 1;
      if (this.freeThrow) {
        const lift = this.ftLift, release = this.ftRelease, gather = this.ftGather;
        x = lerp(main ? 0.32 : 0.28, main ? 0.086 : 0.116, gather);
        y = lerp(main ? 0.86 + 0.17 * phase : 1.03, 1.116 - this.ftDip * 0.098, gather);
        z = 0.35 + 0.035 * (1 - phase);
        px = s * 0.14;
        py = -0.72;
        pz = lerp(-0.52, 0.91, lift);
        if (main) {
          y += 0.816 * lift + 0.07 * release;
          z -= 0.12 * lift - 0.093 * release;
          wrist = lerp(lerp(0.3 - 0.46 * phase, -0.83, gather), 1.22, release);
        } else {
          x += 0.065 * lift + 0.085 * release;
          y += 0.71 * lift - 0.085 * release;
          z -= 0.088 * lift;
          wrist = -0.3 - 0.55 * lift;
          flick = -s * 0.13;
        }
      } else if (cross || action === 'dribble_drive' || (this.hasBall && action === 'idle_ready')) {
        if (main) {
          x = cross ? 0.06 + 0.28 * phase : 0.34;
          y = cross ? 0.72 + 0.32 * phase : 0.78 + 0.30 * smoothstep(phase, 0.12, 0.95);
          z = cross ? 0.36 + 0.09 * (1 - phase) : 0.34 + 0.08 * (1 - phase);
          wrist = lerp(0.48, -0.32, smoothstep(phase, 0.15, 0.92));
          px = s * 0.42;
          py = -0.92;
          pz = -0.58;
        } else {
          x = cross ? 0.24 + 0.10 * phase : 0.34;
          y = cross ? 0.95 + 0.13 * phase : 1.08;
          z = cross ? 0.33 : 0.30;
          px = s * 0.62;
          py = -0.68;
          pz = -0.52;
        }
      } else if (shoot) {
        const lift = smoothstep(t, 0.09, 0.28),
          rel = smoothstep(t, 0.25, 0.36);
        weight = 1 - smoothstep(t, 0.64, 0.85);
        if (main) {
          x = 0.105;
          y = 1.24 + 0.64 * lift + 0.07 * rel;
          z = 0.36 - 0.14 * lift + 0.04 * rel;
          px = s * 0.06;
          py = -0.65;
          pz = 0.88;
          wrist = lerp(-0.88, 1.05, rel);
        } else {
          x = 0.13 + 0.06 * lift;
          y = 1.25 + 0.44 * lift;
          z = 0.35 - 0.10 * lift;
          wrist = -0.26;
        }
      } else if (dunk) {
        if (main || two) {
          const reach = smoothstep(t, 0.17, 0.43);
          x = 0.17;
          y = lerp(1.66, 1.98, reach);
          z = lerp(-0.22, 0.28, reach);
          wrist = 0.85 * smoothstep(t, 0.36, 0.5);
        } else {
          x = 0.44;
          y = 1.28;
          z = 0.14;
          px = s * 0.65;
          py = -0.75;
          pz = -0.45;
        }
      } else if (action === 'pass') {
        const fire = smoothstep(t, 0.038, 0.2);
        x = 0.1 + 0.086 * fire;
        y = 1.19 + 0.08 * fire;
        z = 0.24 + 0.39 * fire;
        px = s;
        wrist = 0.51 * fire;
        flick = s * 0.42 * fire;
      } else if (action === 'set_screen') {
        x = -0.115;
        y = 1.22 + j * 0.065;
        z = 0.24;
        px = s * 0.85;
        py = -0.75;
        pz = -0.35;
      } else if (this.sliding) {
        if (contest) {
          const microX = clamp(s * this.ballLocalX * 0.05, -0.024, 0.044),
            microY = clamp((this.ballY - 1.2) * 0.07, -0.03, 0.08) + 0.024 * sin(t * 4.2);
          x = 0.22 + microX;
          y = 1.48 + microY;
          z = 0.34;
          px = s * 0.38;
          py = -0.92;
          pz = -0.25;
          wrist = -0.35;
        } else {
          const digReach = 0.054 * sat(1.2 - this.ballY) * sat(this.ballLocalZ * 2);
          x = 0.34;
          y = 1.02 + 0.025 * sin(t * 5.2 + 1.1);
          z = 0.32 + digReach;
          px = s * 0.55;
          py = -0.68;
          pz = -0.58;
          wrist = 0.16;
          flick = -s * 0.24;
        }
      } else if (action === 'post_up') {
        if (main) {
          x = this.hasBall ? 0.28 : 0.26;
          y = this.hasBall ? 0.96 + 0.22 * phase : 1.54 + 0.035 * sin(t * 5);
          z = this.hasBall ? 0.32 : 0.34;
          wrist = this.hasBall ? 0 : -0.35;
        } else {
          x = 0.33;
          y = 1.14;
          z = 0.22;
          px = s * 0.68;
          py = -0.62;
          pz = -0.68;
        }
      } else if (action === 'rebound_boxout') {
        if (this.jumpHeight > 0.04) {
          x = 0.17;
          y = 1.88 + 0.08 * sat(this.jumpHeight / 0.45);
          z = 0.24;
          px = s * 0.32;
          py = -0.55;
          pz = 0.62;
          wrist = -0.45;
        } else {
          x = 0.36;
          y = 1.08 + 0.024 * sin(t * 5 + s);
          z = 0.24;
          px = s * 0.72;
          py = -0.58;
          pz = -0.76;
        }
      } else if (action === 'closeout_contest') {
        const up = this.jumpHeight > 0.05;
        if (main) {
          const rise = smoothstep(t, 0.02, 0.16);
          x = 0.16;
          y = lerp(1.52, up ? 1.94 : 1.90, rise);
          z = 0.28;
          px = s * 0.26;
          py = -0.45;
          pz = 0.55;
          wrist = -0.38;
        } else {
          x = 0.28;
          y = 1.16 + (up ? 0.10 : 0);
          z = 0.24;
          px = s * 0.55;
          py = -0.82;
          pz = -0.52;
          wrist = 0.06;
        }
      } else if (action === 'celebrate') {
        x = main ? 0.20 : 0.36;
        y = main ? 1.92 : 1.78;
        z = 0.20;
        px = s;
      } else if (this.roleW) {
        weight = 0.92 * this.roleW;
        if (this.deny && contest) {
          x = 0.38;
          y = 1.34 + 0.022 * sin(t * 3.8);
          z = 0.28;
          px = s * 0.42;
          py = -0.82;
          pz = -0.45;
          wrist = -0.28;
          weight = 0.94 * this.roleW;
        } else if (this.deny) {
          x = 0.24;
          y = 1.05;
          z = 0.25;
          px = s * 0.45;
          py = -0.82;
          pz = -0.58;
        } else {
          x = 0.26 + 0.014 * sin(t * 2.4 + s);
          y = (this.role === 'drop' ? 1.16 : 1.12) + 0.016 * sin(t * 2.1 + s);
          z = 0.27;
          px = s * 0.45;
          py = -0.85;
          pz = -0.55;
        }
      } else if (!target && !(j && this.cinema?.elbowStrike)) continue;
      goal.set(s * x, y, z).applyMatrix4(this.root.matrixWorld);
      if (target) {
        if (target.isVector3) goal.copy(target);
        else goal.fromArray(target);
        weight = 1;
      } else if (dunk && (main || two) && this.jumpHeight > 0.12 && goal.distanceTo(rim) < 1.2) {
        goal.lerp(rim, smoothstep(t, 0.17, 0.43));
      }
      if (weight <= 1e-4) continue;
      pole.set(px, py, pz).applyQuaternion(this.root.quaternion);
      solveTwoBoneWorld(arm, elbow, hand, goal, pole, weight);
      // Fade wrist control together with the elbow so the last frame matches mocap.
      vec.setFromMatrixPosition(hand.matrixWorld);
      goal.set(flick, -sin(wrist), cos(wrist)).applyQuaternion(this.root.quaternion).add(vec);
      aimBoneWorld(hand, fingers, goal, weight * (this.freeThrow ? 1 : shoot || dunk || action === 'pass' ? 0.93 : 0.57));
      const strike = j && this.cinema?.elbowStrike;
      if (strike > 0) {
        // The wrist stays in front of the sternum. Drive the elbow, not the fist.
        goal.set(-0.058, 1.31, 0.225).applyMatrix4(this.root.matrixWorld);
        pole.set(-0.95, 0.27, 0.81).applyQuaternion(this.root.quaternion);
        const hit = this.cinema.elbowTarget;
        if (hit) {
          if (hit.isVector3) vec.copy(hit);
          else vec.fromArray(hit);
          pole.addScaledVector(vec.sub(axis.setFromMatrixPosition(arm.matrixWorld)).normalize(), 1.45);
        }
        solveTwoBoneWorld(arm, elbow, hand, goal, pole, strike);
        goal.set(0.095, 1.36, 0.19).applyMatrix4(this.root.matrixWorld);
        aimBoneWorld(hand, fingers, goal, strike);
      }
    }
  }

  follow(poseKey, dt, role, hand) {
    if (this.cut) this.transition = 0;
    else if (this.lastAction !== poseKey || this.lastRole !== role || this.lastHand !== hand) {
      const action = this.cinema?.action ?? this.action;
      const quick = this.freeThrow || action === 'jump_shot' || action === 'dunk' || action === 'screen_hit_stagger' ||
        action === 'closeout_contest' || action === 'rebound_boxout';
      this.transition = this.blendTime = poseKey === 'stumble' && this.moveOptions.weight < 1 ? 0.036 :
        this.freeThrow && this.fromPrep ? 0.03 :
        quick ? 0.105 : action === 'idle_ready' ? 0.15 : 0.135;
    }
    // Consume the remaining fraction of a smoothstep, even if a new action
    // interrupts the blend. Keep the hip translation on that same curve.
    const left = this.transition;
    this.transition = max(0, left - dt);
    const k = this.transition > 0
      ? 1 - smoothstep(this.transition, 0, this.blendTime) / smoothstep(left, 0, this.blendTime)
      : 1;
    if (k < 1) this.hip.position.lerp(this.lastHip, 1 - k);
    this.lastHip.copy(this.hip.position);
    const maxAngle = dt * 23;
    const threshold = cos(min(PI, max(1e-5, maxAngle)) / 2);
    for (let i = 0; i < this.bones.length; i++) {
      const q = this.bones[i].quaternion,
        last = this.lastPose[i];
      if (!this.cut) {
        const dot = abs(last.dot(q));
        const amount = dot < threshold ? min(k, maxAngle / (2 * Math.acos(dot))) : k;
        if (amount < 1) q.slerp(last, 1 - amount);
      }
      last.copy(q);
    }
    this.lastAction = poseKey;
    this.lastRole = role;
    this.lastHand = hand;
    this.hip.updateMatrixWorld(true);
  }

  sole(j) {
    const leg = this.legs[j],
      a = leg[1].matrixWorld.elements,
      b = leg[2].matrixWorld.elements,
      c = leg[3].matrixWorld.elements,
      p = assets.soles[j];
    let y = Infinity;
    for (let i = 0; i < p.length; i += 12) {
      const h = a[1] * p[i] + a[5] * p[i + 1] + a[9] * p[i + 2] + a[13] * p[i + 3] +
        b[1] * p[i + 4] + b[5] * p[i + 5] + b[9] * p[i + 6] + b[13] * p[i + 7] +
        c[1] * p[i + 8] + c[5] * p[i + 9] + c[9] * p[i + 10] + c[13] * p[i + 11];
      if (h < y) y = h;
    }
    return y - this.floorY;
  }

  leg(j, target, q, outward = 0.18) {
    const [u, k, f] = this.legs[j];
    pole.set(j ? -outward : outward, 0, 1).applyQuaternion(this.root.quaternion);
    solveTwoBoneWorld(u, k, f, target, pole, 1, q);
  }

  // Rotate the ankle around the planted toe until the leg can reach it.
  // Re-measure the shoe after each trial pitch. The animated sole height is
  // invalid once the foot is held at a different world rotation.
  plantedAnkle(j, angle) {
    const L = this.lock[j],
      [, , f, b] = this.legs[j];
    tilt.setFromAxisAngle(rollAxis, angle);
    rotation.multiplyQuaternions(tilt, L.q);
    f.quaternion.multiplyQuaternions(parent, rotation);
    b.quaternion.copy(L.toeQ);
    f.updateMatrixWorld(true);
    ankleOffset.setFromMatrixPosition(f.matrixWorld).sub(vec.setFromMatrixPosition(b.matrixWorld));
    ankle.set(
      L.p.x + ankleOffset.x,
      f.matrixWorld.elements[13] + SOLE_CLEARANCE + L.up - this.sole(j),
      L.p.z + ankleOffset.z
    );
    L.p.y = ankle.y - ankleOffset.y;
  }

  plant(dt, action, free) {
    const hs = this.root.scale.y,
      v = this.speed,
      sy = sin(this.yaw),
      cy = cos(this.yaw);
    const screen = action === 'set_screen',
      slide = this.sliding,
      shuffle = slide || this.sealing,
      stand = screen || v < (shuffle ? 0.035 : 0.24),
      stance = shuffle || stand,
      outward = shuffle || screen || action === 'rebound_boxout' ? 0.34 : 0.18;
    const width = this.freeThrow ? 0.126 : screen ? 0.24 : slide ? 0.215 : this.sealing ? 0.235 :
      this.roleW ? (this.deny ? 0.185 : 0.175) : 0.152;
    const dirX = shuffle ? this.latVel / max(v, 1e-4) : 0,
      dirZ = shuffle ? this.fwdVel / max(v, 1e-4) : 0,
      stepSpan = shuffle ? this.slideStride * sat(v / 0.35) : 0;
    const pivot = this.F.low > 0.15 || abs(this.ys) > 1.6;
    const floor = this.floorY;
    const clip = this.w.run > this.w.jog ? 'run' : this.w.jog > this.w.walk ? 'jog' : 'walk';
    // Solve the support leg first. On cuts its locked footprint can differ
    // from the constant-velocity prediction used for the swing trajectory.
    const rightFirst = shuffle && !stand && (this.shuffle < 0.5) !== (this.leadDir > 0);
    let below = Infinity;
    for (let i = 0; i < 2; i++) {
      const j = rightFirst ? 1 - i : i,
        L = this.lock[j],
        s = j ? -1 : 1,
        [u, k, f, b] = this.legs[j];
      foot.setFromMatrixPosition(f.matrixWorld);
      toe.setFromMatrixPosition(b.matrixWorld);
      worldRotation(f, rotation);
      const vf = dt ? Math.hypot(foot.x - L.last.x, foot.z - L.last.z) / dt : 0;
      L.last.copy(foot);
      const grounded = !free && this.jumpHeight < 0.018;
      if (!grounded) {
        L.on = L.placed = false;
        L.w = L.up = L.st = L.step = L.width = 0;
        L.offset.setScalar(0);
        below = min(below, this.sole(j));
        continue;
      }
      const low = toe.y - floor < (L.on ? 0.125 : 0.105) * hs;
      let contact =
        stand ||
        (low &&
          (GAIT[clip].st[j][Math.floor(this.phi * 48)] || vf < max(1.1, v * (L.on ? 1.1 : 0.94)) || (pivot && L.on)));
      let lift = 0;
      if (stance) {
        // Use the neutral shoe pitch even if the outgoing run clip is at toe-off.
        rotation.multiplyQuaternions(this.root.quaternion, GAIT.feet[j].q);
        f.quaternion.multiplyQuaternions(worldRotation(k, parent).invert(), rotation);
        b.quaternion.copy(GAIT.feet[j].toeQ);
        f.updateMatrixWorld(true);
        toe.setFromMatrixPosition(b.matrixWorld);
        const lead = s === this.leadDir,
          p = (this.shuffle + (lead ? 0 : 0.5)) % 1,
          q = sat(2 * p - 1),
          swing = smoothstep(q, 0, 1),
          travel = stepSpan * (p < 0.5 ? 0.25 - p : swing * 0.5 - 0.25);
        const stagger = this.freeThrow ? (j === (this.ballHand === 'L' ? 0 : 1) ? 0.063 : -0.057)
          : slide ? (lead ? 0.055 : -0.048) : s * (this.deny && this.roleW ? 0.052 : 0.033);
        const dx = s * width * hs + dirX * travel,
          dz = stagger * hs + dirZ * travel;
        const x = this.root.position.x + dx * cy + dz * sy,
          z = this.root.position.z - dx * sy + dz * cy;
        toe.x += x - foot.x;
        toe.z += z - foot.z;
        foot.x = x;
        foot.z = z;
        contact = stand || p < 0.5;
        if (!contact) {
          // Carry any pivot/velocity correction out of toe-off, then converge
          // on the next footprint without moving the locked support foot.
          if (L.on) L.offset.subVectors(L.p, toe);
          foot.x += L.offset.x * (1 - swing);
          foot.z += L.offset.z * (1 - swing);
          lift = (0.052 + 0.024 * sat(v / 2.8)) * sin(PI * q) * sat(v / 0.35);
        }
      }
      const wasLocked = L.on;
      if (contact && (stance || L.on || L.w < 0.15)) {
        if (!L.on) {
          L.p.copy(toe);
          L.q.copy(rotation);
          L.toeQ.copy(b.quaternion);
          L.on = true;
          L.width = stance ? width : 0;
        }
        const e = Math.hypot(L.p.x - toe.x, L.p.z - toe.z);
        if (stand && (L.width !== width || L.st || (!screen && e > 0.083)) && !this.lock[1 - j].st) {
          if (!L.st) L.from.copy(L.p);
          L.st = min(1, L.st + dt / (screen ? 0.095 : 0.16));
          L.p.lerpVectors(L.from, toe, smoothstep(L.st, 0, 1));
          L.up = sin(PI * L.st) * min(0.056, 0.023 + e * 0.2) * hs;
          L.q.slerp(rotation, sat(dt * 18));
          if (L.st >= 1) {
            L.st = L.up = 0;
            L.width = width;
          }
        } else if (e > (stand ? 0.45 : 0.36)) L.on = false;
      } else L.on = false;
      if (!L.on || !stand) L.st = L.up = 0;
      L.w = L.on ? 1 : stance ? 0 : max(0, L.w - dt * (pivot ? 16 : 13));
      L.step = stance ? 0 : damp(L.step, !L.on && L.w > 0.02 ? 1 : 0, 20, dt);
      const w = L.w;
      const minHeight = this.sole(j);
      goal.copy(foot);
      goal.y +=
        (stance ? SOLE_CLEARANCE - minHeight : max(0, SOLE_CLEARANCE - minHeight)) + lift + 0.047 * L.step;
      if (shuffle && !stand && (!L.on || !wasLocked)) {
        // A reversal can change the predicted landing point mid-stride.
        // Limit only the free foot, never translate an existing floor lock.
        if (L.placed) {
          const distance = goal.distanceTo(L.ankle);
          if (distance > 0) goal.lerp(L.ankle, 1 - min(1, dt * (3.4 + 2.2 * v) / distance));
        }
        if (i === 1) {
          const support = this.lock[1 - j].ankle;
          const gap = s * ((goal.x - support.x) * cy - (goal.z - support.z) * sy);
          const push = s * max(0, 0.07 * hs - gap);
          goal.x += push * cy;
          goal.z -= push * sy;
        }
        if (L.on) {
          L.p.x += goal.x - foot.x;
          L.p.z += goal.z - foot.z;
        }
      }
      if (w > 0) {
        const reach =
          (hipWorld.setFromMatrixPosition(u.matrixWorld).distanceTo(axis.setFromMatrixPosition(k.matrixWorld)) +
            axis.distanceTo(temp.setFromMatrixPosition(f.matrixWorld))) *
          0.999;
        worldRotation(k, parent).invert();
        restFoot.copy(rotation);
        rollAxis.set(cy, 0, -sy);
        this.plantedAnkle(j, this.heelLift);
        if (hipWorld.distanceTo(ankle) > reach) {
          let lo = this.heelLift,
            hi = 1.07;
          this.plantedAnkle(j, hi);
          if (hipWorld.distanceTo(ankle) <= reach) {
            for (let n = 0; n < 7; n++) {
              const mid = (lo + hi) * 0.5;
              this.plantedAnkle(j, mid);
              if (hipWorld.distanceTo(ankle) > reach) lo = mid;
              else hi = mid;
            }
            this.plantedAnkle(j, hi);
          } else {
            // No solution at full toe-off. Enter swing before the knee
            // straightens rather than dragging a locked foot behind the hip.
            L.on = false;
            L.w = min(0.92, L.w);
            this.plantedAnkle(j, clamp((hipWorld.distanceTo(ankle) - reach) * 7, 0.18, 0.87));
          }
        }
        rotation.slerp(restFoot, 1 - L.w);
        goal.lerp(ankle, L.w);
      }
      this.leg(j, goal, rotation, outward);
      let soleY = this.sole(j);
      if (soleY < SOLE_CLEARANCE) {
        goal.setFromMatrixPosition(f.matrixWorld);
        goal.y += SOLE_CLEARANCE - soleY;
        this.leg(j, goal, rotation, outward);
        soleY = this.sole(j);
      }
      below = min(below, soleY);
      L.ankle.setFromMatrixPosition(f.matrixWorld);
      L.placed = true;
    }
    const clearance = SOLE_CLEARANCE + (free ? 0.009 : 0.00001);
    if (below < clearance) {
      this.root.position.y += clearance - below;
      this.root.updateMatrixWorld(true);
    }
  }

  groundFall() {
    const floor = this.floorY, scale = this.root.scale.y;
    let gap = min(
      this.hip.matrixWorld.elements[13] - floor - 0.101 * scale,
      this.spine.matrixWorld.elements[13] - floor - 0.095 * scale,
      this.chest.matrixWorld.elements[13] - floor - 0.1 * scale,
      this.head.matrixWorld.elements[13] - floor - 0.095 * scale,
      this.headMorphMount.matrixWorld.elements[13] - floor - 0.116 * scale
    );
    for (let j = 0; j < 2; j++) {
      const arm = this.arms[j], lock = this.lock[j];
      gap = min(gap, arm[0].parent.matrixWorld.elements[13] - floor - 0.06 * scale,
        arm[0].matrixWorld.elements[13] - floor - 0.06 * scale,
        arm[1].matrixWorld.elements[13] - floor - 0.043 * scale,
        arm[2].matrixWorld.elements[13] - floor - 0.034 * scale,
        this.legs[j][1].matrixWorld.elements[13] - floor - 0.062 * scale,
        this.sole(j) - SOLE_CLEARANCE);
      lock.on = lock.placed = false;
      lock.w = lock.st = lock.step = lock.up = lock.width = 0;
      lock.offset.setScalar(0);
    }
    // Only settle while prone. Pulling a falling hip toward the floor during
    // takeoff would erase the impact arc, as would grounding by the feet.
    const settle = 1 - smoothstep(this.hip.position.y, 0.235, 0.46);
    this.root.position.y -= gap < 0 ? gap : gap * settle;
    this.root.updateMatrixWorld(true);
  }

  update(dt, time, v, sun, ball, phase = 1, sample = this.sample, lead = 0) {
    const o = this.cinema,
      a = o?.action ?? this.action,
      t = o?.actionTime ?? (this.age += dt);
    const root = this.root;
    this.floorY = v.floorY;
    const velX = sample?.vx ?? this.vx,
      velZ = sample?.vz ?? this.vz;
    if (a === 'knockdown' || a === 'get_up' || a === 'free_throw_prep' || a === 'free_throw_shot') lead = 0;
    this.simX = (sample?.simX ?? sample?.x ?? this.x) + velX * lead;
    this.simZ = (sample?.simZ ?? sample?.z ?? this.z) + velZ * lead;
    const sx = abs(this.simX) > 12.425 ? 1 : (v.length * 0.5 - 1.575) / 12.425,
      sz = v.width / 15;
    let vx = v.alongX ? velX * sx : velZ * sz,
      vz = v.alongX ? velZ * sz : -velX * sx;
    let face = o?.yaw ?? (sample?.facing ?? this.facing) + (v.alongX ? 0 : PI / 2) + (a === 'post_up' ? PI : 0);
    if (o?.position) {
      const p = o.position;
      const x = p.x ?? p[0],
        z = p.z ?? p[2];
      vx = this.cut || !dt ? 0 : (x - root.position.x) / dt;
      vz = this.cut || !dt ? 0 : (z - root.position.z) / dt;
      root.position.set(x, v.floorY, z);
    } else mapSimToVenueWorld(v, this.simX, 0, this.simZ, root.position);
    const down = a === 'knockdown' || a === 'get_up';
    const ft = this.freeThrow = a === 'free_throw_prep' || a === 'free_throw_shot';
    const kind = sample?.knockdownKind ?? this.knockdownKind;
    mapSimDirToWorld(v, this.recoilX, this.recoilZ, vec);
    this.hitX = vec.x;
    this.hitZ = vec.z;
    rim.fromArray(this.side === 'home' ? v.rimPlus : v.rimMinus);
    this.heelLift = 0;
    if (down || ft || floorClips.has(o?.moveClip)) vx = vz = 0;
    if (down) {
      const kd = sample?.knockdownDir ?? this.knockdownDir;
      if (kd && (kd.x || kd.z)) {
        mapSimDirToWorld(v, kd.x, kd.z, vec);
        face = kind === 'screen_hit' ? atan2(-vec.x, -vec.z) : atan2(vec.x, vec.z);
      }
    } else if (ft) {
      face = atan2(rim.x - root.position.x, rim.z - root.position.z);
      // The release snapshot is only one tick long. Wind up in the last
      // quarter of prep, then extend through the actual flight boundary.
      const prep = a === 'free_throw_prep';
      const clock = prep ? min(1, t) : (this.fromPrep ? 1 : 0.76) + t;
      this.ftGather = smoothstep(clock, 0.42, 0.65);
      this.ftBounce = phase = lerp(abs(cos(PI * 2 * clock)), 1, this.ftGather);
      this.ftDip = smoothstep(clock, 0.63, 0.8) * (1 - smoothstep(clock, 0.8, 1.02));
      this.ftLift = smoothstep(clock, 0.81, 1.05);
      this.ftRelease = smoothstep(clock, 1.02, 1.13);
      this.heelLift = 0.218 * smoothstep(clock, 0.9, 1.065) * (1 - smoothstep(clock, 1.18, 1.46));
    }
    if (down || ft) {
      this.yaw = face;
      this.ys = this.twist = 0;
    }
    // A grounded closeout or box-out is not itself a request to jump.
    const maxJump = a === 'jump_shot' ? 0.62 : a === 'dunk' ? 0.95 : 0;
    if (sample?.y > 0) this.airborne = true;
    this.jumpHeight = down || ft ? 0 : max(
      0,
      o?.y ??
        (this.airborne
          ? ((sample?.y ?? this.height) * v.rimHeightAboveSurface) / 3.05
          : maxJump * sin(PI * sat((t - 0.115) / 0.535)))
    );
    this.peakJump = max(this.peakJump, this.jumpHeight);
    // At high refresh rates there may be several samples in the 25–40 mm band.
    if (this.peakJump > 0.04 && this.prevJumpHeight > 0.025 && this.jumpHeight <= 0.025) {
      this.landingAmp = clamp(0.055 + this.peakJump * 0.11, 0.055, 0.145);
      this.landingT = this.peakJump = 0;
    }
    this.prevJumpHeight = this.jumpHeight;
    if (this.jumpHeight > 0.04) this.landingAmp = 0;
    const u = sat((this.landingT += dt) / 0.24);
    this.landingDip = this.landingAmp && u < 1 ? this.landingAmp * sin(PI * u) * Math.exp(-2.2 * u) : 0;
    root.position.y += this.jumpHeight;
    // An explicit hand from the simulation already includes its crossover switch.
    this.ballHand =
      o?.ballHand ??
      (a === 'crossover' && !sample?.ballHand && Math.floor(t * 2.5 + 0.5) % 2
        ? this.baseHand === 'R'
          ? 'L'
          : 'R'
        : sample?.ballHand ?? this.baseHand);
    // The standalone card viewer can override the team outline after construction.
    if (this.tintSource !== this.sideColor) this.sideTint.set(this.tintSource = this.sideColor);
    if (!this.silhouette) this.matRim.color.copy(this.sideTint);
    if (this.awakened && !this.silhouette) this.matRim.color.multiplyScalar(1 + 0.095 * sin(time * 9));
    for (const mat of this.materials) {
      mat.userData.cel.uSun.value.copy(sun);
      mat.userData.cel.uAwaken.value = this.awakened ? 1 : 0;
    }
    this.locomotion(dt, a, face, vx, vz);
    this.morphSun.copy(sun);
    if (this.headMorph) {
      this.headMorph.setSun?.(sun);
      this.headMorph.update?.(o?.morphTime ?? time, this.speed, o?.camelRoar ?? 0, dt);
    }
    const defRole = (this.role = o?.defRole ?? sample?.defRole ?? this.defRole ?? null);
    this.deny = defRole === 'deny' || defRole === 'chaser';
    const offBall = !this.hasBall && (this.deny || defRole === 'help_shell' || defRole === 'drop');
    this.roleW = !offBall ? 0 : a === 'idle_ready' ? 1 :
      a === 'jog' ? 1 - smoothstep(this.speed, this.deny ? 1.1 : 1.05, 1.95) : 0;
    const dx = (ball?.x ?? ball?.[0] ?? root.position.x) - root.position.x,
      dz = (ball?.z ?? ball?.[2] ?? root.position.z) - root.position.z;
    this.ballLocalX = dx * cos(this.yaw) - dz * sin(this.yaw);
    this.ballLocalZ = dx * sin(this.yaw) + dz * cos(this.yaw);
    this.ballY = (ball?.y ?? ball?.[1] ?? v.floorY + 1.2) - v.floorY;
    if (this.ballLocalX > 0.22) this.contestSide = 'L';
    else if (this.ballLocalX < -0.22) this.contestSide = 'R';
    if (this.fallback) {
      for (let j = 0; j < 2; j++) {
        const k = j * 3,
          pump = (j ? -1 : 1) * sin(t * 10) * min(0.5, this.speed * 0.1);
        this.bones[5 + k].rotation.x = ft ? -1.04 - 1.67 * this.ftLift : maxJump ? -2.7 : -0.48 + pump;
        this.bones[6 + k].rotation.x = -0.68;
        this.bones[11 + k].rotation.x = -pump;
      }
      const fall = down ? sat(sample?.knockdownProgress ?? 0) : 0;
      const prone = !down ? 0 : a === 'knockdown' ? smoothstep(fall, 0, 0.48) : 1 - smoothstep(fall, 0, 1);
      this.bones[0].rotation.x = (kind === 'screen_hit' ? -1 : 1) * prone * PI / 2;
      this.bones[0].position.y = 0.94 - 0.77 * prone;
      root.updateMatrixWorld(true);
      this.cut = false;
      return;
    }
    const gaze = o?.lookTarget ?? (ft || this.hasBall || a === 'jump_shot' || a === 'dunk' ? rim : ball);
    phase = sat(o?.phase ?? phase);
    this.weigh(a, t, gaze, dt, phase);
    this.basketball(a, t, phase);
    let move = o?.moveClip ?? (a === 'screen_hit_stagger' ? 'stumble' :
      a === 'celebrate' ? celebrations[this.index % 3] : null);
    let moveTime = o?.moveTime ?? t;
    const opts = this.moveOptions;
    opts.cut = this.cut;
    opts.weight = o?.weight ?? 1;
    opts.mirror = o?.mirror ?? (!down && this.recoilX * cos(this.facing) - this.recoilZ * sin(this.facing) < 0);
    if (down) {
      const prog = sat(sample?.knockdownProgress ?? t);
      if (a === 'get_up') {
        move = kind === 'hard_foul' ? 'upfront' : 'upback';
        moveTime = prog * (move === 'upfront' ? 1.32 : 1.48);
      } else {
        const fall = falls[kind] ?? defaultFall;
        move = prog < fall.split ? fall.clip : 'writhe';
        moveTime = prog < fall.split ? lerp(fall.start, fall.end, prog / fall.split)
          : fall.rest * (prog - fall.split) / (1 - fall.split);
      }
    } else if (!o && this.hardHit && this.recoil > 0.52 && !ft && a !== 'jump_shot' && a !== 'dunk' &&
        a !== 'celebrate' && this.jumpHeight < 0.018) {
      move = 'stumble';
      moveTime = 0.18 + this.bumpAge * 2.4;
      opts.weight = clamp((this.recoil - 0.46) * 1.15, 0, 0.58);
      opts.cut = true;
    }
    applyMovePose(this, move, moveTime, dt, opts);
    const pose = a === 'defensive_slide' && !this.sliding ? 'defensive_chase' :
      a === 'rebound_boxout' && this.jumpHeight > 0.04 ? 'rebound_reach' : a;
    const hand = this.sliding || (this.deny && this.roleW) ? this.contestSide :
      a === 'crossover' || a === 'dribble_drive' || a === 'idle_ready' && this.hasBall ? this.ballHand : '';
    this.follow(move || pose, dt, defRole, hand);
    // The extra CMU tracks were captured in a different shoe. Ground their
    // standing poses without cancelling the airborne part of a celebration.
    const floorMove = floorClips.has(move);
    if (move && !floorMove && !(airClips.has(move) && this.hip.position.y > 0.94) && this.jumpHeight < 0.018) {
      const margin = min(this.sole(0), this.sole(1)) - SOLE_CLEARANCE;
      const limit = move === 'stumble' || move === 'headhands' ? 0.2 : 0.075;
      this.hip.position.y -= clamp(margin, 0, limit) / root.scale.y;
      this.hip.updateMatrixWorld(true);
    }
    if (floorMove) this.groundFall();
    else this.plant(dt, a, !!move && opts.weight === 1);
    this.bumpAge += dt;
    const recovery = Math.exp(-9 * dt);
    this.recoil *= recovery;
    this.recoilX *= recovery;
    this.recoilZ *= recovery;
    this.cut = false;
  }

  getHandWorldPos(side, out) {
    const j = side === 'L' ? 0 : 1;
    if (this.fallback) return out.setFromMatrixPosition(this.bones[7 + 3 * j].matrixWorld);
    const [, , hand, fingers] = this.arms[j];
    return out.setFromMatrixPosition(hand.matrixWorld).lerp(vec.setFromMatrixPosition(fingers.matrixWorld), 0.78);
  }

  getHeadWorldPos(out) {
    return out.setFromMatrixPosition((this.head || this.bones[4]).matrixWorld);
  }

  dispose() {
    this.root.removeFromParent();
    this.disposeMorphs();
    this.headMorphMount.removeFromParent();
    this.mixer?.stopAllAction();
    this.mixer?.uncacheRoot(this.model);
    this.clearMeshes();
    if (this.fallback) {
      this.mat.map?.dispose();
      this.mat.dispose();
    }
    if (this.ownsCache) this.cache.trim(0);
    this.ownedGeometry?.dispose();
    this.matRim.dispose();
    this.skeleton.dispose();
  }
}

export class PlayerRigManager {
  constructor(scene) {
    this.cache = new OutfitCache();
    this.geometry = assets ? null : uniformGeometry();
    this.players = [];
    const batch = (g, m) => {
      const mesh = new T.InstancedMesh(g.rotateX(-PI / 2), new T.MeshBasicMaterial(m), 10);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    this.rings = batch(new T.RingGeometry(0.43, 0.545, 48), { toneMapped: false });
    this.highlights = batch(new T.RingGeometry(0.396, 0.432, 48), { color: paper, toneMapped: false });
    this.shadows = batch(new T.CircleGeometry(1, 20), {
      color: ink,
      transparent: true,
      opacity: 0.63,
      depthWrite: false,
    });
    const alpha = new T.InstancedBufferAttribute(new Float32Array(10).fill(1), 1).setUsage(T.DynamicDrawUsage);
    this.shadows.geometry.setAttribute('aShadowAlpha', alpha);
    this.shadows.material.customProgramCacheKey = () => 'court-shadow-v1';
    this.shadows.material.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute float aShadowAlpha; varying float vShadowAlpha;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShadowAlpha = aShadowAlpha;');
      shader.fragmentShader = 'varying float vShadowAlpha;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= vShadowAlpha;\n#include <opaque_fragment>');
    };
  }

  async prepareLineup(scene, gradient, initial, renderer, yieldTask) {
    const lineup = initial?.players;
    const first = Array.isArray(lineup) ? lineup : [...(lineup?.home || []), ...(lineup?.away || [])];
    for (let i = 0; i < 10; i++) {
      const side = i < 5 ? 'home' : 'away';
      const team = initial?.[side + 'Team'];
      const row = first[i];
      const player = row && {
        ...row,
        teamColor: team?.primaryColor || initial[side + 'Color'] || team?.color || row.teamColor,
        secondaryColor: team?.secondaryColor || row.secondaryColor,
      };
      const rig = new PlayerSkeleton3D(i, this.geometry, gradient, this.cache, player);
      this.players.push(rig);
      scene.add(rig.root);
      await yieldTask();
      // Upload the hand-painted mipmaps one player at a time, before the
      // first render would otherwise upload all ten outfits in one task.
      if (rig.outfit) {
        for (const map of Object.values(rig.outfit.maps)) renderer.initTexture(map);
        await yieldTask();
      }
    }
  }

  sync(s, b, first, newStep) {
    const list = s.players,
      flat = Array.isArray(list),
      home = flat ? list : list.home,
      away = flat ? null : list.away,
      homeCount = home?.length || 0,
      count = homeCount + (away?.length || 0);
    let h = 0,
      a = 5,
      carrier = null;
    for (let i = 0; i < count; i++) {
      const r = i < homeCount ? home[i] : away[i - homeCount];
      const visitor = flat ? (r.side || r.teamSide || (h >= 5 ? 'away' : 'home')) === 'away' : i >= homeCount;
      const p = this.players[visitor ? a++ : h++];
      if (!p) continue;
      const team = visitor ? s.awayColor || s.awayTeam?.color : s.homeColor || s.homeTeam?.color;
      const info = visitor ? s.awayTeam : s.homeTeam;
      const teamColor = info?.primaryColor || team || r.teamColor;
      const secondaryColor = info?.secondaryColor || r.secondaryColor;
      p.sync(r, b, first, s.speed, teamColor, secondaryColor, newStep);
      if (p.hasBall) carrier = p;
    }
    return carrier;
  }

  update(dt, time, v, sun, ball, phase, progress = 1, span = 0, cinemaDt = dt) {
    const { rings, shadows, players } = this;
    const shadowAlpha = shadows.geometry.attributes.aShadowAlpha;
    for (let i = 0; i < 10; i++) {
      const p = players[i];
      const sample = blendSnapshotPlayer(p.prevSample, p.sample, progress, span, p.blendedSample);
      p.renderedSample = sample;
      const lead = progress > 1 && p.prevSample && !p.cinema ? (progress - 1) * span : 0;
      p.update(p.cinema ? cinemaDt : dt, time, v, sun, ball, phase, sample, lead);
      temp.copy(p.root.position);
      temp.y = v.floorY + 0.018;
      if (!p.root.visible) {
        shadowAlpha.setX(i, 0);
        stamp.scale.setScalar(0);
        stamp.updateMatrix();
        this.highlights.setMatrixAt(i, stamp.matrix);
        rings.setMatrixAt(i, stamp.matrix);
        shadows.setMatrixAt(i, stamp.matrix);
        continue;
      }
      stamp.position.copy(temp);
      stamp.rotation.y = 0;
      stamp.scale.setScalar(p.hasBall ? 1.13 + 0.08 * sin(9 * time) : 1);
      stamp.updateMatrix();
      rings.setMatrixAt(i, stamp.matrix);
      this.highlights.setMatrixAt(i, stamp.matrix);
      rings.setColorAt(i, p.hasBall ? gold : p.sideTint);
      const d = 0.25 + 0.44 * p.jumpHeight,
        air = sat(p.jumpHeight / 1.05),
        sScale = 1 - 0.30 * air;
      shadowAlpha.setX(i, 1 - 0.52 * air);
      stamp.position.set(temp.x - d * sun.x, temp.y - 0.01, temp.z - d * sun.z);
      stamp.rotation.y = atan2(sun.x, sun.z);
      stamp.scale.set(0.31 * sScale, 1, (0.56 + 0.14 * air) * sScale);
      stamp.updateMatrix();
      shadows.setMatrixAt(i, stamp.matrix);
    }
    shadowAlpha.needsUpdate = this.highlights.instanceMatrix.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = shadows.instanceMatrix.needsUpdate = true;
  }

  releaseDynamicAssets() {
    for (const p of this.players) p.disposeMorphs();
    this.cache.trim(10);
  }

  dispose() {
    for (const p of this.players) p.dispose();
    this.cache.trim(0);
    this.geometry?.dispose();
    for (const m of [this.rings, this.highlights, this.shadows]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
}
