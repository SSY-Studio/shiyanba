/* ============================ 程序化树木（多簇树冠，InstancedMesh）与小品 ============================ */
const GLOW_PTS = [];   // [x,y,z,size]
function addGlow(x, y, z, size) { GLOW_PTS.push([x, y, z, size]); }
function hash3(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
/* —— v6 树木：递归枝干骨架 + 大量小叶簇卡片（alpha 叶片纹理）——
 * 每树种 2–3 个原型（随机种子不同的枝干骨架），叶簇沿枝梢分布：每簇 = 2–3 片交叉面片，贴程序化 CanvasTexture（叶片轮廓 + 明暗，透明镂空）；
 * 顶点色：内部叶簇按到树冠中心的距离调暗（简单 AO）、上部受光略亮，个体随机色相（黄绿—深绿—蓝绿）。法线取自树冠中心向外（体积感光照）。
 * 枝干与叶簇共用一张图集（叶簇区 alpha 镂空 + 树皮区不透明）→ 每原型一个 InstancedMesh、一次 draw call；
 * 远处换成每树种一个简化原型（少量大叶簇 + 主枝），按相机距离分配实例（TREE_LOD）。 */
const TREE_ATLAS = { cells: {} };
function buildTreeAtlas() {
  if (TREE_ATLAS.tex) return TREE_ATLAS;
  const S = 1024, c = cnv(S), x = c.getContext('2d'); x.clearRect(0, 0, S, S);
  const cell = (name, cx, cy, w, h) => { (TREE_ATLAS.cells[name] = TREE_ATLAS.cells[name] || []).push([cx / S, 1 - (cy + h) / S, w / S, h / S]); return [cx, cy, w, h]; };
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  const shape = (a, seed) => 0.78 + 0.13 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2.3);
  // 阔叶叶簇：约 300 片小叶（椭圆，叶尖朝外），轮廓不规则、留空隙；下部/右侧偏暗
  const leafCluster = (cx, cy, w, h, seed, n = 300, len = [12, 20]) => {
    const R = w * 0.46;
    x.strokeStyle = 'rgba(70,58,44,0.9)'; x.lineWidth = 2;
    for (let k = 0; k < 5; k++) { const a = rand() * 6.28; x.beginPath(); x.moveTo(cx + w / 2, cy + h / 2); x.lineTo(cx + w / 2 + Math.cos(a) * R * 0.7, cy + h / 2 + Math.sin(a) * R * 0.7); x.stroke(); }
    for (let i = 0; i < n; i++) {
      const a = rand() * 6.28, r = R * Math.sqrt(rand()) * shape(a, seed); if (rand() < 0.18 && r < R * 0.5) continue;
      const px = cx + w / 2 + Math.cos(a) * r, py = cy + h / 2 + Math.sin(a) * r * 0.92;
      const dark = (py - cy) / h * 0.5 + (px - cx) / w * 0.2 + (1 - r / R) * 0.25;
      x.fillStyle = hsl(80 + rand() * 30, 18 + rand() * 18, 86 - dark * 38 + rr(-8, 8));
      const L = rr(len[0], len[1]); x.save(); x.translate(px, py); x.rotate(a + rr(-0.9, 0.9)); x.beginPath(); x.ellipse(0, 0, L / 2, L * 0.22, 0, 0, 7); x.fill(); x.restore();
    }
  };
  for (let i = 0; i < 4; i++) leafCluster(...cell('broad', (i % 2) * 256, (i >> 1) * 256, 256, 256), i * 1.7);
  // 针叶簇（油松）：若干束针叶自短枝放射，整体扁平
  for (let i = 0; i < 4; i++) {
    const [cx, cy, w, h] = cell('needle', 512 + (i % 2) * 256, (i >> 1) * 256, 256, 256);
    for (let b = 0; b < 26; b++) { const a = rand() * 6.28, r = w * 0.3 * Math.sqrt(rand()) * shape(a, i), bx = cx + w / 2 + Math.cos(a) * r, by = cy + h / 2 + Math.sin(a) * r * 0.7;
      x.strokeStyle = 'rgba(90,70,50,0.9)'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx + w / 2, cy + h / 2); x.lineTo(bx, by); x.stroke();
      for (let k = 0; k < 34; k++) { const an = rand() * 6.28, L = rr(14, 30), dark = (by - cy) / h * 0.5;
        x.strokeStyle = hsl(95 + rand() * 40, 14 + rand() * 14, 80 - dark * 40 + rr(-10, 8)); x.lineWidth = rr(1.2, 2.2);
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(an) * L, by + Math.sin(an) * L * 0.75); x.stroke(); } }
  }
  // 垂柳枝条：自顶部垂下的细长枝，两侧窄叶
  for (let i = 0; i < 2; i++) {
    const [cx, cy, w, h] = cell('willow', i * 256, 512, 256, 512);
    for (let s = 0; s < 22; s++) { let px = cx + w * rr(0.2, 0.8), py = cy + 6; const bend = rr(-0.5, 0.5), Lh = h * rr(0.6, 0.97);
      x.strokeStyle = 'rgba(120,110,70,0.9)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, py);
      const pts = []; for (let k = 0; k < 24; k++) { px += bend * (k / 24) * 2 + rr(-0.6, 0.6); py += Lh / 24; px = Math.min(cx + w - 8, Math.max(cx + 8, px)); pts.push([px, py]); x.lineTo(px, py); } x.stroke();
      for (const [lx, ly] of pts) for (const sd of [-1, 1]) { if (rand() < 0.2) continue; x.fillStyle = hsl(70 + rand() * 25, 25 + rand() * 15, 82 - (ly - cy) / h * 18 + rr(-8, 8));
        x.save(); x.translate(lx, ly); x.rotate(sd * rr(0.35, 0.8)); x.beginPath(); x.ellipse(0, 7, 2.2, 9, 0, 0, 7); x.fill(); x.restore(); } }
  }
  // 花簇（海棠/桃/丁香）：密集小花（五瓣）+ 少量深色叶
  for (let i = 0; i < 2; i++) {
    const [cx, cy, w, h] = cell('flower', 512, 512 + i * 256, 256, 256), R = w * 0.45;
    for (let k = 0; k < 90; k++) { const a = rand() * 6.28, r = R * Math.sqrt(rand()) * shape(a, i + 3); x.fillStyle = hsl(95, 22, 38 + rr(-6, 6));
      x.save(); x.translate(cx + w / 2 + Math.cos(a) * r, cy + h / 2 + Math.sin(a) * r); x.rotate(rand() * 6.28); x.beginPath(); x.ellipse(0, 0, 8, 3.5, 0, 0, 7); x.fill(); x.restore(); }
    for (let k = 0; k < 260; k++) { const a = rand() * 6.28, r = R * Math.sqrt(rand()) * shape(a, i + 3), px = cx + w / 2 + Math.cos(a) * r, py = cy + h / 2 + Math.sin(a) * r, l = 96 - (py - cy) / h * 22 + rr(-5, 3);
      x.fillStyle = hsl(340, 10, l); for (let p = 0; p < 5; p++) { const pa = p * 1.2566; x.beginPath(); x.arc(px + Math.cos(pa) * 2.6, py + Math.sin(pa) * 2.6, 2.4, 0, 7); x.fill(); }
      x.fillStyle = 'hsl(48,70%,62%)'; x.beginPath(); x.arc(px, py, 1.1, 0, 7); x.fill(); }
  }
  // 树皮（不透明）：浅灰褐底 + 竖向裂纹
  // v7 悬铃木树皮（斑驳灰白—绿褐—黄褐片状剥落），占原树皮区下部 192 px
  { const [cx, cy, w, h] = cell('barkPlane', 768, 832, 256, 192); x.fillStyle = '#cfc9b4'; x.fillRect(cx, cy, w, h);
    const pal = ['#e4e1d2', '#a9a383', '#8f9a74', '#c2b48a', '#d9d6c8', '#9c8f6c'];
    for (let k = 0; k < 140; k++) { x.fillStyle = pal[(rand() * pal.length) | 0]; x.globalAlpha = rr(0.55, 0.95); x.beginPath();
      const px = cx + rand() * w, py = cy + rand() * h, rx = rr(6, 26), ry = rr(8, 30); x.moveTo(px + rx, py);
      for (let a = 0.6; a < 6.3; a += 0.6) x.lineTo(px + Math.cos(a) * rx * rr(0.7, 1.2), py + Math.sin(a) * ry * rr(0.7, 1.2)); x.closePath(); x.fill(); }
    x.globalAlpha = 1; }
  { const [cx, cy, w, h] = cell('bark', 768, 512, 256, 320); x.fillStyle = '#8f877b'; x.fillRect(cx, cy, w, h);
    for (let k = 0; k < 900; k++) { const v = 108 + rand() * 58 | 0; x.fillStyle = `rgba(${v},${v - 6},${v - 14},0.5)`; x.fillRect(cx + rand() * w, cy + rand() * h, rr(2, 6), rr(6, 30)); }
    x.strokeStyle = 'rgba(48,40,34,0.8)'; for (let k = 0; k < 34; k++) { let px = cx + rand() * w, py = cy; x.lineWidth = rr(1, 3.5); x.beginPath(); x.moveTo(px, py); while (py < cy + h) { py += rr(10, 26); px += rr(-5, 5); x.lineTo(Math.min(cx + w, Math.max(cx, px)), py); } x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO;
  TREE_ATLAS.tex = t;
  TREE_ATLAS.mat = mat('tree', { map: t, alphaTest: 0.42, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
  TREE_ATLAS.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.42, side: THREE.DoubleSide });
  // 远处 mip 层 alpha 被平均而叶簇“变稀”：按 mip 级别放大 alpha（保持远处树冠覆盖度）
  const mipAlpha = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
      { vec2 dxm = dFdx(vMapUv * 1024.0), dym = dFdy(vMapUv * 1024.0); float mipL = max(0.0, 0.5 * log2(max(dot(dxm, dxm), dot(dym, dym))));
        diffuseColor.a *= 1.0 + mipL * 0.32; }
      #endif
      #include <alphatest_fragment>`); }; m.customProgramCacheKey = () => 'treeMipAlpha'; };
  mipAlpha(TREE_ATLAS.mat); mipAlpha(TREE_ATLAS.depth);
  return TREE_ATLAS;
}
/* 几何构建器：直接写数组（避免成千上万个小 BufferGeometry） */
class TreeGB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get nv() { return this.p.length / 3; }
  // 锥形枝段 a→b（开口圆台），树皮区 UV；white：离地该高度以下刷白
  seg(a, b, r0, r1, k, bark, white = 0, cellName = 'bark') {
    const d = new THREE.Vector3().subVectors(b, a), L = d.length(); d.normalize();
    const u = Math.abs(d.y) < 0.95 ? new THREE.Vector3(0, 1, 0).cross(d).normalize() : new THREE.Vector3(1, 0, 0).cross(d).normalize(), w = new THREE.Vector3().crossVectors(d, u);
    const [U0, V0, UW, VH] = TREE_ATLAS.cells[cellName][0], base = this.nv, vr = Math.min(1, L / 3.5) * VH;
    for (let j = 0; j < 2; j++) { const P = j ? b : a, r = j ? r1 : r0;
      for (let q = 0; q <= k; q++) { const t = q / k * Math.PI * 2, cx = Math.cos(t), sx = Math.sin(t), nx = u.x * cx + w.x * sx, ny = u.y * cx + w.y * sx, nz = u.z * cx + w.z * sx;
        const y = P.y + ny * r; this.p.push(P.x + nx * r, y, P.z + nz * r); this.n.push(nx, ny, nz); this.uv.push(U0 + 0.02 + q / k * UW * 0.96, V0 + 0.01 + j * vr);
        const col = y < white ? [1.28, 1.26, 1.2] : bark; const h = 0.9 + 0.2 * hash3(P.x * 3 + q, y, P.z); this.c.push(col[0] * h, col[1] * h, col[2] * h); } }
    for (let q = 0; q < k; q++) { const a0 = base + q, a1 = a0 + 1, b0 = base + k + 1 + q, b1 = b0 + 1; this.i.push(a0, b0, a1, a1, b0, b1); }
  }
  // 叶簇卡片：中心 c、边长 s、nq 片交叉面片；cellName 图集区；col 顶点色；C/R 树冠中心与半径（法线 + AO）
  card(c, s, nq, cellName, col, C, R, { flat = 0, hang = 0, aspect = 1 } = {}) {
    const cells = TREE_ATLAS.cells[cellName], [U0, V0, UW, VH] = cells[(rand() * cells.length) | 0];
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.6, 0.6), rand() * 6.28, rr(-0.6, 0.6)));
    const dc = Math.min(1.25, new THREE.Vector3().subVectors(c, C).length() / R), ao = Math.max(0.55, Math.min(1.18, 0.58 + 0.5 * dc + 0.18 * (c.y - C.y) / R)) * rr(0.88, 1.1);
    for (let k = 0; k < nq; k++) {
      let q;
      if (hang) q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.15, 0.15), k * Math.PI / nq + rand() * 0.6, 0));
      else if (flat && k === 0) q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + rr(-0.25, 0.25), rand() * 6.28, rr(-0.2, 0.2), 'YXZ'));
      else q = q0.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(k * 1.05, k * 2.1, 0)));
      const hw = s / 2, hh = s * aspect / 2, base = this.nv;
      const corners = [[-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1]];
      for (const [lx, ly, uu, vv] of corners) {
        const v = new THREE.Vector3(lx, hang ? ly - hh : ly, 0).applyQuaternion(q).add(c);
        const nn = new THREE.Vector3().subVectors(v, C).normalize().multiplyScalar(0.75); nn.y += 0.45; nn.normalize();
        this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.uv.push(U0 + (0.01 + uu * 0.98) * UW, V0 + (0.01 + vv * 0.98) * VH);
        const sh = ao * (1 + 0.08 * (vv - 0.5)); this.c.push(col.r * sh, col.g * sh, col.b * sh);
      }
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
/* 递归分枝：返回 {segs:[{a,b,r0,r1,lvl}], tips:[{p,d,lvl,t}]}；sp.levels[lvl] = {n 子枝数, ang 张角, len 长度比, rad 半径比, start 着生起点, trop 向上(+)/下垂(−)趋性, wob 弯曲, segs 分段} */
function growSkeleton(sp) {
  const V = THREE.Vector3, up = new V(0, 1, 0), segs = [], tips = [];
  const branch = (p, d, len, r, lvl) => {
    const S = sp.levels[lvl] || {}, ns = S.segs || 2, pts = [p.clone()]; let dir = d.clone(), cur = p.clone();
    for (let i = 0; i < ns; i++) { dir.add(new V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(S.wob || 0.12)).add(up.clone().multiplyScalar(S.trop || 0)).normalize(); cur = cur.clone().add(dir.clone().multiplyScalar(len / ns)); pts.push(cur); }
    const rEnd = r * (S.taper ?? 0.55);
    for (let i = 0; i < ns; i++) segs.push({ a: pts[i], b: pts[i + 1], r0: r + (rEnd - r) * i / ns, r1: r + (rEnd - r) * (i + 1) / ns, lvl });
    const at = t => { const f = t * ns, i = Math.min(ns - 1, Math.floor(f)); return [pts[i].clone().lerp(pts[i + 1], f - i), new V().subVectors(pts[i + 1], pts[i]).normalize(), r + (rEnd - r) * t]; };
    for (const t of (S.leafAt || [])) { const [q, dd] = at(t); tips.push({ p: q, d: dd, lvl, t }); }
    if (lvl >= sp.levels.length - 1) { tips.push({ p: cur.clone(), d: dir.clone(), lvl, t: 1 }); return; }
    const C = sp.levels[lvl + 1], n = Array.isArray(C.n) ? Math.round(rr(C.n[0], C.n[1])) : C.n, az0 = rand() * 6.28;
    for (let k = 0; k < n; k++) {
      const t = (C.start ?? 0.4) + (1 - (C.start ?? 0.4)) * (n === 1 ? 1 : (k + rr(0.1, 0.9)) / n), [q, pd, rr0] = at(Math.min(0.999, t));
      const side = new V().crossVectors(pd, Math.abs(pd.y) < 0.9 ? up : new V(1, 0, 0)).normalize().applyAxisAngle(pd, az0 + k * 2.39996 + rr(-0.3, 0.3));
      const ang = (Array.isArray(C.ang) ? rr(C.ang[0], C.ang[1]) : C.ang) * Math.PI / 180;
      const cd = pd.clone().multiplyScalar(Math.cos(ang)).add(side.multiplyScalar(Math.sin(ang))).normalize();
      const lf = C.lenProfile ? C.lenProfile(t) : 1;
      branch(q, cd, len * C.len * lf * rr(0.8, 1.15), Math.max(0.012, rr0 * C.rad), lvl + 1);
    }
  };
  branch(new THREE.Vector3(rr(-0.05, 0.05), 0, rr(-0.05, 0.05)), new THREE.Vector3(rr(-1, 1) * (sp.lean || 0.04), 1, rr(-1, 1) * (sp.lean || 0.04)).normalize(), sp.h * rr(0.92, 1.08), sp.r, 0);
  return { segs, tips };
}
/* 树种参数与叶色（低饱和度） */
const TREE_SPECIES = {
  poplar: { name: '杨树', protos: 3, h: 14, r: 0.27, white: 1.25, bark: [0.6, 0.6, 0.55], lean: 0.02,
    levels: [{ segs: 3, wob: 0.03, taper: 0.45, leafAt: [0.85, 0.95] },
             { n: [15, 19], start: 0.5, ang: [26, 38], len: 0.42, rad: 0.32, trop: 0.05, wob: 0.14, segs: 2, lenProfile: t => 0.8 - 1.1 * (t - 0.5), leafAt: [0.55] },
             { n: [2, 3], start: 0.35, ang: [28, 45], len: 0.5, rad: 0.5, trop: 0.06, wob: 0.2, segs: 1, leafAt: [0.5] }], leaf: { cell: 'broad', s: [1.0, 1.35], nq: 3, cols: [0x8aa25c, 0x7c9a56, 0x93a465] } },
  broad: { name: '槐/榆', protos: 3, h: 3.1, r: 0.3, white: 1.2, bark: [0.6, 0.56, 0.5],
    levels: [{ segs: 2, wob: 0.06, taper: 0.8 },
             { n: [3, 4], start: 0.97, ang: [32, 52], len: 1.25, rad: 0.62, trop: 0.02, wob: 0.14, segs: 3 },
             { n: [3, 4], start: 0.35, ang: [28, 48], len: 0.62, rad: 0.55, trop: 0.05, wob: 0.18, segs: 2, leafAt: [0.6] },
             { n: [3, 4], start: 0.4, ang: [30, 50], len: 0.55, rad: 0.5, trop: 0.03, wob: 0.25, segs: 1, leafAt: [0.3, 0.65] }],
    leaf: { cell: 'broad', s: [1.2, 1.6], nq: 3, cols: [0x7a9a50, 0x6d8f4c, 0x86995a] } },
  willow: { name: '垂柳', protos: 2, h: 2.8, r: 0.28, white: 1.1, bark: [0.55, 0.52, 0.46], lean: 0.18,
    levels: [{ segs: 2, wob: 0.1, taper: 0.8 },
             { n: [4, 5], start: 0.95, ang: [30, 50], len: 1.2, rad: 0.6, trop: 0.03, wob: 0.15, segs: 2 },
             { n: [3, 4], start: 0.3, ang: [25, 45], len: 0.6, rad: 0.5, trop: -0.02, wob: 0.2, segs: 2, leafAt: [0.35, 0.7] }],
    hang: true, leaf: { cell: 'willow', s: [1.0, 1.3], aspect: 2.6, nq: 2, cols: [0x9aab5e, 0x8fa457, 0xa3b066] } },
  pine: { name: '油松', protos: 3, h: 7.5, r: 0.24, white: 0.9, bark: [0.66, 0.42, 0.32], lean: 0.08,
    levels: [{ segs: 4, wob: 0.07, taper: 0.3, leafAt: [0.97] },
             { n: [11, 14], start: 0.3, ang: [70, 95], len: 0.4, rad: 0.3, trop: 0.07, wob: 0.12, segs: 2, lenProfile: t => 1.15 - 0.85 * t, leafAt: [0.45, 0.75] },
             { n: [2, 3], start: 0.35, ang: [35, 60], len: 0.42, rad: 0.5, trop: 0.1, wob: 0.15, segs: 1 }],
    flat: 1, leaf: { cell: 'needle', s: [1.2, 1.6], nq: 3, cols: [0x48664c, 0x415f47, 0x506c52] } },
  blossom: { name: '海棠/桃', protos: 3, h: 1.3, r: 0.13, white: 1.0, bark: [0.5, 0.42, 0.38],
    levels: [{ segs: 1, wob: 0.05, taper: 0.8 },
             { n: [4, 5], start: 0.95, ang: [22, 40], len: 1.7, rad: 0.6, trop: 0.04, wob: 0.14, segs: 2, leafAt: [0.7] },
             { n: [2, 3], start: 0.4, ang: [25, 45], len: 0.55, rad: 0.55, trop: 0.05, wob: 0.2, segs: 1, leafAt: [0.5] }],
    leaf: { cell: 'flower', s: [0.85, 1.1], nq: 3, cols: [0xf6c4d2, 0xfbeef2, 0xf0b4c6], green: 0.22 } },
  // v13 北美海棠（实拍照片 L065：国际部红砖楼旁，满树玫红色花）：比普通海棠更高、更直立，花色深玫红
  crab: { name: '北美海棠', protos: 2, h: 1.5, r: 0.13, white: 0, bark: [0.45, 0.36, 0.33],
    levels: [{ segs: 1, wob: 0.05, taper: 0.8 },
             { n: [6, 7], start: 0.95, ang: [14, 32], len: 2.4, rad: 0.6, trop: 0.05, wob: 0.12, segs: 2, leafAt: [0.4, 0.6, 0.8] },
             { n: [3, 4], start: 0.25, ang: [20, 40], len: 0.5, rad: 0.55, trop: 0.05, wob: 0.2, segs: 1, leafAt: [0.5, 0.9] }],
    leaf: { cell: 'flower', s: [1.15, 1.5], nq: 3, cols: [0xf0558a, 0xe6457c, 0xf76e9e, 0xdb3a70], green: 0.05 } },
  maple: { name: '枫树（秋色）', protos: 2, h: 2.2, r: 0.17, white: 1.0, bark: [0.55, 0.5, 0.46],
    levels: [{ segs: 1, wob: 0.05, taper: 0.8 },
             { n: [3, 4], start: 0.95, ang: [30, 48], len: 1.3, rad: 0.6, trop: 0.03, wob: 0.14, segs: 2, leafAt: [0.6] },
             { n: [3, 3], start: 0.4, ang: [28, 45], len: 0.55, rad: 0.55, trop: 0.04, wob: 0.2, segs: 1, leafAt: [0.5] }],
    leaf: { cell: 'broad', s: [0.95, 1.25], nq: 3, cols: [0xc0582a, 0xcf7a33, 0xb04424, 0xd89a3c] } },
  birch: { name: '银杏（秋色）', protos: 2, h: 10.5, r: 0.2, white: 0, bark: [0.62, 0.58, 0.52],
    levels: [{ segs: 3, wob: 0.03, taper: 0.25, leafAt: [0.95] },
             { n: [11, 14], start: 0.28, ang: [45, 60], len: 0.27, rad: 0.3, trop: 0.05, wob: 0.12, segs: 2, lenProfile: t => 1.2 - 0.9 * t, leafAt: [0.5] },
             { n: [2, 2], start: 0.4, ang: [30, 45], len: 0.45, rad: 0.5, trop: 0.05, wob: 0.15, segs: 1 }],
    leaf: { cell: 'broad', s: [0.9, 1.2], nq: 3, cols: [0xd2b64a, 0xc9ae45, 0xdcc35a] } },
  // v7 悬铃木（梧桐，用户确认）：通直主干约 3 m 分枝，4–5 根主枝斜展成宽大伞形树冠；斑驳灰白-绿褐树皮；宽大掌状叶（大叶簇卡片）
  plane: { name: '悬铃木（梧桐）', protos: 3, h: 3.1, r: 0.34, white: 0, bark: [0.9, 0.9, 0.84], barkCell: 'barkPlane', lean: 0.03,   // v8：树高约 14–18 m、冠幅 10–12 m、主干粗、分枝点约 3 m
    levels: [{ segs: 2, wob: 0.03, taper: 0.82 },
             { n: [4, 5], start: 0.97, ang: [22, 38], len: 3.1, rad: 0.6, trop: 0.05, wob: 0.09, segs: 4 },
             { n: [4, 5], start: 0.3, ang: [26, 46], len: 0.42, rad: 0.5, trop: 0.03, wob: 0.16, segs: 2, leafAt: [0.6] },
             { n: [3, 4], start: 0.35, ang: [30, 55], len: 0.6, rad: 0.5, trop: 0.0, wob: 0.22, segs: 1, leafAt: [0.3, 0.7] }],
    leaf: { cell: 'broad', s: [1.9, 2.5], nq: 3, cols: [0x5f8c3c, 0x6b9845, 0x56813a, 0x74a04c] } },
  // v7 连翘（用户确认“可能是连翘”）：树池内低矮拱垂灌丛，满枝黄色小花（花簇卡片 + 黄色顶点色）
  forsythia: { name: '连翘（花灌木）', protos: 2, h: 0.12, r: 0.03, white: 0, bark: [0.55, 0.48, 0.36],
    levels: [{ segs: 1, wob: 0.05, taper: 0.9 },
             { n: [6, 8], start: 0.9, ang: [25, 60], len: 5.5, rad: 0.6, trop: -0.02, wob: 0.25, segs: 2, leafAt: [0.45, 0.8] }],
    leaf: { cell: 'flower', s: [0.32, 0.45], nq: 2, cols: [0xffd21a, 0xf8c400, 0xffe23c], green: 0.12 } },
  lilac: { name: '丁香', protos: 1, h: 0.4, r: 0.06, white: 0, bark: [0.5, 0.45, 0.4],
    levels: [{ segs: 1, wob: 0.05, taper: 0.9 },
             { n: [5, 6], start: 0.9, ang: [15, 35], len: 4.5, rad: 0.7, trop: 0.03, wob: 0.15, segs: 2, leafAt: [0.5, 0.75] },
             { n: [2, 2], start: 0.5, ang: [25, 40], len: 0.35, rad: 0.6, trop: 0.05, wob: 0.2, segs: 1 }],
    leaf: { cell: 'flower', s: [0.75, 0.95], nq: 3, cols: [0xb59ad0, 0xa58cc4, 0xc4aedb], green: 0.35 } },
};
/* 原型几何：lod 0 = 近景（全部叶簇 + 全部枝干），1 = 远景（每 2 簇取 1、放大 1.6 倍、2 片面片；仅主干 + 一级枝） */
function treeProtoGeo(key, seed, lod) {
  const sp = TREE_SPECIES[key], save = _seed; _seed = 7919 * (seed + 1) + key.length * 131;
  const { segs, tips } = growSkeleton(sp);
  const gb = new TreeGB(), pts = tips.map(t => t.p), C = new THREE.Vector3(), lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (const p of pts) { C.add(p); lo.min(p); hi.max(p); } C.multiplyScalar(1 / Math.max(1, pts.length));
  const R = Math.max(1, hi.clone().sub(lo).length() / 2);
  const radial = [7, 5, 4, 3];
  for (const s of segs) { if (lod && s.lvl > 1) continue; const k = lod ? Math.max(3, radial[s.lvl] - 2) : radial[Math.min(3, s.lvl)]; if (!lod && s.lvl >= 3 && s.r1 < 0.015) continue; gb.seg(s.a, s.b, s.lvl === 0 && s.a.y < 0.01 ? s.r0 * 1.25 : s.r0, s.r1, k, sp.bark, s.lvl === 0 ? sp.white : 0, sp.barkCell || 'bark'); }
  const L = sp.leaf, cols = L.cols.map(c => new THREE.Color(c)), green = [new THREE.Color(0x6e8a4c), new THREE.Color(0x5f7d45)];
  tips.forEach((t, i) => {
    if (lod && i % 2) return;
    const isG = L.green && rand() < L.green, col = (isG ? green[i % 2] : cols[i % cols.length]).clone().offsetHSL(rr(-0.015, 0.015), rr(-0.04, 0.03), rr(-0.04, 0.04));
    const s = rr(L.s[0], L.s[1]) * (lod ? 1.6 : 1);
    const p = t.p.clone().add(new THREE.Vector3(rr(-0.25, 0.25), rr(-0.15, 0.25), rr(-0.25, 0.25)));
    gb.card(p, s, lod ? 2 : L.nq, isG ? 'broad' : L.cell, col, C, R, { flat: sp.flat, hang: sp.hang, aspect: L.aspect || 1 });
  });
  _seed = save;
  const g = gb.geo(); g.userData = { tris: gb.i.length / 3, C, R };
  return g;
}
/* 实例 LOD：每树种的近景原型（多个）与远景原型（1 个）按相机距离分配 */
const TREE_LOD = { items: [], groups: [], last: new THREE.Vector3(1e9, 0, 0), near: 95 };
function updateTreeLOD(force) {
  if (!TREE_LOD.items.length) return;
  const cp = camera.position, D = QUALITY.level === 'high' ? 150 : TREE_LOD.near;
  if (!force && cp.distanceToSquared(TREE_LOD.last) < 9 && TREE_LOD.lastD === D) return;
  TREE_LOD.last.copy(cp); TREE_LOD.lastD = D;
  for (const G of TREE_LOD.groups) for (const m of [...G.near, G.far]) m.userData.n = 0;
  let changed = false;
  for (const it of TREE_LOD.items) {
    const nearNow = Math.hypot(it.x - cp.x, it.z - cp.z, cp.y * 0.35) < D;
    if (nearNow !== it.near) { it.near = nearNow; changed = true; }
    const G = TREE_LOD.groups[it.g], m = nearNow ? G.near[it.p] : G.far, k = m.userData.n++;
    m.setMatrixAt(k, it.m); m.setColorAt(k, it.c);
  }
  for (const G of TREE_LOD.groups) for (const m of [...G.near, G.far]) { m.count = m.userData.n; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; if (m.count) m.computeBoundingSphere(); }
  if (changed || force) markShadowDirty();
}

