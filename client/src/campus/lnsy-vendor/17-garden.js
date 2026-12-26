/* ============================ 明心亭园林（按实拍照片 L001–L011 重做） ============================
 * 局部坐标：以明心亭中心（地图 (402,613)）为原点，x 沿地图东、z 沿地图南，单位 m；整组再按地图→世界旋转放置。
 * 依据：实拍照片（L001 L002 L004–L011）+ 原站地图点位；尺寸为推定。
 */
const GARDEN_TREES = [];
const REFLECTORS = [];
const G_WATER_REFL = {};   // [type, worldX, worldZ, scale]
const NO_FILL = [];        // 禁止随机植树的世界坐标多边形
const MX = { ax: 402, ay: 613 };
function gL(mx, my) { return [(mx - MX.ax) * MAP.info.scale, (my - MX.ay) * MAP.info.scale]; }
function gW(lx, lz) { return MW(MX.ax + lx / MAP.info.scale, MX.ay + lz / MAP.info.scale); }

/* —— 程序化纹理 —— */
function gardenTextures() {
  if (TEX.lanting) return;
  // 《兰亭集序》碑刻（白底黑字，竖排右起）
  {
    const W2 = 2048, H2 = 640, c = cnv(W2, H2), x = c.getContext('2d');
    x.fillStyle = '#f3f1ea'; x.fillRect(0, 0, W2, H2);
    x.strokeStyle = 'rgba(120,120,120,0.35)'; x.lineWidth = 2; for (const yy of [H2 / 3, 2 * H2 / 3]) { x.beginPath(); x.moveTo(0, yy); x.lineTo(W2, yy); x.stroke(); }
    const text = '蘭亭序永和九年歲在癸丑暮春之初會于會稽山陰之蘭亭脩禊事也群賢畢至少長咸集此地有崇山峻領茂林脩竹又有清流激湍暎帶左右引以為流觴曲水列坐其次雖無絲竹管弦之盛一觴一詠亦足以暢敘幽情是日也天朗氣清惠風和暢仰觀宇宙之大俯察品類之盛所以遊目騁懷足以極視聽之娛信可樂也夫人之相與俯仰一世或取諸懷抱悟言一室之内或因寄所託放浪形骸之外雖趣舍萬殊靜躁不同當其欣於所遇蹔得於己快然自足不知老之將至及其所之既惓情隨事遷感慨係之矣向之所欣俯仰之閒以為陳跡猶不能不以之興懷況脩短隨化終期於盡古人云死生亦大矣豈不痛哉每攬昔人興感之由若合一契未嘗不臨文嗟悼不能喻之於懷固知一死生為虛誕齊彭殤為妄作後之視今亦猶今之視昔悲夫故列敘時人錄其所述雖世殊事異所以興懷其致一也後之攬者亦將有感於斯文';
    const cols = 28, rows = 12, cw = (W2 - 120) / cols, ch = (H2 - 60) / rows, jit = [];
    for (let i = 0; i < cols * rows; i++) jit.push([0.78 + rand() * 0.12, rr(-3, 3)]);
    const draw = (fam) => {   // v5：书法楷书字体（Ma Shan Zheng）就绪后重绘
      x.fillStyle = '#f3f1ea'; x.fillRect(0, 0, W2, H2);
      x.strokeStyle = 'rgba(120,120,120,0.35)'; x.lineWidth = 2; for (const yy of [H2 / 3, 2 * H2 / 3]) { x.beginPath(); x.moveTo(0, yy); x.lineTo(W2, yy); x.stroke(); }
      x.fillStyle = '#151515'; x.textAlign = 'center'; x.textBaseline = 'middle';
      let k = 0;
      for (let ci = 0; ci < cols && k < text.length; ci++) for (let ri = 0; ri < rows && k < text.length; ri++) {
        const ch0 = text[k], [js, jx] = jit[k++]; x.font = `${ri === 0 && ci === 0 ? 700 : 400} ${ch * js}px ${fam}`;
        x.fillText(ch0, W2 - 60 - cw * (ci + 0.5) + jx, 30 + ch * (ri + 0.5));
      }
      x.fillStyle = 'rgba(190,30,30,0.85)'; for (const [sx, sy, s] of [[W2 - 90, 70, 40], [W2 - 420, 360, 52], [140, 120, 46], [520, 470, 36]]) { x.fillRect(sx, sy, s, s); x.fillStyle = 'rgba(250,240,235,0.7)'; x.fillRect(sx + 6, sy + 6, s - 12, s - 12); x.fillStyle = 'rgba(190,30,30,0.85)'; x.fillRect(sx + 10, sy + 10, s - 20, s - 20); }
    };
    draw(KAI.split(',').slice(1).join(','));
    c.redraw = draw;
    TEX.lanting = new THREE.CanvasTexture(c); TEX.lanting.colorSpace = THREE.SRGBColorSpace; TEX.lanting.anisotropy = MAX_ANISO;
    brushCanvasJob(c, text.slice(0, cols * rows), '"Ma Shan Zheng"', [TEX.lanting]);
  }
  // 白墙人物剪影浮雕（L007：黑色人物剪影）
  {
    const c = cnv(256, 512), x = c.getContext('2d'); x.clearRect(0, 0, 256, 512); x.fillStyle = '#16181b';
    const fig = (ox, s, flip) => { x.save(); x.translate(ox, 0); if (flip) { x.scale(-1, 1); } x.beginPath(); x.ellipse(0, 110 * s, 30 * s, 36 * s, 0, 0, 7); x.fill();
      x.beginPath(); x.moveTo(-40 * s, 160 * s); x.quadraticCurveTo(-70 * s, 260 * s, -55 * s, 470 * s); x.lineTo(60 * s, 470 * s); x.quadraticCurveTo(75 * s, 280 * s, 45 * s, 160 * s); x.quadraticCurveTo(0, 140 * s, -40 * s, 160 * s); x.fill();
      x.beginPath(); x.moveTo(40 * s, 190 * s); x.quadraticCurveTo(110 * s, 230 * s, 95 * s, 300 * s); x.lineTo(80 * s, 300 * s); x.quadraticCurveTo(85 * s, 240 * s, 35 * s, 220 * s); x.fill(); x.restore(); };
    fig(120, 1.05, false);
    TEX.figure = new THREE.CanvasTexture(c); TEX.figure.colorSpace = THREE.SRGBColorSpace;
  }
  // 跌水（白色水丝）
  {
    const c = cnv(64, 256), x = c.getContext('2d'); x.clearRect(0, 0, 64, 256);
    for (let i = 0; i < 40; i++) { const px = rr(4, 60); x.strokeStyle = `rgba(235,245,250,${rr(0.25, 0.8)})`; x.lineWidth = rr(1, 3); x.beginPath(); x.moveTo(px, 0); x.lineTo(px + rr(-4, 4), 256); x.stroke(); }
    TEX.fall = new THREE.CanvasTexture(c); TEX.fall.wrapS = TEX.fall.wrapT = THREE.RepeatWrapping;
  }
  // 葡萄藤叶
  {
    const S = 256, c = cnv(S), x = c.getContext('2d'); x.clearRect(0, 0, S, S);
    for (let i = 0; i < 1600; i++) { const px = rand() * S, py = rand() * S, r = rr(3, 7), k = rand(); x.fillStyle = k < 0.6 ? `rgb(${80 + rr(0, 40)},${120 + rr(0, 40)},${40})` : `rgb(${170 + rr(0, 40)},${150 + rr(0, 40)},${50})`;
      drawWrapped(x, S, px, py, r, (a, b) => { x.beginPath(); x.ellipse(a, b, r, r * 0.8, rr(0, 3), 0, 7); x.fill(); }); }
    TEX.vine = tex(c, { tile: 2 });
  }
}
function gardenMaterials() {
  if (M.gWater) return;
  M.gWater = mat('water', { color: 0x16231f, normalMap: TEX.waterN, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.05, metalness: 0.35, envMapIntensity: 0.9 });
  M.gRock = mat('rock', { color: 0xe6e0d4, vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.55 });
  M.gWhite = mat('coating', { color: 0xf1efe9, roughness: 0.92 });
  M.gWallGray = mat('coating', { color: 0xcfd0cd, roughness: 0.92 });
  M.gRed = mat('redLacquer', { color: 0x9e2a1d, roughness: 0.5 });
  M.gRedDark = mat('redLacquer', { color: 0x6e2016, roughness: 0.55 });
  M.gTileDark = mat('grayTile', { color: 0x4d5257, roughness: 0.7 });
  M.gTile = mat('grayTile', { map: TEX.tileRoof, normalMap: TEX.tileRoofN, color: 0xb9bec3, roughness: 0.72, side: THREE.DoubleSide });
  M.gLanting = mat('blackGranite', { map: TEX.lanting, roughness: 0.4 });
  M.gFigure = mat('blackGranite', { map: TEX.figure, alphaTest: 0.5, roughness: 0.35, side: THREE.DoubleSide });
  M.gFall = mat('water', { map: TEX.fall, transparent: true, depthWrite: false, opacity: 0.9, roughness: 0.1, emissive: 0x334044, side: THREE.DoubleSide });
  M.gVine = mat('ivy', { map: TEX.vine, alphaTest: 0.4, roughness: 0.85, side: THREE.DoubleSide });
  M.gBrick = mat('paver', { map: TEX.paver, normalMap: TEX.paverN, color: 0x9aa3a8, roughness: 0.9 });
  M.gStrip = nightEmissive(mat('led', { color: 0xf3e6cc, emissive: 0xffc982, roughness: 0.4 }), 0, 2.4);
  M.gLantern = nightEmissive(mat('redSign', { color: 0xc2382a, emissive: 0xff7a3a, roughness: 0.6 }), 0.05, 2.2);
  M.gArch = mat('steelPaint', { color: 0x2a2d31, roughness: 0.45, metalness: 0.6 });
}

