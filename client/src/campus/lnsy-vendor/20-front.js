/* ============================ v7：主楼前抬高平台 + 梧桐树池 + 操场南侧看台（乒乓球室） ============================ */
defMat('sportFloor', '运动地胶（PVC）', '#a63c34', 'PVC 运动地板（乒乓球专用地胶），厚约 6–7 mm，表面压纹防滑，红褐色。', '基层找平 → 自流平 → 满铺地胶 → 焊缝。');
defMat('softPad', '墙面防护软包', '#2b5ea8', '阻燃海绵 + 防水 PU 革面层的墙面软包，厚约 40 mm，高约 1.5 m。', '木龙骨/阻燃板基层 → 成品软包块挂装。');
defMat('ttTable', '乒乓球台', '#1f4f9a', '标准乒乓球台：2.74 × 1.525 m，台面高 0.76 m，蓝色哑光台面、白色 2 cm 边线与 3 mm 中线，球网高 15.25 cm。', '成品器材，折叠式底架 + 万向轮。');
defMat('seatPlastic', '看台塑料座椅', '#2a64c0', 'HDPE 中空吹塑看台座椅，抗紫外线，按色块分段（蓝 | 橙 | 绿 | 蓝）。', '膨胀螺栓固定于看台踏步。');
const FRONT_TREES = [];     // [type, x, z, scale, y]：buildTrees 读取
const FRONT_PLAT = {};
const STAND_INFO = {};

/* —— v8 西侧低区（用户确认）：篮球场 L / 排球场 O / 西侧柏油路一带比操场跑道面低 d m，连续柏油面 —— */
const WEST_LOW_BLD = ['gym', 'library'];
let _westZone = null;
function westZone() {
  if (_westZone) return _westZone;
  const FP = CONFIG.frontPlatform, xStep = FP.xWest - (FP.westSteps - 1) * FP.tread, R = CONFIG.westLow.rampZ[1];
  const gym = polyBBox(WP('体育馆')), lib = polyBBox(WP('逸夫图书馆'));
  // 体育馆东墙根 → 图书馆南墙根 → 道路 path1 东缘 → 平台西缘台阶脚 → 跑道北直道西端外（缓坡）→ 器材房 C 北侧
  _westZone = [[gym.x1, lib.z1 - 0.2], [-88.5, lib.z1 - 0.2], [-88.5, R], [-71.6, R], [xStep, -83.4], [xStep, -49.8 + CONFIG.westLow.slope], [-85, -49.8 + CONFIG.westLow.slope], CONFIG.lowWall ? (() => { const sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly)))); return [sb.x1, sb.z0 + 0.05]; })() : [-94.5, -53.5], [gym.x1, -53.5]];
  return _westZone;
}
function groundY(x, z) {
  if (FRONT_PLAT.poly && pointInPoly(x, z, FRONT_PLAT.poly)) return FRONT_PLAT.H0;
  if (CONFIG.westLow && pointInPoly(x, z, westZone())) return -CONFIG.westLow.d;
  return 0;
}
function buildWestLow() {
  const W = CONFIG.westLow; if (!W) return;
  const D = W.d, Z = westZone(), [r0, r1] = W.rampZ;
  for (const id of ['b.gym', 'b.library', 'site.flood']) { const p = PARTS.get(id); if (p) p.object.position.y -= D; }
  for (const id of ['site.L', 'site.O']) { const p = PARTS.get(id); if (p) p.object.position.y -= D + 0.055; }   // 场地面层顶与柏油面基本齐平
  const surf = [polyFlat(Z, -D)];
  // 跑道北直道西端外与柏油路交界：slope m 长缓坡（−d → 0）
  let xs = Z[5][0], xs0 = -85;
  if (CONFIG.lowWall) { const [ox, ow] = CONFIG.lowWall.opening; xs0 = ox - ow / 2; xs = ox + ow / 2; }   // v9：矮墙开口处保留缓坡
  surf.push(quad4([xs0, -D + 0.004, -49.8], [xs, -D + 0.004, -49.8], [xs, 0.0, -49.8 + W.slope], [xs0, 0.0, -49.8 + W.slope]));
  // 边缘路沿（缓坡段、平台台阶段、道路穿越处除外）
  const kerb = [];
  const seg = (a, b, skip) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const g = B(-L / 2, L / 2, -D, 0.03, -0.08, 0.08); g.rotateY(-ang); g.translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); kerb.push(g); };
  for (let i = 0; i < Z.length; i++) { const a = Z[i], b = Z[(i + 1) % Z.length];
    if (i === 4 || i === 5 || (CONFIG.lowWall && i === 6)) continue;     // 平台台阶脚、缓坡 / v9 大理石矮墙
    if (i === 2) { seg(a, [-77.0, a[1]]); continue; }                       // 北缘：道路穿越处留口
    if (i === 3) continue;                                                 // 道路东缘（斜段）由道路路沿处理
    seg(a, b); }
  // path1：低区内为 −d，rampZ 段渐变到 0，北段为 0；路沿只在低区外生成
  const pl = MAP.polys.path1, w = CONFIG.pathWidth, yAt = z => z > r1 ? -D : z < r0 ? 0 : -D * (z - r0) / (r1 - r0);
  const pts = []; for (let i = 0; i < pl.length - 1; i++) { const [ax, az] = pl[i], [bx, bz] = pl[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } pts.push(pl[pl.length - 1]);
  const pos = [], uv = [], idx = [], rk = [];
  pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, y = yAt(z) + 0.02;
    pos.push(x - nx * w / 2, y, z - nz * w / 2, x + nx * w / 2, y, z + nz * w / 2); uv.push(0, i, w, i);
    if (i) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, (i - 1) * 2 + 1, i * 2, i * 2 + 1);
    if (i && z < r1 + 0.5) for (const sd of [-1, 1]) { const p0 = pts[i - 1], y0 = yAt(p0[1]) + 0.02, o = w / 2 + 0.06;
      const A = [p0[0] + sd * nx * o, p0[1] + sd * nz * o], Bq = [x + sd * nx * o, z + sd * nz * o], yy = Math.min(y, y0);
      const L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), g = B(-L / 2 - 0.02, L / 2 + 0.02, yy - 0.07, Math.max(yy + 0.13, 0.03), -0.07, 0.07); g.rotateY(-Math.atan2(Bq[1] - A[1], Bq[0] - A[0])); g.translate((A[0] + Bq[0]) / 2, 0, (A[1] + Bq[1]) / 2); rk.push(g); } });
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fixWindingUp(pos, idx); rg.setIndex(idx); rg.computeVertexNormals();
  const end = pl[pl.length - 1], cap = arcBand(end[0], end[1], 0, w / 2, 0, Math.PI * 2, 0.02 - D, 20);
  registerPart({ id: 'ground.westLow', parent: 'zone.ground', name: '篮球场 L / 排球场 O 一带连续柏油面（低区）', category: '分组', basis: BASIS.USER,
    desc: `用户确认：篮球场 L 的 4 块场地之间、篮球场与排球场 O 之间、排球场之间及周边原绿色草带全部取消，从体育馆、图书馆墙根一直到道路 path1 统一为连续柏油面，只保留白线（用户截图 courts_all_asphalt）。用户确认：这一片（含西侧柏油路）比操场跑道面低约 ${D} m——体育馆、图书馆、L、O、投光灯杆随之整体下移 ${D} m（建筑北、西侧勒脚埋入地坪）；操场跑道（北直道西端外）与柏油路交界处为一段约 ${W.slope} m 长的缓坡；道路 path1 在 z ≈ ${r0}…${r1} m 段由 0 渐降到 −${D} m 与北侧道路衔接；主楼前平台西缘三级台阶落到这片柏油面（每级约 ${((CONFIG.frontPlatform.h + D) / CONFIG.frontPlatform.westSteps * 100).toFixed(0)} cm）。低区其余边缘为花岗岩路沿收口（推定）。`,
    craft: '路基 → 水稳碎石 → 沥青混凝土面层（细粒式）→ 场地内标线；边缘花岗岩路沿；缓坡段与跑道基层顺接。' });
  registerPart({ id: 'ground.westLow.surface', parent: 'ground.westLow', name: '连续柏油面与缓坡', basis: BASIS.USER, desc: `低区柏油面（顶面 −${D} m）+ 跑道交界处 ${W.slope} m 长缓坡。`, craft: MATLIB.asphalt.craft, material: ['asphalt'], object: mesh(merge(surf), M.courtAsphalt, { cast: false }) });
  registerPart({ id: 'ground.westLow.kerb', parent: 'ground.westLow', name: '低区边缘路沿', basis: BASIS.STD, desc: '低区与周边草坪/地坪高差处的花岗岩路沿（推定）。', craft: MATLIB.granite.craft, material: ['granite'], object: mesh(merge(kerb), M.granite, { cast: false }) });
  registerPart({ id: 'ground.westLow.path1', parent: 'ground.westLow', name: '道路 path1（随低区下降）', basis: BASIS.USER, desc: `校内道路 path1：低区内顶面 −${D} m，北段渐变坡（z ≈ ${r0}…${r1} m）回到 0，两侧路沿只在低区外。`, craft: MATLIB.roadAsphalt.craft, material: ['roadAsphalt', 'kerb'],
    object: grp(mesh(merge([rg, cap]), M.roadAsphalt, { cast: false }), rk.length ? mesh(merge(rk), M.kerb, { cast: false }) : null) });
  PLAZAS.push({ poly: Z });
}

