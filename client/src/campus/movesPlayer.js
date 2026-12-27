import * as T from 'three';

const { clamp, lerp, smoothstep } = T.MathUtils;
const Q = T.Quaternion,
  V = T.Vector3;
const a = new Q(),
  b = new Q(),
  delta = new Q(),
  parent = new Q(),
  rotation = new T.Matrix4();
let loading, data, meta, stride, MIR;

function mirrorName(n) {
  if (n.startsWith('Left')) return 'Right' + n.slice(4);
  if (n.startsWith('Right')) return 'Left' + n.slice(5);
  if (/^[LR][HT]/.test(n)) return (n[0] === 'R' ? 'L' : 'R') + n.slice(1);
  return n;
}

export function preloadMoves(base = '/models/') {
  return (loading ||= (async () => {
    try {
      const [json, bin] = await Promise.all([fetch(base + 'moves.json'), fetch(base + 'moves.bin')]);
      if (!json.ok || !bin.ok) return null;
      const [j, buffer] = await Promise.all([json.json(), bin.arrayBuffer()]);
      const values = new Int16Array(buffer);
      stride = j.bones.length * 4 + 3;
      MIR = j.bones.map((n) => j.bones.indexOf(mirrorName(n)));
      if (
        j.bones[0] !== 'Hips' ||
        MIR.includes(-1) ||
        Object.values(j.clips).some((c) => c.n < 1 || c.o < 0 || (c.o + c.n) * stride > values.length)
      )
        return null;
      data = values;
      return (meta = j);
    } catch {
      return null;
    }
  })());
}

export const isMovesReady = () => !!meta;
export const hasMoveClip = (name) => !!meta && Object.hasOwn(meta.clips, name);
export const getMoveClipDuration = (name) => (hasMoveClip(name) ? meta.clips[name].n / 30 : 0);

function rigFor(actor) {
  const skeleton = actor.skeleton ?? actor.mesh?.body?.skeleton;
  if (!skeleton) return null;
  const indices = meta.bones.map((n) => skeleton.bones.findIndex((b) => b.name === n));
  if (indices.includes(-1)) return null;
  const bones = indices.map((i) => skeleton.bones[i]);
  const quaternions = () => bones.map(() => new Q());
  return (actor.moveRig = {
    bones,
    parents: bones.map((b) => bones.indexOf(b.parent)),
    rest: indices.map((i) =>
      new Q().setFromRotationMatrix(rotation.copy(skeleton.boneInverses[i]).invert()).normalize()
    ),
    world: quaternions(),
    saved: quaternions(),
    previous: quaternions(),
    start: quaternions(),
    savedHip: new V(),
    previousHip: new V(),
    startHip: new V(),
    key: '',
    fade: 1,
    on: false,
  });
}

export function restoreMovePose(actor) {
  const r = actor.moveRig;
  if (!r?.on) return;
  r.bones.forEach((bone, i) => {
    r.previous[i].copy(bone.quaternion);
    bone.quaternion.copy(r.saved[i]);
  });
  r.previousHip.copy(r.bones[0].position);
  r.bones[0].position.copy(r.savedHip);
  r.on = false;
  r.had = true;
}

export function applyMovePose(actor, name, t = 0, dt = 0, { mirror = false, cut = false, weight = 1 } = {}) {
  const clip = hasMoveClip(name) ? meta.clips[name] : null;
  if (!clip && !actor.moveRig) return false;
  const r = actor.moveRig || rigFor(actor);
  if (!r) return false;
  if (r.on) restoreMovePose(actor);
  const key = clip ? name + (mirror ? '-' : '') : '',
    hip = r.bones[0].position;
  if (key !== r.key) {
    r.bones.forEach((bone, i) => r.start[i].copy(r.had ? r.previous[i] : bone.quaternion));
    r.startHip.copy(r.had ? r.previousHip : hip);
    r.key = key;
    r.fade = 0;
  }
  r.had = false;
  r.fade = cut ? 1 : clamp(r.fade + dt / (clip ? 0.1 : 0.22), 0, 1);
  if (!clip && r.fade === 1) return false;
  const k = smoothstep(r.fade, 0, 1);
  r.savedHip.copy(hip);
  r.bones.forEach((bone, i) => r.saved[i].copy(bone.quaternion));
  r.on = true;
  if (clip) {
    const f = clamp(t * 30, 0, clip.n - 1),
      lo = Math.floor(f),
      u = f - lo;
    const first = (clip.o + lo) * stride,
      last = (clip.o + Math.min(lo + 1, clip.n - 1)) * stride;
    for (let j = 0; j < r.bones.length; j++) {
      const off = (mirror ? MIR[j] : j) * 4;
      a.fromArray(data, first + off)
        .normalize()
        .slerp(b.fromArray(data, last + off).normalize(), u);
      if (mirror) {
        a.y = -a.y;
        a.z = -a.z;
      }
      r.world[j].multiplyQuaternions(a, r.rest[j]);
      const p = r.parents[j];
      r.bones[j].quaternion.copy(p < 0 ? r.world[j] : b.copy(r.world[p]).invert().multiply(r.world[j]));
    }
    let y = lerp(data[first + stride - 2], data[last + stride - 2], u) / 8192;
    if (name === 'flop') y -= 0.75 * Math.max(0, y - 0.9) + 0.22 * Math.sin(Math.PI * clamp((t - 0.2) / 0.5, 0, 1));
    hip.set(0, y, 0);
  }
  const w = clamp(weight, 0, 1);
  r.bones.forEach((bone, i) => {
    if (k < 1) bone.quaternion.slerp(r.start[i], 1 - k);
    if (w < 1) bone.quaternion.slerp(r.saved[i], 1 - w);
  });
  hip.lerp(r.startHip, 1 - k).lerp(r.savedHip, 1 - w);
  return true;
}

