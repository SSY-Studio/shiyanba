/* ============================ 构造剖切样块（厚度放大示意） ============================ */
const SECTION = { layers: [], t: 0, target: 0 };
function buildSection() {
  const root = new THREE.Group(); root.position.set(...CONFIG.section.position);
  registerPart({ id: 'section', name: '构造剖面展示台', category: '区域', basis: BASIS.STD, object: root,
    desc: '位于校园东侧围墙外的展示台（非实景）。放大展示塑胶跑道、人造草坪、彩钢夹芯板墙体与石材干挂幕墙的分层构造；层厚为示意放大，非真实比例。可用“爆炸分层”拉开各层。',
    craft: '各层工艺见对应部件。' });
  const plinth = mesh(RB(-10, 16, 0, 0.3, -2.6, 2.6, 0.05), M.concrete);
  const title = makeLabel('构造剖切样块（层厚放大示意）', 0.6, { size: 44 }); title.position.set(3, 4.6, 0);
  const pg = new THREE.Group(); pg.add(plinth, title);
  registerPart({ id: 'section.base', parent: 'section', name: '展示底座', desc: '样块展示台。', craft: '—', object: pg });

  const S = 2.4, h = S / 2, y0 = 0.3;
  const defs = [
    { id: 'track', name: '塑胶跑道构造', x: -6, axis: 'y', layers: [
      { id: 'soil', name: '压实素土', mat: M.soil, t: 0.45, desc: '路基，压实度 ≥ 93 %。', craft: MATLIB.soil.craft },
      { id: 'gravel', name: '级配碎石垫层 150–250 mm', mat: M.gravel, t: 0.5, desc: '承重与排水垫层。', craft: MATLIB.gravel.craft },
      { id: 'asphalt', name: '沥青混凝土层 50–70 mm', mat: M.asphalt, t: 0.3, desc: '塑胶面层的刚性基层，要求平整、坡度准确。', craft: MATLIB.asphalt.craft },
      { id: 'epdm', name: '13 mm EPDM/聚氨酯面层', mat: M.epdm, t: 0.13, desc: '运动面层，提供弹性、防滑与耐候。', craft: MATLIB.epdm.craft },
    ] },
    { id: 'turf', name: '人造草坪构造', x: 0, axis: 'y', layers: [
      { id: 'drain', name: '压实素土 + 盲沟排水管', mat: M.soil, t: 0.55, drain: true, desc: '素土路基中设盲沟：碎石包裹 HDPE 打孔波纹管，排出渗水。', craft: MATLIB.hdpePipe.craft, keys: ['soil', 'gravel', 'hdpePipe'] },
      { id: 'base', name: '级配碎石 + 沥青（或水稳）基层', mat: M.gravel, t: 0.42, split: [M.gravel, 0.3, M.asphalt, 0.12], desc: '透水/不透水基层，按设计找坡 0.3–0.5 %。', craft: MATLIB.gravel.craft + ' ' + MATLIB.asphalt.craft, keys: ['gravel', 'asphalt'] },
      { id: 'pad', name: '弹性垫层 10–20 mm', mat: M.shockpad, t: 0.1, desc: '提升冲击吸收与脚感。', craft: MATLIB.shockpad.craft },
      { id: 'infill', name: '石英砂 + 橡胶颗粒填充', mat: M.infill, t: 0.16, desc: '稳定草丝、提供回弹。', craft: MATLIB.infill.craft },
      { id: 'blades', name: '人造草丝（含背衬）', mat: M.turf, t: 0.03, blades: true, desc: 'PE 草丝簇绒于背衬，草高约 50 mm（示意放大）。', craft: MATLIB.turf.craft, keys: ['turf'] },
    ] },
    { id: 'panel', name: '彩钢夹芯板墙体构造', x: 6, axis: 'z', layers: [
      { id: 'purlin', name: 'C 型钢墙梁/檩条', mat: M.steel, t: 0.2, purlin: true, desc: '冷弯薄壁 C 型钢，固定夹芯板并传力至钢柱。', craft: MATLIB.steel.craft },
      { id: 'inner', name: '内层钢板', mat: M.corrIn, t: 0.04, desc: '内侧压型钢板（浅波）。', craft: MATLIB.corrSteel.craft },
      { id: 'core', name: 'EPS / 岩棉芯材', mat: M.core, t: 0.3, desc: '保温隔热芯材，岩棉为 A 级不燃。', craft: MATLIB.core.craft },
      { id: 'outer', name: '外层彩钢板（竖向波纹）', mat: M.corr, t: 0.05, desc: '白色彩涂钢板，竖向波纹（与器材房墙面一致）。', craft: MATLIB.corrSteel.craft },
    ] },
    { id: 'stone', name: '石材干挂幕墙构造（主教学楼等）', x: 12, axis: 'z', layers: [
      { id: 'masonry', name: '砌体墙 / 混凝土墙', mat: M.concrete, t: 0.4, desc: '加气混凝土砌块或钢筋混凝土墙体，承托幕墙埋件。', craft: '砌体墙中设混凝土圈梁/构造柱，预埋钢板或后置化学锚栓。' },
      { id: 'insul', name: '保温层（岩棉板）', mat: M.core, t: 0.18, desc: 'A 级岩棉板 80–100 mm，锚栓 + 粘结固定，外覆防水透气膜。', craft: '粘锚结合铺贴，错缝，锚栓 ≥ 6 个/m²。' },
      { id: 'keel', name: '镀锌钢龙骨（竖向槽钢 + 横向角钢）', mat: M.steel, t: 0.2, purlin: true, desc: '竖龙骨 [8 槽钢，横龙骨 L50×5 角钢，热镀锌，与埋件焊接。', craft: '放线 → 竖龙骨焊接校正 → 横龙骨按板高安装 → 焊缝防锈。', keys: ['steel'] },
      { id: 'anchor', name: '不锈钢挂件（T 形/背栓）', mat: M.stainless, t: 0.08, anchors: true, desc: 'SUS304 不锈钢 T 形挂件或背栓，每块石材 4 点支承，可三维调节。', craft: '挂件螺栓连接横龙骨，石材开槽/背栓孔注胶后挂装。', keys: ['stainless'] },
      { id: 'stone', name: '米黄石材板 25–30 mm（板缝打胶）', mat: M.beige, t: 0.12, desc: '米黄色石材板 1200 × 600 mm，板缝 6–8 mm 打石材专用耐候胶。', craft: MATLIB.beigeStone.craft, keys: ['beigeStone'] },
    ] },
  ];
  for (const d of defs) {
    const gid = `section.${d.id}`, grp = new THREE.Group(); grp.position.x = d.x;
    registerPart({ id: gid, parent: 'section', name: d.name, category: '分组', object: grp, desc: `${d.name}（自下而上 / 自内而外分层）。` });
    const lt = makeLabel(d.name, 0.42, { size: 40 }); lt.position.set(0, d.axis === 'y' ? 3.4 : 3.2, 0); grp.add(lt);
    let acc = d.axis === 'y' ? y0 : -0.9;
    d.layers.forEach((L, i) => {
      const g = new THREE.Group();
      if (d.axis === 'y') {
        const a = acc, b = acc + L.t;
        if (L.split) { g.add(mesh(B(-h, h, a, a + L.split[1], -h, h), L.split[0]), mesh(B(-h, h, a + L.split[1], b, -h, h), L.split[2])); }
        else if (L.drain) {
          g.add(mesh(merge([B(-h, -0.3, a, b, -h, h), B(0.3, h, a, b, -h, h), B(-0.3, 0.3, a, a + 0.08, -h, h)]), M.soil));
          g.add(mesh(B(-0.3, 0.3, a + 0.08, b, -h, h), M.gravel));
          const pipe = new THREE.CylinderGeometry(0.11, 0.11, S + 0.5, 20); pipe.rotateX(Math.PI / 2); pipe.translate(0, a + 0.24, 0.25);
          g.add(mesh(pipe, M.pipe));
        } else g.add(mesh(B(-h, h, a, b, -h, h), L.mat));
        if (L.blades && BLADE_GEO) {
          const ms = [], cs = [], c = new THREE.Color(0x5a9a46);
          for (let x = -h + 0.25; x < h; x += 0.5) for (let z = -h + 0.25; z < h; z += 0.5) for (let k = 0; k < 2; k++) { ms.push(TRS(x + rr(-0.1, 0.1), b, z + rr(-0.1, 0.1), rr(0, 6.28), [1, 4.2, 1])); cs.push(c); }
          g.add(instanced(BLADE_GEO, M.turfBlade, ms, { cast: false, colors: cs }));
        }
        const lb = makeLabel(L.name, 0.26, { size: 36, left: true }); lb.position.set(h + 0.25, (a + b) / 2, h); g.add(lb);
        acc = b;
      } else {
        const a = acc, b = acc + L.t, top = y0 + S;
        if (L.anchors) {
          for (const yy of [y0 + 0.5, y0 + 1.1, y0 + 1.7]) for (const xx of [-0.7, 0, 0.7]) g.add(mesh(merge([B(xx - 0.08, xx + 0.08, yy - 0.01, yy + 0.01, a, b), B(xx - 0.08, xx + 0.08, yy, yy + 0.08, b - 0.015, b)]), M.stainless));
        } else if (L.purlin) {
          for (const yy of [y0 + 0.5, y0 + 1.8]) g.add(mesh(merge([B(-h, h, yy - 0.08, yy + 0.08, a, a + 0.015), B(-h, h, yy + 0.065, yy + 0.08, a, b), B(-h, h, yy - 0.08, yy - 0.065, a, b),
            B(-h, h, yy + 0.04, yy + 0.08, b - 0.015, b), B(-h, h, yy - 0.08, yy - 0.04, b - 0.015, b)]), M.steel));
          g.add(mesh(B(-0.08, 0.08, y0, top, a - 0.25, a), M.steel));
        } else g.add(mesh(B(-h, h, y0, top, a, b), L.mat));
        const lb = makeLabel(L.name, 0.26, { size: 36, left: true }); lb.position.set(h + 0.25, y0 + 0.4 + i * 0.5, (a + b) / 2); g.add(lb);
        acc = b + 0.0;
      }
      registerPart({ id: `${gid}.${L.id}`, parent: gid, name: L.name, category: '构造层', desc: L.desc, craft: L.craft, material: L.keys || [L.mat.userData.key], object: g });
      SECTION.layers.push({ obj: g, idx: i, axis: d.axis });
    });
  }
}
function updateSection(dt) {
  if (Math.abs(SECTION.t - SECTION.target) < 1e-4) return;
  const k = Math.min(1, dt * 4);
  SECTION.t += (SECTION.target - SECTION.t) * k;
  if (Math.abs(SECTION.t - SECTION.target) < 0.002) SECTION.t = SECTION.target;
  const e = SECTION.t * SECTION.t * (3 - 2 * SECTION.t);
  for (const L of SECTION.layers) { if (L.axis === 'y') L.obj.position.y = L.idx * 0.42 * e; else L.obj.position.z = L.idx * 0.55 * e; }
  markShadowDirty();
}
