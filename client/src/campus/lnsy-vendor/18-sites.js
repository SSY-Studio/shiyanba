/* ============================ 各类场地（地图 pitch2–13）与灯杆 ============================ */
const SITE_RECTS = [];   // 供树木避让
const SITE_BOX = {};     // 合并排布场地的外包框（灯杆等据此定位）
function siteRect(k) { const P = orthoSnap(cleanPoly(WP(k))), b = polyBBox(P); return { P, ...b, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, lx: b.x1 - b.x0, lz: b.z1 - b.z0 }; }
/* 局部→世界：场地长轴沿本地 X；alongX=false 时旋转 90° */
function placeGeo(g, cx, cz, alongX, y = 0) { if (!alongX) g.rotateY(Math.PI / 2); g.translate(cx, y, cz); return g; }
const SURF = () => ({
  concrete: M.concrete, rubberRed: M.acrylicRed2 || (M.acrylicRed2 = mat('acrylic', { color: 0xffd8cc, roughness: 0.85, map: TEX.acrylicRed, normalMap: TEX.epdmN, normalScale: new THREE.Vector2(0.4, 0.4) })),
  rubberGreen: M.rubberGreen || (M.rubberGreen = mat('epdm', { map: TEX.epdmGreen, normalMap: TEX.epdmN, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.88 })),
  courtAsphalt: M.courtAsphalt || (M.courtAsphalt = mat('asphalt', { map: TEX.asphalt, color: 0xc4c4c2, roughness: 0.9 })),
  acrylicGreen: M.acrylic, acrylicBlue: M.acrylicBlue || (M.acrylicBlue = mat('acrylic', { map: TEX.acrylic, color: 0x7fa6e8, roughness: 0.75 })),
});
function lineRect(L, x0, z0, x1, z1, y, w = 0.05) { L.push(rectXZ(x0, z0, x1, z0 + w, y), rectXZ(x0, z1 - w, x1, z1, y), rectXZ(x0, z0, x0 + w, z1, y), rectXZ(x1 - w, z0, x1, z1, y)); }

