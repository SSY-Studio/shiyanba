/* ============================ v9：圆角围墙 + 九宫格球门墙、操场两端满铺塑胶、器材房一带、连廊、科技楼东侧路与车棚 ============================ */
defMat('muralPaint', '墙面射门靶彩绘', '#2f7a46', '外墙弹性涂料彩绘：白色 11 人制球门框线与网格纹，门内 3×3 九宫格射门目标区，每格标分值（角上分高）。', '墙面找平 → 封闭底漆 → 弹线分格 → 外墙涂料手绘 → 罩面清漆。');
defMat('bridgeGlass', '连廊落地玻璃', '#bcd6de', '连廊两侧通高落地玻璃（Low-E 中空夹胶），竖向铝合金窗框分格；夜间室内暖光透出。', '钢桁架/钢梁连廊 → 铝合金竖框 → 中空夹胶玻璃安装 → 打胶。');

/* —— 圆角墙几何：沿地图 boundary 西边界（器材房 C 东南角以南）→ 西南角圆角 → 南边界（到圆弧切点）；中心线 + 内侧（校内）面 —— */
let _cw = null;
function cornerWallGeom() {
  if (_cw) return _cw;
  const C = CONFIG.cornerWall, BND = cleanPoly(WP('boundary')), n = BND.length, th = C.thick, R = C.r;
  const iC = BND.findIndex(([x, z]) => x < -85 && z > 45), iN = BND.findIndex(([x, z]) => x < -85 && x > -100 && z > -33 && z < -26);
  const step = ((iN + 1) % n) && BND[(iN + 1) % n][1] > BND[iN][1] ? 1 : -1;   // 从北往南的索引方向
  const at = i => BND[((i % n) + n) % n];
  const west = []; for (let i = iN; i !== iC; i = (i + step + n) % n) west.push(at(i));
  const Cn = at(iC), prev = west[west.length - 1], next = at(iC + step);
  const nrm = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l]; };
  const d1 = nrm(prev, Cn), d2 = nrm(Cn, next);
  const cosT = -(d1[0] * d2[0] + d1[1] * d2[1]), theta = Math.acos(Math.max(-1, Math.min(1, cosT))), t = R / Math.tan(theta / 2);
  const T1 = [Cn[0] - d1[0] * t, Cn[1] - d1[1] * t], T2 = [Cn[0] + d2[0] * t, Cn[1] + d2[1] * t];
  const ins = d => [d[1], -d[0]];                                   // 南行/东行线段的校内侧法向（东 / 北）
  const n1 = ins(d1), ctr = [T1[0] + n1[0] * R, T1[1] + n1[1] * R];
  const a0 = Math.atan2(T1[1] - ctr[1], T1[0] - ctr[0]), a1 = Math.atan2(T2[1] - ctr[1], T2[0] - ctr[0]);
  let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const arc = []; const NA = 28; for (let k = 0; k <= NA; k++) { const a = a0 + da * k / NA; arc.push([ctr[0] + Math.cos(a) * R, ctr[1] + Math.sin(a) * R]); }
  const start = [west[0][0], C.endZ];
  const chain = [start, ...west, ...arc];                         // 中心线（北 → 南 → 东）
  const segLen = Math.hypot(next[0] - Cn[0], next[1] - Cn[1]);
  const rIn = R - th / 2;
  const innerXAt = z => { const dz = z - ctr[1]; if (dz <= 0) return ctr[0] - rIn; if (dz >= rIn) return ctr[0]; return ctr[0] - Math.sqrt(rIn * rIn - dz * dz); };
  // 内侧面折线（逐段法向偏移）
  const inner = chain.map((p, i) => { const a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)], d = nrm(a, b), m = ins(d); return [p[0] + m[0] * th / 2, p[1] + m[1] * th / 2]; });
  _cw = { chain, inner, arc, T1, T2, ctr, R, rIn, iN, iC, step, tE: t / segLen, innerXAt, th, n };
  return _cw;
}
// 围墙（13-ground）跳过圆角墙替代的 boundary 段：返回 {skip:Set(段起点索引), trim:{i, t0}}（pts 为 13-ground 中的 [...BND, BND[0]] 顺序）
function cornerWallSkips() {
  if (!CONFIG.cornerWall) return null;
  const G = cornerWallGeom(), skip = new Set(), n = G.n; let trim;
  if (G.step === 1) { for (let i = G.iN; i !== G.iC; i = (i + 1) % n) skip.add(i); trim = { i: G.iC, t0: G.tE, t1: 1 }; }
  else { for (let i = G.iC; i !== G.iN; i = (i + 1) % n) skip.add(i); trim = { i: (G.iC - 1 + n) % n, t0: 0, t1: 1 - G.tE }; }
  return { skip, trim, pt: G.chain[1] };
}
// 带斜顶的墙段（中心线 a→b，厚 th，底 y0，两端顶高 ha / hb）
function slopedWallSeg(a, b, th, y0, ha, hb, ext = 0.02) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), g = B(-L / 2 - ext, L / 2 + ext, y0, 1e4, -th / 2, th / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 1e3) { const u = (p.getX(i) + L / 2) / L; p.setY(i, ha + (hb - ha) * Math.min(1, Math.max(0, u))); }
  g.computeVertexNormals(); g.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); g.translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); return g;
}

