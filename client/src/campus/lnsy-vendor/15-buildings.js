/* ============================ 各栋建筑（轮廓来自地图，外观依据照片/推定） ============================ */
const NIGHT_SPOTS = [];   // 夜间射灯/补光 {pos, target, color, intensity, angle, dist}
function textMat(text, { color = '#d9b45a', key = 'gold', weight = 800, size = 160, vertical = false, emissive = 0x8a6420, night = [0.1, 1.0], metal = 0.85, brush = null, stroke = 0 } = {}) {
  // brush: 'BRUSH' | 'KAI' → 书法字（字体就绪后重绘，见 03-textures loadBrushFonts）
  const t = vertical ? text.split('').join('\n') : text, fam = brush === 'KAI' ? KAI : brush ? BRUSH : FONT;
  const c = textCanvas(t, { size, color, bg: null, pad: brush ? 24 : 12, weight: brush ? 400 : weight, border: null, font: brush ? fam.split(',').slice(1).join(',') : FONT, stroke });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = MAX_ANISO;
  if (brush) brushCanvasJob(c, text, fam, [tx]);
  const m = mat(key, { map: tx, alphaTest: 0.45, metalness: metal, roughness: 0.3, emissive, emissiveMap: tx, side: THREE.DoubleSide });
  nightEmissive(m, night[0], night[1]);
  return { mat: m, aspect: c.width / c.height };
}
/* 竖直文字面板：中心 (x,y,z)，朝向法线 n，高 h */
function textPlane(text, x, y, z, n, h, opts = {}) {
  const { mat: m, aspect } = textMat(text, opts);
  const g = new THREE.PlaneGeometry(h * aspect, h);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1])));
  g.translate(x, y, z);
  const ms = mesh(g, m, { cast: true, receive: false }); ms.userData.noAO = true; return ms;
}
function faceDir(faces, dir, pick = 'longest', near) {
  let best = null, bs = -1e9;
  for (const f of faces) { if (f.y0 > 0 || f.hole) continue; const d = f.n[0] * dir[0] + f.n[1] * dir[1]; if (d < 0.85) continue;
    const sc = near ? -Math.hypot((f.a[0] + f.b[0]) / 2 - near[0], (f.a[1] + f.b[1]) / 2 - near[1]) : f.len; if (sc > bs) { bs = sc; best = f; } }
  return best;
}
function facePoint(f, t, out = 0) { return [f.a[0] + (f.b[0] - f.a[0]) * t + f.n[0] * out, f.a[1] + (f.b[1] - f.a[1]) * t + f.n[1] * out]; }
function zoneOf(id) { return { main: 'zone.teach', tech: 'zone.teach', hall: 'zone.teach', art: 'zone.teach', intl: 'zone.teach', senior3: 'zone.teach', old1: 'zone.teach', library: 'zone.teach', staff: 'zone.teach', gym: 'zone.sport', canteen: 'zone.life' }[id] || 'zone.life'; }
function bRoot(key, extra) { const c = CONFIG.buildings[key]; registerPart({ id: 'b.' + key, parent: zoneOf(key), name: c.name, category: '建筑', ...extra }); return 'b.' + key; }

function buildZones() {
  registerPart({ id: 'zone.teach', name: '教学区', category: '区域', basis: BASIS.MAP, desc: '主教学楼、科技楼、礼堂、图书馆、艺术楼、国际部、高三楼、1 号楼、教工活动中心（地图轮廓）。' });
  registerPart({ id: 'zone.sport', name: '运动区', category: '区域', basis: BASIS.MAP, desc: '操场（400 m 跑道 + 足球场）、体育馆、篮球/排球/网球/羽毛球场、器材房、灯杆。' });
  registerPart({ id: 'zone.life', name: '生活区', category: '区域', basis: BASIS.MAP, desc: '食堂、学生宿舍、小卖部及附属建筑。' });
  registerPart({ id: 'zone.garden', name: '园林与雕塑', category: '区域', basis: BASIS.MAP, desc: '明心亭园林、雷锋雕像、车向忱雕像、青春时代、爱因斯坦门、老校门、学子广场、升旗台。' });
  registerPart({ id: 'zone.ground', name: '道路、绿化与围墙', category: '区域', basis: BASIS.MAP, desc: '校内道路（地图 path*）、城市道路（street*）、草坪与树木、围墙（boundary）、主校门。' });
  registerPart({ id: 'zone.city', name: '校外环境（背景）', category: '区域', basis: BASIS.PHOTO, desc: '西侧黄河南大街、南侧城市道路，校外 7–25 层住宅（背景，可隐藏）。' });
}

