/* ============================ 彩钢板器材房（C，沿用一期模型与室内） ============================ */
const INTERIOR_LIGHTS = [];
function buildShed() {
  const P = orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly))), bb = polyBBox(P);
  const x0 = bb.x0, x1 = bb.x1, z0 = bb.z0, z1 = bb.z1, eave = 3.2, ridge = 4.1, xc = (x0 + x1) / 2, t = 0.1, pl = 0.5;
  FOOTPRINTS.push({ poly: P, pad: 2, noApron: !!CONFIG.endRubber });   // v9：四周为满铺塑胶 / 柏油，不另做散水铺装
  const view = { pos: [x1 - 0.9, 1.65, z0 + 1.0], target: [xc - 0.6, 1.0, z1 - 4] };
  registerPart({ id: 'shed', parent: 'zone.sport', name: '彩钢板器材房（C）', category: '建筑', basis: BASIS.PHOTO, view,
    desc: '地图未命名轮廓 C（b12），位于篮球场 L 南侧、跑道西端外侧。单层彩钢板活动房：白色竖向波纹彩钢板墙面、蓝色包边与屋脊线、双坡缓屋顶、正面 3 樘蓝框多格窗、底部红褐色砖砌勒脚（实拍照片）。室内为器材室（可进入查看，内部物品为合理推定）。',
    craft: '混凝土条基 + 砖砌勒脚 → 钢柱/钢梁 → C 型钢檩条与墙梁 → 彩钢夹芯板墙面、屋面 → 包边收口。' });

  // 勒脚
  const doorX = [xc - 1, xc + 1];
  const plinth = [B(x0, x1, 0, pl, z0, z0 + 0.24), B(x0, x0 + 0.24, 0, pl, z0, z1), B(x1 - 0.24, x1, 0, pl, z0, z1),
    B(x0, doorX[0], 0, pl, z1 - 0.24, z1), B(doorX[1], x1, 0, pl, z1 - 0.24, z1)];
  registerPart({ id: 'shed.plinth', parent: 'shed', name: '砖砌勒脚', basis: BASIS.PHOTO, desc: '墙体底部约 0.5 m 高红褐色砖砌勒脚。', craft: MATLIB.masonry.craft, object: mesh(merge(plinth), M.masonry) });
  registerPart({ id: 'shed.floor', parent: 'shed', name: '室内地坪', basis: BASIS.STD, desc: '混凝土地坪，表面压光。', craft: MATLIB.concrete.craft, object: mesh(B(x0 + 0.2, x1 - 0.2, 0, 0.12, z0 + 0.2, z1 - 0.2), M.concrete, { cast: false }) });

  // 墙体
  registerPart({ id: 'shed.walls', parent: 'shed', name: '彩钢板墙体', category: '分组', basis: BASIS.PHOTO, desc: '白色竖向波纹彩钢板（夹芯板）墙面，可单独隐藏以查看室内。', craft: MATLIB.corrSteel.craft });
  const winZ = [z0 + 3.5, (z0 + z1) / 2, z1 - 3.5], ww = 2.1, wy = [1.0, 2.35];
  const front = wallWithOpenings('z', x1 - t - 0.05, x1 - 0.05, z0, z1, pl, eave, winZ.map(z => ({ u0: z - ww / 2, u1: z + ww / 2, y0: wy[0], y1: wy[1] })));
  registerPart({ id: 'shed.walls.front', parent: 'shed.walls', name: '正立面墙（东）', desc: '面向操场，开 3 樘蓝框多格窗。', object: mesh(front, M.corr) });
  registerPart({ id: 'shed.walls.back', parent: 'shed.walls', name: '背立面墙（西）', object: mesh(wallWithOpenings('z', x0 + 0.05, x0 + 0.05 + t, z0, z1, pl, eave, []), M.corr) });
  const gable = (z, withDoor) => {
    const parts = [wallWithOpenings('x', z - t / 2, z + t / 2, x0 + 0.05, x1 - 0.05, withDoor ? 0 : pl, eave, withDoor ? [{ u0: doorX[0], u1: doorX[1], y0: 0, y1: 2.4 }] : [])];
    if (withDoor) parts.push(B(x0 + 0.05, doorX[0], 0, pl, z - t / 2, z + t / 2), B(doorX[1], x1 - 0.05, 0, pl, z - t / 2, z + t / 2)); // 被勒脚遮挡部分
    const sh = new THREE.Shape([new THREE.Vector2(x0 + 0.05, eave), new THREE.Vector2(x1 - 0.05, eave), new THREE.Vector2(xc, ridge)]);
    const tg = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); tg.translate(0, 0, z - t / 2); parts.push(tg);
    return merge(parts);
  };
  registerPart({ id: 'shed.walls.north', parent: 'shed.walls', name: '北山墙', object: mesh(gable(z0 + 0.05 + t / 2, false), M.corr) });
  registerPart({ id: 'shed.walls.south', parent: 'shed.walls', name: '南山墙（入口）', desc: '设双开门洞口（门扇为推定）。', object: mesh(gable(z1 - 0.05 - t / 2, true), M.corr) });

  // 窗与门
  const fr = [], gl = [];
  for (const z of winZ) {
    const xa = x1 - t - 0.06, xb = x1 + 0.02, za = z - ww / 2, zb = z + ww / 2;
    fr.push(B(xa, xb, wy[0], wy[0] + 0.06, za, zb), B(xa, xb, wy[1] - 0.06, wy[1], za, zb), B(xa, xb, wy[0], wy[1], za, za + 0.06), B(xa, xb, wy[0], wy[1], zb - 0.06, zb));
    for (let k = 1; k < 4; k++) fr.push(B(xa + 0.03, xb - 0.03, wy[0], wy[1], za + ww * k / 4 - 0.025, za + ww * k / 4 + 0.025));
    fr.push(B(xa + 0.03, xb - 0.03, (wy[0] + wy[1]) / 2 - 0.025, (wy[0] + wy[1]) / 2 + 0.025, za, zb));
    gl.push(B(x1 - 0.1, x1 - 0.09, wy[0], wy[1], za, zb));
  }
  const winG = new THREE.Group(); winG.add(mesh(merge(fr), M.trim), mesh(merge(gl), M.glass, { cast: false }));
  registerPart({ id: 'shed.windows', parent: 'shed', name: '蓝框多格窗（3 樘）', basis: BASIS.PHOTO, desc: '正立面 3 樘蓝色窗框多格窗。', craft: MATLIB.windowFrame.craft, material: ['trimBlue', 'glass'], object: winG });
  const doorG = new THREE.Group();
  const leaf = B(0, 1.0, 0, 2.38, -0.025, 0.025);
  const l1 = mesh(leaf.clone(), M.trim); l1.position.set(doorX[0], 0.01, z1 - 0.1); l1.rotation.y = -1.2;
  const l2 = mesh(leaf.clone().translate(-1.0, 0, 0), M.trim); l2.position.set(doorX[1], 0.01, z1 - 0.1); l2.rotation.y = 1.2;
  doorG.add(l1, l2);
  registerPart({ id: 'shed.door', parent: 'shed', name: '双开门（开启状态）', basis: BASIS.STD, desc: '南山墙入口双开钢门，示意为开启。', craft: '钢门框预埋，门扇合页连接。', material: ['trimBlue'], object: doorG });

  // 屋面 + 包边
  const half = (x1 - x0) / 2 + 0.3, rise = ridge - eave, ang = Math.atan2(rise, (x1 - x0) / 2), len = half / Math.cos(ang);
  const roofG = [];
  for (const s of [-1, 1]) {
    const g = boxGeo(len, 0.06, z1 - z0 + 0.5); g.rotateZ(-s * ang);
    const xm = xc + s * half / 2, ym = ridge - (half / 2) * Math.tan(ang) + 0.05;
    g.translate(xm, ym, (z0 + z1) / 2); roofG.push(g);
  }
  registerPart({ id: 'shed.roof', parent: 'shed', name: '双坡屋面', basis: BASIS.PHOTO, desc: '双坡缓屋顶，压型彩钢板，可单独隐藏查看室内。', craft: MATLIB.corrSteel.craft, material: ['corrSteel'], object: mesh(merge(roofG), M.corr) });
  const trim = [B(xc - 0.25, xc + 0.25, ridge + 0.04, ridge + 0.16, z0 - 0.28, z1 + 0.28)];
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) trim.push(B(x - 0.08, x + 0.08, pl, eave, z - 0.08, z + 0.08));
  trim.push(B(x1 - 0.02, x1 + 0.1, eave - 0.2, eave, z0, z1), B(x0 - 0.1, x0 + 0.02, eave - 0.2, eave, z0, z1));
  trim.push(B(x1 - 0.02, x1 + 0.08, pl - 0.02, pl + 0.06, z0, z1), B(x0 - 0.08, x0 + 0.02, pl - 0.02, pl + 0.06, z0, z1));
  for (const z of [z0 - 0.27, z1 + 0.27]) for (const s of [-1, 1]) trim.push(tube([xc, ridge + 0.08, z], [xc + s * (half + 0.02), ridge - half * Math.tan(ang) + 0.06, z], 0.06));
  registerPart({ id: 'shed.trim', parent: 'shed', name: '蓝色包边与屋脊', basis: BASIS.PHOTO, desc: '转角、檐口、勒脚压顶、山墙封檐及屋脊均为蓝色彩钢包边（实拍照片）。', craft: MATLIB.trimBlue.craft, object: mesh(merge(trim), M.trim) });

  // —— 室内 ——
  registerPart({ id: 'shed.interior', parent: 'shed', name: '室内（器材室）', category: '分组', basis: BASIS.STD, view,
    desc: '存放球类、标志桶、跨栏架、体操垫等体育器材；布置为合理推定。', craft: '货架靠墙固定，器材分区存放。' });
  const fl = 0.12;
  // 货架
  const rack = [];
  for (const [dz] of [[0]]) {
    for (const x of [0, 0.5]) for (const z of [0, 2]) rack.push(B(x - 0.02, x + 0.02, 0, 2.0, z - 0.02, z + 0.02));
    for (const y of [0.15, 0.75, 1.35, 1.95]) rack.push(B(-0.02, 0.52, y, y + 0.03, -0.02, 2.02));
  }
  const rackG = merge(rack);
  const racks = instanced(rackG, M.shelf, [TRS(x0 + 0.25, fl, z0 + 0.4), TRS(x0 + 0.25, fl, z0 + 2.6), TRS(x0 + 0.25, fl, z0 + 4.8)]);
  registerPart({ id: 'shed.interior.racks', parent: 'shed.interior', name: '钢制货架', desc: '靠西墙 3 组四层货架。', craft: MATLIB.shelf.craft, object: racks });
  // 球筐 + 球
  const basketG = new THREE.Group(), baskets = [[x0 + 1.6, z1 - 2.0], [x0 + 2.6, z1 - 2.0], [x0 + 1.6, z1 - 3.1]];
  const cage = new THREE.CylinderGeometry(0.42, 0.42, 0.9, 20, 1, true); const cuv = cage.attributes.uv; for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * 2.64, cuv.getY(i) * 0.9);
  const cageMats = baskets.map(([x, z]) => TRS(x, fl + 0.55, z));
  basketG.add(instanced(cage, M.net, cageMats, { cast: false }));
  const ringG = merge([new THREE.TorusGeometry(0.42, 0.015, 6, 24).rotateX(Math.PI / 2).translate(0, 0.45, 0), new THREE.TorusGeometry(0.42, 0.015, 6, 24).rotateX(Math.PI / 2).translate(0, -0.45, 0),
    ...[0, 1, 2, 3].map(i => tube([Math.cos(i * 1.57) * 0.42, -0.65, Math.sin(i * 1.57) * 0.42], [Math.cos(i * 1.57) * 0.42, 0.45, Math.sin(i * 1.57) * 0.42], 0.012, 6))]);
  basketG.add(instanced(ringG, M.galv, cageMats));
  const ballM = [], ballC = [], cW = new THREE.Color(0xf2f2f2), cK = new THREE.Color(0x222222), cO = new THREE.Color(0xd8692a);
  baskets.forEach(([x, z], bi) => { for (let i = 0; i < 18; i++) { const a = rand() * 6.28, r = rand() * 0.28, y = fl + 0.22 + Math.floor(i / 6) * 0.2 + rand() * 0.05; ballM.push(TRS(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); ballC.push(bi === 2 ? cO : (i % 3 ? cW : cK)); } });
  for (let i = 0; i < 6; i++) { ballM.push(TRS(x0 + rr(2.5, 4.5), fl + 0.11, z1 - rr(1, 4))); ballC.push(i % 2 ? cW : cO); }
  basketG.add(instanced(new THREE.IcosahedronGeometry(0.11, 2), M.pvc, ballM, { colors: ballC }));
  registerPart({ id: 'shed.interior.balls', parent: 'shed.interior', name: '球筐与球（足球/篮球）', desc: '钢丝球筐 3 个，内装足球与篮球；地面散放若干。', craft: '成品器材。', material: ['net', 'galv', 'pvc'], object: basketG });
  // 标志桶
  const coneG = merge([new THREE.ConeGeometry(0.11, 0.3, 14, 1, true).translate(0, 0.17, 0), B(-0.13, 0.13, 0, 0.02, -0.13, 0.13)]);
  const coneM = [], coneC = [], c1 = new THREE.Color(0xf07a22), c2 = new THREE.Color(0xe8d22a);
  for (let s = 0; s < 4; s++) for (let k = 0; k < 7; k++) { coneM.push(TRS(x1 - 0.7, fl + k * 0.035, z0 + 1.2 + s * 0.45)); coneC.push(s % 2 ? c2 : c1); }
  for (let k = 0; k < 6; k++) { coneM.push(TRS(x1 - rr(1.5, 3), fl, z0 + rr(3.5, 7))); coneC.push(c1); }
  registerPart({ id: 'shed.interior.cones', parent: 'shed.interior', name: '标志桶', desc: '训练用标志桶，叠放 4 摞 + 地面散放。', craft: '成品器材。', material: ['pvc'], object: instanced(coneG, M.pvc, coneM, { colors: coneC }) });
  // 跨栏架
  const hu = [];
  for (const s of [-1, 1]) { hu.push(B(-0.35, 0.35, 0, 0.04, s * 0.58 - 0.02, s * 0.58 + 0.02), B(0.31, 0.35, 0, 0.76, s * 0.58 - 0.02, s * 0.58 + 0.02)); }
  const huBoard = B(0.31, 0.37, 0.62, 0.76, -0.6, 0.6);
  const huM = []; for (let i = 0; i < 7; i++) huM.push(TRS(x1 - 2.2 + i * 0.14, fl, z1 - 2.2));
  const huG = new THREE.Group(); huG.add(instanced(merge(hu), M.galv, huM), instanced(huBoard, M.pvc, huM));
  registerPart({ id: 'shed.interior.hurdles', parent: 'shed.interior', name: '跨栏架', desc: '可调高度跨栏架 7 副，嵌套叠放。', craft: '成品器材。', material: ['galv', 'pvc'], object: huG });
  // 体操垫
  const matM = []; for (let i = 0; i < 5; i++) matM.push(TRS(xc + 0.3, fl + 0.05 + i * 0.1, z0 + 8.6 + (i % 2) * 0.05));
  matM.push(TRS(x0 + 0.8, fl + 0.95, z0 + 8.2, 0, 1, 0, Math.PI / 2 - 0.12));
  registerPart({ id: 'shed.interior.mats', parent: 'shed.interior', name: '体操垫', desc: '蓝色体操垫叠放 5 块，另 1 块倚墙。', craft: MATLIB.foam.craft, material: ['foam'], object: instanced(B(-1, 1, -0.05, 0.05, -0.5, 0.5), M.foam, matM) });
  // 灯管
  const tubes = [];
  for (const z of [z0 + 3, (z0 + z1) / 2, z1 - 3]) tubes.push(B(xc - 1.4, xc - 1.35, eave - 0.06, eave - 0.01, z - 0.6, z + 0.6), B(xc + 1.35, xc + 1.4, eave - 0.06, eave - 0.01, z - 0.6, z + 0.6));
  const beams = [];
  for (let z = z0 + 1.5; z < z1; z += 3) beams.push(B(x0 + 0.15, x1 - 0.15, eave - 0.01, eave + 0.05, z - 0.03, z + 0.03));
  const lg = new THREE.Group(); lg.add(mesh(merge(tubes), M.ledTube, { cast: false }), mesh(merge(beams), M.steel));
  registerPart({ id: 'shed.interior.lights', parent: 'shed.interior', name: 'LED 灯管与吊杆', desc: '顶部 6 支 LED 灯管（夜间模式开启），固定于横向钢梁。', craft: MATLIB.led.craft, material: ['led', 'steel'], object: lg });
  INTERIOR_LIGHTS.push(new THREE.Vector3(xc, eave - 0.3, (z0 + z1) / 2));
}

