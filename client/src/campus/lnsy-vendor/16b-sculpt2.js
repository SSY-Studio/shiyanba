/* ============================ 第二轮照片校正：雕塑与小品（L037–L085 等） ============================
 * 依据：实拍照片（各构件 desc 注明编号）；尺寸、朝向未注明者为推定；照片拍摄方向原站多未说明，凡由画面推断者写“推断”。
 */
defMat('flowers', '花境（二月兰/丁香/海棠）', '#8a6cc4', '二月兰（诸葛菜）等低矮宿根花卉成片种植，花期 4–5 月；丁香、海棠为花灌木/小乔木（照片 L037 L084）。', '整地 → 撒播/穴植 → 覆土浇水，花后自播更新。');
defMat('glazedTile', '蓝绿色琉璃瓦', '#2f8f9a', '琉璃瓦（釉面陶瓦），蓝绿色釉，用于老校门柱顶小四坡顶（照片 L079）。', '木/混凝土基层 → 挂瓦 → 坐浆 → 调脊、安宝顶。');
defMat('cement', '灰色水泥砂浆墙面', '#9a9a94', '水泥砂浆抹灰/水刷石墙面，窗套为混凝土线脚（老楼，照片 L071）。', '基层清理 → 分层抹灰 → 压光/拉毛；窗套支模现浇或预制。');
defMat('terrazzo', '抛光地砖/水磨石', '#d9cfbf', '800 × 800 mm 抛光砖或现浇水磨石，表面镜面反光（照片 L018 L015）。', '找平层 → 铺贴/磨石 → 粗磨 → 细磨 → 抛光打蜡。');

const R2M = {};
function r2Materials() {
  if (R2M.flower) return;
  R2M.flower = mat('flowers', { color: 0xffffff, roughness: 0.85 });
  R2M.flowerLeaf = mat('flowers', { color: 0x4d6e35, map: TEX.grass, roughness: 0.95 });
  R2M.glazed = mat('glazedTile', { color: 0x1f8cab, roughness: 0.32, metalness: 0.15 });
  R2M.lattice = mat('glazedTile', { color: 0x2a7f8a, roughness: 0.4, metalness: 0.1 });
  R2M.whiteIron = mat('ironRail', { color: 0xf2f2ee, roughness: 0.45, metalness: 0.4 });
  R2M.redGate = mat('redLacquer', { color: 0xb3201a, roughness: 0.5 });
  R2M.inkBlack = mat('blackGranite', { color: 0x161616, roughness: 0.5 });
  R2M.sandstone = mat('beigeStone', { map: TEX.granite, color: 0xe8d7b4, roughness: 0.9 });
  R2M.tanRock = mat('rock', { color: 0xf0d2a0, vertexColors: true, roughness: 0.9 });
  R2M.rabbit = nightEmissive(mat('led', { color: 0xf4f2ec, emissive: 0xffe6c0, roughness: 0.55 }), 0.0, 1.4);
}
/* 本地坐标组：原点 (x,z)，绕 Y 旋转 ry */
function locGroup(x, z, ry = 0, y = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; return g; }
/* 花境：矩形带（本地坐标 [x0,z0,x1,z1]），实例化小花团 + 绿色基底 */
/* —— v5 花丛：叶丛底（实例化放射状叶片）+ 大量小花朵（实例化花序：每个实例为 6–8 朵小花盘组成的一簇，带实例色）——
 *    二月兰花海效果：绿叶层上浮着淡紫色小花点（L037）。4 个 draw call（底土、叶丛、花序、可选高花枝） —— */
let _fbGeo = null;
function flowerBedGeos() {
  if (_fbGeo) return _fbGeo;
  const tuft = [];
  for (let i = 0; i < 7; i++) {   // 放射状叶片：每片 2 个三角形，向上外倾
    const a = i / 7 * Math.PI * 2 + rand() * 0.4, L = rr(0.16, 0.26), w = rr(0.035, 0.05), tilt = rr(0.5, 0.95);
    const g = new THREE.BufferGeometry(); const v = [0, 0, 0, -w, L * 0.45, 0, 0, L, 0, w, L * 0.45, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.rotateX(-tilt); g.rotateY(a); g.computeVertexNormals();
    const c = new THREE.Color().setHSL(0.25 + rr(-0.02, 0.03), 0.45, rr(0.24, 0.34)), col = []; for (let k = 0; k < 4; k++) col.push(c.r * (k === 2 ? 1.25 : 1), c.g * (k === 2 ? 1.2 : 1), c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tuft.push(g);
  }
  const keepColor = gs => { const m = mergeGeometries(gs.map(g => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; }), false); return m; };
  const blooms = [];
  for (let i = 0; i < 7; i++) {   // 花序：小花盘（四瓣近似为 5 边形）
    const d = new THREE.CircleGeometry(rr(0.022, 0.032), 5); d.rotateX(-Math.PI / 2 + rr(-0.5, 0.5)); d.rotateZ(rr(-0.4, 0.4));
    const r = rr(0, 0.07), a = rand() * 7; d.translate(Math.cos(a) * r, rr(0, 0.12), Math.sin(a) * r);
    const col = []; const n = d.attributes.position.count; for (let k = 0; k < n; k++) { const ctr = k === 0 ? 1.15 : 1; col.push(ctr, ctr, ctr); }
    d.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); blooms.push(d);
  }
  const stem = []; for (let i = 0; i < 3; i++) { const t = new THREE.CylinderGeometry(0.004, 0.006, 0.3, 3, 1, true); t.translate(rr(-0.04, 0.04), -0.15, rr(-0.04, 0.04)); const c = []; for (let k = 0; k < t.attributes.position.count; k++) c.push(0.22, 0.4, 0.16); t.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); stem.push(t); }
  _fbGeo = { tuft: keepColor(tuft), bloom: keepColor([...blooms, ...stem]) };
  return _fbGeo;
}
function flowerMats() {
  if (!R2M.fbLeaf) {
    R2M.fbLeaf = mat('flowers', { color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    R2M.fbBloom = mat('flowers', { color: 0xffffff, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x111111 });
  }
}
function flowerBed(rects, { colors = [0x8a6cc4, 0x9b7fd0, 0x7a5cb8, 0xb59ad8], density = 16, h = 0.32, white = 0.08 } = {}) {
  flowerMats();
  const G = flowerBedGeos(), tm = [], bm = [], bc = [], base = [];
  for (const [x0, z0, x1, z1] of rects) {
    base.push(RB(Math.min(x0, x1), Math.max(x0, x1), 0, 0.06, Math.min(z0, z1), Math.max(z0, z1), 0.03, 1));
    const A = Math.abs((x1 - x0) * (z1 - z0)), nT = Math.round(A * Math.min(26, density * 1.3)), nB = Math.round(A * density * 1.6);
    for (let i = 0; i < nT; i++) { const s = rr(0.8, 1.4); tm.push(TRS(lerp(x0, x1, rand()), 0.04, lerp(z0, z1, rand()), rr(0, 6.3), [s, s * rr(0.8, 1.3) * h / 0.32, s])); }
    for (let i = 0; i < nB; i++) {
      const x = lerp(x0, x1, rand()), z = lerp(z0, z1, rand()), s = rr(0.75, 1.25);
      bm.push(TRS(x, h * rr(0.55, 1.0) + 0.05, z, rr(0, 6.3), s));
      const c = rand() < white ? new THREE.Color(0xf2f0f6) : new THREE.Color(colors[Math.floor(rand() * colors.length)]);
      bc.push(c.multiplyScalar(rr(0.85, 1.12)));
    }
  }
  const g = grp(mesh(merge(base), R2M.flowerLeaf, { cast: false }));
  if (tm.length) { const t = instanced(G.tuft, R2M.fbLeaf, tm, { cast: false }); g.add(t); }
  if (bm.length) g.add(instanced(G.bloom, R2M.fbBloom, bm, { cast: false, colors: bc }));
  return g;
}
/* —— 阶梯式盆花花坛（O002 正门墙前）：tiers 级台阶，每级若干行花盆（陶盆 + 叶丛 + 花），颜色按色块分区 —— */
function potTerrace({ x0, x1, z0, z1, tiers = 4, rise = 0.22, blocks }) {
  // 本地：x 为进深方向（x0 靠墙、x1 外侧），z 沿墙；返回 Group（世界坐标）
  flowerMats();
  const G = flowerBedGeos(), steps = [], pots = [], tm = [], bm = [], bc = [];
  const depth = Math.abs(x1 - x0), sgn = Math.sign(x1 - x0), td = depth / tiers;
  const pot = merge([cyl(0.1, 0.075, 0.16, 0, 0, 0, 8), cyl(0.108, 0.108, 0.03, 0, 0.15, 0, 8)]);
  for (let t = 0; t < tiers; t++) {
    const xa = x0 + sgn * td * t, xb = x0 + sgn * td * (t + 1), y = (tiers - 1 - t) * rise;   // 靠墙最高
    if (y > 0) steps.push(RB(Math.min(xa, xb), Math.max(xa, xb), 0, y, Math.min(z0, z1), Math.max(z0, z1), 0.02, 1));
    const rows = Math.max(1, Math.round(td / 0.26));
    for (let r = 0; r < rows; r++) for (let z = Math.min(z0, z1) + 0.14; z < Math.max(z0, z1) - 0.1; z += 0.25) {
      const x = xa + sgn * td * (r + 0.5) / rows + rr(-0.03, 0.03), zz = z + rr(-0.03, 0.03);
      pots.push(TRS(x, y, zz, rr(0, 6))); tm.push(TRS(x, y + 0.12, zz, rr(0, 6.3), [1.0, 0.8, 1.0]));
      const col = blocks(zz, t);
      for (let k = 0; k < 3; k++) { bm.push(TRS(x + rr(-0.08, 0.08), y + 0.18 + rr(0, 0.08), zz + rr(-0.08, 0.08), rr(0, 6.3), rr(1.4, 1.9))); bc.push(new THREE.Color(col).multiplyScalar(rr(0.85, 1.1))); }
    }
  }
  if (!R2M.terracotta) R2M.terracotta = mat('flowers', { color: 0xa65a38, roughness: 0.85 });
  const g = new THREE.Group();
  if (steps.length) g.add(mesh(merge(steps), M.granite));
  g.add(instanced(pot, R2M.terracotta, pots, { cast: false }), instanced(G.tuft, R2M.fbLeaf, tm, { cast: false }), instanced(G.bloom, R2M.fbBloom, bm, { cast: false, colors: bc }));
  g.userData.potCount = pots.length;
  return g;
}
function star5(rO, rI, depth) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? rI : rO, a = Math.PI / 2 + i * Math.PI / 5; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); }
/* 齿轮外轮廓（带齿圆环），本地 XY 平面，挤出 depth */
function gearRing(R, inner, teeth, depth, toothH = 0.1, spokes = 0) {
  const s = new THREE.Shape(), N = teeth * 4;
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = (Math.floor((i + 1) / 2) % 2) ? R + toothH : R; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const h = new THREE.Path(); h.absarc(0, 0, inner, 0, Math.PI * 2, true); s.holes.push(h);
  const gs = [new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 })];
  if (spokes) { for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2, g = B(-0.035, 0.035, 0, inner, 0, depth); g.rotateZ(a); gs.push(g); } gs.push(cyl(inner * 0.28, inner * 0.28, depth, 0, 0, 0, 16).rotateX(Math.PI / 2)); }
  return merge(gs);
}

