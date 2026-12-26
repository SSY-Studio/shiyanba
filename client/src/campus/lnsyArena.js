import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { campus as c, courts, planeRow, LNSY_EXACT_COURTS as venues } from './lnsyMapData.js';
import { applyCampusPalette, createMidgroundMaterial, stabilizeChalk } from './risographPass.js';

const pi = Math.PI, sides = [-1, 1];
const plane = (w, h) => new T.PlaneGeometry(w, h);
const tile = (x, z, w, d, y) => plane(w, d).rotateX(-pi / 2).translate(x, y, z);
const box = (x, y, z, w, h, d) => new T.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const pole = (x, y, z, r, h) => new T.CylinderGeometry(r, r, h, 20).translate(x, y + h / 2, z);
const matrix = (x, y, z, a = 0) => new T.Matrix4().makeRotationY(a).setPosition(x, y, z);
const shape = path => new T.Shape(path.map(([x, z]) => new T.Vector2(x, -z)));
const extrude = (s, depth) => new T.ExtrudeGeometry(s, { depth, bevelEnabled: false });
const slab = (p, y, h) => extrude(shape(p), h).rotateX(-pi / 2).translate(0, y, 0);
const flat = (p, y) => new T.ShapeGeometry(shape(p)).rotateX(-pi / 2).translate(0, y, 0);

function tint(g, color) {
  const a = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
  const { r, g: green, b } = new T.Color(color);
  for (let i = 0; i < a.count; i++) a.setXYZ(i, r, green, b);
  return g.setAttribute('color', a);
}