/* 篮球场标线（本地，长 L 宽 Wd，按场地缩放，最大为 28×15 标准） */
function bballLines(Lc, Wc, y) {
  const s = Math.min(1, Lc / 28, Wc / 15), hl = Lc / 2, hw = Wc / 2, L = [], keys = [], w = 0.05;
  lineRect(L, -hl, -hw, hl, hw, y); L.push(rectXZ(-w / 2, -hw, w / 2, hw, y), arcBand(0, 0, 1.75 * s, 1.8 * s, 0, Math.PI * 2, y, 48));
  for (const sd of [-1, 1]) {
    const bl = sd * hl, bx = bl - sd * 1.575 * s, ft = bl - sd * 5.8 * s, kw = 2.45 * s;
    L.push(rectXZ(Math.min(bl, ft), -kw, Math.max(bl, ft), -kw + w, y), rectXZ(Math.min(bl, ft), kw - w, Math.max(bl, ft), kw, y), rectXZ(Math.min(ft, ft + sd * w), -kw, Math.max(ft, ft + sd * w), kw, y));
    keys.push(rectXZ(Math.min(bl, ft), -kw, Math.max(bl, ft), kw, y - 0.001));
    L.push(arcBand(ft, 0, 1.75 * s, 1.8 * s, 0, Math.PI * 2, y, 40));
    const R3 = 6.75 * s, side = Math.min(6.6 * s, hw - 0.3), al = Math.asin(Math.min(0.999, side / R3)), ac = sd > 0 ? Math.PI : 0, xe = bx - sd * R3 * Math.cos(al);
    L.push(arcBand(bx, 0, R3 - w, R3, ac - al, ac + al, y, 60));
    L.push(rectXZ(Math.min(bl, xe), -side - w / 2, Math.max(bl, xe), -side + w / 2, y), rectXZ(Math.min(bl, xe), side - w / 2, Math.max(bl, xe), side + w / 2, y));
  }
  return { lines: merge(L), keys: merge(keys), scale: s };
}
let _hoopGeo = null;
function hoopGeo() {
  if (_hoopGeo) return _hoopGeo;
  const st = [RB(-2.2, -1.2, 0, 0.25, -0.5, 0.5, 0.04), tube([-1.7, 0.25, 0], [-1.7, 3.35, 0], 0.08, 10), tube([-1.7, 3.3, 0], [1.1, 3.55, 0], 0.06), tube([-1.7, 2.3, 0], [1.1, 3.0, 0], 0.05),
    tube([1.1, 2.9, -0.4], [1.1, 3.8, -0.4], 0.04), tube([1.1, 2.9, 0.4], [1.1, 3.8, 0.4], 0.04)];
  const board = B(1.15, 1.18, 2.9, 3.95, -0.9, 0.9);
  const rim = merge([new THREE.TorusGeometry(0.225, 0.01, 6, 24).rotateX(Math.PI / 2).translate(1.575, 3.05, 0), B(1.18, 1.36, 3.03, 3.06, -0.05, 0.05)]);
  const net = new THREE.CylinderGeometry(0.225, 0.15, 0.42, 16, 1, true); const nu = net.attributes.uv; for (let i = 0; i < nu.count; i++) nu.setXY(i, nu.getX(i) * 1.41, nu.getY(i) * 0.42); net.translate(1.575, 2.83, 0);
  const border = merge([B(1.181, 1.186, 2.9, 2.95, -0.9, 0.9), B(1.181, 1.186, 3.9, 3.95, -0.9, 0.9), B(1.181, 1.186, 2.9, 3.95, -0.9, -0.85), B(1.181, 1.186, 2.9, 3.95, 0.85, 0.9),
    B(1.181, 1.186, 3.0, 3.03, -0.3, 0.3), B(1.181, 1.186, 3.42, 3.45, -0.3, 0.3), B(1.181, 1.186, 3.0, 3.45, -0.3, -0.27), B(1.181, 1.186, 3.0, 3.45, 0.27, 0.3)]);
  _hoopGeo = { st: merge(st), board, rim, net, border }; return _hoopGeo;
}
function hoopGroup(ms) {
  const h = hoopGeo(), g = new THREE.Group();
  g.add(instanced(h.st, M.steelGreen, ms), instanced(h.board, M.pc, ms, { cast: false }), instanced(h.border, M.steelWhite, ms, { cast: false }), instanced(h.rim, M.rim, ms), instanced(h.net, M.net, ms, { cast: false }));
  g.children.forEach(c => { if (c.material === M.net || c.material === M.pc) c.userData.noAO = true; });
  return g;
}
/* 围网（矩形） */
function fenceRect(x0, z0, x1, z1, h) {
  const posts = [], panels = [], rails = [];
  const sides = [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]];
  for (const [a, b] of sides) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 3);
    for (let i = 0; i < n; i++) { const t = i / n; posts.push(cyl(0.04, 0.04, h, a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t, 8)); }
    const p = planeGeoM(L, h - 0.1); p.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); p.translate((a[0] + b[0]) / 2, h / 2, (a[1] + b[1]) / 2); panels.push(p);
    rails.push(tube([a[0], h, a[1]], [b[0], h, b[1]], 0.03, 6), tube([a[0], 0.1, a[1]], [b[0], 0.1, b[1]], 0.025, 6));
  }
  const fm = mesh(merge(panels), M.fence, { receive: false }); fm.userData.noAO = true;
  return grp(fm, mesh(merge([...posts, ...rails]), M.fencePost));
}

/* v8 分边高度围网：h = {n, e, s, w}（n = −z 侧）；钢管立柱 + 绿色菱形钢丝网，高围网加中横杆（v8 另有内侧斜撑）
 * v9 opts：noBrace（去掉内侧斜撑，只留立柱与横杆，用户确认）；doors [{side, at, w, h}]：网门（门框立柱 + 门楣 + 两扇网门，一扇半开） */