/* —— 主楼前绿色塑胶场地抬高平台（用户确认）—— */
function buildFrontPlatform() {
  const C = CONFIG.frontPlatform, H0 = C.h, tr = C.tread, DL = CONFIG.westLow ? CONFIG.westLow.d : 0;
  const nS = C.southSteps, nW = C.westSteps, nE = C.eastSteps, rS = H0 / nS, rW = (H0 + DL) / nW, rE = nE ? H0 / nE : 0;
  const xW = C.xWest, xE = C.xEast, zS = C.zSouth ?? (-TK.R8 - (nS - 1) * tr - 0.02);   // 南缘：最低一级台阶前沿正好落在跑道外缘
  // 北缘沿主教学楼南立面（向北缩进 0.3 m 藏入楼体），主楼整体随平台抬高并加勒脚
  const mp = WP('主教学楼'), face = mp.slice(1, 11).map(([x, z]) => [x, z - 0.3]);
  const zNW = face[0][1], zNE = -78.9;
  const poly = [[xW, zNW], ...face, [xE, zNE], [xE, zS], [xW, zS]];
  Object.assign(FRONT_PLAT, { H0, xW, xE, zS, zNW, poly });
  // 抬高平台上的既有部件整体上移
  const lifted = ['b.main', 'site.J', 'site.M', 'lm.pergola', 'lm.flag', 'ground.frontRubber', ...Object.entries(CONFIG.sites).filter(([, S]) => S.raise).map(([k]) => 'site.' + k)];
  for (const id of lifted) { const p = PARTS.get(id); if (p) p.object.position.y += H0; }
  if (MAINHALL.pos) { MAINHALL.pos[1] += H0; MAINHALL.target[1] += H0; }
  const fr = PARTS.get('ground.frontRubber');
  fr.object.geometry.dispose(); fr.object.geometry = polyFlat(poly, 0.012);
  fr.desc += ` v7（用户确认）：整片场地抬高约 ${H0} m（主楼前地坪、升旗台、葡萄藤长廊、篮球场 J、羽毛球场 M 均在这层平台上，跑道与操场在下层），范围改为平台顶面（南缘到 z ≈ ${zS.toFixed(2)} m）。`;
  PLAZAS.push({ poly });
  // 主楼勒脚（楼体随平台抬高 H0，北、东、西侧露出的部分）
  registerPart({ id: 'b.main.plinth', parent: 'b.main', name: '勒脚（随平台抬高）', basis: BASIS.STD, desc: `v7：主楼前平台抬高 ${H0} m 后主楼首层地坪随之抬高；楼体北、东、西侧露出约 ${H0} m 高灰色石材勒脚（推定）。主入口雨棚下三级台阶随楼体抬高，从平台面再上三级进入大厅。`, craft: MATLIB.stone.craft, material: ['stone'],
    object: mesh(extrudePoly(cleanPoly(mp), -H0, 0.02), M.grayStone, { cast: false }) });

  // 平台侧壁 + 台阶（仿大理石）
  const side = extrudePoly(poly, 0, H0), steps = [];
  const wD = (nW - 1) * tr, eD = Math.max(0, nE - 1) * tr;
  for (let k = 1; k < nS; k++) steps.push(B(xW - wD, xE + eD, 0, H0 - k * rS, zS, zS + k * tr));
  for (let k = 1; k < nW; k++) steps.push(B(xW - k * tr, xW, -DL, H0 - k * rW, zNW, zS));
  if (DL) steps.push(B(xW - 0.01, xW + 0.3, -DL, 0.02, zNW, zS));   // 平台西侧壁下延到低区柏油面
  for (let k = 1; k < nE; k++) steps.push(B(xE, xE + k * tr, 0, H0 - k * rE, zNE, zS));
  // 踏步前沿防滑条（深灰细条）
  const nos = [];
  for (let k = 0; k < nS; k++) { const z = zS + k * tr, y = H0 - k * rS; nos.push(B(xW - wD, xE + eD, y - 0.004, y + 0.003, z - 0.02, z + 0.06)); }
  for (let k = 0; k < nW; k++) { const x = xW - k * tr, y = H0 - k * rW; nos.push(B(x - 0.06, x + 0.02, y - 0.004, y + 0.003, zNW, zS)); }
  registerPart({ id: 'ground.platform', parent: 'zone.ground', name: '主楼前抬高平台与台阶', category: '分组', basis: BASIS.USER,
    desc: `用户确认：主教学楼门口的绿色塑胶场地（连同梧桐树池一线）高于跑道约 ${H0} m——主楼前地坪、升旗台、葡萄藤长廊、篮球场 J、羽毛球场 M 都在这层平台上，跑道与操场在下层。南缘向南下 ${nS} 级仿大理石台阶（每级约 ${(rS * 100).toFixed(1)} cm，踏面 ${tr} m）直达红色塑胶跑道面；西缘向西下 ${nW} 级同样式台阶（每级约 ${(rW * 100).toFixed(1)} cm，v8 用户确认：西侧篮球场/柏油路比跑道低约 ${DL} m，共约 ${(H0 + DL).toFixed(2)} m 落差）到达篮球场 L 一侧的连续柏油面；东缘无台阶（v8 用户确认），为仿大理石侧壁收口，外侧为网球场 K。平台侧壁为仿大理石板饰面。`,
    craft: '素土夯实 → 级配碎石 → 钢筋混凝土板/挡墙（四周） → 找平层 → 绿色塑胶面层；台阶为混凝土踏步 + 仿大理石板饰面，踏步前沿深灰防滑条。' });
  registerPart({ id: 'ground.platform.side', parent: 'ground.platform', name: '平台侧壁（仿大理石）', basis: BASIS.USER, desc: '平台四周侧壁，仿大理石板饰面；北侧与主楼南立面衔接（主楼随平台抬高）。', craft: MATLIB.marble.craft, material: ['marble'], object: mesh(side, M.marble, { cast: false }) });
  registerPart({ id: 'ground.platform.steps', parent: 'ground.platform', name: `台阶（南 ${nS} 级 / 西 ${nW} 级）`, basis: BASIS.USER,
    desc: `南缘 ${nS} 级（每级高 ${(rS * 100).toFixed(1)} cm，用户确认 25–30 cm）、西缘 ${nW} 级（每级高 ${(rW * 100).toFixed(1)} cm，用户确认 25–30 cm：平台面 +${H0} m → 西侧柏油面 −${DL} m）；东缘无台阶（用户确认）；踏面 ${tr} m，仿大理石。`, craft: MATLIB.marble.craft, material: ['marble', 'aluDark'],
    object: grp(mesh(merge(steps), M.marble), mesh(merge(nos), M.aluDark, { cast: false })) });

  buildPlanePools();
}

