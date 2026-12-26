/* ============================ 建筑生成器：多边形轮廓 → 分段挤出 + 立面细部 ============================ */
const FOOTPRINTS = [];     // {poly, pad}：供树木/小品避让
const BUILT = {};          // id -> {slabs, h}
const WIN_LIT_P = 0.42;    // 夜间亮灯比例

function reg(id, parent, name, object, extra = {}) { return registerPart({ id, parent, name, object, ...extra }); }
function grp(...objs) { const g = new THREE.Group(); for (const o of objs) if (o) g.add(o); return g; }
function hexColor(h) { return new THREE.Color(h); }

/* 窗户构件几何（本地：x 沿墙，y 向上，z 朝外；原点 = 窗洞底边中点、墙面上） */
const _winGeoCache = new Map();
function windowGeo(w, h, { frame = 0x3f4b50, trim = 0xe9e1d2, surround = true, mullion = true, transom = 0.7, sill = true, fw = 0.07, panes = 2, grid = 0, hood = 0, cols = 0, rowsAt = null, hoodBox = 0 } = {}) {
  const key = [w, h, frame, trim, surround, mullion, transom, sill, fw, panes, grid, hood, cols, rowsAt, hoodBox].join('|');
  if (_winGeoCache.has(key)) return _winGeoCache.get(key);
  const fr = [], tr = [], hw = w / 2;
  fr.push(B(-hw, hw, 0, fw, 0, 0.09), B(-hw, hw, h - fw, h, 0, 0.09), B(-hw, -hw + fw, 0, h, 0, 0.09), B(hw - fw, hw, 0, h, 0, 0.09));
  // v14 分格窗（主教学楼实拍 L013 L014 O004）：cols 列等分竖梃 + rowsAt 处横档（下亮 / 开启扇 / 上亮），框料同色
  if (cols) { for (let k = 1; k < cols; k++) { const u = -hw + w * k / cols; fr.push(B(u - 0.03, u + 0.03, fw, h - fw, 0, 0.085)); } for (const t of rowsAt || []) fr.push(B(-hw, hw, h * t - 0.03, h * t + 0.03, 0, 0.09)); }
  else if (mullion && w > 0.9) for (let k = 1; k < panes; k++) { const u = -hw + w * k / panes; fr.push(B(u - (panes > 2 ? 0.04 : 0.025), u + (panes > 2 ? 0.04 : 0.025), fw, h - fw, 0, 0.08)); }
  if (grid) { for (let k = 1; k < grid; k++) { const y = h * k / grid; fr.push(B(-hw, hw, y - 0.015, y + 0.015, 0, 0.05)); } for (let j = 1; j < panes * 2; j += 2) { const u = -hw + w * j / (panes * 2); fr.push(B(u - 0.015, u + 0.015, fw, h - fw, 0, 0.05)); } }
  if (transom && !cols) fr.push(B(-hw, hw, h * transom - 0.025, h * transom + 0.025, 0, 0.07));
  // v5：窗台石与窗套略凸出墙面（窗台 0.2 m、窗套 0.08 m），窗框内收形成阴影
  if (sill) tr.push(B(-hw - 0.12, hw + 0.12, -0.1, 0.0, -0.02, 0.2));
  if (surround) tr.push(B(-hw - 0.14, -hw, 0, h + 0.14, 0, 0.08), B(hw, hw + 0.14, 0, h + 0.14, 0, 0.08), B(-hw - 0.14, hw + 0.14, h, h + 0.14, 0, 0.08));
  const hd = [];
  if (hoodBox) hd.push(B(-hw - 0.06, hw + 0.06, h + 0.02, h + 0.02 + hoodBox, 0, 0.16), B(-hw - 0.06, hw + 0.06, h + 0.02, h + 0.06, 0.16, 0.2));   // v14 窗上方灰绿色金属窗楣盒（L014 O004）
  else if (hood) hd.push(B(-hw - 0.2, hw + 0.2, h + 0.14, h + 0.3, 0, 0.34), B(-hw - 0.2, hw + 0.2, h + 0.08, h + 0.14, 0.26, 0.34));   // 深灰金属窗楣（L014）
  const paint = (gs, c) => gs.map(g => { normGeo(g); const n = g.attributes.position.count, a = new Float32Array(n * 3), col = hexColor(c); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; });
  const all = [...paint(fr, frame), ...paint(tr, trim), ...(hd.length ? paint(hd, hood) : [])];
  const geo = mergeGeometries(all, false);
  const glass = new THREE.PlaneGeometry(w - 0.04, h - 0.04); glass.translate(0, h / 2, 0.035);
  const r = { frame: geo, glass };
  _winGeoCache.set(key, r); return r;
}
const M_WINFRAME = () => { if (!M.winFrameVC) M.winFrameVC = mat('windowFrame', { color: 0xffffff, vertexColors: true, roughness: 0.5, metalness: 0.25 }); return M.winFrameVC; };

