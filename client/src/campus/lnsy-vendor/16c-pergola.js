/* ============================ 葡萄藤长廊（用户确认，v5） ============================
 * 篮球场 J 北侧、与主教学楼南立面平行的东西向花架：混凝土方柱两排 + 纵梁 + 横梁 + 顶部格栅木条；
 * 顶面爬满葡萄藤叶（实例化叶簇），两侧垂下藤叶；花架下一条通长素混凝土长凳（高 0.45 m、深 0.4 m）。参考 L013 O001（楼前绿色花架带）。 */
defMat('grapevine', '葡萄藤', '#4f7f34', '葡萄（藤本），攀爬于花架顶部格栅，夏季叶幕浓密，秋季叶色转黄。', '地栽 → 立柱牵引上架 → 冬季修剪、春季绑蔓。');
let _vineGeo = null;
function vineClumpGeo() {
  if (_vineGeo) return _vineGeo;
  const parts = [];
  for (let i = 0; i < 14; i++) {   // 掌状叶近似为五边形叶片，随机朝向，叶簇半径约 0.35 m
    const r = rr(0.09, 0.14), lf = new THREE.CircleGeometry(r, 5);
    lf.rotateX(-Math.PI / 2 + rr(-0.7, 0.7)); lf.rotateY(rr(0, 6.3)); lf.rotateZ(rr(-0.5, 0.5));
    const a = rand() * 6.3, d = rr(0, 0.32); lf.translate(Math.cos(a) * d, rr(-0.06, 0.12), Math.sin(a) * d);
    const c = new THREE.Color().setHSL(0.25 + rr(-0.03, 0.03), 0.55, rr(0.07, 0.13)), col = [];
    for (let k = 0; k < lf.attributes.position.count; k++) col.push(c.r * (k ? 1 : 1.2), c.g * (k ? 1 : 1.2), c.b);
    lf.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); parts.push(lf);
  }
  _vineGeo = mergeVC(parts); return _vineGeo;
}
function buildFrontPergola() {
  const P = CONFIG.pergola, R = siteRect(P.site === 'J' ? CONFIG.sites.J.polys[0] : P.site);
  const id = 'lm.pergola', W = P.width, H = P.height, z1 = R.z0 - P.gap, z0 = z1 - W, zc = (z0 + z1) / 2;   // 位于 J 北边线外侧
  const x0 = R.x0 + 0.5, x1 = R.x1 - 0.5, L = x1 - x0, nB = Math.max(2, Math.round(L / P.bay));
  registerPart({ id, parent: 'zone.garden', name: '葡萄藤长廊（篮球场 J 北侧）', category: '小品', basis: BASIS.USER,
    desc: `用户确认：篮球场 J 与主教学楼之间（J 北侧、与主楼南立面平行，东西走向）一道葡萄藤长廊，长约 ${L.toFixed(0)} m（覆盖 J 的东西向长度）、宽约 ${W} m、净高约 ${H} m；混凝土方柱两排（间距约 ${(L / nB).toFixed(1)} m）+ 纵横梁 + 顶部格栅花架，爬满葡萄藤叶并沿两侧垂下；花架下一条通长素混凝土长凳（高 ${P.bench.h} m、深 ${P.bench.d} m）。参考 L013 O001（楼前绿色花架带）；构件尺寸推定。`,
    craft: '混凝土柱现浇/预制，梁与格栅为防腐木或钢；葡萄地栽上架。' });
  const st = [], wood = [], bench = [];
  for (let i = 0; i <= nB; i++) { const x = x0 + L * i / nB; for (const z of [z0 + 0.15, z1 - 0.15]) st.push(RB(x - 0.15, x + 0.15, 0, H, z - 0.15, z + 0.15, 0.02, 1), RB(x - 0.22, x + 0.22, 0, 0.12, z - 0.22, z + 0.22, 0.02, 1)); }
  for (const z of [z0 + 0.15, z1 - 0.15]) st.push(RB(x0 - 0.4, x1 + 0.4, H, H + 0.3, z - 0.11, z + 0.11, 0.02, 1));            // 纵梁
  for (let x = x0 - 0.2; x <= x1 + 0.2; x += 0.75) wood.push(B(x - 0.05, x + 0.05, H + 0.3, H + 0.48, z0 - 0.45, z1 + 0.45));   // 横梁（两端挑出）
  for (let z = z0 - 0.3; z <= z1 + 0.3; z += 0.42) wood.push(B(x0 - 0.5, x1 + 0.5, H + 0.48, H + 0.56, z - 0.03, z + 0.03));   // 顶部格栅
  // 通长水泥长凳（沿长廊中线，素混凝土；每开间一组矮墩支承）
  const bh = P.bench.h, bd = P.bench.d;
  bench.push(RB(x0 + 0.3, x1 - 0.3, bh - 0.08, bh, zc - bd / 2, zc + bd / 2, 0.02, 1));
  for (let i = 0; i <= nB * 2; i++) { const x = x0 + 0.5 + (L - 1) * i / (nB * 2); bench.push(B(x - 0.12, x + 0.12, 0, bh - 0.08, zc - bd / 2 + 0.05, zc + bd / 2 - 0.05)); }
  // 葡萄藤：根部 + 沿柱攀爬的老藤（深褐）
  const vines = [];
  for (let i = 0; i <= nB; i += 1) { const x = x0 + L * i / nB; for (const [z, s] of [[z0 + 0.15, -1], [z1 - 0.15, 1]]) { if ((i + (s > 0 ? 1 : 0)) % 2) continue;
    const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(new THREE.Vector3(x + 0.2 * Math.sin(t * 9 + i) , t * (H + 0.4), z + s * (0.22 + 0.05 * Math.cos(t * 7)))); }
    vines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.045, 5)); } }
  // 叶簇：顶面满铺（约 0.5 m 网格抖动）+ 两侧边缘下垂（纵向拉长、向下）
  const cm = [], hang = [];
  for (let x = x0 - 0.4; x <= x1 + 0.4; x += 0.48) for (let z = z0 - 0.35; z <= z1 + 0.35; z += 0.5) { if (rand() < 0.06) continue; const s = rr(0.9, 1.35); cm.push(TRS(x + rr(-0.15, 0.15), H + 0.62 + rr(-0.05, 0.12), z + rr(-0.12, 0.12), rr(0, 6.3), [s, s * 0.7, s])); }
  for (let x = x0 - 0.3; x <= x1 + 0.3; x += rr(0.5, 1.1)) for (const [z, s] of [[z0 - 0.42, -1], [z1 + 0.42, 1]]) { if (rand() < 0.35) continue; const len = rr(0.5, 1.4); hang.push(TRS(x, H + 0.5 - len * 0.42, z + s * rr(0, 0.06), s > 0 ? 0 : Math.PI, [0.6, 0.5, len * 1.3], Math.PI / 2 + rr(-0.15, 0.15))); }   // 叶簇竖起成下垂藤叶串
  if (!M.vine) { M.vine = foliageMat(mat('grapevine', { color: 0xffffff, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 4.0, 0.3); M.vineStem = mat('grapevine', { color: 0x5b4535, roughness: 0.9 }); }
  const vg = vineClumpGeo();
  const g = grp(mesh(merge(st), M.concrete), mesh(merge(wood), M.wood));
  reg(id + '.frame', id, '花架（混凝土柱 + 纵横梁 + 顶部格栅）', g, { desc: `混凝土方柱 0.3 × 0.3 m 两排共 ${(nB + 1) * 2} 根，纵梁 + 横梁（0.75 m 间距，两端挑出）+ 顶部格栅木条（0.42 m 间距）；用户确认长廊位置，构件尺寸推定。`, craft: '柱现浇/预制混凝土，梁与格栅防腐木。', material: ['concrete', 'wood'] });
  reg(id + '.vine', id, '葡萄藤叶幕与垂藤', grp(instanced(vg, M.vine, cm, { cast: true }), instanced(vg, M.vine, hang, { cast: false }), mesh(merge(vines), M.vineStem)),
    { desc: `顶部格栅上满铺葡萄藤叶簇 ${cm.length} 簇（实例化），两侧垂下藤叶 ${hang.length} 串，隔柱一株老藤沿柱攀爬上架（用户确认）。`, craft: MATLIB.grapevine.craft, material: ['grapevine'] });
  reg(id + '.bench', id, '通长水泥长凳', mesh(merge(bench), M.concrete), { desc: `花架下沿长廊中线通长素混凝土长凳，长约 ${(L - 0.6).toFixed(0)} m、高 ${bh} m、深 ${bd} m，下设矮墩支承（用户确认）。`, craft: '素混凝土预制条板 + 墩座，表面抹光倒角。', material: ['concrete'] });
  PLAZAS.push({ poly: [[x0 - 1, z0 - 1], [x1 + 1, z0 - 1], [x1 + 1, z1 + 1], [x0 - 1, z1 + 1]] });
  PERGOLA_BOX.push({ x0, x1, z0, z1 });
}
const PERGOLA_BOX = [];