/* 胸像 v2：宽肩胸像 + 头部五官起伏；cap=true 时为军帽（帽顶 + 帽檐）。本地原点在底面中心，面朝 +Z */
function bust2(s = 1, { cap = false } = {}) {
  const g = [];
  const chest = new THREE.LatheGeometry([[0, 0], [0.74, 0], [0.8, 0.12], [0.76, 0.4], [0.58, 0.6], [0.3, 0.7], [0.14, 0.74], [0, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  chest.scale(1, 1, 0.52); g.push(chest);
  for (const sd of [-1, 1]) { const lp = new THREE.BoxGeometry(0.22, 0.32, 0.03); lp.rotateZ(sd * 0.5); lp.translate(sd * 0.16, 0.6, 0.36); g.push(lp); }   // 衣领
  g.push(cyl(0.13, 0.15, 0.24, 0, 0.7, 0.02, 14));
  const head = new THREE.SphereGeometry(0.25, 24, 18); head.scale(0.84, 1.08, 0.95); head.translate(0, 1.15, 0.03); g.push(head);
  const jaw = new THREE.SphereGeometry(0.17, 16, 10); jaw.scale(1, 0.75, 0.9); jaw.translate(0, 1.0, 0.09); g.push(jaw);
  const nose = new THREE.ConeGeometry(0.045, 0.12, 8); nose.rotateX(Math.PI / 2 - 0.25); nose.translate(0, 1.13, 0.28); g.push(nose);
  const brow = new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8); brow.rotateZ(Math.PI / 2); brow.translate(0, 1.21, 0.22); g.push(brow);
  for (const sd of [-1, 1]) { const ch = new THREE.SphereGeometry(0.06, 8, 6); ch.translate(sd * 0.1, 1.07, 0.2); g.push(ch); const ear = new THREE.SphereGeometry(0.055, 8, 6); ear.scale(0.45, 1, 0.8); ear.translate(sd * 0.215, 1.13, 0.0); g.push(ear); }
  if (cap) {
    const crown = new THREE.CylinderGeometry(0.27, 0.235, 0.2, 24); crown.scale(1, 1, 1.08); crown.translate(0, 1.36, 0.0); g.push(crown);
    const visor = new THREE.CylinderGeometry(0.25, 0.25, 0.025, 20, 1, false, -Math.PI / 2, Math.PI); visor.scale(1, 1, 0.75); visor.rotateX(0.18); visor.translate(0, 1.28, 0.1); g.push(visor);
    const flap = new THREE.TorusGeometry(0.245, 0.03, 6, 24); flap.rotateX(Math.PI / 2); flap.translate(0, 1.28, 0.0); g.push(flap);
  }
  const m = merge(g); m.scale(s, s, s); return m;
}

/* —— v5 军帽胸像（雷锋，L050 L052）：雕塑化的头部（细分球按面部特征位移：眉弓、眼窝、鼻、颧、唇、下颌收窄、下巴）
 *    + 有帽檐/帽墙/软顶的大檐帽与帽徽 + 宽肩胸像（肩章、翻领、领章、胸袋、纽扣），头肩比约 0.47。本地 +Z 为正面，底面 y=0 —— */
function bustCap(s = 1) {
  const g = [];
  const gs = (x, y, cx, cy, sx, sy) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((y - cy) ** 2) / (2 * sy * sy));
  // 胸像躯干：车削轮廓（平肩、胸部饱满），截面压扁为椭圆（深/宽 ≈ 0.5），肩宽约 1.28
  const tor = new THREE.LatheGeometry([[0, 0], [0.6, 0], [0.63, 0.18], [0.64, 0.42], [0.63, 0.56], [0.59, 0.65], [0.5, 0.71], [0.36, 0.755], [0.2, 0.78], [0, 0.79]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  { const tp = tor.attributes.position; for (let i = 0; i < tp.count; i++) { const z = tp.getZ(i), y = tp.getY(i); tp.setZ(i, z * (z > 0 ? 0.52 + 0.06 * Math.sin(Math.min(1, y / 0.6) * Math.PI) : 0.46)); } tor.computeVertexNormals(); }
  g.push(tor);
  // 颈 + 立领 / 翻领
  g.push(cyl(0.12, 0.14, 0.22, 0, 0.72, 0.01, 18));
  { const col = new THREE.CylinderGeometry(0.16, 0.19, 0.12, 24, 1, true, -Math.PI * 0.85, Math.PI * 1.7); col.translate(0, 0.8, 0.0); g.push(col); }
  for (const sd of [-1, 1]) {
    const lap = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(sd * 0.2, 0.06), new THREE.Vector2(sd * 0.17, 0.2), new THREE.Vector2(sd * 0.03, 0.17)]);
    const lg = new THREE.ExtrudeGeometry(lap, { depth: 0.03, bevelEnabled: false }); lg.rotateX(-0.45); lg.translate(0, 0.58, 0.285); g.push(lg);           // 翻领
    g.push(RB(sd * 0.12 - 0.04, sd * 0.12 + 0.04, 0.72, 0.78, 0.2, 0.26, 0.01, 1));                                                                   // 领章
    const ep = RB(-0.12, 0.12, 0, 0.03, -0.07, 0.07, 0.01, 1); ep.rotateZ(sd * -0.42); ep.translate(sd * 0.47, 0.705, 0.0); g.push(ep);       // 肩章
    g.push(RB(sd * 0.27 - 0.1, sd * 0.27 + 0.1, 0.4, 0.46, 0.3, 0.35, 0.012, 1), RB(sd * 0.27 - 0.09, sd * 0.27 + 0.09, 0.24, 0.4, 0.29, 0.325, 0.012, 1));   // 胸袋
  }
  for (const y of [0.2, 0.36, 0.52]) { const b = new THREE.SphereGeometry(0.02, 8, 6); b.translate(0, y, 0.36); g.push(b); }
  // 头部：宽 0.34 高 0.46 深 0.4（未含帽），面部按高斯位移
  const hd = new THREE.SphereGeometry(1, 48, 40), hp = hd.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    const f = Math.max(0, z);                                                // 正面权重
    let d = 0;
    d += 0.24 * gs(x, y, 0, -0.1, 0.09, 0.2) * f;                          // 鼻梁 / 鼻
    d += 0.08 * gs(x, y, 0, -0.3, 0.15, 0.06) * f;                         // 鼻底
    d += 0.1 * gs(x, y, 0, 0.22, 0.45, 0.07) * f;                          // 眉弓
    d -= 0.12 * (gs(x, y, -0.33, 0.08, 0.13, 0.08) + gs(x, y, 0.33, 0.08, 0.13, 0.08)) * f;   // 眼窝
    d += 0.09 * (gs(x, y, -0.46, -0.18, 0.15, 0.14) + gs(x, y, 0.46, -0.18, 0.15, 0.14)) * f; // 颧骨（笑意）
    d += 0.06 * gs(x, y, 0, -0.5, 0.22, 0.06) * f - 0.05 * gs(x, y, 0, -0.55, 0.2, 0.02) * f;  // 唇 + 唇缝
    d += 0.12 * gs(x, y, 0, -0.84, 0.22, 0.1) * f;                          // 下巴
    let r = 1 + d;
    const jaw = y < -0.1 ? 1 - 0.3 * Math.pow((-y - 0.1) / 0.9, 1.4) : 1;  // 下颌收窄
    x *= jaw; if (y < -0.3 && z < 0) z *= 0.85;                             // 后颈收
    hp.setXYZ(i, x * r * 0.2, y * r * 0.25, z * r * 0.225);
  }
  hd.computeVertexNormals(); hd.translate(0, 1.1, 0.03); g.push(hd);
  for (const sd of [-1, 1]) { const ear = new THREE.SphereGeometry(0.05, 10, 8); ear.scale(0.4, 1.2, 0.8); ear.translate(sd * 0.198, 1.08, 0.0); g.push(ear); }
  // 大檐帽：帽墙（略外撇）+ 软顶（前高后低）+ 帽檐（前下倾）+ 帽徽五角星
  { const band = new THREE.CylinderGeometry(0.225, 0.212, 0.1, 32, 1, true); band.scale(1, 1, 1.1); band.translate(0, 1.29, 0.03); g.push(band);
    const top = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2); const tq = top.attributes.position;
    for (let i = 0; i < tq.count; i++) { const x = tq.getX(i), y = tq.getY(i), z = tq.getZ(i); tq.setXYZ(i, x * 0.235, y * (0.11 + 0.06 * Math.max(0, z)), z * 0.26); }
    top.computeVertexNormals(); top.translate(0, 1.34, 0.03); g.push(top);
    const rim = new THREE.TorusGeometry(0.232, 0.02, 6, 32); rim.rotateX(Math.PI / 2); rim.scale(1, 1, 1.1); rim.translate(0, 1.34, 0.03); g.push(rim);
    const visor = new THREE.CylinderGeometry(0.22, 0.22, 0.018, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84); visor.scale(1, 1, 0.78); visor.translate(0, 0, 0.03); visor.rotateX(0.3); visor.translate(0, 1.245, 0.1); g.push(visor);
    const st = star5(0.035, 0.015, 0.012); st.translate(0, 1.3, 0.262); g.push(st); }
  const m = merge(g); m.scale(s, s, s); return m;
}