function fenceRectH(x0, z0, x1, z1, h, opts = {}) {
  const posts = [], panels = [], rails = [], gates = [];
  const sides = [['n', [x0, z0], [x1, z0], h.n, [0, -1]], ['e', [x1, z0], [x1, z1], h.e, [1, 0]], ['s', [x1, z1], [x0, z1], h.s, [0, 1]], ['w', [x0, z1], [x0, z0], h.w, [-1, 0]]];
  const P = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const panel = (pa, pb, y0, y1) => { const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]); if (L < 0.05 || y1 - y0 < 0.05) return; const p = planeGeoM(L, y1 - y0); p.rotateY(-Math.atan2(pb[1] - pa[1], pb[0] - pa[0])); p.translate((pa[0] + pb[0]) / 2, (y0 + y1) / 2, (pa[1] + pb[1]) / 2); panels.push(p); };
  for (const [sd, a, b, hh, n] of sides) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), np = Math.ceil(L / 3), tall = hh > 4.5, pr = tall ? 0.06 : 0.04;
    const D = (opts.doors || []).filter(d => d.side === sd).map(d => { const ax = sd === 'n' || sd === 's' ? 0 : 1, t = (d.at - a[ax]) / (b[ax] - a[ax]), hw = d.w / 2 / L; return { ...d, t0: t - hw, t1: t + hw }; });
    const inDoor = t => D.some(d => t > d.t0 - 0.15 / L && t < d.t1 + 0.15 / L);
    for (let i = 0; i <= np; i++) { const t = i / np; if (inDoor(t)) continue; const [x, z] = P(a, b, t);
      const hp = (i === 0 || i === np) ? Math.max(hh, 3.6) : hh; posts.push(cyl(pr, pr, hp, x, 0, z, 8));
      if (tall && !opts.noBrace && i % 3 === 0) posts.push(tube([x, hh * 0.55, z], [x - n[0] * 1.6, 0.02, z - n[1] * 1.6], 0.035, 6)); }   // 高围网内侧斜撑（v9 可关闭）
    // 网片：门洞两侧通高，门洞上方从门楣到顶
    let tc = 0; for (const d of D.sort((p, q) => p.t0 - q.t0)) { panel(P(a, b, tc), P(a, b, d.t0), 0.05, hh - 0.05); panel(P(a, b, d.t0), P(a, b, d.t1), d.h + 0.08, hh - 0.05); tc = d.t1; }
    panel(P(a, b, tc), b, 0.05, hh - 0.05);
    for (const y of tall ? [hh, hh * 0.5, 2.0, 0.1] : [hh, 0.1]) {
      let t0 = 0; for (const d of D) { if (y < d.h + 0.1) { rails.push(tube([...P(a, b, t0).slice(0, 1), y, P(a, b, t0)[1]], [P(a, b, d.t0)[0], y, P(a, b, d.t0)[1]], 0.03, 6)); t0 = d.t1; } }
      const e = P(a, b, t0); rails.push(tube([e[0], y, e[1]], [b[0], y, b[1]], 0.03, 6)); }
    for (const d of D) {   // 门框 + 门楣 + 两扇网门（北/西侧门向外开启一扇）
      const pa = P(a, b, d.t0), pb = P(a, b, d.t1), dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      posts.push(cyl(0.07, 0.07, hh, pa[0], 0, pa[1], 10), cyl(0.07, 0.07, hh, pb[0], 0, pb[1], 10), tube([pa[0], d.h, pa[1]], [pb[0], d.h, pb[1]], 0.05, 6), tube([pa[0], d.h + 0.06, pa[1]], [pb[0], d.h + 0.06, pb[1]], 0.03, 6));
      const lw = d.w / 2 - 0.06;
      for (const [hg, sg, open] of [[pa, 1, 0], [pb, -1, 0.55]]) {
        const ux = dir[0] * sg * Math.cos(open) + n[0] * Math.sin(open), uz = dir[1] * sg * Math.cos(open) + n[1] * Math.sin(open);
        const q0 = [hg[0] + dir[0] * sg * 0.06, hg[1] + dir[1] * sg * 0.06], q1 = [q0[0] + ux * lw, q0[1] + uz * lw];
        for (const y of [0.08, d.h - 0.08, d.h / 2]) gates.push(tube([q0[0], y, q0[1]], [q1[0], y, q1[1]], 0.022, 6));
        for (const q of [q0, q1]) gates.push(tube([q[0], 0.08, q[1]], [q[0], d.h - 0.08, q[1]], 0.022, 6));
        panel(q0, q1, 0.1, d.h - 0.1);
      }
    }
  }
  const fm = mesh(merge(panels), M.fence, { receive: false }); fm.userData.noAO = true;
  return grp(fm, mesh(merge([...posts, ...rails, ...gates]), M.fencePost));
}

