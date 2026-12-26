const TRACK_OUTLINE = [];
/* ============================ 400 m 田径跑道 ============================ */
const TK = (() => {
  const T = CONFIG.track, hs = T.straight / 2, R0 = T.innerRadius, W = T.laneWidth, N = T.lanes, R8 = R0 + N * W;
  let extE = T.extEast, extW = T.extWest;
  if (T.extFromMap) {   // 地图 pitch0：北侧带东端 = 点 1、2，西端 = 点 0、24（世界坐标）
    const p = MAP.polys.pitch0_track;
    extE = (p[1][0] + p[2][0]) / 2 - hs; extW = -hs - (p[0][0] + p[p.length - 1][0]) / 2;
  }
  return { hs, R0, W, N, R8, extE, extW, xE: hs + extE, xW: -hs - extW, lw: T.lineWidth };
})();

/* 跑道路径采样：从北直道西端（终点）出发，逆时针（俯视）：西弯道 → 南直道 → 东弯道 → 北直道 */
function stadiumSamples(seg = 72) {
  const s = [];
  for (let i = 0; i <= seg; i++) { const t = Math.PI * i / seg; s.push({ cx: -TK.hs, cz: 0, nx: -Math.sin(t), nz: -Math.cos(t) }); }
  for (let i = 0; i <= seg; i++) { const t = Math.PI * i / seg; s.push({ cx: TK.hs, cz: 0, nx: Math.sin(t), nz: Math.cos(t) }); }
  return s;
}
function stadiumPts(r, seg = 72) { return stadiumSamples(seg).map(p => [p.cx + p.nx * r, p.cz + p.nz * r]); }
function stadiumBand(r0, r1, y, seg = 72) {
  const S = stadiumSamples(seg), pos = [], uv = [], idx = [], nrm = [];
  let u = 0, prev = null; const rm = (r0 + r1) / 2;
  S.forEach((p, i) => {
    const mx = p.cx + p.nx * rm, mz = p.cz + p.nz * rm;
    if (prev) u += Math.hypot(mx - prev[0], mz - prev[1]); prev = [mx, mz];
    pos.push(p.cx + p.nx * r0, y, p.cz + p.nz * r0, p.cx + p.nx * r1, y, p.cz + p.nz * r1);
    uv.push(u, 0, u, r1 - r0); nrm.push(0, 1, 0, 0, 1, 0);
  });
  // 闭合：复制首个采样
  const p0 = S[0]; u += Math.hypot(S[S.length - 1].cx + S[S.length - 1].nx * rm - (p0.cx + p0.nx * rm), S[S.length - 1].cz + S[S.length - 1].nz * rm - (p0.cz + p0.nz * rm));
  pos.push(p0.cx + p0.nx * r0, y, p0.cz + p0.nz * r0, p0.cx + p0.nx * r1, y, p0.cz + p0.nz * r1); uv.push(u, 0, u, r1 - r0); nrm.push(0, 1, 0, 0, 1, 0);
  const n = pos.length / 6;
  for (let i = 0; i < n - 1; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fixWindingUp(pos, idx); g.setIndex(idx); return g;
}
function fixWindingUp(pos, idx) {
  // 找一个非退化三角形判定朝向
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const cr = (pos[b * 3] - pos[a * 3]) * (pos[c * 3 + 2] - pos[a * 3 + 2]) - (pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[c * 3] - pos[a * 3]);
    if (Math.abs(cr) < 1e-9) continue;
    if (cr > 0) for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; }
    return;
  }
}
function stadiumWall(r, y0, y1, outward, seg = 72) {
  const S = stadiumSamples(seg); S.push(S[0]);
  const pos = [], uv = [], idx = []; let u = 0, prev = null;
  S.forEach(p => {
    const x = p.cx + p.nx * r, z = p.cz + p.nz * r; if (prev) u += Math.hypot(x - prev[0], z - prev[1]); prev = [x, z];
    pos.push(x, y0, z, x, y1, z); uv.push(u, 0, u, y1 - y0);
  });
  for (let i = 0; i < S.length - 1; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const nx = g.attributes.normal.getX(0), nz = g.attributes.normal.getZ(0);
  const want = outward ? 1 : -1; // 与采样外法线同向/反向
  if ((nx * S[0].nx + nz * S[0].nz) * want < 0) { for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
/* 分道测量线半径 */
function laneMeasureR(n) { return n === 1 ? TK.R0 + 0.3 : TK.R0 + (n - 1) * TK.W + 0.2; }
function laneLength(rm) { return 2 * Math.PI * rm + 2 * CONFIG.track.straight; }
function lanePos(rm, s) {
  const S = CONFIG.track.straight, hs = TK.hs, C = Math.PI * rm, L = laneLength(rm);
  s = ((s % L) + L) % L;
  if (s < C) { const t = s / rm; return { cx: -hs, cz: 0, nx: -Math.sin(t), nz: -Math.cos(t), x: -hs - rm * Math.sin(t), z: -rm * Math.cos(t) }; }
  s -= C; if (s < S) return { cx: -hs + s, cz: 0, nx: 0, nz: 1, x: -hs + s, z: rm };
  s -= S; if (s < C) { const t = s / rm; return { cx: hs, cz: 0, nx: Math.sin(t), nz: Math.cos(t), x: hs + rm * Math.sin(t), z: rm * Math.cos(t) }; }
  s -= C; return { cx: hs - s, cz: 0, nx: 0, nz: -1, x: hs - s, z: -rm };
}
function acrossLane(n, s, w = 0.05, y = 0.004) {
  const rm = laneMeasureR(n), p = lanePos(rm, s);
  const rin = TK.R0 + (n - 1) * TK.W, rout = rin + TK.W;
  const a = [p.x + p.nx * (rin - rm + 0.03), p.z + p.nz * (rin - rm + 0.03)], b = [p.x + p.nx * (rout - rm - 0.03), p.z + p.nz * (rout - rm - 0.03)];
  return segXZ(a[0], a[1], b[0], b[1], w, y);
}

function buildTrack() {
  const { hs, R0, W, N, R8, xE, xW, lw } = TK; TRACK_OUTLINE.length = 0;
  registerPart({ id: 'track', parent: 'zone.sport', name: '田径跑道', category: '场地', basis: BASIS.MAP,
    desc: `400 m 标准半圆式田径跑道，${N} 条分道，长轴东西向（用户确认），位置与朝向按地图 pitch0 轮廓（外缘东西长 ${(2 * (hs + R8)).toFixed(1)} m，与地图 176.3 m 相符）。北直道为主直道，向东延长 ${TK.extE.toFixed(1)} m、向西延长 ${TK.extW.toFixed(1)} m（地图北侧带 x 426–771）。分道尺寸按《田径场地设施标准》。`,
    craft: '素土压实 → 级配碎石 → 沥青混凝土基层 → 塑胶面层 → 划线。' });

  // —— 面层（含两端延长段的并集外轮廓）——
  // 外轮廓 = 标准跑道外缘 ∪ 北直道延长带（延长量大于 √(R8²−R0²) 时延长带伸出弯道外缘，地图可见此“台阶”）
  const c = Math.sqrt(R8 * R8 - R0 * R0), outer = [];
  outer.push([xE, -R8], [xW, -R8]);
  let aW0;
  if (xW < -hs - c) { outer.push([xW, -R0], [-hs - c, -R0]); aW0 = Math.atan2(-R0, -c); }
  else { const zw = -Math.sqrt(R8 * R8 - (xW + hs) ** 2); outer.push([xW, zw]); aW0 = Math.atan2(zw, xW + hs); }
  if (aW0 > 0) aW0 -= 2 * Math.PI;
  const aW1 = -1.5 * Math.PI;
  for (let i = 1; i <= 60; i++) { const a = aW0 + (aW1 - aW0) * i / 60; outer.push([-hs + R8 * Math.cos(a), R8 * Math.sin(a)]); }
  let aE1, tailE;
  if (xE > hs + c) { aE1 = Math.atan2(-R0, c); tailE = [[xE, -R0]]; }
  else { const zeE = -Math.sqrt(R8 * R8 - (xE - hs) ** 2); aE1 = Math.atan2(zeE, xE - hs); tailE = []; }
  for (let i = 0; i <= 60; i++) { const a = Math.PI / 2 + (aE1 - Math.PI / 2) * i / 60; outer.push([hs + R8 * Math.cos(a), R8 * Math.sin(a)]); }
  outer.push(...tailE);
  TRACK_OUTLINE.push(...outer);
  const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  const holePts = stadiumPts(R0, 48);
  shape.holes.push(new THREE.Path(holePts.map(([x, z]) => new THREE.Vector2(x, -z))));
  const sg = new THREE.ShapeGeometry(shape); sg.rotateX(-Math.PI / 2);
  registerPart({ id: 'track.surface', parent: 'track', name: '塑胶面层（含直道延长段）', category: '部件', basis: BASIS.PHOTO,
    desc: '红色塑胶跑道面层（实拍照片可见）；外轮廓按地图 pitch0（含北直道东西延长带）。', craft: MATLIB.epdm.craft,
    object: mesh(sg, M.epdm, { cast: false }) });

  // —— 标线 ——
  registerPart({ id: 'track.lines', parent: 'track', name: '跑道标线', category: '分组', basis: BASIS.STD, desc: '分道线、终点线、起跑线、接力区与道次数字，线宽 5 cm。' });
  const laneG = [];
  for (let k = 1; k <= N; k++) { const rc = k === N ? R8 - lw / 2 : R0 + k * W; laneG.push(stadiumBand(rc - lw / 2, rc + lw / 2, 0.004)); }
  for (let k = 0; k <= N; k++) {
    const z = -(k === 0 ? R0 + lw / 2 : k === N ? R8 - lw / 2 : R0 + k * W);
    laneG.push(segXZ(hs, z, xE, z, lw, 0.004), segXZ(xW, z, -hs, z, lw, 0.004));
  }
  laneG.push(segXZ(xE - lw / 2, -R0, xE - lw / 2, -R8, lw, 0.004), segXZ(xW + lw / 2, -R0, xW + lw / 2, -R8, lw, 0.004));
  registerPart({ id: 'track.lines.lane', parent: 'track.lines', name: '分道线', desc: `${N} 条分道，道宽 ${W} m（含右侧分道线），线宽 5 cm，白色。`, craft: MATLIB.paint.craft, object: mesh(merge(laneG), M.paint, { cast: false }) });

  registerPart({ id: 'track.lines.finish', parent: 'track.lines', name: '终点线', desc: '位于北直道西端，与所有径赛项目共用。', craft: MATLIB.paint.craft,
    object: mesh(merge([segXZ(-hs, -R0, -hs, -R8, 0.05, 0.005)]), M.paint, { cast: false }) });

  const starts = [];
  for (const d of [100, 110]) starts.push(segXZ(-hs + d, -R0, -hs + d, -R8, 0.05, 0.005));
  const rm1 = laneMeasureR(1);
  for (let n = 1; n <= N; n++) {
    const rm = laneMeasureR(n);
    if (n > 1) starts.push(acrossLane(n, 2 * Math.PI * (rm - rm1), 0.05, 0.005));                        // 400 m 梯形起跑线
    starts.push(acrossLane(n, Math.PI * rm + CONFIG.track.straight + Math.PI * (rm - rm1), 0.05, 0.005)); // 200 m
  }
  registerPart({ id: 'track.lines.starts', parent: 'track.lines', name: '起跑线（100/110/200/400 m）', desc: '100 m、110 m 栏起跑线位于北直道东延长段；200 m 与 400 m 为分道前伸（梯形）起跑线，前伸量按各道测量线半径计算。', craft: '按各分道计算线（第 1 道距内沿 0.30 m，其余距分道线 0.20 m）放样。', object: mesh(merge(starts), M.paint, { cast: false }) });

  const relay = [];
  for (let n = 1; n <= N; n++) {
    const rm = laneMeasureR(n), s0 = 2 * Math.PI * (rm - rm1);
    for (const leg of [100, 200, 300]) for (const d of [-20, 10]) relay.push(acrossLane(n, s0 + leg + d, 0.05, 0.006));
    for (const leg of [100, 200, 300]) { // 交接区中线小三角标记（简化为短横）
      const p = lanePos(rm, s0 + leg), rin = TK.R0 + (n - 1) * W;
      const a = [p.x + p.nx * (rin - rm + 0.05), p.z + p.nz * (rin - rm + 0.05)], b = [p.x + p.nx * (rin - rm + 0.35), p.z + p.nz * (rin - rm + 0.35)];
      relay.push(segXZ(a[0], a[1], b[0], b[1], 0.05, 0.006));
    }
  }
  registerPart({ id: 'track.lines.relay', parent: 'track.lines', name: '4×100 m 接力区', desc: '每棒 30 m 接力区（自 80 m 至 110 m），黄色标线。', craft: MATLIB.paint.craft, object: mesh(merge(relay), M.paintYellow, { cast: false }) });

  // 道次数字（贴图图集）
  const dc = cnv(1024, 128), dx = dc.getContext('2d'); dx.clearRect(0, 0, 1024, 128);
  dx.fillStyle = '#fff'; dx.font = `bold 112px ${FONT}`; dx.textAlign = 'center'; dx.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) dx.fillText(String(i + 1), i * 128 + 64, 68);
  const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = MAX_ANISO;
  const numMat = mat('paint', { map: dt, transparent: false, alphaTest: 0.5, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -5, side: THREE.DoubleSide });
  const numG = [];
  const numQuad = (cx, cz, s, d, ux, uz) => {
    const rx = -uz, rz = ux, h = s / 2, u0 = ((d - 1) % 8) / 8, u1 = u0 + 1 / 8;
    const P = [[cx - rx * h - ux * h, cz - rz * h - uz * h, u0, 0], [cx + rx * h - ux * h, cz + rz * h - uz * h, u1, 0], [cx + rx * h + ux * h, cz + rz * h + uz * h, u1, 1], [cx - rx * h + ux * h, cz - rz * h + uz * h, u0, 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(p => [p[0], 0.006, p[1]]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap(p => [p[2], p[3]]), 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]); return g;
  };
  for (let n = 1; n <= N; n++) {
    const zc = -(R0 + (n - 0.5) * W);
    numG.push(numQuad(-hs + 1.6, zc, 0.9, n, -1, 0), numQuad(-hs + 100 + 1.5, zc, 0.9, n, -1, 0));
  }
  registerPart({ id: 'track.lines.numbers', parent: 'track.lines', name: '道次数字', desc: '终点线前与 100 m 起跑线后的道次编号，面向跑进方向。', craft: '镂空模板定位喷涂。', object: mesh(merge(numG), numMat, { cast: false }) });

  // 道牙 + 排水沟盖板
  const kw = CONFIG.track.kerbWidth, kh = CONFIG.track.kerbHeight;
  const kerb = merge([stadiumBand(R0 - kw, R0, kh), stadiumWall(R0, -0.02, kh, true), stadiumWall(R0 - kw, -0.02, kh, false)]);
  registerPart({ id: 'track.kerb', parent: 'track', name: '内侧铝合金道牙', basis: BASIS.STD, desc: '沿跑道内沿设置，高 5 cm、宽 5 cm，界定第 1 道内沿并兼作计量基准。', craft: MATLIB.alu.craft, object: mesh(kerb, M.alu, { cast: false }) });
  const dw = CONFIG.track.drainWidth;
  registerPart({ id: 'track.drain', parent: 'track', name: '环形排水沟盖板（篦子）', basis: BASIS.STD, desc: '道牙内侧环形明沟，盖板开横向槽缝，收集跑道与草坪表面径流。', craft: '沟体为现浇混凝土 U 形槽（或成品树脂沟），盖板为镀锌钢格栅，搁置于角钢预埋边框。', material: ['galv', 'concrete'],
    object: mesh(stadiumBand(R0 - kw - dw, R0 - kw, 0.004), M.grate, { cast: false }) });
}
