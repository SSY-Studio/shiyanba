/* ============================ 园林、雕塑与小品（按地图 marker 定位） ============================ */
const SCULPT_SPOTS = [];
const PROP_CLEAR = [];   // 雕像正前方禁放小品区 {c, dir:[dx,dz], front:[d0,d1], half, side}：落入区内的路灯/长椅/垃圾桶横移到两侧
/* 胸像（简化人像：胸肩 + 颈 + 头），本地原点在胸像底面中心，面向 +Z */
function bustGeo(s = 1) {
  const g = [];
  const chest = new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.66, 0.12], [0.6, 0.45], [0.42, 0.66], [0.2, 0.74], [0, 0.76]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  chest.scale(1, 1, 0.55); g.push(chest);
  g.push(cyl(0.12, 0.14, 0.22, 0, 0.7, 0.0, 12));
  const head = new THREE.SphereGeometry(0.24, 20, 16); head.scale(0.86, 1.08, 0.98); head.translate(0, 1.12, 0.02); g.push(head);
  const nose = new THREE.ConeGeometry(0.045, 0.1, 8); nose.rotateX(Math.PI / 2); nose.translate(0, 1.1, 0.26); g.push(nose);
  const cap = new THREE.SphereGeometry(0.255, 18, 10, 0, Math.PI * 2, 0, 1.25); cap.scale(0.9, 0.9, 1.0); cap.translate(0, 1.16, 0.0); g.push(cap);
  for (const sd of [-1, 1]) { const ear = new THREE.SphereGeometry(0.05, 8, 6); ear.scale(0.5, 1, 0.8); ear.translate(sd * 0.205, 1.1, 0); g.push(ear); }
  const m = merge(g); m.scale(s, s, s); return m;
}
function pedestal(w, h, d, text, x, z, ry, gold = '#e2c070') {
  const g = new THREE.Group();
  const base = RB(-w / 2 - 0.3, w / 2 + 0.3, 0, 0.3, -d / 2 - 0.3, d / 2 + 0.3, 0.04), body = RB(-w / 2, w / 2, 0.3, h, -d / 2, d / 2, 0.04), cap = RB(-w / 2 - 0.08, w / 2 + 0.08, h, h + 0.12, -d / 2 - 0.08, d / 2 + 0.08, 0.03);
  g.add(mesh(merge([base, body, cap]), M.blackGranite));
  if (text) { const t = textPlane(text, 0, 0.3 + (h - 0.3) * 0.5, d / 2 + 0.012, [0, 1], Math.min(0.42, (h - 0.3) * 0.32), { color: gold, weight: 700, night: [0.05, 0.6] }); g.add(t); }
  g.position.set(x, 0, z); g.rotation.y = ry; return g;
}