function merge(parts) {
  const colored = parts.some(g => g.attributes.color);
  return mergeGeometries(parts.map(part => {
    const g = part.index ? part.toNonIndexed() : part;
    for (const k in g.attributes) {
      if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return colored && !g.attributes.color ? tint(g, 0xffffff) : g;
  }));
}

// Clip the survey footprint at each change in storey count.
function clip(p, x, sign) {
  const result = [];
  let [a, b] = p.at(-1);
  for (const [u, v] of p) {
    if ((a - x) * (u - x) < 0) result.push([x, b + (v - b) * (x - a) / (u - a)]);
    if ((u - x) * sign >= 0) result.push([u, v]);
    a = u;
    b = v;
  }
  return result;
}

function architecture(add) {
  const walls = [], trim = [], glass = [], windows = [];
  function mass(p, base, h) {
    walls.push(slab(p, base, h));
    trim.push(slab(p, base + h, 0.75));
  }
  function facade(p, base, fh, floors) {
    const sign = T.ShapeUtils.isClockWise(shape(p).getPoints()) ? 1 : -1;
    let [a, b] = p.at(-1);
    for (const [x, z] of p) {
      const dx = x - a, dz = z - b, n = Math.floor(Math.hypot(dx, dz) / 3.9);
      const angle = Math.atan2(sign * dz, -sign * dx);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const u = a + t * dx, v = b + t * dz;
        for (let j = 0; j < floors(u, v); j++) {
          windows.push(matrix(u, base + (j + 0.54) * fh, v, angle).multiply(matrix(0, 0, 0.06)));
        }
      }
      a = x;
      b = z;
    }
  }

  const [left, right] = c.tower, cx = (left + right) / 2;
  const steps = [[-56.369, 4], [-46.301, 5], [46.35, 6], [60, 4]];
  let start = -70;
  for (const [end, floors] of steps) {
    mass(clip(clip(c.main, start, 1), end, -1), 0.55, floors * 3.6);
    start = end;
  }
  facade(c.main, 0.55, 3.6, (x, z) =>
    x > left && x < right && z > -90 ? 0 : steps.find(([end]) => x < end)[1]);
  walls.push(tint(slab(c.main, -0.36, 0.91), 0xbabac2), box(cx, 0.55, -93, right - left, 25.2, 20.6));
  for (let i = -3; i <= 3; i++) trim.push(box(21 + i * 54 / 7, 22.85, -88, 0.14, 1.9, 0.18));
  for (const s of sides) {
    walls.push(box(cx + s * 9.55, 25.75, -93, 6.3, 6.2, 20.6),
      box(cx + s * 5.9, 0.55, -82.1, 1.4, 31.4, 1.6));
    for (let i = 0; i < 8; i++) for (const offset of [8, 11]) {
      windows.push(matrix(cx + s * offset, 2.5 + i * 3.6, -82.63).scale(new T.Vector3(0.8, 1, 1)));
    }
  }
  const arch = shape([[-6.5,0.5], [6.5,0.5], [6.5,-6.2], [-6.5,-6.2]]);
  const hole = new T.Path();
  hole.absarc(0, 0, 5.6, 0, pi);
  arch.holes.push(hole);
  walls.push(extrude(arch, 1.4).translate(cx, 25.75, -83.25));
  const rib = (r, w) => new T.TorusGeometry(r, w, 5, 32, pi);
  trim.push(rib(5.68, 0.15).translate(cx, 25.75, -81.8));
  glass.push(new T.SphereGeometry(1, 32, 12, 0, 2 * pi, 0, pi / 2)
    .scale(7.28, 7.4, 7.28).translate(cx, 26.35, -90.88));
  walls.push(pole(cx, 25.45, -90.88, 7.5, 0.9));
  for (let i = 0; i < 8; i++) glass.push(tint(rib(7.34, 0.09)
    .scale(1, 1.02, 1).rotateY(i * pi / 8).translate(cx, 26.35, -90.88), 0x575072));
  const bay = (r, y, h) => new T.CylinderGeometry(r, r, h, 24, 1, true, -0.48, 0.96)
    .translate(cx, y + h / 2, -92.8);
  glass.push(bay(11.5, 1, 21.2));
  for (let i = 1; i <= 6; i++) trim.push(bay(11.59, i * 3.6 + 0.45, 0.55));
  for (let i = -4; i <= 4; i++) trim.push(box(cx + Math.sin(i * 0.1) * 11.6, 1,
    -92.8 + Math.cos(i * 0.1) * 11.6, 0.12, 21, 0.14));
  for (let i = 0; i < 3; i++) walls.push(box(cx, 0.55 + i * 0.16, -78.8 - i * 0.6, 20 - 3 * i, 0.16, 8 - 1.2 * i));
  walls.push(box(cx, 4.3, -79.8, 16.4, 0.9, 6));
  for (const x of [-6, -2, 2, 6]) walls.push(box(cx + x, 1, -77.6, 0.72, 3.3, 0.72));

  mass(c.tech, 0, 19.5);
  facade(c.tech, 0, 3.9, () => 5);
  glass.push(new T.CylinderGeometry(11.5, 11.5, 33, 24, 1, false, -pi / 2, pi)
    .rotateX(-pi / 2).scale(1, 0.48, 1).translate(36, 20.25, -144));
  mass(c.gym, -0.27, 12);
  walls.push(box(-125.42, -0.27, -89.417, 8.5, 14.4, 31.638));
  trim.push(box(-125.42, 14.13, -89.417, 8.6, 0.8, 31.638),
    box(-119, 7.93, -72.28, 4.2, 1.3, 63), box(-115, 4, -69.23, 4, 0.55, 11));
  for (let i = 0; i < 10; i++) walls.push(box(-117.834, -0.27, -102.736 + i * 60.913 / 9, 1.1, 8.2, 1.1));
  for (let i = 0; i < 18; i++) for (let j = 0; j < (i < 9 ? 4 : 3); j++) {
    windows.push(matrix(-120.86, 1.65 + j * 3.6, -103 + i * 3.6, pi / 2));
  }
  mass(c.library, -0.27, 15.6);
  facade(c.library, -0.27, 3.9, () => 4);
  const [tx, tz, r] = c.libraryTower;
  walls.push(pole(tx, -0.27, tz, r, 23.4));
  trim.push(pole(tx, 23.13, tz, r + 0.25, 1.4));
  for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) {
    windows.push(matrix(tx, 2 + j * 3.9, tz, i * pi / 8)
      .multiply(matrix(0, 0, r + 0.04)).scale(new T.Vector3(0.68, 1.15, 1)));
  }
  mass(c.auditorium, 0, 13);
  mass(c.senior3, 0, 14.4);
  mass(c.canteen, 0, 14.4);
  for (const s of sides) for (let i = 0; i < 12; i++) {
    const x = s > 0 ? 129 : -205, z = 54 - i * 27, h = 32 + i * 23 % 53;
    walls.push(box(x, -0.36, z, 21, h, 21));
    trim.push(box(x, h - 0.36, z, 14, 3, 14));
    for (let j = 0; j < 12; j++) windows.push(matrix(x - s * 10.56,
      h - 4 - 5 * Math.floor(j / 3), z + j % 3 * 5 - 5, -s * pi / 2));
    walls.push(box(25 * i - 155, -0.36, s > 0 ? 123 : -430, 22, h * 0.7, 20));
  }
  add('windows', plane(2.1, 1.9), {}, windows);
  return { walls, trim, glass };
}