/* —— 九宫格球门墙绘 —— */
function goalMuralTexture(Wm, Hm, G) {
  const ppm = 120, c = cnv(Math.round(Wm * ppm), Math.round(Hm * ppm)), x = c.getContext('2d'), W = c.width, H = c.height;
  const X = m => (m + Wm / 2) * ppm, Y = m => H - m * ppm;            // 以球门中心线为 x=0、地面为 y=0
  x.clearRect(0, 0, W, H);
  // 门内底色（深绿）+ 九宫格
  const gw = G.width, gh = G.height, cw = gw / 3, ch = gh / 3;
  x.fillStyle = 'rgba(28,92,58,0.94)'; x.fillRect(X(-gw / 2), Y(gh), gw * ppm, gh * ppm);
  const tint = s => s >= 10 ? 'rgba(214,48,40,0.88)' : s >= 8 ? 'rgba(240,128,30,0.88)' : s >= 5 ? 'rgba(242,196,40,0.82)' : s >= 3 ? 'rgba(52,130,200,0.78)' : s >= 2 ? 'rgba(90,170,220,0.7)' : 'rgba(255,255,255,0.18)';
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const s = G.scores[r][k], x0 = X(-gw / 2 + k * cw), y0 = Y(gh - r * ch); x.fillStyle = tint(s); x.fillRect(x0 + 6, y0 + 6, cw * ppm - 12, ch * ppm - 12); }
  // 网格纹
  x.strokeStyle = 'rgba(255,255,255,0.32)'; x.lineWidth = 2;
  for (let m = -gw / 2; m <= gw / 2 + 1e-6; m += 0.2) { x.beginPath(); x.moveTo(X(m), Y(gh)); x.lineTo(X(m), Y(0)); x.stroke(); }
  for (let m = 0; m <= gh + 1e-6; m += 0.2) { x.beginPath(); x.moveTo(X(-gw / 2), Y(m)); x.lineTo(X(gw / 2), Y(m)); x.stroke(); }
  // 九宫格分隔线（白色粗线）
  x.strokeStyle = '#ffffff'; x.lineWidth = 10;
  for (const k of [1, 2]) { x.beginPath(); x.moveTo(X(-gw / 2 + k * cw), Y(gh)); x.lineTo(X(-gw / 2 + k * cw), Y(0)); x.stroke(); x.beginPath(); x.moveTo(X(-gw / 2), Y(k * ch)); x.lineTo(X(gw / 2), Y(k * ch)); x.stroke(); }
  // 分值
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const s = G.scores[r][k], cx = X(-gw / 2 + (k + 0.5) * cw), cy = Y(gh - (r + 0.5) * ch);
    x.font = `900 ${Math.round(ch * ppm * (s >= 10 ? 0.62 : 0.56))}px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
    x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,0.45)'; x.strokeText(String(s), cx, cy + 4); x.fillStyle = '#ffffff'; x.fillText(String(s), cx, cy + 4); }
  // 门框（白色，宽 12 cm）+ 地线
  const pw = 0.12 * ppm; x.fillStyle = '#ffffff';
  x.fillRect(X(-gw / 2) - pw, Y(gh) - pw, pw, gh * ppm + pw); x.fillRect(X(gw / 2), Y(gh) - pw, pw, gh * ppm + pw); x.fillRect(X(-gw / 2) - pw, Y(gh) - pw, gw * ppm + 2 * pw, pw);
  x.fillRect(X(-Wm / 2 + 0.1), Y(0.06), (Wm - 0.2) * ppm, 0.06 * ppm);
  // 标题
  x.font = `700 ${Math.round(0.3 * ppm)}px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`; x.fillStyle = '#1d5a3a'; x.fillText('射门挑战 · 九宫格', X(0), Y(gh + 0.42));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t;
}

/* —— 西南角圆角墙 + 墙绘 + 墙端钢丝网（与器材房 C 之间的空隙）—— */
function buildCornerWall() {
  const C = CONFIG.cornerWall; if (!C) return;
  const G = cornerWallGeom(), S = STAND_INFO, H = C.height, th = C.thick;
  const topAt = (x, z) => (S.topAt && x < S.x1 + 0.5 && z >= S.zf - 0.05 && z <= S.zb + 0.4) ? Math.max(H, S.topAt(Math.min(z, S.zb))) : H;
  const body = [], cap = [];
  for (let i = 0; i < G.chain.length - 1; i++) { const a = G.chain[i], b = G.chain[i + 1];
    const ha = topAt(a[0], a[1]), hb = topAt(b[0], b[1]);
    body.push(slopedWallSeg(a, b, th, 0, ha, hb)); cap.push(slopedWallSeg(a, b, th + 0.06, Math.min(ha, hb) - 0.08, ha + 0.06, hb + 0.06, 0.035)); }
  // 墙端收头（北端）
  const e = G.chain[0];
  registerPart({ id: 'ground.cornerWall', parent: 'zone.ground', name: '西南角圆角围墙（高墙，无壁柱）', category: '构筑物', basis: BASIS.USER,
    desc: `用户确认：看台最西端没有空地，直接与围墙相接；围墙在操场西南角以圆角拐过来（圆角半径约 ${C.r} m，推定），沿西边界一直连到篮球场旁的器材房 C。这段墙比其他围墙更高（约 ${H} m），墙面平整、没有凸出壁柱（米黄色外墙涂料 + 浅灰压顶）；与看台相接的一段墙顶随看台坡度升高，兼作看台西端墙。墙北端距器材房东南角约 ${Math.hypot(e[0] - (polyBBox(WP(CONFIG.unknowns.C.poly)).x1), e[1] - polyBBox(WP(CONFIG.unknowns.C.poly)).z1).toFixed(1)} m，空隙用 ${C.fenceH} m 高钢丝网封住。走向沿地图 boundary 西边界（北端由地图 z ≈ −29.9 m 处的墙角向北延长到 z ≈ ${C.endZ} m，延长段为推定）。`,
    craft: '条形基础 → 砖砌/砌块墙身（内设构造柱，不外凸）→ 水泥砂浆抹灰找平 → 外墙涂料；石材压顶。', material: ['coating', 'stone'],
    object: grp(mesh(merge(body), M.coatingWarm), mesh(merge(cap), M.grayStone)) });
  // 九宫格球门墙绘：画在 iN 段（器材房以南第一段）墙面内侧
  const GW = CONFIG.goalWall;
  if (GW) {
    const Wm = GW.width + 1.3, Hm = GW.height + 0.75, z = GW.z;
    const seg = [G.chain[1], G.chain[2]], u = (z - seg[0][1]) / (seg[1][1] - seg[0][1]), xm = seg[0][0] + (seg[1][0] - seg[0][0]) * u + th / 2 + 0.012;
    const g = new THREE.PlaneGeometry(Wm, Hm); g.rotateY(Math.PI / 2); g.translate(xm, Hm / 2 + 0.02, z);
    const m = mat('muralPaint', { map: goalMuralTexture(Wm, Hm, GW), transparent: true, alphaTest: 0.02, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const sc = GW.scores, cellTxt = `上排 ${sc[0].join(' / ')}，中排 ${sc[1].join(' / ')}，下排 ${sc[2].join(' / ')}`;
    registerPart({ id: 'ground.goalWall', parent: 'ground.cornerWall', name: '墙绘：11 人制球门 + 九宫格射门靶', basis: '用户口述 + 推定分值',
      view: { pos: [xm + 11, 1.7, z + 1.5], target: [xm, 1.6, z] },
      desc: `用户口述：靠近器材房那段墙面画有一个 11 人制足球门（${GW.width} × ${GW.height} m 白色门框线 + 网格纹），门内划成 3×3 九宫格射门目标区，每格标分值，角上分高。分值为推定默认值（CONFIG.goalWall.scores）：${cellTxt}；角格红/橙、上中黄、两侧蓝、下中浅蓝、正中留白。墙绘中心约 z = ${z} m，面向操场（东）。`,
      craft: MATLIB.muralPaint.craft, material: ['muralPaint'], object: mesh(g, m, { cast: false }) });
  }
  // 墙端与器材房之间空隙：约 2 m 高钢丝网（立柱 + 钢丝网）
  const sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly)))), a = [e[0] - th / 2, e[1]], b = [sb.x1 - 0.02, sb.z1 - 0.02], fh = C.fenceH;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), p = planeGeoM(L, fh - 0.1); p.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); p.translate((a[0] + b[0]) / 2, fh / 2, (a[1] + b[1]) / 2);
  const posts = [cyl(0.04, 0.04, fh, a[0], 0, a[1], 8), cyl(0.04, 0.04, fh, b[0], 0, b[1], 8), tube([a[0], fh, a[1]], [b[0], fh, b[1]], 0.025, 6), tube([a[0], 0.1, a[1]], [b[0], 0.1, b[1]], 0.02, 6)];
  const fm = mesh(p, M.fence, { receive: false }); fm.userData.noAO = true;
  registerPart({ id: 'ground.cornerWall.gapFence', parent: 'ground.cornerWall', name: `墙端—器材房空隙钢丝网（约 ${L.toFixed(1)} m 宽、${fh} m 高）`, basis: BASIS.USER,
    desc: `用户确认：器材房与旁边围墙之间有 1–2 m 宽的空隙，用一道约 ${fh} m 高的铁丝网拦住（钢管立柱 + 绿色浸塑钢丝网，上下横杆）。`, craft: MATLIB.fencemesh.craft, material: ['fencemesh'], object: grp(fm, mesh(merge(posts), M.fencePost)) });
}

/* —— 操场东、西两端（及看台一带）满铺红色塑胶到墙根；器材房一带无植物；大理石贴砖矮墙 —— */
function endRubberPoly() {
  const out = [], { R8, R0 } = TK, TO = TRACK_OUTLINE;
  // 内边：跑道外轮廓（北直道顶边除外），自北直道西端 → 西弯道 → 南直道 → 东弯道 → 北直道东端
  for (let i = 1; i < TO.length; i++) out.push(TO[i]); out.push(TO[0]);
  // 外边：网球场 K 平台南缘 → 东围墙 → 南围墙 → 西南角圆角墙 → 西围墙 → 墙端/钢丝网 → 器材房东墙 → 矮墙 → 主楼前平台西缘台阶脚
  const K = CONFIG.sites.K.box, BND = cleanPoly(WP('boundary'));
  const ei = BND.findIndex(([x, z]) => x > 90 && z > 45), eN = BND.findIndex(([x, z]) => x > 90 && x < 93 && z < -70 && z > -80);
  const eA = BND[ei], eB = BND[eN], ex = z => eA[0] + (eB[0] - eA[0]) * (z - eA[1]) / (eB[1] - eA[1]) - CONFIG.southWall.thick / 2 - 0.02;
  const G = cornerWallGeom(), sZ = x => G.T2[1] + (eA[1] - G.T2[1]) * (x - G.T2[0]) / (eA[0] - G.T2[0]) - G.th / 2 - 0.02;
  const xE = TO[0][0];
  out.push([K.x0, -R8], [K.x0, K.z1], [ex(K.z1), K.z1], [ex(eA[1] - 0.2), sZ(ex(eA[1] - 0.2))]);
  const inn = G.inner.slice().reverse();            // 内侧面：东（切点）→ 圆弧 → 西墙 → 北端
  for (const p of inn) out.push(p);
  const sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly))));
  const Z = westZone(), FP = CONFIG.frontPlatform, xStep = FP.xWest - (FP.westSteps - 1) * FP.tread;
  out.push([G.chain[0][0] - G.th / 2, G.chain[0][1] - 0.05], [sb.x1, sb.z1], [sb.x1, sb.z0], [Z[6][0], Z[6][1]], [xStep, Z[5][1]], [xStep, -R8]);
  return out;
}
function buildEndRubber() {
  if (!CONFIG.endRubber) return;
  const poly = endRubberPoly(), y = CONFIG.endRubber.y;
  PLAZAS.push({ poly });
  registerPart({ id: 'ground.endRubber', parent: 'zone.sport', name: '操场两端与看台一带满铺红色塑胶', category: '场地', basis: BASIS.USER,
    desc: '用户确认：操场东、西两端（跑道半圆区以外）一直到围墙墙根全部直接铺红色塑胶，原有灰色道路/铺装、草地、树木、灌木全部取消；看台前后、看台与南围墙之间同样为塑胶硬地（v9 用户确认：操场南面没有任何植物）。范围：西至西南角圆角墙、北至器材房 C 东墙与大理石矮墙（篮球场柏油区分界）及主楼前平台西缘台阶脚，东至东围墙、北至网球场 K 平台南侧壁。面层略低于跑道面，与跑道塑胶连续。',
    craft: MATLIB.epdm.craft, material: ['epdm'], object: mesh(polyFlat(poly, y), M.epdm, { cast: false }) });
  // 器材房 C 一带：墙后夹角空地硬化（无植物）
  const G = cornerWallGeom(), sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly)))), w0 = G.chain[0], w1 = G.chain[1];
  const pocket = [[sb.x0, sb.z1], [sb.x1, sb.z1], [w0[0] - G.th / 2, w0[1]], [w1[0] - G.th / 2, w1[1] - 0.25], [sb.x0, w1[1] - 0.6]];
  const corner = [G.T1, ...G.arc, [G.T1[0] - 1, G.T2[1] + 1]];
  PLAZAS.push({ poly: pocket }, { poly: [[sb.x0 - 4, sb.z0 - 4], [-84, sb.z0 - 4], [-84, -28], [sb.x0 - 4, -28]] }, { poly: [[G.T1[0] - 2, G.T1[1]], [G.T2[0], G.T1[1]], [G.T2[0], G.T2[1] + 2], [G.T1[0] - 2, G.T2[1] + 2]] });
  NO_FILL.push(pocket, corner);
  registerPart({ id: 'ground.shedPocket', parent: 'ground.endRubber', name: '器材房南侧墙后空地（硬化）', basis: BASIS.STD,
    desc: '用户确认器材房一带没有任何植物：器材房南山墙与围墙之间、新墙段背后的夹角空地改为水泥硬化地面（推定）。', craft: MATLIB.concrete.craft, material: ['concrete'], object: mesh(polyFlat(pocket, 0.004), M.concrete, { cast: false }) });
  // 大理石贴砖矮墙：器材房 C 东北角 → 低区边缘 → 平台西缘台阶脚；留开口接 0.5 m 缓坡
  const LW = CONFIG.lowWall, D = CONFIG.westLow ? CONFIG.westLow.d : 0, Z = westZone(), FP = CONFIG.frontPlatform, xStep = FP.xWest - (FP.westSteps - 1) * FP.tread;
  const line = [[sb.x1, sb.z0 + 0.05], [Z[6][0], Z[6][1]], [xStep, Z[5][1]]], [ox, ow] = LW.opening, wg = [], cg = [];
  for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1];
    const parts = (Math.abs(a[1] - b[1]) < 0.01 && ox > Math.min(a[0], b[0]) && ox < Math.max(a[0], b[0])) ? [[a, [ox + ow / 2 * Math.sign(a[0] - b[0]), a[1]]], [[ox - ow / 2 * Math.sign(a[0] - b[0]), a[1]], b]] : [[a, b]];
    for (const [p, q] of parts) { if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05) continue; wg.push(slopedWallSeg(p, q, LW.thick, -D, LW.h, LW.h, 0)); cg.push(slopedWallSeg(p, q, LW.thick + 0.06, LW.h - 0.02, LW.h + 0.05, LW.h + 0.05, 0.03)); } }
  registerPart({ id: 'ground.lowWall', parent: 'ground.endRubber', name: '大理石贴砖矮墙（篮球场柏油区 / 操场塑胶区分界）', basis: BASIS.USER,
    desc: `用户确认：从器材房 C 朝篮球场一侧延伸出一道膝盖高（塑胶面以上约 ${LW.h} m，柏油侧约 ${(LW.h + D).toFixed(2)} m）的大理石贴砖矮墙，作为篮球场柏油区（低 ${D} m）与操场塑胶区的分界，矮墙只在西段；东端紧贴主楼前平台西缘台阶处留约 ${ow} m 宽开口进入操场（用户更正：口在绿色平台一边，不在墙中间），开口处为 ${CONFIG.westLow ? CONFIG.westLow.slope : 0.5} m 长缓坡（与原缓坡衔接）。`,
    craft: '混凝土矮墙 → 仿大理石面砖湿贴/干挂 → 石材压顶。', material: ['marble', 'stone'], object: grp(mesh(merge(wg), M.marble), mesh(merge(cg), M.grayStone)) });
}

/* —— 网球场北门 → 主楼东端 → 科技楼东侧柏油路 + 沿东围墙自行车棚（用户确认）—— */
function buildEastLane() {
  const E = CONFIG.eastLane; if (!E) return;
  const BND = cleanPoly(WP('boundary')), ia = BND.findIndex(([x, z]) => x > 62 && x < 66 && z < -78 && z > -80), A = BND[ia];
  const nb = [BND[(ia + 1) % BND.length], BND[(ia - 1 + BND.length) % BND.length]].find(p => p[1] < -200);
  const wx = z => A[0] + (nb[0] - A[0]) * (z - A[1]) / (nb[1] - A[1]) - CONFIG.southWall.thick / 2 - 0.05;   // 东围墙内侧面 x
  const K = CONFIG.sites.K, dN = (K.doors || []).find(d => d.side === 'n'), gx = dN ? dN.at : 61.5, tp = polyBBox(WP('科技楼'));
  const main = [[gx, K.box.z0 - 0.6], [gx, -95.5], [57.4, -99.8], [57.0, -114.0]];
  const lane = [[57.0, -114.0], [(60.8 + wx(-118.8)) / 2 + 0.05, -118.8], [(tp.x1 - 0.7 + wx(tp.z0)) / 2, tp.z0 + 0.5]];
  const roads = [ribbon(main, E.w, 0.025), ribbon(lane, E.wNarrow, 0.025)];
  const kerb = [];
  for (const [pl, w] of [[main.slice(0, 2), E.w]]) for (const s of [-1, 1]) { const op = offsetPolyline(pl, s * (w / 2 + 0.06)); for (let i = 0; i < op.length - 1; i++) { const a = op[i], b = op[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; kerb.push(edgeBox(a, b, n, -0.07, 0.07, -0.05, 0.13, 0)); } }
  const band = (pl, w) => [...offsetPolyline(pl, w / 2), ...offsetPolyline(pl, -w / 2).reverse()];
  for (const [pl, w] of [[main, E.w + 3], [lane, E.wNarrow + 2]]) { PLAZAS.push({ poly: band(pl, w) }); NO_TREE.push(...pl.map(p => ({ c: p, r: 4 }))); }
  for (let z = main[0][1]; z > lane[2][1]; z -= 4) NO_TREE.push({ c: [wx(z) - 2.5, z], r: 3.5 });
  registerPart({ id: 'ground.eastLane', parent: 'zone.ground', name: '网球场北门—科技楼东侧柏油路', category: '道路', basis: BASIS.USER,
    desc: `用户确认：网球场北侧网门外接一条柏油路，沿主教学楼东端与东围墙之间的通道向北，经主楼东北侧开阔地并入道路 path15（连廊下穿过），再沿科技楼东侧与东围墙之间向北（方位按几何推断）。路宽约 ${E.w} m；地图上科技楼东墙到东围墙只有约 ${(wx(tp.z0) - tp.x1).toFixed(1)}–${(wx(-118.8) - 60.8).toFixed(1)} m，科技楼东侧段只能做到约 ${E.wNarrow} m 宽（与用户所说“几米宽”有出入，待确认地图或建筑轮廓）。`,
    craft: MATLIB.roadAsphalt.craft, material: ['roadAsphalt', 'kerb'], object: grp(mesh(merge(roads), M.roadAsphalt, { cast: false }), mesh(merge(kerb), M.kerb, { cast: false })) });
  // —— 自行车棚：沿东围墙，单坡轻钢顶棚（高边朝路）——
  const S = E.shed, z0 = S.z1, z1 = S.z0, xb = Math.min(wx(z0), wx(z1)) - 0.05, xf = xb - S.depth, [hl, hh] = S.h;
  const posts = [], roof = [], rack = [];
  const nb2 = Math.max(2, Math.round((z0 - z1) / 3));
  for (let k = 0; k <= nb2; k++) { const z = z1 + (z0 - z1) * k / nb2; posts.push(B(xf - 0.05, xf + 0.05, 0, hh, z - 0.05, z + 0.05), B(xb - 0.25, xb - 0.15, 0, hl, z - 0.05, z + 0.05), slopedWallSeg([xf, z], [xb - 0.1, z], 0.08, hh - 0.25, hh - 0.02, hl - 0.02, 0)); }
  const roofG = B(xf - 0.45, xb + 0.05, 0, 0.04, z1 - 0.3, z0 + 0.3), rp = roofG.attributes.position;
  for (let i = 0; i < rp.count; i++) { const u = (rp.getX(i) - (xf - 0.45)) / (xb + 0.5 - xf); rp.setY(i, rp.getY(i) + hh + 0.02 + (hl - hh) * u); }
  roofG.computeVertexNormals(); roof.push(roofG);
  rack.push(tube([xb - 0.6, 0.32, z1 + 0.3], [xb - 0.6, 0.32, z0 - 0.3], 0.025, 6), tube([xb - 0.6, 0.05, z1 + 0.3], [xb - 0.6, 0.05, z0 - 0.3], 0.03, 6));
  const bikes = [], cols = [], pal = [0x1f3c7a, 0x2a2a2a, 0xb23a2e, 0x4f7f4a, 0xd0d0d0, 0x3a6fb0, 0x6b4b8a];
  const nBike = S.bikes, gap = (z0 - z1 - 1.0) / nBike;
  for (let k = 0; k < nBike; k++) { if (k % 9 === 4) continue; const z = z1 + 0.5 + gap * (k + 0.5);
    rack.push(tube([xb - 0.6, 0.05, z], [xb - 0.6, 0.55, z], 0.018, 5));
    bikes.push(TRS(xb - 0.6 - 0.15 + rr(-0.06, 0.06), 0, z, Math.PI + rr(-0.04, 0.04))); cols.push(new THREE.Color(pal[(k * 5) % pal.length])); }
  // 自行车（沿 x 长约 1.7 m）
  const wh = r => { const g = new THREE.TorusGeometry(0.33, 0.022, 5, 18); g.translate(r, 0.35, 0); return g; };
  const bikeG = merge([wh(-0.52), wh(0.52), tube([-0.52, 0.35, 0], [-0.05, 0.38, 0], 0.018, 5), tube([-0.05, 0.38, 0], [-0.12, 0.85, 0], 0.02, 5), tube([-0.12, 0.85, 0], [0.38, 0.82, 0], 0.02, 5),
    tube([-0.05, 0.38, 0], [0.38, 0.82, 0], 0.022, 5), tube([0.38, 0.82, 0], [0.52, 0.35, 0], 0.018, 5), tube([0.38, 0.82, 0], [0.33, 1.0, 0], 0.018, 5), tube([0.33, 1.0, -0.26], [0.33, 1.0, 0.26], 0.015, 5),
    tube([-0.52, 0.35, 0], [-0.12, 0.85, 0], 0.014, 5), RB(-0.24, 0.0, 0.88, 0.94, -0.07, 0.07, 0.02, 1)]);
  if (!M.bikePaint) M.bikePaint = mat('steelPaint', { color: 0xffffff, roughness: 0.45, metalness: 0.4 });
  registerPart({ id: 'ground.bikeShed', parent: 'ground.eastLane', name: `自行车棚（沿东围墙，约 ${(z0 - z1).toFixed(0)} m）`, basis: BASIS.USER,
    view: { pos: [xf - 7, 2.0, z1 - 6], target: [xb - 1, 1.2, (z0 + z1) / 2] },
    desc: `用户确认：科技楼东侧与东围墙之间的路边有一个自行车棚，沿墙布置。做法（推定）：单坡轻钢顶棚，高边朝路约 ${hh} m、靠墙约 ${hl} m，进深约 ${S.depth} m，长约 ${(z0 - z1).toFixed(0)} m；钢管立柱约 3 m 一跨，压型钢板屋面；地面一排镀锌钢管车架，停放 ${bikes.length} 辆自行车（实例）。地图上科技楼东侧过窄，车棚落在主楼东北侧—科技楼东南角外开阔段（z ≈ ${z1.toFixed(0)}…${z0.toFixed(0)} m）。`,
    craft: '独立基础 → 钢管柱/钢梁 → C 型钢檩条 → 压型钢板屋面；车架膨胀螺栓固定。', material: ['steelPaint', 'corrSteel', 'galv'],
    object: grp(mesh(merge(posts), M.steelPaint), mesh(merge(roof), M.corr), mesh(merge(rack), M.galv), instanced(bikeG, M.bikePaint, bikes, { colors: cols })) });
  PLAZAS.push({ poly: [[xf - 1, z1 - 1], [xb + 0.3, z1 - 1], [xb + 0.3, z0 + 1], [xf - 1, z0 + 1]] });
}

/* —— 主教学楼三楼 → 科技楼 悬空连廊（用户确认）—— */
function buildBridge() {
  const Bc = CONFIG.bridge; if (!Bc) return;
  const mfh = CONFIG.buildings.main.fh, y0 = (Bc.mainFloor - 1) * mfh + (FRONT_PLAT.H0 || 0), h = Bc.h;
  const xa = Bc.x - Bc.w / 2, xb = Bc.x + Bc.w / 2;
  const mp = WP('主教学楼'), tp = WP('科技楼');
  // 主楼北墙 / 科技楼南墙在连廊中心 x 处的 z
  const zAt = (P, pick) => { let best = null; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] - Bc.x) * (b[0] - Bc.x) > 0 || a[0] === b[0]) continue; const z = a[1] + (b[1] - a[1]) * (Bc.x - a[0]) / (b[0] - a[0]); if (best === null || pick(z, best)) best = z; } return best; };
  const zM = zAt(mp, (z, b) => z < b) + 0.3, zT = zAt(tp, (z, b) => z > b) - 0.3;   // 主楼最北墙、科技楼最南墙（各伸入楼体 0.3 m）
  const za = Math.min(zM, zT), zb = Math.max(zM, zT);
  const stone = [B(xa - 0.15, xb + 0.15, y0 - 0.7, y0, za, zb), B(xa - 0.25, xb + 0.25, y0 + h, y0 + h + 0.6, za, zb), B(xa - 0.15, xb + 0.15, y0 - 0.72, y0 - 0.66, za, zb)];
  const frame = [], glass = [], led = [], floor = [B(xa, xb, y0, y0 + 0.03, za, zb)];
  const n = Math.max(2, Math.round((zb - za) / 1.5));
  for (const x of [xa, xb]) {
    for (let k = 0; k <= n; k++) { const z = za + (zb - za) * k / n; frame.push(B(x - 0.06, x + 0.06, y0, y0 + h, z - 0.04, z + 0.04)); }
    for (const y of [y0 + 0.06, y0 + h - 0.06]) frame.push(B(x - 0.07, x + 0.07, y - 0.05, y + 0.05, za, zb));
    const g = new THREE.PlaneGeometry(zb - za, h - 0.1); g.rotateY(Math.PI / 2); g.translate(x, y0 + h / 2, (za + zb) / 2); glass.push(g);
  }
  for (let z = za + 1; z < zb - 0.5; z += 2) led.push(B(Bc.x - 0.6, Bc.x + 0.6, y0 + h - 0.06, y0 + h - 0.02, z - 0.08, z + 0.08));
  const ceil = B(xa + 0.05, xb - 0.05, y0 + h - 0.03, y0 + h, za, zb);
  if (!M.bridgeGlass) M.bridgeGlass = nightEmissive(mat('bridgeGlass', { color: 0xc6dde3, transparent: true, opacity: 0.4, roughness: 0.04, metalness: 0.25, depthWrite: false, side: THREE.DoubleSide, emissive: 0xffc27a }), 0.0, 0.55);
  if (!M.bridgeLed) M.bridgeLed = nightEmissive(mat('led', { color: 0xf6f1e6, emissive: 0xffd49a, roughness: 0.3 }), 0.1, 2.6);
  const gm = mesh(merge(glass), M.bridgeGlass, { cast: false }); gm.userData.noAO = true;
  registerPart({ id: 'b.bridge', parent: 'zone.teach', name: '主教学楼—科技楼悬空连廊', category: '建筑', basis: BASIS.USER,
    view: { pos: [Bc.x + 10, 1.7, zb + 8], target: [Bc.x, y0 + 1.5, (za + zb) / 2] },
    desc: `用户确认：主教学楼三楼伸出一条悬空连廊连到科技楼（两楼最接近处：主楼北凸出部与科技楼南侧之间，地图约 x 653–702 / y 821–838 一带；原地图在此处画成连接体，已改为科技楼主体 + 悬空连廊）。连廊宽约 ${Bc.w} m（推定）、跨度约 ${(zb - za).toFixed(1)} m，楼面标高约 ${y0.toFixed(2)} m（主楼三楼楼面；主楼随前平台抬高 ${(FRONT_PLAT.H0 || 0)} m），净高约 ${h} m；两侧通高落地玻璃（竖向铝合金窗框约 ${((zb - za) / n).toFixed(1)} m 一格），顶板与底板浅色石材饰面；下方为正常柏油路面（道路 path15 从连廊下穿过），无落地立柱，荷载由两端楼体承担。夜间连廊内暖光透出。`,
    craft: '两端楼体预埋件/牛腿 → 钢桁架（或钢梁）连廊主体 → 压型钢板组合楼板 → 铝合金竖框 + Low-E 中空夹胶玻璃 → 顶、底板铝板/石材饰面。', material: ['bridgeGlass', 'beigeStone', 'aluDark', 'led'] });
  registerPart({ id: 'b.bridge.shell', parent: 'b.bridge', name: '顶板、底板（浅色石材饰面）', basis: BASIS.USER, desc: '连廊顶板与底板外包浅色石材/铝板饰面，底面离地约一层半到两层高（三楼楼面标高）。', craft: MATLIB.beigeStone ? MATLIB.beigeStone.craft : '', object: mesh(merge(stone), M.beigeTrim) });
  registerPart({ id: 'b.bridge.glass', parent: 'b.bridge', name: '两侧落地玻璃与竖向窗框', basis: BASIS.USER, desc: '两侧通高落地玻璃 + 竖向铝合金窗框、上下横框。夜间透出暖光。', craft: MATLIB.bridgeGlass.craft, material: ['bridgeGlass', 'aluDark'], object: grp(gm, mesh(merge(frame), M.aluDark)) });
  registerPart({ id: 'b.bridge.interior', parent: 'b.bridge', name: '连廊室内（地面、吊顶与灯带）', basis: BASIS.STD, desc: '浅色石材地面、白色吊顶、居中条形暖光灯（夜间点亮）。', craft: '石材地面；铝扣板吊顶 + LED 灯。', material: ['granite', 'coating', 'led'],
    object: grp(mesh(merge(floor), M.granite, { cast: false }), mesh(ceil, M.white, { cast: false }), mesh(merge(led), M.bridgeLed, { cast: false })) });
}
// 科技楼：去掉地图中伸向主楼的连接体（改为悬空连廊）
function techPolyNoBump() {
  const P = WP('科技楼'), mb = polyBBox(WP('主教学楼'));
  const out = P.filter(([x, z]) => !(z > mb.z0 + 2 && z < -100));   // 删除伸到主楼北墙（z ≈ −108）的两个点
  return out;
}

/* —— v11：艺术楼与 H 之间通向东侧小区的柏油路 + 东围墙双开铁艺门（用户确认存在；位置、尺寸推定）—— */
function buildEastGate() {
  const E = CONFIG.eastGate, G = eastGateGeom(); if (!E || !G) return;
  const { c, t, o } = G, lw = E.leafW, h = E.h, ps = E.post, pH = E.postH;
  const basisM = new THREE.Matrix4().makeBasis(new THREE.Vector3(t[0], 0, t[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(o[0], 0, o[1])).setPosition(c[0], 0, c[1]);
  const L = g => { g.applyMatrix4(basisM); return g; };   // 局部：x 沿墙、y 向上、z 朝校外
  // 门柱（砖砌 + 压顶，与围墙砖柱同材质）
  const posts = [], caps = [];
  for (const s of [-1, 1]) { const u = s * (lw + ps / 2);
    posts.push(L(RB(u - ps / 2, u + ps / 2, 0, pH, -ps / 2, ps / 2, 0.03, 1)));
    caps.push(L(RB(u - ps / 2 - 0.06, u + ps / 2 + 0.06, pH, pH + 0.12, -ps / 2 - 0.06, ps / 2 + 0.06, 0.02, 1)), L(RB(u - 0.12, u + 0.12, pH + 0.12, pH + 0.3, -0.12, 0.12, 0.04, 1))); }
  // 两扇铁艺门：外框 + 上中下横档 + 竖向圆钢栏杆（间距约 0.12 m）+ 栏杆顶矛尖；关闭状态，中缝 2 cm
  const iron = [], tips = [], y0 = 0.08;
  for (const s of [-1, 1]) {
    const u0 = s < 0 ? -lw + 0.01 : 0.01, u1 = s < 0 ? -0.01 : lw - 0.01;
    iron.push(L(B(u0, u0 + 0.06, y0, h, -0.03, 0.03)), L(B(u1 - 0.06, u1, y0, h, -0.03, 0.03)));                    // 边框竖料
    for (const [ya, yb] of [[y0, y0 + 0.06], [h * 0.5 - 0.03, h * 0.5 + 0.03], [h - 0.18, h - 0.12]]) iron.push(L(B(u0, u1, ya, yb, -0.025, 0.025)));   // 横档
    const n = Math.round((u1 - u0 - 0.12) / 0.12);
    for (let k = 1; k < n; k++) { const u = u0 + 0.06 + (u1 - u0 - 0.12) * k / n; iron.push(L(B(u - 0.011, u + 0.011, y0, h + 0.02, -0.011, 0.011)));
      const cg = new THREE.ConeGeometry(0.03, 0.11, 4); cg.translate(u, h + 0.075, 0); tips.push(L(cg)); }
    for (const yc of [h * 0.25, h * 0.75]) { const ring = new THREE.TorusGeometry(0.13, 0.012, 4, 16); ring.translate((u0 + u1) / 2, yc + 0.0, 0); iron.push(L(ring)); }   // 横档间圆环装饰
    for (const yy of [0.35, h - 0.4]) iron.push(L(B(s < 0 ? -lw - 0.02 : lw - 0.04, s < 0 ? -lw + 0.04 : lw + 0.02, yy, yy + 0.1, -0.04, 0.04)));   // 合页
  }
  iron.push(L(B(-0.02, 0.02, 0, 0.5, 0.03, 0.06)));   // 中缝落地插销
  if (!M.gateIron) M.gateIron = mat('ironRail', { color: 0x16181b, roughness: 0.45, metalness: 0.55 });
  // 墙外柏油路（接小区一侧），宽 roadW、长 outside；校内段即地图 path7（5 m 柏油路，已存在）
  const a = [c[0] + o[0] * 0.15, c[1] + o[1] * 0.15], b = [c[0] + o[0] * E.outside, c[1] + o[1] * E.outside];
  const road = ribbon([a, b], E.roadW, -0.02, { joints: false });
  NO_TREE.push({ c, r: 5 });
  const p7 = MAP.polys.path7, art = polyBBox(WP('艺术楼')), hb = polyBBox(WP(CONFIG.unknowns.H.poly));
  registerPart({ id: 'ground.eastGate', parent: 'zone.ground', name: '东侧小区出入口：柏油路 + 双开铁艺门', category: '道路', basis: '用户确认（存在道路与双开铁门）；位置、尺寸为推定',
    view: { pos: [c[0] - 16, 5.5, c[1] + 11], target: [c[0], 1.2, c[1]] },
    desc: `v11 用户确认：艺术楼与 H（杂物/印刷用房）之间有一条通向旁边小区的柏油路，校园边界上有一樘双开铁门。位置判断：艺术楼南墙 z ≈ ${art.z1.toFixed(1)} m、H 北墙 z ≈ ${hb.z0.toFixed(1)} m，空隙中线 z ≈ ${((art.z1 + hb.z0) / 2).toFixed(1)} m；离此处最近的校园边界为东边界（x ≈ ${c[0].toFixed(1)} m，北边界远在 z ≈ −390 m）。地图道路 path7 东段正好沿此空隙东西向布置（z ≈ ${p7[1][1].toFixed(1)}…${p7[0][1].toFixed(1)} m），并止于东边界的一个折点，因此校内段直接采用 path7（${CONFIG.pathWidth} m 宽深灰黑沥青路面，与其他校内道路同材质），不再重复铺设；本部件为东围墙上的门洞与铁门，以及墙外接小区一侧约 ${E.outside} m 长、${E.roadW} m 宽的柏油路。铁门：黑色铁艺竖栏杆双开门，两扇各约 ${lw} m 宽、约 ${h} m 高（栏杆顶矛尖、上中下横档、圆环装饰、合页与落地插销），现状按关闭表示；两侧 ${ps} × ${ps} m 砖砌门柱（高约 ${pH} m，石材压顶，与围墙砖柱同材质）；围墙在门洞处断开约 ${(2 * G.half).toFixed(1)} m。`,
    craft: '铁门：方钢/圆钢焊接，热镀锌后喷黑色氟碳漆，合页焊于门柱预埋件；门柱：砖砌 + 构造柱，石材压顶；道路：沥青混凝土面层（同校内道路）。', material: ['ironRail', 'masonry', 'roadAsphalt'],
    object: grp(mesh(merge(posts), M.masonry), mesh(merge(caps), M.grayStone), mesh(merge(iron), M.gateIron), mesh(merge(tips), M.gateIron), mesh(road, M.roadAsphalt, { cast: false })) });
}