/* —————————————— 主教学楼 —————————————— */
function buildMainBuilding() {
  const C = CONFIG.buildings.main, P = WP(C.poly), my = 870, fh = C.fh;
  const id = bRoot('main', { basis: BASIS.PHOTO,
    desc: `依据：实拍照片 O001 L013 L014 L017 L021（外观）、L018 L016 L015 L012 L020（室内）；尺寸推定。位于操场正北，南立面朝操场（地图轮廓挤出）。v10 实景核对（航拍 vjshi_40s 东南俯视、bili_3s 自主楼屋顶向东）：东端向南凸出的附楼为 ${C.eastStep ? C.eastStep.floors : C.floors} 层，比主体低 2 层（原模型与主体同高，已修正）。米黄色石材干挂外墙、板缝网格清晰；东段主体 ${C.floors} 层（L013 O001 数窗行），中央塔楼约 ${C.towerFloors} 层到拱券顶（L014 L021：顶部半圆拱券框住蓝色玻璃穹顶，中部外凸弧形青色玻璃幕墙 + 每层白色栏板，底层玻璃门主入口 + 雨棚）；西段 4–5 层退台跌落（L014 左侧）；深青灰框三联窗成组、竖向窗间墙较宽，每层石材腰线；东段女儿墙上立金色单字“辽宁省实验中学”（L013 L017）；屋顶卫星锅与天线架（L017）。主入口内为两层通高大厅（可进入，见“主楼大厅”）。`,
    craft: '钢筋混凝土框架结构；外墙石材干挂（见构造剖面“石材干挂幕墙构造”）；断桥铝合金窗。' });
  const xs = s => mxToX(s, my);
  const tx0 = xs(C.tower.mx0), tx1 = xs(C.tower.mx1);
  const splits = C.westSteps.map(s => ({ x0: s.mx0 ? xs(s.mx0) : -1e4, x1: xs(s.mx1), floors: s.floors }));
  const cwM = Math.min(11, (tx1 - tx0) * 0.42) / 2 + 1.0, xcM = (tx0 + tx1) / 2;
  splits.unshift({ x0: xcM - cwM, x1: xcM + cwM, floors: C.towerFloors - 1 });   // 塔楼中段顶层后退一层（券洞内露出穹顶，L014 L021）
  splits.push({ x0: tx0, x1: tx1, floors: C.towerFloors });
  if (C.eastStep) splits.push({ x0: C.eastStep.x0, x1: 1e4, floors: C.eastStep.floors });   // v10 实景核对：东端向南凸出的附楼 4 层（航拍 vjshi_40s、bili_3s）
  const H = C.floors * fh, HT = C.towerFloors * fh;
  const towerS = (f) => f.slab.x0 >= tx0 - 0.1 && f.slab.x1 <= tx1 + 0.1 && f.n[1] > 0.8 && !f.cut;
  // v14 门窗分区（实拍 L013 L014 O004）：E = 南立面塔楼以东主体；W = 南立面塔楼以西；T = 塔楼正面两翼；N = 其余立面（无清晰照片，沿用原窗位）
  const wTower = tx1 - tx0, eX = C.eastStep ? C.eastStep.x0 : 1e4;
  const regionOf = (f) => { if (towerS(f)) return 'T'; const fx = (f.a[0] + f.b[0]) / 2; if (f.n[1] > 0.8 && !f.cut && f.len > 5) { if (fx > tx1 && fx < eX) return 'E'; if (fx < tx0) return 'W'; } return 'N'; };
  const FR = 0x2c4a45, HD = 0x6f8382;   // 墨绿窗框 / 灰绿金属窗楣
  const WB = { h: 2.05, sill: 0.95, frame: FR, hood: HD, trimColor: 0xd9ccb3, surround: false, tint: [0.56, 0.64, 0.62] };
  const res = buildMass({ id, poly: P, floors: C.floors, fh, splits, wall: M.beige, trim: M.beigeTrim, parapet: 1.2,
    wins: [
      { ...WB, region: 'E', hoodOn: true, w: 2.7, bay: 7.8, pair: true, gap: 3.35, cols: 4, rowsAt: [0.3, 0.74], hoodBox: 0.34 },
      { ...WB, region: 'E', hoodOn: false, w: 2.7, bay: 7.8, pair: true, gap: 3.35, cols: 4, rowsAt: [0.3, 0.74] },
      { ...WB, region: 'W', hoodOn: true, w: 1.6, bay: 6.1, pair: true, gap: 2.4, cols: 2, rowsAt: [0.74], hoodBox: 0.34 },
      { ...WB, region: 'W', hoodOn: false, w: 1.6, bay: 6.1, pair: true, gap: 2.4, cols: 2, rowsAt: [0.74] },
      { ...WB, region: 'T', hoodOn: true, w: 1.7, cols: 2, rowsAt: [0.74], hoodBox: 0.34, slotsFn: (len) => [len * 0.27, len * 0.73] },
      { ...WB, region: 'N', hoodOn: true, w: 2.35, bay: 3.9, cols: 3, rowsAt: [0.74], hoodBox: 0.34 }],
    winDesc: 'v14（对照实拍 L013 L014 O004 重做）：墨绿色窗框，窗上方为灰绿色金属窗楣盒，窗洞无浅色窗套、只有一道薄窗台石；玻璃偏深、可见室内白色窗帘，夜间随机约 40 % 亮灯。南立面东段：每开间两樘宽窗并排（每樘约 2.7 × 2.05 m，4 列 × 3 排分格，两窗间为窄窗间墙、开间之间为宽墙垛，L013 O004）；次顶层窗上方为一道通长石材挑檐线、顶层窗上方为通长深色金属带（L013）。塔楼以西：每开间两樘窄窗（约 1.6 m 宽，L014）。塔楼弧形窗带两侧各两列单窗（L014）。北、东、西立面没有清晰照片，沿用原窗位（约 2.35 m 宽三扇窗），只换成同一套框色与窗楣。开间、窗宽由照片按层高 3.6 m 折算，属推定。',
    doorMat: mat('glass', { color: 0x1c2627, roughness: 0.15, metalness: 0.6 }),
    doors: [{ dir: [0, 1], near: [(tx0 + tx1) / 2, -80], w: 9.6, h: 3.4, canopy: false }, { dir: [0, -1], near: [xs(545), -112], w: 3, h: 3 }, { dir: [-1, 0], w: 2.4, h: 2.9 }],
    skipWin: (f) => false,
    winFilter: (f, fl, u, sp) => { const r = regionOf(f); if (r !== sp.region) return false;
      if (r === 'T') return !(f.slab.x0 < xcM && f.slab.x1 > xcM) && fl <= C.towerFloors - 2;   // 只在弧形窗带两侧的翼墙上开窗，中段（幕墙）不开
      const plain = r === 'E' ? fl >= f.f1 - 2 : r === 'W' ? fl >= f.f1 - 1 : false;   // 次顶层/顶层不设窗楣盒（改为通长挑檐线 + 深色带）
      return sp.hoodOn === !plain; },
    wallDesc: '米黄色石材干挂板，1200 × 600 mm 板块，板缝深色网格（实拍照片）。', register: true, compBasis: BASIS.PHOTO });
  // 南立面塔楼段（最南面）
  const tf = res.faces.filter(towerS).sort((a, b) => b.len - a.len)[0];
  const extra = [], glassG = [], tealG = [], rails = [], bandG = [], doorFr = [];
  // v14：东段/西段南立面——次顶层窗上通长石材挑檐线、顶层窗上通长深色金属带（L013 L014）
  for (const f of res.faces) { const r = regionOf(f); if (r !== 'E' && r !== 'W') continue; if (f.y0 > 0 || f.f1 < 3) continue;
    const yT = (f.f1 - 1) * fh;
    extra.push(edgeBox(f.a, f.b, f.n, 0, 0.2, yT - 0.5, yT - 0.06, 0), edgeBox(f.a, f.b, f.n, 0, 0.26, yT - 0.06, yT + 0.06, 0));
    bandG.push(edgeBox(f.a, f.b, f.n, 0, 0.05, yT + WB.sill + WB.h + 0.02, yT + WB.sill + WB.h + 0.36, 0)); }
  let spG = [], frG = [];
  if (tf) {
    const zf = (tf.a[1] + tf.b[1]) / 2, xc = (tx0 + tx1) / 2, wT = tx1 - tx0;
    buildMainHall(id, xc, zf);   // 主楼大厅（可进入，15b-mainhall.js）
    // v5（对照 L014 L021）：塔楼正面中部一段浅弧形外凸玻璃幕墙（弦长约 0.42 塔宽、凸出约 1.3 m，弦两端落在墙面上，不是独立圆柱）。
    // 1–(TB-2) 层每层 = 下部浅青灰铝栏板（层间水平带）+ 上部窗带（深青灰竖梃 + 横档，玻璃带窗帘/反光）；第 TB-1 层为弧形石材实墙带；两侧石材竖向墙垛
    const chord = Math.min(11, wT * 0.42), sag = 1.3, R = (chord * chord / 4 + sag * sag) / (2 * sag), zc = zf + sag - R, ha = Math.asin(chord / 2 / R);
    const TB = C.towerFloors - 1, kTop = TB - 1, arcLen = 2 * ha * R, a0 = Math.PI / 2 - ha, a1 = Math.PI / 2 + ha;
    const arcCyl = (r, y0, y1) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 48, 1, true, -ha, 2 * ha); g.translate(xc, (y0 + y1) / 2, zc); return g; };   // θ 从 +Z 起算
    for (let k = 1; k < kTop; k++) {
      const yk = k * fh, ys0 = yk + 1.3;
      spG.push(arcCyl(R + 0.06, yk - 0.05, ys0));                      // 层间栏板（浅青灰铝板）
      tealG.push(arcCyl(R - 0.06, ys0, yk + fh - 0.05));                // 窗带玻璃
      frG.push(arcSolid(xc, zc, R - 0.08, R + 0.1, a0, a1, ys0 - 0.02, ys0 + 0.06, 48),            // 窗带下框
               arcSolid(xc, zc, R - 0.08, R + 0.1, a0, a1, yk + fh - 0.12, yk + fh - 0.04, 48),    // 窗带上框
               arcSolid(xc, zc, R - 0.08, R + 0.04, a0, a1, yk + fh - 0.62, yk + fh - 0.58, 48));  // 上悬窗横档
      rails.push(arcSolid(xc, zc, R + 0.04, R + 0.14, a0, a1, yk - 0.06, yk + 0.02, 48));           // 栏板底部白色收边
    }
    // 竖梃：约 1.2 m 一根，贯通 1–(TB-2) 层
    const nM = Math.max(6, Math.round(arcLen / 1.2));
    for (let i = 0; i <= nM; i++) { const a = a0 + (a1 - a0) * i / nM, ca = Math.cos(a), sa = Math.sin(a), px = xc + ca * R, pz = zc + sa * R;
      const g = B(-0.045, 0.045, fh, kTop * fh, -0.07, 0.11); g.rotateY(Math.atan2(ca, sa)); g.translate(px, 0, pz); frG.push(g); }
    // 顶部弧形石材实墙带（第 TB-1 层，L014 穹顶拱券下方）+ 底层入口上方弧形楼板
    extra.push(arcSolid(xc, zc, R - 0.4, R + 0.08, a0, a1, kTop * fh - 0.05, TB * fh, 48), arcSolid(xc, zc, R - 0.4, R + 0.2, a0, a1, fh - 0.2, fh + 0.05, 48));
    M.bayGlass.map.repeat.set(arcLen / 2.4, 0.5); M.bayGlass.emissiveMap.repeat.set(arcLen / 2.4, 0.5);
    // 两侧实墙石材竖向墙垛（与弧形幕墙同深，框住幕墙）
    for (const s of [-1, 1]) extra.push(RB(xc + s * (chord / 2 + 0.3) - 0.75, xc + s * (chord / 2 + 0.3) + 0.75, 0, HT + 2.6, zf - 0.2, zf + 1.45, 0.05));
    // 主入口雨棚 + 柱
    // v14（L014）：雨棚改为前缘外凸的弧形石材檐板（弦长约 14 m、外凸约 2.4 m，檐口高约 0.9 m），由 4 根方柱支承；底层为退入的深色玻璃门，墨绿门框分格
    { const cwC = 7.0, dC = 4.2, sagC = 2.4, Rc = (cwC * cwC + sagC * sagC) / (2 * sagC), haC = Math.asin(cwC / Rc), shp = new THREE.Shape();
      shp.moveTo(-cwC - 1.2, 0); shp.lineTo(-cwC - 1.2, -dC); shp.lineTo(-cwC, -dC);
      for (let i = 0; i <= 32; i++) { const a = -haC + 2 * haC * i / 32; shp.lineTo(Math.sin(a) * Rc, -(dC + Math.cos(a) * Rc - (Rc - sagC))); }
      shp.lineTo(cwC + 1.2, -dC); shp.lineTo(cwC + 1.2, 0); shp.lineTo(-cwC - 1.2, 0);
      const cg = new THREE.ExtrudeGeometry(shp, { depth: 0.9, bevelEnabled: false }); cg.rotateX(-Math.PI / 2); cg.translate(xc, 3.75, zf); extra.push(cg);
      const lip = new THREE.ExtrudeGeometry(shp, { depth: 0.12, bevelEnabled: false }); lip.rotateX(-Math.PI / 2); lip.scale(1.012, 1, 1.03); lip.translate(xc * (1 - 1.012), 0, zf * (1 - 1.03)); lip.translate(xc, 4.65, zf); extra.push(lip);
      for (const fx of [-0.78, -0.3, 0.3, 0.78]) { const a = fx * haC, px = xc + Math.sin(a) * (Rc - 0.6), pz = zf + dC + Math.cos(a) * (Rc - 0.6) - (Rc - sagC); extra.push(RB(px - 0.36, px + 0.36, 0, 3.75, pz - 0.36, pz + 0.36, 0.04)); }
      // 入口玻璃门的墨绿门框：竖梃约 1.6 m 一根 + 2.45 m 处横档 + 上下框
      const dw = 9.6, dh = 3.4, zD = zf + 0.07; for (let i = 0; i <= 6; i++) { const u = xc - dw / 2 + dw * i / 6; doorFr.push(B(u - 0.04, u + 0.04, 0, dh, zD, zD + 0.08)); }
      doorFr.push(B(xc - dw / 2, xc + dw / 2, 2.42, 2.5, zD, zD + 0.08), B(xc - dw / 2, xc + dw / 2, dh - 0.07, dh, zD, zD + 0.08), B(xc - dw / 2, xc + dw / 2, 0, 0.06, zD, zD + 0.08));
      for (const i of [1, 3, 5]) { const u = xc - dw / 2 + dw * i / 6; doorFr.push(B(u - 0.5, u - 0.44, 0.95, 1.25, zD + 0.08, zD + 0.13), B(u + 0.44, u + 0.5, 0.95, 1.25, zD + 0.08, zD + 0.13)); } }
    extra.push(RB(xc - 10, xc + 10, 0, 0.16, zf, zf + 8, 0.03), RB(xc - 8.5, xc + 8.5, 0.16, 0.32, zf, zf + 6.8, 0.03), RB(xc - 7, xc + 7, 0.32, 0.48, zf, zf + 5.6, 0.03));
    // 顶部（L014 L017 L021）：塔楼整体顶部女儿墙升至 HT+2.6，中段为带半圆券洞的石材顶框，券洞内露出后退的蓝色玻璃穹顶
    const cw = chord / 2 + 1.0, Ra = Math.min(cw - 0.7, 5.6), ys = HT - 3.6, hwT = wT / 2 - 0.2;
    const sh = new THREE.Shape([new THREE.Vector2(-hwT, HT), new THREE.Vector2(-cw, HT), new THREE.Vector2(-cw, ys - 0.6), new THREE.Vector2(cw, ys - 0.6), new THREE.Vector2(cw, HT), new THREE.Vector2(hwT, HT), new THREE.Vector2(hwT, HT + 2.6), new THREE.Vector2(-hwT, HT + 2.6)]);
    const hole = new THREE.Path(); hole.moveTo(Ra, ys); hole.absarc(0, ys, Ra, 0, Math.PI, false); hole.lineTo(Ra, ys); sh.holes.push(hole);
    const arch = new THREE.ExtrudeGeometry(sh, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 40 });
    arch.translate(xc, 0, zf - 0.5); extra.push(arch);
    { const ring = new THREE.TorusGeometry(Ra + 0.12, 0.16, 8, 48, Math.PI); ring.translate(xc, ys, zf + 0.95); frG.push(ring); }   // 券口深灰金属收边（L014）
    // v5：穹顶加大（底半径约 1.3 倍券洞半径，顶点高出塔顶女儿墙约 1.8 m，L014），颜色青蓝；坐落在后退一层的中段屋面鼓座上，从券洞露出
    const Rd = Ra * 1.3, Hd = HT + 4.4 - (ys + 0.6), zd = zf - 0.6 - Rd - 0.3, yt = ys + 0.6;
    extra.push(cyl(Rd + 0.25, Rd + 0.35, 1.2, xc, yt - 1.2, zd, 48));                               // 石材鼓座
    const dome = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(Rd, Hd, Rd); dome.translate(xc, yt, zd); glassG.push(dome);
    const ribs = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10 * Math.PI / 2; pts.push(new THREE.Vector3(xc + Math.cos(a) * Math.cos(t) * (Rd + 0.04), yt + Math.sin(t) * (Hd + 0.04), zd + Math.sin(a) * Math.cos(t) * (Rd + 0.04))); }
      ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.05, 4)); }
    for (const t of [0.35, 0.7]) { const r = Rd * Math.cos(t * Math.PI / 2) + 0.04, y = yt + Hd * Math.sin(t * Math.PI / 2); const ring = new THREE.TorusGeometry(r, 0.04, 4, 48); ring.rotateX(Math.PI / 2); ring.translate(xc, y, zd); ribs.push(ring); }
    frG.push(...ribs);
    frG.push(cyl(0.35, 0.5, 0.5, xc, yt + Hd - 0.12, zd, 12));
    NIGHT_SPOTS.push({ pos: [xc, 0.5, zf + 22], target: [xc, 18, zf], color: 0xffe2b8, intensity: 120, angle: 0.45, dist: 70 });
  }
  // 金色单字（东段女儿墙上，L013：七个字分立、间距大，各有背架）
  const gx0 = xs(C.goldTextMx[0]), gx1 = xs(C.goldTextMx[1]);
  const southFaces = res.faces.filter(f => f.n[1] > 0.8 && f.y0 === 0 && (f.a[0] + f.b[0]) / 2 > gx0 && (f.a[0] + f.b[0]) / 2 < gx1);
  let goldMesh = null;
  if (southFaces.length) {
    const f = southFaces.sort((a, b) => b.len - a.len)[0], z = (f.a[1] + f.b[1]) / 2;
    const txt = '辽宁省实验中学', hC = 3.2, g = new THREE.Group(), sup = [];
    for (let i = 0; i < txt.length; i++) {
      const cx = lerp(gx0 + 2, gx1 - 2, i / (txt.length - 1));
      g.add(textPlane(txt[i], cx, H + 1.25 + hC / 2, z - 0.15, [0, 1], hC * 1.2, { color: '#e2bb5c', weight: 900, brush: 'BRUSH', stroke: 0.03 }));
      sup.push(B(cx - 1.4, cx + 1.4, H + 1.2, H + 1.32, z - 0.6, z - 0.3), B(cx - 1.1, cx - 1.02, H + 1.2, H + 1.2 + hC, z - 0.45, z - 0.37), B(cx + 1.02, cx + 1.1, H + 1.2, H + 1.2 + hC, z - 0.45, z - 0.37), tube([cx, H + 1.2 + hC * 0.8, z - 0.4], [cx, H + 1.2, z - 2.2], 0.04, 5));
    }
    g.add(mesh(merge(sup), M.steelDark)); goldMesh = g;
    NIGHT_SPOTS.push({ pos: [(gx0 + gx1) / 2, H - 2, z + 16], target: [(gx0 + gx1) / 2, H + 3, z], color: 0xffe0a8, intensity: 60, angle: 0.6, dist: 70 });
  }
  // 卫星接收锅（屋顶西侧）
  const wx = xs(495), wz = MW(495, 870)[1] - 4, yr = 5 * fh;
  const dishG = []; { const d = new THREE.SphereGeometry(1.6, 24, 8, 0, Math.PI * 2, 0, 0.6); d.rotateX(-Math.PI / 2 - 0.7); d.translate(wx, yr + 2.6, wz); dishG.push(d);
    dishG.push(tube([wx, yr, wz], [wx, yr + 2.0, wz], 0.1), tube([wx, yr + 2.6, wz], [wx, yr + 3.8, wz + 1.5], 0.03), RB(wx - 0.8, wx + 0.8, yr, yr + 0.3, wz - 0.8, wz + 0.8, 0.03)); }
  // 天线架（L017：屋顶格构天线塔架）
  const ant = [];
  for (const [ax, ay, az, hh] of [[xs(505) + 2, H, -100, 5.5], [xs(640), H, -100, 4.2]]) {
    for (const [ox, oz] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) ant.push(tube([ax + ox, ay, az + oz], [ax + ox * 0.5, ay + hh, az + oz * 0.5], 0.04, 5));
    for (let k = 1; k <= 4; k++) { const y = ay + hh * k / 4.2, sc = 0.6 * (1 - 0.5 * k / 4.2); ant.push(B(ax - sc, ax + sc, y - 0.03, y + 0.03, az - sc, az + sc)); }
    ant.push(tube([ax, ay + hh, az], [ax, ay + hh + 2, az], 0.03, 5), tube([ax - 0.8, ay + hh + 1.2, az], [ax + 0.8, ay + hh + 1.2, az], 0.02, 4));
  }
  dishG.push(...ant);
  reg(id + '.tower', id, '中央塔楼：拱券 / 弧形幕墙 / 层间栏板 / 主入口', grp(mesh(merge(extra), M.beigeTrim), mesh(merge(tealG), M.bayGlass, { cast: false }), spG.length ? mesh(merge(spG), M.spandrel) : null, frG.length ? mesh(merge(frG), M.aluDark) : null, bandG.length ? mesh(merge(bandG), mat('windowFrame', { color: HD, roughness: 0.5, metalness: 0.3 }), { cast: false }) : null, doorFr.length ? mesh(merge(doorFr), mat('windowFrame', { color: FR, roughness: 0.45, metalness: 0.3 }), { cast: false }) : null, rails.length ? mesh(merge(rails), M.white) : null),
    { basis: '实拍照片 L014 L017 L021', desc: `南立面中部偏西的中央塔楼（约 ${C.towerFloors} 层到拱券顶，比东段高 2 层）：顶部半圆形石材拱券（深灰金属券口）框住青蓝色玻璃穹顶；塔楼正面中部为一段浅弧形外凸玻璃幕墙（凸出约 1.3 m，弦两端落在墙面，2–${C.towerFloors - 2} 层），每层下部为浅青灰铝栏板、白色收边，上部为深青灰竖梃分格的窗带；幕墙顶部一层为弧形石材实墙带；左右两侧为实墙石材竖向墙垛，墙垛外侧各一列单窗；底层一排玻璃门主入口 + 雨棚、台阶（L014 L017 L021）。尺寸推定。`, craft: MATLIB.curtainGlass.craft, material: ['beigeStone', 'curtainGlass', 'aluDark', 'coating'] });
  reg(id + '.dome', id, '蓝色玻璃穹顶', mesh(merge(glassG), M.blueGlass, { cast: false }), { basis: BASIS.PHOTO, desc: '塔楼顶部被半圆拱券框住的青蓝色玻璃穹顶（L014 偏青绿），底半径约为券洞的 1.3 倍、顶点高出塔顶女儿墙约 1 m，16 道钢肋 + 2 道环肋网壳，坐落在石材鼓座上（实拍照片 L014 L021）。', craft: MATLIB.blueGlass.craft, material: ['blueGlass', 'beigeStone'] });
  if (goldMesh) reg(id + '.gold', id, '金色大字“辽宁省实验中学”', goldMesh, { basis: '实拍照片 L013 L017 O004', desc: '东段屋顶女儿墙上 7 个分立的金色立体单字（字高约 3.2 m），各有钢背架，夜间受射灯照亮（L013 L017 O004）；尺寸推定。', craft: MATLIB.gold.craft, material: ['gold', 'steelPaint'] });
  reg(id + '.dish', id, '卫星接收锅与天线架', mesh(merge(dishG), M.white), { basis: '实拍照片 L017 L014', desc: '屋顶西侧卫星接收锅（L014 L017）与两座格构天线架（L017）；尺寸推定。', craft: '支架锚固于屋面结构，做防水台。', material: ['coating'] });
  return res;
}