/* —— 雷锋雕像（L049–L053）—— */
function buildLeifeng2() {
  const [x, z] = MAP.markers['雷锋雕像'], id = 'lm.leifeng';
  registerPart({ id, parent: 'zone.garden', name: '雷锋雕像', category: '雕塑', basis: '实拍照片 L049–L053',
    desc: '依据：实拍照片 L049 L050 L051 L052 L053；尺寸推定。戴军帽的铜质胸像，立在约 2.6 m 高的黑色花岗岩方碑座上，碑正面竖排金色行书题字“向雷锋同志学习 毛泽东”；碑座位于抬高约 0.3 m 的铺装小广场上，前（东）侧有台阶；广场前方立红色立体字“辽宁省实验中学”与白色底座红字“1949—2023”；四周松树（L050 原站说明“松间，朝东北望雕像”；雕像朝东为推断：原站点位均在雕像东侧）。', craft: MATLIB.bronze.craft });
  const g = locGroup(x, z, Math.PI / 2);   // 本地 +Z = 世界 +X（东）
  const plaza = [RB(-5, 5, 0, 0.3, -5, 5.2, 0.04), RB(-4.6, 4.6, 0.3, 0.32, -4.6, 4.8, 0.01)];
  const steps = [RB(-5, 5, 0, 0.15, 5.2, 5.75, 0.03)];
  const ped = [RB(-1.15, 1.15, 0.3, 0.68, -0.95, 0.95, 0.03), RB(-0.82, 0.82, 0.68, 3.28, -0.62, 0.62, 0.03), RB(-0.9, 0.9, 3.28, 3.4, -0.7, 0.7, 0.02)];
  const bust = bustCap(1.2); bust.translate(0, 3.4, 0);
  const tN = [0, 1];  // 本地正面
  const t1 = textPlane('向雷锋', 0.36, 2.3, 0.625, tN, 1.75, { vertical: true, color: '#e3bf63', weight: 700, night: [0.05, 0.6], brush: 'BRUSH', stroke: 0.02 });
  const t2 = textPlane('同志学习', -0.04, 2.0, 0.625, tN, 2.2, { vertical: true, color: '#e3bf63', weight: 700, night: [0.05, 0.6], brush: 'BRUSH', stroke: 0.02 });
  const t3 = textPlane('毛泽东', -0.5, 1.45, 0.625, tN, 1.05, { vertical: true, color: '#e3bf63', weight: 600, night: [0.05, 0.6], brush: 'BRUSH', stroke: 0.015 });
  g.add(mesh(merge(plaza), M.granite), mesh(merge(steps), M.granite), mesh(merge(ped), M.blackGranite), mesh(bust, M.bronzePatina || (M.bronzePatina = mat('bronze', { color: 0x6a6448, roughness: 0.5, metalness: 0.75 }))), t1, t2, t3);
  reg(id + '.statue', id, '铜像、黑色花岗岩碑座与铺装平台', g, { desc: '铜铸胸像（v5 重塑：大檐军帽带帽檐与五角星帽徽，面部有眉弓/鼻/颧/唇/下巴起伏，宽肩胸像带肩章、翻领与领章、胸袋与纽扣，头肩比约 0.47；青铜绿褐色铜锈，L050 L052；高约 1.6 m）；黑色花岗岩方碑座高约 2.6 m（含底座约 3.1 m），正面竖排金色题字“向雷锋同志学习 毛泽东”（L050 L052）；抬高约 0.3 m 的花岗岩铺装平台，东侧台阶（L052）。', craft: MATLIB.blackGranite.craft, material: ['bronze', 'blackGranite', 'gold', 'granite'] });
  // 红色立体字 + 白色底座（v5，L052）：手写体红字高约 0.8 m，立在白色长条底座上，位于碑座正前方平台地面，字顶低于碑座题字；
  // 底座中央红色块内白字“1949—2023”，两侧红线
  const s = locGroup(x + 3.6, z + 0.9, Math.PI / 2, 0.3);
  const red = { color: '#d42a1f', key: 'redSign', weight: 900, emissive: 0x500000, night: [0, 0.6], metal: 0.15, brush: 'BRUSH', stroke: 0.035 };
  const letters = [];
  for (const dz of [0, -0.035, -0.07]) letters.push(textPlane('辽宁省实验中学', 0, 0.3 + 0.52, dz, [0, 1], 1.04, red));   // 画布含留白，字形高约 0.8 m
  const base = RB(-2.3, 2.3, 0, 0.3, -0.28, 0.12, 0.03);
  const block = RB(-0.62, 0.62, 0.02, 0.28, 0.1, 0.135, 0.01, 1);
  const date = textPlane('1949—2023', 0, 0.15, 0.137, [0, 1], 0.27, { color: '#ffffff', key: 'paint', weight: 700, emissive: 0, night: [0, 0.3], metal: 0 });
  const lines = [B(-2.15, -0.7, 0.135, 0.165, 0.12, 0.13), B(0.7, 2.15, 0.135, 0.165, 0.12, 0.13)];
  s.add(mesh(base, M.white), mesh(merge([block, ...lines]), M.redSign), date, ...letters);
  reg(id + '.sign', id, '红色立体字“辽宁省实验中学”与“1949—2023”底座', s, { basis: '实拍照片 L052', desc: '依据：实拍照片 L052；尺寸推定。碑座正前方平台地面上的白色长条底座（长约 4.6 m、高 0.3 m），其上立红色手写体立体字“辽宁省实验中学”（字高约 0.8 m，字顶低于碑座题字）；底座正面中央红色块内白字“1949—2023”，两侧红线。', craft: MATLIB.redSign.craft, material: ['redSign', 'coating', 'paint'] });
  // 雕像正前方小广场保持通透：路灯/长椅/垃圾桶挪到广场两侧（19-trees buildHedgesAndProps 读取）
  PROP_CLEAR.push({ c: [x, z], dir: [1, 0], front: [-1.5, 15], half: 6.5, side: 7.5 });
  SCULPT_SPOTS.push([x, 3.8, z]); PINE_SPOTS.push({ c: [x, z], r: 9, n: 8 }); NO_TREE.push({ c: [x + 2, z], r: 7 });
}

