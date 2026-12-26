let BLADE_GEO = null;
/* ============================ 足球场（人造草坪） ============================ */
function planeGeoM(w, h) { // 竖直平面（XY），UV 按米
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return g;
}
function bandRect(x0, z0, x1, z1, y = 0.006) { return rectXZ(x0, z0, x1, z1, y); }

/* 竖直/倾斜四边形面片（四点按顺序），UV 按米：u 沿 p0→p1，v 沿 p0→p3 */
function quad4(p0, p1, p2, p3) {
  const V = THREE.Vector3, a = new V(...p0), b = new V(...p1), c = new V(...p2), d = new V(...p3);
  const g = new THREE.BufferGeometry(), L1 = a.distanceTo(b), L2 = a.distanceTo(d), L3 = b.distanceTo(c);
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p3], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, L1, 0, L1, L3, 0, L2], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
}
/* v7 球门（用户照片 field_north_stand.jpg + 用户确认）：白色圆钢管门框 + 落地后撑框架 + 白色大网眼球网。
 * 本地坐标：门线在 z = 0，球门向 +z 后伸；立柱在 x = ±W/2。后撑：门柱顶 → 顶部后撑横杆（水平后伸 top）→ 斜撑落地（base）→ 底部方框。 */
function buildGoalGeo({ width, height, top, base, tube: tb }) {
  const hw = width / 2, H = height, r = tb / 2, r2 = r * 0.7, y0 = 0.03;
  const fr = [tube([-hw, 0, 0], [-hw, H, 0], r, 12), tube([hw, 0, 0], [hw, H, 0], r, 12), tube([-hw - r, H, 0], [hw + r, H, 0], r, 12)];
  for (const s of [-1, 1]) {
    const x = s * hw;
    fr.push(tube([x, H, 0], [x, H, top], r2, 8),              // 顶部后撑横杆
      tube([x, H, top], [x, y0, base], r2, 8),                   // 侧面斜撑落地
      tube([x, y0, 0], [x, y0, base], r2, 8),                    // 底框侧杆
      tube([x, H * 0.45, 0], [x, y0, base * 0.55], r2 * 0.8, 6)); // 门柱—底框加劲斜撑
  }
  fr.push(tube([-hw, y0, base], [hw, y0, base], r2, 8), tube([-hw, H, top], [hw, H, top], r2 * 0.55, 6));   // 底框后杆、后部挂网横杆
  const net = [quad4([-hw, H, 0], [hw, H, 0], [hw, H, top], [-hw, H, top]),           // 顶网
    quad4([-hw, H, top], [hw, H, top], [hw, y0, base], [-hw, y0, base])];               // 后网（挂在后框上）
  for (const s of [-1, 1]) net.push(quad4([s * hw, y0, 0], [s * hw, H, 0], [s * hw, H, top], [s * hw, y0, base]));   // 侧网
  return { frame: merge(fr), net: merge(net) };
}
function buildSmallGoal() { const G = CONFIG.eightPitches.goal; return buildGoalGeo({ width: G.width, height: G.height, top: G.depth, base: G.base || G.depth * 1.25, tube: G.tube }); }

/* v7 中圈校徽（网络航拍 + 用户确认 + 用户提供校徽原图）：程序化 CanvasTexture——红色菱形底（四角略圆）托白色飞燕/书页形（内含镂空红色“S”）+ 左上四角星 + 底部“1949”。
 * 白色图形轮廓：按用户提供的校徽原图中心图形逐点描出（描形一次性离线完成，此处只存折线坐标，页面不嵌入任何图片）；不含圆形版外圈文字与云纹底。
 * 坐标为 1024 × 512 画布像素（菱形四角 = 上中、右中、下中、左中）；各环以 evenodd 填充，内环即镂空的红色 S。 */