/* —————————————— 科技楼（玻璃幕墙 + 筒形穹顶中庭） —————————————— */
const ATRIUM = {};
function buildTech() {
  const C = CONFIG.buildings.tech, P = WP(C.poly), fh = C.fh, H = C.floors * fh;
  const id = bRoot('tech', { basis: BASIS.PHOTO,
    desc: `v10 实景核对（2022 航拍 vjshi_40s/48s、2019 航拍 bili_53s）：外墙为米黄色小块面砖，南立面西端竖排金色大字 + 一道通高绿色玻璃窗缝，中段 ${C.strips} 道竖向通高绿色玻璃窗带（2 层至顶层下）、窗带之间为面砖墙垛，东段与东/西/北立面为规则方窗，顶层一圈横向窗带；屋顶中部为南北向筒形玻璃采光顶（卫星图：拱形端面朝南），周边设空调外机（原 v9 模型为通体玻璃幕墙，已按实景修正）。层数暂按 ${C.floors} 层（实景看似 6–7 层，待确认）。内部为大型钢框架玻璃筒形穹顶中庭，层层半圆形挑台环绕（仰拍照片），可进入查看。v9（用户确认）：与主教学楼之间为三楼悬空连廊（见“主教学楼—科技楼悬空连廊”），连廊下为道路。`,
    craft: '框架结构；单元式玻璃幕墙 + 石材装饰框；中庭钢拱 + 夹胶玻璃屋面。' });
  // 中庭：主体方块中心
  const box = clipPolyZ(orthoSnap(cleanPoly(P)), -1e4, MW(612, 815)[1]);
  const bb = polyBBox(box), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2, aw = C.atrium.w / 2, ad = C.atrium.d / 2;
  const hole = [[cx - aw, cz - ad], [cx + aw, cz - ad], [cx + aw, cz + ad], [cx - aw, cz + ad]];
  Object.assign(ATRIUM, { cx, cz, aw, ad, H });
  // v10：南立面（法线朝南的最长边）中段 stripZone（自西向东的比例）为竖向通高玻璃窗带区，区内 2 层—顶层下不开普通方窗
  const PB = polyBBox(P), SX = (() => { const v = P.filter(q => q[1] > PB.z1 - 2.5).map(q => q[0]); return [Math.min(...v), Math.max(...v)]; })();   // 南立面东西范围（可能由数段共线边组成）
  const southF = (f) => f.n[1] > 0.9 && !f.hole && Math.max(f.a[1], f.b[1]) > PB.z1 - 2.5;
  const tAlongWE = (f, u) => { const x = f.a[0] + (f.b[0] - f.a[0]) * u / f.len; return (x - SX[0]) / (SX[1] - SX[0]); };
  const inStrip = (f, u) => southF(f) && (() => { const t = tAlongWE(f, u); return t > C.stripZone[0] - 0.02 && t < C.stripZone[1] + 0.02; })();
  const res = buildMass({ id, poly: P, floors: C.floors, fh, wall: M.beigeTile, trim: M.beigeTrim, parapet: 1.2, holes: [hole], beltH: 0.3, beltD: 0.1,
    win: { w: 1.8, h: 2.0, sill: 0.95, bay: 4.2, frame: 0x2d4b47, trimColor: 0xd8cbad, surround: false, transom: 0.6 },
    winFilter: (f, fl, u) => !f.hole && !(inStrip(f, u) && fl >= 1 && fl < C.floors - 1) && !(southF(f) && tAlongWE(f, u) < 0.1),
    doors: [{ dir: [-1, 0], w: 4.5, h: 3.6 }, { dir: [0, -1], w: 4, h: 3.6 }], compBasis: '航拍 vjshi_40s/48s、bili_53s',
    wallDesc: '米黄色小块外墙面砖（约 100 × 100 mm 方格），每层设米黄石材腰线（v10 实景核对：航拍 vjshi_40s/48s、bili_53s）。',
    winDesc: '深绿灰色铝框方窗（每开间一樘），顶层一圈；南立面中段 2 层—顶层下改为竖向通高绿色玻璃窗带（见“南立面竖向玻璃窗带”）。' });
  // 南立面竖向通高绿色玻璃窗带 + 墙垛（v10）
  const fins = [], stripG = [];
  for (const f of res.faces) {
    if (!southF(f)) continue;
    const fx0 = Math.min(f.a[0], f.b[0]), fx1 = Math.max(f.a[0], f.b[0]), xw = SX[0], L = SX[1] - SX[0], zAt = (x) => f.a[1] + (f.b[1] - f.a[1]) * (x - f.a[0]) / (f.b[0] - f.a[0]), z = (f.a[1] + f.b[1]) / 2 + f.n[1] * 0.06;
    const xa = xw + L * C.stripZone[0], xb = xw + L * C.stripZone[1], pitch = (xb - xa) / C.strips, sw = pitch * 0.5, y0 = fh + 0.4, y1 = (C.floors - 1) * fh - 0.4;
    const inF = (x) => x > fx0 + 0.3 && x < fx1 - 0.3;
    for (let k = 0; k < C.strips; k++) { const xc = xa + pitch * (k + 0.5); if (!inF(xc)) continue;
      stripG.push(wallQuad([xc - sw / 2, z], [xc + sw / 2, z], y0, y1, [0, 1]));
      for (let j = 1; j < 6; j++) stripG.push(B(xc - sw / 2, xc + sw / 2, y0 + (y1 - y0) * j / 6 - 0.04, y0 + (y1 - y0) * j / 6 + 0.04, z, z + 0.08)); }
    for (let k = 0; k <= C.strips; k++) { const xc = xa + pitch * k; if (inF(xc)) fins.push(B(xc - 0.35, xc + 0.35, 0, f.y1 + 1.2, zAt(xc) - 0.02, zAt(xc) + 0.4)); }
    // 西端：竖向通高窗缝（大字右侧）
    const xs2 = xw + L * 0.12; if (inF(xs2)) stripG.push(wallQuad([xs2 - 0.9, z], [xs2 + 0.9, z], fh * 0.3, (C.floors - 0.3) * fh, [0, 1]));
  }
  const stripM = mat('curtainGlass', { color: 0x2f6a58, roughness: 0.08, metalness: 0.55, envMapIntensity: 1.1 });
  reg(id + '.frame', id, '南立面竖向玻璃窗带与墙垛', grp(mesh(merge(fins), M.beigeTrim), mesh(merge(stripG), stripM, { cast: false })), { basis: '航拍 vjshi_40s/48s、bili_53s', desc: `v10 实景核对：南立面中段 ${C.strips} 道竖向通高深绿色玻璃窗带（2 层至顶层下，带横向分格），窗带之间为凸出的米黄石材墙垛；西端金色竖排大字右侧一道通高窗缝。`, craft: MATLIB.beigeStone.craft, material: ['beigeStone', 'curtainGlass'] });
  // —— 中庭内部 ——
  registerPart({ id: id + '.atrium', parent: id, name: '中庭（可进入）', category: '分组', basis: BASIS.PHOTO,
    view: { pos: [cx + 3.2, 1.7, cz + 9], target: [cx - 1.5, 14, cz - 9] },
    desc: '仰拍照片：钢框架玻璃筒形穹顶覆盖中庭，各层半圆形挑台/阳台层层环绕。此处中庭平面尺寸为推定。', craft: '钢拱吊装 → 檩条 → 玻璃安装；挑台为悬挑混凝土板 + 玻璃栏板。' });
  // 地面
  const floorG = [polyFlat(hole, 0.05)];
  for (let i = 0; i < 6; i++) floorG.push(RB(cx - 5 + (i % 3) * 5 - 0.9, cx - 5 + (i % 3) * 5 + 0.9, 0.05, 0.5, cz - 6 + Math.floor(i / 3) * 12 - 0.9, cz - 6 + Math.floor(i / 3) * 12 + 0.9, 0.06));   // 树池/坐凳
  reg(id + '.atrium.floor', id + '.atrium', '中庭地面与坐凳', mesh(merge(floorG), M.granite), { desc: '花岗岩地面，散布石材树池/坐凳。', craft: MATLIB.granite.craft });
  // 挑台：内轮廓为南北两端半圆的“跑道形”
  const slabs = [], rails = [], glassR = [];
  const iw = aw - 2.6, r = iw, straight = Math.max(0, ad - 2.6 - r);
  const stad = []; for (let i = 0; i <= 24; i++) { const a = Math.PI + Math.PI * i / 24; stad.push([cx + Math.cos(a) * r, cz - straight + Math.sin(a) * r]); }
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; stad.push([cx + Math.cos(a) * r, cz + straight + Math.sin(a) * r]); }
  for (let k = 1; k < C.floors; k++) {
    const y = k * fh;
    slabs.push(extrudePoly(hole, y - 0.35, y, { holes: [stad.slice().reverse()] }));
    const pl = [...stad, stad[0]];
    for (let i = 0; i < pl.length - 1; i++) {
      const a = pl[i], b = pl[i + 1];
      rails.push(tube([a[0], y + 1.1, a[1]], [b[0], y + 1.1, b[1]], 0.035, 6));
      if (i % 2 === 0) rails.push(tube([a[0], y, a[1]], [a[0], y + 1.1, a[1]], 0.025, 5));
      const g = wallQuad(a, b, y, y + 1.05, [0, 1]); glassR.push(g);
    }
  }
  reg(id + '.atrium.balcony', id + '.atrium', '环绕挑台与栏杆', grp(mesh(merge(slabs), M.white), mesh(merge(rails), M.stainless), mesh(merge(glassR), M.curtainClear, { cast: false })),
    { desc: `${C.floors - 1} 层环形挑台，平面为南北两端半圆的跑道形，玻璃栏板 + 不锈钢扶手（照片：层层半圆形挑台）。`, craft: '悬挑混凝土板；夹胶玻璃栏板 + 不锈钢扶手，高 1.1 m。', material: ['coating', 'stainless', 'curtainGlass'] });
  // 筒形穹顶（轴线南北）
  const vault = [], skin = [];
  const R = aw + 0.2, y0 = H + 0.4, len = 2 * ad + 0.4;
  for (let z = cz - ad; z <= cz + ad + 0.01; z += 3) { const pts = []; for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push(new THREE.Vector3(cx + Math.cos(a) * R, y0 + Math.sin(a) * R, z)); } vault.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.12, 6)); }
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; vault.push(tube([cx + Math.cos(a) * R, y0 + Math.sin(a) * R, cz - ad], [cx + Math.cos(a) * R, y0 + Math.sin(a) * R, cz + ad], 0.07, 5)); }
  vault.push(B(cx - aw - 0.5, cx - aw + 0.3, H, y0 + 0.2, cz - ad, cz + ad), B(cx + aw - 0.3, cx + aw + 0.5, H, y0 + 0.2, cz - ad, cz + ad));
  const sk = new THREE.CylinderGeometry(R - 0.05, R - 0.05, len, 32, 1, true, -Math.PI / 2, Math.PI); sk.rotateX(-Math.PI / 2); sk.translate(cx, y0, cz);
  // CylinderGeometry 以 +Z 为 θ=0：转到 XY 平面后半圆朝上
  skin.push(sk);
  for (const s of [-1, 1]) { const d = new THREE.CircleGeometry(R - 0.05, 24, 0, Math.PI); d.translate(cx, y0, cz + s * ad); skin.push(d); }
  const vgM = C.vaultGlass ? mat('curtainGlass', { color: C.vaultGlass, transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false }) : M.curtainClear;
  reg(id + '.atrium.vault', id + '.atrium', '钢框架玻璃筒形穹顶', grp(mesh(merge(vault), M.steelPaint), mesh(merge(skin), vgM, { cast: false })),
    { desc: `跨度约 ${(2 * R).toFixed(0)} m、长约 ${(2 * ad).toFixed(0)} m 的半圆筒形钢拱玻璃屋面（轴线南北，v10b 按卫星图量取尺寸，浅绿色玻璃），主拱间距 3 m，纵向檩条连接（照片：大型钢框架玻璃筒形穹顶）。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint', 'curtainGlass'] });
  INTERIOR_LIGHTS.push(new THREE.Vector3(cx, H - 2, cz));
  return res;
}

/* —————————————— 礼堂 —————————————— */
function buildHall() {
  const C = CONFIG.buildings.hall, P = WP(C.poly), H = C.hallHeight;
  const id = bRoot('hall', { basis: '实拍照片 L055–L057 + 官方示意图', desc: `依据：实拍照片 L055（红星与“1952”）、L056 L057（外墙修缮，可见米黄划格面砖）+ 官方 2025 开放日示意图（黄色古典山墙立面 + 坡屋顶 + 入口门廊）；尺寸推定。始建于 1952 年，学校中轴线上的核心建筑。米黄色划格面砖外墙；西侧主立面为三角形山墙，山墙中央大红五角星，其下“1952”；双坡屋顶（屋脊东西向）；主入口为四柱门廊 + 小山花。高大单层厅堂（檐口约 ${H} m）。主立面朝西为推断（入口道路在西侧，示意图亦为正立面朝道路）。`, craft: '框架/排架结构，大跨钢屋架；外墙面砖（划格）。' });
  const res = buildMass({ id, poly: P, floors: 1, fh: H, wall: M.beigeTile, trim: M.beigeTrim, parapet: 0.35, belts: false, equipment: false,
    win: { w: 1.6, h: 6.5, sill: 3.4, bay: 5.2, frame: 0x6a6f6e, trimColor: 0xe9dcc2, transom: 0.8 },
    winFilter: (f, fl, u) => !(f.n[0] < -0.85),
    doors: [{ dir: [-1, 0], w: 5, h: 4.2, canopy: false }], compBasis: '实拍照片 L055–L057' });
  res.meshes.roof.visible = false;
  const bb = polyBBox(orthoSnap(cleanPoly(P))), zc = (bb.z0 + bb.z1) / 2, hz = (bb.z1 - bb.z0) / 2, rise = 5.2, ov = 0.7, top = H + 0.35;
  // 双坡屋顶（屋脊沿 X）
  const roofG = []; for (const s2 of [-1, 1]) { const g = new THREE.BufferGeometry(); const zE = zc + s2 * (hz + ov), yE = top - ov * rise / hz;
    const pts = [[bb.x0 - ov, yE, zE], [bb.x1 + ov, yE, zE], [bb.x1 + ov, top + rise, zc], [bb.x0 - ov, top + rise, zc]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); const sl = Math.hypot(hz + ov, rise + ov * rise / hz), Lx = bb.x1 - bb.x0 + 2 * ov;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, Lx, 0, Lx, sl, 0, sl], 2)); g.setIndex(s2 > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); roofG.push(g); }
  // 山墙（东西两端三角）
  const gab = [];
  for (const x of [bb.x0, bb.x1]) { const sh = new THREE.Shape([new THREE.Vector2(-hz, 0), new THREE.Vector2(hz, 0), new THREE.Vector2(0, rise)]); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x - (x === bb.x0 ? 0 : 0.5), top, zc); gab.push(g); }
  // 西立面山花线脚 + 檐口
  const cor = [];
  for (const s2 of [-1, 1]) { const g = boxGeo(0.7, 0.45, Math.hypot(hz + 0.6, rise) + 0.3); g.rotateX(s2 * Math.atan2(rise, hz)); g.translate(bb.x0 - 0.3, top + rise / 2 + 0.15, zc + s2 * hz / 2); cor.push(g); }
  cor.push(B(bb.x0 - 0.7, bb.x0 + 0.1, top - 0.5, top + 0.05, bb.z0 - 0.4, bb.z1 + 0.4));
  // 红五角星 + “1952”（山墙）
  const n = [-1, 0], sx = bb.x0 - 0.05;
  const sg = star5(2.0, 0.8, 0.3); sg.rotateY(-Math.PI / 2); sg.translate(sx, top + 2.0, zc);
  const t1952 = textPlane('1952', sx - 0.08, top - 1.6, zc, n, 1.6, { color: '#c8302a', key: 'redSign', weight: 800, emissive: 0x400000, night: [0, 0.4], metal: 0.2 });
  reg(id + '.star', id, '红色五角星与“1952”', grp(mesh(sg, M.redSign), t1952), { basis: '实拍照片 L055', desc: '西山墙中央大红五角星（直径约 4 m），其下红色“1952”（L055；照片中“1952”沿星下斜排，此处简化为水平）。', craft: MATLIB.redSign.craft, material: ['redSign'] });
  // 入口门廊：四柱 + 檐部 + 小山花
  const pw = 13, pd = 5, ph = 8.2, px0 = bb.x0 - pd, por = [];
  for (const k of [-1.5, -0.5, 0.5, 1.5]) { const z = zc + k * (pw / 4); por.push(cyl(0.45, 0.5, ph - 0.6, px0 + 0.8, 0.6, z, 20), RB(px0 + 0.15, px0 + 1.45, 0, 0.6, z - 0.65, z + 0.65, 0.03), RB(px0 + 0.2, px0 + 1.4, ph - 0.1, ph + 0.15, z - 0.6, z + 0.6, 0.03)); }
  por.push(RB(px0 - 0.2, bb.x0, ph + 0.15, ph + 1.3, zc - pw / 2 - 0.6, zc + pw / 2 + 0.6, 0.04));
  { const sh = new THREE.Shape([new THREE.Vector2(-pw / 2 - 0.6, 0), new THREE.Vector2(pw / 2 + 0.6, 0), new THREE.Vector2(0, 2.2)]); const g = new THREE.ExtrudeGeometry(sh, { depth: pd + 0.2, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(bb.x0, ph + 1.3, zc); por.push(g); }
  for (let k = 0; k < 3; k++) por.push(RB(px0 - 1.6 + k * 0.5, bb.x0, 0, 0.6 - k * 0.2, zc - pw / 2 - 1.2 + k * 0.3, zc + pw / 2 + 1.2 - k * 0.3, 0.02));
  const roofM = C.roofColor ? mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: C.roofColor, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }) : M.grayTile;
  reg(id + '.portico', id, '古典山墙、双坡屋顶与入口门廊', grp(mesh(merge(roofG), roofM), mesh(merge([...gab, ...cor]), M.beigeTile), mesh(merge(por), M.beigeTrim)),
    { basis: '官方示意图 + 实拍照片 L055 + 卫星图/航拍核对', desc: (C.roofColor ? 'v10 实景核对（卫星图 + 航拍 vjshi_16s/48s）：屋面为蓝色彩钢压型板（原模型为青灰瓦，已修正）；' : '青灰瓦；') + '双坡屋顶（屋脊东西向，坡高约 5 m）；东西两端三角山墙，西山墙带山花线脚；西立面四柱门廊（柱高约 7.6 m）+ 檐部 + 小山花 + 三级台阶（官方示意图：黄色古典山墙立面 + 坡屋顶 + 入口门廊）。尺寸推定。', craft: MATLIB.beigeTile.craft, material: [C.roofColor ? 'corrSteel' : 'grayTile', 'beigeTile', 'beigeStone'] });
  NIGHT_SPOTS.push({ pos: [bb.x0 - 20, 1, zc], target: [bb.x0, top + 1, zc], color: 0xffe2b8, intensity: 80, angle: 0.4, dist: 60 });
  return res;
}

/* —————————————— 艺术楼（红砖 + 蓝门 + 壁灯 + 藤蔓） & 后花园 P —————————————— */
function buildArt() {
  const C = CONFIG.buildings.art, P = WP(C.poly);
  const id = bRoot('art', { basis: '实拍照片 L022 L024 L027', desc: '依据：实拍照片 L022（红砖墙 + 花盆状壁灯 + 爬山虎）、L027（蓝色门板 + 白门）、L024（后花园木条墙挂字帖）；层数推定为 ' + C.floors + ' 层。红砖清水墙，顶部混凝土压顶；旁边 P（地图 green1）为其后花园。', craft: '框架结构，清水红砖外墙，混凝土压顶。' });
  const doorBlue = mat('trimBlue', { color: 0x2a5e9c, roughness: 0.5, metalness: 0.2 });
  const res = buildMass({ id, poly: P, floors: C.floors, fh: C.fh, wall: M.redBrick, trim: mat('concrete', { color: 0x9c9a94, roughness: 0.85 }), parapet: C.pitched ? 0.25 : 0.9, beltH: 0.18, equipment: !C.pitched,
    win: { w: 1.5, h: 1.9, sill: 0.95, bay: 3.6, frame: 0xf2f2ee, trimColor: 0xe8e4dc, surround: false },
    doors: [{ dir: [0, 1], w: 2.2, h: 2.8 }, { dir: [-1, 0], w: 2.2, h: 2.8 }], doorMat: doorBlue, compBasis: BASIS.PHOTO });
  if (C.pitched) pitchedRoof(id, C.floors * C.fh + 0.25, C.pitched, M.redBrick, '卫星图 + 航拍 bili_53s / vjshi_48s / vjshi_12s');
  // 壁灯
  const lamps = [], glow = [];
  const potG = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.12, 0.04], [0.2, 0.2], [0.23, 0.26], [0.2, 0.27]].map(([a, b]) => new THREE.Vector2(a, b)), 16), brk = [];
  for (const f of res.faces) { if (f.y0 > 0 || f.len < 8) continue; const n = Math.floor(f.len / 9); for (let k = 1; k <= n; k++) { const [x, z] = facePoint(f, k / (n + 1), 0.32); lamps.push(potG.clone().translate(x, 2.95, z)); const [wx, wz] = facePoint(f, k / (n + 1), 0.0); brk.push(tube([wx, 2.75, wz], [x, 2.98, z], 0.025, 5), tube([x, 2.2, z], [x, 2.95, z], 0.03, 5)); glow.push(new THREE.Vector3(x, 3.1, z)); } }
  const lampMesh = grp(mesh(merge(lamps), M.lampGlow, { cast: false }), mesh(merge(brk), M.steelDark, { cast: false }));
  const iv = ivyOnFaces(res.faces, f => !f.cut && f.len > 6 && rand() < 0.55, 9, 0.5);
  const g = grp(lampMesh, iv);
  for (const p of glow) addGlow(p.x, p.y, p.z, 1.4);
  reg(id + '.decor', id, '花盆状壁灯与攀援藤蔓', g, { basis: '实拍照片 L022', desc: '墙上花盆状（碗形）灯罩壁灯 + 铁艺托架（夜间点亮），爬山虎沿红砖墙与灯杆攀援（L022）。', craft: MATLIB.ivy.craft, material: ['led', 'ivy'] });
  // 后花园 P
  const G = cleanPoly(WP('green1')), gid = id + '.garden';
  registerPart({ id: gid, parent: id, name: '后花园（P）', category: '分组', basis: BASIS.PHOTO, desc: '地图 green1 多边形：艺术楼后花园，草坪、灌木、小径与挂字帖装饰的白墙（实拍照片）。' });
  const lawn = polyFlat(offsetPoly(G, -0.4), 0.06), edge = [];
  for (let i = 0; i < G.length; i++) edge.push(edgeBox(G[i], G[(i + 1) % G.length], edgeNormal(G, i), -0.4, 0, 0, 0.18, 0));
  reg(gid + '.lawn', gid, '草坪与路缘', grp(mesh(lawn, M.lawn, { cast: false }), mesh(merge(edge), M.kerb)), { desc: '草坪与石材路缘。', craft: MATLIB.grass.craft, material: ['grass', 'kerb'] });
  // 字帖白墙：沿花园北边
  const ni = G.map((_, i) => i).sort((a, b) => edgeNormal(G, a)[1] - edgeNormal(G, b)[1])[0];
  const a = G[ni], b = G[(ni + 1) % G.length], n = edgeNormal(G, ni);
  const wallG = [edgeBox(a, b, n, -0.9, -0.62, 0, 2.8, 0)], slat = [], frm = [];
  for (let y = 0.1; y < 2.75; y += 0.2) slat.push(edgeBox(a, b, n, -0.98, -0.9, y, y + 0.15, 0));
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), callG = [], nf = Math.floor(len / 1.6), mb = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]).negate(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-n[0], 0, -n[1]));
  for (let k = 0; k < nf; k++) { const t = (k + 0.5) / nf, hh = k % 2 ? 1.1 : 1.45, yc = k % 2 ? 1.35 : 1.55; const p = [a[0] + (b[0] - a[0]) * t - n[0] * 1.03, a[1] + (b[1] - a[1]) * t - n[1] * 1.03];
    const pg = new THREE.PlaneGeometry(0.75, hh); pg.applyMatrix4(mb); pg.translate(p[0], yc, p[1]); callG.push(pg);
    const fb = merge([B(-0.45, 0.45, -hh / 2 - 0.08, -hh / 2, -0.03, 0.03), B(-0.45, 0.45, hh / 2, hh / 2 + 0.08, -0.03, 0.03), B(-0.45, -0.38, -hh / 2, hh / 2, -0.03, 0.03), B(0.38, 0.45, -hh / 2, hh / 2, -0.03, 0.03)]); fb.applyMatrix4(mb); fb.translate(p[0] + n[0] * 0.02, yc, p[1] + n[1] * 0.02); frm.push(fb); }
  reg(gid + '.wall', gid, '木条墙与悬挂字帖（字帖幕墙）', grp(mesh(merge(wallG), M.white), mesh(merge(slat), M.wood), mesh(merge(frm), mat('wood', { color: 0x5a3a22, roughness: 0.6 })), mesh(merge(callG), M.callig, { cast: false })), { basis: '实拍照片 L024', desc: '后花园一面木条墙（横向木板条，缝隙约 5 cm），一幅幅书法字帖装入深色木框悬挂其上（L024“字帖幕墙”）；尺寸推定。', craft: '钢骨架 + 防腐木条横向挂装；字帖装裱入框挂装。', material: ['wood', 'coating'] });
  GARDEN_POLYS.push(G);
  return res;
}
const GARDEN_POLYS = [];

/* —————————————— v10 坡屋面（矩形分块：hip 四坡 / 双坡；分块实体相交自然形成斜沟） —————————————— */
function pitchedRoof(id, top, cfg, wallMat, basisTxt) {
  const ov = cfg.ov ?? 0.6, roofs = [], gables = [], fascia = [], byColor = new Map();
  const tri = (arr, a, b, c) => arr.push(...a, ...b, ...c);
  for (const r of cfg.rects) {
    const t = Math.tan((r.pitch ?? cfg.pitch) * Math.PI / 180), col = r.color ?? cfg.color;
    const alongX = (r.x1 - r.x0) >= (r.z1 - r.z0) ? (r.alongX ?? true) : (r.alongX ?? false);
    // 局部：u 沿屋脊，v 垂直屋脊
    const U0 = (alongX ? r.x0 : r.z0) - ov, U1 = (alongX ? r.x1 : r.z1) + (r.end === 'n' && !alongX ? 0 : ov), V0 = (alongX ? r.z0 : r.x0) - ov, V1 = (alongX ? r.z1 : r.x1) + ov;
    const hw = (V1 - V0) / 2, vc = (V0 + V1) / 2, yE = top - ov * t * 0.6, yR = yE + hw * t;
    const r0 = r.hip ? U0 + hw : U0, r1 = r.hip ? U1 - hw : U1;
    const W = (u, y, v) => alongX ? [u, y, v] : [v, y, u];
    const P = [];
    tri(P, W(U0, yE, V1), W(U1, yE, V1), W(r1, yR, vc)); tri(P, W(U0, yE, V1), W(r1, yR, vc), W(r0, yR, vc));
    tri(P, W(U1, yE, V0), W(U0, yE, V0), W(r0, yR, vc)); tri(P, W(U1, yE, V0), W(r0, yR, vc), W(r1, yR, vc));
    if (r.hip) { tri(P, W(U0, yE, V0), W(U0, yE, V1), W(r0, yR, vc)); tri(P, W(U1, yE, V1), W(U1, yE, V0), W(r1, yR, vc)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const uv = []; for (let i = 0; i < P.length; i += 3) uv.push(P[i], P[i + 2] + P[i + 1]); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); roofs.push(g); if (!byColor.has(col)) byColor.set(col, []); byColor.get(col).push(g);
    // 檐口封檐板
    for (const [a, b] of [[[U0, V0], [U1, V0]], [[U0, V1], [U1, V1]]]) { const p0 = W(a[0], yE, a[1]), p1 = W(b[0], yE, b[1]); fascia.push(B(Math.min(p0[0], p1[0]) - 0.05, Math.max(p0[0], p1[0]) + 0.05, yE - 0.3, yE, Math.min(p0[2], p1[2]) - 0.05, Math.max(p0[2], p1[2]) + 0.05)); }
    // 双坡端：三角山墙（墙体材质）
    if (!r.hip) for (const u of (r.end === 'n' ? [U0 + ov] : [U0 + ov, U1 - ov])) { const G = []; tri(G, W(u, top - 0.02, V0 + ov), W(u, top - 0.02, V1 - ov), W(u, yR - (ov * t), vc)); tri(G, W(u, top - 0.02, V1 - ov), W(u, top - 0.02, V0 + ov), W(u, yR - (ov * t), vc));
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(G, 3)); const uv2 = []; for (let i = 0; i < G.length; i += 3) uv2.push(G[i] + G[i + 2], G[i + 1]); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2)); gg.computeVertexNormals(); gables.push(gg); }
  }
  const roofMeshes = [...byColor].map(([col, gs]) => mesh(merge(gs), mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: col, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide })));
  reg(id + '.pitched', id, '彩钢坡屋面', grp(...roofMeshes, mesh(merge(fascia), M.white), gables.length ? mesh(merge(gables), wallMat) : null),
    { basis: basisTxt, desc: `v10 实景核对：${cfg.rects.length > 1 ? '主体四坡 + 翼楼双坡（屋面相交成斜沟）' : '四坡'}彩钢压型板屋面，坡度约 ${cfg.pitch}°，粉白色（卫星图与航拍中呈粉红/白色，日照面偏白），白色封檐板；原模型为平屋顶，已按实景修正。${cfg.rects.some(r => r.note) ? cfg.rects.filter(r => r.note).map(r => r.note).join('；') + '。' : ''}`, craft: '钢檩条/木屋架 + 彩涂压型钢板屋面，自攻钉固定；檐口封檐板 + 外天沟。', material: ['corrSteel', 'coating'] });
}

/* —————————————— 国际部 / 高三楼 / 教工活动中心 —————————————— */
function buildIntl() {
  const C = CONFIG.buildings.intl;
  const id = bRoot('intl', { basis: '实拍照片 L065–L067', desc: `依据：实拍照片 L065（红砖墙 + 浅蓝色檐口）、L066（墙边藤蔓、深绿窗框）、L067（入口：深色门框 + 红砖墙面 + 门前台阶，上方混凝土挑檐）；层数推定 ${C.floors} 层。`, craft: '框架结构，清水红砖外墙。' });
  const blue = mat('coating', { color: 0x9fc6dc, roughness: 0.6 });
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.redBrick, trim: M.coatingWarm, cornice: C.pitched ? null : blue, parapet: C.pitched ? 0 : 1.0, beltH: 0.2, equipment: !C.pitched,
    win: { w: 1.5, h: 2.0, sill: 0.9, bay: 3.6, frame: 0xf4f4f0, trimColor: 0xece6da, surround: false },
    doors: [{ dir: [0, 1], w: 3.4, h: 3, canopyDepth: 3.2 }, { dir: [-1, 0], w: 2.4, h: 3 }], doorMat: mat('glass', { color: 0x1d2326, roughness: 0.2, metalness: 0.6 }), corniceDesc: '浅蓝色檐口线脚（L065）。', compBasis: '实拍照片 L065–L067' });
  if (C.pitched) pitchedRoof(id, C.floors * C.fh, { ...C.pitched, color: C.pitched.color }, M.redBrick, '卫星图 + 航拍 vjshi_12s（正俯视 U 形）/ bili_53s / vjshi_48s');
  { const sv = _seed; _seed = 6606;   // v13：墙边藤蔓（L066）；独立随机种子，不影响其余随机摆放
    const iv = ivyOnFaces(res.faces, f => !f.cut && f.len > 6 && rand() < 0.5, 4.5, 0.35); _seed = sv;
    if (iv) reg(id + '.ivy', id, '墙边攀援藤蔓', iv, { basis: '实拍照片 L066', desc: '依据：实拍照片 L066「墙边秋纹」（国际部墙根与窗台上的藤蔓，秋季转橙红）；覆盖范围为推定（只做低矮、零星的几片）。', craft: MATLIB.ivy.craft, material: ['ivy'] }); }
  return res;
}
function buildSenior3() {
  const C = CONFIG.buildings.senior3;
  const id = bRoot('senior3', { basis: '用户确认 + 实拍照片 L031 L033', desc: `依据：用户确认（外墙为大块仿大理石板）+ 实拍照片 L031（米黄仿大理石板外墙、规则方窗）、L033（入口：平顶雨棚、暖粉色石材门头墙面、门前台阶与景石）；层数推定 ${C.floors} 层。`, craft: '框架结构，仿大理石板干挂/粘挂外墙。' });
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.marble, trim: M.coatingWarm, parapet: 1.0,
    win: { w: 1.6, h: 2.0, sill: 0.9, bay: 3.6, frame: 0xd9dde0, trimColor: 0xece9e2, surround: false, grid: 0, panes: 2 },
    doors: [{ dir: [0, 1], w: 3, h: 3, canopy: false }], wallDesc: '大块米黄仿大理石外墙板（约 1.2 × 1.2 m），浅色石纹，板缝明显（用户确认；L031）。', compBasis: '用户确认 + 实拍照片 L031' });
  const f = faceDir(res.faces, [0, 1]);
  if (f) {
    const [x, z] = facePoint(f, 0.5, 0), n = f.n, mb = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1])).setPosition(x, 0, z);
    const pink = [B(-3.2, -1.75, 0, 4.4, 0, 0.12), B(1.75, 3.2, 0, 4.4, 0, 0.12), B(-3.2, 3.2, 3.3, 4.4, 0, 0.12)], can = [RB(-3.6, 3.6, 3.6, 3.85, 0, 3.0, 0.04)], st = [], cheek = [];
    for (let k = 0; k < 4; k++) st.push(RB(-2.4, 2.4, 0, 0.6 - k * 0.15, 0, 1.0 + k * 0.32, 0.02));
    cheek.push(RB(-3.2, -2.45, 0, 0.75, 0, 2.3, 0.03), RB(2.45, 3.2, 0, 0.75, 0, 2.3, 0.03));
    const gg = [merge(pink), merge(can), merge([...st, ...cheek])]; gg.forEach(g => g.applyMatrix4(mb));
    const rk = rockVariant(1).clone(); rk.scale(0.75, 1.4, 0.6); rk.applyMatrix4(new THREE.Matrix4().makeTranslation(-2.8, 0.6, 1.1)); rk.applyMatrix4(mb);
    r2Materials();
    reg(id + '.entry', id, '入口：平顶雨棚、粉色石材门头、台阶与景石', grp(mesh(gg[0], mat('granite', { map: TEX.granite, color: 0xd99a8a, roughness: 0.45 })), mesh(gg[1], M.white), mesh(gg[2], M.granite), mesh(rk, R2M.tanRock)),
      { basis: '实拍照片 L033', desc: '入口门洞四周暖粉色石材门头墙面，上方平顶雨棚（挑出约 3 m），门前四级台阶带两侧挡墙，台阶旁一块景石（L033）；尺寸推定。', craft: '花岗岩干挂门头；钢筋混凝土雨棚板；花岗岩台阶。', material: ['granite', 'coating', 'rock'] });
  }
  return res;
}
function buildStaff() {
  const C = CONFIG.buildings.staff;
  const id = bRoot('staff', { basis: BASIS.PHOTO, desc: `外墙有攀援秋藤（实拍照片）；层数推定 ${C.floors} 层。`, craft: '框架结构，涂料外墙。' });
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.coatingWarm, trim: M.white, parapet: 0.9,
    win: { w: 1.6, h: 1.9, sill: 0.9, bay: 3.6, frame: 0xf2f2ee, trimColor: 0xece6da, surround: false }, doors: [{ dir: [-1, 0], w: 2.6, h: 2.9 }], compBasis: BASIS.STD });
  reg('b.staff.ivy', 'b.staff', '攀援秋藤', ivyOnFaces(res.faces, f => f.len > 5, 8, 0.8), { basis: BASIS.PHOTO, desc: '外墙满布爬山虎，秋季转红橙色（实拍照片）。', craft: MATLIB.ivy.craft, material: ['ivy'] });
  return res;
}

/* —————————————— 食堂（二层通长大窗 + 室内桌椅） —————————————— */
function buildCanteen() {
  const C = CONFIG.buildings.canteen;
  const id = bRoot('canteen', { basis: '用户确认（3 层、东段屋面板；板的排布为推定）+ 实拍照片 L073 L074 O003', desc: `依据：用户确认（v11：食堂为 ${C.floors} 层，原模型 2 层已改；东段平屋面上有成排采光/光伏板）+ 实拍照片 L073 L074（二层清晨阳光照进大窗，成排长桌）、O003（官网“食堂内部”：白色桌面 + 红/蓝色连体椅，大面积白框窗）；层高 ${C.fh} m 与外墙浅色涂料为推定。二层通长大开窗，可从窗外看到室内成排桌椅；一、三层为普通窗。西段为白色筒形拱屋面（随 3 层整体抬高），东段平屋面满铺成排深蓝色采光/光伏板（板的排布、尺寸为推定）。`, craft: '框架结构；二层大窗为铝合金框 + 中空玻璃。' });
  const glassT = mat('glass', { color: 0xb8cdd6, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.3, depthWrite: false });
  const glassTL = nightEmissive(mat('glass', { color: 0xf3e2c0, emissive: 0xffd9a0, transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.1, depthWrite: false }), 0, 0.9);
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.coatingWarm, trim: M.white, parapet: 1.0, equipment: !C.panels,   // v11：东段为采光/光伏板，屋面不再随机布置设备（避免与板、筒拱穿插）
    wins: [{ w: 2.0, h: 2.4, sill: 0.9, bay: 4.2, floors: [0, ...(C.floors > 2 ? [2] : [])], frame: 0x9aa3a8, surround: false },
           { w: 3.5, h: 3.4, sill: 0.7, bay: 3.9, floors: [1], frame: 0xeef0f0, surround: false, transom: 0.78, panes: 3, litP: 0.75, glassMat: glassT, glassLitMat: glassTL }],
    doors: [{ dir: [0, 1], w: 4, h: 3.2 }, { dir: [1, 0], w: 3, h: 3 }], winDesc: '一层' + (C.floors > 2 ? '、三层' : '') + '普通窗；二层通长白框大玻璃窗（每樘三扇 + 上亮子，透明玻璃可见室内，L073 L074 O003）。', compBasis: '实拍照片 L073 L074 O003' });
  // v10 实景核对（卫星图）：西段主体上覆东西向白色筒形拱屋面（金属屋面），两端半圆山墙
  if (C.vault) {
    const V = C.vault, top = C.floors * C.fh + 1.0, span = V.z1 - V.z0, zc = (V.z0 + V.z1) / 2, L = V.x1 - V.x0;
    const sk = new THREE.CylinderGeometry(1, 1, L + 0.6, 40, 1, true, 0, Math.PI); sk.rotateZ(Math.PI / 2);
    sk.scale(1, V.rise, (span + 0.8) / 2); sk.translate((V.x0 + V.x1) / 2, top, zc);
    const ends = [], ribs = [];
    for (const x of [V.x0 - 0.3, V.x1 + 0.3]) { const d = new THREE.CircleGeometry(1, 40, 0, Math.PI); d.rotateY(Math.PI / 2); d.scale(1, V.rise, (span + 0.8) / 2); d.translate(x, top, zc); ends.push(d); }
    for (let x = V.x0; x <= V.x1 + 0.01; x += (L / Math.round(L / 1.2))) { const pts = []; for (let i = 0; i <= 20; i++) { const a = Math.PI * i / 20; pts.push(new THREE.Vector3(x, top + Math.sin(a) * V.rise + 0.03, zc + Math.cos(a) * (span + 0.8) / 2)); } ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.03, 4)); }
    const vm = mat('corrSteel', { color: V.color, roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide });
    reg(id + '.vault', id, '筒形拱屋面（东西向）', grp(mesh(sk, vm), mesh(merge(ends), M.coatingWarm), mesh(merge(ribs), M.galv)), { basis: '卫星图（ref/sat/esri_z19_north.png）',
      desc: `v10 实景核对：卫星图中食堂西段为一整片白色筒形拱屋面（东端拱形轮廓清楚，明暗沿南北渐变），轴线东西向，跨度约 ${span.toFixed(0)} m、长约 ${L.toFixed(0)} m、拱高约 ${V.rise} m（推定），坐在女儿墙上（v11：食堂改为 ${C.floors} 层后拱脚随屋面抬到约 ${top.toFixed(1)} m）；两端为半圆形山墙。东段（采光/光伏板屋面）与北侧附房仍为平屋面。原模型为平屋顶，已修正。`, craft: '钢拱架 + 檩条 + 直立锁边金属屋面板。', material: ['corrSteel', 'coating', 'galv'] });
  }
  // v11：东段平屋面采光/光伏板（用户确认存在；排布推定）：成排向南倾斜的深蓝玻璃板 + 铝合金边框 + 镀锌钢支架
  if (C.panels) {
    const Pn = C.panels, yR = C.floors * C.fh + 0.03, t = Pn.tilt * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), hd = Pn.d / 2;
    const glassG = [], frameG = [], legG = [];
    // 局部板坐标（u 沿 x，v 沿坡向 −hd…hd，南高北低的反向：南缘低、北缘高 → 板面朝南）
    const P3 = (x, v, zc, off = 0) => [x, yR + Pn.lift + hd * st - v * st + off * ct, zc + v * ct + off * st];
    const quadBox = (x0, x1, v0, v1, zc, o0, o1) => { const g = B(x0, x1, o0, o1, v0, v1); const m = new THREE.Matrix4().makeRotationX(t); g.applyMatrix4(m); g.translate(0, yR + Pn.lift + hd * st, zc); return g; };
    let rows = 0;
    for (let zc = Pn.z0 + hd; zc + hd <= Pn.z1 + 0.01; zc += Pn.pitch) {
      rows++;
      glassG.push(quadBox(Pn.x0, Pn.x1, -hd + 0.03, hd - 0.03, zc, 0.0, 0.035));
      frameG.push(quadBox(Pn.x0 - 0.04, Pn.x1 + 0.04, -hd, -hd + 0.05, zc, -0.01, 0.06), quadBox(Pn.x0 - 0.04, Pn.x1 + 0.04, hd - 0.05, hd, zc, -0.01, 0.06), quadBox(Pn.x0 - 0.04, Pn.x1 + 0.04, -0.015, 0.015, zc, 0.02, 0.05));
      const nm = Math.round((Pn.x1 - Pn.x0) / Pn.module);
      for (let k = 0; k <= nm; k++) { const x = Pn.x0 + (Pn.x1 - Pn.x0) * k / nm; frameG.push(quadBox(x - 0.025, x + 0.025, -hd, hd, zc, -0.01, 0.06)); }
      // 支架：南（低）、北（高）两排短柱 + 斜梁，约 2.75 m 一榀
      const nl = Math.max(2, Math.round((Pn.x1 - Pn.x0) / 2.75));
      for (let k = 0; k <= nl; k++) { const x = Pn.x0 + 0.3 + (Pn.x1 - Pn.x0 - 0.6) * k / nl;
        for (const v of [-hd + 0.25, hd - 0.25]) { const [, y, z] = P3(x, v, zc, -0.01); legG.push(B(x - 0.04, x + 0.04, yR, y, z - 0.04, z + 0.04)); }
        legG.push(B(x - 0.08, x + 0.08, yR, yR + 0.08, zc - hd, zc + hd), quadBox(x - 0.03, x + 0.03, -hd + 0.1, hd - 0.1, zc, -0.09, -0.01)); }
    }
    const pvM = mat('glass', { color: 0x1d3563, roughness: 0.12, metalness: 0.65, envMapIntensity: 1.2 });
    const frM = mat('alu', { color: 0xc8ccd0, roughness: 0.35, metalness: 0.7 });
    reg(id + '.panels', id, '东段屋面采光/光伏板', grp(mesh(merge(glassG), pvM), mesh(merge(frameG), frM), mesh(merge(legG), M.galv)),
      { basis: '用户确认（东段屋面板存在；板的排布为推定）+ 卫星图', desc: `v11 用户确认：食堂东段平屋面（世界 x ≈ ${Pn.x0}…${Pn.x1} m）满铺采光/光伏板。做法（推定）：${rows} 排东西向长条板阵，每排板深约 ${Pn.d} m、向南倾斜约 ${Pn.tilt}°、排距约 ${Pn.pitch} m；深蓝色玻璃板面，约 ${Pn.module} m 一块组件，铝合金边框，镀锌钢支架架空约 ${Pn.lift} m 坐在屋面上（屋面高约 ${yR.toFixed(1)} m，女儿墙内）。西段筒拱屋面保留。`,
        craft: '屋面预埋支座 / 配重块 → 镀锌钢支架 → 铝合金框组件压块固定；接缝打胶、组件串并联接线。', material: ['glass', 'alu', 'galv'] });
  }
  // 二层室内：楼板、吊顶、内墙面、成排桌椅（O003 L074）
  const P = res.slabs[0].poly, inner = offsetPoly(P, -0.3), y0 = C.fh, y1 = 2 * C.fh;
  const shell = [polyFlat(inner, y0 + 0.02)], ceil = extrudePoly(inner, y1 - 0.35, y1 - 0.15), iw = [];
  for (let i = 0; i < inner.length; i++) { const a2 = inner[i], b2 = inner[(i + 1) % inner.length], n0 = edgeNormal(inner, i); iw.push(wallQuad(a2, b2, y0, y1 - 0.3, [-n0[0], -n0[1]])); }
  const bb = polyBBox(inner), tm = [], cm = [], cc = [], pal = [0x2f6fc0, 0xd84a2e, 0x2f6fc0, 0xe0822a];
  const in2 = offsetPoly(P, -2.2);
  for (let x = bb.x0 + 2; x < bb.x1 - 1.5; x += 2.6) for (let z = bb.z0 + 2; z < bb.z1 - 1.5; z += 1.9) {
    if (!pointInPoly(x, z, in2)) continue;
    tm.push(TRS(x, y0, z));
    for (const sz of [-1, 1]) for (const dx of [-0.45, 0.45]) { cm.push(TRS(x + dx, y0, z + sz * 0.62, sz > 0 ? 0 : Math.PI)); cc.push(new THREE.Color(pal[Math.floor(rand() * pal.length)])); }
  }
  const tableG = merge([RB(-0.85, 0.85, 0.72, 0.76, -0.38, 0.38, 0.01, 1), B(-0.03, 0.03, 0, 0.72, -0.03, 0.03), B(-0.6, 0.6, 0.05, 0.08, -0.03, 0.03)]);
  const chairG = merge([RB(-0.2, 0.2, 0.42, 0.46, -0.2, 0.2, 0.03, 1), RB(-0.2, 0.2, 0.46, 0.85, 0.16, 0.2, 0.03, 1), B(-0.02, 0.02, 0, 0.42, -0.02, 0.02)]);
  reg(id + '.interior', id, '二层就餐区（桌椅）', grp(mesh(merge(shell), mat('terrazzo', { color: 0xe6e2da, roughness: 0.35 }), { cast: false }), mesh(ceil, M.white, { cast: false }), mesh(merge(iw), M.white, { cast: false }),
      instanced(tableG, mat('coating', { color: 0xf4f4f2, roughness: 0.4 }), tm, { cast: false }), instanced(chairG, mat('pvc', { color: 0xffffff, roughness: 0.45 }), cm, { cast: false, colors: cc })),
    { basis: '实拍照片 L073 L074 O003', desc: `二层就餐区：成排四人位白色餐桌 ${tm.length} 张、红/蓝/橙色连体塑料椅 ${cm.length} 把（O003 L074），浅色地砖、白色吊顶与内墙；布置为推定。`, craft: '成品餐桌椅，地脚固定。', material: ['terrazzo', 'coating', 'pvc'] });
  return res;
}

/* —————————————— 1 号楼（老教学楼，坡屋顶） —————————————— */
function buildOld1() {
  const C = CONFIG.buildings.old1, P = orthoSnap(cleanPoly(WP(C.poly))), H = C.floors * C.fh + 0.6;
  const id = bRoot('old1', { basis: '实拍照片 L071 L072', desc: '依据：实拍照片 L071（褪色浅绿木框多格窗、灰色水泥墙面与混凝土窗套/窗台）、L072（鱼鳞状小木片木瓦坡屋面、红砖烟囱、三角老虎窗）；层数推定。老教学楼，砖混结构，木屋架双坡屋顶。', craft: '砖混结构，水泥砂浆抹灰外墙，木屋架坡屋顶，木瓦屋面。' });
  const cementM = mat('cement', { map: TEX.paint, color: 0xa9a8a1, roughness: 0.95 });
  const res = buildMass({ id, poly: P, floors: C.floors, fh: C.fh, wall: cementM, trim: mat('cement', { color: 0xbab8b0, roughness: 0.9 }), parapet: 0, belts: true, beltH: 0.2, equipment: false,
    wallDesc: '灰色水泥砂浆抹灰外墙（L071）。',
    win: { w: 1.5, h: 2.1, sill: 1.0, bay: 3.4, frame: 0x7fa596, trimColor: 0xc4c2ba, surround: true, transom: 0.68, panes: 3, grid: 4 },
    winDesc: '褪色浅绿色木框多格窗（每樘 3 列 × 4 行小格，上亮子），混凝土窗套与窗台（L071）。',
    doors: [{ dir: [1, 0], w: 2.6, h: 3.0 }], compBasis: BASIS.STD });
  res.meshes.roof.visible = false;
  // 坡屋顶：沿长轴（南北）
  const bb = polyBBox(P), ov = 0.6, x0 = bb.x0 - ov, x1 = bb.x1 + ov, z0 = bb.z0 - ov, z1 = bb.z1 + ov, xc = (bb.x0 + bb.x1) / 2;
  const top = C.floors * C.fh, rise = Math.tan(C.roofPitch * Math.PI / 180) * (xc - x0), ridge = top + rise;
  const roofGeo = (xa, xb) => { const g = new THREE.BufferGeometry(); const yA = top - Math.tan(C.roofPitch * Math.PI / 180) * ov * 0, P4 = [[xa, top - 0.35, z0], [xb, ridge, z0], [xb, ridge, z1], [xa, top - 0.35, z1]];
    const L = Math.hypot(xb - xa, ridge - top + 0.35);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P4.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, L, z1 - z0, L, z1 - z0, 0].map((v, i) => v), 2));
    g.setIndex(xa < xb ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; };
  const rg = [roofGeo(x0, xc), roofGeo(x1, xc)];
  const roofThick = []; // 檐口板
  roofThick.push(B(x0 - 0.05, x0 + 0.25, top - 0.6, top - 0.3, z0, z1), B(x1 - 0.25, x1 + 0.05, top - 0.6, top - 0.3, z0, z1));
  // 山墙
  const gab = [];
  for (const z of [bb.z0, bb.z1]) { const sh = new THREE.Shape([new THREE.Vector2(bb.x0, top), new THREE.Vector2(bb.x1, top), new THREE.Vector2(xc, ridge - 0.25)]); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }); g.translate(0, 0, z - 0.15); gab.push(g); }
  // 老虎窗（三角形）
  const dorm = [], dormWin = [], chim = [];
  const nD = Math.floor((bb.z1 - bb.z0) / 9);
  for (const side of [-1, 1]) for (let k = 0; k < nD; k++) {
    const z = bb.z0 + (k + 0.5) * (bb.z1 - bb.z0) / nD, d = 2.2, xEdge = side < 0 ? x0 + 1.6 : x1 - 1.6;
    const t = Math.abs(xEdge - (side < 0 ? x0 : x1)) / (xc - x0), yb = top - 0.35 + (ridge - top + 0.35) * t;
    const tri = new THREE.Shape([new THREE.Vector2(-1.1, 0), new THREE.Vector2(1.1, 0), new THREE.Vector2(0, 1.6)]);
    const fg = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false }); fg.rotateY(side < 0 ? -Math.PI / 2 : Math.PI / 2); fg.translate(xEdge, yb - 0.2, z); dorm.push(fg);
    const rf = new THREE.Shape([new THREE.Vector2(-1.35, -0.1), new THREE.Vector2(1.35, -0.1), new THREE.Vector2(0, 1.85)]); const rg2 = new THREE.ExtrudeGeometry(rf, { depth: d + 0.3, bevelEnabled: false });
    rg2.rotateY(side < 0 ? -Math.PI / 2 : Math.PI / 2); rg2.translate(xEdge + side * 0.0, yb - 0.1, z); chim.push(rg2);
    const wtri = new THREE.Shape([new THREE.Vector2(-0.7, 0.15), new THREE.Vector2(0.7, 0.15), new THREE.Vector2(0, 1.15)]); const wg = new THREE.ShapeGeometry(wtri); wg.rotateY(side < 0 ? -Math.PI / 2 : Math.PI / 2); wg.translate(xEdge + side * 0.02, yb - 0.2, z); dormWin.push(wg);
  }
  const chimB = [];
  for (const t of [0.18, 0.5, 0.82]) { const z = bb.z0 + (bb.z1 - bb.z0) * t, x = xc + (t === 0.5 ? -2.5 : 2.5); chimB.push(RB(x - 0.6, x + 0.6, top, ridge + 1.6, z - 0.45, z + 0.45, 0.03), RB(x - 0.7, x + 0.7, ridge + 1.6, ridge + 1.8, z - 0.55, z + 0.55, 0.02)); }
  reg(id + '.pitched', id, '坡屋顶（木瓦）与老虎窗', grp(mesh(merge(rg), M.shingle), mesh(merge(chim), M.shingle), mesh(merge(dorm), M.coating), mesh(merge(dormWin), M.winGlass, { cast: false }), mesh(merge([...roofThick, ...gab]), cementM)),
    { basis: '实拍照片 L072', desc: `双坡屋顶（坡度约 ${C.roofPitch}°），鱼鳞状小木片木瓦屋面（风化深褐灰色），两坡各 ${nD} 个三角形老虎窗（阁楼窗）（L072）。`, craft: MATLIB.shingle.craft, material: ['shingle', 'oldBrick', 'glass'] });
  reg(id + '.chimney', id, '红砖烟囱', mesh(merge(chimB), M.redBrick), { basis: '实拍照片 L072', desc: '屋面上的红砖烟囱（L072）。', craft: MATLIB.redBrick.craft });
  return res;
}

/* —————————————— 逸夫图书馆 —————————————— */
function buildLibrary() {
  const C = CONFIG.buildings.library, fh = C.fh, H = C.floors * fh;
  const id = bRoot('library', { basis: '用户确认（灰色大块石材、带窗）+ 实拍照片 L081', desc: `依据：用户确认（v11：外墙为灰色大块石材、带正常窗；原“深灰石材 + 窄高竖窗、开窗很少”作废）+ 实拍照片 L081（原站说明：楼前广场朝北拍全景）+ 航拍 bili_37s、vjshi_24s；尺寸推定。灰色大块石材（约 1.2 × 1.2 m 板，板缝明显）主体 ${C.floors} 层，四面每层一排常规横向矩形窗；南立面竖排立体字“逸夫图书馆”；东南角圆柱塔楼 ${C.towerFloors} 层，米黄石材环带与带状玻璃窗逐层交替；主体与塔楼之间为通高蓝绿色玻璃幕墙，底层玻璃门入口 + 雨棚。`, craft: '框架结构；石材干挂 + 玻璃幕墙。' });
  const [tcx, tcz] = MW(C.tower[0], C.tower[1]), tr = C.tower[2] * MAP.info.scale;
  let curtain = null;
  // v11：南立面（自东向西的比例 u/len）0.11–0.33 为玻璃幕墙段、0.50–0.66 为竖排大字段，此两段不开窗；其余各面每层常规窗
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh, wall: M.libStone, trim: M.grayStone, parapet: 1.0, beltH: 0.14, snap: true, wallDesc: 'v11 用户确认：灰色大块石材干挂（约 1200 × 1200 mm 大板，浅灰带细石纹，板缝明显；做法同高三楼大块仿大理石板、颜色调灰）。',
    win: { w: 2.1, h: 1.8, sill: 0.95, bay: 3.6, frame: 0x4a5257, trimColor: 0x9a9da0, surround: true, transom: 0.72, panes: 3 },
    winDesc: 'v11 用户确认“带正常窗”：每层一排常规横向矩形窗（约 2.1 × 1.8 m，三扇 + 上亮子，深灰铝框，浅灰石材窗套与窗台），约 3.6 m 一樘；南立面玻璃幕墙段与竖排大字段不开窗。尺寸推定。',
    skipWin: (f) => Math.hypot((f.a[0] + f.b[0]) / 2 - tcx, (f.a[1] + f.b[1]) / 2 - tcz) < tr + 2,
    winFilter: (f, fl, u) => !(f.n[1] > 0.8 && ((u / f.len > 0.11 && u / f.len < 0.33) || (u / f.len > 0.5 && u / f.len < 0.66))),
    doors: [{ dir: [0, 1], t: 0.22, w: 3.5, h: 3.4, canopyDepth: 3 }], compBasis: '用户确认（灰色大块石材、带窗）' });
  // 南立面西段：蓝绿色玻璃幕墙
  const f = faceDir(res.faces, [0, 1]);
  const ext = [];
  if (f) {
    const a = facePoint(f, 0.13, 0.05), b = facePoint(f, 0.31, 0.05);   // 面方向自东向西：玻璃段紧邻东侧圆塔（L081）
    const cw = wallQuad(a, b, 0.6, H - 0.6, f.n); curtain = mesh(cw, M.curtainTeal, { cast: false });
    for (let k = 0; k <= 4; k++) { const p = [a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 8]; ext.push(B(p[0] - 0.06, p[0] + 0.06, 0.6, H - 0.6, p[1], p[1] + 0.16)); }
    for (let k = 1; k <= C.floors; k++) ext.push(edgeBox(a, b, f.n, 0, 0.16, k * fh - 0.08, k * fh + 0.08, 0));
    // 竖排立体字
    const p = facePoint(f, 0.58, 0.12);
    reg(id + '.text', id, '竖排立体字“逸夫图书馆”', textPlane('逸夫图书馆', p[0], H * 0.55, p[1], f.n, H * 0.62, { vertical: true, color: '#e9e4d8', key: 'stainless', weight: 700, emissive: 0x605a50, night: [0, 0.6], metal: 0.7 }),
      { basis: BASIS.PHOTO, desc: '外墙上的竖排立体字（实拍照片）。', craft: MATLIB.stainless.craft, material: ['stainless'] });
  }
  if (curtain) reg(id + '.curtain', id, '蓝绿色玻璃幕墙', grp(curtain, mesh(merge(ext), M.aluDark)), { basis: '实拍照片 L081', desc: '主体与圆柱塔楼之间的通高蓝绿色玻璃幕墙（L081）；宽度推定。', craft: MATLIB.curtainGlass.craft, material: ['curtainGlass', 'aluDark'] });
  // 圆柱塔楼
  const tw = [], tg = [], HT = C.towerFloors * fh;
  for (let k = 0; k < C.towerFloors; k++) {
    const y = k * fh; tw.push(cyl(tr + 0.12, tr + 0.12, 1.3, tcx, y, tcz, 48)); const g = new THREE.CylinderGeometry(tr - 0.05, tr - 0.05, fh - 1.3, 48, 1, true); g.translate(tcx, y + 1.3 + (fh - 1.3) / 2, tcz); tg.push(g);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; tw.push(B(tcx + Math.cos(a) * tr - 0.05, tcx + Math.cos(a) * tr + 0.05, y + 1.3, y + fh, tcz + Math.sin(a) * tr - 0.05, tcz + Math.sin(a) * tr + 0.05)); }
  }
  tw.push(cyl(tr + 0.25, tr + 0.25, 1.4, tcx, HT, tcz, 48), cyl(tr - 0.3, tr - 0.3, 0.05, tcx, HT + 1.4, tcz, 48));
  reg(id + '.tower', id, '圆柱形塔楼', grp(mesh(merge(tw), M.beigeTrim), mesh(merge(tg), M.curtainTeal, { cast: false })), { basis: BASIS.PHOTO, desc: `角部圆柱形塔楼（半径约 ${tr.toFixed(1)} m），米黄石材水平带与弧形玻璃带窗逐层交替（实拍照片）。`, craft: MATLIB.beigeStone.craft, material: ['beigeStone', 'curtainGlass'] });
  return res;
}

/* —————————————— 体育馆 —————————————— */
const FLOOD = [];
function buildGym() {
  const C = CONFIG.buildings.gym, P = orthoSnap(cleanPoly(WP(C.poly))), bb = polyBBox(P);
  const id = bRoot('gym', { basis: '实拍照片 + 用户确认更矮；' + C.hallHeight + ' m 为推定', desc: `灰色石材外墙；东立面有高大方柱柱廊、入口雨棚上有金色大字“体育馆”；部分体量为多层（规则窗格）（实拍照片）。主场馆单层 ${C.hallHeight} m（v11 用户确认比原模型 16 m 更矮，未给具体数，${C.hallHeight} m 为推定；场馆高侧窗随之下移），东侧北段附楼 ${C.annexFloors} 层（推定，约 ${(C.annexFloors * C.fh).toFixed(1)} m）。`, craft: '主场馆大跨钢网架屋盖；附楼框架结构；石材干挂外墙。' });
  const zs = lerp(bb.z0, bb.z1, 0.48), xa = bb.x1 - C.annexDepth;
  const N = clipPolyZ(P, -1e4, zs), S = clipPolyZ(P, zs, 1e4);
  const onZs = (a, b) => Math.abs(a[1] - zs) < 0.05 && Math.abs(b[1] - zs) < 0.05;
  const resN = buildMass({ id: id + '.n', register: false, poly: N, snap: false, floors: C.annexFloors, fh: C.fh, splits: [{ x0: -1e4, x1: xa, h: C.hallHeight, floors: 1, noWin: true }], wall: M.grayStone, trim: M.grayStone, parapet: 1.2,
    win: { w: 1.5, h: 2.0, sill: 0.9, bay: 3.3, pair: false, frame: 0x50575c, trimColor: 0x9a9a96, surround: false }, skipEdge: onZs, doors: [{ dir: [0, -1], w: 3, h: 3 }] });
  const resS = buildMass({ id: id + '.s', register: false, poly: S, snap: false, floors: 1, fh: C.hallHeight, wall: M.grayStone, trim: M.grayStone, parapet: 1.2, belts: false,
    win: { w: 2.4, h: 2.2, sill: C.hallHeight - 4.5, bay: 6, frame: 0x50575c, surround: false }, winFilter: f => f.n[0] < 0.8, doors: [{ dir: [1, 0], w: 6, h: 4.2, canopy: false }] });
  const join = k => [resN.meshes[k], resS.meshes[k]].filter(Boolean);
  reg(id + '.walls', id, '外墙（灰色石材）', grp(...join('walls')), { desc: '灰色花岗岩干挂外墙（实拍照片）。', craft: MATLIB.stone.craft, material: ['stone'] });
  reg(id + '.windows', id, '门窗（附楼规则窗格 / 场馆高侧窗）', grp(...join('windows')), { desc: '附楼规则窗格（实拍照片）；场馆高侧窗（推定）。', craft: MATLIB.windowFrame.craft, material: ['windowFrame', 'glass'] });
  reg(id + '.trim', id, '女儿墙 / 腰线 / 压顶', grp(...join('trim')), { desc: '女儿墙、腰线与压顶。', craft: MATLIB.stone.craft, material: ['stone'] });
  reg(id + '.roof', id, '屋面', grp(...join('roof'), ...join('equip')), { basis: BASIS.STD, desc: '场馆与附楼平屋面（推定）。', craft: MATLIB.roofMembrane.craft, material: ['roofMembrane', 'galv'] });
  FOOTPRINTS.push({ poly: P, pad: 3 });
  // 东立面柱廊（L044 L063 L064）：首层到二层通高方柱约 10 根，柱后玻璃，入口雨棚上金色“体育馆”
  const ex = bb.x1, n = 10, z0 = bb.z0 + 2.5, z1 = bb.z1 - 2.5, cols = [], glass = [], ch = 8.2, px = ex + 3.2;
  for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1); cols.push(RB(px - 0.55, px + 0.55, 0.3, ch, z - 0.55, z + 0.55, 0.05), RB(px - 0.7, px + 0.7, 0, 0.3, z - 0.7, z + 0.7, 0.04)); }
  cols.push(RB(ex, px + 0.75, ch, ch + 1.3, z0 - 1.0, z1 + 1.0, 0.06), RB(ex, px + 1.4, 0, 0.3, z0 - 1.3, z1 + 1.3, 0.04));
  for (let k = 0; k < 2; k++) cols.push(B(ex + 0.02, ex + 0.35, (k + 1) * 3.9 - 0.15, (k + 1) * 3.9 + 0.15, z0 - 1, z1 + 1));
  { const gq = wallQuad([ex + 0.06, z1 + 1], [ex + 0.06, z0 - 1], 0.3, ch, [1, 0]); glass.push(gq); for (let z = z0 - 1; z <= z1 + 1; z += 1.8) cols.push(B(ex + 0.06, ex + 0.16, 0.3, ch, z - 0.04, z + 0.04)); }
  const zc = lerp(z0, z1, 0.55);
  const canopy = RB(px + 0.75, px + 4.6, 4.3, 4.85, zc - 5.5, zc + 5.5, 0.06);
  const gold = textPlane('体育馆', px + 0.8, ch + 0.65, zc, [1, 0], 1.3, { weight: 900, brush: 'BRUSH', stroke: 0.03 });
  // 侧门台阶（L063：排球场旁台阶通向体育馆侧门）
  const sz = polyBBox(WP('pitch10')).z1 + 3.5, st = [];
  for (let k = 0; k < 5; k++) st.push(RB(px + 1.4 + k * 0.32, px + 3.4, 0, 0.75 - k * 0.15, sz - 2.2, sz + 2.2, 0.02));
  reg(id + '.colonnade', id, '东立面柱廊、玻璃幕墙、雨棚与金色大字', grp(mesh(merge([...cols, canopy, ...st]), M.grayStone), mesh(merge(glass), M.curtain, { cast: false }), gold),
    { basis: '实拍照片 L044 L063 L064', desc: `依据：实拍照片 L044（东立面全景）、L063 L064；尺寸推定。东立面（朝篮球场/操场）${n} 根首层到二层通高的灰色石材方柱（约 ${ch} m）柱廊，上承檐梁；柱后为通长玻璃幕墙；入口雨棚上金色“体育馆”；排球场旁一段台阶通向侧门（L063）。北段多层附楼为灰色石材 + 规则窗格（L063）。`, craft: MATLIB.stone.craft, material: ['stone', 'curtainGlass', 'gold'] });
  NIGHT_SPOTS.push({ pos: [px + 10, 0.5, zc], target: [px, 6, zc], color: 0xffe2b0, intensity: 50, angle: 0.7, dist: 40 });
}

/* —————————————— 待确认/附属建筑：宿舍、小卖部、F —————————————— */
function buildAnnexes() {
  const U = CONFIG.unknowns;
  for (const k of ['A', 'B', 'D', 'E', 'F', 'H']) {
    const u = U[k]; if (!u) continue;
    const id = 'b.' + k, basis = u.basis || (u.confirmed ? BASIS.USER : BASIS.TBD), P = WP(u.poly), fd = u.face || [0, 1];
    const desc = { dorm: u.solar ? `学生宿舍（用户确认用途）：v10 实景核对（航拍 vjshi_48s、bili_53s 两段视频数窗行均为 6 行；卫星图两楼北立面可见高度相同）为 ${u.floors} 层；四面规则方窗、每间一窗，南立面未见阳台（原模型 3 层 + 南阳台，已修正）；屋顶满铺太阳能板。依据：地图轮廓 + 用户确认 + 卫星图/航拍核对。` : `学生宿舍（用户确认）：规则小窗、每间一窗，南侧带阳台与晾衣杆；层数 ${u.floors} 层暂定（待确认）。依据：地图轮廓 + 用户确认。`,
      shop: '小卖部（用户确认）：单层小型商店，门头招牌“小卖部”，玻璃门窗，门前雨棚。依据：地图轮廓 + 用户确认。',
      kiosk: '小卖部附属售卖亭（用户确认 E 为小卖部，与 D 同属）：单层小亭，售卖窗口 + 招牌。依据：地图轮廓 + 用户确认。',
      paint: u.use ? `${u.use}（v11 用户确认用途；原为“附属楼 H（用途待确认）”）：v10 实景核对——卫星图中为带女儿墙的平屋面实体建筑（约 45 × 15 m），南侧沿墙一条蓝色顶棚；2022 航拍 vjshi_16s 可见带窗外墙。原按 3.5 m 轻钢连廊/车棚建模，已改为楼房；${u.floors} 层为推定（层数仍待确认）。依据：用户确认用途 + 地图轮廓 + 卫星图/航拍。` : u.blueCanopy ? `附属楼（用途待确认）：v10 实景核对——卫星图中为带女儿墙的平屋面实体建筑（约 45 × 15 m），南侧沿墙一条蓝色顶棚；2022 航拍 vjshi_16s 可见带窗外墙。原按 3.5 m 轻钢连廊/车棚建模，已改为楼房；${u.floors} 层为推定（待确认）。依据：地图轮廓 + 卫星图/航拍。` : `附属建筑（用途待确认），按 ${u.floors} 层推定。依据：地图轮廓 + 待确认。` }[u.style];
    registerPart({ id, parent: 'zone.life', name: u.name, category: '建筑', basis, desc: u.note ? desc + u.note : desc, craft: '框架/砖混结构（推定）。' });
    if (u.style === 'dorm') {
      const balc = [], rails = [];
      const res = buildMass({ id, poly: P, floors: u.floors, fh: u.fh, wall: M.coating, trim: M.coatingWarm, parapet: 1.0, equipment: !u.solar,
        win: { w: 1.2, h: 1.5, sill: 0.95, bay: 3.3, frame: 0xf0f0ec, surround: false, litP: 0.6 }, doors: [{ dir: [1, 0], w: 2.4, h: 2.9 }], compBasis: basis,
        onWindow: (m, f, fl) => { if (u.balcony === false || f.n[1] < 0.8 || fl < 1) return; const g = RB(-1.3, 1.3, -0.95, -0.8, 0, 1.3, 0.03, 1); g.applyMatrix4(m); balc.push(g); const r = merge([B(-1.3, 1.3, -0.8, 0.25, 1.22, 1.3), tube([-1.2, 1.9, 1.15], [1.2, 1.9, 1.15], 0.02, 5), tube([-1.2, 1.9, 0.6], [1.2, 1.9, 0.6], 0.02, 5)]); r.applyMatrix4(m); rails.push(r); } });
      if (u.solar) {   // v10：屋顶满铺太阳能板（卫星图 + 航拍 vjshi_10.5s/12s）
        const bb = polyBBox(orthoSnap(cleanPoly(P))), y = u.floors * u.fh, pv = [], fr = [];
        for (let x = bb.x0 + 1.6; x + 1.0 < bb.x1 - 1.4; x += 2.3) { pv.push(RB(x, x + 1.0, y + 0.9, y + 1.0, bb.z0 + 1.5, bb.z1 - 1.5, 0.01, 1)); fr.push(B(x + 0.45, x + 0.55, y, y + 0.9, bb.z0 + 1.6, bb.z1 - 1.6)); }
        const pvM = mat('glass', { color: 0x2a3f5c, roughness: 0.15, metalness: 0.6 });
        reg(id + '.solar', id, '屋顶太阳能板', grp(mesh(merge(pv), pvM), mesh(merge(fr), M.galv)), { basis: '卫星图 + 航拍 vjshi_10.5s/12s', desc: 'v10 实景核对：屋顶满铺南北向成排的太阳能集热/光伏板（卫星图与正俯视航拍均清楚可见），钢支架架空约 0.9 m。', craft: '屋面预埋支座 + 镀锌钢支架 + 组件压块固定。', material: ['glass', 'galv'] });
      }
      if (balc.length) reg(id + '.balcony', id, '阳台与晾衣杆', grp(mesh(merge(balc), M.white), mesh(merge(rails), M.stainless)), { basis, desc: '南向阳台板、栏板与晾衣杆（宿舍常见做法，推定）。', craft: '悬挑板 + 栏板；不锈钢晾衣杆。', material: ['coating', 'stainless'] });
    } else if (u.style === 'shop' || u.style === 'kiosk') {
      const big = u.style === 'shop';
      const res = buildMass({ id, poly: P, floors: 1, fh: u.fh, wall: M.coatingWarm, trim: M.white, parapet: 0.6, belts: false, equipment: false,
        win: { w: big ? 2.6 : 1.4, h: big ? 2.3 : 1.2, sill: big ? 0.5 : 1.0, bay: big ? 3.2 : 2.5, frame: 0x8f979c, surround: false, litP: 0.9, transom: false },
        doors: [{ dir: fd, w: big ? 2.4 : 1.0, h: 2.6, canopy: u.doorCanopy !== false }], compBasis: basis });
      const f = faceDir(res.faces, fd);
      if (f) {
        const [x, z] = facePoint(f, 0.5, 0.25), n = f.n, t = [(f.b[0] - f.a[0]) / f.len, (f.b[1] - f.a[1]) / f.len], L = Math.min(f.len - 1, big ? 9 : 4.5);
        const board = edgeBox([x - t[0] * L / 2, z - t[1] * L / 2], [x + t[0] * L / 2, z + t[1] * L / 2], n, -0.2, 0.05, u.fh - 1.25, u.fh - 0.15, 0);
        const sign = textPlane('小卖部', x + n[0] * 0.07, u.fh - 0.7, z + n[1] * 0.07, n, 0.8, { color: '#fff6e0', key: 'redSign', weight: 800, emissive: 0xffe0a0, night: [0, 1.5], metal: 0.1 });
        const can = edgeBox([x - t[0] * (L / 2 + 0.5), z - t[1] * (L / 2 + 0.5)], [x + t[0] * (L / 2 + 0.5), z + t[1] * (L / 2 + 0.5)], n, -0.25, u.canopyD ?? (big ? 2.4 : 1.3), 2.85, 3.0, 0);
        reg(id + '.sign', id, '门头招牌与雨棚', grp(mesh(board, M.redSign), sign, mesh(can, mat('trimBlue', { color: 0x2f6fb0, roughness: 0.5 }))), { basis, desc: '红底门头招牌“小卖部”与门前雨棚（用户确认）。', craft: MATLIB.redSign.craft, material: ['redSign', 'trimBlue'] });
      }
    } else {
      const res = buildMass({ id, poly: P, floors: u.floors, fh: u.fh, wall: M.coating, trim: M.coatingWarm, parapet: 0.9,
        win: { w: 1.5, h: 1.8, sill: 0.9, bay: 3.6, frame: 0xe6e8e8, surround: false }, doors: [{ dir: [0, 1], w: 2.2, h: 2.8 }], compBasis: BASIS.TBD });
      const f = u.blueCanopy && faceDir(res.faces, [0, 1]);
      if (f) {   // v10：南侧沿墙蓝色顶棚（卫星图）
        const can = edgeBox(f.a, f.b, f.n, 0, 2.6, 2.7, 2.85, 0), posts = [];
        for (let k = 0; k <= Math.floor(f.len / 4.5); k++) { const [x, z] = facePoint(f, Math.min(0.98, Math.max(0.02, k * 4.5 / f.len)), 2.4); posts.push(cyl(0.06, 0.06, 2.7, x, 0, z, 8)); }
        reg(id + '.canopy', id, '南侧蓝色顶棚', grp(mesh(can, mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: 0x2f7fd6, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide })), mesh(merge(posts), M.steelDark)),
          { basis: '卫星图', desc: 'v10 实景核对：卫星图中楼南侧沿墙一条蓝色顶棚（宽约 2.6 m，推定为自行车棚/雨棚）。', craft: MATLIB.corrSteel.craft, material: ['corrSteel', 'steelPaint'] });
      }
    }
  }
}
/* G/H/I：轻钢顶棚（连廊/车棚，待确认） */
function buildCanopies() {
  for (const [k, c] of Object.entries(CONFIG.canopies)) {
    const P = orthoSnap(cleanPoly(WP(c.poly))), id = 'b.' + k, h = c.height, bb = polyBBox(P);
    if (c.carport) { buildCarport(k, c, P, bb); continue; }
    registerPart({ id, parent: 'zone.life', name: c.name, category: '构筑物', basis: BASIS.TBD, desc: `地图细长轮廓（未命名 ${c.poly}），默认按连廊/车棚做成 ${h} m 高的轻钢顶棚。依据：地图轮廓 + 待确认。`, craft: '钢柱 + 钢檩条 + 压型钢板/阳光板屋面。' });
    const roof = extrudePoly(P, h, h + 0.16, { bevel: 0.03 }), cols = [], beams = [];
    const long = (bb.x1 - bb.x0) > (bb.z1 - bb.z0), L = long ? bb.x1 - bb.x0 : bb.z1 - bb.z0, n = Math.max(2, Math.round(L / 5));
    for (let i = 0; i <= n; i++) for (const s of [0.12, 0.88]) {
      const x = long ? bb.x0 + 0.4 + (L - 0.8) * i / n : lerp(bb.x0, bb.x1, s), z = long ? lerp(bb.z0, bb.z1, s) : bb.z0 + 0.4 + (L - 0.8) * i / n;
      if (!pointInPoly(x, z, P)) continue;
      cols.push(cyl(0.1, 0.1, h, x, 0, z, 10), RB(x - 0.25, x + 0.25, 0, 0.15, z - 0.25, z + 0.25, 0.03, 1));
    }
    reg(id + '.roof', id, '轻钢顶棚', mesh(roof, mat('steelPaint', { color: 0x9db4c4, roughness: 0.5, metalness: 0.4 })), { basis: BASIS.TBD, desc: '压型钢板屋面（颜色推定）。', craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
    reg(id + '.cols', id, '钢柱', mesh(merge(cols), M.steelDark), { basis: BASIS.TBD, desc: `钢管柱，间距约 ${(L / n).toFixed(1)} m。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
    FOOTPRINTS.push({ poly: P, pad: 1 });
  }
}