/* —— 车向忱雕像（L075 L076）：无喷泉 —— */
function buildChe2() {
  const [x, z] = MAP.markers['车向忱雕像'], id = 'lm.che';
  registerPart({ id, parent: 'zone.garden', name: '车向忱雕像', category: '雕塑', basis: '实拍照片 L075 L076',
    desc: '依据：实拍照片 L075 L076；尺寸推定。铜质胸像 + 黑色方碑座（碑面竖排金字“一代师表”），立在抬高的石材平台上，平台边一圈矮台阶；周边灌木绿篱与园路。更正：L075 中的“喷泉”实为工人用水管浇水，现场无喷泉水池，已删除。车向忱为学校创办人之一。雕像朝西为推断（原站点位在雕像西侧）。', craft: MATLIB.bronze.craft });
  const g = locGroup(x, z, -Math.PI / 2);   // 本地 +Z = 世界 −X（西）
  const plat = [arcSolid(0, 0, 0, 4.0, 0, Math.PI * 2, 0.2, 0.45, 48), arcSolid(0, 0, 0, 4.6, 0, Math.PI * 2, 0, 0.2, 48)];
  const ped = [RB(-1.0, 1.0, 0.45, 0.75, -0.85, 0.85, 0.03), RB(-0.72, 0.72, 0.75, 2.95, -0.58, 0.58, 0.03), RB(-0.78, 0.78, 2.95, 3.05, -0.64, 0.64, 0.02)];
  const bust = bust2(1.4); bust.translate(0, 3.05, 0);
  const t1 = textPlane('一代师表', 0.12, 1.95, 0.585, [0, 1], 1.45, { vertical: true, color: '#e3bf63', weight: 700, night: [0.05, 0.6] });
  const t2 = textPlane('车向忱先生', -0.38, 1.45, 0.585, [0, 1], 0.7, { vertical: true, color: '#d9b45a', weight: 500, night: [0.05, 0.5] });
  g.add(mesh(merge(plat), M.granite), mesh(merge(ped), M.blackGranite), mesh(bust, M.bronze), t1, t2);
  reg(id + '.statue', id, '铜像、黑色碑座与石材平台', g, { desc: '铜铸胸像（高约 1.7 m）；黑色花岗岩碑座约 2.3 m，碑面竖排金字“一代师表”（L076）；圆形石材平台高约 0.45 m，边缘一圈矮台阶（L075）。', craft: MATLIB.blackGranite.craft, material: ['bronze', 'blackGranite', 'gold', 'granite'] });
  const hed = [];
  for (let k = 0; k < 14; k++) { const a = Math.PI * 0.2 + k / 13 * Math.PI * 1.6;
    const r = 6.0, hx = Math.sin(a) * r, hz = Math.cos(a) * r, gg = RB(-0.9, 0.9, 0, 0.85, -0.4, 0.4, 0.15, 2); gg.rotateY(a); gg.translate(hx, 0, hz); hed.push(gg); }
  const h = locGroup(x, z, -Math.PI / 2); h.add(mesh(merge(hed), M.shrub));
  reg(id + '.hedge', id, '周边灌木绿篱', h, { desc: '平台背后与两侧的修剪绿篱（L075 L076），正面（西）留出园路入口。', craft: MATLIB.shrub.craft, material: ['shrub'] });
  SCULPT_SPOTS.push([x, 3.6, z]);
}