function landmarks(add, trim) {
  const mid = [], alt = [], fence = [], lamps = [], trees = [];
  const [w, e, south, h] = c.platform;
  const front = [[w, -83.405], ...c.main.slice(1, 11).map(([x, z]) => [x, z - 0.3]),
    [e, -78.9], [e, south], [w, south]];
  mid.push(slab(front, -0.36, 0.91));
  for (let i = 0; i < 2; i++) mid.push(box(-7, 0, south + (i - 0.5) * 0.35, e - w, h - i * 0.275, 0.35));
  for (let i = 0; i < 3; i++) mid.push(box(w + (0.5 - i) * 0.35, -0.27, -65.2, 0.35, 0.82 * (1 - i / 3), 36.4));

  const [px, pz, len] = c.pergola;
  for (const s of sides) {
    const z = pz + s * 1.15;
    for (let i = -10; i <= 10; i++) mid.push(box(px + len * i / 20, h, z, 0.3, 2.7, 0.3));
    mid.push(box(px, 3.25, z, len + 0.8, 0.3, 0.22));
  }
  for (let i = -40; i <= 40; i++) mid.push(box(px + i * 0.75, 3.55, pz, 0.11, 0.18, 3.5));
  mid.push(box(px, 0.92, pz, len, 0.08, 0.4));
  for (let i = -20; i <= 20; i++) {
    mid.push(box(px + 1.5 * i, h, pz, 0.22, 0.37, 0.3));
    alt.push(tint(new T.IcosahedronGeometry(1, 0).scale(1.85, 0.4 + 0.14 * Math.cos(i), 1.94)
      .translate(px + i * 1.5, 3.79, pz), i % 2 ? 0x79ba60 : 0xa6ce68));
  }

  const [fx, fz] = c.flag;
  for (let i = 0; i < 3; i++) mid.push(box(fx, h + i * 0.18, fz, 14 - i * 1.6, 0.18, 7 - i * 1.4));
  for (const [x, height] of [[fx, 15], [fx + 1.6, 13.8]]) {
    mid.push(pole(x, 1.09, fz, 0.08, height));
    trim.push(pole(x, 1.09 + height, fz, 0.13, 0.2));
  }
  for (const [x, z] of planeRow) {
    trees.push(matrix(x, 0.62, z));
    for (const s of sides) {
      mid.push(box(x, 0.94, z + s * 1.3, 3, 0.13, 0.4), box(x + s * 1.3, 0.94, z, 0.4, 0.13, 2.2));
      for (const t of sides) mid.push(box(x + s * 1.35, h, z + t * 1.35, 0.3, 0.4, 0.3));
    }
  }
  for (const s of sides) for (let i = 0; i < 27; i++) {
    trees.push(matrix(s > 0 ? (i < 8 ? 96 : 69) : -151, -0.36, 31 - i * 14, i));
  }
  const crown = (x, y, r) => new T.DodecahedronGeometry(r).translate(x, y, 0);
  add('trees', merge([tint(pole(0, 0, 0, 0.16, 4), 0x704863),
    crown(0, 4.7, 2), crown(-1.2, 3.8, 1.4), crown(1.3, 4.2, 1.35)]), {}, trees);

  const [a, b, z] = c.stand, length = b - a;
  mid.push(box((a + b) / 2, -0.36, z + 3.3, length, 3.86, 6.6));
  for (let i = 0; i < 5; i++) {
    const y = 3.5 + 0.38 * i, row = z + 1.44 + i * 0.88;
    mid.push(box((a + b) / 2, 3.5, row, length, y - 3.12, 0.88));
    let x = b;
    for (const [f, color] of [[0.2,0x3270df], [0.3,0xff783e], [0.28,0x37b58a], [0.22,0x3270df]]) {
      alt.push(tint(box(x - f * length / 2, y + 0.38, row, length * f, 0.46, 0.5), color));
      x -= length * f;
    }
  }
  for (const s of sides) for (const t of sides) for (let i = 1; i <= 20; i++) {
    mid.push(box(s * 24.25 + t * (1.5 + i * 0.3), 0, z - 0.64, 0.3, i * 0.175, 1.25));
  }

  const [x0, x1, z0, z1] = c.tennis;
  mid.push(box((x0 + x1) / 2, -0.36, (z0 + z1) / 2, x1 - x0, 0.91, z1 - z0));
  for (const s of sides) for (const eastWest of [true, false]) {
    const height = (eastWest ? s : -s) > 0 ? 6.5 : 3.6;
    const span = (eastWest ? x1 - x0 : z1 - z0) - 0.3;
    const m = matrix(eastWest ? 74.275 : 74.275 + s * 17.375, h,
      eastWest ? -62.475 + s * 15.575 : -62.475, eastWest ? 0 : pi / 2);
    const rail = g => mid.push(tint(g.applyMatrix4(m), 0x408777));
    for (let i = 0; i <= 12; i++) rail(box(span * (i / 12 - 0.5), 0, 0, 0.1, height, 0.1));
    for (const y of [0.08, height - 0.07]) rail(box(0, y, 0, span, 0.07, 0.07));
    const panel = plane(span, height).translate(0, height / 2, 0).applyMatrix4(m);
    const uv = panel.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * span, uv.getY(i) * height);
    fence.push(panel);
  }
  const [x, north, end] = c.flood;
  for (let i = 0; i < 6; i++) {
    const z = north + (end - north) * i / 5;
    mid.push(pole(x, -0.27, z, 0.19, 15), box(x + 0.5, 14.4, z, 1.2, 0.2, 1.4));
    trim.push(box(x, -0.27, z, 1, 0.55, 1));
    for (const s of sides) {
      const m = matrix(x + 0.94, 14.71, z + s * 0.37, pi / 2).multiply(new T.Matrix4().makeRotationX(0.75));
      mid.push(box(0, -0.26, 0, 0.68, 0.52, 0.34).applyMatrix4(m));
      lamps.push(plane(0.58, 0.42).translate(0, 0, 0.18).applyMatrix4(m));
    }
  }
  add('midground', merge(mid));
  add('midgroundAlt', merge(alt));
  add('floodLens', merge(lamps));
  add('fenceMesh', merge(fence), { transparent: true, opacity: 0.58, depthWrite: false,
    side: T.DoubleSide, forceSinglePass: true, color: 0x157456 });
  return front;
}