function buildSites() {
  for (const [key, S] of Object.entries(CONFIG.sites)) {
    const id = 'site.' + key, basis = S.confirmed ? BASIS.USER : BASIS.TBD;
    // v9：box（扩大后的地块，世界坐标）优先于地图轮廓
    const rects = S.box ? [(() => { const b = S.box, P = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]]; return { P, ...b, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, lx: b.x1 - b.x0, lz: b.z1 - b.z0, raised: !!S.raise }; })()] : S.polys.map(siteRect);
    rects.forEach(r => SITE_RECTS.push(r));
    const typeName = { basketball: '篮球场', volleyball: '排球场', tennis: '网球场', badminton: '羽毛球场', pingpong: '乒乓球台区', hardcourt: '硬质活动场地', smallcourt: '小型球场', flowerbed: '花坛' }[S.type];
    registerPart({ id, parent: 'zone.sport', name: S.name, category: '场地', basis,
      desc: `地图 ${S.polys.join('、')} 轮廓（共 ${rects.length} 块）。类型：${typeName}。依据：地图轮廓 + ${S.confirmed ? '用户确认' : '待确认'}。`, craft: MATLIB.acrylic.craft });
    const P0 = PARTS.get(id);
    const surfK = S.surface || { basketball: 'concrete', volleyball: 'rubberRed', tennis: 'acrylicGreen', badminton: 'acrylicGreen', hardcourt: 'concrete', smallcourt: 'acrylicGreen', pingpong: 'concrete', flowerbed: 'concrete' }[S.type];
    const surf = SURF()[surfK];
    const surfG = [], lineG = [], keyG = [], extra = [], hoops = [], nets = [];
    let fences = [];
    const extraParts = [];
    const doRect = (r, alongX, cx, cz, Lc, Wc) => {
      if (S.type === 'basketball') {
        const bl = bballLines(Lc, Wc, 0.075); lineG.push(placeGeo(bl.lines, cx, cz, alongX)); keyG.push(placeGeo(bl.keys, cx, cz, alongX));
        for (const sd of [-1, 1]) { const lx = sd * Lc / 2, ry = sd > 0 ? Math.PI : 0; const lm = TRS(lx, 0, 0, ry); const wm = new THREE.Matrix4().makeRotationY(alongX ? 0 : Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(cx, 0, cz)); hoops.push(wm.multiply(lm)); }
      } else if (S.type === 'volleyball') {
        const L = []; lineRect(L, -9, -4.5, 9, 4.5, 0.075); L.push(rectXZ(-0.025, -4.5, 0.025, 4.5, 0.075), rectXZ(-3.025, -4.5, -2.975, 4.5, 0.075), rectXZ(2.975, -4.5, 3.025, 4.5, 0.075));
        const sc = Math.min(1, Lc / 18, Wc / 9); const g = merge(L); g.scale(sc, 1, sc); lineG.push(placeGeo(g, cx, cz, alongX));
        const ng = merge([cyl(0.05, 0.05, 2.55, 0, 0, -5.0, 10), cyl(0.05, 0.05, 2.55, 0, 0, 5.0, 10)]); extra.push(placeGeo(ng, cx, cz, alongX));
        const nt = planeGeoM(10, 1); nt.rotateY(Math.PI / 2); nt.translate(0, 1.93, 0); nets.push(placeGeo(nt, cx, cz, alongX));
      } else if (S.type === 'badminton') {
        const sc = Math.min(1, (Lc - 0.6) / 13.4, (Wc - 0.6) / 6.1), hl = 6.7, hw = 3.05, L = [];
        lineRect(L, -hl, -hw, hl, hw, 0.075, 0.04); L.push(rectXZ(-hl, -hw + 0.46, hl, -hw + 0.5, 0.075), rectXZ(-hl, hw - 0.5, hl, hw - 0.46, 0.075));
        L.push(rectXZ(-1.98 - 0.04, -hw, -1.98, hw, 0.075), rectXZ(1.98, -hw, 1.98 + 0.04, hw, 0.075), rectXZ(-hl + 0.72, -hw, -hl + 0.76, hw, 0.075), rectXZ(hl - 0.76, -hw, hl - 0.72, hw, 0.075));
        L.push(rectXZ(-hl, -0.02, -1.98, 0.02, 0.075), rectXZ(1.98, -0.02, hl, 0.02, 0.075));
        const g = merge(L); g.scale(sc, 1, sc); lineG.push(placeGeo(g, cx, cz, alongX));
        const ng = merge([cyl(0.03, 0.03, 1.55, 0, 0, -3.1 * sc, 8), cyl(0.03, 0.03, 1.55, 0, 0, 3.1 * sc, 8), RB(-0.2, 0.2, 0, 0.08, -3.1 * sc - 0.2, -3.1 * sc + 0.2, 0.02, 1), RB(-0.2, 0.2, 0, 0.08, 3.1 * sc - 0.2, 3.1 * sc + 0.2, 0.02, 1)]);
        extra.push(placeGeo(ng, cx, cz, alongX));
        const nt = planeGeoM(6.1 * sc, 0.76); nt.rotateY(Math.PI / 2); nt.translate(0, 1.524 - 0.38, 0); nets.push(placeGeo(nt, cx, cz, alongX));
      } else if (S.type === 'tennis') {
        const hl = 11.885, hw = 5.485, hs = 4.115, L = [];
        lineRect(L, -hl, -hw, hl, hw, 0.075); L.push(rectXZ(-hl, -hs, hl, -hs + 0.05, 0.075), rectXZ(-hl, hs - 0.05, hl, hs, 0.075), rectXZ(-6.4, -0.025, 6.4, 0.025, 0.075), rectXZ(-6.425, -hs, -6.375, hs, 0.075), rectXZ(6.375, -hs, 6.425, hs, 0.075));
        L.push(rectXZ(-hl, -0.025, -hl + 0.1, 0.025, 0.075), rectXZ(hl - 0.1, -0.025, hl, 0.025, 0.075));
        const sc = Math.min(1, (Lc - 2) / 23.77, (Wc - 1) / 10.97); const g = merge(L); g.scale(sc, 1, sc); lineG.push(placeGeo(g, cx, cz, alongX));
        extra.push(placeGeo(merge([cyl(0.05, 0.05, 1.07, 0, 0, -6.4 * sc, 10), cyl(0.05, 0.05, 1.07, 0, 0, 6.4 * sc, 10)]), cx, cz, alongX));
        const nt = planeGeoM(12.8 * sc, 0.95); nt.rotateY(Math.PI / 2); nt.translate(0, 0.475, 0); nets.push(placeGeo(nt, cx, cz, alongX));
        if (r) fences.push(fenceRect(r.x0 + 0.3, r.z0 + 0.3, r.x1 - 0.3, r.z1 - 0.3, 3.6));
      } else if (S.type === 'pingpong') {
        const n = Math.max(1, Math.floor(Lc / 6)); for (let i = 0; i < n; i++) { const x = -Lc / 2 + Lc * (i + 0.5) / n; extra.push(placeGeo(merge([RB(x - 1.37, x + 1.37, 0.68, 0.76, -0.76, 0.76, 0.03), RB(x - 0.9, x + 0.9, 0, 0.68, -0.12, 0.12, 0.03), B(x - 0.02, x + 0.02, 0.76, 0.91, -0.8, 0.8)]), cx, cz, alongX)); }
      } else if (S.type === 'smallcourt' || S.type === 'hardcourt') {
        const L = []; lineRect(L, -Lc / 2 + 0.5, -Wc / 2 + 0.5, Lc / 2 - 0.5, Wc / 2 - 0.5, 0.075, 0.06); L.push(rectXZ(-0.03, -Wc / 2 + 0.5, 0.03, Wc / 2 - 0.5, 0.075), arcBand(0, 0, 2.95, 3.0, 0, Math.PI * 2, 0.075, 40)); lineG.push(placeGeo(merge(L), cx, cz, alongX));
      }
    };
    let layoutNote = '';
    if (S.layout) {
      // 合并区域内按 CONFIG.sites[key].layout 排布 cols×rows 块全场（用户确认：L = 2×2 共 4 块南北向）
      const Lo = S.layout, NS = Lo.axis !== 'EW';
      const x0 = Math.min(...rects.map(r => r.x0)), x1 = Math.max(...rects.map(r => r.x1)), z0 = Math.min(...rects.map(r => r.z0)), z1 = Math.max(...rects.map(r => r.z1));
      SITE_BOX[key] = { x0, x1, z0, z1 };
      surfG.push(extrudePoly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0, 0.07));
      const [mEW, mNS] = Lo.margin || [1, 1.4], cw = (x1 - x0) / Lo.cols, rh = (z1 - z0) / Lo.rows;
      const cLen = (NS ? rh - mNS * 2 : cw - mEW * 2), cWid = (NS ? cw - mEW * 2 : rh - mNS * 2);   // 单块场地长 × 宽
      for (let i = 0; i < Lo.cols; i++) for (let j = 0; j < Lo.rows; j++) doRect(null, !NS, x0 + cw * (i + 0.5), z0 + rh * (j + 0.5), cLen, cWid);
      const sc = Math.min(1, cLen / 28, cWid / 15);
      layoutNote = `排布（用户确认）：${Lo.cols * Lo.rows} 块全场，东西并排 ${Lo.cols} 块 × 南北前后 ${Lo.rows} 块，每块长轴${NS ? '南北、篮架在南北两端' : '东西、篮架在东西两端'}。区域合计约 ${(x1 - x0).toFixed(1)} × ${(z1 - z0).toFixed(1)} m（东西 × 南北），放不下标准 28 × 15 m，单块按比例缩小为约 ${cLen.toFixed(1)} × ${cWid.toFixed(1)} m（长 × 宽），三分线/限制区等内部标线按 ${(sc * 100).toFixed(0)}% 缩放。`;
    } else if (S.type === 'tennis' && S.courts === 2) {
      // v8/v9（用户确认）：2 块网球场，长轴东西、南北并列；v9 地块扩大到能放下标准尺寸 + 缓冲区（box），放不下时才等比缩小
      const r = rects[0], ins = S.fenceInset ?? 0.3; surfG.push(extrudePoly(r.P, 0, 0.07));
      const fx0 = r.x0 + ins, fx1 = r.x1 - ins, fz0 = r.z0 + ins, fz1 = r.z1 - ins, FL = fx1 - fx0, FW = fz1 - fz0;
      const sc = Math.min(1, (FL - 2 * 5.0) / 23.77, (FW - 3 * 2.5) / (2 * 10.97)), cl = 23.77 * sc, cw = 10.97 * sc, gap = (FW - 2 * cw) / 3, back = (FL - cl) / 2;
      for (const zc of [fz0 + gap + cw / 2, fz1 - gap - cw / 2]) doRect(null, true, r.cx, zc, cl + 2, cw + 1);
      const H = S.fenceH || {};
      fences.push(fenceRectH(fx0, fz0, fx1, fz1, { n: H.n || 3.6, e: H.e || 3.6, s: H.s || 3.6, w: H.w || 3.6 }, { noBrace: S.noBrace, doors: S.doors }));
      const dTxt = (S.doors || []).map(d => ({ w: '西侧（朝主楼前平台，门外与平台面齐平衔接）', n: '北侧（朝主楼东端与东围墙之间的通道，门外 3 级仿大理石踏步下到柏油路，接通往科技楼的道路；用户口述“南侧”，方位按几何推断为北侧）', e: '东侧', s: '南侧' }[d.side] + ` ${d.w} m 宽网门`)).join('；');
      layoutNote = `排布（用户确认）：2 块标准网球场，长轴东西向、南北并列。v9：地块按用户确认扩大（向东到东围墙内侧、向北到北围墙内侧、向西与主楼前平台相接），约 ${r.lx.toFixed(1)} × ${r.lz.toFixed(1)} m（东西 × 南北），围网内 ${FL.toFixed(1)} × ${FW.toFixed(1)} m；单场 ${cl.toFixed(2)} × ${cw.toFixed(2)} m${sc < 1 ? `（按 ${(sc * 100).toFixed(0)}% 缩小）` : '（标准尺寸，未缩小）'}，端线外缓冲约 ${back.toFixed(2)} m、边线外/两场之间约 ${gap.toFixed(2)} m（国内业余场地常用最小值 5.48 / 3.05 m，场间略紧）。${S.raise ? `地坪（v9 用户确认）：与主楼前绿色平台等高（+${S.raise} m），高出下方塑胶操场，朝操场的南侧用仿大理石侧壁收口。` : ''}围网（用户确认）：临操场/平台的南侧与西侧约 ${H.s} m 高（约两层楼）绿色钢丝网${S.noBrace ? '，v9 用户确认去掉内侧全部斜撑，只留竖向立柱与横杆' : ''}；北、东两侧 ${H.n} m。网门：${dTxt || '无'}。`;
      if (S.raise) {
        const base = [B(r.x0, r.x1, -S.raise, 0, r.z0, r.z1)], stp = [];
        for (const d of (S.doors || []).filter(d => d.side === 'n')) for (let k = 1; k <= 2; k++) stp.push(B(d.at - 1.3, d.at + 1.3, -S.raise, -S.raise * k / 3, r.z0 - 0.35 * k, r.z0 - 0.35 * (k - 1)));
        extraParts.push(['.base', '平台基座与仿大理石侧壁', grp(mesh(merge(base), M.marble), stp.length ? mesh(merge(stp), M.marble) : null), `v9 用户确认：网球场地坪与主楼前绿色平台等高（+${S.raise} m），高出塑胶操场；四周（朝操场的南侧、东侧）仿大理石侧壁收口，西侧与主楼前平台相接；北门外 3 级仿大理石踏步下到柏油路（推定）。`]);
      }
    } else {
      for (const r of rects) {
        surfG.push(extrudePoly(r.P, 0, 0.07));
        const alongX = S.axis ? S.axis === 'EW' : r.lx >= r.lz, Lr = alongX ? r.lx : r.lz, Wr = alongX ? r.lz : r.lx;
        if (S.type === 'basketball' && Lr > 2 * 28 + 2) { for (const s of [-1, 1]) doRect(r, alongX, r.cx + (alongX ? s * Lr / 4 : 0), r.cz + (alongX ? 0 : s * Lr / 4), Lr / 2 - 1.5, Wr - 1); }
        else if (S.type === 'tennis') { doRect(r, alongX, r.cx, r.cz, Lr - 6, Wr - 4); }
        else doRect(r, alongX, r.cx, r.cz, Lr - (S.type === 'basketball' ? 2.2 : 0.4), Wr - (S.type === 'basketball' ? 1 : 0.4));
      }
      if (S.type === 'volleyball') layoutNote = `排布（用户确认）：${rects.length} 块排球场，长轴${S.axis === 'EW' ? '东西' : '南北'}，球网${S.axis === 'EW' ? '南北' : '东西'}向横跨场地中线；标准 18 × 9 m，地块不足处等比略缩。`;
    }
    if (layoutNote && P0) P0.desc += layoutNote;
    const lines = mesh(merge(lineG), M.paint, { cast: false });
    const g = grp(mesh(merge(surfG), surf, { cast: false }), lines);
    if (keyG.length && !/^rubber/.test(surfK) && S.keys !== false) g.add(mesh(merge(keyG), M.acrylicRed, { cast: false }));
    reg(id + '.surface', id, '面层与标线', g, { basis, desc: { rubberGreen: '绿色塑胶面层（用户确认）', courtAsphalt: '灰色沥青/水泥硬地（实拍 L064）', concrete: '灰色水泥地面', rubberRed: '红色塑胶/丙烯酸面层', acrylicGreen: '绿色丙烯酸面层', acrylicBlue: '蓝色丙烯酸面层' }[surfK] + (S.surfNote ? '（' + S.surfNote + '）' : '') + '，白色标线（标线按场地尺寸' + (S.type === 'badminton' ? '与标准 13.4 × 6.1 m 比较，过小者等比缩放' : '在标准尺寸内取值') + '）。', craft: MATLIB.acrylic.craft, material: [surf.userData.key, 'paint'] });
    if (hoops.length) reg(id + '.hoops', id, `篮球架（${hoops.length} 副）`, hoopGroup(hoops), { basis, desc: `绿色钢管篮球架（实拍 L043/L044），透明篮板、红色篮筐离地 3.05 m；${S.layout ? '每块场地南北两端各一副，篮板面向场内（用户确认排布）' : '每块场地两端各一副'}。`, craft: MATLIB.steelGreen.craft, material: ['steelGreen', 'pc', 'rimRed', 'net'] });
    if (extra.length || nets.length) { const ng = grp(extra.length ? mesh(merge(extra), S.type === 'pingpong' ? M.concrete : M.steelWhite) : null); if (nets.length) { const nm = mesh(merge(nets), M.net, { cast: false }); nm.userData.noAO = true; ng.add(nm); }
      reg(id + '.net', id, S.type === 'pingpong' ? '乒乓球台' : '网柱与球网', ng, { basis, desc: { volleyball: '排球网柱与球网，网高 2.43 m（男）/2.24 m（女），场地 9 × 18 m。', badminton: '羽毛球网柱（1.55 m）与球网（中高 1.524 m）。', tennis: '网球网柱与球网（中高 0.914 m）。', pingpong: '室外混凝土乒乓球台。' }[S.type] || '', craft: '成品器材，地埋套管固定。', material: ['steelWhite', 'net'] }); }
    if (fences.length) reg(id + '.fence', id, S.doors ? `围网与网门（${S.doors.length} 扇）` : '围网', grp(...fences), { basis, desc: S.fenceH ? `浸塑绿色菱形钢丝网 + 钢管立柱。v8 用户确认：靠操场/主楼前平台的南侧与西侧约 ${S.fenceH.s} m 高（约两层楼，加中横杆），北、东两侧 ${S.fenceH.n} m（常规）。${S.noBrace ? 'v9 用户确认：高围网内侧斜撑全部去掉，只留竖向立柱与横杆。' : ''}${S.doors ? `v9 用户确认：${S.doors.map(d => ({ w: '西侧（靠教学楼/主楼前平台）', n: '北侧（通往科技楼方向，方位按几何推断）' }[d.side] || d.side) + ' ' + d.w + ' m 宽网门').join('、')}——钢管门框 + 门楣 + 两扇钢丝网门（模型中一扇半开）。` : ''}` : '3.6 m 高浸塑钢丝围网。', craft: MATLIB.fencemesh.craft, material: ['fencemesh'] });
    for (const [suf, nm, obj, ds] of extraParts) reg(id + suf, id, nm, obj, { basis, desc: ds, craft: MATLIB.marble.craft, material: ['marble'] });
  }
}