/* —— 青春时代（L068–L070）—— */
function buildYouth2() {
  const [x, z] = MAP.markers['青春时代'], id = 'lm.youth';
  registerPart({ id, parent: 'zone.garden', name: '青春时代（雕塑）', category: '雕塑', basis: '实拍照片 L068–L070',
    desc: '依据：实拍照片 L068 L069 L070；尺寸推定。红橙色钢板镂空齿轮时钟：外圈大齿轮环内排 1–12 立体数字，右下与左下另有大小辐条齿轮；钟面中央为奔跑人物剪影；立在黑色长条底座上，金色字牌“青春时代 YOUTH TIME”。位于主楼通往食堂的绿化小径旁（L070 原站说明）。', craft: MATLIB.orangeSteel.craft });
  const g = locGroup(x, z, Math.PI / 2);
  const cy = 1.68, d = 0.18, parts = [];
  const ring = gearRing(1.12, 0.9, 40, d, 0.11); ring.translate(0, cy, -d / 2); parts.push(ring);
  for (const [gx, gy, R, t, sp] of [[0.78, cy - 0.78, 0.4, 14, 6], [1.42, 0.62, 0.42, 14, 6], [-0.98, 0.62, 0.27, 10, 5], [1.75, 1.15, 0.2, 8, 0]]) { const gr = gearRing(R, R * 0.72, t, d, 0.08, sp); gr.translate(gx, gy, -d / 2); parts.push(gr); }
  // 中央奔跑人物
  const fs = new THREE.Shape(); const P = [[-0.1, 1.2], [0.12, 1.25], [0.3, 0.75], [0.75, 0.55], [0.7, 0.45], [0.25, 0.6], [0.2, 0.2], [0.55, -0.45], [0.95, -0.55], [0.92, -0.68], [0.45, -0.62], [0.05, 0.0], [-0.3, -0.35], [-0.7, -0.95], [-0.82, -0.88], [-0.48, -0.3], [-0.2, 0.3], [-0.55, 0.5], [-0.85, 0.32], [-0.9, 0.4], [-0.55, 0.68], [-0.15, 0.8]];
  P.forEach(([px, py], i) => i ? fs.lineTo(px * 0.72, py * 0.72) : fs.moveTo(px * 0.72, py * 0.72));
  const fig = new THREE.ExtrudeGeometry(fs, { depth: d, bevelEnabled: false }); fig.translate(-0.05, cy - 0.12, -d / 2); parts.push(fig, new THREE.SphereGeometry(0.15, 12, 10).translate(0.05, cy + 0.82, 0));
  // 支撑：齿环底部落在底座上
  parts.push(B(-0.06, 0.06, 0.36, cy - 0.9, -0.06, 0.06));
  // 1–12 数字（画布贴图，双面）
  const c = cnv(512, 512), cx = c.getContext('2d'); cx.clearRect(0, 0, 512, 512); cx.fillStyle = '#ffffff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `900 60px ${FONT}`;
  for (let k = 1; k <= 12; k++) { const a = Math.PI / 2 - k / 12 * Math.PI * 2; cx.fillText(String(k), 256 + Math.cos(a) * 172, 256 - Math.sin(a) * 172); }
  const nt = new THREE.CanvasTexture(c); nt.colorSpace = THREE.SRGBColorSpace;
  const numM = mat('orangeSteel', { color: 0xe8701c, map: nt, alphaTest: 0.5, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide });
  const nums = [];
  for (const zz of [d / 2 + 0.01, -d / 2 - 0.01]) { const pg = new THREE.PlaneGeometry(2.25, 2.25); pg.translate(0, cy, zz); nums.push(pg); }
  const base = [RB(-1.75, 1.95, 0, 0.36, -0.42, 0.42, 0.03)];
  const plate = textPlane('青春时代', 0, 0.19, 0.43, [0, 1], 0.26, { color: '#e2bf5e', weight: 800, night: [0.05, 0.5] });
  const plate2 = textPlane('YOUTH TIME', 0.95, 0.19, 0.43, [0, 1], 0.14, { color: '#e2bf5e', weight: 700, night: [0.05, 0.5] });
  g.add(mesh(merge(parts), M.orange), mesh(merge(nums), numM, { cast: false }), mesh(merge(base), M.blackGranite), plate, plate2);
  reg(id + '.sculpture', id, '齿轮时钟、数字与奔跑人物', g, { desc: '外圈 40 齿大齿环（外径约 2.4 m）+ 3 个辐条齿轮 + 1 个小齿轮；环内 1–12 数字；中央奔跑人物剪影；黑色底座（约 3.7 × 0.36 m）正面金字“青春时代 YOUTH TIME”（L069 L070）。', craft: MATLIB.orangeSteel.craft, material: ['orangeSteel', 'blackGranite', 'gold'] });
  SCULPT_SPOTS.push([x, 1.8, z]);
}