function grounds(add, front) {
  const lines = [], keys = [], turf = [], track = [], rubber = [], asphalt = [flat(c.westLow, -0.27)];
  const apron = shape(front);
  const stripe = (parts, m, len, width, n, shade) => {
    for (let i = 0; i < n; i++) {
      const strip = tile(len * ((i + 0.5) / n - 0.5), 0, len / n, width, 0).applyMatrix4(m);
      parts.push(i % 2 ? tint(strip, shade) : strip);
    }
  };
  const arc = (x, r, a = 0, sweep = 2 * pi, w = 0.07) =>
    new T.RingGeometry(r - w, r, 64, 1, a, sweep).rotateX(-pi / 2).translate(x, 0, 0);
  function outline(x, length, width, w = 0.07) {
    for (const s of sides) lines.push(tile(x, s * width / 2, length, w, 0),
      tile(x + s * length / 2, 0, w, width, 0));
  }
  function place(start, m) {
    for (let i = start; i < lines.length; i++) lines[i].applyMatrix4(m);
  }

  const { straight, R0, R8, west, east } = c.track;
  track.push(tile(0, 0, straight, R8 * 2, 0), tile((west + east) / 2, -(R8 + R0) / 2, east - west, R8 - R0, 0));
  for (const s of sides) {
    const x = s * straight / 2, a = -s * pi / 2;
    track.push(arc(x, R8, a, pi, R8));
    for (let i = 0; i <= 8; i++) {
      const r = R0 + 1.22 * i;
      lines.push(arc(x, r, a, pi, 0.05), s > 0 ? tile(0, r, straight, 0.05, 0)
        : tile((west + east) / 2, -r, east - west, 0.05, 0));
    }
  }
  place(0, matrix(0, 0.005, 0));
  const [length, width] = c.field, from = lines.length;
  stripe(turf, matrix(0, 0.012, 0), length, width, 30, 0x88add1);
  outline(0, length, width, 0.12);
  lines.push(arc(0, 9.15, 0, 2 * pi, 0.12), tile(0, 0, 0.12, width, 0));
  for (const s of sides) {
    outline(s * 44.25, 16.5, 40.32, 0.12);
    outline(s * 49.75, 5.5, 18.32, 0.12);
    lines.push(arc(s * 41.5, 9.15, (s > 0 ? pi : 0) - 0.926, 1.852, 0.12));
  }
  place(from, matrix(0, 0.017, 0));
  rubber.push(tint(tile(74.275, -62.475, 35.05, 31.45, 0.621), 0x99bbee));
  for (const s of sides) {
    const start = lines.length;
    outline(0, 23.77, 10.97);
    outline(0, 23.77, 8.23);
    outline(0, 12.8, 8.23);
    lines.push(tile(0, 0, 12.8, 0.07, 0));
    place(start, matrix(74.275, 0.626, -62.475 + s * 7.02));
  }

  for (const { cx, cz, length, width, floorY, alongX } of courts) {
    const start = lines.length, half = length / 2, k = width / 15, angle = alongX ? 0 : pi / 2;
    if (alongX) apron.holes.push(shape(sides.flatMap(s => sides.map(t => [cx + s * half, cz + t * s * width / 2]))));
    stripe(alongX ? rubber : asphalt, matrix(cx, floorY - 0.005, cz, angle), length, width, 12,
      alongX ? 0xb3cedd : 0xc0cadd);
    outline(0, length, width);
    lines.push(tile(0, 0, 0.07, width, 0), arc(0, 1.8 * k));
    const paint = [arc(0, 1.8 * k, 0, 2 * pi, 1.8 * k)];
    for (const s of sides) {
      const base = s * half, ft = base - s * 5.8 * k, bx = base - s * 1.575 * k;
      const r = 6.75 * k, side = 6.6 * k, a = Math.asin(side / r);
      const corner = 1.575 * k + r * Math.cos(a);
      outline((base + ft) / 2, 5.8 * k, 4.9 * k);
      paint.push(tile((base + ft) / 2, 0, 5.8 * k, 4.9 * k, 0));
      lines.push(arc(ft, 1.8 * k), arc(bx, r, (s > 0 ? pi : 0) - a, 2 * a));
      for (const t of sides) lines.push(tile(base - s * corner / 2, t * side, corner, 0.07, 0));
    }
    place(start, matrix(cx, floorY, cz, angle));
    keys.push(merge(paint).applyMatrix4(matrix(cx, floorY - 0.001, cz, angle)));
  }
  rubber.push(tint(new T.ShapeGeometry(apron).rotateX(-pi / 2).translate(0, 0.62, 0), 0x93bcc7));
  add('outerGround', tile(0, -120, 1300, 1300, -0.36));
  add('track', merge(track));
  add('turf', merge(turf));
  add('courtJ', merge(rubber));
  add('courtL', merge(asphalt));
  const offset = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 };
  // Store the vector from each chalk strip's centreline in its unused UVs.
  for (const { attributes: { position: p, uv }, parameters: q } of lines) {
    for (let i = 0; i < p.count; i++) {
      const j = p.count === 4 ? i ^ (q.width > q.height ? 2 : 1) : (i + p.count / 2) % p.count;
      uv.setXY(i, (p.getX(i) - p.getX(j)) / 2, (p.getZ(i) - p.getZ(j)) / 2);
    }
  }
  stabilizeChalk(add('courtLines', merge(lines), { ...offset, color: 0xfbf0d9 }).material);
  add('courtKeys', merge(keys), { ...offset, polygonOffsetFactor: -1, polygonOffsetUnits: -3,
    transparent: true, opacity: 0.32, depthWrite: false });
}