/* —— 梧桐树池：方形木条凳 + 四角仿大理石方柱 + 凳圈内连翘（用户确认）—— */
function buildPlanePools() {
  const R = CONFIG.planeRow, F = FRONT_PLAT, H0 = F.H0, P = R.pool, hp = P / 2, sw = R.seatW, sh = R.seatH, po = R.post, ins = 0.3;
  const xWc = F.xW + ins + hp, zSc = F.zS - ins - hp, xEnd = F.xE - ins - hp;
  const step = (xEnd - xWc) / (R.south - 1), [flagX] = MW(...CONFIG.buildings.main.flag), pts = [];
  let skipped = 0;
  for (let i = 0; i < R.south; i++) { const x = xWc + i * step; if (Math.abs(x - flagX) < R.skipFlag) { skipped++; continue; } pts.push([x, zSc, 'S']); }
  let nWest = 0;
  for (let j = 1; j <= R.west; j++) { const z = zSc - j * step; if (z - hp < F.zNW + ins) break; pts.push([xWc, z, 'W']); nWest++; }
  Object.assign(FRONT_PLAT, { pools: pts, step });
  // 本地几何（y = 0 为平台面）
  const wood = [], marble = [], soil = [];
  const sideSlats = (len) => { const g = []; const n = 4, w = (sw - 0.06) / n;
    for (let k = 0; k < n; k++) { const z0 = hp - sw + k * (w + 0.02); g.push(B(-len / 2, len / 2, sh - 0.045, sh, z0, z0 + w)); }
    g.push(B(-len / 2, len / 2, sh - 0.13, sh - 0.045, hp - 0.05, hp - 0.01), B(-len / 2, len / 2, sh - 0.13, sh - 0.045, hp - sw + 0.01, hp - sw + 0.05));   // 内外木挂边
    return merge(g); };
  for (let q = 0; q < 4; q++) { const g = sideSlats(q % 2 ? P - 2 * sw : P); g.rotateY(q * Math.PI / 2); wood.push(g); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) marble.push(B(sx * hp - po / 2 - sx * po / 2, sx * hp + po / 2 - sx * po / 2, 0, sh - 0.045, sz * hp - po / 2 - sz * po / 2, sz * hp + po / 2 - sz * po / 2));
  const ih = hp - sw, t = 0.1;
  marble.push(B(-ih, ih, 0, 0.3, -ih, -ih + t), B(-ih, ih, 0, 0.3, ih - t, ih), B(-ih, -ih + t, 0, 0.3, -ih + t, ih - t), B(ih - t, ih, 0, 0.3, -ih + t, ih - t));
  soil.push(B(-ih + t, ih - t, 0, 0.22, -ih + t, ih - t));
  const mats = pts.map(([x, z]) => TRS(x, H0, z));
  if (!M.woodSeat) M.woodSeat = mat('wood', { map: retile(TEX.wood, 0.55), color: 0xd6a878, roughness: 0.62 });
  registerPart({ id: 'ground.planes', parent: 'zone.ground', name: `梧桐树池（${pts.length} 个）`, category: '分组', basis: BASIS.USER,
    view: { pos: [pts[2][0] + 5.5, H0 + 1.7, pts[2][1] + 4.5], target: [pts[2][0] - 1, H0 + 1.4, pts[2][1] - 1.5] },
    desc: `用户确认：主楼前绿色塑胶平台南缘（靠跑道一侧）一行、西缘（下三级台阶到篮球场 L 的一侧）一行梧桐（悬铃木），树池在平台边缘内侧（距边 ${ins} m）、台阶在其外。南缘按边缘长度均分 ${R.south} 个点位，间距约 ${step.toFixed(2)} m${skipped ? `（升旗台正前方 ${skipped} 个点位留空，便于看台—升旗台视线，推定）` : ''}；西缘同间距 ${nWest} 个（与南缘共用西南角一株）。每棵树下一个边长约 ${P} m 的方形树池座凳平台：四边为连通的木制条凳（坐面高 ${sh} m、宽 ${sw} m，4 根木条 + 内外木挂边，木纹），条凳中间挑空、下方无实墙，四角各一根 ${po} m 见方的仿大理石方柱支撑；凳圈内侧一圈低矮仿大理石路沿围合种植土，树干周围种满连翘（黄色小花灌丛）。`,
    craft: '方柱：混凝土芯 + 仿大理石板包覆；条凳：防腐木（樟子松/菠萝格）条板，不锈钢螺栓固定于钢托架；种植土回填后栽植悬铃木（胸径约 20–25 cm）与连翘。' });
  registerPart({ id: 'ground.planes.bench', parent: 'ground.planes', name: '木制条凳（四边连通）', basis: BASIS.USER, desc: `坐面高 ${sh} m、宽 ${sw} m，4 根木条，中间挑空。`, craft: '防腐木条板 + 木挂边，清漆饰面。', material: ['wood'], object: instanced(merge(wood), M.woodSeat, mats) });
  registerPart({ id: 'ground.planes.posts', parent: 'ground.planes', name: '四角仿大理石方柱与内侧路沿', basis: BASIS.USER, desc: `四角各一根 ${po} × ${po} m 仿大理石方柱支撑条凳；凳圈内侧 0.3 m 高仿大理石路沿围合种植池（路沿为推定）。`, craft: MATLIB.marble.craft, material: ['marble'], object: instanced(merge(marble), M.marble, mats) });
  registerPart({ id: 'ground.planes.soil', parent: 'ground.planes', name: '种植土', basis: BASIS.STD, desc: '树池种植土，略低于路沿。', craft: MATLIB.soil.craft, material: ['soil'], object: instanced(merge(soil), M.soil, mats, { cast: false }) });
  // 树（交给 buildTrees 统一实例化 + LOD）
  for (const [x, z] of pts) {
    FRONT_TREES.push(['plane', x, z, rr(0.95, 1.08), H0 + 0.18]);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + rr(-0.15, 0.15), r = (k % 2 ? 0.7 : 0.6); FRONT_TREES.push(['forsythia', x + Math.cos(a) * r, z + Math.sin(a) * r, rr(0.85, 1.1), H0 + 0.2]); }
  }
}