/* —— 爱因斯坦门（L037–L042）：小路穿过门洞，两侧二月兰/丁香/海棠 —— */
function buildEinstein2() {
  const [x, z] = MAP.markers['爱因斯坦门'], id = 'lm.einstein';
  const p22 = MAP.polys.path22, dx = p22[1][0] - p22[0][0], dz = p22[1][1] - p22[0][1], ry = Math.atan2(dx, dz);   // 本地 +Z 沿 path22（门洞通行方向）
  registerPart({ id, parent: 'zone.garden', name: '爱因斯坦门', category: '雕塑', basis: '实拍照片 L037–L042',
    desc: '依据：实拍照片 L037 L038（L039–L042 同场景）；尺寸推定。米黄色石板门框约 2.6 m 宽 × 3.2 m 高 × 0.35 m 厚，门洞为爱因斯坦侧脸剪影镂空（下缘开口落地，小路正好穿过）；一侧刻 E=mc²、β、GM/r 等公式，另一侧刻圆形符号与竖排小字；两侧紫色二月兰与丁香、海棠花丛（L037）。门洞通行方向取 path22 走向（marker 恰在 path22 上；原站点位 L037/L038 亦在 path22 上，镜头沿路拍门，推断）。', craft: '石材雕刻拼装，内衬钢骨架。' });
  const g = locGroup(x, z, ry);
  const W = 2.6, H = 3.2, T = 0.35;
  // v5：门洞 = 爱因斯坦侧脸剪影（脸朝本地 +X），连续贝塞尔轮廓：后肩 → 后颈 → 后脑 → 蓬松卷发 → 额头 → 眉弓 → 眼窝 → 鼻 → 胡须 → 唇 → 下巴 → 颈前 → 前胸落地
  const sh = new THREE.Shape(); sh.moveTo(-W / 2, 0); sh.lineTo(-0.78, 0);
  const C = [   // [cp1x, cp1y, cp2x, cp2y, x, y]
    [-0.78, 0.45, -0.52, 0.66, -0.46, 0.86],      // 后肩 → 后颈
    [-0.42, 1.08, -0.8, 1.28, -0.8, 1.72],        // 后脑
    [-0.98, 1.84, -1.06, 2.0, -0.96, 2.14],       // 卷发团 1
    [-1.08, 2.3, -1.02, 2.48, -0.86, 2.5],        // 卷发团 2
    [-0.88, 2.74, -0.7, 2.86, -0.5, 2.8],         // 卷发团 3
    [-0.42, 2.98, -0.24, 2.97, -0.12, 2.88],      // 头顶卷发
    [0.0, 3.0, 0.22, 2.94, 0.3, 2.8],             // 前额上方卷发
    [0.48, 2.84, 0.64, 2.7, 0.56, 2.54],          // 额前发梢
    [0.52, 2.44, 0.6, 2.3, 0.6, 2.2],             // 额头
    [0.62, 2.12, 0.69, 2.07, 0.66, 2.0],          // 眉弓
    [0.63, 1.96, 0.6, 1.95, 0.61, 1.9],           // 眼窝
    [0.67, 1.8, 0.8, 1.72, 0.84, 1.65],           // 鼻梁 → 鼻尖
    [0.82, 1.6, 0.72, 1.6, 0.66, 1.6],            // 鼻底
    [0.72, 1.58, 0.76, 1.53, 0.72, 1.49],         // 胡须
    [0.68, 1.46, 0.65, 1.45, 0.66, 1.42],         // 上唇
    [0.68, 1.39, 0.69, 1.37, 0.66, 1.34],         // 下唇
    [0.63, 1.3, 0.67, 1.22, 0.6, 1.18],           // 下巴
    [0.52, 1.12, 0.42, 1.1, 0.37, 1.04],          // 颌下
    [0.33, 0.94, 0.36, 0.84, 0.4, 0.76],          // 颈前
    [0.52, 0.5, 0.84, 0.32, 0.86, 0.0],           // 前胸落地
  ];
  for (const c of C) sh.bezierCurveTo(...c);
  sh.lineTo(W / 2, 0); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H); sh.lineTo(-W / 2, 0);
  // 米黄石板（带水渍色斑：自顶部流下的竖向暗纹 + 斑驳色块），正面 UV = 形状坐标
  const stC = cnv(512, 640), sx = stC.getContext('2d'); noiseFill(stC, [214, 204, 172], 14);
  for (let i = 0; i < 26; i++) { const gx = rr(0, 512), gy = rr(0, 640), r = rr(30, 120), gg = sx.createRadialGradient(gx, gy, 0, gx, gy, r); const d = rand() < 0.5; gg.addColorStop(0, d ? 'rgba(120,112,84,0.16)' : 'rgba(250,244,222,0.18)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = gg; sx.fillRect(0, 0, 512, 640); }
  for (let i = 0; i < 70; i++) { const x0 = rr(0, 512), len = rr(40, 320) * (rand() < 0.3 ? 1.8 : 1), w = rr(2, 14), gg = sx.createLinearGradient(0, 0, 0, len); gg.addColorStop(0, `rgba(70,72,56,${rr(0.12, 0.3).toFixed(2)})`); gg.addColorStop(1, 'rgba(70,72,56,0)'); sx.fillStyle = gg; sx.fillRect(x0, 0, w, len); }
  const stT = new THREE.CanvasTexture(stC); stT.colorSpace = THREE.SRGBColorSpace; stT.wrapS = stT.wrapT = THREE.RepeatWrapping; stT.repeat.set(1 / W, 1 / H); stT.offset.set(0.5, 0); stT.anisotropy = MAX_ANISO;
  const einStone = mat('beigeStone', { map: stT, roughness: 0.88, color: 0xffffff });
  const slab = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 }); slab.translate(0, 0, -T / 2);
  // 刻字贴图
  const engr = (lines, w, h, font) => { const c = cnv(w, h), cx = c.getContext('2d'); cx.clearRect(0, 0, w, h); cx.strokeStyle = cx.fillStyle = 'rgba(95,78,52,0.95)'; cx.lineWidth = 6; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    // 凹刻：先画右下亮边（刻槽下沿受光），再画左上暗边与槽底，形成内凹观感
    const pass = (dx, dy, col) => { cx.strokeStyle = cx.fillStyle = col; for (const [t, px, py, sz, rot] of lines) { cx.save(); cx.translate(px + dx, py + dy); cx.rotate(rot || 0); cx.font = `600 ${sz}px ${font || FONT}`; if (t === 'O') { cx.beginPath(); cx.arc(0, 0, sz / 2, 0, 7); cx.stroke(); cx.beginPath(); cx.arc(0, 0, sz / 4, 0, 7); cx.stroke(); } else cx.fillText(t, 0, 0); cx.restore(); } };
    pass(2.5, 2.5, 'rgba(250,244,226,0.9)'); pass(-1.5, -1.5, 'rgba(70,58,38,0.95)'); pass(0, 0, 'rgba(128,112,82,0.95)');
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return mat('beigeStone', { map: tx, transparent: true, alphaTest: 0.3, roughness: 0.9, depthWrite: false }); };
  const mR = engr([['E=mc²', 128, 70, 46, -0.35], ['β', 128, 170, 70], ['GM/r', 128, 270, 44, 0.3], ['Δρ', 120, 360, 46], ['ψ', 128, 440, 56], ['ν=c/λ', 128, 520, 36, -0.2]], 256, 600, 'serif');
  const mL = engr([['O', 70, 60, 56], ['O', 150, 60, 56], ['O', 110, 120, 44], ['爱', 110, 230, 40], ['因', 110, 280, 40], ['斯', 110, 330, 40], ['坦', 110, 380, 40]], 220, 460);
  const fs = [];
  const mkP = (m, w, h, px, py, side) => { const pg = new THREE.PlaneGeometry(w, h); if (side < 0) pg.rotateY(Math.PI); pg.translate(px, py, side * (T / 2 + 0.03)); const ms = mesh(pg, m, { cast: false }); ms.userData.noAO = true; return ms; };
  for (const sd of [1, -1]) g.add(mkP(mR, 0.42, 1.0, sd * 1.0, 2.3, sd), mkP(mL, 0.42, 0.88, -sd * 1.03, 2.35, sd));
  g.add(mesh(slab, einStone), mesh(RB(-1.45, 1.45, -0.05, 0.08, -0.3, 0.3, 0.02), M.beigeTrim));
  reg(id + '.gate', id, '石板门框与侧脸剪影门洞', g, { desc: '米黄石板门框约 2.6 × 3.2 × 0.35 m，门洞为爱因斯坦侧脸剪影镂空（v5：贝塞尔曲线连续轮廓——蓬松卷发、额头、眉弓、鼻、胡须、嘴唇、下巴、颈与前胸，脸朝门正面右侧），下缘开口落地；石板米黄带自上而下的水渍色斑；一侧凹刻 E=mc²、β、GM/r 等公式，另一侧凹刻圆形符号与竖排“爱因斯坦”（L037 L038 L039）。', craft: '石材雕刻拼装，内衬钢骨架。', material: ['beigeStone'] });
  // 小路 + 花境
  const pg = locGroup(x, z, ry, 0.045);
  const walk = RB(-0.7, 0.7, 0, 0.03, -9, 9, 0.01, 1);
  pg.add(mesh(walk, M.paver, { cast: false }));
  pg.add(flowerBed([[-4.2, -8, -0.85, -0.45], [0.85, -8, 4.2, -0.45], [-4.2, 0.45, -0.85, 8], [0.85, 0.45, 4.2, 8]], { colors: [0x9a8cd6, 0xa99ade, 0x8a7cc8, 0xb3a6e2, 0x9384d0], density: 22, white: 0.12 }));
  reg(id + '.flowers', id, '穿门小路与二月兰花境', pg, { basis: '实拍照片 L037 L038', desc: '依据：实拍照片 L037 L038；范围推定。一条约 1.4 m 宽的混凝土砖小路沿 path22 方向正好穿过门洞；两侧成片紫色二月兰，夹杂白/粉色花（丁香、海棠见“乔木”实例）；照片中周围树干刷白（未建模）。', craft: MATLIB.flowers.craft, material: ['flowers', 'paver'] });
  const L = (lx, lz) => [x + Math.sin(ry) * lz + Math.cos(ry) * lx, z + Math.cos(ry) * lz - Math.sin(ry) * lx];
  for (const [lx, lz, t] of [[-5, -4, 'lilac'], [5.2, 3, 'lilac'], [-5.5, 5, 'blossom'], [5.5, -6, 'blossom']]) { const [wx, wz] = L(lx, lz); GARDEN_TREES.push([t, wx, wz, 0.8]); }
  NO_TREE.push({ c: [x, z], r: 6 });
}