const start = new V(),
  joint = new V(),
  end = new V(),
  dir = new V(),
  bend = new V(),
  goal = new V();
const from = new V(),
  to = new V(),
  origin = new V();
const preUpper = new Q(),
  preLower = new Q(),
  preTip = new Q();
export const worldRotation = (bone, out) =>
  out.setFromRotationMatrix(rotation.extractRotation(bone.matrixWorld)).normalize();

// A shortest-arc world rotation preserves the joint's existing axial twist.
// Update just the changed chain, not all the actor's skinned meshes.
export function aimBoneWorld(bone, child, target, weight = 1) {
  origin.setFromMatrixPosition(bone.matrixWorld);
  from.setFromMatrixPosition(child.matrixWorld).sub(origin);
  to.subVectors(target, origin);
  if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) return;
  delta.setFromUnitVectors(from.normalize(), to.normalize());
  if (weight < 1) delta.slerp(a.identity(), 1 - clamp(weight, 0, 1));
  worldRotation(bone.parent, parent);
  bone.quaternion.premultiply(b.copy(parent).invert().multiply(delta).multiply(parent));
  bone.updateWorldMatrix(false, false);
  child.updateWorldMatrix(false, false);
}

// pole is a direction in world space. Never stretch bones even at full reach.
export function solveTwoBoneWorld(upper, lower, tip, target, pole, weight = 1, tipRotation = null) {
  const w = clamp(weight, 0, 1);
  if (w <= 1e-4) return;
  start.setFromMatrixPosition(upper.matrixWorld);
  joint.setFromMatrixPosition(lower.matrixWorld);
  end.setFromMatrixPosition(tip.matrixWorld);
  const l1 = start.distanceTo(joint),
    l2 = joint.distanceTo(end);
  dir.subVectors(target, start);
  if (dir.lengthSq() < 1e-10 || l1 * l2 < 1e-9) return;
  // Solve the full bend plane first. Moving the target toward the old wrist
  // can flip the elbow even with an almost invisible IK weight.
  if (w < 0.9999) {
    preUpper.copy(upper.quaternion);
    preLower.copy(lower.quaternion);
    if (tipRotation) preTip.copy(tip.quaternion);
  }
  const d = clamp(dir.length(), Math.abs(l1 - l2) + 0.001, (l1 + l2) * 0.9998);
  dir.normalize();
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-8) bend.subVectors(joint, start).addScaledVector(dir, -bend.dot(dir));
  if (bend.lengthSq() < 1e-8) {
    if (Math.abs(dir.x) < 0.9) bend.set(1, 0, 0);
    else bend.set(0, 1, 0);
    bend.cross(dir);
  }
  const x = (d * d + l1 * l1 - l2 * l2) / (2 * d);
  joint
    .copy(start)
    .addScaledVector(dir, x)
    .addScaledVector(bend.normalize(), Math.sqrt(Math.max(0, l1 * l1 - x * x)));
  goal.copy(start).addScaledVector(dir, d);
  aimBoneWorld(upper, lower, joint);
  tip.updateWorldMatrix(false, false);
  aimBoneWorld(lower, tip, goal);
  if (tipRotation) tip.quaternion.copy(worldRotation(lower, parent).invert().multiply(tipRotation));
  if (w < 0.9999) {
    upper.quaternion.copy(preUpper.slerp(upper.quaternion, w));
    lower.quaternion.copy(preLower.slerp(lower.quaternion, w));
    if (tipRotation) tip.quaternion.copy(preTip.slerp(tip.quaternion, w));
    upper.updateMatrixWorld(true);
  } else tip.updateMatrixWorld(true);
}