/* —— 山石：细分二十面体 → 倒圆方体（超椭球）→ 低频平滑噪声位移 → 底部压平；顶点色：暖灰/黄褐 + 深色缝隙 + 苔藓 ——
 * 依据：实拍照片 L007 L008 L009（块石圆润厚重、黄褐/暖灰、石缝深色、局部苔痕，底部埋入水和土）。 */
const _rockVariants = [];
function vnoise3(x, y, z, seed) {   // 三线性插值值噪声（平滑，低频）
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf), h = (a, b, c) => hash3(xi + a + seed, yi + b, zi + c);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
function rockVariant(i) {
  if (_rockVariants[i]) return _rockVariants[i];
  let g = new THREE.IcosahedronGeometry(1, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, col = [], seed = i * 37.1 + 11;
  const sx = [1.25, 1.0, 1.4, 1.1, 1.2, 0.95][i % 6], sy = [0.62, 0.75, 0.55, 0.7, 0.66, 0.8][i % 6], sz = [0.95, 1.05, 0.85, 1.15, 0.9, 1.0][i % 6];
  const pal = [[0xa89a80, 0x8e826d], [0x9d9585, 0x857d70], [0xb09d7c, 0x93806a], [0x968f82, 0x7e776c], [0xa69476, 0x8a7a63], [0x9f9a8e, 0x87816f]][i % 6].map(c => new THREE.Color(c));
  const moss = new THREE.Color(0x5e6a3e), crack = new THREE.Color(0x3d3830), ne = 4.2, nv = new THREE.Vector3();
  const disp = [];
  for (let k = 0; k < p.count; k++) {
    nv.set(p.getX(k), p.getY(k), p.getZ(k)).normalize();
    // 倒圆方体：|x|^n+|y|^n+|z|^n = 1（n≈4，块体厚重、棱角倒圆）
    const r = 1 / Math.pow(Math.pow(Math.abs(nv.x), ne) + Math.pow(Math.abs(nv.y), ne) + Math.pow(Math.abs(nv.z), ne), 1 / ne);
    const n1 = vnoise3(nv.x * 1.3 + 5, nv.y * 1.3, nv.z * 1.3, seed) - 0.5, n2 = vnoise3(nv.x * 3.1, nv.y * 3.1 + 7, nv.z * 3.1, seed + 3) - 0.5;
    const d = r * (1 + n1 * 0.3 + n2 * 0.11);
    let x = nv.x * d * sx, y = nv.y * d * sy, z = nv.z * d * sz;
    if (y < -0.28) y = -0.28 + (y + 0.28) * 0.12;
    p.setXYZ(k, x, y, z); disp.push(n2);
  }
  g.computeVertexNormals();
  const nr = g.attributes.normal;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    const t = vnoise3(x * 2.2, y * 2.2, z * 2.2 + 3, seed + 9), c = pal[0].clone().lerp(pal[1], t);
    const cr = Math.max(0, -disp[k] - 0.12) * 4.0;                 // 凹处 → 深色缝隙
    c.lerp(crack, Math.min(0.75, cr));
    const up = nr.getY(k), mv = vnoise3(x * 3.5 + 9, y * 3.5, z * 3.5, seed + 21);
    if (up > 0.35 && mv > 0.58) c.lerp(moss, Math.min(0.55, (mv - 0.58) * 2.4 * up));   // 顶面苔藓
    if (y < -0.18) c.multiplyScalar(0.72);                         // 近地/近水处潮湿发暗
    const sh = 0.86 + 0.12 * hash3(x * 13 + seed, y * 13, z * 13);
    col.push(c.r * sh, c.g * sh, c.b * sh);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  _rockVariants[i] = g; return g;
}
function rocksMesh(list) {   // list: [x, y, z, ry, sx, sy, sz]；整体下沉约 30 % 高度，半埋入水/土
  const byV = [[], [], [], [], [], []];
  list.forEach((r, i) => byV[i % 6].push(TRS(r[0], r[1] - r[5] * 0.12, r[2], r[3], [r[4], r[5], r[6]], rr(-0.1, 0.1), rr(-0.1, 0.1))));
  const g = new THREE.Group(); byV.forEach((ms, i) => { if (ms.length) g.add(instanced(rockVariant(i), M.gRock, ms)); }); return g;
}

/* —— 六角攒尖屋面（方→六角映射 + 角部起翘），返回 {top, under, eaveRing(θ→点)} —— */
function hexR(theta, R) { const a = R * Math.cos(Math.PI / 6); const t = ((theta + Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6; return a / Math.cos(t); }
function cornerF(theta) { return Math.pow((1 + Math.cos(6 * (theta - Math.PI / 6))) / 2, 6); }
function hexRoof(Rb, Rt, yb, yt, lift, { segs = 72, rings = 10, thick = 0.14, flare = 0.1, tipOut = 0.45, tipUp = 0.38 } = {}) {
  const P = (i, j, off = 0) => {
    const th = i / segs * Math.PI * 2, t = j / rings, cf = cornerF(th);
    const r = hexR(th, Rb + (Rt - Rb) * t) * (1 + flare * cf * (1 - t) ** 2);
    const y = yb + (yt - yb) * Math.pow(t, 1.7) + lift * cf * Math.pow(1 - t, 3) - off;
    return [Math.cos(th) * r, y, Math.sin(th) * r];
  };
  const build = (off, flip) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= segs; i++) { const q = P(i % segs, j, off); pos.push(...q); uv.push(i / segs * Math.PI * 2 * (Rb + Rt) / 2, j / rings * Math.hypot(Rb - Rt, yt - yb)); }
    for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + 1, c = a + segs + 1, d = c + 1; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const top = build(0, false);
  // 校正朝向：法线应朝上
  if (top.attributes.normal.getY(Math.floor(top.attributes.normal.count / 2)) < 0) { const ix = top.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } top.computeVertexNormals(); }
  const under = build(thick, true);
  if (under.attributes.normal.getY(Math.floor(under.attributes.normal.count / 2)) > 0) { const ix = under.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } under.computeVertexNormals(); }
  // 檐口封板 + 滴水 + 戗脊
  const fascia = [], drips = [], ridges = [];
  for (let i = 0; i < segs; i++) { const a = P(i, 0), b = P(i + 1, 0), a2 = P(i, 0, thick), b2 = P(i + 1, 0, thick); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...b2, ...a2], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); fascia.push(g); }
  const per = Math.round(2 * Math.PI * Rb / 0.24);
  for (let k = 0; k < per; k++) { const th = k / per * Math.PI * 2, i = th / (Math.PI * 2) * segs, i0 = Math.floor(i), f = i - i0, a = P(i0, 0), b = P(i0 + 1, 0);
    const x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f), z = lerp(a[2], b[2], f); const d = boxGeo(0.13, 0.11, 0.035); d.rotateY(th + Math.PI / 2); d.translate(x * 1.008, y - 0.07, z * 1.008); drips.push(d); }
  for (let v = 0; v < 6; v++) { const th = Math.PI / 6 + v * Math.PI / 3, i = th / (Math.PI * 2) * segs; const pts = []; for (let j = 0; j <= rings; j++) { const q = P(Math.round(i), j); pts.push(new THREE.Vector3(q[0], q[1] + 0.07, q[2])); }
    const tip = pts[0].clone(), dir = new THREE.Vector3(Math.cos(th), 0, Math.sin(th)); pts.unshift(tip.clone().add(dir.clone().multiplyScalar(tipOut)).add(new THREE.Vector3(0, tipUp, 0)));
    ridges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.075, 6)); }
  return { top, under, fascia: merge(fascia), drips: merge(drips), ridges: merge(ridges), P };
}