function lattice(x, y) {
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const u = i % 64, v = i >> 6;
    if (sides.some(s => Math.abs((u + s * v + 96) % 64 - 32) < 4)) data.fill(255, i * 4, i * 4 + 4);
  }
  const tex = new T.DataTexture(data, 64, 64);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(x, y);
  tex.generateMipmaps = tex.needsUpdate = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  return tex;
}

function hoops(add, swish) {
  const mounts = [];
  for (const v of courts) for (const s of sides) {
    const u = s * v.length / 2, angle = v.alongX ? 0 : pi / 2;
    mounts.push(matrix(v.cx, v.rimY - 3.05, v.cz, angle).multiply(matrix(u, 0, 0, s > 0 ? pi : 0)));
  }
  const batch = (name, g, opts) => add(name, g, opts, mounts);
  batch('stanchions', merge([box(-0.64, 0, 0, 0.85, 0.29, 1),
    pole(-0.64, 0.25, 0, 0.095, 3.14), box(0.25, 3.26, 0, 1.82, 0.14, 0.14),
    box(0, 0, 0, 1.98, 0.1, 0.1).rotateZ(0.48).translate(0.26, 2.62, 0)]));
  batch('backboards', box(1.165, 2.9, 0, 0.03, 1.05, 1.8),
    { color: 0xa6e2ff, transparent: true, opacity: 0.34, depthWrite: false });
  const frame = [];
  for (const [width, y, h, d] of [[1.8, 2.9, 1.05, 0.05], [0.6, 3, 0.45, 0.03]]) {
    for (const s of sides) frame.push(box(1.184, y, s * (width - d) / 2, 0.02, h, d),
      box(1.184, y + (s > 0 ? h - d : 0), 0, 0.02, d, width));
  }
  batch('borders', merge(frame), { color: 0xfbf0d9 });
  batch('rims', merge([new T.TorusGeometry(0.225, 0.017, 6, 32).rotateX(pi / 2).translate(1.575, 3.05, 0),
    box(1.27, 3.03, 0, 0.18, 0.04, 0.1)]), { color: 0xf2452b });
  const net = batch('nets', new T.CylinderGeometry(0.225, 0.145, 0.43, 24, 9, true).translate(1.575, 2.835, 0),
    { color: 0xfff3de, side: T.DoubleSide, alphaMap: lattice(9, 3), alphaTest: 0.21 });
  net.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, swish);
    shader.vertexShader = `
      uniform vec3 uSwishPos;
      uniform float uSwishTime, uSwishAmp;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 world = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
      float t = uSwishTime;
      float drop = 1. - uv.y;
      float f = step(distance(world, uSwishPos), 0.8) * uSwishAmp * drop * exp(-5. * t);
      float wave = sin(32. * t - 5. * drop);
      vec3 transformed = position + f * vec3(0.17 * wave, -0.27 * sin(18. * t), 0.11 * cos(26. * t));
      transformed.xz += (position.xz - vec2(1.575, 0.)) * f * wave;
    `);
  };
}