const EMBLEM_RINGS = '804,254 683,292 630,305 626,291 618,276 607,269 589,264 588,259 617,240 687,176 689,173 645,142 608,120 569,106 544,103 540,121 530,140 516,162 488,193 461,215 438,230 417,241 381,250 333,250 290,241 238,220 238,222 281,269 322,306 348,326 382,348 426,372 426,376 399,376 355,373 316,368 287,360 272,355 252,343 248,325 245,321 238,318 231,318 225,321 221,328 220,334 236,347 269,364 311,381 346,392 391,403 424,408 448,410 494,410 514,408 514,406 483,397 437,379 436,374 476,368 511,356 527,348 540,338 549,327 550,318 584,314 631,305 631,315 626,329 620,343 602,368 591,380 576,390 549,402 532,406 532,408 553,412 581,415 609,415 706,402 705,391 708,374 716,350 723,336 744,310 777,279 803,257;647,176 647,183 641,189 631,189 620,181 584,187 564,193 544,202 527,216 524,223 522,231 525,238 532,245 549,254 580,260 579,265 562,272 528,281 507,285 507,287 527,296 542,307 549,314 549,319 524,320 475,315 441,308 395,294 395,290 448,290 497,285 497,283 480,272 471,263 466,250 469,234 477,221 491,208 508,196 532,183 565,172 603,165 635,165 642,169;475,97 473,97 469,105 461,111 461,114 469,122 471,133 473,133 478,122 485,115';
function emblemTexture() {
  const W = 1024, H = 512, c = cnv(W, H), x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  const P = [[W / 2, 16], [W - 16, H / 2], [W / 2, H - 16], [16, H / 2]];
  x.fillStyle = '#d0202a'; x.strokeStyle = '#d0202a'; x.lineJoin = 'round'; x.lineWidth = 30;
  x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); x.stroke();
  const path = new Path2D();
  for (const ring of EMBLEM_RINGS.split(';')) { const pts = ring.split(' ').map(q => q.split(',').map(Number)); pts.forEach(([a, b], i) => i ? path.lineTo(a, b) : path.moveTo(a, b)); path.closePath(); }
  x.fillStyle = '#fbf3f1'; x.fill(path, 'evenodd');
  x.font = 'bold 34px "Noto Sans", "Arial", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('1949', 517, 455);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t;
}

