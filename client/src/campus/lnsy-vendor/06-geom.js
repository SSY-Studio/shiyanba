/* ============================ 几何辅助（UV 统一按米） ============================ */
function normGeo(g) {
  if (!g.index) { const n = g.attributes.position.count, idx = []; for (let i = 0; i < n; i++) idx.push(i); g.setIndex(idx); }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {};
  return g;
}
function merge(list) {
  const arr = list.filter(Boolean).map(normGeo);
  if (!arr.length) return new THREE.BufferGeometry();
  const g = mergeGeometries(arr, false);
  arr.forEach(a => a.dispose());
  return g;
}
function mesh(geo, material, { cast = true, receive = true, name } = {}) {
  const m = new THREE.Mesh(geo, material); m.castShadow = cast; m.receiveShadow = receive; if (name) m.name = name; return m;
}
/* 按米缩放 Box UV */
function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const sc = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * sc[f][0], uv.getY(k) * sc[f][1]); }
  return g;
}
/* 由范围构造盒体 */
function B(x0, x1, y0, y1, z0, z1) {
  const g = boxGeo(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g;
}
const _up = new THREE.Vector3(0, 1, 0);
function tube(a, b, r, seg = 8) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), dir = Bv.clone().sub(A), len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r, uv.getY(i) * len);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, dir.normalize()));
  g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
  return g;
}
function cyl(rTop, rBot, h, x, y, z, seg = 16) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * Math.max(rTop, rBot), uv.getY(i) * h);
  g.translate(x, y + h / 2, z); return g;
}
/* 水平四边形（XZ 平面，法线向上），pts: [[x,z]*4]，逆时针（俯视）或任意（材质用 DoubleSide 时） */
function quadXZ(pts, y) {
  const g = new THREE.BufferGeometry();
  const pos = [], uv = [];
  for (const [x, z] of pts) { pos.push(x, y, z); uv.push(x, -z); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // 保证俯视逆时针 => 正面朝上
  const [a, b, c] = pts; const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  g.setIndex(cross < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  return g;
}
function rectXZ(x0, z0, x1, z1, y) { return quadXZ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y); }
function segXZ(ax, az, bx, bz, w, y) {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, px = -dz / l * w / 2, pz = dx / l * w / 2;
  return quadXZ([[ax + px, az + pz], [bx + px, bz + pz], [bx - px, bz - pz], [ax - px, az - pz]], y);
}
/* 圆弧带：点 = (cx + r cos a, cz + r sin a) */
function arcBand(cx, cz, r0, r1, a0, a1, y, seg) {
  seg = seg || Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(r1, 1) * 2));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), s = Math.sin(a);
    pos.push(cx + c * r0, y, cz + s * r0, cx + c * r1, y, cz + s * r1);
    uv.push(cx + c * r0, -(cz + s * r0), cx + c * r1, -(cz + s * r1));
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const n = []; for (let i = 0; i < pos.length / 3; i++) n.push(0, 1, 0);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  // 统一为正面朝上
  const P = i => [pos[i * 3], pos[i * 3 + 2]];
  const [a, b, c] = [P(idx[3]), P(idx[4]), P(idx[5])];
  const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (cr > 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  g.setIndex(idx); return g;
}
function disc(cx, cz, r, y) { return arcBand(cx, cz, 0, r, 0, Math.PI * 2, y, 40); }
/* 实体圆弧（扇环柱），用于抵趾板、扇面等 */
function arcSolid(cx, cz, r0, r1, a0, a1, y0, y1, seg = 24) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; const p = [cx + Math.cos(a) * r1, cz + Math.sin(a) * r1]; i ? shape.lineTo(p[0], -p[1]) : shape.moveTo(p[0], -p[1]); }
  for (let i = seg; i >= 0; i--) { const a = a0 + (a1 - a0) * i / seg; shape.lineTo(cx + Math.cos(a) * r0, -(cz + Math.sin(a) * r0)); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g;
}
/* 竖直墙面带洞口（沿 u 轴），axis='z' 表示墙沿 Z 延伸、厚度方向 X */
function wallWithOpenings(axis, t0, t1, u0, u1, y0, y1, openings) {
  const parts = [], ops = [...openings].sort((a, b) => a.u0 - b.u0);
  let cur = u0;
  const mk = (a, b, ya, yb) => { if (b - a < 1e-4 || yb - ya < 1e-4) return; parts.push(axis === 'z' ? B(t0, t1, ya, yb, a, b) : B(a, b, ya, yb, t0, t1)); };
  for (const o of ops) { mk(cur, o.u0, y0, y1); mk(o.u0, o.u1, y0, o.y0); mk(o.u0, o.u1, o.y1, y1); cur = o.u1; }
  mk(cur, u1, y0, y1);
  return merge(parts);
}
/* 实例化 */
function instanced(geo, material, matrices, { cast = true, receive = true, colors } = {}) {
  const im = new THREE.InstancedMesh(geo, material, matrices.length);
  matrices.forEach((m, i) => im.setMatrixAt(i, m));
  if (colors) { colors.forEach((c, i) => im.setColorAt(i, c)); im.instanceColor.needsUpdate = true; }
  im.instanceMatrix.needsUpdate = true; im.castShadow = cast; im.receiveShadow = receive;
  im.computeBoundingSphere(); im.computeBoundingBox();
  return im;
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
function TRS(x, y, z, ry = 0, s = 1, rx = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, sc);
}