function buildLandmarks() {
  const MK = MAP.markers;
  /* —— 升旗台 + 2 根旗杆（v6 用户确认：高杆挂国旗，矮杆为空杆）—— */
  {
    const [x, z] = MW(...CONFIG.buildings.main.flag), id = 'lm.flag';
    registerPart({ id, parent: 'zone.garden', name: '升旗台与旗杆', category: '小品', basis: BASIS.USER + ' + 实拍照片 L017 L021', desc: '主教学楼前（地图约 (543,958)）的升旗台，南侧即跑道北直道。旗杆：用户确认只有 2 根——一根高杆（约 15 m）挂国旗，位于台的南北中心线上（L017 L021 国旗杆正对主楼大门中轴）；一根矮杆（约 14 m）为空杆、不挂旗，在其东侧约 1.6 m 并列（L017/L021 中高杆两侧各见一根较矮杆，按用户确认现状只保留一根，取东侧为推定；杆距与高度比按照片估算）。台基尺寸推定。', craft: '花岗岩台基 + 不锈钢锥形旗杆，电动升旗装置。' });
    const pl = [RB(x - 7, x + 7, 0, 0.18, z - 3.5, z + 3.5, 0.04), RB(x - 6.2, x + 6.2, 0.18, 0.36, z - 2.8, z + 2.8, 0.04), RB(x - 5.4, x + 5.4, 0.36, 0.54, z - 2.1, z + 2.1, 0.04)];
    const rails = []; for (let i = 0; i <= 14; i++) { const xx = x - 5.2 + i * 10.4 / 14; rails.push(B(xx - 0.02, xx + 0.02, 0.54, 1.4, z - 2.0, z - 1.96)); } rails.push(tube([x - 5.2, 1.4, z - 1.98], [x + 5.2, 1.4, z - 1.98], 0.03));
    const poles = [], flags = [];
    [[0, 15], [1.6, 13.8]].forEach(([dx, h], i) => {
      poles.push(cyl(0.05, 0.11, h, x + dx, 0.54, z, 12), new THREE.SphereGeometry(0.12, 10, 8).translate(x + dx, 0.54 + h + 0.1, z), cyl(0.06, 0.06, 0.08, x + dx, 0.54 + h - 0.12, z, 10));   // 顶部球饰 + 滑轮座
      if (i === 1) poles.push(tube([x + dx + 0.07, 0.54 + h - 0.12, z], [x + dx + 0.07, 1.6, z], 0.006, 3));   // 空杆的升旗绳
    });
    // 旗帜（带波动的细分平面）
    const flagGeo = (w, h) => { const g = new THREE.PlaneGeometry(w, h, 16, 4); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const u = (pa.getX(i) + w / 2) / w; pa.setZ(i, Math.sin(u * 6) * 0.18 * u); } g.translate(w / 2, 0, 0); g.computeVertexNormals(); return g; };
    const fc = cnv(384, 256), fx = fc.getContext('2d'); fx.fillStyle = '#d62a20'; fx.fillRect(0, 0, 384, 256);
    const star = (cx, cy, r, rot) => { fx.beginPath(); for (let i = 0; i < 10; i++) { const rr2 = i % 2 ? r * 0.38 : r, a = rot - Math.PI / 2 + i * Math.PI / 5; fx.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } fx.closePath(); fx.fill(); };
    fx.fillStyle = '#ffde00'; star(64, 64, 38, 0); for (const [sx, sy] of [[128, 26], [154, 52], [154, 90], [128, 116]]) star(sx, sy, 13, Math.atan2(64 - sy, 64 - sx) + Math.PI / 2);
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    const flagM = mat('redSign', { map: ft, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
    const f1 = flagGeo(2.88, 1.92); f1.rotateY(Math.PI); f1.translate(x, 0.54 + 15 - 1.0, z);   // 国旗向西飘（避开东侧空杆）
    reg(id + '.base', id, '升旗台台基与栏杆', grp(mesh(merge(pl), M.granite), mesh(merge(rails), M.stainless)), { desc: '三级花岗岩台基，北侧不锈钢栏杆（推定）。', craft: MATLIB.granite.craft, material: ['granite', 'stainless'] });
    reg(id + '.poles', id, '旗杆与旗帜', grp(mesh(merge(poles), M.stainless), mesh(f1, flagM)), { basis: BASIS.USER, desc: '用户确认：只有两根不锈钢锥形旗杆——高杆约 15 m 悬挂国旗（台中心线），矮杆约 14 m 在东侧约 1.6 m 并列、空杆不挂旗（顶部球饰 + 滑轮）。原先两侧校旗及多余旗杆已删除。', craft: MATLIB.stainless.craft, material: ['stainless', 'redSign'] });
    NO_TREE.push({ c: [x, z], r: 10 });
  }

  buildRound2Sculptures();   // 雷锋像 / 车向忱像 / 青春时代 / 爱因斯坦门 / 老校门 / 红门长廊 / 放心刻石 / 兔子灯（16b-sculpt2.js）
  /* —— 学子广场 —— */
  {
    const [x, z] = MK['学子广场'], id = 'lm.square';
    registerPart({ id, parent: 'zone.garden', name: '学子广场', category: '广场', basis: BASIS.MAP, desc: '地图标注的学子广场：圆形花岗岩铺装广场（半径约 15 m，推定），中心为同心圆铺装与环形坐凳。', craft: MATLIB.granite.craft });
    const g = [arcBand(x, z, 4.6, 5.0, 0, Math.PI * 2, 0.045, 64), arcBand(x, z, 9.6, 10.0, 0, Math.PI * 2, 0.045, 80)];
    const seat = arcSolid(x, z, 11.8, 12.4, 0.3, Math.PI * 2 - 0.3, 0, 0.45, 80);
    reg(id + '.pave', id, '同心圆铺装与环形坐凳', grp(mesh(merge(g), M.darkStone, { cast: false }), mesh(seat, M.granite)), { desc: '深色石材同心圆分隔带与环形石坐凳（推定）。', craft: MATLIB.granite.craft, material: ['darkStone', 'granite'] });
  }
  buildKeyStatue();
  buildGarden();
  buildMottoSign();
}

const PINE_SPOTS = [];
