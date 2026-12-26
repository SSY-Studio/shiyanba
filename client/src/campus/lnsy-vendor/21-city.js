/* ============================ 校外住宅（背景，7–25 层） ============================ */
function buildCity() {
  const id = 'city.resi';
  registerPart({ id, parent: 'zone.city', name: '校外住宅（背景）', category: '背景', basis: BASIS.PHOTO, desc: '依据：实拍照片 O001 L044 L048 L062 L064（背景）。校外西、南方向为 7–30 层住宅楼，部分为红褐色/橙色外墙（L048 L064）；此处按地图 outside_b11 轮廓及街道外侧程序布置简化体块 + 窗格贴图，仅作背景，可整体隐藏。', craft: '—' });
  const BND = cleanPoly(WP('boundary')), BND12 = offsetPoly(BND, 12);
  const A = [], Bm = [], roofs = [];
  const streetW = resamplePolyline(MAP.polys.street_west_b, 60), streetS = resamplePolyline(MAP.polys.street_south_a, 60);
  const clear = (x0, x1, z0, z1) => {
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]]) {
      if (pointInPoly(x, z, BND12)) return false;
      if (distToPolyline(x, z, MAP.polys.street_west_a) < 14 || distToPolyline(x, z, streetW) < 12) return false;
      if (distToPolyline(x, z, MAP.polys.street_south_b) < 14 || distToPolyline(x, z, streetS) < 12) return false;
    }
    return true;
  };
  const Cm = [];
  const addTower = (x, z, w, d, fl) => { const h = fl * 3, r = rand(); (r < 0.22 ? Cm : r < 0.6 ? A : Bm).push(B(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2)); roofs.push(RB(x - w / 2 - 0.3, x + w / 2 + 0.3, h, h + 1.0, z - d / 2 - 0.3, z + d / 2 + 0.3, 0.1, 1), B(x - 2, x + 2, h + 1, h + 4, z - 1.5, z + 1.5)); };
  // 西侧（黄河南大街以西）
  for (let z = -470; z < 140; z += rr(34, 46)) for (let x = -215; x > -420; x -= rr(30, 42)) {
    const w = rr(18, 34), d = rr(12, 16), fl = Math.round(rr(7, 30));
    if (clear(x - w / 2, x + w / 2, z - d / 2, z + d / 2) && rand() < 0.8) addTower(x, z, w, d, fl);
  }
  // 南侧
  for (let x = -200; x < 260; x += rr(36, 48)) for (let z = 112; z < 300; z += rr(32, 44)) {
    const w = rr(20, 36), d = rr(12, 16), fl = Math.round(rr(7, 30));
    if (clear(x - w / 2, x + w / 2, z - d / 2, z + d / 2) && rand() < 0.8) addTower(x, z, w, d, fl);
  }
  // 东侧（地图外，少量低层）
  for (let z = -380; z < 60; z += rr(40, 60)) { const x = rr(140, 200), w = rr(14, 24), d = rr(24, 40); if (clear(x - w / 2, x + w / 2, z - d / 2, z + d / 2)) addTower(x, z, w, d, Math.round(rr(6, 12))); }
  const b11 = extrudePoly(orthoSnap(cleanPoly(WP('outside_b11'))), 0, 18);
  reg(id + '.blocks', id, '住宅楼体', grp(A.length ? mesh(merge(A), M.resi) : null, Bm.length ? mesh(merge(Bm), M.resi2) : null, Cm.length ? mesh(merge(Cm), M.resi3) : null, mesh(merge(roofs), M.resiPlain), mesh(b11, M.resi)),
    { desc: `共 ${A.length + Bm.length + Cm.length + 1} 栋背景住宅（7–30 层，层高 3 m；其中 ${Cm.length} 栋为红褐/橙色外墙（L048 L064）；含地图 outside_b11 轮廓 6 层体块）。`, craft: '—', material: ['residential'] });
}