function buildGarden() {
  gardenTextures(); gardenMaterials();
  const S = MAP.info.scale, id = 'lm.garden';
  const root = new THREE.Group(); const [ox, oz] = MW(MX.ax, MX.ay); root.position.set(ox, 0, oz); root.rotation.y = -MAP.info.angleDeg * Math.PI / 180;
  const BASIS_G = BASIS.PHOTO;
  registerPart({ id, parent: 'zone.garden', name: '明心亭园林', category: '园林', basis: BASIS_G, object: root,
    view: { pos: [0, 0, 0], target: [0, 0, 0] },
    desc: '依据：实拍照片（L001 L002 L004–L011）+ 原站地图点位；具体尺寸为推定。园子位于 path13（西）、path5（东）、path23（北）、path0（南）围合地块：西侧南北向单面空廊（白墙），廊东紧贴曲折溪流，在亭西放宽成小池；东西向红漆木拱桥连接长廊与六角重檐明心亭；亭西南为假山跌水；亭东为独立的兰亭序白墙。', craft: '传统木构 + 园林叠石理水。' });

  /* ———— 1 长廊 ———— */
  const cl = [[381, 568], [381, 600], [382.5, 604.5], [382.5, 645]].map(([a, b]) => gL(a, b));
  const W_ = 2.6, open = 1.3;   // 廊宽，中心线到柱列
  const G = { wbench: [], seat: [], base: [], floor: [], wall: [], col: [], colBase: [], beam: [], lattice: [], bench: [], roof: [], ridgeCap: [], purlin: [], strip: [], vine: [], figure: [], lwin: [] };
  const tileRidgeM = [], dripM = [];
  const corrSeg = (a, b, si, nSeg) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), u = [dx / len, dz / len];
    const wd = [-u[1], u[0]];                         // 指向西（墙侧）
    const o = [a[0] - wd[0] * open, a[1] - wd[1] * open];   // 柱列线（东）起点
    const Mx = new THREE.Matrix4().makeBasis(new THREE.Vector3(u[0], 0, u[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(wd[0], 0, wd[1])).setPosition(o[0], 0, o[1]);
    const add = (arr, g) => { g.applyMatrix4(Mx); arr.push(g); };
    const ext0 = si === 0 ? 0 : -0.15, ext1 = si === nSeg - 1 ? 0 : 0.15;
    add(G.base, RB(ext0, len + ext1, 0, 0.3, -0.35, W_ + 0.3, 0.04));
    add(G.floor, B(ext0, len + ext1, 0.3, 0.34, -0.05, W_));
    // 白墙（带月洞窗、漏窗）
    const nb = Math.max(1, Math.round(len / 2.6)), bay = len / nb;
    const sh = new THREE.Shape([new THREE.Vector2(ext0, 0.3), new THREE.Vector2(len + ext1, 0.3), new THREE.Vector2(len + ext1, 3.9), new THREE.Vector2(ext0, 3.9)]);
    for (let k = 0; k < nb; k++) {
      const uc = (k + 0.5) * bay, kind = (k + si * 2) % 4;
      if (kind === 0 && bay > 2.2) { const h = new THREE.Path(); h.absarc(uc, 1.75, 0.85, 0, Math.PI * 2, true); sh.holes.push(h); }
      else if (kind === 2) { const h = new THREE.Path(); h.moveTo(uc - 0.55, 1.4); h.lineTo(uc - 0.55, 2.3); h.lineTo(uc + 0.55, 2.3); h.lineTo(uc + 0.55, 1.4); h.lineTo(uc - 0.55, 1.4); sh.holes.push(h);
        const lw = []; for (let s = -0.55; s <= 0.56; s += 0.18) { lw.push(B(uc + s - 0.02, uc + s + 0.02, 1.4, 2.3, W_ + 0.12, W_ + 0.18)); } for (const yy of [1.6, 1.85, 2.1]) lw.push(B(uc - 0.55, uc + 0.55, yy - 0.02, yy + 0.02, W_ + 0.12, W_ + 0.18));
        const q = merge(lw); q.applyMatrix4(Mx); G.lwin.push(q); }
      else { const pg = new THREE.PlaneGeometry(kind === 1 ? 0.9 : 0.75, kind === 1 ? 1.8 : 1.5); pg.rotateY(Math.PI); pg.translate(uc + (kind === 1 ? 0.3 : -0.3), kind === 1 ? 1.25 : 1.1, W_ - 0.012); add(G.figure, pg); }
    }
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 0.32, bevelEnabled: false, curveSegments: 20 }); wg.translate(0, 0, W_); add(G.wall, wg);
    add(G.wbench, RB(ext0 + 0.1, len + ext1 - 0.1, 0.3, 0.72, W_ - 0.42, W_ - 0.02, 0.03));
    // 柱 + 柱础
    for (let k = 0; k <= nb; k++) {
      const uu = k * bay; if ((k === 0 && si > 0)) continue;
      add(G.col, cyl(0.12, 0.13, 2.85, uu, 0.34, 0, 14)); add(G.colBase, cyl(0.19, 0.22, 0.16, uu, 0.34, 0, 14));
      add(G.col, cyl(0.12, 0.12, 2.85, uu, 0.34, W_ - 0.05, 12));
      add(G.beam, B(uu - 0.07, uu + 0.07, 2.95, 3.12, 0, W_));   // 穿枋
    }
    add(G.beam, B(ext0, len + ext1, 2.92, 3.15, -0.09, 0.09));      // 檐枋
    add(G.strip, B(ext0 + 0.2, len + ext1 - 0.2, 2.86, 2.9, -0.03, 0.05));
    // 挂落（红色木格）
    for (let k = 0; k < nb; k++) {
      const u0 = k * bay + 0.13, u1 = (k + 1) * bay - 0.13;
      add(G.lattice, B(u0, u1, 2.18, 2.24, -0.03, 0.03));
      for (let s = u0; s <= u1 + 1e-3; s += (u1 - u0) / 10) add(G.lattice, B(s - 0.018, s + 0.018, 2.18, 2.92, -0.025, 0.025));
      for (const yy of [2.42, 2.66]) add(G.lattice, B(u0, u1, yy - 0.016, yy + 0.016, -0.025, 0.025));
      // 坐凳栏杆（桥接口处断开）
      const ucW = gW(...[o[0] + u[0] * (k + 0.5) * bay, o[1] + u[1] * (k + 0.5) * bay]);
      const skip = si === nSeg - 1 && Math.abs((o[1] + u[1] * (k + 0.5) * bay) - BRIDGE.z) < bay * 0.6;
      if (!skip) { add(G.seat, RB(u0, u1, 0.78, 0.84, -0.18, 0.18, 0.02, 1)); for (let s = u0 + 0.1; s < u1; s += 0.3) add(G.lattice, B(s - 0.02, s + 0.02, 0.34, 0.78, -0.02, 0.02)); }
    }
    // 单坡屋面：墙侧高（3.95）→ 临水侧低（3.15），挑出 0.75
    const w0 = -0.75, w1 = W_ + 0.35, y0 = 3.1, y1 = 3.98, sl = Math.hypot(w1 - w0, y1 - y0), ang = Math.atan2(y1 - y0, w1 - w0);
    const slab = boxGeo(len + ext1 - ext0 + 0.3, 0.1, sl); slab.rotateX(-ang); slab.translate((ext0 + len + ext1) / 2, (y0 + y1) / 2, (w0 + w1) / 2); add(G.roof, slab);
    for (let s = ext0 - 0.1; s <= len + ext1 + 0.1; s += 0.24) {
      const m = new THREE.Matrix4().makeRotationX(-ang).premultiply(new THREE.Matrix4().makeTranslation(s, (y0 + y1) / 2 + 0.07, (w0 + w1) / 2)).premultiply(Mx); tileRidgeM.push(m);
      const d = new THREE.Matrix4().makeTranslation(s + 0.12, y0 - 0.02, w0 - 0.02).premultiply(Mx); dripM.push(d);
    }
    add(G.ridgeCap, (() => { const g = new THREE.CylinderGeometry(0.13, 0.13, len + ext1 - ext0 + 0.3, 10); g.rotateZ(Math.PI / 2); g.translate((ext0 + len + ext1) / 2, y1 + 0.08, w1 - 0.1); return g; })());
    for (const ww of [0.0, 1.3, W_]) add(G.purlin, (() => { const g = new THREE.CylinderGeometry(0.07, 0.07, len, 8); g.rotateZ(Math.PI / 2); g.translate(len / 2, y0 + (y1 - y0) * (ww - w0) / (w1 - w0) - 0.13, ww); return g; })());
    // 葡萄藤（廊东侧柱与檐口）
    for (let k = 1; k < nb; k += 3) { const uu = k * bay; for (const r of [0, Math.PI / 2]) { const v = new THREE.PlaneGeometry(0.34, 2.3); v.rotateY(r); v.translate(uu, 1.55, -0.02); add(G.vine, v); } }
    return { Mx, len };
  };
  // 桥位（局部）
  const BRIDGE = { z: gL(0, 612)[1], x0: gL(382.5, 0)[0] + open - 0.1, x1: -2.55 };
  const nSeg = cl.length - 1;
  for (let i = 0; i < nSeg; i++) corrSeg(cl[i], cl[i + 1], i, nSeg);
  // 北口弧形金属花架
  const arch = [];
  { const a = cl[0], wd = [-1, 0]; for (const dz of [-0.2, 0.25]) { const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16 * Math.PI; pts.push(new THREE.Vector3(a[0] + Math.cos(t) * 1.55, 0.3 + Math.sin(t) * 2.7, a[1] + dz - 0.6)); } arch.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.03, 6)); }
    for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI; arch.push(tube([a[0] + Math.cos(t) * 1.55, 0.3 + Math.sin(t) * 2.7, a[1] - 0.8], [a[0] + Math.cos(t) * 1.55, 0.3 + Math.sin(t) * 2.7, a[1] - 0.35], 0.02, 5)); } }
  const cid = id + '.corridor';
  registerPart({ id: cid, parent: id, name: '长廊（单面空廊）', category: '分组', basis: BASIS_G, desc: '依据：实拍照片（L001 L002 L007 L008 L009）+ 原站点位；尺寸推定。园子西侧南北走向，中心线约地图 x≈381，y 568→645（约 37 m），中段向东微折（L009）。廊宽约 2.6 m、柱高约 2.8 m。西侧白色实墙（月洞窗 L008、漏窗 L002、黑色人物剪影 L007、条石坐凳），东侧敞开：红柱、上部红色木格挂落、下部坐凳栏杆；灰色筒瓦单坡屋面，墙侧高、临水侧低（L001 L009）；北口弧形金属花架（L009）。', craft: '木构架 + 砖墙抹灰刷白；屋面筒瓦；挂落为榫卯木格。' });
  reg(cid + '.base', cid, '台基与木地板', grp(mesh(merge(G.base), M.granite), mesh(merge(G.floor), M.wood)), { desc: '石砌台基，廊内木地板（L001 可见）。', craft: MATLIB.wood.craft, material: ['granite', 'wood'] });
  reg(cid + '.wall', cid, '白墙（月洞窗 / 漏窗 / 人物剪影 / 条石坐凳）', grp(mesh(merge(G.wall), M.gWhite), mesh(merge(G.figure), M.gFigure, { cast: false }), mesh(merge(G.lwin), M.gArch), mesh(merge(G.wbench), M.granite)), { desc: '西侧白色实墙：圆形月洞窗（L008）、园林式漏窗（L002）、黑色人物剪影浮雕（L007）；墙下条石坐凳。', craft: '砖墙抹灰刷白；漏窗为铁艺/砖细花格。', material: ['coating', 'blackGranite', 'granite'] });
  reg(cid + '.frame', cid, '红柱、柱础、枋与挂落', grp(mesh(merge(G.col), M.gRed), mesh(merge(G.colBase), M.granite), mesh(merge(G.beam), M.gRed), mesh(merge(G.lattice), M.gRed), mesh(merge(G.seat), M.gRedDark)), { desc: '红色圆柱（柱高约 2.8 m）立于鼓形石柱础；柱间上部红色木格挂落，下部坐凳栏杆（L007）。', craft: MATLIB.redLacquer.craft, material: ['redLacquer', 'granite'] });
  const ridgeGeo = (() => { const g = new THREE.CylinderGeometry(0.075, 0.075, Math.hypot(W_ + 1.1, 0.88), 6, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); return g; })();
  const dripGeo = (() => { const g = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(-Math.PI / 2); return g; })();
  reg(cid + '.roof', cid, '灰色筒瓦单坡屋面', grp(mesh(merge(G.roof), M.gTile), instanced(ridgeGeo, M.gTileDark, tileRidgeM), instanced(dripGeo, M.gTileDark, dripM, { cast: false }), mesh(merge(G.ridgeCap), M.gTileDark), mesh(merge(G.purlin), M.gRedDark)),
    { desc: '单坡顶：屋脊在墙顶，坡向东侧水面；瓦垄间距 0.24 m，檐口滴水瓦；檐下红色檩（L001 L009）。', craft: MATLIB.grayTile.craft, material: ['grayTile', 'redLacquer'] });
  reg(cid + '.vine', cid, '葡萄藤与北口花架', grp(mesh(merge(G.vine), M.gVine, { cast: false }), mesh(merge(arch), M.gArch)), { desc: '廊东侧攀爬的葡萄藤（L008）；北口弧形金属花架（L009 近景）。', craft: '藤本植物牵引上架；花架为钢管弯制。', material: ['ivy', 'steelPaint'] });
  reg(cid + '.light', cid, '檐下灯带', mesh(merge(G.strip), M.gStrip, { cast: false }), { desc: '檐枋下暖色 LED 灯带，夜间点亮（L008 夜景氛围）。', craft: MATLIB.led.craft, material: ['led'] });

  /* ———— 2 溪池 ———— */
  const zs = gL(0, 575)[1], ze = gL(0, 648)[1], zp = gL(0, 614)[1];
  const cxAt = z => { const my = MX.ay + z / S; const pts = [[575, 389.5], [592, 388.8], [603, 390.8], [614, 391.6], [626, 391.0], [638, 389.6], [648, 388.6]]; for (let i = 0; i < pts.length - 1; i++) if (my <= pts[i + 1][0]) { const t = (my - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return (lerp(pts[i][1], pts[i + 1][1], t) - MX.ax) * S; } return (pts[pts.length - 1][1] - MX.ax) * S; };
  const hwAt = z => { const d = (z - zp) / 6.2, bump = Math.exp(-d * d * d * d); const wig = 0.25 * Math.sin(z * 0.9); return 1.7 + wig + 1.1 * bump; };
  const L = [], R = [], N = 70;
  for (let i = 0; i <= N; i++) { const z = lerp(zs, ze, i / N), c = cxAt(z), hw = hwAt(z), ends = Math.min(1, Math.min(i, N - i) / 3 + 0.25); L.push([c - hw * ends, z]); R.push([c + hw * ends, z]); }
  const waterPoly = [...L, ...R.reverse()]; R.reverse();
  const water = polyFlat(waterPoly, 0.06);
  const bed = polyFlat(offsetPoly(waterPoly, 0.5), -0.0);
  const bankRocks = [];
  for (const side of [L, R]) for (let i = 0; i <= N; i += 1) { if (rand() < 0.32) continue; const [x, z] = side[i], s = side === L ? -1 : 1; const sc = rr(0.42, 0.82); bankRocks.push([x + s * rr(0.05, 0.35), rr(-0.08, 0.05), z + rr(-0.2, 0.2), rr(0, 6), sc * rr(0.9, 1.3), sc * rr(0.6, 1.0), sc]); }
  // 亭台基临水一侧的山石驳岸
  for (let k = 0; k < 10; k++) { const th = Math.PI * (0.62 + k / 9 * 0.76); bankRocks.push([Math.cos(th) * 3.15, rr(-0.05, 0.1), Math.sin(th) * 3.15, rr(0, 6), rr(0.45, 0.7), rr(0.45, 0.7), rr(0.45, 0.7)]); }
  // 秋果平顶景石（地图约 (384,614)，落在池西岸）
  const [fx, fz] = gL(386.5, 619); bankRocks.push([fx, 0.0, fz, 0.4, 0.9, 0.42, 0.75]);
  reg(id + '.water', id, '溪池（曲溪 + 小池）', grp(mesh(water, M.gWater, { cast: false }), mesh(bed, M.soil, { cast: false })), { basis: BASIS_G, desc: '依据：实拍照片（L007 L008 L009）+ 原站点位；尺寸推定。窄而曲折的南北向溪流紧贴长廊东侧（水面中心约地图 x≈388–392，y 575→648，宽约 3–4 m），在亭西放宽成小池（受长廊与亭台基夹持，实际宽约 5 m × 长 12 m，较说明中的 9 m 略窄）。水面为低粗糙度反射材质 + 法线扰动；“高”画质下另加平面实时反射（Reflector，映出亭、桥、长廊与夜间灯光，对照 L008），中/低画质关闭。', craft: MATLIB.water.craft, material: ['water'] });
  // 平面反射（仅“高”画质）：Reflector 渲染镜像视图，半透明叠在水面上，夜间映出亭灯与长廊灯带（L008）
  {
    const sh = new THREE.Shape(waterPoly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const rg = new THREE.ShapeGeometry(sh);
    const refl = new Reflector(rg, { textureWidth: 512, textureHeight: 512, clipBias: 0.003, multisample: 0, color: new THREE.Color(0x9fb0aa),
      shader: { ...Reflector.ReflectorShader, uniforms: { ...Reflector.ReflectorShader.uniforms, opacity: { value: 0.62 } },
        fragmentShader: `uniform vec3 color; uniform float opacity; uniform sampler2D tDiffuse; varying vec4 vUv;
          #include <logdepthbuf_pars_fragment>
          void main() {
            #include <logdepthbuf_fragment>
            vec4 uv = vUv; uv.x += sin(vUv.y * 9.0) * 0.004 * vUv.w; uv.y += sin(vUv.x * 7.0) * 0.003 * vUv.w;
            vec4 base = texture2DProj(tDiffuse, uv);
            gl_FragColor = vec4(base.rgb * color, opacity);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` } });
    refl.material.transparent = true; refl.material.depthWrite = false;
    refl.rotation.x = -Math.PI / 2; refl.position.y = 0.068; refl.renderOrder = 1;
    refl.userData.fx = true; refl.userData.noAO = true; refl.castShadow = false; refl.receiveShadow = false;
    REFLECTORS.push(refl);
    G_WATER_REFL.obj = refl; PARTS.get(id + '.water').object.add(refl);
  }
  reg(id + '.banks', id, '驳岸山石', rocksMesh(bankRocks), { basis: BASIS_G, desc: '成排暖灰/黄褐色自然块石沿岸布置：倒圆厚重的块体、深色石缝与局部苔痕，底部约 1/3 埋入水和土中；亭台基临水一侧以山石驳岸；池西岸平顶景石。依据：实拍照片 L007 L008 L009；尺寸推定。', craft: MATLIB.rock.craft, material: ['rock'] });

  /* ———— 3 木拱桥 ———— */
  {
    const x0 = BRIDGE.x0, x1 = BRIDGE.x1, z = BRIDGE.z, span = x1 - x0, rise = 0.6, y0 = 0.34, y1 = 0.4, hw = 0.8;
    const deckY = t => lerp(y0, y1, t) + Math.sin(t * Math.PI) * rise;
    const deck = [], str = [], rail = [], post = [], bal = [];
    const NS = 18;
    for (let i = 0; i < NS; i++) { const t0 = i / NS, t1 = (i + 1) / NS, xa = x0 + span * t0, xb = x0 + span * t1, ya = deckY(t0), yb = deckY(t1);
      const g = boxGeo(Math.hypot(xb - xa, yb - ya) + 0.01, 0.06, 2 * hw - 0.02); g.rotateZ(Math.atan2(yb - ya, xb - xa)); g.translate((xa + xb) / 2, (ya + yb) / 2, z); deck.push(g);
      for (const s of [-1, 1]) { const sg = boxGeo(Math.hypot(xb - xa, yb - ya) + 0.02, 0.22, 0.12); sg.rotateZ(Math.atan2(yb - ya, xb - xa)); sg.translate((xa + xb) / 2, (ya + yb) / 2 - 0.12, z + s * (hw - 0.04)); str.push(sg);
        rail.push(tube([xa, ya + 0.92, z + s * hw], [xb, yb + 0.92, z + s * hw], 0.04, 6), tube([xa, ya + 0.22, z + s * hw], [xb, yb + 0.22, z + s * hw], 0.03, 5));
        for (let q = 0; q < 3; q++) { const t = t0 + (t1 - t0) * (q + 0.5) / 3, xx = x0 + span * t, yy = deckY(t); bal.push(B(xx - 0.018, xx + 0.018, yy + 0.04, yy + 0.92, z + s * hw - 0.018, z + s * hw + 0.018)); } } }
    for (const t of [0, 0.5, 1]) for (const s of [-1, 1]) { const xx = x0 + span * t, yy = deckY(t); post.push(B(xx - 0.06, xx + 0.06, yy - 0.1, yy + 1.15, z + s * hw - 0.06, z + s * hw + 0.06), RB(xx - 0.08, xx + 0.08, yy + 1.15, yy + 1.27, z + s * hw - 0.08, z + s * hw + 0.08, 0.03, 1)); }
    // 拱下券（红色木拱肋）
    const ribs = []; for (const s of [-1, 1]) { const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push(new THREE.Vector3(x0 + span * t, deckY(t) - 0.28, z + s * (hw - 0.06))); } ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.09, 6)); }
    reg(id + '.bridge', id, '红漆木拱桥', grp(mesh(merge(deck), M.wood), mesh(merge([...str, ...ribs]), M.gRedDark), mesh(merge([...rail, ...post, ...bal]), M.gRed)), { basis: BASIS_G,
      desc: `依据：实拍照片（L007 L008 L009）+ 原站点位；尺寸推定。东西向跨过小池，连接长廊（西）与亭台基（东），跨度约 ${span.toFixed(1)} m、宽 1.6 m、起拱 0.6 m；红漆望柱 + 直棂栏杆，木桥面板。`, craft: '木拱肋 + 桥面板；栏杆榫卯，朱红油饰。', material: ['wood', 'redLacquer'] });
    NO_FILL.push(waterPoly.map(([x, zz]) => gW(x, zz)));
  }

  /* ———— 4 明心亭（六角重檐攒尖，上层为带格窗小阁）———— */
  {
    const pid = id + '.pavilion';
    registerPart({ id: pid, parent: id, name: '明心亭（六角重檐攒尖）', category: '分组', basis: BASIS_G, desc: '依据：实拍照片（L005 L006 L007 L008 L009）+ 原站点位；尺寸推定。小池东岸，中心约地图 (402,613)。下层 6 根红柱（约 3.2 m），柱间红色坐凳栏杆/美人靠（L005）；上层为围合的小阁，六面红色木格窗（L007）；再上六角攒尖顶与宝顶；两层灰瓦、檐角明显起翘，檐下红色檩枋。立于 0.4 m 石台基上。', craft: MATLIB.redLacquer.craft });
    const Rc = 2.35, pl = 0.4;
    const plat = new THREE.CylinderGeometry(3.25, 3.3, pl, 6); plat.rotateY(Math.PI / 6 * 0); plat.translate(0, pl / 2, 0);
    const step = [RB(2.7, 3.7, 0, 0.2, -0.9, 0.9, 0.03), RB(2.7, 3.35, 0.2, 0.4, -0.9, 0.9, 0.03)];
    reg(pid + '.base', pid, '石台基与踏步', mesh(merge([plat, ...step]), M.granite), { desc: '六角石台基高约 0.4 m，东侧踏步；临水一侧山石驳岸。', craft: MATLIB.granite.craft, material: ['granite'] });
    const cols = [], bases = [], beams = [], latt = [], benches = [];
    const V = k => { const th = Math.PI / 6 + k * Math.PI / 3; return [Math.cos(th) * Rc, Math.sin(th) * Rc]; };
    for (let k = 0; k < 6; k++) { const [x, z] = V(k); cols.push(cyl(0.13, 0.14, 3.25, x, pl, z, 16)); bases.push(cyl(0.2, 0.24, 0.16, x, pl, z, 16)); }
    for (let k = 0; k < 6; k++) {
      const a = V(k), b = V((k + 1) % 6), len = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const along = (g) => { g.rotateY(-ang); g.translate(mid[0], 0, mid[1]); return g; };
      beams.push(along(B(-len / 2, len / 2, pl + 3.0, pl + 3.25, -0.08, 0.08)), along(B(-len / 2, len / 2, pl + 3.32, pl + 3.42, -0.1, 0.1)));
      // 挂落
      latt.push(along(B(-len / 2 + 0.13, len / 2 - 0.13, pl + 2.6, pl + 2.65, -0.025, 0.025)));
      for (let s = -len / 2 + 0.15; s <= len / 2 - 0.15; s += 0.22) latt.push(along(B(s - 0.016, s + 0.016, pl + 2.6, pl + 3.0, -0.02, 0.02)));
      latt.push(along(B(-len / 2 + 0.13, len / 2 - 0.13, pl + 2.82, pl + 2.85, -0.02, 0.02)));
      // 美人靠（东、西两面为入口）
      const midTh = Math.atan2(mid[1], mid[0]);
      if (Math.abs(Math.cos(midTh)) > 0.95) continue;
      benches.push(along(RB(-len / 2 + 0.14, len / 2 - 0.14, pl + 0.42, pl + 0.48, -0.25, 0.08, 0.02, 1)));
      for (let s = -len / 2 + 0.2; s <= len / 2 - 0.2; s += 0.16) { const g = B(s - 0.02, s + 0.02, 0, 0.6, -0.02, 0.02); g.rotateX(-0.35); g.translate(0, pl + 0.48, -0.22); benches.push(along(g)); }
      benches.push(along((() => { const g = B(-len / 2 + 0.14, len / 2 - 0.14, 0, 0.06, -0.05, 0.05); g.rotateX(-0.35); g.translate(0, pl + 1.04, -0.43); return g; })()));
      for (let s = -len / 2 + 0.2; s <= len / 2 - 0.2; s += 0.32) benches.push(along(B(s - 0.025, s + 0.025, pl, pl + 0.42, -0.02, 0.02)));
    }
    // 下檐
    const r1 = hexRoof(3.95, 1.85, pl + 3.42, pl + 4.3, 0.36, { flare: 0.07, tipOut: 0.3, tipUp: 0.22 });   // 翘角收小（对照 L007）
    // 上层小阁（六面红格窗）
    const drum = [], dwin = [], Rd = 1.75, yd0 = pl + 4.2, yd1 = pl + 5.55;
    for (let k = 0; k < 6; k++) {
      const th = Math.PI / 6 + k * Math.PI / 3; const x = Math.cos(th) * Rd, z = Math.sin(th) * Rd; drum.push(cyl(0.09, 0.09, yd1 - yd0, x, yd0, z, 10));
      const a = [x, z], th2 = th + Math.PI / 3, b = [Math.cos(th2) * Rd, Math.sin(th2) * Rd], len = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const along = (g) => { g.rotateY(-ang); g.translate(mid[0], 0, mid[1]); return g; };
      drum.push(along(B(-len / 2, len / 2, yd0, yd0 + 0.25, -0.06, 0.06)), along(B(-len / 2, len / 2, yd1 - 0.15, yd1, -0.07, 0.07)));
      const wy0 = yd0 + 0.3, wy1 = yd1 - 0.2;
      drum.push(along(B(-len / 2 + 0.1, len / 2 - 0.1, wy0, wy0 + 0.05, -0.04, 0.04)), along(B(-len / 2 + 0.1, len / 2 - 0.1, wy1 - 0.05, wy1, -0.04, 0.04)));
      for (let s = -len / 2 + 0.25; s < len / 2 - 0.15; s += 0.2) dwin.push(along(B(s - 0.015, s + 0.015, wy0, wy1, -0.025, 0.025)));
      for (let y = wy0 + 0.2; y < wy1; y += 0.2) dwin.push(along(B(-len / 2 + 0.1, len / 2 - 0.1, y - 0.015, y + 0.015, -0.025, 0.025)));
      const gp = new THREE.PlaneGeometry(len - 0.2, wy1 - wy0); gp.translate(0, (wy0 + wy1) / 2, -0.01); along(gp); drum.push(gp);
    }
    const r2 = hexRoof(2.65, 0.2, yd1, yd1 + 1.33, 0.32, { flare: 0.06, tipOut: 0.26, tipUp: 0.2 });   // 上檐高度 1.9 → 1.33 m（降约 30 %），坡度放缓（L007）
    const fin = new THREE.LatheGeometry([[0, 0], [0.32, 0], [0.34, 0.12], [0.22, 0.2], [0.26, 0.4], [0.18, 0.55], [0.24, 0.72], [0.12, 0.92], [0.05, 1.05], [0, 1.1]].map(([a, b]) => new THREE.Vector2(a, b)), 16); fin.scale(0.82, 0.82, 0.82); fin.translate(0, yd1 + 1.24, 0);
    const lantern = merge([cyl(0.22, 0.22, 0.42, 0, pl + 2.45, 0, 14), new THREE.SphereGeometry(0.25, 14, 10).scale(1, 0.8, 1).translate(0, pl + 2.66, 0)]);
    reg(pid + '.frame', pid, '红柱、柱础、檩枋与挂落', grp(mesh(merge(cols), M.gRed), mesh(merge(bases), M.granite), mesh(merge([...beams, ...latt]), M.gRed)), { desc: '六根红柱立于石柱础，柱头檐枋两道，柱间上部木格挂落。', craft: MATLIB.redLacquer.craft, material: ['redLacquer', 'granite'] });
    reg(pid + '.bench', pid, '坐凳栏杆 / 美人靠', mesh(merge(benches), M.gRedDark), { desc: '柱间一圈坐凳与外倾靠背栏杆（L005），东西两面留作出入口。', craft: '木作，朱红/赭红油饰。', material: ['redLacquer'] });
    reg(pid + '.roof1', pid, '下檐（灰瓦翘檐）', grp(mesh(r1.top, M.gTile), mesh(r1.under, M.gRed), mesh(r1.fascia, M.gRedDark), mesh(r1.drips, M.gTileDark, { cast: false }), mesh(r1.ridges, M.gTileDark)), { desc: '下层六角檐：灰色筒瓦（垄距约 0.24 m）、檐口滴水、六条戗脊，檐角起翘（按 L007 收小，起翘约 0.35 m）；檐下红色望板。依据：实拍照片 L007；尺寸推定。', craft: MATLIB.grayTile.craft, material: ['grayTile', 'redLacquer'] });
    reg(pid + '.loft', pid, '上层小阁（红色木格窗）', grp(mesh(merge(drum), M.gRed), mesh(merge(dwin), M.gRedDark)), { desc: '上檐下为一圈围合小阁，六面红色木格窗（L007 L008）。', craft: '木格窗榫卯拼装，朱红油饰。', material: ['redLacquer'] });
    reg(pid + '.roof2', pid, '上檐攒尖顶与宝顶', grp(mesh(r2.top, M.gTile), mesh(r2.under, M.gRed), mesh(r2.fascia, M.gRedDark), mesh(r2.drips, M.gTileDark, { cast: false }), mesh(r2.ridges, M.gTileDark), mesh(fin, M.gRedDark)), { desc: '六角攒尖顶：按 L007 校正——上檐高度降约 30 %（约 1.3 m）、坡度放缓，檐角起翘收小；顶上葫芦形宝顶（高约 0.9 m，比例对照 L007）。依据：实拍照片 L007 L009；尺寸推定。', craft: MATLIB.grayTile.craft, material: ['grayTile', 'redLacquer'] });
    reg(pid + '.lamp', pid, '亭内灯笼（夜间暖光）', mesh(lantern, M.gLantern, { cast: false }), { desc: '亭内悬挂灯笼，夜间点亮暖光（推定）。', craft: MATLIB.led.craft, material: ['redSign', 'led'] });
    const lp = gW(0, 0); INTERIOR_LIGHTS.push(new THREE.Vector3(lp[0], pl + 2.4, lp[1]));
    const g2 = gW(0, 0); addGlow(g2[0], pl + 2.55, g2[1], 1.3);
  }

  /* ———— 5 假山跌水 ———— */
  {
    const [rx, rz] = gL(394, 624.5), rocks = [];
    const stack = [[0, 0, 0, 1.6, 1.0, 1.3], [0.9, 0.6, 0.4, 1.1, 0.9, 1.0], [-0.8, 0.4, 0.3, 1.2, 0.9, 1.1], [0.2, 1.3, 0.2, 1.0, 0.8, 0.9], [-0.3, 2.0, -0.1, 0.75, 0.6, 0.8], [1.3, 0.1, -0.7, 0.8, 0.6, 0.7], [-1.5, 0.0, -0.4, 0.9, 0.55, 0.8], [0.5, 2.5, 0.3, 0.5, 0.45, 0.55], [1.6, 1.0, 0.6, 0.7, 0.8, 0.6], [-1.2, 1.2, 0.8, 0.7, 0.7, 0.6]];
    for (const [x, y, z, a, b, c] of stack) rocks.push([rx + x, y, rz + 0.8 + z, rr(0, 6), a, b, c]);
    const fall = new THREE.PlaneGeometry(0.55, 1.9); fall.translate(rx + 0.1, 0.95 + 0.1, rz - 0.15);
    const foam = disc(rx + 0.1, rz - 0.55, 0.6, 0.08);
    reg(id + '.rockery', id, '假山跌水', grp(rocksMesh(rocks), mesh(fall, M.gFall, { cast: false }), mesh(foam, M.gFall, { cast: false })), { basis: BASIS_G, desc: '依据：实拍照片（L011 亭旁假山流水处）+ 原站点位；尺寸推定。亭西南、池南端的一组 2–3 m 高叠石假山，一股细水自石间跌落入池，周围湿石。', craft: MATLIB.rock.craft, material: ['rock', 'water'] });
  }

  /* ———— 6 兰亭序白墙（独立墙，面朝西）———— */
  {
    const [x0, z0] = gL(418.5, 604), [, z1] = gL(418.5, 618.5), L2 = z1 - z0, zc = (z0 + z1) / 2, H = 2.6, t = 0.36;
    const wall = [RB(x0 - t / 2, x0 + t / 2, 0, H, z0, z1, 0.02), RB(x0 - t / 2 - 0.05, x0 + t / 2 + 0.05, 0, 0.35, z0 - 0.05, z1 + 0.05, 0.02)];
    const cap = [], capR = [];
    for (const s of [-1, 1]) { const g = boxGeo(0.42, 0.06, L2 + 0.3); g.rotateZ(s * 0.5); g.translate(x0 + s * 0.17, H + 0.14, zc); cap.push(g); }
    for (let z = z0 - 0.1; z <= z1 + 0.1; z += 0.2) for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.055, 0.055, 0.46, 6, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2 + s * 0.5); g.translate(x0 + s * 0.2, H + 0.18, z); capR.push(g); }
    capR.push((() => { const g = new THREE.CylinderGeometry(0.09, 0.09, L2 + 0.4, 8); g.rotateX(Math.PI / 2); g.translate(x0, H + 0.3, zc); return g; })());
    const fw = Math.min(5.6, L2 - 1), fh = fw * 640 / 2048 * 1.35;
    const frame = [B(x0 - t / 2 - 0.07, x0 - t / 2, 0.95, 0.95 + fh, zc - fw / 2 - 0.12, zc + fw / 2 + 0.12)];
    const plaque = new THREE.PlaneGeometry(fw, fh); plaque.rotateY(-Math.PI / 2); plaque.translate(x0 - t / 2 - 0.075, 0.95 + fh / 2, zc);
    reg(id + '.lanting', id, '兰亭序白墙', grp(mesh(merge(wall), M.gWhite), mesh(merge(cap), M.gTile), mesh(merge(capR), M.gTileDark), mesh(merge(frame), M.blackGranite), mesh(plaque, M.gLanting, { cast: false })),
      { basis: BASIS_G, desc: `依据：实拍照片（L004 L010）+ 原站点位；尺寸推定。亭东侧一段独立白墙（地图约 (418,604)–(419,618)），南北走向、面朝西（朝向亭与水面），长约 ${L2.toFixed(1)} m、高 2.6 m，灰色筒瓦双坡压顶；墙面中部嵌黑框横幅《兰亭集序》书法碑刻（程序化竖排文字）。`, craft: '砖墙抹灰刷白，小青瓦压顶；碑刻为石板刻字填墨，嵌黑色石框。', material: ['coating', 'grayTile', 'blackGranite'] });
  }

  /* ———— 7 园路 ———— */
  {
    const P = pl => pl.map(([a, b]) => gL(a, b));
    const north = P([[381, 553], [381, 568.5]]), east = P([[431, 611], [424.5, 620.5], [419, 622], [413, 618], [408.5, 613]]), south = P([[382.5, 645], [384.5, 655], [395, 661], [405, 664]]);
    const paths = [ribbon(north, 2.4, 0.07), ribbon(east, 1.6, 0.07), ribbon(south, 1.8, 0.07)];
    const edges = [];
    for (const pl of [east, south]) for (const s of [-1, 1]) { const op = offsetPolyline(pl, s * (pl === east ? 0.85 : 0.95)); for (let i = 0; i < op.length - 1; i++) { const a = op[i], b = op[i + 1], Lx = Math.hypot(b[0] - a[0], b[1] - a[1]); edges.push(edgeBox(a, b, [-(b[1] - a[1]) / Lx, (b[0] - a[0]) / Lx], -0.05, 0.05, 0, 0.12, 0)); } }
    reg(id + '.paths', id, '园路（青砖 / 碎石小路）', grp(mesh(merge(paths), M.gBrick, { cast: false }), mesh(merge(edges), M.kerb, { cast: false })), { basis: BASIS.STD, desc: '北口小路接长廊；东侧小路自 path5 绕过兰亭序墙南端到亭东踏步；长廊南端小路接 path0（走向推定）。', craft: MATLIB.paver.craft, material: ['paver', 'kerb'] });
  }

  /* ———— 8 植物（显式点位，地图坐标）———— */
  const T = (type, list) => { for (const [a, b, s] of list) { const [x, z] = MW(a, b); GARDEN_TREES.push([type, x, z, s || rr(0.85, 1.05)]); } };
  T('pine', [[371, 586], [370, 627], [373, 598], [399, 640], [414, 633], [408, 646], [372, 650]]);
  T('maple', [[409, 578], [413, 590], [399, 651], [372, 607], [425, 640]]);
  T('birch', [[406, 585], [416, 645], [389, 662], [371, 570]]);
  T('willow', [[399, 571, 0.95], [403, 559, 1.0]]);   // v6：垂柳（O005 水边）
  T('lilac', [[409.5, 598, 0.9], [410, 628, 0.9], [374, 637, 0.9]]);
  T('blossom', [[423, 598, 0.85], [412, 652, 0.85]]);
  reg(id + '.plants', id, '园林植物（见“乔木”实例）', new THREE.Group(), { basis: BASIS_G, desc: `松树、枫树（秋色）、银杏（秋色）、垂柳（溪池东岸，O005）、丁香、海棠共 ${GARDEN_TREES.length} 株，按照片中的树种布置（L001 L006 L008 L009），株位推定；几何并入全校“乔木”实例化网格。`, craft: MATLIB.tree.craft, material: ['pine', 'tree', 'blossom'] });

  // 禁随机植树范围 + 预设视角
  NO_FILL.push([[364, 558], [427, 558], [427, 660], [364, 660]].map(([a, b]) => MW(a, b)));
  const vp = (mx, my, y) => { const [x, z] = MW(mx, my); return [x, y, z]; };
  PARTS.get(id).view = { pos: vp(393.5, 584, 2.9), target: vp(390.5, 618, 2.3) };
  GARDEN_VIEWS.snow = PARTS.get(id).view;
  GARDEN_VIEWS.over = { pos: vp(383.5, 556, 11.5), target: vp(397, 614, 0) };
  GARDEN_VIEWS.center = MW(MX.ax - 6, MX.ay + 3);
}
const GARDEN_VIEWS = {};