/* 窗位：沿一段墙均布；返回 u 值数组 */
function windowSlots(L, spec) {
  const m = spec.margin ?? 0.9, bay = spec.bay;
  if (L < spec.w + 2 * 0.5) return [];
  let n = Math.floor((L - 2 * m) / bay); if (n < 1) n = 1;
  const s = (L - 2 * m) / n, out = [];
  for (let k = 0; k < n; k++) {
    const u = m + s * (k + 0.5);
    if (spec.pair && s >= 2 * spec.w + 0.6) { const g = (spec.gap ?? spec.w + 0.5) / 2; out.push(u - g, u + g); } else out.push(u);
  }
  return out;
}

/**
 * buildMass(opt)：
 *  id/parent/name/basis/desc/craft —— 注册信息（建筑根部件由调用方注册时可传 rootRegistered:true）
 *  poly          世界坐标轮廓
 *  splits        [{x0,x1,floors|h}] 沿 X 分段（世界坐标），未覆盖部分用默认 floors
 *  floors, fh    默认层数与层高
 *  wall, trim, roof  材质；parapet 女儿墙高
 *  win           窗规格 {w,h,sill,bay,pair,gap,frame,trimColor,surround,transom,litP}
 *  doors         [{dir:[nx,nz], t, w, h, canopy}]
 *  holes         内庭洞口（仅单段建筑）
 */