/* 停车场车棚 I（官方示意图“停车场”；钢结构单坡波纹板顶） */
function buildCarport(k, c, P, bb) {
  const id = 'b.' + k, long = (bb.z1 - bb.z0) > (bb.x1 - bb.x0), L = long ? bb.z1 - bb.z0 : bb.x1 - bb.x0, Wd = long ? bb.x1 - bb.x0 : bb.z1 - bb.z0;
  registerPart({ id, parent: 'zone.life', name: c.name, category: '构筑物', basis: c.basis || '官方示意图 + 校园地图',
    desc: `依据：官方 2025 开放日示意图（正门与图书馆之间标“停车场”，画有长条形坡顶车棚）+ 地图 clutter2 轮廓（约 ${Wd.toFixed(0)} × ${L.toFixed(0)} m）；构造与高度推定。钢结构单坡车棚：一侧钢柱高约 ${(c.height + 0.8).toFixed(1)} m、另一侧约 ${(c.height - 0.6).toFixed(1)} m，屋面为波纹压型钢板；棚下停放车辆（示意）。`, craft: '钢柱 + 钢梁 + C 型钢檩条 + 波纹压型钢板屋面；柱脚预埋件。' });
  const hi = c.height + 0.8, lo = c.height - 0.6, n = Math.max(2, Math.round(L / 6)), cols = [], beams = [], cars = [], carC = [];
  const at = (u, v) => long ? [lerp(bb.x0, bb.x1, v), bb.z0 + u] : [bb.x0 + u, lerp(bb.z0, bb.z1, v)];
  for (let i = 0; i <= n; i++) { const u = 0.4 + (L - 0.8) * i / n;
    for (const [v, hh] of [[0.06, hi], [0.94, lo]]) { const [x, z] = at(u, v); cols.push(RB(x - 0.13, x + 0.13, 0, hh, z - 0.13, z + 0.13, 0.02, 1), RB(x - 0.3, x + 0.3, 0, 0.12, z - 0.3, z + 0.3, 0.02, 1)); }
    const [ax, az] = at(u, 0), [bx, bz] = at(u, 1); beams.push(tube([ax, hi + 0.15 - 0.06 * 0, az], [bx, lo - 0.06, bz], 0.09, 6)); }
  if (c.arch) return buildArchCarport(id, c, P, bb, long, L, Wd, at, n);
  const roofG = new THREE.PlaneGeometry(L + 0.6, Math.hypot(Wd + 0.8, hi - lo), Math.round(L / 0.2), 1);
  const pa = roofG.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.abs(Math.sin(pa.getX(i) / 0.2 * Math.PI)) * 0.04);
  const uvA = roofG.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * (L + 0.6), uvA.getY(i) * 3);
  roofG.computeVertexNormals(); roofG.rotateX(-Math.PI / 2); roofG.rotateX(-Math.atan2(hi - lo, Wd + 0.8));
  if (long) roofG.rotateY(Math.PI / 2 * -1);
  const [mx, mz] = at(L / 2, 0.5); roofG.translate(mx, (hi + lo) / 2 + 0.2, mz);
  const carG = merge([RB(-0.9, 0.9, 0.25, 0.95, -2.2, 2.2, 0.2, 2), RB(-0.8, 0.8, 0.95, 1.45, -1.2, 1.1, 0.25, 2)]);
  const pal = [0xf2f2f2, 0x1f2328, 0x9aa1a8, 0xb03a2e, 0x2c4f7c, 0xd8d4c8];
  for (let i = 0; i < n * 2; i++) { if (rand() < 0.3) continue; const [x, z] = at(1.4 + (L - 2.8) * (i + 0.5) / (n * 2), 0.5); cars.push(long ? TRS(x, 0, z, Math.PI / 2) : TRS(x, 0, z, 0)); carC.push(new THREE.Color(pal[Math.floor(rand() * pal.length)])); }
  const roofM = mat('corrSteel', { color: 0xc9d3da, roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide });
  reg(id + '.roof', id, '单坡波纹钢板屋面', mesh(roofG, roofM), { desc: '单坡压型钢板屋面（波距约 0.2 m），坡向一侧排水。', craft: MATLIB.corrSteel.craft, material: ['corrSteel'] });
  reg(id + '.frame', id, '钢柱与钢梁', mesh(merge([...cols, ...beams]), M.steelDark), { desc: `钢柱 ${2 * (n + 1)} 根，柱距约 ${(L / n).toFixed(1)} m；斜钢梁承檩。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
  reg(id + '.cars', id, '停放车辆（示意）', instanced(carG, mat('steelPaint', { color: 0xffffff, roughness: 0.35, metalness: 0.6 }), cars, { colors: carC }), { basis: BASIS.STD, desc: '棚下停放的小汽车（示意）。', craft: '—', material: ['steelPaint'] });
  FOOTPRINTS.push({ poly: P, pad: 1 });
}

/* v10：蓝色彩钢拱形顶车棚（2022 航拍正门街景） */
function buildArchCarport(id, c, P, bb, long, L, Wd, at, n) {
  const h = c.height, rise = Math.min(2.2, Wd * 0.22), cols = [], beams = [], cars = [], carC = [];
  const PartP = PARTS.get(id); if (PartP) PartP.desc = `v10 实景核对（2022 航拍 vjshi_2s–10s：自西隔黄河南大街看正门，${c.note || '正门南侧沿街一长排蓝色彩钢拱形顶车棚'}）：钢柱两侧等高约 ${h} m，拱形（筒拱）蓝色压型钢板屋面，拱高约 ${rise.toFixed(1)} m；位置取地图 clutter2 轮廓（约 ${Wd.toFixed(0)} × ${L.toFixed(0)} m）。${c.note ? '原模型为 3.5 m 平顶轻钢棚，已修正' : '原模型为灰白单坡波纹板，已修正'}。卫星图（较早）此处为露天停车位，车棚应为后建。${c.gateGap && G_SHIFT.dz > 0 ? `v11 用户确认：G 离正门没那么远——按地图 clutter0 原位置，G 南端距门卫室北墙约 ${G_SHIFT.gap0.toFixed(1)} m，现整体向南（正门方向）平移 ${G_SHIFT.dz.toFixed(1)} m，南端距门卫室北墙约 ${G_SHIFT.gap.toFixed(1)} m（具体距离为推定）；通往 G 的地图道路 path17 末端随之截到 G 新南端。` : ''}`;
  for (let i = 0; i <= n; i++) { const u = 0.4 + (L - 0.8) * i / n;
    for (const v of [0.04, 0.96]) { const [x, z] = at(u, v); cols.push(RB(x - 0.11, x + 0.11, 0, h, z - 0.11, z + 0.11, 0.02, 1), RB(x - 0.28, x + 0.28, 0, 0.12, z - 0.28, z + 0.28, 0.02, 1)); }
    const pts = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16, [x, z] = at(u, 0.04 + 0.92 * (0.5 + 0.5 * Math.cos(a))); pts.push(new THREE.Vector3(x, h + Math.sin(a) * rise, z)); }
    beams.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.07, 5)); }
  const sk = new THREE.CylinderGeometry(1, 1, L + 0.6, 32, 1, true, 0, Math.PI); sk.rotateZ(Math.PI / 2); sk.scale(1, rise, Wd * 0.5);
  if (long) sk.rotateY(Math.PI / 2);
  const [mx, mz] = at(L / 2, 0.5); sk.translate(mx, h + 0.05, mz);
  const carG = merge([RB(-0.9, 0.9, 0.25, 0.95, -2.2, 2.2, 0.2, 2), RB(-0.8, 0.8, 0.95, 1.45, -1.2, 1.1, 0.25, 2)]);
  const pal = [0xf2f2f2, 0x1f2328, 0x9aa1a8, 0xb03a2e, 0x2c4f7c, 0xd8d4c8];
  for (let i = 0; i < n * 2; i++) { if (rand() < 0.3) continue; const [x, z] = at(1.4 + (L - 2.8) * (i + 0.5) / (n * 2), 0.5); cars.push(long ? TRS(x, 0, z, Math.PI / 2) : TRS(x, 0, z, 0)); carC.push(new THREE.Color(pal[Math.floor(rand() * pal.length)])); }
  const roofM = mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: c.arch.color, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide });
  reg(id + '.roof', id, '蓝色彩钢拱形屋面', mesh(sk, roofM), { basis: '航拍 vjshi_2s–10s', desc: 'v10 实景核对：蓝色彩涂压型钢板筒拱屋面（2022 航拍正门街景）。', craft: MATLIB.corrSteel.craft, material: ['corrSteel'] });
  reg(id + '.frame', id, '钢柱与拱形钢梁', mesh(merge([...cols, ...beams]), M.steelDark), { desc: `钢柱 ${2 * (n + 1)} 根，柱距约 ${(L / n).toFixed(1)} m；弧形钢梁承檩。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
  reg(id + '.cars', id, '停放车辆（示意）', instanced(carG, mat('steelPaint', { color: 0xffffff, roughness: 0.35, metalness: 0.6 }), cars, { colors: carC }), { basis: BASIS.STD, desc: '棚下停放的小汽车（示意）。', craft: '—', material: ['steelPaint'] });
  FOOTPRINTS.push({ poly: P, pad: 1 });
}
/* v10：地图未画、按卫星图补建的建筑（CONFIG.extraBuildings） */
function buildExtraBuildings() {
  for (const [k, C] of Object.entries(CONFIG.extraBuildings || {})) {
    const id = 'b.x' + k, R0 = C.pitched.rects[0];
    registerPart({ id, parent: 'zone.teach', name: C.name, category: '建筑', basis: BASIS.SAT,
      desc: `v10 实景核对：lnsylight 地图未画此楼，但卫星图（ref/sat/esri_z19_north.png）中清楚可见——位于食堂以东网球场 Q 的东侧、紧贴东围墙，南北向长条，约 ${(R0.x1 - R0.x0).toFixed(0)} × ${(R0.z1 - R0.z0).toFixed(0)} m，四坡屋面、檐口为粉红色；2022 航拍 vjshi_48s 右上角可见红砖墙 + 粉白坡屋面。用途不明，层数 ${C.floors} 层为推定（待确认）。`, craft: '砖混结构（推定），清水红砖外墙，彩钢坡屋面。' });
    buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.redBrick, trim: mat('concrete', { color: 0x9c9a94, roughness: 0.85 }), parapet: 0, beltH: 0.16, equipment: false,
      win: { w: 1.5, h: 1.9, sill: 0.95, bay: 3.6, frame: 0xf2f2ee, trimColor: 0xe8e4dc, surround: false }, doors: [{ dir: [-1, 0], w: 2.2, h: 2.8 }], compBasis: BASIS.SAT });
    pitchedRoof(id, C.floors * C.fh, C.pitched, M.redBrick, '卫星图 + 航拍 vjshi_48s');
  }
}
/* v11：车棚 G 向南（正门方向）平移，使 G 南端与门卫室北墙的南北向净距 = CONFIG.canopies.G.gateGap；返回平移量（m） */
const G_SHIFT = { dz: 0, gap0: 0, gap: 0, houseN: 0 };
function shiftCarportG() {
  const c = CONFIG.canopies.G; if (!c || !c.gateGap) return;
  const GF = gateFrame(cleanPoly(WP('boundary'))), houseN = GF.gz + GF.house[0];   // 门卫室北墙 z
  const P = WP(c.poly), bb = polyBBox(P), dz = (houseN - c.gateGap) - bb.z1;
  Object.assign(G_SHIFT, { dz, gap0: houseN - bb.z1, gap: c.gateGap, houseN });
  if (dz <= 0) return;
  MAP.polys[c.poly] = P.map(([x, z]) => [x, z + dz]);
}
function buildAllBuildings() {
  shiftCarportG();
  if (CONFIG.bridge) MAP.polys['科技楼'] = techPolyNoBump();   // v9：地图中科技楼伸向主楼的连接体改为悬空连廊（buildBridge）
  { const s0 = _seed; buildMainBuilding(); _seed = (s0 - 1621000173) | 0; }   // v14：主楼窗数变了，把全局随机序列对齐到改前的状态（其余随机摆放不变）
  buildTech(); buildHall(); buildArt(); buildIntl(); buildSenior3(); buildStaff(); buildCanteen(); buildOld1(); buildLibrary(); buildGym(); buildAnnexes(); buildCanopies(); buildExtraBuildings();
}