/* ============================ 多边形工具（XZ 平面，世界坐标 [x,z]） ============================ */
function cleanPoly(pts, eps = 0.05) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > eps) out.push([p[0], p[1]]); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= eps) out.pop();
  // 去掉共线点
  for (let i = 0; i < out.length && out.length > 3; i++) {
    const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-3 * Math.hypot(c[0] - a[0], c[1] - a[1])) { out.splice(i, 1); i--; }
  }
  return out;
}
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; a += x0 * z1 - x1 * z0; } return a / 2; }
function polyCentroid(p) { let cx = 0, cz = 0, a = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], f = x0 * z1 - x1 * z0; a += f; cx += (x0 + x1) * f; cz += (z0 + z1) * f; } a /= 2; return [cx / (6 * a), cz / (6 * a)]; }
function polyBBox(p) { const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; }
/* 边的外法线（与多边形绕向无关） */
function edgeNormal(p, i) {
  const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return polyArea(p) > 0 ? [dz / l, -dx / l] : [-dz / l, dx / l];
}
/* 斜接偏移：d > 0 向外 */
function offsetPoly(p, d) {
  const n = p.length, out = [], ccw = polyArea(p) > 0;
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const n1 = nrm2(a, b, ccw), n2 = nrm2(b, c, ccw);
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const dot = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    let k = d / Math.max(dot, 0.25); mx *= k; mz *= k;
    out.push([b[0] + mx, b[1] + mz]);
  }
  return out;
}
function nrm2(a, b, ccw) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return ccw ? [dz / l, -dx / l] : [-dz / l, dx / l]; }
/* Sutherland–Hodgman：按 x 区间裁剪 */
function clipPolyX(p, x0, x1) {
  const clip = (pts, inside, isect) => { const out = []; for (let i = 0; i < pts.length; i++) { const cur = pts[i], prv = pts[(i - 1 + pts.length) % pts.length], ci = inside(cur), pi = inside(prv); if (ci) { if (!pi) out.push(isect(prv, cur)); out.push(cur); } else if (pi) out.push(isect(prv, cur)); } return out; };
  const ix = X => (a, b) => { const t = (X - a[0]) / (b[0] - a[0]); return [X, a[1] + (b[1] - a[1]) * t]; };
  let r = clip(p, q => q[0] >= x0 - 1e-9, ix(x0)); if (r.length < 3) return [];
  r = clip(r, q => q[0] <= x1 + 1e-9, ix(x1)); return r.length < 3 ? [] : cleanPoly(r, 0.02);
}
function clipPolyZ(p, z0, z1) { return clipPolyX(p.map(([x, z]) => [z, x]), z0, z1).map(([z, x]) => [x, z]); }
function pointInPoly(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; } return c; }
function distToSeg(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
function distToPolyline(x, z, pl) { let d = 1e9; for (let i = 0; i < pl.length - 1; i++) d = Math.min(d, distToSeg(x, z, pl[i], pl[i + 1])); return d; }
function distToPolyEdge(x, z, p) { let d = 1e9; for (let i = 0; i < p.length; i++) d = Math.min(d, distToSeg(x, z, p[i], p[(i + 1) % p.length])); return d; }
function toShape(p, holes = []) {
  const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  return s;
}
/* 多边形挤出（y0→y1），UV 以米计 */
function extrudePoly(p, y0, y1, { holes = [], bevel = 0, curve = 6 } = {}) {
  const g = new THREE.ExtrudeGeometry(toShape(p, holes), { depth: y1 - y0 - (bevel ? 2 * bevel : 0), bevelEnabled: !!bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bevel ? 2 : 0, curveSegments: curve });
  g.rotateX(-Math.PI / 2); g.translate(0, y0 + (bevel || 0), 0); return g;
}
/* 水平多边形面（朝上） */
function polyFlat(p, y, holes = []) { const g = new THREE.ShapeGeometry(toShape(p, holes)); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; }
/* 竖直墙带：沿多边形各边生成外向四边形（UV：u 沿周长米，v 为高度米）；inward=true 时朝内 */
function wallQuad(a, b, y0, y1, n, u0 = 0) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([n[0], 0, n[1], n[0], 0, n[1], n[0], 0, n[1], n[0], 0, n[1]], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, y0, u0 + len, y0, u0 + len, y1, u0, y1], 2));
  // 正面朝 n
  const ex = b[0] - a[0], ez = b[1] - a[1]; const cr = ex * n[1] - ez * n[0]; // (e × up)·n 判定
  g.setIndex(cr > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  return g;
}
/* 沿边的长方体（腰线、女儿墙、压顶）：从边线向外 o0→o1，两端各延伸 ext */
function edgeBox(a, b, n, o0, o1, y0, y1, ext = 0) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const g = boxGeo(len + 2 * ext, y1 - y0, o1 - o0);
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1]));
  g.applyMatrix4(m);
  const om = (o0 + o1) / 2; g.translate((a[0] + b[0]) / 2 + n[0] * om, (y0 + y1) / 2, (a[1] + b[1]) / 2 + n[1] * om);
  return g;
}
/* 倒角盒（RoundedBoxGeometry，UV 按米近似） */
function RB(x0, x1, y0, y1, z0, z1, r = 0.04, seg = 2) {
  const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
  const g = new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const uv = g.attributes.uv, pos = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)); const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ay > 0.6) uv.setXY(i, x, z); else if (ax > 0.6) uv.setXY(i, z, y); else uv.setXY(i, x, y); }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g;
}
/* 点集沿折线重采样 */
function samplePolyline(pl, step) {
  const out = [];
  for (let i = 0; i < pl.length - 1; i++) {
    const a = pl[i], b = pl[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) { const t = k / n; out.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L }); }
  }
  return out;
}
/* 折线带（道路）：每段四边形 + 节点圆片 */
function ribbon(pl, w, y, { joints = true } = {}) {
  const gs = [];
  for (let i = 0; i < pl.length - 1; i++) gs.push(segXZ(pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1], w, y));
  if (joints) for (const p of pl) gs.push(arcBand(p[0], p[1], 0, w / 2, 0, Math.PI * 2, y, 20));
  return merge(gs);
}