function signage(add) {
  function paint(w, draw) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = 128;
    draw(canvas.getContext('2d'));
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  const plaques = ['辽宁省实验中学', '体育馆'];
  const signs = paint(896, ctx => {
    ctx.font = 'bold 60px KaiTi, STKaiti, serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0d1430';
    ctx.lineWidth = 4;
    ctx.fillStyle = '#ffd34d';
    plaques.forEach((word, i) => [...word].forEach((ch, j) => {
      const x = (j + 0.5) * (i ? 448 : 896) / word.length, y = 53 + i * 64;
      ctx.strokeText(ch, x, y);
      ctx.fillText(ch, x, y);
    }));
  });
  const panels = [plane(54, 3.8).translate(21, 24.74, -87.72),
    plane(10, 1.4).rotateY(pi / 2).translate(-116.82, 8.58, -69.23)];
  panels.forEach(({ attributes: { uv } }, i) => {
    for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) / (1 + i), (uv.getY(k) + 1 - i) / 2);
  });
  add('sign', merge(panels), { map: signs, alphaTest: 0.35 });
  const flag = paint(192, ctx => {
    ctx.fillStyle = '#e2311f';
    ctx.fillRect(0, 0, 192, 128);
    ctx.fillStyle = '#ffd34d';
    for (const [x, y, r] of [[32,32,19], [64,13,6], [77,26,6], [77,45,6], [64,58,6]]) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * pi / 5 + (r > 6 ? -pi / 2 : Math.atan2(32 - y, 32 - x));
        const d = i % 2 ? r * 0.382 : r;
        ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
      }
      ctx.fill();
    }
  });
  add('flag', new T.PlaneGeometry(2.88, 1.92, 16, 4).rotateY(pi)
    .translate(c.flag[0] - 1.44, 15.09, c.flag[1]), { map: flag, side: T.DoubleSide });
}