/* —— 老校门（重建，L079）—— */
function buildOldGate2() {
  const [x, z] = MAP.markers['老校门'], id = 'lm.oldgate';
  registerPart({ id, parent: 'zone.garden', name: '老校门（重建）', category: '雕塑', basis: '实拍照片 L079',
    desc: '依据：实拍照片 L079；尺寸推定。两根米白色石柱跨 path1 布置（位置据地图 marker）：柱顶为蓝绿色琉璃瓦小四坡顶（像小亭盖）+ 宝顶，柱身上部为方形回纹格窗，中部红五角星，下面一条红色竖带，带内白底竖排黑字“辽宁省实验中学”；柱间白色铁艺门（半开），门上红色菱形格图案。', craft: '砖砌/混凝土柱抹灰刷白；琉璃瓦小坡顶；铁艺门扇。' });
  const p1 = MAP.polys.path1; let gx = x; for (let i = 0; i < p1.length - 1; i++) { const a = p1[i], b = p1[i + 1]; if ((z - a[1]) * (z - b[1]) <= 0) gx = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); }
  const half = 3.5, wp = 0.62;   // 柱中心到路中线；柱半宽
  const white = [], glazed = [], latt = [], red = [], panel = [], iron = [], diam = [];
  const texts = [];
  for (const s of [-1, 1]) {
    const cx = gx + s * half;
    white.push(RB(cx - 0.8, cx + 0.8, 0, 0.85, z - 0.8, z + 0.8, 0.03), RB(cx - wp, cx + wp, 0.85, 3.85, z - wp, z + wp, 0.02), RB(cx - 0.72, cx + 0.72, 3.85, 4.0, z - 0.72, z + 0.72, 0.02));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) white.push(RB(cx + sx * (wp - 0.24), cx + sx * (wp + 0.04), 0.85, 3.85, z + sz * (wp - 0.24), z + sz * (wp + 0.04), 0.02));   // 角部壁柱
    // 琉璃瓦小四坡顶：檐板 + 四坡 + 宝顶
    glazed.push(RB(cx - 1.2, cx + 1.2, 4.2, 4.32, z - 1.2, z + 1.2, 0.02), RB(cx - 0.8, cx + 0.8, 4.0, 4.2, z - 0.8, z + 0.8, 0.02));
    for (const [bx, bz] of [[-0.55, 0.85], [0, 0.85], [0.55, 0.85], [-0.55, -0.85], [0, -0.85], [0.55, -0.85], [0.85, -0.55], [0.85, 0], [0.85, 0.55], [-0.85, -0.55], [-0.85, 0], [-0.85, 0.55]]) glazed.push(B(cx + bx - 0.09, cx + bx + 0.09, 4.0, 4.2, z + bz - 0.09, z + bz + 0.09));   // 斗栱状托块
    const roof = new THREE.ConeGeometry(1.68, 0.62, 4, 1); roof.rotateY(Math.PI / 4); roof.translate(cx, 4.32 + 0.31, z); glazed.push(roof);
    const fin = new THREE.OctahedronGeometry(0.16); fin.scale(1, 1.4, 1); glazed.push(cyl(0.04, 0.06, 0.2, cx, 4.85, z, 8), fin.translate(cx, 5.15, z));
    // 方形回纹格窗（四面）：本地面坐标（x 沿面、y 向上、z 外凸 0–0.05）→ 旋转到各面
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const S = 0.42, yc = 3.35, lg = [B(-S, S, yc + S - 0.05, yc + S, 0, 0.05), B(-S, S, yc - S, yc - S + 0.05, 0, 0.05), B(-S, -S + 0.05, yc - S, yc + S, 0, 0.05), B(S - 0.05, S, yc - S, yc + S, 0, 0.05),
        B(-0.17, 0.17, yc + 0.14, yc + 0.18, 0, 0.04), B(-0.17, 0.17, yc - 0.18, yc - 0.14, 0, 0.04), B(-0.17, -0.13, yc - 0.18, yc + 0.18, 0, 0.04), B(0.13, 0.17, yc - 0.18, yc + 0.18, 0, 0.04),
        B(-0.02, 0.02, yc - S, yc - 0.18, 0, 0.04), B(-0.02, 0.02, yc + 0.18, yc + S, 0, 0.04), B(-S, -0.17, yc - 0.02, yc + 0.02, 0, 0.04), B(0.17, S, yc - 0.02, yc + 0.02, 0, 0.04)];
      const q = merge(lg); q.rotateY(Math.atan2(nx, nz)); q.translate(cx + nx * wp, 0, z + nz * wp); latt.push(q);
    }
    // 红五角星 + 红色竖带 + 白底黑字（南北两面）
    for (const nz of [1, -1]) {
      const st = star5(0.21, 0.085, 0.04); if (nz < 0) st.rotateY(Math.PI); st.translate(cx, 2.62, z + nz * (wp + 0.045)); red.push(st);
      red.push(B(cx - 0.4, cx + 0.4, 0.85, 2.82, nz > 0 ? z + wp : z - wp - 0.025, nz > 0 ? z + wp + 0.025 : z - wp));
      for (let y = 1.0; y < 2.8; y += 0.2) panel.push(B(cx - 0.4, cx + 0.4, y - 0.012, y + 0.012, nz > 0 ? z + wp + 0.025 : z - wp - 0.03, nz > 0 ? z + wp + 0.03 : z - wp - 0.025));   // 红带砖缝白线
      panel.push(B(cx - 0.17, cx + 0.17, 0.9, 2.42, nz > 0 ? z + wp + 0.025 : z - wp - 0.04, nz > 0 ? z + wp + 0.04 : z - wp - 0.025));
      texts.push(textPlane('辽宁省实验中学', cx, 1.66, z + nz * (wp + 0.045), [0, nz], 1.5, { vertical: true, color: '#1b1b1b', key: 'blackGranite', weight: 600, emissive: 0, night: [0, 0], metal: 0, brush: 'BRUSH' }));
    }
  }
  // 白色铁艺门（两扇，向北半开），中部红色菱形格
  for (const s of [-1, 1]) {
    const hx = gx + s * (half - wp - 0.05), L = half - wp - 0.12, open = s * 1.0;
    const leaf = new THREE.Group(); leaf.position.set(hx, 0, z); leaf.rotation.y = open;
    const lg = [], dg = [];
    const tipG = []; for (let k = 0; k <= 13; k++) { const u = -s * (0.05 + k * (L - 0.1) / 13); lg.push(B(u - 0.018, u + 0.018, 0.12, 2.25, -0.018, 0.018)); tipG.push(new THREE.ConeGeometry(0.035, 0.16, 4).translate(u, 2.33, 0)); }
    for (const y of [0.12, 0.62, 1.55, 2.05]) lg.push(B(-s * L, 0, y, y + 0.05, -0.025, 0.025).translate(s * 0, 0, 0));
    lg.push(B(Math.min(0, -s * L), Math.max(0, -s * L), 0.12, 0.17, -0.025, 0.025));
    const dia = (uc, yc, r) => { const pts = [[uc - r, yc], [uc, yc + r], [uc + r, yc], [uc, yc - r], [uc - r, yc]]; for (let i = 0; i < 4; i++) dg.push(tube([pts[i][0], pts[i][1], 0.03], [pts[i + 1][0], pts[i + 1][1], 0.03], 0.025, 5)); };
    for (let k = 0; k < 3; k++) dia(-s * (0.45 + k * 0.36), 1.08, 0.3);          // 中部三连菱形（L079）
    for (let k = 0; k < 4; k++) dia(-s * (0.35 + k * 0.3), 0.36, 0.2);          // 底部小菱形带
    leaf.add(mesh(merge(lg), R2M.whiteIron), mesh(merge(dg), M.redSign), mesh(merge(tipG), M.redSign));
    iron.push(leaf);
  }
  const pil = grp(mesh(merge(white), M.white), mesh(merge(glazed), R2M.glazed), mesh(merge(latt), R2M.lattice), mesh(merge(red), M.redSign), mesh(merge(panel), M.white), ...texts);
  reg(id + '.pillars', id, '石柱、琉璃瓦小坡顶、回纹格窗与竖向校名', pil, { desc: '米白色方柱（约 1.25 m 见方、高约 5.3 m 含顶，四角壁柱线脚）；柱顶蓝绿色琉璃瓦小四坡顶 + 宝顶；上部四面方形回纹格窗（蓝绿色）；中部红五角星；下部宽红色竖带（带白色砖缝线）内白底竖排黑字“辽宁省实验中学”（L079）。', craft: MATLIB.glazedTile.craft, material: ['coating', 'glazedTile', 'redSign', 'blackGranite'] });
  reg(id + '.gate', id, '白色铁艺门（红色菱形格）', grp(...iron), { desc: '两扇白色铁艺栅栏门，顶部红色矛尖，中部三连红色菱形、底部一排小菱形；半开（L079）。', craft: MATLIB.ironRail.craft, material: ['ironRail', 'redSign'] });
  NO_TREE.push({ c: [gx, z], r: 6 });
}

/* —— 学子广场举钥匙石雕（L077 L078，新增）—— */
function buildKeyStatue() {
  const [x, z] = MW(383, 752), id = 'lm.square.key';
  const g = locGroup(x, z, 0);   // 面向南（+Z，推断）
  const st = [];
  st.push(RB(-0.95, 0.95, 0, 0.9, -0.8, 0.8, 0.12, 2), RB(-0.75, 0.75, 0.9, 1.15, -0.65, 0.65, 0.1, 2));    // 粗石基座
  // 人物（约 3.2 m）：两腿、长袍下摆、躯干、头、双臂高举
  const robe = new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.55, 0.5], [0.45, 1.1], [0.42, 1.45], [0.5, 1.75], [0.36, 1.95], [0.15, 2.02], [0, 2.02]].map(([a, b]) => new THREE.Vector2(a, b)), 16); robe.scale(1, 1, 0.7); robe.translate(0, 1.15, 0); st.push(robe);
  st.push(cyl(0.1, 0.12, 0.22, 0, 3.12, 0, 10));
  const head = new THREE.SphereGeometry(0.21, 16, 12); head.scale(0.9, 1.1, 0.95); head.translate(0, 3.48, 0.02); st.push(head);
  for (const s of [-1, 1]) {   // 上臂斜上 → 前臂竖直，手托钥匙
    st.push(tube([s * 0.42, 2.95, 0], [s * 0.62, 3.75, 0.05], 0.12, 8), tube([s * 0.62, 3.75, 0.05], [s * 0.55, 4.45, 0.05], 0.1, 8), new THREE.SphereGeometry(0.13, 10, 8).translate(s * 0.55, 4.5, 0.05));
  }
  const key = [tube([-1.15, 4.62, 0.05], [1.05, 4.62, 0.05], 0.1, 12)];
  const bow = new THREE.CylinderGeometry(0.32, 0.32, 0.16, 6); bow.rotateZ(Math.PI / 2); bow.rotateX(Math.PI / 2); bow.translate(-1.35, 4.62, 0.05); key.push(bow);
  key.push(B(0.75, 0.88, 4.3, 4.62, -0.03, 0.13), B(0.9, 1.05, 4.36, 4.62, -0.03, 0.13), cyl(0.12, 0.12, 0.2, 1.1, 4.52, 0.05, 10).rotateZ(0));
  g.add(mesh(merge(st), R2M.sandstone), mesh(merge(key), M.gold));
  reg(id, 'lm.square', '举钥匙石雕（学子广场）', g, { basis: '实拍照片 L077 L078', desc: '依据：实拍照片 L077 L078；尺寸推定（总高约 5 m，人物约 3.4 m）。米黄色石雕立像，人物双手把一把金色大钥匙高举过头；立在粗石基座上，位置约地图 (383,752)（学子广场中心附近），朝向推断为南。', craft: '石材圆雕（砂岩/花岗岩），钥匙为铸铜贴金/金色氟碳漆。', material: ['beigeStone', 'gold'] });
  SCULPT_SPOTS.push([x, 3, z]); NO_TREE.push({ c: [x, z], r: 4 });
}

