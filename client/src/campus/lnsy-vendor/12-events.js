/* ============================ 半圆区田赛设施（按规范推定） ============================ */
function buildEvents() {
  const E = CONFIG.events;
  registerPart({ id: 'events', name: '田赛设施（半圆区）', parent: 'zone.sport', category: '场地', basis: BASIS.STD,
    desc: '位于跑道两端半圆区（红色塑胶面层）。v7：网络航拍（aerial_field_emblem）可见东半圆区有一块绿色扇形投掷落地区（扇尖在南、向北张开），据此把铅球投掷区移到东半圆区；跳远/三级跳与跳高相应移到西半圆区（航拍未拍到西半圆区，位置推定）。其余形式按《田径场地设施标准》常规推定。', craft: '在草坪基层施工时预留沙坑、投掷圈基础，面层分区施工。' });

  // —— 跳远/三级跳 ——
  const lj = E.longJump, hw = 0.61;
  registerPart({ id: 'events.lj', parent: 'events', name: '跳远/三级跳', category: '分组', desc: '西半圆区：助跑道 + 起跳板 + 沙坑（v7 由东半圆区移来，让出航拍所见的东侧投掷区；位置推定）。' });
  registerPart({ id: 'events.lj.runway', parent: 'events.lj', name: '助跑道', desc: `宽 1.22 m，长约 ${lj.pit[0] - lj.zStart} m，红色塑胶。`, craft: MATLIB.epdm.craft,
    object: mesh(B(lj.x - hw, lj.x + hw, 0, 0.015, lj.zStart, lj.pit[0]), M.epdmOverlay, { cast: false }) });
  registerPart({ id: 'events.lj.board', parent: 'events.lj', name: '起跳板', desc: `跳远起跳板距沙坑 ${lj.pit[0] - lj.board} m，三级跳起跳板距沙坑 ${lj.pit[0] - lj.tripleBoard} m；板宽 1.22 m、长 0.20 m，白色。`, craft: '预埋起跳板槽盒，板面与助跑道齐平。',
    material: ['paint'], object: mesh(merge([B(lj.x - hw, lj.x + hw, 0, 0.018, lj.board - 0.2, lj.board), B(lj.x - hw, lj.x + hw, 0, 0.018, lj.tripleBoard - 0.2, lj.tripleBoard)]), M.paint, { cast: false }) });
  const pw = lj.pitWidth / 2, [p0, p1] = lj.pit;
  registerPart({ id: 'events.lj.pit', parent: 'events.lj', name: '沙坑', desc: `长 ${p1 - p0} m × 宽 ${lj.pitWidth} m，沙面与助跑道平齐，四周混凝土护边。`, craft: MATLIB.sand.craft, material: ['sand', 'concrete'],
    object: (() => { const g = new THREE.Group();
      g.add(mesh(B(lj.x - pw, lj.x + pw, -0.3, 0.012, p0, p1), M.sand, { cast: false }));
      g.add(mesh(merge([B(lj.x - pw - 0.12, lj.x - pw, -0.3, 0.03, p0 - 0.12, p1 + 0.12), B(lj.x + pw, lj.x + pw + 0.12, -0.3, 0.03, p0 - 0.12, p1 + 0.12),
        B(lj.x - pw, lj.x + pw, -0.3, 0.03, p0 - 0.12, p0), B(lj.x - pw, lj.x + pw, -0.3, 0.03, p1, p1 + 0.12)]), M.concrete)); return g; })() });

  // —— 铅球 ——
  const sp = E.shotPut, [sx, sz] = sp.center, R = 1.0675, half = 34.92 / 2 * Math.PI / 180;
  registerPart({ id: 'events.shot', parent: 'events', name: '铅球投掷区', category: '分组', basis: '网络航拍照片', desc: '东半圆区（网络航拍）：投掷圈 + 抵趾板 + 34.92° 绿色人造草扇形落地区，扇尖在南、向北张开；圈与扇面尺寸按规范推定。' });
  registerPart({ id: 'events.shot.circle', parent: 'events.shot', name: '投掷圈', desc: '内径 2.135 m 混凝土圈面，比周边低约 2 cm，圈沿为白色钢圈。', craft: '现浇 C25 混凝土圈面，表面拉毛防滑；钢圈预埋并喷白漆。', material: ['concrete', 'steelWhite', 'epdm'],
    object: (() => { const g = new THREE.Group();
      g.add(mesh(B(sx - 2, sx + 2, 0, 0.012, sz - 2, sz + 2), M.epdmOverlay, { cast: false }));
      g.add(mesh(cyl(R, R, 0.016, sx, 0, sz, 48), M.concrete, { cast: false }));
      g.add(mesh(arcSolid(sx, sz, R, R + 0.02, 0, Math.PI * 2, 0, 0.025, 64), M.steelWhite, { cast: false })); return g; })() });
  const ha = Math.asin(0.605 / R);
  registerPart({ id: 'events.shot.toe', parent: 'events.shot', name: '抵趾板', desc: '弧形抵趾板，内沿与圈内沿重合，长 1.21 m（弦长）、宽 0.112 m、高 0.10 m，白色。', craft: '螺栓固定于投掷圈前沿，可拆卸。', material: ['steelWhite'],
    object: mesh(arcSolid(sx, sz, R, R + 0.112, sp.dir - ha, sp.dir + ha, 0, 0.1, 16), M.steelWhite) });
  const SL = [];
  for (const a of [sp.dir - half, sp.dir + half]) SL.push(segXZ(sx + Math.cos(a) * (R + 0.03), sz + Math.sin(a) * (R + 0.03), sx + Math.cos(a) * sp.radius, sz + Math.sin(a) * sp.radius, 0.05, 0.008));
  for (let d = 6; d <= sp.radius - 1; d += 2) SL.push(arcBand(sx, sz, d - 0.02, d + 0.02, sp.dir - half, sp.dir + half, 0.008, 24));
  if (sp.turf) registerPart({ id: 'events.shot.turf', parent: 'events.shot', name: '扇形落地区（绿色人造草）', basis: '网络航拍照片', desc: `网络航拍可见东半圆区红色塑胶面上一块绿色扇形落地区（扇尖在南）；夹角 34.92°，半径约 ${sp.radius} m（照航拍比例估计）。`, craft: MATLIB.turf.craft, material: ['turf'],
    object: mesh(arcSolid(sx, sz, R + 0.4, sp.radius, sp.dir - half, sp.dir + half, 0, 0.006, 24), M.turf, { cast: false }) });
  registerPart({ id: 'events.shot.sector', parent: 'events.shot', name: '扇形落地区标线', desc: `落地区夹角 34.92°，扇形线宽 5 cm，示意半径 ${sp.radius} m，每 2 m 设距离弧线。`, craft: MATLIB.turfLine.craft, material: ['turfLine'],
    object: mesh(merge(SL), M.turfLine, { cast: false }) });

  // —— 跳高 ——
  const hj = E.highJump, [bx, bz] = hj.bar;
  registerPart({ id: 'events.hj', parent: 'events', name: '跳高', category: '分组', desc: '西半圆区西北部：半圆形助跑扇面 + 海绵垫 + 跳高架（v7 为避让跳远助跑道略向西移；按规范推定）。' });
  registerPart({ id: 'events.hj.fan', parent: 'events.hj', name: '助跑扇面', desc: `半径 ${hj.fanRadius} m 红色塑胶扇面。`, craft: MATLIB.epdm.craft,
    object: mesh(arcSolid(bx, bz, 0, hj.fanRadius, -Math.PI / 2, Math.PI / 2, 0, 0.015, 48), M.epdmOverlay, { cast: false }) });
  registerPart({ id: 'events.hj.mat', parent: 'events.hj', name: '跳高海绵垫', desc: '约 5 × 3 × 0.7 m，PVC 防滑包面。', craft: MATLIB.foam.craft,
    object: mesh(B(bx - 3.1, bx - 0.1, 0, 0.7, bz - 2.5, bz + 2.5), M.foam) });
  const st = [];
  for (const s of [-1, 1]) { st.push(cyl(0.025, 0.025, 2.5, bx, 0, bz + s * 2.1, 10), B(bx - 0.3, bx + 0.3, 0, 0.03, bz + s * 2.1 - 0.3, bz + s * 2.1 + 0.3)); }
  registerPart({ id: 'events.hj.stand', parent: 'events.hj', name: '跳高架与横杆', desc: '铝合金立柱，横杆长 4.0 m（示意高度 1.4 m）。', craft: '可移动底座，赛时摆放。', material: ['alu', 'pvc'],
    object: (() => { const g = new THREE.Group(); g.add(mesh(merge(st), M.alu)); const bar = mesh(tube([bx, 1.4, bz - 2.0], [bx, 1.4, bz + 2.0], 0.015), M.pvc); g.add(bar); return g; })() });
}
