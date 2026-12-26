/* ============================ 地面、道路、广场、围墙、主校门 ============================ */
const PATHS = [];        // 世界坐标折线（校内道路）
const PLAZAS = [];       // {poly} 或 {c,r}
const NO_TREE = [];      // 额外禁植区 {c:[x,z], r}
function offsetPolyline(pl, d) {
  return pl.map((p, i) => {
    const a = pl[Math.max(0, i - 1)], b = pl[Math.min(pl.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] - dz / l * d, p[1] + dx / l * d];
  });
}
function resamplePolyline(pl, n) {
  const seg = [], tot = []; let L = 0;
  for (let i = 0; i < pl.length - 1; i++) { const l = Math.hypot(pl[i + 1][0] - pl[i][0], pl[i + 1][1] - pl[i][1]); seg.push(l); L += l; }
  const out = [];
  for (let k = 0; k <= n; k++) { let s = L * k / n, i = 0; while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; } const t = Math.min(1, s / seg[i]); out.push([pl[i][0] + (pl[i + 1][0] - pl[i][0]) * t, pl[i][1] + (pl[i + 1][1] - pl[i][1]) * t]); }
  return out;
}
function buildGround() {
  const BND = cleanPoly(WP('boundary'));
  // —— 外部地面 ——
  const gg = new THREE.PlaneGeometry(2600, 2600, 60, 60); gg.rotateX(-Math.PI / 2); gg.translate(-30, -0.08, -170);
  const cols = [], p = gg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const n = 0.84 + 0.07 * Math.sin(x * 0.013 + 1.3) * Math.cos(z * 0.011) + 0.04 * Math.sin(x * 0.05 + z * 0.03); cols.push(n, n, n); }
  gg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  let outerMat = mat('residential', { map: TEX.cityGround, roughness: 1, vertexColors: true });   // v12：校外改为街区硬地色调（示意），不再是纯绿地
  if (CONFIG.westLow) {   // v8：校外大地面在西侧低区范围内丢弃片元，露出下沉的柏油面（该平面整体在 −0.08 m，会遮住 −0.27 m 的低区）
    const Z = westZone();
    outerMat.onBeforeCompile = sh => {
      sh.uniforms.zonePts = { value: Z.map(([x, z]) => new THREE.Vector2(x, z)) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(position, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vWXZ; uniform vec2 zonePts[${Z.length}];
        bool inZone(vec2 p) { bool c = false; for (int i = 0, j = ${Z.length - 1}; i < ${Z.length}; j = i++) { vec2 a = zonePts[i], b = zonePts[j];
          if (((a.y > p.y) != (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) c = !c; } return c; }`)
        .replace('void main() {', 'void main() {\n  if (inZone(vWXZ)) discard;');
    };
    outerMat.customProgramCacheKey = () => 'outerGroundZone';
  }
  const outer = mesh(gg, outerMat, { cast: false });
  reg('ground.outer', 'zone.city', '校外地面', outer, { basis: BASIS.STD, desc: '校园外部地面（示意：简化为街区硬地与零星绿地色块）。', craft: '—', material: ['residential'] });

  // —— 校园草坪（围墙内）——
  const lawnG = polyFlat(BND, -0.03, CONFIG.westLow ? [westZone()] : []), lc = [], lp = lawnG.attributes.position;   // v8：西侧低区挖洞
  for (let i = 0; i < lp.count; i++) lc.push(1, 1, 1);
  lawnG.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  reg('ground.lawn', 'zone.ground', '校园草坪', mesh(lawnG, M.grass, { cast: false }), { basis: BASIS.STD, desc: '围墙内未铺装区域为草坪（推定）。', craft: MATLIB.grass.craft, material: ['grass'] });

  // —— 道路 path*（5 m 沥青混凝土路面，v6 用户确认：路基本都是黑色柏油）——
  const w = CONFIG.pathWidth, roadG = [], kerbG = [];
  for (const k of Object.keys(MAP.polys).filter(k => /^path\d+$/.test(k))) {
    let pl = MAP.polys[k];
    // v11：车棚 G 南移后，通往 G 的 path17 末端截到 G 新南端（原本即止于 G 南缘），避免道路伸进车棚
    if (k === 'path17' && G_SHIFT.dz > 0) { const zG = polyBBox(WP(CONFIG.canopies.G.poly)).z1; pl = pl.map(([x, z]) => [x, Math.max(z, zG)]); }
    PATHS.push(pl);
    if (CONFIG.westLow && k === 'path1') continue;   // v8：path1 进入西侧低区，单独按高程生成（buildWestLow）
    roadG.push(ribbon(pl, w, 0.02));
    for (const s of [-1, 1]) { const op = offsetPolyline(pl, s * (w / 2 + 0.06)); for (let i = 0; i < op.length - 1; i++) { const a = op[i], b = op[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2) continue; const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; kerbG.push(edgeBox(a, b, n, -0.07, 0.07, -0.05, 0.13, -0.6)); } }
  }
  // 建筑四周散水/铺装、跑道外环、各场地外沿
  const apron = [];
  const inLow = P => CONFIG.westLow && (() => { const [cx, cz] = polyCentroid(P), Z = westZone(); return pointInPoly(cx, cz, Z) || WEST_LOW_BLD.some(k => { const [bx, bz] = polyCentroid(WP(CONFIG.buildings[k].poly)); return Math.hypot(cx - bx, cz - bz) < 3; }); })();
  for (const f of FOOTPRINTS) if (!inLow(f.poly) && !f.noApron) apron.push(polyFlat(offsetPoly(f.poly, 2.4), 0.0));
  apron.push(polyFlat(offsetPoly(TRACK_OUTLINE, 3.0), -0.012));
  for (const r of SITE_RECTS) if (!inLow(r.P) && !r.raised) apron.push(polyFlat(offsetPoly(r.P, 1.5), 0.0));
  reg('ground.paths', 'zone.ground', '校内道路（地图 path0–23）', grp(mesh(merge(roadG), M.roadAsphalt, { cast: false }), mesh(merge(kerbG), M.kerb, { cast: false })),
    { basis: BASIS.MAP + ' + 用户确认', desc: `走向：校园地图 path0–path23 共 ${PATHS.length} 条道路折线；面层：用户确认“路的部分基本都是黑色柏油”——统一做成 ${w} m 宽深灰黑色沥青混凝土路面（细颗粒纹理、局部修补/磨损色差，不加标线），两侧浅灰花岗岩路缘石。园林小径（明心亭青砖/碎石路、红门长廊步道、爱因斯坦门小路）与主楼前绿色塑胶场地不在此列。`, craft: MATLIB.roadAsphalt.craft, material: ['roadAsphalt', 'kerb'] });
  reg('ground.apron', 'zone.ground', '建筑散水与周边铺装', mesh(merge(apron), M.paver, { cast: false }), { basis: BASIS.STD, desc: '建筑四周 2.4 m、跑道外 3 m、场地外 1.5 m 铺装（推定）。', craft: MATLIB.paver.craft, material: ['paver'] });

  // —— 广场（花岗岩）——
  const pz = [];
  const mainP = WP('主教学楼'), mb = polyBBox(mainP);
  // 主楼前（南门口 → 跑道北缘）整片绿色塑胶场地（用户确认）：东西取主楼外包 + 地图 x 458–720，南北从楼前到跑道北缘外铺装
  const FR = CONFIG.frontRubber, frA = MW(FR.mx[0], FR.my[1]), frB = MW(FR.mx[1], FR.my[1]);
  const front = [[Math.min(mb.x0, frA[0]), mb.z1 - 6], [Math.max(mb.x1, frB[0]), mb.z1 - 6], [Math.max(mb.x1, frB[0]), -48.5], [Math.min(mb.x0, frA[0]), -48.5]];
  PLAZAS.push({ poly: front });
  if (!M.rubberGreen) M.rubberGreen = mat('epdm', { map: TEX.epdmGreen, normalMap: TEX.epdmN, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.88 });
  reg('ground.frontRubber', 'zone.ground', '主楼前绿色塑胶场地', mesh(polyFlat(front, 0.012), M.rubberGreen, { cast: false }), { basis: BASIS.USER,
    desc: `用户确认：主教学楼南侧门口到操场跑道北缘之间整片地面为绿色塑胶场地（地图约 x ${FR.mx[0]}–${FR.mx[1]}、y ${FR.my[0]}–${FR.my[1]}；世界范围约 x ${front[0][0].toFixed(0)}…${front[1][0].toFixed(0)} m、z ${front[0][1].toFixed(0)}…${front[2][1].toFixed(0)} m），含升旗台周边、羽毛球场 M、篮球场 J 所在区域（两场地自身亦为绿色塑胶 + 白线）。`, craft: MATLIB.epdm.craft, material: ['epdm'] });
  const xz = MAP.markers['学子广场'];
  pz.push(disc(xz[0], xz[1], 15, 0.03)); PLAZAS.push({ c: xz, r: 15 });
  // 雕塑轴线（车向忱 → 雷锋）与环路内广场
  const c1 = MAP.markers['车向忱雕像'], c2 = MAP.markers['雷锋雕像'];
  pz.push(segXZ(c1[0], c1[1], c2[0], c2[1], 7, 0.03), disc(c1[0], c1[1], 9, 0.032), disc(c2[0], c2[1], 9, 0.032));
  PLAZAS.push({ seg: [c1, c2], w: 9 }, { c: c1, r: 10 }, { c: c2, r: 10 });
  for (const k of ['青春时代', '爱因斯坦门', '老校门']) { const m = MAP.markers[k], r = k === '老校门' && CONFIG.westLow ? 4.5 : 7; pz.push(disc(m[0], m[1], r, 0.03)); PLAZAS.push({ c: m, r: r + 1 }); }   // v8：老校门铺装缩小，避开西侧低区
  // 正门入口铺装（门内沥青入口段 + 门外沿街前场花岗岩铺地）在 buildMainGate 中生成
  reg('ground.plaza', 'zone.ground', '广场铺装', mesh(merge(pz), M.granite, { cast: false }), { basis: BASIS.MAP, desc: '学子广场、雕塑轴线与各雕塑周边：花岗岩大板铺装（位置据地图标注，范围推定）。', craft: MATLIB.granite.craft, material: ['granite'] });

  // —— 围墙（boundary）——
  const GF = gateFrame(BND);
  const pts = [...BND, BND[0]], wallG = [], pierM = [], barM = [], railG = [], solidG = [], capG = [], ventG = [], solidPierM = [];
  const SW = CONFIG.southWall; let solidLen = 0;
  const CWS = cornerWallSkips();   // v9：西南角圆角墙替代的 boundary 段（单独在 buildCornerWall 中生成）
  for (let i = 0; i < pts.length - 1; i++) {
    if (CWS && CWS.skip.has(i)) continue;
    const A = pts[i], Bp = pts[i + 1], len = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]);
    // 正门临街段开口：门卫室北缘 → 题字墙南端之间由正门构筑物替代
    const segs = [];
    if (i === GF.seg) { const ta = (GF.gz + GF.open[0] - A[1]) / (Bp[1] - A[1]), tb = (GF.gz + GF.open[1] - A[1]) / (Bp[1] - A[1]); const t0 = Math.min(ta, tb), t1 = Math.max(ta, tb); segs.push([0, t0], [t1, 1]); } else if (CWS && i === CWS.trim.i) segs.push([CWS.trim.t0, CWS.trim.t1]); else segs.push([0, 1]);
    for (const [t0, t1] of cutWallOpenings(segs, A, Bp)) {
      const ax = A[0] + (Bp[0] - A[0]) * t0, az = A[1] + (Bp[1] - A[1]) * t0, bx = A[0] + (Bp[0] - A[0]) * t1, bz = A[1] + (Bp[1] - A[1]) * t1, L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
      if (L < 0.5) continue;
      // v7（用户确认）：校园南侧与校外建筑、道路接壤的边界（含看台背后、临崇山中路段）为实体围墙：米黄抹灰墙身 + 浅灰压顶 + 勒脚 + 少量通风孔
      if (SW && (A[1] + Bp[1]) / 2 > SW.zMin && i !== GF.seg) {
        const H = SW.height, T = SW.thick / 2, place = g => { g.rotateY(-ang); g.translate((ax + bx) / 2, 0, (az + bz) / 2); return g; };
        solidG.push(place(B(-L / 2, L / 2, 0.45, H, -T, T)));
        wallG.push(place(RB(-L / 2 - 0.05, L / 2 + 0.05, 0, 0.45, -T - 0.04, T + 0.04, 0.02, 1)));
        capG.push(place(RB(-L / 2 - 0.08, L / 2 + 0.08, H, H + 0.12, -T - 0.06, T + 0.06, 0.02, 1)), place(B(-L / 2, L / 2, H - 0.62, H - 0.56, -T - 0.025, T + 0.025)));
        const np = Math.max(1, Math.round(L / SW.pier));
        for (let k = 0; k <= np; k++) { const t = -L / 2 + L * k / np, px = ax + (bx - ax) * k / np, pz = az + (bz - az) * k / np; if (!(CWS && Math.hypot(px - CWS.pt[0], pz - CWS.pt[1]) < 1.0)) solidPierM.push(TRS(px, 0, pz, -ang));
          if (k < np && k % 3 === 1) ventG.push(place(B(t + L / np / 2 - 0.3, t + L / np / 2 + 0.3, 1.0, 1.25, -T - 0.012, T + 0.012))); }
        solidLen += L; continue;
      }
      const g = RB(-L / 2 - 0.15, L / 2 + 0.15, 0, 0.6, -0.15, 0.15, 0.03, 1); g.rotateY(-ang); g.translate((ax + bx) / 2, 0, (az + bz) / 2); wallG.push(g);
      const np = Math.max(1, Math.ceil(L / 3.6));
      for (let k = 0; k <= np; k++) { const s = k / np; pierM.push(TRS(ax + (bx - ax) * s, 0, az + (bz - az) * s, -ang)); }
      barM.push(wallQuad([ax, az], [bx, bz], 0.6, 2.15, [-(bz - az) / L, (bx - ax) / L], 0));
      for (const y of [0.7, 2.05]) railG.push(tube([ax, y, az], [bx, y, bz], 0.025, 6));
    }
  }
  const pierG = merge([RB(-0.23, 0.23, 0, 2.3, -0.23, 0.23, 0.03, 1), RB(-0.28, 0.28, 2.3, 2.42, -0.28, 0.28, 0.03, 1)]);
  const bars = mesh(merge(barM), M.ironBars, { cast: false }); bars.userData.noAO = true;
  reg('ground.wall', 'zone.ground', '校园围墙（地图 boundary）', grp(mesh(merge(wallG), M.masonry), instanced(pierG, M.masonry, pierM), bars, mesh(merge(railG), M.ironRail, { cast: false })),
    { basis: BASIS.MAP, desc: '严格沿地图 boundary 多边形：0.6 m 砖砌矮墙 + 砖柱（间距 3.6 m）+ 铁艺栏杆，总高约 2.4 m（形式推定）；西侧黄河南大街正门段（门卫室—入口—题字墙，约 41 m）由正门构筑物替代；v11：东边界艺术楼与 H 之间（path7 东端）开约 5.9 m 门洞，装双开铁艺门（见“东侧小区出入口”）。v7：南侧与校外建筑、道路接壤的各段改为实体围墙（见“南侧实体围墙”，用户确认），此处只剩西侧临黄河南大街段与北部各段为铁艺栏杆。', craft: MATLIB.ironRail.craft, material: ['masonry', 'ironRail'] });
  if (solidG.length) {
    const sp = merge([RB(-0.3, 0.3, 0, SW.height + 0.05, -0.3, 0.3, 0.03, 1), RB(-0.35, 0.35, SW.height + 0.05, SW.height + 0.2, -0.35, 0.35, 0.03, 1)]);
    reg('ground.wallSouth', 'zone.ground', '南侧实体围墙', grp(mesh(merge(solidG), M.coatingWarm), mesh(merge(capG), M.grayStone), instanced(sp, M.coatingWarm, solidPierM), mesh(merge(ventG), M.aluDark, { cast: false })),
      { basis: BASIS.USER, desc: `用户确认：校园南侧与校外建筑、道路接壤的边界（地图 boundary 中点 z > ${SW.zMin} m 的各段：临崇山中路的南边界、看台背后段、操场西侧与东侧和校外建筑相邻段，共约 ${solidLen.toFixed(0)} m）大部分为实体墙，而非通透铁艺栏杆。做法：0.45 m 砖砌勒脚 + 米黄色抹灰墙身，总高约 ${SW.height} m，浅灰石材压顶与腰线，约 ${SW.pier} m 一个壁柱，每隔几跨一处小通风孔（形式推定）。西侧黄河南大街段（正门两侧）保持铁艺栏杆现状。`, craft: '条形基础 → 砖砌勒脚 → 加气块/砖砌墙身（设构造柱、壁柱）→ 水泥砂浆抹灰 → 外墙涂料；石材压顶。', material: ['coating', 'stone', 'masonry'] });
  }
  buildMainGate(GF);
}
/* v11：东边界门洞（艺术楼与 H 之间，地图 path7 东端 = boundary 顶点）几何：c 门洞中心、t 沿墙单位向量、o 朝校外单位向量、half 围墙开口半宽 */
let _eg = null;
function eastGateGeom() {
  if (_eg !== null) return _eg;
  const E = CONFIG.eastGate; if (!E) return (_eg = false);
  const BND = cleanPoly(WP('boundary')), p7 = MAP.polys.path7, c = p7[0], n = BND.length;
  let iv = 0; for (let i = 1; i < n; i++) if (Math.hypot(BND[i][0] - c[0], BND[i][1] - c[1]) < Math.hypot(BND[iv][0] - c[0], BND[iv][1] - c[1])) iv = i;
  const a = BND[(iv - 1 + n) % n], b = BND[(iv + 1) % n], tl = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let t = [(b[0] - a[0]) / tl, (b[1] - a[1]) / tl], o = [t[1], -t[0]];
  const inw = [p7[1][0] - c[0], p7[1][1] - c[1]]; if (o[0] * inw[0] + o[1] * inw[1] > 0) o = [-o[0], -o[1]];
  if (t[0] * o[1] - t[1] * o[0] < 0) t = [-t[0], -t[1]];   // 保证 (t, up, o) 为右手系
  const half = E.leafW + E.post + 0.23;                     // 两扇门 + 门柱 + 围墙砖柱半宽
  return (_eg = { c, t, o, half, dist: Math.hypot(BND[iv][0] - c[0], BND[iv][1] - c[1]) });
}
/* 围墙分段 [t0,t1] 扣除门洞（目前仅 v11 东侧小区出入口） */
function cutWallOpenings(segs, A, Bp) {
  const G = eastGateGeom(); if (!G) return segs;
  const dx = Bp[0] - A[0], dz = Bp[1] - A[1], L2 = dx * dx + dz * dz, L = Math.sqrt(L2);
  const tc = ((G.c[0] - A[0]) * dx + (G.c[1] - A[1]) * dz) / L2, perp = Math.abs((G.c[0] - A[0]) * dz - (G.c[1] - A[1]) * dx) / L;
  if (perp > 1.0 || tc < -G.half / L || tc > 1 + G.half / L) return segs;
  const c0 = tc - G.half / L, c1 = tc + G.half / L, out = [];
  for (const [t0, t1] of segs) { if (c1 <= t0 || c0 >= t1) { out.push([t0, t1]); continue; } if (c0 > t0) out.push([t0, c0]); if (c1 < t1) out.push([c1, t1]); }
  return out;
}
/* 正门局部坐标：原点 = path0 与围墙 boundary 西段交点；X 向东（进校方向）、Z 向南（沿街）。西段与世界 Z 轴夹角 < 0.1°，直接按世界轴布置 */
function gateFrame(BND) {
  const p0 = MAP.polys.path0, gz = (p0[0][1] + p0[1][1]) / 2;
  let best = null;
  for (let i = 0; i < BND.length; i++) { const A = BND[i], Bp = BND[(i + 1) % BND.length]; if ((gz - A[1]) * (gz - Bp[1]) > 0 || Math.abs(Bp[1] - A[1]) < 1) continue;
    const x = A[0] + (Bp[0] - A[0]) * (gz - A[1]) / (Bp[1] - A[1]); if (x < p0[0][0] || x > p0[1][0] + 30) continue; if (!best || x < best.gx) best = { gx: x, seg: i }; }
  const C = CONFIG.mainGate, W = C.width / 2;
  return { gx: best.gx, gz, seg: best.seg, street: p0[0][0], W, pil: [W, W + 1.4], wall: [W + 1.4, W + 1.4 + C.wallLen], house: [-W - 9.6, -W - 1.1], open: [-W - 10.4, W + 1.4 + C.wallLen] };
}
const GATEVIEW = {};

/* —— 正门（西门，黄河南大街）：依据 用户确认照片 + 实拍照片 O002 + 网络检索照片（七十周年纪念）；尺寸推定 ——
 * 自北向南沿街：门卫室（一层，浅灰金属板平顶挑檐，下部红褐色面砖）| 入口（约 9 m，不锈钢电动伸缩门收拢在南侧方柱旁 + 黄色道闸箱）
 * | 红褐色花岗岩方柱（比墙高约 1 m，柱顶四分之一圆弧向墙一侧落下）| 白色题字墙（约 20 m，墙面朝西对街，浅灰金属板压顶）；墙前沿街阶梯盆花。 */
function buildMainGate(GF) {
  const id = 'ground.gate', { gx, gz, W } = GF, C = CONFIG.mainGate, X = v => gx + v, Z = v => gz + v;
  const basis = '用户确认照片 + 实拍照片 O002 + 网络检索照片（七十周年纪念）；尺寸推定';
  r2Materials();
  const redStone = nightEmissive(mat('granite', { map: TEX.granite, color: 0x9a5444, roughness: 0.45, emissive: 0x3a1a12, emissiveMap: TEX.granite }), 0.0, 0.6);
  const copper = mat('granite', { map: TEX.granite, color: 0xb5755c, roughness: 0.4, metalness: 0.15 });
  const aluM = mat('alu', { color: 0xc3c6c6, roughness: 0.42, metalness: 0.5 });
  registerPart({ id, parent: 'zone.ground', name: '正门（西门，黄河南大街）', category: '构筑物', basis,
    desc: `依据：用户确认的正门现状照片（与官网 O002 同一场景）+ 实拍照片 O002（官网“校门入口与花坛”）+ 网络检索照片（建校七十周年纪念照，压顶材质以 O002 为准）；位置：地图 path0 西端（黄河南大街东侧，地图 244,696）沿 path0 向东进校，门洞在围墙线上；门卫室在入口北侧（“雪后器物”拍摄站点旁，地图约 290,658，±10 单位）。自北向南沿街依次为：门卫室 | 入口（净宽约 ${C.width} m，电动伸缩门 + 道闸）| 红褐色花岗岩方柱 | 白色题字墙（长约 ${C.wallLen} m、高约 ${C.wallH} m，墙面朝西对街）；墙前沿街阶梯式盆花。各部尺寸为推定。`,
    craft: MATLIB.granite.craft });

  // —— 方柱（红褐色花岗岩）+ 柱顶四分之一圆弧（向墙一侧落下）——
  const [p0, p1] = GF.pil, wallTop = C.wallH, pH = wallTop + 1.2, arcR = 1.0;
  const pil = [RB(X(-0.7), X(0.7), 0, pH, Z(p0), Z(p1), 0.025)];
  { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(arcR, 0); sh.absarc(0, 0, arcR, 0, Math.PI / 2, false); sh.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: false, curveSegments: 20 });
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
    g.translate(X(0.55), wallTop - 0.05, Z(p1)); pil.push(g); }
  // 柱面石材分缝（深色细线）
  const pj = []; for (let y = 0.9; y < pH; y += 0.9) pj.push(B(X(-0.715), X(-0.705), y - 0.01, y + 0.01, Z(p0), Z(p1)));
  reg(id + '.pillar', id, '红褐色花岗岩方柱（柱顶四分之一圆弧）', grp(mesh(merge(pil.slice(0, 1)), redStone), mesh(merge(pil.slice(1)), copper), mesh(merge(pj), M.aluDark, { cast: false })),
    { basis, desc: `入口南侧、题字墙北端的红褐色花岗岩方柱：截面约 1.4 × 1.4 m，高约 ${pH.toFixed(1)} m（比墙顶高约 1.2 m）；柱顶靠墙一侧为四分之一圆弧（半径约 ${arcR} m），弧面朝墙一侧落到墙顶压顶（用户确认照片 / O002）。`, craft: '钢筋混凝土柱芯 + 花岗岩干挂；圆弧段为铜色金属板/石材弧板。', material: ['granite'] });

  // —— 题字墙（墙面朝西对街）——
  const [w0, w1] = GF.wall, body = 2.35, wt = 0.3;
  const wall = [RB(X(-wt), X(wt), 0, body, Z(w0), Z(w1), 0.02)], cope = [], copeJ = [];
  const nSeg = Math.round((w1 - w0) / 3.3);
  for (let k = 0; k < nSeg; k++) { const za = w0 + (w1 - w0) * k / nSeg, zb = w0 + (w1 - w0) * (k + 1) / nSeg;
    cope.push(RB(X(-wt - 0.16), X(wt + 0.16), body, wallTop, Z(za) + 0.012, Z(zb) - 0.012, 0.015, 1)); }
  copeJ.push(B(X(-wt - 0.14), X(wt + 0.14), body + 0.005, wallTop - 0.005, Z(w0) + 0.01, Z(w1) - 0.01));   // 分段缝底衬（深色）
  copeJ.push(B(X(-wt - 0.17), X(wt + 0.17), body - 0.04, body, Z(w0), Z(w1)));                           // 压顶下沿阴影条
  const wallMat = nightEmissive(mat('coating', { map: TEX.paint, color: 0xf6f3ec, roughness: 0.82, emissive: 0x6a5c44 }), 0.0, 0.55);
  const tz = (w0 + w1) / 2 - 2.2;   // 题字正中偏左（面对墙时左 = 北）
  const name = textPlane('辽 宁 省 实 验 中 学', X(-wt - 0.03), 1.5, Z(tz), [-1, 0], 1.45, { weight: 700, color: '#d3a64c', brush: 'BRUSH', stroke: 0.015 });
  const sig = textPlane('郭 沫 若', X(-wt - 0.03), 0.92, Z(tz + 6.6), [-1, 0], 0.52, { weight: 500, color: '#d3a64c', brush: 'BRUSH', stroke: 0.01 });
  reg(id + '.wall', id, '沿街白色题字墙（“辽宁省实验中学”，郭沫若题）', grp(mesh(merge(wall), wallMat), mesh(merge(cope), aluM), mesh(merge(copeJ), M.aluDark, { cast: false }), name, sig),
    { basis, desc: `沿黄河南大街布置、作为临街界面的白色题字墙：长约 ${C.wallLen} m、总高约 ${C.wallH} m（墙身约 ${body} m + 顶部约 ${(wallTop - body).toFixed(2)} m 浅灰金属板通长压顶，约 3.3 m 一段、略向两侧挑出）；墙面朝西对街，正中偏左一行金色书法“辽宁省实验中学”，右下落款“郭沫若”（书法字体，就绪前用回退字体）。压顶材质按 O002 / 用户确认照片（七十周年纪念照中为红褐色石材带，未采用）。`,
      craft: '砖砌/混凝土墙体，米白色石材/涂料饰面；铝板压顶；钛金/铜字背栓固定。', material: ['coating', 'alu', 'gold'] });

  // —— 墙前沿街阶梯式盆花（街一侧人行道上）——
  const blocks = (z, t) => { const u = (z - Z(w0)) / (w1 - w0);   // 0 = 方柱端（北）→ 1 = 南端
    if (t === 0) return 0xf08a1c;                                    // 最高一级靠墙：橙色万寿菊
    if (t === 3) return u < 0.12 ? 0xd8202a : 0xe2307f;              // 最外一级：北段红色一串红、其余粉
    if (u < 0.2) return 0xe2307f; if (u < 0.5) return 0xf6f4f2; return 0xdb3a8a; };   // 中间：粉 | 白 | 粉 成片
  const bedG = potTerrace({ x0: X(-wt - 0.05), x1: X(-wt - 3.7), z0: Z(w0 + 0.2), z1: Z(w1 - 0.2), tiers: 4, rise: 0.2, blocks });
  reg(id + '.bed', id, `墙前沿街阶梯式盆花花坛（约 ${bedG.userData.potCount} 盆）`, bedG, { basis, desc: '题字墙西侧（街一侧人行道上）沿墙通长一大片 4 级阶梯式盆花，前低后高：最上一级靠墙为橙色万寿菊，中部粉、白矮牵牛成片色块，外缘北段红色一串红（O002 / 用户确认照片，季节性摆花）。', craft: '花岗岩砌筑阶梯花台，盆花摆放。', material: ['granite', 'flowers'] });

  // —— 门卫室（入口北侧，一层）——
  const [h0, h1] = GF.house, hx0 = 0.3, hx1 = 7.8, hh = 3.0, ov = 0.75;
  const gh = [RB(X(hx0), X(hx1), 0, hh, Z(h0), Z(h1), 0.03)];
  const tiles = [RB(X(hx0 - 0.03), X(hx1 + 0.03), 0, 0.95, Z(h0) - 0.03, Z(h1) + 0.03, 0.02, 1)];
  for (const [x, z] of [[hx0, h1], [hx1, h1], [hx0, h0], [hx1, h0]]) tiles.push(RB(X(x - 0.35), X(x + 0.35), 0, hh, Z(z - 0.35), Z(z + 0.35), 0.02, 1));
  tiles.push(RB(X(hx0 - 0.05), X(hx0 + 0.6), 0, hh, Z(h1 - 3.4), Z(h1 - 2.7), 0.02, 1));   // 西立面中部壁柱
  const roof = [RB(X(hx0 - ov), X(hx1 + ov), hh, hh + 0.25, Z(h0 - ov), Z(h1 + ov), 0.02, 1)], fas = [], fasJ = [];
  { const y0 = hh, y1 = hh + 0.85, x0 = X(hx0 - ov), x1 = X(hx1 + ov), z0 = Z(h0 - ov), z1 = Z(h1 + ov), t = 0.12;
    fas.push(RB(x0, x1, y0, y1, z1 - t, z1, 0.03, 1), RB(x0, x1, y0, y1, z0, z0 + t, 0.03, 1), RB(x0, x0 + t, y0, y1, z0, z1, 0.03, 1), RB(x1 - t, x1, y0, y1, z0, z1, 0.03, 1));
    for (let z = z0 + 2.4; z < z1 - 0.5; z += 2.4) fasJ.push(B(x0 - 0.012, x0, y0 + 0.02, y1 - 0.02, z - 0.012, z + 0.012));
    for (let x = x0 + 2.4; x < x1 - 0.5; x += 2.4) fasJ.push(B(x - 0.012, x + 0.012, y0 + 0.02, y1 - 0.02, z1, z1 + 0.012)); }
  const ghWin = [];
  { const g = new THREE.PlaneGeometry(4.6, 1.5); g.translate(X(4.3), 1.85, Z(h1) + 0.035); ghWin.push(g);   // 南立面（朝入口）大窗
    const g2 = new THREE.PlaneGeometry(2.4, 1.5); g2.rotateY(-Math.PI / 2); g2.translate(X(hx0) - 0.035, 1.85, Z(h1 - 1.6)); ghWin.push(g2);   // 西立面（朝街）窗
    const g3 = new THREE.PlaneGeometry(2.6, 1.5); g3.rotateY(-Math.PI / 2); g3.translate(X(hx0) - 0.035, 1.85, Z(h0 + 2.2)); ghWin.push(g3); }
  const door = [B(X(1.0), X(2.1), 0, 2.3, Z(h1) + 0.01, Z(h1) + 0.06)];
  reg(id + '.house', id, '门卫室', grp(mesh(merge(gh), M.coating), mesh(merge(tiles), M.brick), mesh(merge(roof), M.concrete), mesh(merge(fas), aluM), mesh(merge(fasJ), M.aluDark, { cast: false }), mesh(merge(ghWin), M.winGlass, { cast: false }), mesh(merge(door), M.aluDark)),
    { basis, desc: `入口北侧一层门卫室（约 ${(hx1 - hx0).toFixed(1)} × ${(h1 - h0).toFixed(1)} m、高约 ${(hh + 0.85).toFixed(1)} m）：平屋顶四周挑出约 ${ov} m，挑檐为浅灰金属板饰面（与题字墙压顶同材质，用户确认照片）；转角方柱与墙裙为红褐色面砖，其余为浅色墙面，朝入口与朝街大玻璃窗。位置依“雪后器物”拍摄站点（门卫室旁，地图约 290,658）推定。`,
      craft: '砖混结构；面砖薄贴；铝板挑檐。', material: ['coating', 'brick', 'alu', 'glass'] });

  // —— 电动伸缩门（收拢于方柱旁）+ 导轨 + 黄色道闸 ——
  const rails = [], N = 16, za = W - 0.1, step = 0.115, H = 1.6;
  for (let k = 0; k < N; k++) { const z = za - k * step; rails.push(B(X(-0.04), X(0.04), 0.12, H, Z(z) - 0.012, Z(z) + 0.012)); }
  for (let k = 0; k < N - 1; k++) { const z = za - k * step; for (const [ya, yb] of [[0.15, H - 0.05], [H - 0.05, 0.15]]) rails.push(tube([X(0), ya, Z(z)], [X(0), yb, Z(z - step)], 0.01, 4)); }
  const zh = za - (N - 1) * step;
  rails.push(RB(X(-0.16), X(0.16), 0.05, H + 0.15, Z(zh - 0.3), Z(zh), 0.03, 1));   // 机头
  rails.push(tube([X(0), H + 0.02, Z(za)], [X(0), H + 0.02, Z(zh)], 0.025, 6));
  for (const z of [za, zh - 0.15]) rails.push(cyl(0.07, 0.07, 0.06, X(0), 0.06, Z(z), 8).rotateZ(0));
  const track = [B(X(-0.06), X(0.06), 0, 0.03, Z(-W), Z(W))];
  const gateY = mat('paint', { color: 0xf2c31b, roughness: 0.5 }), gateK = mat('paint', { color: 0x222222, roughness: 0.6 });
  const box = [RB(X(1.0), X(1.35), 0, 1.0, Z(-W - 0.55), Z(-W - 0.2), 0.03, 1)], armY = [], armK = [];
  for (let k = 0; k < 8; k++) (k % 2 ? armK : armY).push(B(X(1.35 + k * 0.45), X(1.35 + (k + 1) * 0.45), 0.86, 0.94, Z(-W - 0.41), Z(-W - 0.34)));
  reg(id + '.rail', id, '不锈钢电动伸缩门与道闸', grp(mesh(merge(rails), M.stainless), mesh(merge(track), M.stainless, { cast: false }), mesh(merge(box), gateY), mesh(merge(armY), gateY, { cast: false }), mesh(merge(armK), gateK, { cast: false })),
    { basis, desc: `入口（净宽约 ${C.width} m）设不锈钢电动伸缩门：折叠剪刀格栅，现状收拢在南侧方柱旁（长约 ${(N * step).toFixed(1)} m），地面导轨横跨入口；门卫室前黄色道闸控制箱 + 黄黑相间闸杆（用户确认照片 / O002）。`, craft: MATLIB.stainless.craft, material: ['stainless', 'paint'] });

  // —— 入口铺装：门外沿街前场（人行道外缘 → 围墙线）花岗岩；车行入口沥青（跨人行道）与门内入口段 ——
  const fx0 = GF.street + 5.2, fz0 = Z(GF.house[0] - 4), fz1 = Z(GF.wall[1] + 4);
  const fore = [polyFlat([[fx0, fz0], [X(0), fz0], [X(0), fz1], [fx0, fz1]], 0.1)];
  const drive = [polyFlat([[GF.street, Z(-W)], [X(0.4), Z(-W)], [X(0.4), Z(W)], [GF.street, Z(W)]], 0.115),
    polyFlat([[X(0.4), Z(-W)], [X(14), Z(-3.2)], [X(14), Z(3.2)], [X(0.4), Z(W)]], 0.04)];
  reg(id + '.pave', id, '门前沿街前场与车行入口', grp(mesh(merge(fore), M.granite, { cast: false }), mesh(merge(drive), M.roadAsphalt, { cast: false })),
    { basis, desc: '人行道外缘至围墙线之间的沿街前场为花岗岩铺地（盆花花坛即摆在此处）；车行入口跨人行道为沥青路面，与校内 path0 沥青路相接（范围推定）。', craft: MATLIB.granite.craft, material: ['granite', 'roadAsphalt'] });

  NO_TREE.push({ c: [X(-6), Z(10)], r: 22 }, { c: [X(6), Z(-6)], r: 12 });
  GATE_CLEAR.push({ x0: fx0 - 12, x1: X(20), z0: fz0 - 2, z1: fz1 + 2 });
  // O002 / 用户确认照片机位：黄河南大街东侧前场上、题字墙西南约 8 m，视线朝东北略偏东（墙在右侧斜向展开、方柱居中偏左、门卫室与伸缩门在左后）。
  // 注：门卫室在入口北侧，若机位在入口西北向东南看则门卫室出画，故按照片构图取此机位。
  Object.assign(GATEVIEW, { pos: [X(-7.6), 1.5, Z(13.8)], target: [X(0.6), 2.9, Z(8.6)], fov: 56, wall: [X(0), Z(w0), Z(w1)] });
}
const GATE_CLEAR = [];   // 正门前场不种行道树

/* —— 城市道路 street*（沥青 + 人行道 + 中线）—— */
function buildStreets() {
  const id = 'city.streets';
  registerPart({ id, parent: 'zone.city', name: '城市道路（黄河南大街 / 崇山中路）', category: '道路', basis: '校园地图 + 官方示意图', desc: '地图 street_west_a/b（西侧黄河南大街）与 street_south_a/b（南侧道路，官方 2025 开放日示意图标注为“崇山中路”）两条边线之间做成沥青路面，外侧人行道与行道树；两条路口设蓝底白字路名牌。', craft: MATLIB.asphalt.craft });
  const road = [], walk = [], marks = [], kerb = [];
  const pairs = [['street_west_a', 'street_west_b'], ['street_south_a', 'street_south_b']];
  for (const [ka, kb] of pairs) {
    const A = resamplePolyline(MAP.polys[ka], 120), Bp = resamplePolyline(MAP.polys[kb], 120);
    for (let i = 0; i < A.length - 1; i++) road.push(quadXZ([A[i], A[i + 1], Bp[i + 1], Bp[i]], -0.02));
    const mid = A.map((p, i) => [(p[0] + Bp[i][0]) / 2, (p[1] + Bp[i][1]) / 2]);
    for (let i = 0; i < mid.length - 1; i += 2) marks.push(segXZ(mid[i][0], mid[i][1], lerp(mid[i][0], mid[i + 1][0], 0.6), lerp(mid[i][1], mid[i + 1][1], 0.6), 0.15, -0.01));
    for (const q of [A, Bp]) {
      const other = q === A ? Bp : A, side = Math.sign(((q[60][0] - other[60][0]) * 1) + ((q[60][1] - other[60][1]) * 1) || 1);
      const dir = [q[60][0] - other[60][0], q[60][1] - other[60][1]], dl = Math.hypot(...dir);
      const off = q.map(p => [p[0] + dir[0] / dl * 2.6, p[1] + dir[1] / dl * 2.6]);
      walk.push(ribbon(off, 5.2, 0.1, { joints: false }));
      const ko = q.map(p => [p[0] + dir[0] / dl * 0.05, p[1] + dir[1] / dl * 0.05]);
      for (let i = 0; i < ko.length - 1; i++) kerb.push(segXZ(ko[i][0], ko[i][1], ko[i + 1][0], ko[i + 1][1], 0.15, 0.12));
      for (let i = 0; i < off.length; i += 3) STREET_TREES.push([off[i][0] + dir[0] / dl * 1.2, off[i][1] + dir[1] / dl * 1.2]);
    }
  }
  const wm = mesh(merge(walk), M.paver, { cast: false });
  // 路名牌（蓝底白字）
  const signs = new THREE.Group(), poles = [];
  const sgn = (name, x, z, n) => { const t = textPlane(name, x + n[0] * 0.06, 3.1, z + n[1] * 0.06, n, 0.62, { color: '#ffffff', key: 'paintBlue' in MATLIB ? 'paint' : 'paint', weight: 700, emissive: 0, night: [0, 0.2], metal: 0 });
    const bd = edgeBox([x - n[1] * 1.0, z + n[0] * 1.0], [x + n[1] * 1.0, z - n[0] * 1.0], n, -0.03, 0.03, 2.75, 3.45, 0); poles.push(cyl(0.05, 0.05, 3.5, x - n[0] * 0.1, 0, z - n[1] * 0.1, 8)); signs.add(mesh(bd, mat('paint', { color: 0x1d4f9a, roughness: 0.5 })), t); };
  { const q = MAP.polys.street_south_b, i = Math.floor(q.length / 2), p0 = resamplePolyline(q, 40)[18]; sgn('崇山中路', p0[0], p0[1] - 4, [0, -1]); }
  { const p0 = resamplePolyline(MAP.polys.street_west_a, 40)[16]; sgn('黄河南大街', p0[0] + 4, p0[1], [1, 0]); }
  signs.add(mesh(merge(poles), M.lampPole));
  reg(id + '.road', id, '沥青路面与标线', grp(mesh(merge(road), M.asphalt, { cast: false }), mesh(merge(marks), M.paint, { cast: false })), { desc: '沥青混凝土路面，道路中心虚线。', craft: MATLIB.asphalt.craft, material: ['asphalt', 'paint'] });
  reg(id + '.walk', id, '人行道', grp(wm, mesh(merge(kerb), M.kerb, { cast: false })), { desc: '道路两侧 5 m 人行道（混凝土砖）与路缘石。', craft: MATLIB.paver.craft, material: ['paver', 'kerb'] });
  reg(id + '.signs', id, '路名牌“崇山中路”“黄河南大街”', signs, { basis: '官方示意图', desc: '蓝底白字路名牌：南侧“崇山中路”（官方 2025 开放日示意图标注）、西侧“黄河南大街”（学校地址）；位置与样式推定。', craft: '镀锌钢管立杆 + 铝板反光路名牌。', material: ['paint', 'steelPaint'] });
}
const STREET_TREES = [];