/* —— 看台窗贴：黑底橙色运动小人剪影（4 种）—— */
function sportFigTexture() {
  const S = 128, CW = 205, c = cnv(CW * 4, S), x = c.getContext('2d');
  x.fillStyle = '#121212'; x.fillRect(0, 0, CW * 4, S);
  x.strokeStyle = '#3a3a3a'; x.lineWidth = 4; for (let i = 0; i < 4; i++) x.strokeRect(i * CW + 3, 3, CW - 6, S - 6);
  x.lineWidth = 11; x.strokeStyle = x.fillStyle = '#f08a24'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 11;
  const fig = (i, head, lines, ball) => { const o = i * CW + (CW - S) / 2; x.beginPath(); x.arc(o + head[0], head[1], 10, 0, 7); x.fill();
    for (const l of lines) { x.beginPath(); l.forEach(([a, b], k) => k ? x.lineTo(o + a, b) : x.moveTo(o + a, b)); x.stroke(); }
    if (ball) { x.beginPath(); x.arc(o + ball[0], ball[1], ball[2], 0, 7); x.fill(); } };
  fig(0, [70, 26], [[[66, 40], [58, 72]], [[58, 72], [80, 88], [74, 112]], [[58, 72], [42, 92], [24, 96]], [[64, 48], [86, 58], [98, 46]], [[64, 48], [44, 56], [34, 70]]]);                 // 跑步
  fig(1, [56, 24], [[[58, 38], [62, 72]], [[62, 72], [76, 92], [70, 114]], [[62, 72], [50, 94], [44, 114]], [[60, 46], [82, 34], [92, 18]], [[60, 46], [40, 58]]], [98, 14, 9]);         // 篮球
  fig(2, [50, 24], [[[52, 38], [58, 70]], [[58, 70], [52, 92], [50, 114]], [[58, 70], [82, 82], [100, 76]], [[54, 46], [32, 58]], [[54, 46], [76, 50]]], [108, 96, 9]);                  // 足球
  fig(3, [60, 26], [[[60, 40], [56, 72]], [[56, 72], [72, 92], [72, 114]], [[56, 72], [42, 94], [40, 114]], [[58, 48], [84, 60]], [[58, 48], [38, 62]]], [100, 50, 6]);                   // 乒乓
  x.lineWidth = 8; const o3 = 3 * CW + (CW - S) / 2; x.beginPath(); x.moveTo(o3 + 84, 60); x.lineTo(o3 + 92, 52); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t;
}
function padTexture() {
  const c = cnv(256, 256), x = c.getContext('2d'); x.fillStyle = '#2f62ad'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) { const v = rand(); x.fillStyle = `rgba(${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},0.035)`; x.fillRect(rand() * 256, rand() * 256, 3, 3); }
  x.fillStyle = 'rgba(10,25,60,0.75)'; x.fillRect(0, 0, 4, 256); x.fillRect(0, 0, 256, 3);
  const t = tex(c, { tile: 1.2 }); return t;
}