/* 校训石牌（官方示意图：正门内“明心知往 力行求至”） */
function buildMottoSign() {
  // v6：移到正门入口内侧路边（path0 北侧，距门洞约 13 m），牌面朝西迎向入口
  const { gx, gz } = gateFrame(cleanPoly(WP('boundary'))), x = gx + 13, z = gz - 5.6, id = 'lm.motto';
  registerPart({ id, parent: 'zone.garden', name: '校训牌“明心知往 力行求至”', category: '小品', basis: '官方示意图', desc: '依据：官方示意图（官网 2025 校园开放日示意图，正门内路边立牌）；v6 移到正门入口内侧 path0 北侧路边（距门洞约 13 m）；位置与形式推定（示意图非测绘）。', craft: '石材基座 + 木框牌面，红字。' });
  const g = [RB(x - 0.4, x + 0.4, 0, 0.5, z - 1.5, z + 1.5, 0.04)], fr = [B(x - 0.08, x + 0.08, 0.5, 2.1, z - 1.45, z - 1.3), B(x - 0.08, x + 0.08, 0.5, 2.1, z + 1.3, z + 1.45), B(x - 0.08, x + 0.08, 2.1, 2.25, z - 1.5, z + 1.5), B(x - 0.06, x + 0.06, 0.85, 2.1, z - 1.3, z + 1.3)];
  const t1 = textPlane('明心知往', x - 0.07, 1.78, z, [-1, 0], 0.48, { color: '#c3271d', key: 'redSign', weight: 800, emissive: 0x300000, night: [0, 0.4], metal: 0.1 });
  const t2 = textPlane('力行求至', x - 0.07, 1.18, z, [-1, 0], 0.48, { color: '#c3271d', key: 'redSign', weight: 800, emissive: 0x300000, night: [0, 0.4], metal: 0.1 });
  reg(id + '.body', id, '石座与牌面', grp(mesh(merge(g), M.granite), mesh(merge(fr), M.wood), t1, t2), { desc: '面向正门（西）的校训立牌。', craft: '石材基座 + 木框牌面。', material: ['granite', 'wood', 'redSign'] });
  NO_TREE.push({ c: [x, z], r: 3 });
}
