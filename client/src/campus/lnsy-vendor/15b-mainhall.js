/* ============================ 主教学楼大厅（可进入，L018 L016 L015 L012 L020） ============================
 * 位于中央塔楼底层主入口内：两层通高中庭，两侧弧形挑台 + 金属栏杆，藻井式方格吊顶 + 吊灯，正面一排玻璃门，抛光地砖。
 * 平面尺寸、层高均为推定（约 17 × 16 m，净高约 7.4 m）。
 */
const MAINHALL = {};
function hallMaterials() {
  if (M.terrazzo) return;
  const c = cnv(256), x = c.getContext('2d');
  x.fillStyle = '#c9bca6'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${150 + rr(0, 60)},${130 + rr(0, 50)},${110 + rr(0, 40)},${rr(0.1, 0.3)})`; x.fillRect(rr(0, 256), rr(0, 256), rr(1, 3), rr(1, 3)); }
  x.strokeStyle = 'rgba(120,108,92,0.7)'; x.lineWidth = 2; x.strokeRect(1, 1, 254, 254);
  M.terrazzo = mat('terrazzo', { map: tex(c, { tile: 0.8 }), roughness: 0.16, metalness: 0.05, envMapIntensity: 0.8 });
  M.hallWall = mat('coating', { color: 0xf1e8d6, roughness: 0.8 });
  M.hallGreen = mat('windowFrame', { color: 0x274338, roughness: 0.45, metalness: 0.4 });
  M.chandelier = nightEmissive(mat('led', { color: 0xfff3dc, emissive: 0xffd9a0, roughness: 0.3, metalness: 0.2 }), 0.6, 2.2);
  // 院士校友照片墙（L016）
  const pc = cnv(1024, 256), p = pc.getContext('2d');
  p.fillStyle = '#5a1e14'; p.fillRect(0, 0, 1024, 48); p.fillStyle = '#e8d6a8'; p.font = `700 34px ${FONT}`; p.textAlign = 'center'; p.fillText('辽宁省实验中学院士校友', 512, 36);
  p.fillStyle = '#efe6d2'; p.fillRect(0, 48, 1024, 208);
  for (let i = 0; i < 7; i++) { const x0 = 18 + i * 144; p.fillStyle = '#6b4a2a'; p.fillRect(x0, 62, 126, 180); p.fillStyle = '#f6efe0'; p.fillRect(x0 + 8, 70, 110, 164);
    p.fillStyle = '#7d7b78'; p.fillRect(x0 + 16, 80, 40, 52); p.fillStyle = '#9a9894'; for (let k = 0; k < 9; k++) p.fillRect(x0 + 16, 140 + k * 10, rr(60, 90), 4); for (let k = 0; k < 6; k++) p.fillRect(x0 + 62, 84 + k * 8, rr(30, 48), 3); }
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace;
  M.portraits = mat('coating', { map: pt, roughness: 0.7 });
  const bc = cnv(512, 128), b = bc.getContext('2d'); b.fillStyle = '#3a2a1c'; b.fillRect(0, 0, 512, 128);
  for (const y0 of [6, 68]) { let xx = 4; while (xx < 508) { const w = rr(5, 12); b.fillStyle = `hsl(${rr(0, 360)},${rr(20, 55)}%,${rr(30, 65)}%)`; b.fillRect(xx, y0 + rr(0, 10), w, 54 - rr(0, 10)); xx += w + 1; } }
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  M.books = mat('shelf', { map: bt, roughness: 0.8 });
  const sc = cnv(512, 128), sx = sc.getContext('2d'); const gr = sx.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, '#1d4f7a'); gr.addColorStop(0.5, '#d7a53c'); gr.addColorStop(1, '#2f7a48'); sx.fillStyle = gr; sx.fillRect(0, 0, 512, 128);
  sx.fillStyle = '#fff'; sx.font = `700 40px ${FONT}`; sx.textAlign = 'center'; sx.fillText('明心知往  力行求至', 256, 78);
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  M.screen = nightEmissive(mat('led', { color: 0x222222, emissive: 0xffffff, emissiveMap: st, map: st, roughness: 0.3 }), 0.8, 1.2);
}
function buildMainHall(bid, xc, zf) {
  hallMaterials();
  const W = 17, D = 16, H = 7.4, G = 3.6, x0 = xc - W / 2, x1 = xc + W / 2, zS = zf - 0.3, zN = zS - D, GD = 2.6;
  const id = bid + '.hall';
  registerPart({ id, parent: bid, name: '主楼大厅（可进入）', category: '分组', basis: '实拍照片 L018 L016 L015 L012 L020',
    view: { pos: [xc + 0.4, 1.65, zN + 2.2], target: [xc, 3.4, zS] },
    desc: `依据：实拍照片 L018（大厅全景）、L016（回廊照片墙与书架）、L015（走廊抛光地砖）、L012（楼梯金属栏杆）、L020（主楼大门内侧）；平面约 ${W} × ${D} m、净高约 ${H} m 为推定。中央塔楼底层主入口内的两层通高中庭：两侧二层挑台带弧形凸出阳台与金属栏杆，藻井式方格吊顶 + 吊灯，正面一排深绿框玻璃门（上方二层连廊与电子屏），抛光地砖地面；二层回廊墙上挂“院士校友”照片墙，下设书架；北侧楼梯（金属栏杆）通二层。`,
    craft: '框架结构；吊顶为轻钢龙骨石膏板藻井；挑台为悬挑混凝土板 + 不锈钢栏杆；地面抛光砖/水磨石。' });
  // 地面
  reg(id + '.floor', id, '抛光地砖地面', mesh(RB(x0, x1, 0, 0.08, zN, zS, 0.01, 1), M.terrazzo, { cast: false }), { desc: '800 × 800 mm 抛光地砖，镜面反光（L018 L015）。', craft: MATLIB.terrazzo.craft, material: ['terrazzo'] });
  // 墙体（内侧）：南墙开门洞 + 二层窗洞，北墙、东西墙
  const walls = [], wains = [];
  walls.push(wallWithOpenings('x', zS, zS + 0.25, x0, x1, 0, H, [{ u0: xc - 4.8, u1: xc + 4.8, y0: 0, y1: 3.4 }, ...[-1, 0, 1].map(k => ({ u0: xc + k * 4.2 - 1.3, u1: xc + k * 4.2 + 1.3, y0: 4.5, y1: 6.7 }))]));
  walls.push(B(x0, x1, 0, H, zN - 0.25, zN), B(x0 - 0.25, x0, 0, H, zN, zS), B(x1, x1 + 0.25, 0, H, zN, zS));
  for (const [a, b, c, d] of [[x0, xc - 4.8, zS - 0.04, zS], [xc + 4.8, x1, zS - 0.04, zS], [x0, x1, zN, zN + 0.04], [x0, x0 + 0.04, zN, zS], [x1 - 0.04, x1, zN, zS]]) wains.push(B(a, b, 0, 1.2, c, d));
  reg(id + '.walls', id, '墙面与石材墙裙', grp(mesh(merge(walls), M.hallWall), mesh(merge(wains), M.beigeTrim)), { desc: '浅米色涂料墙面，1.2 m 高米黄石材墙裙；南墙为主入口门洞与二层窗（L018）。', craft: MATLIB.coating.craft, material: ['coating', 'beigeStone'] });
  // 吊顶：藻井式方格
  const ceil = [B(x0, x1, H, H + 0.25, zN, zS)], beams = [];
  const nx = 5, nz = 5;
  for (let i = 0; i <= nx; i++) { const x = lerp(x0, x1, i / nx); beams.push(B(x - 0.2, x + 0.2, H - 0.55, H, zN, zS)); }
  for (let j = 0; j <= nz; j++) { const z = lerp(zN, zS, j / nz); beams.push(B(x0, x1, H - 0.55, H, z - 0.2, z + 0.2)); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = lerp(x0, x1, i / nx) + 0.2, b = lerp(x0, x1, (i + 1) / nx) - 0.2, c = lerp(zN, zS, j / nz) + 0.2, d = lerp(zN, zS, (j + 1) / nz) - 0.2; beams.push(B(a, b, H - 0.2, H - 0.12, c, c + 0.12), B(a, b, H - 0.2, H - 0.12, d - 0.12, d), B(a, a + 0.12, H - 0.2, H - 0.12, c, d), B(b - 0.12, b, H - 0.2, H - 0.12, c, d)); }
  // 吊灯（3 × 2）
  const chand = [], chain = [];
  for (const fx of [-1, 0, 1]) for (const fz of [0.32, 0.66]) {
    const cx = xc + fx * 4.6, cz = lerp(zN, zS, fz), y = H - 1.9;
    chain.push(tube([cx, H - 0.55, cz], [cx, y + 0.5, cz], 0.02, 4));
    const body = new THREE.LatheGeometry([[0, 0], [0.18, 0.05], [0.12, 0.3], [0.05, 0.55], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 12); body.translate(cx, y, cz); chand.push(body);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, ex = cx + Math.cos(a) * 0.7, ez = cz + Math.sin(a) * 0.7; chain.push(tube([cx, y + 0.15, cz], [ex, y + 0.05, ez], 0.015, 4)); chand.push(cyl(0.05, 0.08, 0.16, ex, y + 0.05, ez, 8), new THREE.SphereGeometry(0.07, 8, 6).translate(ex, y + 0.28, ez)); }
    addGlow(cx, y + 0.2, cz, 1.6);
  }
  reg(id + '.ceiling', id, '藻井式方格吊顶与吊灯', grp(mesh(merge([...ceil, ...beams]), M.white), mesh(merge(chand), M.chandelier, { cast: false }), mesh(merge(chain), M.stainless, { cast: false })), { desc: `${nx} × ${nz} 格藻井式方格吊顶（主梁外包石膏板 + 线脚），6 盏多臂吊灯（L018）。`, craft: '轻钢龙骨 + 纸面石膏板造型吊顶，乳胶漆饰面；吊灯吊杆锚固于结构楼板。', material: ['coating', 'led', 'stainless'] });
  // 方柱
  const cols = [];
  for (const sx of [-1, 1]) for (const z of [zS - 3.0, zN + 5.0]) { const x = xc + sx * (W / 2 - GD - 0.4); cols.push(RB(x - 0.42, x + 0.42, 0, H - 0.55, z - 0.42, z + 0.42, 0.03), RB(x - 0.52, x + 0.52, 0, 0.25, z - 0.52, z + 0.52, 0.02), RB(x - 0.5, x + 0.5, G - 0.15, G + 0.2, z - 0.5, z + 0.5, 0.02)); }
  reg(id + '.columns', id, '方柱（米黄石材包柱）', mesh(merge(cols), M.beigeTrim), { desc: '支承二层挑台的方柱，米黄石材包柱，柱头线脚（L018）。', craft: MATLIB.beigeStone.craft, material: ['beigeStone'] });
  // 二层挑台：东西两侧回廊 + 中部弧形凸出阳台 + 南侧门上连廊
  const slabs = [], rail = [], post = [];
  const bz = lerp(zN, zS, 0.5), BR = 2.0;
  for (const sx of [-1, 1]) {
    const xi = xc + sx * (W / 2 - GD);   // 挑台内缘
    const xw = sx < 0 ? x0 : x1;
    const sh = new THREE.Shape(); const pts = [[xw, zN], [xi, zN], [xi, bz - BR]];
    for (let k = 0; k <= 16; k++) { const a = -Math.PI / 2 + k / 16 * Math.PI; pts.push([xi + sx * -Math.cos(a) * 0 + (-sx) * Math.cos(a) * BR, bz + Math.sin(a) * BR]); }
    pts.push([xi, bz + BR], [xi, zS - 2.2], [xw, zS - 2.2]);
    pts.forEach(([a, b], i) => i ? sh.lineTo(a, -b) : sh.moveTo(a, -b));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.38, bevelEnabled: false, curveSegments: 16 }); g.rotateX(-Math.PI / 2); g.translate(0, G - 0.2, 0); slabs.push(g);
    const edge = pts.slice(1, -1);
    for (let i = 0; i < edge.length - 1; i++) { const [ax, az] = edge[i], [bx2, bz2] = edge[i + 1]; rail.push(tube([ax, G + 1.1, az], [bx2, G + 1.1, bz2], 0.035, 6), tube([ax, G + 0.25, az], [bx2, G + 0.25, bz2], 0.02, 5));
      const L = Math.hypot(bx2 - ax, bz2 - az), n = Math.max(1, Math.round(L / 0.14)); for (let k = 0; k < n; k++) { const t = k / n; post.push(B(lerp(ax, bx2, t) - 0.012, lerp(ax, bx2, t) + 0.012, G + 0.18, G + 1.1, lerp(az, bz2, t) - 0.012, lerp(az, bz2, t) + 0.012)); } }
  }
  // 南侧门上连廊（二层）
  slabs.push(B(x0, x1, G - 0.2, G + 0.18, zS - 2.2, zS));
  { const xa = xc - W / 2 + GD, xb = xc + W / 2 - GD, z = zS - 2.2; rail.push(tube([xa, G + 1.1, z], [xb, G + 1.1, z], 0.035, 6), tube([xa, G + 0.25, z], [xb, G + 0.25, z], 0.02, 5)); for (let x = xa; x <= xb; x += 0.14) post.push(B(x - 0.012, x + 0.012, G + 0.18, G + 1.1, z - 0.012, z + 0.012)); }
  const scr = []; for (const k of [-1, 0, 1]) { const g = new THREE.PlaneGeometry(2.4, 1.15); g.rotateY(Math.PI); g.translate(xc + k * 2.6, G - 0.85, zS - 2.24); scr.push(g); }
  reg(id + '.balcony', id, '二层挑台、弧形阳台与金属栏杆', grp(mesh(merge(slabs), M.white), mesh(merge([...rail, ...post]), M.stainless), mesh(merge(scr), M.screen, { cast: false })),
    { desc: '东西两侧二层回廊挑台（进深约 2.6 m），中部各一个半圆形凸出阳台（半径约 2 m）；南侧门上二层连廊，下挂三块电子屏；不锈钢立杆栏杆高 1.1 m（L018 L012）。', craft: '悬挑混凝土板，板底刷白；不锈钢栏杆焊接，扶手 φ70 mm。', material: ['coating', 'stainless', 'led'] });
  // 正面玻璃门（深绿框）
  const df = [], dg = [];
  for (let k = 0; k <= 8; k++) { const x = xc - 4.8 + k * 1.2; df.push(B(x - 0.05, x + 0.05, 0, 3.4, zS - 0.06, zS + 0.06)); }
  df.push(B(xc - 4.8, xc + 4.8, 2.62, 2.72, zS - 0.06, zS + 0.06), B(xc - 4.8, xc + 4.8, 3.3, 3.4, zS - 0.06, zS + 0.06), B(xc - 4.8, xc + 4.8, 0, 0.1, zS - 0.06, zS + 0.06));
  for (let k = 0; k < 8; k++) { const x = xc - 4.8 + k * 1.2 + 0.6; df.push(B(x - 0.02, x + 0.02, 0.9, 1.6, zS - 0.1, zS - 0.06)); }
  const gl = new THREE.PlaneGeometry(9.6, 3.4); gl.rotateY(Math.PI); gl.translate(xc, 1.7, zS - 0.01); dg.push(gl);
  reg(id + '.doors', id, '正面玻璃门（一排 8 扇）', grp(mesh(merge(df), M.hallGreen), mesh(merge(dg), M.curtainClear, { cast: false })), { desc: '一排 8 扇深绿色框玻璃门 + 上亮子（L018 L020）。', craft: MATLIB.windowFrame.craft, material: ['windowFrame', 'curtainGlass'] });
  // 照片墙 + 书架（二层回廊东西墙）
  const pw = [], bk = [], shelf = [];
  for (const sx of [-1, 1]) {
    const xw = sx < 0 ? x0 + 0.03 : x1 - 0.03, za = zN + 1.2, zb = zS - 2.6, L = zb - za;
    const p = new THREE.PlaneGeometry(L, L / 4); p.rotateY(sx < 0 ? Math.PI / 2 : -Math.PI / 2); p.translate(xw, G + 2.15, (za + zb) / 2); pw.push(p);
    shelf.push(B(Math.min(xw, xw - sx * 0.4), Math.max(xw, xw - sx * 0.4), G + 0.18, G + 1.2, za, zb));
    const b2 = new THREE.PlaneGeometry(L, 1.0); b2.rotateY(sx < 0 ? Math.PI / 2 : -Math.PI / 2); b2.translate(xw - sx * 0.41, G + 0.7, (za + zb) / 2); bk.push(b2);
  }
  reg(id + '.honor', id, '“院士校友”照片墙与书架', grp(mesh(merge(pw), M.portraits, { cast: false }), mesh(merge(shelf), M.wood), mesh(merge(bk), M.books, { cast: false })), { desc: '二层回廊墙上一排“辽宁省实验中学院士校友”镜框照片（肖像为示意），下设开放书架（L016）。', craft: '镜框挂装；书架为实木/钢木柜。', material: ['coating', 'wood', 'shelf'] });
  // 北侧楼梯（金属栏杆，L012）
  const st = [], sr = [];
  const sxa = xc - 1.0, sxb = xc + W / 2 - GD, n = 20, zb0 = zN + 0.1, zb1 = zN + 1.6;
  for (let k = 0; k < n; k++) { const x = lerp(sxa, sxb, k / n), y = G * (k + 1) / n; st.push(B(x, lerp(sxa, sxb, (k + 1) / n) + 0.02, 0, y, zb0, zb1)); }
  for (const z of [zb1]) { sr.push(tube([sxa, 1.0, z], [sxb, G + 1.0, z], 0.035, 6)); for (let k = 0; k <= n; k += 2) { const x = lerp(sxa, sxb, k / n), y = G * k / n; sr.push(B(x - 0.012, x + 0.012, y, y + 1.0, z - 0.012, z + 0.012)); } }
  reg(id + '.stair', id, '楼梯与金属栏杆', grp(mesh(merge(st), M.terrazzo), mesh(merge(sr), M.stainless)), { desc: '北墙一跑直梯通二层东侧回廊，抛光踏步 + 不锈钢立杆扶手（L012）。', craft: '现浇混凝土梯段，踏步贴抛光砖；不锈钢栏杆。', material: ['terrazzo', 'stainless'] });
  INTERIOR_LIGHTS.push(new THREE.Vector3(xc, H - 2.5, (zN + zS) / 2));
  Object.assign(MAINHALL, { pos: [xc + 0.4, 1.65, zN + 2.2], target: [xc, 3.4, zS], xc, zS, zN });
}