/* —— 操场南侧看台 + 看台下室内乒乓球室（用户照片 field_north_stand.jpg + 用户确认）—— */
function buildStand() {
  const C = CONFIG.stand, north = C.side === 'north';
  const x1 = C.cx + C.length / 2, zf = TK.R8 + C.gap, wh = C.wallH, ww = C.walkway;
  const zr0 = zf + ww, zb = zr0 + C.rows * C.tread + 0.25, yTop = wh + C.rows * C.riser, yPar = yTop + C.backParapet, tw = 0.25;
  // v9（用户确认）：西端直抵西南角圆角围墙——各水平面按圆弧裁切；xw(z) = 该进深处的西界（随 z 增大向东收）
  const CWg = (C.westToWall && !north && CONFIG.cornerWall) ? cornerWallGeom() : null;
  const xw = z => CWg ? CWg.innerXAt(z) + 0.03 : C.cx - C.length / 2;
  const x0 = xw(zf), xA = x0, xBk = xw(zb);
  const topAt = z => wh + 1.1 + (z - zf) / (zb - zf) * (yPar - wh - 1.1);
  const W = (x, z) => north ? [-x, -z] : [x, z];       // 本地（按南侧建模）→ 世界
  Object.assign(STAND_INFO, { x0, x1, zf, zb, yTop, W, topAt });
  const root = new THREE.Group(); if (north) root.rotation.y = Math.PI;
  const bndZ = (() => { const P = cleanPoly(WP('boundary')); let best = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.min(a[1], b[1]) > 40) best = Math.min(best, a[1], b[1]); } return best; })();
  // 裁切棱柱：z ∈ [za, zb_]、西界沿圆弧、东到 x1
  const clipPrism = (za, zb_, y0, y1, xe = x1) => { if (!CWg) return B(xw(za), xe, y0, y1, za, zb_); const pts = []; for (let k = 0; k <= 8; k++) { const z = za + (zb_ - za) * k / 8; pts.push([xw(z), z]); } pts.push([xe, zb_], [xe, za]); return extrudePoly(pts, y0, y1); };
  // 两组楼梯（v9 用户确认）：东、西八人制球门背后向看台中部偏 shift m；中间门 + 左右各一部对称楼梯（自门边起步、背离门斜上）
  const SG = C.stairGroups, D = SG.door, nst = Math.round(wh / 0.165), rs = wh / nst, ts = 0.28, run = nst * ts, land = 1.3;
  const goalX = CONFIG.field.length / 4, groups = [-1, 1].map(s => s * (goalX - SG.shift));
  const flights = []; for (const gx of groups) for (const d of [-1, 1]) { const xb = gx + d * (D.w / 2 + SG.gapFromDoor), xt = xb + d * run, xl = xt + d * land; flights.push({ gx, d, xb, xt, xl, lo: Math.min(xb, xl), hi: Math.max(xb, xl) }); }
  const iv = W(groups[1] + 6, zf - 9), it = W(groups[1], zf + 2);
  const sgTxt = groups.map(g => g.toFixed(1)).join(' / ');
  registerPart({ id: 'stand', parent: 'zone.sport', name: '操场南侧看台与乒乓球室', category: '建筑', basis: north ? '用户照片 + 推断（当前设置为北侧，几何冲突）' : '用户照片 + 用户确认', object: root,
    view: { pos: [iv[0], 3.2, iv[1]], target: [it[0], 2.6, it[1]] },
    desc: `依据：用户照片（ref/user/field_north_stand.jpg：从跑道望向场地对面）+ 用户确认（位于操场南侧，临崇山中路；看台下一层为室内乒乓球室）。位置：跑道南直道外侧（前墙距跑道外缘 ${C.gap} m）与南围墙之间（围墙内侧约 z ≈ ${bndZ.toFixed(1)} m）；东端 x ≈ ${x1.toFixed(0)} m，v9 用户确认：最西端没有空地，直接与西南角圆角围墙相接（座椅区西端随圆弧裁切，前沿到 x ≈ ${x0.toFixed(0)} m、后沿到 x ≈ ${xBk.toFixed(0)} m）。v9 用户确认阶梯更缓：${C.rows} 排（每排踏深 ${C.tread} m、高 ${C.riser} m，坡度约 ${(Math.atan(C.riser / C.tread) * 180 / Math.PI).toFixed(0)}°），不压南围墙；塑料座椅按色块分段：蓝 | 橙 | 绿 | 蓝（从场内看自左向右，即自东向西），前沿 ${ww} m 宽横走道 + 白色金属栏杆。v9 用户确认楼梯共两组，分别在东、西两座八人制球门背后、略偏看台中间（x ≈ ${sgTxt} m）：每组中间一樘进入乒乓球室的双开栅栏玻璃门，门左右各一部贴前墙对称斜上到看台的室外楼梯。看台下为一层高约 ${wh} m 的米黄色墙体，墙上一排小方窗（窗上贴黑底橙色运动小人剪影）。背立面（朝南、临崇山中路）以实墙为主（用户确认“南面大部分是墙”）。`,
    craft: '钢筋混凝土框架 + 现浇斜梁与预制看台板；首层砌体填充墙、外墙涂料；座椅膨胀螺栓固定；栏杆为不锈钢/喷塑钢管。' });

  // —— 看台上部：踏步、座椅、栏杆、楼梯 ——
  registerPart({ id: 'stand.seating', parent: 'stand', name: '阶梯看台', category: '分组', basis: '用户照片 + 用户确认' });
  const stp = [clipPrism(zf, zb, wh - 0.25, wh)];
  for (let k = 0; k < C.rows; k++) stp.push(clipPrism(zr0 + k * C.tread, zb - tw, wh, wh + (k + 1) * C.riser));
  registerPart({ id: 'stand.steps', parent: 'stand.seating', name: `看台踏步（${C.rows} 排）与前走道`, basis: BASIS.USER, desc: `前沿横走道宽 ${ww} m（即乒乓球室屋面），其后 ${C.rows} 排踏步，v9 用户确认更宽更矮：每排深 ${C.tread} m、高 ${C.riser} m（原 0.6 / 0.38 m、8 排），最高排面约 ${yTop.toFixed(1)} m；西端随圆角围墙裁切。`, craft: '预制钢筋混凝土 L 形看台板，表面防水涂层。', material: ['concrete'], object: mesh(merge(stp), M.concrete) });
  // 座椅（按色块，从东往西：蓝 橙 绿 蓝；色块按座椅区实际长度分配）
  const seatG = merge([B(-0.04, 0.04, 0, 0.3, 0.02, 0.1), B(-0.22, 0.22, 0.3, 0.36, -0.12, 0.24), B(-0.22, 0.22, 0.34, 0.72, 0.22, 0.27)]);
  const COL = { blue: new THREE.Color(0x1d5cc0), orange: new THREE.Color(0xec7a2c), green: new THREE.Color(0x2f9d5a) };
  const Ls = x1 - xw(zr0 + 0.2), segs = []; { let xa = x1; for (const [c, f] of C.colors) { const xb = xa - Ls * f; segs.push([xb, xa, c]); xa = xb; } }
  const sm = [], sc = [];
  for (let k = 0; k < C.rows; k++) { const zs = zr0 + k * C.tread + 0.22; for (let x = xw(zs + 0.3) + 0.45; x < x1 - 0.4; x += 0.5) {
    const seg = segs.find(([a, b]) => x >= a - 1e-6 && x <= b + 1e-6) || segs[segs.length - 1];
    sm.push(TRS(x, wh + (k + 1) * C.riser, zs)); sc.push(COL[seg[2]].clone().offsetHSL(0, 0, rr(-0.02, 0.02))); } }
  const CN = { blue: '蓝', orange: '橙', green: '绿' }, colTxt = C.colors.map(([c, f]) => `${CN[c]} ${Math.round(f * 100)}%`).join(' | ');
  if (!M.seat) M.seat = mat('seatPlastic', { color: 0xffffff, roughness: 0.45 });
  registerPart({ id: 'stand.seats', parent: 'stand.seating', name: `塑料座椅（${sm.length} 个）`, basis: '用户照片', desc: `HDPE 中空座椅，按色块分段——自东向西：${colTxt}（照片中从左到右蓝 | 橙 | 绿 | 蓝）；间距 0.5 m。`, craft: MATLIB.seatPlastic.craft, material: ['seatPlastic'], object: instanced(seatG, M.seat, sm, { colors: sc }) });
  // 室外楼梯：贴前墙外侧，自门边起步背离门斜上到看台前走道；梯段下为米黄色实体楔形墙，顶端平台
  const sz0 = zf - SG.width, sz1 = zf - 0.02, stair = [], stW = [], rail = [], yR = wh + 1.05, zR = zf + 0.08;
  for (const F of flights) {
    for (let i = 0; i < nst; i++) { const xa = F.xb + F.d * i * ts, xc = F.xb + F.d * (i + 1) * ts; stair.push(B(Math.min(xa, xc) - 0.01, Math.max(xa, xc) + 0.01, (i + 1) * rs - 0.05, (i + 1) * rs, sz0, sz1)); }
    const sh = new THREE.Shape([new THREE.Vector2(F.xb, 0), new THREE.Vector2(F.xt, wh - 0.05), new THREE.Vector2(F.xt, 0)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: SG.width - 0.02, bevelEnabled: false }); g.translate(0, 0, sz0); stW.push(g, B(Math.min(F.xt, F.xl), Math.max(F.xt, F.xl), 0, wh, sz0, sz1));
    const z = sz0 + 0.05;
    for (let i = 0; i <= nst; i += 3) { const x = F.xb + F.d * i * ts, y = i * rs; rail.push(tube([x, y, z], [x, y + 1.0, z], 0.022, 6)); }
    rail.push(tube([F.xb, 1.0, z], [F.xt, wh + 1.0, z], 0.028, 6), tube([F.xb, 0.5, z], [F.xt, wh + 0.5, z], 0.018, 6), tube([F.xt, wh + 1.0, z], [F.xl, wh + 1.0, z], 0.028, 6), tube([F.xl, wh + 1.0, z], [F.xl, wh + 1.0, zR], 0.028, 6), tube([F.xl, wh, z], [F.xl, wh + 1.0, z], 0.022, 6));
  }
  // 前沿栏杆：楼梯顶端平台处断开（每组门两侧的楼梯顶端在外侧）
  const gapsR = flights.map(F => [Math.min(F.xt, F.xl), Math.max(F.xt, F.xl)]).sort((p, q) => p[0] - q[0]);
  const runs = []; { let xa = xw(zR) + 0.15; for (const [g0, g1] of gapsR) { runs.push([xa, g0]); xa = g1; } runs.push([xa, x1]); }
  for (const [a, b] of runs) { for (let x = a; x <= b; x += 1.6) rail.push(tube([x, wh, zR], [x, yR, zR], 0.025, 6)); for (const y of [yR, wh + 0.55, wh + 0.12]) rail.push(tube([a, y, zR], [b, y, zR], y === yR ? 0.03 : 0.018, 6)); }
  registerPart({ id: 'stand.rail', parent: 'stand.seating', name: '白色金属栏杆', basis: '用户照片', desc: '看台前沿与楼梯外侧白色喷塑钢管栏杆，高约 1.05 m，立柱间距约 1.6 m；楼梯顶端平台处断开。', craft: MATLIB.steelWhite.craft, material: ['steelWhite'], object: mesh(merge(rail), M.steelWhite) });
  registerPart({ id: 'stand.stair', parent: 'stand.seating', name: `室外楼梯（2 组 × 2 部）`, basis: BASIS.USER, desc: `v9 用户确认：共两组楼梯，分别在东、西两座八人制球门背后、略偏看台中间（门中心 x ≈ ${sgTxt} m，八人制球门 x = ±${goalX.toFixed(2)} m，向中部偏 ${SG.shift} m）。每组 = 中间一樘双开栅栏玻璃门 + 门左右各一部对称楼梯：贴前墙外侧、自门边起步背离门斜上到看台前走道，各 ${nst} 级，每级高约 ${(rs * 100).toFixed(1)} cm、踏面 ${ts} m，宽约 ${SG.width} m，顶端 ${land} m 小平台；梯段下为米黄色实体楔形墙，外侧白色栏杆（形式同照片）。原东段单部楼梯与门已删除。`, craft: '现浇钢筋混凝土梯段，外墙涂料。', material: ['concrete', 'coating'],
    object: grp(mesh(merge(stair), M.concrete), mesh(merge(stW), M.coatingWarm)) });

  // —— 外墙：前墙（窗 + 门）、背立面（实墙为主）、东端墙（西端由圆角围墙兼作）——
  registerPart({ id: 'stand.shell', parent: 'stand', name: '外墙', category: '分组', basis: '用户照片' });
  const doors = groups.map(gx => [gx - D.w / 2, gx + D.w / 2]), wins = [];
  const blocked = x => doors.some(([a, b]) => x > a - 1.5 && x < b + 1.5) || flights.some(F => x > F.lo - 1.0 && x < F.hi + 1.0);
  const [wsz, whh, wy0] = C.win, wy1 = wy0 + whh;
  for (let x = x1 - C.windowEvery / 2; x > xw(zf + tw) + 1.5; x -= C.windowEvery) if (!blocked(x)) wins.push(x);
  const front = wallWithOpenings('x', zf, zf + tw, xA, x1, 0, wh - 0.25, [...doors.map(([a, b]) => ({ u0: a, u1: b, y0: 0, y1: D.h })), ...wins.map(x => ({ u0: x - wsz / 2, u1: x + wsz / 2, y0: wy0, y1: wy1 }))]);
  const trimF = [B(xA - 0.05, x1 + 0.05, wh - 0.3, wh, zf - 0.05, zf + 0.02), B(xA - 0.03, x1 + 0.03, 0, 0.35, zf - 0.03, zf + 0.02)];
  for (const x of wins) trimF.push(B(x - wsz / 2 - 0.06, x + wsz / 2 + 0.06, wy0 - 0.08, wy0, zf - 0.06, zf + 0.02));
  registerPart({ id: 'stand.front', parent: 'stand.shell', name: '前墙（米黄色，朝场内）', basis: '用户照片', desc: `首层前墙高约 ${wh} m，米黄色涂料，顶部压檐、底部浅色勒脚；一排小窗（约 ${wsz} × ${whh} m、窗台高约 ${wy0} m、间距约 ${C.windowEvery} m，照片比例估计），楼梯与门洞处不设窗。`, craft: MATLIB.coating.craft, material: ['coating'],
    object: grp(mesh(front, M.coatingWarm), mesh(merge(trimF), M.beigeTrim)) });
  // 窗贴（黑底橙色运动小人）
  const figT = sportFigTexture(), wg = [];
  wins.forEach((x, i) => { const g = new THREE.PlaneGeometry(wsz, whh); const k = i % 4, uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (k + uv.getX(j)) / 4); g.translate(x, (wy0 + wy1) / 2, zf + 0.06); wg.push(g); });
  const figM = mat('glass', { map: figT, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide });
  registerPart({ id: 'stand.windows', parent: 'stand.shell', name: `小方窗（${wins.length} 樘，运动剪影窗贴）`, basis: '用户照片', desc: '窗玻璃贴黑底橙色运动小人剪影（跑步、篮球、足球、乒乓 4 种交替，照片可见黑底橙色小人图案）。', craft: '断桥铝窗 + 单向透视窗贴。', material: ['glass'], object: mesh(merge(wg), figM, { cast: false }) });
  // 双开栅栏玻璃门（每组一樘；西组一扇开启，便于看进室内）
  const door = [], dglass = [], lw = D.w / 2 - 0.04;
  const leaf = (xa) => { const g = []; g.push(B(xa, xa + lw, 0.05, 0.1, -0.02, 0.02), B(xa, xa + lw, D.h - 0.08, D.h - 0.03, -0.02, 0.02), B(xa, xa + lw, 1.0, 1.05, -0.02, 0.02), B(xa, xa + 0.05, 0.05, D.h - 0.03, -0.02, 0.02), B(xa + lw - 0.05, xa + lw, 0.05, D.h - 0.03, -0.02, 0.02));
    for (let x = xa + 0.12; x < xa + lw - 0.08; x += 0.1) g.push(B(x - 0.012, x + 0.012, 0.1, D.h - 0.08, -0.012, 0.012)); return merge(g); };
  const pane = (xa) => { const g = new THREE.PlaneGeometry(lw - 0.1, D.h - 0.2); g.translate(xa + lw / 2, D.h / 2, 0.035); return g; };
  doors.forEach(([dx0, dx1], gi) => {
    door.push(B(dx0 - 0.08, dx0, 0, D.h + 0.08, zf - 0.02, zf + tw + 0.02), B(dx1, dx1 + 0.08, 0, D.h + 0.08, zf - 0.02, zf + tw + 0.02), B(dx0, dx1, D.h, D.h + 0.08, zf - 0.02, zf + tw + 0.02));
    const l1 = leaf(dx0 + 0.02); l1.translate(0, 0, zf + 0.12); door.push(l1); const p1 = pane(dx0 + 0.02); p1.translate(0, 0, zf + 0.12); dglass.push(p1);
    const l2 = leaf(-lw), p2 = pane(-lw); for (const g of [l2, p2]) { if (gi === 0) g.rotateY(1.25); g.translate(dx1 - 0.02, 0, zf + 0.12); } door.push(l2); dglass.push(p2);
  });
  registerPart({ id: 'stand.door', parent: 'stand.shell', name: '入口：双开栅栏玻璃门（2 樘）', basis: BASIS.USER, desc: `v9 用户确认：每组楼梯中间一樘进入乒乓球室的双开栅栏玻璃门（净宽约 ${D.w} m、高约 ${D.h} m），不锈钢方管格栅 + 内侧玻璃；模型中西组一扇开启，便于看进乒乓球室。`, craft: MATLIB.stainless.craft, material: ['stainless', 'curtainGlass'], object: grp(mesh(merge(door), M.stainless), mesh(merge(dglass), M.curtainClear, { cast: false })) });
  // 背立面：以实墙为主（用户确认“南面大部分是墙”），少量高位通风百叶
  const back = [B(xBk, x1, 0, yPar, zb - tw, zb)], backTrim = [B(xBk, x1 + 0.05, yPar, yPar + 0.1, zb - tw - 0.05, zb + 0.05), B(xBk, x1 + 0.03, 0, 0.45, zb - 0.02, zb + 0.03), B(xBk, x1, wh - 0.1, wh + 0.05, zb - 0.02, zb + 0.04)], louv = [];
  for (let x = xBk + 5; x < x1 - 3; x += 12) { louv.push(B(x - 0.6, x + 0.6, 2.6, 3.1, zb - 0.01, zb + 0.02)); for (let y = 2.66; y < 3.08; y += 0.08) louv.push(B(x - 0.58, x + 0.58, y, y + 0.03, zb + 0.02, zb + 0.06)); }
  registerPart({ id: 'stand.back', parent: 'stand.shell', name: '背立面（朝南临街，实墙为主）', basis: '用户口述（方位经推断更正）+ 用户确认',
    desc: `用户确认：校园南边与道路、校外建筑接壤的一侧大部分是实墙；看台背立面（朝南、临崇山中路）做成以实墙为主——米黄色涂料墙面，总高约 ${yPar.toFixed(1)} m（含 ${C.backParapet} m 实体女儿墙），底部勒脚、首层顶标高处一道腰线，每隔约 12 m 一处高位通风百叶，无大开口。`, craft: MATLIB.coating.craft, material: ['coating', 'aluDark'],
    object: grp(mesh(merge(back), M.coatingWarm), mesh(merge(backTrim), M.beigeTrim), mesh(merge(louv), M.aluDark, { cast: false })) });
  const endW = [];
  { const pts = [[zf, 0], [zb, 0], [zb, yPar], [zf, wh + 1.1]], xa = x1 - tw;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: tw + 0.04, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); g.translate(xa + tw + 0.02, 0, 0); endW.push(g); }
  if (!CWg) { const pts = [[zf, 0], [zb, 0], [zb, yPar], [zf, wh + 1.1]]; const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: tw + 0.04, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(x0 + tw + 0.02, 0, 0); endW.push(g); }
  registerPart({ id: 'stand.ends', parent: 'stand.shell', name: CWg ? '东端墙（西端由圆角围墙兼作）' : '端墙（东、西）', basis: BASIS.STD, desc: `看台东端实体端墙，顶面随看台坡度（推定）。${CWg ? 'v9 用户确认：看台西端直接与西南角圆角围墙相接，该段围墙墙顶随看台坡度升高兼作西端墙。' : ''}`, craft: MATLIB.coating.craft, material: ['coating'], object: mesh(merge(endW), M.coatingWarm) });

  // —— 室内乒乓球室（看台下一层，用户确认）——
  const ix0 = xBk + 0.3 + tw, ix1 = x1 - tw, iz0 = zf + tw, iz1 = zb - tw, ych = wh - 0.3, izc = (iz0 + iz1) / 2;
  const [dx0, dx1] = doors[0], iv2 = W(dx1 - 2.5, iz0 + 0.9), it2 = W(dx1 - 16, izc + 0.6);
  registerPart({ id: 'stand.room', parent: 'stand', name: '室内乒乓球室（可进入）', category: '分组', basis: BASIS.USER,
    view: { pos: [iv2[0], 1.6, iv2[1]], target: [it2[0], 1.0, it2[1]] },
    desc: `用户确认：看台下一层是室内乒乓球室。室内净长约 ${(ix1 - ix0).toFixed(0)} m、进深约 ${(iz1 - iz0).toFixed(1)} m、净高约 ${ych.toFixed(1)} m；沿长向一字排开 ${C.tables} 张标准乒乓球台（台面长轴东西向），台间以可移动挡板分隔；红褐色运动地胶，墙面下部 1.5 m 蓝色防护软包，白色吊顶 + 条形 LED 顶灯。室内布置为推定（无室内照片）。从西组楼梯中间开启的栅栏玻璃门可进入查看；室内西端为一道隔墙（其外为看台西端与圆角墙之间的封闭空间）。`,
    craft: '首层框架结构；地面：混凝土垫层 → 自流平 → PVC 运动地胶；墙面：软包 + 乳胶漆；吊顶：轻钢龙骨铝扣板 + LED 灯。' });
  if (!M.sportFloor) M.sportFloor = mat('sportFloor', { map: retile(TEX.paint, 2), color: 0xb0453a, roughness: 0.55 });
  registerPart({ id: 'stand.room.floor', parent: 'stand.room', name: '运动地胶地面', desc: '红褐色 PVC 乒乓球专用地胶（推定颜色）。', craft: MATLIB.sportFloor.craft, material: ['sportFloor'], object: mesh(B(ix0, ix1, 0, 0.05, iz0, iz1), M.sportFloor, { cast: false }) });
  if (!M.softPad) M.softPad = mat('softPad', { map: padTexture(), roughness: 0.8 });
  const pad = [B(ix0, ix1, 0.05, 1.55, iz1 - 0.05, iz1), B(ix0, ix0 + 0.05, 0.05, 1.55, iz0, iz1), B(ix1 - 0.05, ix1, 0.05, 1.55, iz0, iz1)];
  { let a = ix0; for (const [d0, d1] of doors) { pad.push(B(a, d0 - 0.1, 0.05, 1.55, iz0, iz0 + 0.05)); a = d1 + 0.1; } pad.push(B(a, ix1, 0.05, 1.55, iz0, iz0 + 0.05)); }
  if (CWg) pad.push(B(ix0 - tw, ix0, 0, wh - 0.25, iz0, iz1));   // 室内西端隔墙
  registerPart({ id: 'stand.room.pad', parent: 'stand.room', name: '墙面防护软包', desc: '四周墙面下部 1.5 m 蓝色防护软包，约 1.2 m 一块。', craft: MATLIB.softPad.craft, material: ['softPad'], object: mesh(merge(pad), M.softPad, { cast: false }) });
  const ceil = [B(ix0, ix1, ych, ych + 0.05, iz0, iz1), B(ix0, ix1, 1.55, ych, iz1 - 0.03, iz1), B(ix0, ix0 + 0.03, 1.55, ych, iz0, iz1), B(ix1 - 0.03, ix1, 1.55, ych, iz0, iz1)], lamps = [];
  const pitch = (ix1 - ix0) / C.tables;
  for (let i = 0; i < C.tables; i++) { const cx = ix0 + pitch * (i + 0.5); for (const dz of [-1.0, 1.0]) for (const dx of [-1.6, 1.6]) lamps.push(B(cx + dx - 0.6, cx + dx + 0.6, ych - 0.05, ych, izc + dz - 0.08, izc + dz + 0.08)); }
  registerPart({ id: 'stand.room.ceiling', parent: 'stand.room', name: '吊顶、上部墙面与条形顶灯', desc: `白色吊顶（净高约 ${ych.toFixed(1)} m）与上部白色墙面；每张球台上方 4 支条形 LED 灯（夜间点亮）。`, craft: '轻钢龙骨铝扣板吊顶 + LED 条形灯。', material: ['coating', 'led'],
    object: grp(mesh(merge(ceil), M.white, { cast: false }), mesh(merge(lamps), M.ledTube, { cast: false })) });
  // 球台
  const tm = [], bm = [];
  for (let i = 0; i < C.tables; i++) { const cx = ix0 + pitch * (i + 0.5); if (cx > dx0 - 2 && cx < dx1 + 2) { /* 门口留出通道 */ } tm.push(TRS(cx, 0.05, izc)); for (const s of [-1, 1]) bm.push(TRS(cx + s * (pitch / 2 - 0.05), 0.05, izc, Math.PI / 2)); }
  const top = B(-1.37, 1.37, 0.73, 0.76, -0.7625, 0.7625);
  const lines = merge([B(-1.37, 1.37, 0.76, 0.763, -0.7625, -0.7425), B(-1.37, 1.37, 0.76, 0.763, 0.7425, 0.7625), B(-1.37, -1.35, 0.76, 0.763, -0.7625, 0.7625), B(1.35, 1.37, 0.76, 0.763, -0.7625, 0.7625), B(-1.37, 1.37, 0.76, 0.763, -0.0015, 0.0015)]);
  const frameT = merge([B(-1.1, -0.95, 0, 0.73, -0.65, -0.55), B(-1.1, -0.95, 0, 0.73, 0.55, 0.65), B(0.95, 1.1, 0, 0.73, -0.65, -0.55), B(0.95, 1.1, 0, 0.73, 0.55, 0.65), B(-1.1, 1.1, 0.12, 0.17, -0.04, 0.04), B(-1.2, 1.2, 0.66, 0.73, -0.7, -0.66), B(-1.2, 1.2, 0.66, 0.73, 0.66, 0.7),
    B(-0.02, 0.02, 0.76, 0.92, -0.93, -0.91), B(-0.02, 0.02, 0.76, 0.92, 0.91, 0.93)]);
  const netG = new THREE.PlaneGeometry(1.83, 0.1525); netG.rotateY(Math.PI / 2); netG.translate(0, 0.76 + 0.076, 0);
  { const uv = netG.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 1.83 / 0.06, uv.getY(j) * 0.1525 / 0.06); }
  if (!M.ttTop) { M.ttTop = mat('ttTable', { color: 0x1f4f9a, roughness: 0.55 }); M.ttFrame = mat('ttTable', { color: 0x2a2d31, roughness: 0.5, metalness: 0.4 }); M.ttNet = mat('net', { map: retile(TEX.net, 0.06), alphaTest: 0.3, side: THREE.DoubleSide, color: 0x22262c, roughness: 0.8 }); M.ttBar = mat('ttTable', { color: 0x9a1f2a, roughness: 0.6 }); }
  const barrier = merge([B(-0.7, 0.7, 0.05, 0.72, -0.015, 0.015), B(-0.72, -0.62, 0, 0.06, -0.15, 0.15), B(0.62, 0.72, 0, 0.06, -0.15, 0.15)]);
  const tg = grp(instanced(top, M.ttTop, tm), instanced(lines, M.white, tm, { cast: false }), instanced(frameT, M.ttFrame, tm), instanced(netG, M.ttNet, tm, { cast: false }), instanced(barrier, M.ttBar, bm));
  tg.children[3].userData.noAO = true;
  registerPart({ id: 'stand.room.tables', parent: 'stand.room', name: `乒乓球台（${C.tables} 张）与挡板`, basis: BASIS.USER, desc: `用户确认室内为乒乓球室；${C.tables} 张标准球台（2.74 × 1.525 m，台面高 0.76 m，蓝色台面、白色边线与中线、黑色球网高 15.25 cm），每台间距约 ${pitch.toFixed(1)} m，台间以红色可移动挡板分隔。张数在用户所说 6–10 张范围内取值（CONFIG.stand.tables）。`, craft: MATLIB.ttTable.craft, material: ['ttTable', 'net', 'coating'], object: tg });
  // 植树/小品避让
  const fp = [[xA - 1, zf - 1.5], [x1 + 1, zf - 1.5], [x1 + 1, zb + 0.5], [xA - 1, zb + 0.5]].map(([x, z]) => W(x, z));
  if (!north) PLAZAS.push({ poly: fp });
  NO_FILL.push(fp);
}