/* 体育馆前 / 篮球场 L 西侧灯杆（夜间照明更正：不在主教学楼屋顶） */
function buildFloodPoles() {
  const F = CONFIG.floodPoles, id = 'site.flood';
  registerPart({ id, parent: 'zone.sport', name: `投光灯杆（${F.count} 根，约 ${F.height} m）`, category: '设施', basis: BASIS.PHOTO,
    desc: '照片：一排 5–6 盏投光灯安装在体育馆东侧篮球场一带的灯杆上，照向篮球场与操场方向（更正：并非装在主教学楼屋顶）。灯杆位置沿 L 场地西侧布置，夜间模式自动点亮。第二轮核对（实拍照片 L062 L064）：每杆灯头朝东照向篮球场 L。第三轮（用户确认篮球场改为 2×2 南北向后核对）：灯杆排在 L 西边线外约 1.2 m、排球场 O 东侧之间的空地上，不压场地，灯头朝东下方照向 4 块篮球场。', craft: MATLIB.led.craft });
  const poles = [], heads = [], lens = [];
  const g = new THREE.Group();
  const SB = F.site && SITE_BOX[F.site];
  for (let i = 0; i < F.count; i++) {
    // 沿篮球场 L 西边线外 offset m 等距一排（灯杆在场边，不进入场地）；无 SITE_BOX 时退回地图坐标
    const [x, z] = SB ? [SB.x0 - F.offset, lerp(SB.z0 + 3, SB.z1 - 3, i / (F.count - 1))] : MW(F.mx, lerp(F.my0, F.my1, i / (F.count - 1)));
    const tz = SB ? lerp(SB.z0 + 6, SB.z1 - 6, i / (F.count - 1)) : z + (i < F.count / 2 ? 10 : 25);
    poles.push(cyl(0.16, 0.26, F.height, x, 0, z, 12), RB(x - 0.5, x + 0.5, 0, 0.5, z - 0.5, z + 0.5, 0.05), B(x - 0.08, x + 1.2, F.height - 0.3, F.height - 0.1, z - 0.6, z + 0.6));
    for (const dz of [-0.35, 0.35]) {
      const pos = new THREE.Vector3(x + 0.9, F.height - 0.1, z + dz), target = new THREE.Vector3(SB ? (SB.x0 + SB.x1) / 2 + 2 : x + 40, 0, tz);
      const o = new THREE.Object3D(); o.position.copy(pos); o.lookAt(target); o.updateMatrix();
      const hg = B(-0.32, 0.32, -0.24, 0.24, -0.18, 0.1); hg.applyMatrix4(o.matrix); heads.push(hg);
      const lg = B(-0.28, 0.28, -0.2, 0.2, 0.1, 0.12); lg.applyMatrix4(o.matrix); lens.push(lg);
      const s = glowSprite(); s.position.copy(pos).add(new THREE.Vector3(0.25, -0.1, 0)); s.scale.setScalar(1.7); g.add(s);
    }
    FLOOD.push({ pos: new THREE.Vector3(x + 0.9, F.height, z), target: SB ? new THREE.Vector3((SB.x0 + SB.x1) / 2, 0, tz) : new THREE.Vector3(x + 38, 0, z + 12) });
  }
  g.add(mesh(merge(poles), M.lampPole), mesh(merge(heads), M.lampHousing), mesh(merge(lens), M.ledLens, { cast: false }));
  reg(id + '.poles', id, '灯杆与灯头', g, { desc: `钢灯杆高约 ${F.height} m，每杆 2 盏 LED 投光灯。`, craft: MATLIB.led.craft, material: ['steelPaint', 'led'] });
}