function buildMass(o) {
  const fh = o.fh || CONFIG.floorHeight, P = o.snap === false ? cleanPoly(o.poly) : orthoSnap(cleanPoly(o.poly));
  const par = o.parapet ?? 1.1, belt = o.belts !== false;
  const bb = polyBBox(P);
  // —— 分段 ——
  const brk = new Set([bb.x0 - 1, bb.x1 + 1]);
  for (const s of o.splits || []) { if (s.x0 > bb.x0 && s.x0 < bb.x1) brk.add(s.x0); if (s.x1 > bb.x0 && s.x1 < bb.x1) brk.add(s.x1); }
  const xs = [...brk].sort((a, b) => a - b);
  const slabs = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], xm = (a + b) / 2;
    const sp = (o.splits || []).find(s => xm > s.x0 && xm < s.x1);
    const floors = sp ? (sp.floors ?? o.floors) : o.floors, h = sp && sp.h ? sp.h : floors * fh;
    const poly = xs.length === 2 ? P : clipPolyX(P, a, b);
    if (poly.length >= 3 && Math.abs(polyArea(poly)) > 1) slabs.push({ poly, x0: a, x1: b, floors, h, fh: sp && sp.fh ? sp.fh : fh, noWin: sp && sp.noWin });
  }
  const walls = [], trims = [], roofs = [], equip = [], doorGlass = [], cornice = [];
  const wins = (o.wins || (o.win ? [o.win] : [])).map(w => {
    const sp = { margin: 0.9, sill: 0.9, litP: WIN_LIT_P, ...w };
    sp.geo = windowGeo(sp.w, sp.h, { frame: sp.frame ?? 0x3f4b50, trim: sp.trimColor ?? 0xe9e1d2, surround: sp.surround !== false, transom: sp.transom ?? 0.7, mullion: sp.mullion !== false, sill: sp.sillBox !== false, panes: sp.panes || 2, grid: sp.grid || 0, hood: sp.hood || 0, cols: sp.cols || 0, rowsAt: sp.rowsAt || null, hoodBox: sp.hoodBox || 0 });
    sp.M = []; sp.D = []; sp.L = []; return sp; });
  const faces = [];   // {a,b,n,y0,y1,f0,f1,len,slab}
  let uAcc = 0;
  // 竖直切分线上的边按所有切点再细分，逐段探测另一侧是否为相邻分段（内部台阶墙）
  const cutXs = xs.slice(1, -1);
  for (const s of slabs) {
    const p = s.poly;
    for (let i = 0; i < p.length; i++) {
      const a0 = p[i], b0 = p[(i + 1) % p.length], n = edgeNormal(p, i), len0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]);
      if (len0 < 0.05) continue;
      if (o.skipEdge && o.skipEdge(a0, b0, n, s)) continue;
      let pieces = [[a0, b0]];
      const X = cutXs.find(X => Math.abs(a0[0] - X) < 0.02 && Math.abs(b0[0] - X) < 0.02);
      if (X !== undefined) {
        const zs = new Set(); for (const t of slabs) for (const q of t.poly) if (Math.abs(q[0] - X) < 0.02) zs.add(q[1]);
        const lo = Math.min(a0[1], b0[1]), hi = Math.max(a0[1], b0[1]), dir = Math.sign(b0[1] - a0[1]);
        const cuts = [...zs].filter(z => z > lo + 0.05 && z < hi - 0.05).sort((u, v) => (u - v) * dir);
        const pts = [a0, ...cuts.map(z => [X, z]), b0]; pieces = [];
        for (let k = 0; k < pts.length - 1; k++) pieces.push([pts[k], pts[k + 1]]);
      }
      for (const [a, b] of pieces) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
        let y0 = 0, f0 = 0;
        if (X !== undefined) {
          const qx = (a[0] + b[0]) / 2 + n[0] * 0.08, qz = (a[1] + b[1]) / 2 + n[1] * 0.08;
          const nb = slabs.find(t => t !== s && pointInPoly(qx, qz, t.poly));
          if (nb) { if (nb.h >= s.h - 0.01) continue; y0 = nb.h; f0 = nb.floors; }
        }
        faces.push({ a, b, n, y0, y1: s.h, f0, f1: s.floors, len, slab: s, cut: y0 > 0 });
      }
    }
  }
  if (o.holes) for (const hp of o.holes) { const s = slabs[0], p = cleanPoly(hp); for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n0 = edgeNormal(p, i), n = [-n0[0], -n0[1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]); faces.push({ a, b, n, y0: 0, y1: s.h, f0: 0, f1: s.floors, len, slab: s, hole: true }); } }

  // —— 门 ——
  const doorsAt = [];
  for (const d of o.doors || []) {
    let best = null, bs = -1;
    for (const f of faces) { if (f.y0 > 0 || f.hole) continue; const dot = f.n[0] * d.dir[0] + f.n[1] * d.dir[1]; if (dot < 0.85) continue; const sc = f.len * (d.pick === 'near' ? 1 : 1) + (d.near ? -Math.hypot((f.a[0] + f.b[0]) / 2 - d.near[0], (f.a[1] + f.b[1]) / 2 - d.near[1]) * 50 : 0); if (sc > bs) { bs = sc; best = f; } }
    if (!best) continue;
    const u = (d.t ?? 0.5) * best.len, w = d.w || 3, h = d.h || 3;
    doorsAt.push({ f: best, u0: u - w / 2 - 0.4, u1: u + w / 2 + 0.4 });
    const tx = (best.b[0] - best.a[0]) / best.len, tz = (best.b[1] - best.a[1]) / best.len, n = best.n;
    const cx = best.a[0] + tx * u, cz = best.a[1] + tz * u;
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1])).setPosition(cx, 0, cz);
    const parts = [B(-w / 2 - 0.25, w / 2 + 0.25, 0, h + 0.3, 0, 0.12)];   // 门套（后续挖成框）
    const fr = [B(-w / 2 - 0.25, -w / 2, 0, h + 0.3, 0, 0.14), B(w / 2, w / 2 + 0.25, 0, h + 0.3, 0, 0.14), B(-w / 2 - 0.25, w / 2 + 0.25, h, h + 0.3, 0, 0.14), B(-0.04, 0.04, 0, h, 0, 0.1)];
    parts.length = 0; parts.push(...fr);
    if (d.canopy !== false) parts.push(RB(-w / 2 - 1.2, w / 2 + 1.2, h + 0.35, h + 0.65, 0, d.canopyDepth || 2.6, 0.05));
    parts.push(RB(-w / 2 - 1.0, w / 2 + 1.0, 0, 0.15, 0, 1.6, 0.03), RB(-w / 2 - 0.7, w / 2 + 0.7, 0.15, 0.3, 0, 0.9, 0.03));
    for (const g of parts) { g.applyMatrix4(basis); trims.push(g); }
    const gl = new THREE.PlaneGeometry(w, h); gl.translate(0, h / 2, 0.05); gl.applyMatrix4(basis); doorGlass.push(gl);
  }

  for (const f of faces) {
    const { a, b, n, y0, y1, len } = f;
    walls.push(wallQuad(a, b, y0, y1, n, 0));
    // 女儿墙 + 压顶
    if (!f.hole && par > 0) {
      trims.push(edgeBox(a, b, n, -0.25, 0, y1, y1 + par, 0));
      if (!o.cornice) trims.push(edgeBox(a, b, n, -0.32, 0.07, y1 + par, y1 + par + 0.12, 0.07));
    }
    if (o.cornice && !f.hole) cornice.push(edgeBox(a, b, n, 0, 0.2, y1 - 0.45, y1 + 0.05, 0.2), edgeBox(a, b, n, -0.32, 0.12, y1 + par, y1 + par + 0.14, 0.12));
    if (f.hole) trims.push(edgeBox(a, b, n, -0.06, 0.08, y1, y1 + 0.5, 0.08));
    // 腰线 / 勒脚
    const sfh = f.slab.fh;
    if (belt && !f.hole) {
      const bh = (o.beltH ?? 0.24) / 2, bd = o.beltD ?? 0.07;
      for (let k = Math.max(1, f.f0); k < f.f1; k++) trims.push(edgeBox(a, b, n, 0, bd, k * sfh - bh, k * sfh + bh, bd));
      if (y0 === 0) trims.push(edgeBox(a, b, n, 0, 0.05, 0, 0.55, 0.05));
    }
    // 窗
    for (const sp of wins) {
      if (f.slab.noWin || (o.skipWin && o.skipWin(f, sp))) continue;
      const slots = sp.slotsFn ? sp.slotsFn(len, f) : windowSlots(len, sp);
      const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
      const rot = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1]));
      for (let fl = f.f0; fl < f.f1; fl++) {
        if (sp.floors && !sp.floors.includes(fl)) continue;
        for (const u of slots) {
          if (fl === 0 && doorsAt.some(d => d.f === f && u > d.u0 && u < d.u1)) continue;
          if (o.winFilter && !o.winFilter(f, fl, u, sp)) continue;
          const y = fl * sfh + sp.sill;
          if (y + sp.h > y1 - 0.1) continue;
          const m = rot.clone().setPosition(a[0] + tx * u, y, a[1] + tz * u);
          sp.M.push(m); (rand() < sp.litP ? sp.L : sp.D).push(m);
          if (o.onWindow) o.onWindow(m, f, fl, u, sp);
        }
      }
    }
  }
  // 屋面
  for (const s of slabs) roofs.push(polyFlat(s.poly, s.h + 0.03, s === slabs[0] && o.holes ? o.holes.map(cleanPoly) : []));
  // 屋顶设备 + 雨水管
  if (o.equipment !== false) for (const s of slabs) {
    const A = Math.abs(polyArea(s.poly)); if (A < 150 || s.h < 5) continue;
    const inner = offsetPoly(s.poly, -2.5), bbx = polyBBox(inner); let cnt = Math.min(10, Math.floor(A / 180)), tries = 0;
    while (cnt > 0 && tries++ < 200) {
      const x = rr(bbx.x0, bbx.x1), z = rr(bbx.z0, bbx.z1); if (!pointInPoly(x, z, inner) || (o.holes && o.holes.some(hp => pointInPoly(x, z, offsetPoly(hp, 2))))) continue;
      const k = rand();
      if (k < 0.6) { equip.push(RB(x - 0.55, x + 0.55, s.h, s.h + 1.0, z - 0.45, z + 0.45, 0.04, 1), RB(x - 0.6, x + 0.6, s.h, s.h + 0.12, z - 0.5, z + 0.5, 0.02, 1)); }
      else if (k < 0.8) equip.push(cyl(0.9, 0.9, 1.8, x, s.h + 0.4, z, 14), RB(x - 1, x + 1, s.h, s.h + 0.4, z - 1, z + 1, 0.03, 1));
      else equip.push(RB(x - 1.4, x + 1.4, s.h, s.h + 2.2, z - 0.9, z + 0.9, 0.06, 1));
      cnt--;
    }
  }
  if (o.pipes !== false) {
    const outer = P;
    for (let i = 0; i < outer.length; i += 2) {
      const pr = outer[(i - 1 + outer.length) % outer.length], c = outer[i], nx = outer[(i + 1) % outer.length];
      const cr = (c[0] - pr[0]) * (nx[1] - c[1]) - (c[1] - pr[1]) * (nx[0] - c[0]);
      if ((cr > 0) !== (polyArea(outer) > 0)) continue;   // 仅凸角
      const n1 = edgeNormal(outer, (i - 1 + outer.length) % outer.length), n2 = edgeNormal(outer, i);
      const h = slabs.reduce((m, s) => pointInPoly(c[0] - (n1[0] + n2[0]) * 0.5, c[1] - (n1[1] + n2[1]) * 0.5, s.poly) ? s.h : m, slabs[0].h);
      const along = [(nx[0] - c[0]), (nx[1] - c[1])], al = Math.hypot(...along);
      const qx = c[0] + n2[0] * 0.13 + along[0] / al * 0.35, qz = c[1] + n2[1] * 0.13 + along[1] / al * 0.35;
      equip.push(cyl(0.065, 0.065, h + par - 0.2, qx, 0, qz, 8), RB(qx - 0.15, qx + 0.15, h + par - 0.5, h + par - 0.2, qz - 0.15, qz + 0.15, 0.02, 1));
    }
  }

  const res = { slabs, faces, meshes: {} };
  const castW = o.cast !== false;
  res.meshes.walls = mesh(merge(walls), o.wall, { cast: castW });
  res.meshes.trim = trims.length ? mesh(merge(trims), o.trim || o.wall) : null;
  res.meshes.roof = mesh(merge(roofs), o.roof || M.roof, { cast: false });
  res.meshes.equip = equip.length ? mesh(merge(equip), M.galv) : null;
  const wTotal = wins.reduce((t, sp) => t + sp.M.length, 0);
  if (wTotal || doorGlass.length) {
    const g = new THREE.Group();
    for (const sp of wins) {
      if (!sp.M.length) continue;
      g.add(instanced(sp.geo.frame, M_WINFRAME(), sp.M, { cast: false }));
      const tk = sp.tint || [1, 1, 1];
      const tint = ms => ms.map(m => { const v = 0.86 + 0.2 * rand(); return new THREE.Color(v * tk[0], v * (0.98 + 0.03 * rand()) * tk[1], v * (0.97 + 0.05 * rand()) * tk[2]); });   // 每樘玻璃明度/色相微差
      if (sp.D.length) g.add(instanced(sp.geo.glass, sp.glassMat || o.glassMat || M.winGlass, sp.D, { cast: false, colors: tint(sp.D) }));
      if (sp.L.length) g.add(instanced(sp.geo.glass, sp.glassLitMat || o.glassLitMat || M.winLit, sp.L, { cast: false, colors: tint(sp.L) }));
    }
    if (doorGlass.length) g.add(mesh(merge(doorGlass), o.doorMat || M.winGlass, { cast: false }));
    g.children.forEach(c => { c.userData.noAO = true; }); res.meshes.windows = g; res.winCount = wTotal;
  }
  if (cornice.length) res.meshes.cornice = mesh(merge(cornice), o.cornice);
  FOOTPRINTS.push({ poly: P, pad: o.pad ?? 3 });
  BUILT[o.id] = res;
  if (o.register !== false) registerMass(o, res);
  return res;
}
function registerMass(o, res) {
  const id = o.id, wallKey = o.wall.userData.key, basis = o.compBasis || null;
  reg(id + '.walls', id, '外墙（' + MATLIB[wallKey].name + '）', res.meshes.walls, { desc: o.wallDesc || '按地图轮廓逐边挤出的外墙面。', craft: MATLIB[wallKey].craft, basis });
  if (res.meshes.windows) reg(id + '.windows', id, `门窗（${res.winCount} 樘窗）`, res.meshes.windows, { desc: o.winDesc || '窗框、玻璃（夜间随机约 40 % 亮灯）、窗台与入口门。', craft: MATLIB.windowFrame.craft, material: ['windowFrame', 'glass'], basis });
  if (res.meshes.cornice) reg(id + '.cornice', id, '檐口线脚', res.meshes.cornice, { desc: o.corniceDesc || '女儿墙顶部檐口线脚与压顶。', craft: MATLIB[o.cornice.userData.key].craft, basis });
  if (res.meshes.trim) reg(id + '.trim', id, '腰线 / 女儿墙 / 压顶 / 入口', res.meshes.trim, { desc: o.trimDesc || '每层水平腰线、勒脚、女儿墙与压顶（小倒角），入口雨棚与台阶。', craft: MATLIB[(o.trim || o.wall).userData.key].craft, basis });
  reg(id + '.roof', id, '屋面', res.meshes.equip ? grp(res.meshes.roof, res.meshes.equip) : res.meshes.roof, { desc: '平屋面（防水 + 保护层），屋顶空调外机、水箱、风机等设备与雨水管（示意）。', craft: MATLIB.roofMembrane.craft, material: ['roofMembrane', 'galv'], basis: BASIS.STD });
}
/* 世界 x（沿建筑长轴）由地图 x + 参考 y 换算 */
function mxToX(mx, my) { return MW(mx, my)[0]; }
/* 攀援植物面片（沿某些墙面） */
function ivyOnFaces(faces, filter, maxH, cover = 0.6) {
  const gs = [];
  for (const f of faces) {
    if (!filter(f)) continue;
    const tx = (f.b[0] - f.a[0]) / f.len, tz = (f.b[1] - f.a[1]) / f.len;
    let u = rr(0.5, 3);
    while (u < f.len - 1) {
      const w = rr(2, 6), h = Math.min(maxH, f.y1) * rr(0.45, 1.0);
      if (rand() < cover) {
        const a = [f.a[0] + tx * u, f.a[1] + tz * u], b = [f.a[0] + tx * Math.min(f.len - 0.3, u + w), f.a[1] + tz * Math.min(f.len - 0.3, u + w)];
        const g = wallQuad([a[0] + f.n[0] * 0.12, a[1] + f.n[1] * 0.12], [b[0] + f.n[0] * 0.12, b[1] + f.n[1] * 0.12], 0, h, f.n, rand() * 5);
        gs.push(g);
      }
      u += w + rr(0.5, 3);
    }
  }
  return gs.length ? mesh(merge(gs), M.ivy, { cast: false }) : null;
}

/* 近轴边吸附：与坐标轴夹角 < tol 的边拉直（地图描边误差为厘米级） */
function orthoSnap(p, tolDeg = 3) {
  const q = p.map(v => [v[0], v[1]]), t = Math.tan(tolDeg * Math.PI / 180);
  for (let it = 0; it < 4; it++) for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], dx = Math.abs(b[0] - a[0]), dz = Math.abs(b[1] - a[1]);
    if (dx > 0.5 && dz / dx < t) { const z = (a[1] + b[1]) / 2; a[1] = z; b[1] = z; }
    else if (dz > 0.5 && dx / dz < t) { const x = (a[0] + b[0]) / 2; a[0] = x; b[0] = x; }
  }
  return cleanPoly(q, 0.03);
}