function mergeVC(list) { return mergeGeometries(list.map(g => { if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.attributes.normal) g.computeVertexNormals(); return g; }), false); }
/* 叶簇着色：按叶团局部坐标（+ 实例位置偏移）3D 噪声生成两级斑点，打破平滑表面；只改漫反射与粗糙度，不增 draw call */
function foliageMat(m, scale = 2.6, amt = 0.38) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFolP;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vFolP = position;
      #ifdef USE_INSTANCING
        vFolP += instanceMatrix[3].xyz * 0.37;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFolP;
      float hF(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float nF(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hF(i), hF(i + vec3(1, 0, 0)), f.x), mix(hF(i + vec3(0, 1, 0)), hF(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(hF(i + vec3(0, 0, 1)), hF(i + vec3(1, 0, 1)), f.x), mix(hF(i + vec3(0, 1, 1)), hF(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float a = nF(vFolP * ${scale.toFixed(2)}), b = nF(vFolP * ${(scale * 2.7).toFixed(2)} + 11.0);
        float leaf = smoothstep(0.25, 0.75, a * 0.6 + b * 0.4);
        diffuseColor.rgb *= mix(1.0 - ${amt.toFixed(2)}, 1.0 + ${(amt * 0.45).toFixed(2)}, leaf);
        diffuseColor.rgb += vec3(0.02, 0.035, 0.0) * step(0.82, b); }`);
  };
  m.customProgramCacheKey = () => 'foliage' + scale + amt;
  return m;
}

function buildTrees() {
  buildTreeAtlas();
  const BND = offsetPoly(cleanPoly(WP('boundary')), -1.8);
  const fps = FOOTPRINTS.map(f => offsetPoly(f.poly, f.pad + 0.5));
  // v6（用户更正：球场与相邻建筑之间没有树、长椅、垃圾桶）：球场（J K L M N O）边 6 m 内不种树、不放长椅/垃圾桶
  const sites = SITE_RECTS.map(r => offsetPoly(r.P, 6));
  COURT_CLEAR.length = 0; COURT_CLEAR.push(...sites);
  // 球场与相邻建筑之间的带（球场外 16 m 内且距建筑 10 m 内）同样清空
  const court16 = SITE_RECTS.map(r => offsetPoly(r.P, 16)), bld10 = FOOTPRINTS.map(f => offsetPoly(f.poly, 10));
  COURT_BETWEEN.length = 0; COURT_BETWEEN.push((x, z) => court16.some(P => pointInPoly(x, z, P)) && bld10.some(P => pointInPoly(x, z, P)));
  const trackO = offsetPoly(TRACK_OUTLINE, 3.5);
  const gardens = GARDEN_POLYS.map(p => p);
  const placed = [];
  const free = (x, z, rClear = 3.2, allowGarden = false) => {
    if (!pointInPoly(x, z, BND)) return false;
    if (CONFIG.noPlantSouth && z > CONFIG.noPlantSouth.zMin) return false;   // v9 用户确认：操场南面（南直道以南、看台前后、南围墙内侧）不种任何植物
    if (pointInPoly(x, z, trackO)) return false;
    for (const p of fps) if (pointInPoly(x, z, p)) return false;
    for (const p of sites) if (pointInPoly(x, z, p)) return false;
    if (COURT_BETWEEN[0](x, z)) return false;
    if (!allowGarden) for (const p of gardens) if (pointInPoly(x, z, p)) return false;
    for (const p of noFill) if (pointInPoly(x, z, p)) return false;
    for (const pl of PATHS) if (distToPolyline(x, z, pl) < CONFIG.pathWidth / 2 + 1.0) return false;
    for (const q of PLAZAS) { if (q.poly && pointInPoly(x, z, q.poly)) return false; if (q.c && Math.hypot(x - q.c[0], z - q.c[1]) < q.r) return false; if (q.seg && distToSeg(x, z, q.seg[0], q.seg[1]) < q.w / 2) return false; }
    for (const q of NO_TREE) if (Math.hypot(x - q.c[0], z - q.c[1]) < q.r) return false;
    for (const p of placed) if (Math.hypot(x - p[0], z - p[1]) < rClear) return false;
    return true;
  };
  const list = { poplar: [], broad: [], pine: [], blossom: [], crab: [], maple: [], birch: [], lilac: [], willow: [], plane: [], forsythia: [] };
  const noFill = NO_FILL.map(p => p);
  const add = (type, x, z, s = 1) => { placed.push([x, z]); list[type].push([x, z, s]); };
  // 1 道路行道树（杨树为主）
  const pits = [];
  for (const pl of PATHS) for (const sd of [-1, 1]) {
    const op = offsetPolyline(pl, sd * (CONFIG.pathWidth / 2 + 1.6));
    for (const p of samplePolyline(op, 8)) { if (free(p.x, p.z, 6)) { add(rand() < 0.75 ? 'poplar' : 'broad', p.x, p.z, rr(0.85, 1.1)); pits.push(TRS(p.x, 0, p.z, Math.atan2(p.dx, p.dz))); } }
  }
  // 2 松树组团（雷锋像、园林）
  for (const s of PINE_SPOTS) for (let i = 0; i < s.n; i++) { const a = i / s.n * Math.PI * 2 + rr(-0.3, 0.3), r = s.r * rr(0.75, 1.05), x = s.c[0] + Math.cos(a) * r, z = s.c[1] + Math.sin(a) * r; if (free(x, z, 2.6, true)) add('pine', x, z, rr(0.8, 1.15)); }
  // 3 草坪内散植（阔叶 / 海棠 / 松）
  const bb = polyBBox(BND);
  for (let x = bb.x0; x < bb.x1; x += 8.5) for (let z = bb.z0; z < bb.z1; z += 8.5) {
    const px = x + rr(-3, 3), pz = z + rr(-3, 3); if (rand() < 0.38) continue;
    if (!free(px, pz, 6.5)) continue;
    const k = rand(); add(k < 0.34 ? 'broad' : k < 0.54 ? 'blossom' : k < 0.70 ? 'poplar' : 'pine', px, pz, rr(0.8, 1.15));
  }
  // 4 园林内海棠
  for (const g of GARDEN_POLYS) { const b = polyBBox(g); for (let i = 0; i < 10; i++) { const x = rr(b.x0, b.x1), z = rr(b.z0, b.z1); if (pointInPoly(x, z, g) && free(x, z, 4, true) && !FOOTPRINTS.some(f => pointInPoly(x, z, f.poly))) add('blossom', x, z, rr(0.8, 1.0)); } }
  // 4b 明心亭园林显式点位
  for (const [type, x, z, s] of GARDEN_TREES) { list[type].push([x, z, s]); placed.push([x, z]); }
  // 4c v7 主楼前平台梧桐树池（悬铃木 + 树下连翘；y = 平台面高程）
  for (const [type, x, z, s, y] of FRONT_TREES) { list[type].push([x, z, s, y]); if (type === 'plane') placed.push([x, z]); }
  // 4d v13 照片实证点位（lnsylight 逐图点位 → 世界坐标，仿射拟合残差 < 0.3 m；点位是原站地图点，不是测量机位，故株数/精确位置为推定）。
  //    本段不调用 rand()，其余随机摆放保持不变。
  let evidAdded = 0;
  {
    const near = (c, r, types) => { const o = []; for (const t of types) list[t].forEach((e, i) => { const d = Math.hypot(e[0] - c[0], e[1] - c[1]); if (d < r) o.push({ t, e, d }); }); return o.sort((a, b) => a.d - b.d); };
    const retag = (q, to) => { const a = list[q.t], i = a.indexOf(q.e); if (i >= 0) { a.splice(i, 1); list[to].push(q.e); } };
    const ring = (c, r0, n, a0 = 0) => [...Array(n)].map((_, i) => { const a = a0 + i / n * Math.PI * 2, r = r0 * (0.85 + 0.3 * hash3(c[0] + i, 3, c[1])); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0.85 + 0.25 * hash3(c[0], i, c[1])]; });
    const E = CONFIG.treeEvidence;
    // 北美海棠：点位周边的散植树改为北美海棠，不足 min 株时在空地补栽
    for (const s of E.crab) { const qs = near(s.c, s.r, ['blossom', 'broad', 'poplar']).slice(0, s.max); qs.forEach(q => retag(q, 'crab'));
      let n = qs.length; for (const [x, z, sc] of ring(s.c, s.r * 0.55, 8, 0.4)) { if (n >= s.min) break; if (free(x, z, 3.5)) { add('crab', x, z, sc); n++; evidAdded++; } } }
    // 桃花：点位 7 m 内没有花树时，先在空地补 1–2 株，补不了再把最近的散植阔叶树改为花树
    for (const c of E.peach) { if (near(c, 7, ['blossom']).length) continue; let n = 0;
      for (const [x, z, sc] of ring(c, 4.5, 6, 1.1)) { if (n >= 2) break; if (free(x, z, 3.2, true)) { add('blossom', x, z, sc); n++; evidAdded++; } }
      if (!n) { const q = near(c, 11, ['broad', 'poplar'])[0]; if (q) retag(q, 'blossom'); } }
    // 松柏：雕像背后/周围（L076 车向忱像身后深绿松柏；L069 青春时代身后覆雪松枝）
    for (const s of E.pine) { let n = near(s.c, s.r + 2, ['pine']).length;
      for (const [x, z, sc] of [...ring(s.c, s.r, s.n + 2, s.a0), ...ring(s.c, s.r + 3, s.n + 3, s.a0 + 0.5), ...ring(s.c, s.r + 6, s.n + 4, s.a0 + 0.2)]) { if (n >= s.n) break; if (s.side && (x - s.c[0]) * s.side[0] + (z - s.c[1]) * s.side[1] < 0) continue; if (free(x, z, 2.6, true)) { add('pine', x, z, sc); n++; evidAdded++; } } }
  }
  console.info('树木实证点位：补栽 ' + evidAdded + ' 株；北美海棠 ' + list.crab.length + '，花树 ' + list.blossom.length + '，松 ' + list.pine.length);
  // 5 校外行道树
  const street = [];
  const bndO = offsetPoly(cleanPoly(WP('boundary')), 1);
  for (const [x, z] of STREET_TREES) if (!pointInPoly(x, z, bndO) && !GATE_CLEAR.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) street.push([x, z, rr(0.9, 1.1)]);
  list.broad.push(...street);

  const g = new THREE.Group(), cntAll = {}, sub = [];
  TREE_LOD.items.length = 0; TREE_LOD.groups.length = 0;
  let triNear = 0, triFar = 0, protoN = 0;
  const tints = [[1.0, 1.0, 0.86], [0.92, 0.97, 0.9], [0.86, 0.95, 0.98], [0.95, 0.93, 0.85], [0.9, 0.9, 0.92]];
  const mkIM = (geo, cap) => { const m = new THREE.InstancedMesh(geo, TREE_ATLAS.mat, cap); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = TREE_ATLAS.depth;
    for (let i = 0; i < cap; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); m.count = 0; m.userData.n = 0; return m; };
  const _svInst = _seed;
  for (const [type, arr] of Object.entries(list)) {
    if (!arr.length) continue;
    const sp = TREE_SPECIES[type], np = Math.min(sp.protos, arr.length), gi = TREE_LOD.groups.length;
    const nearG = [...Array(np)].map((_, i) => treeProtoGeo(type, i, 0)), farG = treeProtoGeo(type, 0, 1);
    const pick = arr.map(([x, , z], i) => (i + Math.floor(hash3(x, 1, z) * np)) % np), counts = Array(np).fill(0); pick.forEach(p => counts[p]++);
    const G = { near: nearG.map((geo, i) => mkIM(geo, Math.max(1, counts[i]))), far: mkIM(farG, arr.length) };
    TREE_LOD.groups.push(G);
    const grpT = new THREE.Group(); G.near.forEach(m => grpT.add(m)); grpT.add(G.far);
    arr.forEach(([x, z, s, y0], i) => { const ry = rr(0, 6.28), sx = s * rr(0.86, 1.14), sy = s * rr(0.9, 1.1), t = tints[(rand() * tints.length) | 0], b = rr(0.86, 1.08);
      const c = type === 'forsythia' ? new THREE.Color(1.35 * b, 1.28 * b, 1.1 * b) : /^(blossom|crab|maple|birch|lilac|plane)$/.test(type) ? new THREE.Color(b, b, b) : new THREE.Color(t[0] * b, t[1] * b, t[2] * b);
      TREE_LOD.items.push({ x, z, g: gi, p: pick[i], m: TRS(x, y0 || 0, z, ry, [sx, sy, sx]), c, near: null });
      triNear += nearG[pick[i]].userData.tris; triFar += farG.userData.tris; });
    protoN += np + 1; cntAll[type] = arr.length; sub.push([type, grpT, nearG, farG]);
  }
  { const nAll = Object.values(list).reduce((a, b) => a + b.length, 0); _seed = _svInst; for (let i = 0; i < (nAll - evidAdded) * 5; i++) rand(); }   // v13：把全局随机序列对齐到“未补栽”时的状态，后续绿篱/小品的随机摆放不变
  updateTreeLOD(true);
  const total = Object.values(cntAll).reduce((a, b) => a + b, 0);
  reg('ground.trees', 'zone.ground', `乔木（${total} 株）`, g, { basis: BASIS.PHOTO,
    desc: `程序化树木 v6（依据实拍照片 L037 L039 L052 L058 O001 O005 L050 的北方校园树）：每株 = 递归分枝的枝干骨架（主干 → 主枝 → 侧枝 → 小枝，树皮纹理，主干离地约 1.2 m 以下刷白）+ 沿枝梢分布的大量小叶簇卡片（交叉面片 + 程序化叶片 alpha 纹理），轮廓不规则、有空隙透光；内部叶簇按到树冠中心距离调暗（简单 AO），个体随机色相（黄绿—深绿—蓝绿）、低饱和度。每树种 1–3 个原型 × InstancedMesh（枝干与叶簇共用一张图集 → 每原型 1 次 draw call，共 ${protoN} 个原型含远景），随机旋转/缩放；相机约 ${TREE_LOD.near} m（高画质 150 m）外换成简化远景原型（每 2 簇取 1 并放大、只留主枝；按 mip 级别放大 alpha 防止远处树冠变稀）。全部用近景时约 ${(triNear / 1000).toFixed(0)}k 三角面，全部远景约 ${(triFar / 1000).toFixed(0)}k。株位为程序布置（避让建筑、道路；球场边 6 m 内、以及球场与相邻建筑之间的带内不种树——用户更正）；明心亭园林树按照片显式布置。`,
    craft: MATLIB.tree.craft, material: ['tree'] });
  const desc = { crab: '北美海棠（实拍照片 L065「花海晴空」：国际部红砖楼旁成片盛开的玫红色花海）：直立小乔木，花色深玫红；株数与精确位置为推定（按原站地图点位周边布置）。', plane: '悬铃木（梧桐，用户确认）：主楼前绿色塑胶平台南缘、西缘各一排（v8：南缘间距约 14 m、西缘 3 棵，升旗台正前方留空），每株立于方形木条凳树池中；粗壮通直主干约 3 m 分出 4–5 根主枝斜上展开，高大伞形树冠（v8 用户确认：树高约 14–18 m、冠幅约 10–12 m），斑驳灰白—绿褐片状剥落树皮，宽大掌状叶以大叶簇卡片表现。', forsythia: '连翘（用户说“可能是连翘”）：梧桐树池凳圈内、树干周围的低矮拱垂花灌丛，满枝黄色小花（花簇卡片实例化）。', poplar: '高瘦竖向：通直主干约 14 m，侧枝以 26–38° 斜上着生、下长上短，形成窄柱状树冠（校园行道树主体）。', broad: '宽伞形、细碎：约 3 m 分叉为 3–4 根主枝，三级分枝，叶簇细碎、冠幅约 9–11 m。', willow: '垂柳：主枝斜展，枝梢挂下 2.5–3.5 m 的细长下垂枝条（O005 明心亭水边可见），黄绿色。', pine: '油松：枝干红褐、主干微弯，侧枝近水平层状平展并微上翘，针叶团扁平，深蓝绿色。', blossom: '海棠/桃：约 1.3 m 分叉的花瓶形小乔木，枝梢密集粉白小花团，夹少量绿叶。', maple: '枫树（秋色）：圆冠，红橙叶簇。', birch: '银杏（秋色）：通直主干、塔形树冠，金黄叶簇（沿用原 birch 点位）。', lilac: '丁香：多干丛生花灌木，紫色花序夹绿叶。' };
  for (const [type, grpT, nearG, farG] of sub) reg('ground.trees.' + type, 'ground.trees', `${TREE_SPECIES[type].name}（${cntAll[type]} 株）`, grpT, { basis: type === 'willow' ? '实拍照片 O005' : /^(plane|forsythia)$/.test(type) ? BASIS.USER : BASIS.PHOTO,
    desc: `${desc[type]}原型 ${nearG.length} 个（每个约 ${Math.round(nearG.reduce((a, g) => a + g.userData.tris, 0) / nearG.length)} 三角面）+ 远景简化原型 1 个（约 ${farG.userData.tris} 三角面）。`, craft: MATLIB.tree.craft, material: ['tree'] });
  // 树池
  if (pits.length) reg('ground.pits', 'zone.ground', `树池（${pits.length} 个）`, instanced(merge([B(-0.8, 0.8, -0.05, 0.12, -0.8, -0.68), B(-0.8, 0.8, -0.05, 0.12, 0.68, 0.8), B(-0.8, -0.68, -0.05, 0.12, -0.68, 0.68), B(0.68, 0.8, -0.05, 0.12, -0.68, 0.68)]), M.granite, pits, { cast: false }), { basis: BASIS.STD, desc: '行道树石材树池（1.6 m 方形）。', craft: MATLIB.granite.craft, material: ['granite'] });
  buildHedgesAndProps(free);
}

function buildHedgesAndProps(free) {
  // —— 绿篱：主楼前广场南缘、环路内侧 ——
  const hm = [];
  const mb = polyBBox(WP('主教学楼'));
  // v7：主楼前平台南缘绿篱改为梧桐树池（用户确认）
  if (!CONFIG.planeRow) for (let x = mb.x0 + 2; x < mb.x1 - 2; x += 3.2) { if (Math.abs(x - MW(543, 958)[0]) < 9) continue; hm.push(TRS(x, 0, -49.6, 0, [3.0, 1.0, 1.0])); }
  const loop = MAP.polys.path0.slice(5);
  for (const p of samplePolyline(offsetPolyline(loop, -4.2), 3.4)) hm.push(TRS(p.x, 0, p.z, Math.atan2(-p.dz, p.dx), [3.1, 0.9, 0.9]));
  const hedgeG = RB(-0.5, 0.5, 0, 1, -0.5, 0.5, 0.18, 2);
  reg('ground.hedges', 'zone.ground', '灌木绿篱', instanced(hedgeG, M.shrub, hm), { basis: BASIS.PHOTO, desc: '修剪绿篱（大叶黄杨类）：雕塑环路内侧（照片可见绿篱；位置推定）。v7：主教学楼前平台南缘原绿篱按用户确认改为梧桐树池。', craft: MATLIB.shrub.craft, material: ['shrub'] });
  // —— 路灯 / 长椅 / 垃圾桶 ——
  const lampM = [], benchM = [], binM = [], pools = [];
  // 雕像前通透区（PROP_CLEAR）：沿雕像朝向的纵深 front 内、横向 |t|<half 的小品横移到 |t| = side（广场两侧）
  const clr = (x, z) => { for (const P of PROP_CLEAR) { const dx = x - P.c[0], dz = z - P.c[1], a = dx * P.dir[0] + dz * P.dir[1], t = -dx * P.dir[1] + dz * P.dir[0];
      if (a > P.front[0] && a < P.front[1] && Math.abs(t) < P.half) { const t2 = (t < 0 ? -1 : 1) * P.side; return [P.c[0] + P.dir[0] * a - P.dir[1] * t2, P.c[1] + P.dir[1] * a + P.dir[0] * t2]; } } return [x, z]; };
  let k = 0, dropped = 0, courtDrop = 0;
  // v8：主楼前平台边缘（含台阶带）1.2 m 内不放路灯/长椅，避免插进台阶；低区内小品随地坪下移（groundY）
  const platX = FRONT_PLAT.poly ? offsetPoly(FRONT_PLAT.poly, 1.2) : null, nearPlat = (x, z) => platX && pointInPoly(x, z, platX) && !pointInPoly(x, z, FRONT_PLAT.poly) || (FRONT_PLAT.poly && pointInPoly(x, z, FRONT_PLAT.poly));
  const ENDS = PATHS.flatMap(pl => [pl[0], pl[pl.length - 1]]);
  const atJunction = (x, z, own) => { for (const e of ENDS) if (Math.hypot(x - e[0], z - e[1]) < 10) return true;
    for (const pl of PATHS) if (pl !== own && distToPolyline(x, z, pl) < CONFIG.pathWidth / 2 + 7) return true; return false; };
  for (const pl of PATHS) {
    const op = offsetPolyline(pl, (k++ % 2 ? 1 : -1) * (CONFIG.pathWidth / 2 + 0.6));
    for (const p0 of samplePolyline(op, 24)) { const [px, pz] = clr(p0.x, p0.z); if (nearPlat(px, pz)) continue; const gy = groundY(px, pz); lampM.push(TRS(px, gy, pz)); addGlow(px, 4.35 + gy, pz, 2.6); pools.push(TRS(px, 0.07 + gy, pz, 0, [7, 1, 7])); }
    const bo = offsetPolyline(pl, (k % 2 ? -1 : 1) * (CONFIG.pathWidth / 2 + 0.9));
    for (const p of samplePolyline(bo, 37)) { const ry = Math.atan2(p.dx, p.dz) + (k % 2 ? Math.PI / 2 : -Math.PI / 2), [bx, bz] = clr(p.x, p.z), [cx, cz] = clr(p.x + p.dx * 1.6, p.z + p.dz * 1.6);
      // v6（用户：交叉部分没有椅子）：道路交叉口/端点附近不放长椅与垃圾桶；被挪到雕像广场两侧的（雷锋小广场）保留
      const moved = Math.abs(bx - p.x) + Math.abs(bz - p.z) > 0.01;
      if (!moved && atJunction(p.x, p.z, pl)) { dropped++; continue; }
      if (COURT_CLEAR.some(P => pointInPoly(bx, bz, P) || pointInPoly(cx, cz, P)) || COURT_BETWEEN[0](bx, bz)) { courtDrop++; continue; }
      if (nearPlat(bx, bz) || nearPlat(cx, cz)) continue;
      benchM.push(TRS(bx, groundY(bx, bz), bz, ry)); binM.push(TRS(cx, groundY(cx, cz), cz)); }
  }
  // 学子广场环形坐凳旁灯
  const [qx, qz] = MAP.markers['学子广场'];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; lampM.push(TRS(qx + Math.cos(a) * 13.5, 0, qz + Math.sin(a) * 13.5)); addGlow(qx + Math.cos(a) * 13.5, 4.35, qz + Math.sin(a) * 13.5, 2.6); pools.push(TRS(qx + Math.cos(a) * 13.5, 0.07, qz + Math.sin(a) * 13.5, 0, [7, 1, 7])); }
  const pole = merge([cyl(0.06, 0.09, 4.0, 0, 0, 0, 8), RB(-0.18, 0.18, 0, 0.3, -0.18, 0.18, 0.03, 1), cyl(0.24, 0.16, 0.1, 0, 4.55, 0, 12), cyl(0.05, 0.05, 0.15, 0, 4.65, 0, 6)]);
  const head = merge([cyl(0.15, 0.2, 0.5, 0, 4.05, 0, 12)]);
  const bench = merge([RB(-0.9, 0.9, 0.42, 0.47, -0.22, 0.22, 0.015, 1), RB(-0.9, 0.9, 0.5, 0.85, 0.2, 0.25, 0.015, 1), B(-0.8, -0.74, 0, 0.45, -0.2, 0.2), B(0.74, 0.8, 0, 0.45, -0.2, 0.2), B(-0.8, -0.74, 0.45, 0.85, 0.18, 0.24), B(0.74, 0.8, 0.45, 0.85, 0.18, 0.24)]);
  const bin = merge([cyl(0.22, 0.2, 0.85, 0, 0, 0, 12), cyl(0.24, 0.24, 0.06, 0, 0.85, 0, 12)]);
  const pm = new THREE.Group();
  pm.add(instanced(pole, M.lampPole, lampM), instanced(head, M.lampGlow, lampM, { cast: false }), instanced(bench, M.bench, benchM), instanced(bin, M.lampPole, binM));
  // 夜间地面光斑
  const pc = cnv(128), px = pc.getContext('2d'), gr = px.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,150,0.55)'); gr.addColorStop(0.5, 'rgba(255,200,130,0.18)'); gr.addColorStop(1, 'rgba(255,200,130,0)');
  px.fillStyle = gr; px.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(pc); poolTex.colorSpace = THREE.SRGBColorSpace;
  POOL_MAT.m = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
  const poolMesh = new THREE.InstancedMesh(pg, POOL_MAT.m, pools.length); pools.forEach((m, i) => poolMesh.setMatrixAt(i, m)); poolMesh.userData.fx = true; poolMesh.userData.noAO = true; poolMesh.renderOrder = 2; poolMesh.visible = false;
  POOL_MAT.mesh = poolMesh;
  pm.add(poolMesh);
  reg('ground.props', 'zone.ground', `路灯 ${lampM.length} / 长椅 ${benchM.length} / 垃圾桶 ${binM.length}`, pm, { basis: BASIS.STD, desc: `沿校内道路约 24 m 一盏庭院灯（夜间暖色点亮，地面光斑），保留；长椅 + 垃圾桶约 37 m 一组，仅放在路段中部——v6 按用户反馈“交叉部分没有椅子”删去道路交叉口/端点 10 m 内的 ${dropped} 组；雷锋小广场两侧的长椅保留；按用户更正，各球场（J K L M N O）边 6 m 内以及球场与相邻建筑之间的人行带（球场外 16 m 内且距建筑 10 m 内）不放长椅/垃圾桶（删去 ${courtDrop} 组），该处路灯暂保留（推定，无照片依据）。布置均为推定。`, craft: MATLIB.led.craft, material: ['led', 'steelPaint', 'wood'] });
}
const POOL_MAT = {};
const COURT_CLEAR = [], COURT_BETWEEN = [];   // 球场外扩 6 m：不种树、不放长椅/垃圾桶