function buildField() {
  const F = CONFIG.field, hl = F.length / 2, hw = F.width / 2, lw = F.lineWidth, R0 = TK.R0;
  registerPart({ id: 'field', name: '足球场（人造草坪）', parent: 'zone.sport', category: '场地', basis: BASIS.PHOTO,
    desc: `跑道内场为绿色人造草坪，深浅相间割草条纹与白色标线（实拍照片 L044）。依据（场地划分）：用户确认——以 11 人制大场中线为界横向均分为东、西 ${CONFIG.eightPitches.count} 片八人制场地，无专用标线，仅以球门体现：每片在南、北边线附近各一座 5 × 2 m 八人制球门（共 ${CONFIG.eightPitches.count * 2} 座）。地面只保留 11 人制白色标线。`,
    craft: '基层：素土 → 级配碎石 → 沥青/水稳层（含盲沟）；面层：弹性垫层 → 草毯 → 填充。' });

  // v7（网络航拍）：草坪只铺到 |x| ≤ turfHalfLen（端线外约 2.5 m），两端半圆区为红色塑胶面层
  const HL = CONFIG.events.turfHalfLen, rIn = R0 - CONFIG.track.kerbWidth - CONFIG.track.drainWidth, inner = stadiumPts(rIn, 64);
  const shapeOf = P => { const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)))); g.rotateX(-Math.PI / 2); return g; };
  const tg = shapeOf(clipPolyX(inner, -HL, HL));
  registerPart({ id: 'field.turf', parent: 'field', name: '人造草坪面层', basis: BASIS.PHOTO + ' + 网络航拍',
    desc: `深浅相间条纹（条宽约 ${F.stripeWidth} m，照片估计 3–4 m）；条纹与场地长轴垂直（网络航拍）。v7：按网络航拍，草坪铺到端线外约 ${(HL - hl).toFixed(1)} m（|x| ≤ ${HL} m），两端半圆区改为红色塑胶面层。`, craft: MATLIB.turf.craft, material: ['turf', 'infill'],
    object: mesh(tg, M.turf, { cast: false }) });
  const dG = [shapeOf(clipPolyX(inner, HL, 1e3)), shapeOf(clipPolyX(inner, -1e3, -HL))]; dG.forEach(g => g.translate(0, 0.002, 0));
  registerPart({ id: 'field.dzones', parent: 'field', name: '两端半圆区红色塑胶面层', basis: '网络航拍照片', desc: `网络航拍（aerial_field_emblem）可见跑道两端半圆区（草坪端线外侧）为与跑道同色的红色塑胶面层，东半圆区内有一块绿色扇形投掷落地区。`, craft: MATLIB.epdm.craft, material: ['epdm'],
    object: mesh(merge(dG), M.epdm, { cast: false }) });

  // 近景草丝（InstancedMesh）
  {
    const blades = 56, pos = [], col = [], idx = [];
    for (let i = 0; i < blades; i++) {
      const x = rr(-0.25, 0.25), z = rr(-0.25, 0.25), h = rr(0.035, 0.06), a = rr(0, Math.PI), w = 0.006, lean = rr(-0.015, 0.015), lz = rr(-0.015, 0.015);
      const cx = Math.cos(a) * w, cz = Math.sin(a) * w, b = i * 3;
      pos.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + lean, h, z + lz);
      const g0 = rr(0.55, 0.75); col.push(g0 * 0.55, g0 * 0.75, g0 * 0.4, g0 * 0.55, g0 * 0.75, g0 * 0.4, 1, 1, 1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 1); // 双面（两面法线都朝上，避免背面发黑）
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // 朝上法线，避免背光发黑
    const mats = [], cols = [];
    const EP = CONFIG.eightPitches, pw8 = F.length / EP.count, areas = [];
    for (let i = 0; i < EP.count; i++) { const c = -F.length / 2 + pw8 * (i + 0.5); areas.push([c - 7, -7, c + 7, 7], [c - 6, 28, c + 6, 33.3], [c - 6, -33.3, c + 6, -28]); }
    const c1 = new THREE.Color(0x4d8d3c), c2 = new THREE.Color(0x63a24c);
    for (const [x0, z0, x1, z1] of areas) for (let x = x0 + 0.25; x < x1; x += 0.5) for (let z = z0 + 0.25; z < z1; z += 0.5) {
      mats.push(TRS(x, 0, z, Math.floor(rand() * 4) * Math.PI / 2, [1, rr(0.85, 1.2), 1]));
      cols.push(Math.floor((x + hl) / F.stripeWidth) % 2 ? c2 : c1);
    }
    BLADE_GEO = g;
    const im = instanced(g, M.turfBlade, mats, { cast: false, colors: cols });
    im.name = 'grassBlades';
    registerPart({ id: 'field.blades', parent: 'field', name: '近景草丝（中圈/球门区）', basis: BASIS.STD,
      desc: '在两片八人制场地的中圈及两端球门区以实例化草叶表现草丝绒感；相机远离时自动隐藏以保证性能。', craft: MATLIB.turf.craft, object: im });
  }

  // 11 人制白色标线（唯一一套地面标线；八人制场地无专用标线，用户确认）
  const EP = CONFIG.eightPitches, L = [];
  L.push(bandRect(-hl, -hw, hl, -hw + lw), bandRect(-hl, hw - lw, hl, hw), bandRect(-hl, -hw, -hl + lw, hw), bandRect(hl - lw, -hw, hl, hw));
  {
    L.push(bandRect(-lw / 2, -hw, lw / 2, hw));
    L.push(arcBand(0, 0, F.centerCircle - lw, F.centerCircle, 0, Math.PI * 2, 0.006, 120), disc(0, 0, 0.11, 0.0065));
    const [pw, pd] = F.penaltyArea, [gw, gd] = F.goalArea;
    for (const s of [-1, 1]) {
      const gl = s * hl, X = v => s * v, xa = hl - pd, xg = hl - gd;
      L.push(bandRect(Math.min(X(xa), X(xa + lw)), -pw / 2, Math.max(X(xa), X(xa + lw)), pw / 2));
      L.push(bandRect(Math.min(X(xa), gl), -pw / 2, Math.max(X(xa), gl), -pw / 2 + lw), bandRect(Math.min(X(xa), gl), pw / 2 - lw, Math.max(X(xa), gl), pw / 2));
      L.push(bandRect(Math.min(X(xg), X(xg + lw)), -gw / 2, Math.max(X(xg), X(xg + lw)), gw / 2));
      L.push(bandRect(Math.min(X(xg), gl), -gw / 2, Math.max(X(xg), gl), -gw / 2 + lw), bandRect(Math.min(X(xg), gl), gw / 2 - lw, Math.max(X(xg), gl), gw / 2));
      L.push(disc(X(hl - F.penaltySpot), 0, 0.11, 0.0065));
      const ha = Math.acos((pd - F.penaltySpot) / F.centerCircle), ac = s > 0 ? Math.PI : 0;
      L.push(arcBand(X(hl - F.penaltySpot), 0, F.centerCircle - lw, F.centerCircle, ac - ha, ac + ha, 0.006, 40));
    }
    for (const [cx, cz, a0] of [[-hl, -hw, 0], [hl, -hw, Math.PI / 2], [hl, hw, Math.PI], [-hl, hw, Math.PI * 1.5]])
      L.push(arcBand(cx, cz, F.cornerArc - lw, F.cornerArc, a0, a0 + Math.PI / 2, 0.006, 12));
  }
  registerPart({ id: 'field.lines', parent: 'field', name: '11 人制标线（白）', basis: BASIS.STD,
    desc: `105 × 68 m；中圈半径 9.15 m，罚球区 16.5 m，球门区 5.5 m，罚球点 11 m，角球弧 1 m，线宽 ${lw * 100} cm。照片（L044）可见白色标线，具体尺寸按规范推定。场上唯一一套地面标线：八人制场地无专用标线（用户确认），原黄色小场标线已删除。`, craft: MATLIB.turfLine.craft,
    object: mesh(merge(L), M.turfLine, { cast: false }) });

  const centers = [], pW = F.length / EP.count;
  for (let i = 0; i < EP.count; i++) centers.push(-hl + pW * (i + 0.5));
  if (!M.netBig) M.netBig = mat('net', { map: retile(TEX.net, 0.42), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8, color: 0xffffff });
  const goalStyle = '白色圆钢管门框（喷塑）+ 落地后撑框架（门柱顶向后水平伸出的顶部后撑横杆、两侧斜撑落地、底部方框）+ 白色大网眼球网，网挂在后框上（用户照片 field_north_stand.jpg + 用户确认）';
  // v7：11 人制标准球门（东、西端线中点各 1 座）
  const BG = CONFIG.bigGoal, bg = buildGoalGeo(BG);
  registerPart({ id: 'field.goals11', parent: 'field', name: '11 人制标准球门（2 座）', category: '分组', basis: '用户照片 + 用户确认',
    desc: `依据：用户照片（field_north_stand.jpg）+ 用户确认。大场东、西端线中点各一座 ${BG.width} × ${BG.height} m 标准球门，门口朝场内；${goalStyle}。顶部后撑横杆向后伸约 ${BG.top} m，侧面斜撑落地点距门线约 ${BG.base} m；管径约 ${BG.tube * 1000} mm（推定）。`, craft: MATLIB.steelWhite.craft });
  for (const [s, nm] of [[-1, '西'], [1, '东']]) {
    const g = new THREE.Group(); g.position.set(s * hl, 0, 0); g.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    const gid = `field.goals11.${s > 0 ? 'e' : 'w'}`;
    registerPart({ id: gid, parent: 'field.goals11', name: `${nm}端球门`, category: '分组', object: g });
    registerPart({ id: gid + '.frame', parent: gid, name: '门框与落地后撑框', desc: '前立柱 + 横梁 + 顶部后撑横杆 + 侧面斜撑 + 底部方框，白色圆钢管。', craft: MATLIB.steelWhite.craft, object: mesh(bg.frame, M.steelWhite) });
    registerPart({ id: gid + '.net', parent: gid, name: '球网', desc: '白色 PE 大网眼球网，覆盖顶、后、两侧，挂在后框上。', craft: MATLIB.net.craft, object: mesh(bg.net, M.netBig, { cast: true, receive: false }) });
  }
  // 八人制球门：每片在南、北边线附近（该片东西向中点）各 1 座，门口朝场内
  registerPart({ id: 'field.goals', parent: 'field', name: `八人制球门（${EP.count * 2} 座）`, category: '分组', basis: '用户确认 + 用户照片',
    desc: `依据：用户确认。以 11 人制大场中线为界分为东、西 ${EP.count} 片八人制场地（无专用标线，仅以球门体现）；每片在南、北边线附近（该片东西向中点）各一座 ${EP.goal.width} × ${EP.goal.height} m 八人制球门，南北相对、门口朝场内，共 ${EP.count * 2} 座。v7：样式改为与 11 人制门相同——${goalStyle}；尺寸不变。`, craft: MATLIB.steelWhite.craft });
  const sg = buildSmallGoal();
  const names = EP.count === 2 ? ['西片', '东片'] : centers.map((_, i) => `第 ${i + 1} 片`);
  centers.forEach((c, i) => {
    const pid = `field.goals.p${i}`;
    registerPart({ id: pid, parent: 'field.goals', name: `${names[i]}球门`, category: '分组' });
    for (const [s, nm] of [[-1, '北'], [1, '南']]) {
      const g = new THREE.Group(); g.position.set(c, 0, s * (hw - EP.goalInset)); g.rotation.y = s > 0 ? 0 : Math.PI;
      const gid = `${pid}.${s > 0 ? 's' : 'n'}`;
      registerPart({ id: gid, parent: pid, name: `${names[i]}${nm}球门`, category: '分组', object: g });
      registerPart({ id: gid + '.frame', parent: gid, name: '门框与落地后撑框', desc: '前立柱 + 横梁 + 顶部后撑横杆 + 侧面斜撑 + 底部方框，白色圆钢管。', craft: MATLIB.steelWhite.craft, object: mesh(sg.frame, M.steelWhite) });
      registerPart({ id: gid + '.net', parent: gid, name: '球网', desc: '白色 PE 大网眼球网，覆盖顶、后、两侧。', craft: MATLIB.net.craft, object: mesh(sg.net, M.netBig, { cast: true, receive: false }) });
    }
  });

  // v7：中圈校徽（彩色人造草拼图，贴地略高于草坪 1 cm）
  const EM = CONFIG.emblem, eg = new THREE.PlaneGeometry(EM.dx, EM.dz); eg.rotateX(-Math.PI / 2); if (EM.faceNorth) eg.rotateY(Math.PI); eg.translate(0, 0.01, 0);
  const emMat = mat('turf', { map: emblemTexture(), alphaTest: 0.5, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  registerPart({ id: 'field.emblem', parent: 'field', name: '中圈校徽', basis: '网络航拍照片 + 用户确认 + 用户提供校徽原图',
    desc: `依据：网络航拍照片（aerial_field_emblem）+ 用户确认 + 用户提供校徽原图（中心图形）。中圈正中一块彩色人造草拼图校徽：红色菱形底（东西向对角线约 ${EM.dx} m、南北向约 ${EM.dz} m，约占中圈直径的 55 %，一角指向场地长轴），托白色飞燕/书页形，内含红色“S”，左上一颗四角星，底部白色“1949”；不带圆形版外圈文字与云纹底。图案朝向：从北侧主楼看去为正（${EM.faceNorth ? '当前设置' : '当前设置为从南侧看为正'}，CONFIG.emblem.faceNorth 可切换）。中线、中点在校徽处被覆盖（与航拍一致）。图形为程序化绘制（按原图描形的折线），页面不嵌入图片。`,
    craft: '与草坪同规格的红、白色人造草按图案裁切拼接，背面接缝带 + 胶粘，再统一填充石英砂与橡胶颗粒。', material: ['turf'], object: mesh(eg, emMat, { cast: false }) });
}