export function createLnsyArena(scene, { plateMode = 'dusk', risograph = true, gradientMap = null } = {}) {
  const root = new T.Group(), materials = {}, meshes = {};
  const lights = { hemi: new T.HemisphereLight(), sun: new T.DirectionalLight() };
  const swish = { uSwishPos: { value: new T.Vector3() }, uSwishTime: { value: 0 }, uSwishAmp: { value: 0 } };
  function add(name, geo, options = {}, instances) {
    const mid = ['midground', 'midgroundAlt', 'trees'].includes(name);
    const toon = ['buildings', 'dome', 'roofsTrim', 'stanchions'].includes(name);
    const mat = mid ? createMidgroundMaterial(gradientMap) : toon
      ? new T.MeshToonMaterial({ gradientMap }) : new T.MeshBasicMaterial(options);
    mat.vertexColors = !!geo.attributes.color;
    const mesh = instances ? new T.InstancedMesh(geo, mat, instances.length) : new T.Mesh(geo, mat);
    instances?.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.name = mat.name = name;
    materials[name] = mat;
    meshes[name] = mesh;
    root.add(mesh);
    return mesh;
  }
  const { walls, trim, glass } = architecture(add);
  grounds(add, landmarks(add, trim));
  materials.fenceMesh.alphaMap = lattice(5, 5);
  add('buildings', merge(walls));
  add('roofsTrim', merge(trim));
  add('dome', merge(glass));
  signage(add);
  hoops(add, swish);
  root.name = 'LNSY';
  root.add(lights.hemi, lights.sun, lights.sun.target);
  scene.add(root);

  function applyPalette(mode, enabled) {
    applyCampusPalette(materials, meshes.windows, lights, mode, enabled);
  }
  applyPalette(plateMode, risograph);
  const { position, uv } = meshes.flag.geometry.attributes;
  return {
    root, venues, lights, materials, meshes, applyPalette,
    getVenue: id => venues[id] || venues.lnsy_j_east,
    triggerNetSwish(pos, intensity = 1) {
      swish.uSwishPos.value.copy(pos);
      swish.uSwishTime.value = 0;
      swish.uSwishAmp.value = intensity;
    },
    update(dt, elapsed) {
      swish.uSwishTime.value += dt;
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i);
        position.setZ(i, c.flag[1] + 0.32 * u * Math.sin(u * 8 - elapsed * 5 + uv.getY(i)));
      }
      position.needsUpdate = true;
    },
    getCampusDrawCalls() {
      let count = 0;
      scene.traverseVisible(o => {
        if (!o.isMesh || !o.material.visible) return;
        let p = o.parent;
        while (p && p !== root) p = p.parent;
        if (p || o.name === 'skyDome') count++;
      });
      return count;
    },
    dispose() {
      root.removeFromParent();
      for (const mesh of Object.values(meshes)) {
        mesh.dispose?.();
        mesh.geometry.dispose();
        mesh.material.map?.dispose();
        mesh.material.alphaMap?.dispose();
        mesh.material.dispose();
      }
    },
  };
}