/* —— 红门长廊“命运之门”（L084 L085，新增）—— */
const REDGATE = {};
function buildRedGates() {
  const id = 'lm.redgate', [ax, az] = MW(552, 737), [bx, bz] = MW(563, 736);
  const ang = Math.atan2(bz - az, bx - ax), ux = Math.cos(ang), uz = Math.sin(ang);
  const x0 = ax - ux * 0.5, z0 = az - uz * 0.5, n = 7, sp = 1.25, L = (n - 1) * sp;
  registerPart({ id, parent: 'zone.garden', name: '红门长廊“命运之门”', category: '小品', basis: '实拍照片 L084 L085',
    desc: `依据：实拍照片 L084 L085 + 原站点位（地图约 (552,737)–(563,736)）；尺寸推定。一条东西向木栈步道上等距排列 ${n} 个红色方形门框（净宽约 2.1 m、高约 2.7 m，间距约 ${sp} m），门框之间无顶，从一端看去形成“隧道”；步道两侧紫色花带（L085）。L085 背景可见科技楼青绿色玻璃幕墙，故步道东西走向（推断）。`, craft: '方钢管焊接门框，红色氟碳漆；底部预埋件锚固；木塑栈道。' });
  const g = locGroup(x0, z0, Math.PI / 2 - ang);   // 本地 +Z 沿步道
  const fr = [];
  for (let i = 0; i < n; i++) { const zz = i * sp; fr.push(B(-1.2, -1.04, 0, 2.85, zz - 0.11, zz + 0.11), B(1.04, 1.2, 0, 2.85, zz - 0.11, zz + 0.11), B(-1.2, 1.2, 2.7, 2.85, zz - 0.11, zz + 0.11)); }
  const deck = [RB(-1.35, 1.35, 0, 0.1, -1.6, L + 1.6, 0.02, 1)];
  for (let s = -1.5; s < L + 1.6; s += 0.3) deck.push(B(-1.33, 1.33, 0.1, 0.112, s, s + 0.012));
  g.add(mesh(merge(fr), R2M.redGate), mesh(merge(deck), M.wood), flowerBed([[-2.6, -1.4, -1.45, L + 1.4], [1.45, -1.4, 2.6, L + 1.4]], { density: 10 }));
  reg(id + '.frames', id, `${n} 个红色方形门框与木栈道`, g, { desc: `${n} 个红色方钢门框（截面约 0.16 × 0.22 m）等距排列，门框间无顶；木栈步道宽约 2.7 m；两侧紫色花带（L084 L085）。`, craft: '方钢管焊接，红色氟碳漆；木塑栈道。', material: ['redLacquer', 'wood', 'flowers'] });
  const ex = x0 + ux * L, ez = z0 + uz * L;
  Object.assign(REDGATE, { pos: [x0 - ux * 3.2, 1.6, z0 - uz * 3.2], target: [ex + ux * 4, 1.5, ez + uz * 4] });
  NO_TREE.push({ c: [(x0 + ex) / 2, (z0 + ez) / 2], r: 6 });
}

/* —— “放心”刻石（L082，新增）—— */
function buildFangxin() {
  const [x, z] = MW(392, 674), id = 'lm.fangxin', ry = -Math.PI / 2 + 0.35;   // 刻字面朝西偏北（推断：面向 path0 入口方向）
  const g = locGroup(x, z, ry);
  const rg = rockVariant(2).clone(); rg.scale(1.3, 2.9, 1.25); rg.translate(0, 0.45, 0);
  const red = { color: '#d8231b', key: 'redSign', weight: 900, emissive: 0x400000, night: [0, 0.3], metal: 0.1, brush: 'KAI', stroke: 0.02 };
  const t1 = textPlane('心怀祖国', 0, 1.6, 1.2, [0, 1], 0.62, red), t2 = textPlane('放眼世界', 0, 0.95, 1.2, [0, 1], 0.62, red);
  g.add(mesh(rg, R2M.tanRock), t1, t2);
  registerPart({ id, parent: 'zone.garden', name: '“放心”刻石（心怀祖国 放眼世界）', category: '小品', basis: '实拍照片 L082', object: g,
    desc: '依据：实拍照片 L082 + 原站点位（约地图 (392,674)）；尺寸推定（约 3.6 × 2.4 × 2.2 m）。一块大型黄褐色景石，正面刻红字“心怀祖国 放眼世界”（“放”“心”二字合称“放心”）。原站称在“校园入口处”；刻字面朝向推断为西偏北（面向 path0 入口方向）。', craft: '整石吊装就位，阴刻填红漆。', material: ['rock', 'redSign'] });
  NO_TREE.push({ c: [x, z], r: 4 });
}

/* —— 兔子灯（L083，新增）—— */
function buildRabbits() {
  const [x, z] = MW(408, 713), id = 'lm.rabbits';
  const rab = (s) => { const g = []; const body = new THREE.SphereGeometry(0.3, 18, 12); body.scale(0.9, 0.85, 1.25); body.translate(0, 0.27, -0.05); g.push(body);
    const head = new THREE.SphereGeometry(0.17, 16, 12); head.scale(0.95, 1.05, 1.1); head.translate(0, 0.6, 0.22); g.push(head);
    for (const sd of [-1, 1]) { const e = new THREE.SphereGeometry(0.06, 10, 8); e.scale(1, 4.3, 0.55); e.rotateZ(sd * 0.12); e.translate(sd * 0.065, 0.98, 0.18); g.push(e); }
    const m = merge(g); m.scale(s, s, s); return m; };
  const gs = [];
  for (const [dx, dz, s, r] of [[-0.9, 0.3, 0.85, 0.6], [0.4, -0.2, 1.05, -0.3], [0.9, 0.5, 1.2, -0.5]]) { const g = rab(s); g.rotateY(r); g.translate(x + dx, 0, z + dz); gs.push(g); addGlow(x + dx, 0.45 * s, z + dz, 1.2); }
  registerPart({ id, parent: 'zone.garden', name: '兔子灯（3 只）', category: '小品', basis: '实拍照片 L083', object: mesh(merge(gs), R2M.rabbit),
    desc: '依据：实拍照片 L083 + 原站点位（约地图 (408,713) 草坪）；尺寸推定（高约 0.75–1.1 m）。三只白色兔子造型草坪地灯，夜间内部发光。', craft: 'PE 滚塑灯罩 + 内置 LED 光源，低压供电。', material: ['led'] });
  NO_TREE.push({ c: [x, z], r: 3 });
}

function buildRound2Sculptures() {
  r2Materials();
  buildLeifeng2(); buildChe2(); buildYouth2(); buildEinstein2(); buildOldGate2(); buildRedGates(); buildFangxin(); buildRabbits();
}
