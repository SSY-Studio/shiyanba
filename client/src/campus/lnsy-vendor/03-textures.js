/* ======================= 程序化纹理（CanvasTexture） ======================= */
function cnv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { srgb = true, tile = 1, tileV } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MAX_ANISO;
  t.repeat.set(1 / tile, 1 / (tileV || tile));
  return t;
}
function retile(t, tile, tileV) { const c = t.clone(); c.repeat.set(1 / tile, 1 / (tileV || tile)); c.needsUpdate = true; return c; }

function drawWrapped(ctx, S, x, y, r, fn) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const px = x + dx, py = y + dy;
    if (px + r < 0 || py + r < 0 || px - r > S || py - r > S) continue;
    fn(px, py);
  }
}
function noiseFill(c, base, amp, seedMul = 1) {
  const ctx = c.getContext('2d'), w = c.width, h = c.height;
  const img = ctx.createImageData(w, h), d = img.data;
  const [r, g, b] = base;
  for (let i = 0; i < w * h; i++) {
    const n = (rand() - 0.5) * amp * seedMul;
    d[i * 4] = r + n; d[i * 4 + 1] = g + n; d[i * 4 + 2] = b + n; d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
function heightToNormal(hc, strength = 2) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = cnv(w, h), ctx = out.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const H = (x, y) => src[((((y + h) % h) * w) + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return out;
}
function granules(S, base, palette, count, rMin, rMax, heightBase = 110) {
  const c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
  hx.fillStyle = `rgb(${heightBase},${heightBase},${heightBase})`; hx.fillRect(0, 0, S, S);
  for (let i = 0; i < count; i++) {
    const x = rand() * S, y = rand() * S, r = rr(rMin, rMax);
    const col = palette[(rand() * palette.length) | 0];
    const hv = 120 + rand() * 135 | 0;
    drawWrapped(ctx, S, x, y, r, (px, py) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
      hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.beginPath(); hx.arc(px, py, r, 0, 7); hx.fill();
    });
  }
  return { c, h };
}

const TEX = {};
function buildTextures() {
  // EPDM 塑胶颗粒：512px = 0.5 m
  {
    const { c, h } = granules(512, '#a33a2c', ['#b4442f', '#963226', '#c04d38', '#8a2c22', '#cf5a42', '#a83e2e', '#3a2a28'], 16000, 0.9, 2.3);
    TEX.epdm = tex(c, { tile: 0.5 }); TEX.epdmN = tex(heightToNormal(h, 3), { srgb: false, tile: 0.5 });
  }
  // 人造草坪：条纹 + 纤维噪点；1024px = 7 m（两条纹）
  {
    const S = 1024, c = cnv(S), ctx = c.getContext('2d');
    const half = S / 2;
    ctx.fillStyle = '#3d7a30'; ctx.fillRect(0, 0, half, S);
    ctx.fillStyle = '#4f9140'; ctx.fillRect(half, 0, half, S);
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < S * S; i++) { const n = (rand() - 0.5) * 34; d[i * 4] += n * 0.6; d[i * 4 + 1] += n; d[i * 4 + 2] += n * 0.5; }
    ctx.putImageData(img, 0, 0);
    for (let i = 0; i < 26000; i++) {
      const x = rand() * S, y = rand() * S, l = rr(2, 6), a = rr(0, Math.PI * 2);
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(120,180,90,0.35)' : 'rgba(25,60,20,0.35)';
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    TEX.turf = tex(c, { tile: CONFIG.field.stripeWidth * 2 });
    const hc = cnv(256); noiseFill(hc, [128, 128, 128], 200);
    TEX.turfN = tex(heightToNormal(hc, 1.6), { srgb: false, tile: 0.4 });
  }
  // 混凝土（清水）：512px = 2.4 m，含模板缝与螺栓孔
  {
    const S = 512, c = cnv(S); noiseFill(c, [160, 157, 150], 22);
    const ctx = c.getContext('2d');
    for (let i = 0; i < 40; i++) {
      const x = rand() * S, y = rand() * S, r = rr(20, 90);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const k = rand() < 0.5 ? '90,88,84' : '200,198,190';
      g.addColorStop(0, `rgba(${k},0.10)`); g.addColorStop(1, `rgba(${k},0)`);
      drawWrapped(ctx, S, x, y, r, (px, py) => { ctx.fillStyle = g; ctx.save(); ctx.translate(px - x, py - y); ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.restore(); });
    }
    for (let i = 0; i < 900; i++) { ctx.fillStyle = 'rgba(70,68,64,0.5)'; ctx.fillRect(rand() * S, rand() * S, 1.2, 1.2); }
    ctx.strokeStyle = 'rgba(95,92,88,0.5)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(0.5, 0.5, S - 1, S - 1); ctx.beginPath(); ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2); ctx.stroke();
    TEX.concrete = tex(c, { tile: 2.4 });
  }
  // 拉丝/镀锌金属
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#9ea4aa'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) { const y = rand() * S; ctx.strokeStyle = `rgba(${rand() < .5 ? '255,255,255' : '40,45,50'},${rr(0.03, 0.12)})`; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + rr(-1, 1)); ctx.stroke(); }
    TEX.metal = tex(c, { tile: 0.6 });
  }
  // 球网（透明网格）：256px = 0.24 m（2 个 12 cm 网孔）
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d'); ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(250,250,250,1)'; ctx.lineWidth = 7;
    for (let i = 0; i <= 2; i++) { const p = i * S / 2; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke(); }
    TEX.net = tex(c, { tile: 0.24 });
  }
  // 围栏浸塑网（菱形）
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d'); ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(0, S / 2); ctx.lineTo(S / 2, 0); ctx.lineTo(S, S / 2); ctx.lineTo(S / 2, S); ctx.closePath(); ctx.stroke();
    for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
    TEX.fence = tex(c, { tile: 0.12 });
  }
  // 沥青、碎石、素土、沙、填充、垫层
  {
    { const gg = granules(256, '#3f8650', ['#4b9a5d', '#357745', '#5aa96b', '#2e6b3d', '#62b072'], 3200, 0.8, 2.2); TEX.epdmGreen = tex(gg.c, { tile: 0.5 }); }   // 绿色塑胶颗粒（主楼前场地，用户确认）
    { // 校内道路沥青（v6）：512 px ≙ 8 m；深灰黑底 + 细骨料颗粒 + 大尺度修补/磨损色差（低频斑块）
      const S = 512, gg = granules(S, '#2e2f31', ['#3b3c3d', '#252628', '#4a4a49', '#5a5955', '#1e1f21'], 26000, 0.5, 1.5, 100), cx = gg.c.getContext('2d');
      for (let i = 0; i < 26; i++) { const x = rand() * S, y = rand() * S, r = rr(30, 120), lt = rand() < 0.6;
        drawWrapped(cx, S, x, y, r, (px, py) => { const gr = cx.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, lt ? 'rgba(120,118,112,0.16)' : 'rgba(10,10,12,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.beginPath(); cx.arc(px, py, r, 0, 7); cx.fill(); }); }
      // 修补块（矩形，略深）与细裂缝
      for (let i = 0; i < 3; i++) { const x = rand() * S, y = rand() * S, w = rr(40, 110), h = rr(30, 80); cx.fillStyle = 'rgba(12,12,14,0.28)'; cx.fillRect(x, y, w, h); }
      cx.strokeStyle = 'rgba(15,15,16,0.55)'; cx.lineWidth = 1;
      for (let i = 0; i < 5; i++) { let x = rand() * S, y = rand() * S; cx.beginPath(); cx.moveTo(x, y); for (let k = 0; k < 8; k++) { x += rr(-14, 14); y += rr(4, 16); cx.lineTo(x, y); } cx.stroke(); }
      TEX.roadAsphalt = tex(gg.c, { tile: 8 }); TEX.roadAsphaltN = tex(heightToNormal(gg.h, 1.2), { srgb: false, tile: 8 });
    }
    let g = granules(256, '#3a3a3a', ['#4a4a48', '#2a2a2a', '#5b5a56', '#6d6a64'], 1500, 0.8, 3); TEX.asphalt = tex(g.c, { tile: 0.4 });
    g = granules(256, '#7d786f', ['#9b968c', '#6a655d', '#b0aa9e', '#585450', '#8c8478'], 260, 4, 12, 90); TEX.gravel = tex(g.c, { tile: 0.5 }); TEX.gravelN = tex(heightToNormal(g.h, 4), { srgb: false, tile: 0.5 });
    const s = cnv(256); noiseFill(s, [118, 88, 60], 40); TEX.soil = tex(s, { tile: 0.8 });
    g = granules(256, '#d6c49a', ['#e2d2a8', '#c9b688', '#bfa979', '#efe0b8'], 5000, 0.5, 1.4); TEX.sand = tex(g.c, { tile: 0.5 });
    g = granules(256, '#b9a27a', ['#c8b48c', '#a8916a', '#1e1e1e', '#2a2a2a', '#d6c49a'], 4000, 0.8, 2.2); TEX.infill = tex(g.c, { tile: 0.25 });
    const p = cnv(256); noiseFill(p, [52, 56, 60], 18); const px = p.getContext('2d');
    px.strokeStyle = 'rgba(20,22,24,0.8)'; px.lineWidth = 3; for (let i = 0; i < 8; i++) { px.beginPath(); px.moveTo(0, i * 32 + 16); px.lineTo(256, i * 32 + 16); px.stroke(); }
    TEX.shockpad = tex(p, { tile: 0.5 });
  }
  // 天然草地
  {
    const S = 512, c = cnv(S); noiseFill(c, [86, 114, 60], 30); const ctx = c.getContext('2d');
    const _sv = _seed; for (let i = 0; i < 70; i++) { const px = rand() * S, py = rand() * S, r = rr(18, 60); ctx.fillStyle = rand() < .5 ? 'rgba(118,132,70,0.10)' : 'rgba(58,92,48,0.12)'; drawWrapped(ctx, S, px, py, r, (X, Y) => { ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fill(); }); } _seed = _sv;
    for (let i = 0; i < 9000; i++) { const x = rand() * S, y = rand() * S; ctx.strokeStyle = rand() < .5 ? 'rgba(140,170,90,0.4)' : 'rgba(50,80,35,0.4)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rr(-2, 2), y + rr(-5, 5)); ctx.stroke(); }
    TEX.grass = tex(c, { tile: 4 });
  }
  // 红褐色面砖（按米平铺）：512px = 1.2 m
  {
    const S = 512, c = cnv(S); brickTile(c.getContext('2d'), 0, 0, S, S, 0.24 * S / 1.2, 0.06 * S / 1.2);
    TEX.brick = tex(c, { tile: 1.2 });
  }
  // 白色竖向波纹彩钢板：256px = 0.9 m（波距 0.15）
  {
    const S = 256, c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
    for (let x = 0; x < S; x++) {
      const v = Math.sin((x / S) * Math.PI * 2 * 6);
      const l = 228 + v * 14; ctx.fillStyle = `rgb(${l},${l},${l + 2})`; ctx.fillRect(x, 0, 1, S);
      const hv = 128 + v * 110; hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(x, 0, 1, S);
    }
    TEX.corr = tex(c, { tile: 0.9 }); TEX.corrN = tex(heightToNormal(h, 3), { srgb: false, tile: 0.9 });
  }
  // 灰色石材干挂（1.2 × 0.6 m 板缝）：512px = 2.4 m
  {
    const S = 512, c = cnv(S); noiseFill(c, [150, 150, 146], 16); const ctx = c.getContext('2d');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const v = rr(-10, 10); ctx.fillStyle = `rgba(${140 + v},${140 + v},${136 + v},0.5)`; ctx.fillRect(j * 256 + 2, i * 128 + 2, 252, 124);
    }
    for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(${rand() < .5 ? '60,60,60' : '220,220,215'},0.35)`; ctx.fillRect(rand() * S, rand() * S, 1.5, 1.5); }
    ctx.strokeStyle = 'rgba(70,70,70,0.9)'; ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(0, i * 128); ctx.lineTo(S, i * 128); ctx.stroke(); }
    for (let j = 0; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(j * 256, 0); ctx.lineTo(j * 256, S); ctx.stroke(); }
    TEX.stone = tex(c, { tile: 2.4 });
  }
  // 排水沟篦子：256px = 0.3 m，槽缝垂直于跑道方向
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d'); ctx.fillStyle = '#8f959b'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#1d1f22'; for (let i = 0; i < 12; i++) ctx.fillRect(i * S / 12 + 4, 26, S / 12 - 9, S - 52);
    TEX.grate = tex(c, { tile: 0.3 });
  }
  // 篮球场丙烯酸面层
  {
    const c = cnv(256); noiseFill(c, [60, 118, 92], 12); TEX.acrylic = tex(c, { tile: 1 });
    const r = cnv(256); noiseFill(r, [168, 70, 58], 12); TEX.acrylicRed = tex(r, { tile: 1 });
  }
  // 岩棉/EPS 芯材
  {
    const c = cnv(256); noiseFill(c, [226, 214, 170], 40); const ctx = c.getContext('2d');
    for (let i = 0; i < 600; i++) { ctx.strokeStyle = 'rgba(160,140,90,0.4)'; const x = rand() * 256, y = rand() * 256; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rr(-8, 8), y + rr(-2, 2)); ctx.stroke(); }
    TEX.core = tex(c, { tile: 0.3 });
  }
  // 木纹
  {
    const c = cnv(256), ctx = c.getContext('2d'); ctx.fillStyle = '#9a6b3f'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i++) { const y = rand() * 256; ctx.strokeStyle = `rgba(${rand() < .5 ? '70,45,25' : '180,130,85'},0.35)`; ctx.lineWidth = rr(0.5, 2); ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(80, y + rr(-4, 4), 170, y + rr(-4, 4), 256, y); ctx.stroke(); }
    TEX.wood = tex(c, { tile: 0.8 });
  }
  buildTextures2();
}

function brickTile(ctx, x0, y0, w, h, bw, bh) {
  ctx.fillStyle = '#7d5a4c'; ctx.fillRect(x0, y0, w, h); // 灰缝
  let row = 0;
  for (let y = y0; y < y0 + h; y += bh, row++) {
    const off = (row % 2) * bw / 2;
    for (let x = x0 - off; x < x0 + w; x += bw) {
      const v = (rand() - 0.5) * 26;
      ctx.fillStyle = `rgb(${150 + v},${78 + v * 0.6},${58 + v * 0.5})`;
      ctx.fillRect(Math.max(x0, x + 1.2), y + 1.2, Math.min(bw - 2.4, x0 + w - x - 1.2), bh - 2.4);
    }
  }
}

/* 文字贴图 */
const FONT = `"Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei","Source Han Sans SC",sans-serif`;
/* —— 书法/手写字体（v5）：页面运行时从 Google Fonts 加载（test 版从本地 node_modules/@fontsource 加载，同一套 @font-face），
 *    字体就绪前先用回退字体（系统楷体/行楷或衬线体）生成 CanvasTexture，就绪后在原画布上重绘并 needsUpdate；
 *    加载失败或超时（10 s）则保持回退字体，不抛错、不阻塞首屏。 —— */
const BRUSH = `"Zhi Mang Xing","STXingkai","STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC",serif`;      // 行草手写（郭沫若题字、雷锋题词、红字校名、主楼金字、老校门）
const KAI = `"Ma Shan Zheng","STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC",serif`;                   // 毛笔楷/行楷（兰亭序碑刻、刻石）
const FONT_CSS = __FONT_CSS__;   // build.mjs 注入：index.html → {mode:'google'}（按实际用字 &text= 子集化，只下载用到的字形）；test → 本地 @fontsource CSS
const FONT_JOBS = [], FONT_TEXT = { 'Zhi Mang Xing': new Set(), 'Ma Shan Zheng': new Set() };
const FONTSTATE = { state: 'idle', faces: 0 };
const famOf = fam => fam.includes('Ma Shan Zheng') ? 'Ma Shan Zheng' : 'Zhi Mang Xing';
function onBrushFont(text, fn, fam = BRUSH) { const S = FONT_TEXT[famOf(fam)]; for (const ch of String(text)) if (ch.trim()) S.add(ch); if (FONTSTATE.state === 'ready') { try { fn(); } catch (e) { console.warn(e); } } else FONT_JOBS.push(fn); }
function loadBrushFonts() {
  if (FONTSTATE.state !== 'idle') return; FONTSTATE.state = 'loading';
  const fams = Object.keys(FONT_TEXT).filter(f => FONT_TEXT[f].size);
  if (!fams.length) { FONTSTATE.state = 'fallback'; return; }
  const sheet = url => new Promise(res => { try { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url; l.crossOrigin = 'anonymous';
    l.addEventListener('load', () => res(true)); l.addEventListener('error', () => res(false)); document.head.appendChild(l); } catch (e) { res(false); } });
  const url = f => FONT_CSS.mode === 'google' ? `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, '+')}&text=${encodeURIComponent([...FONT_TEXT[f]].join(''))}&display=swap` : FONT_CSS[f];
  (async () => {
    const ok = await Promise.all(fams.map(f => sheet(url(f)))); if (!ok.some(Boolean)) return 0;
    let n = 0;
    for (const f of fams) { try { n += (await document.fonts.load(`64px "${f}"`, [...FONT_TEXT[f]].join(''))).length; } catch (e) { /* 回退 */ } }
    return n;
  })().then(n => {
    if (!n) { FONTSTATE.state = 'fallback'; console.info('书法字体不可用，沿用回退字体'); return; }
    FONTSTATE.state = 'ready'; FONTSTATE.faces = n;
    for (const fn of FONT_JOBS.splice(0)) { try { fn(); } catch (e) { console.warn('书法字重绘失败', e); } }
    if (typeof markShadowDirty === 'function') markShadowDirty();
    console.info('书法字体就绪，已重绘书法字贴图');
  }).catch(() => { FONTSTATE.state = 'fallback'; });
  setTimeout(() => { if (FONTSTATE.state === 'loading') { FONTSTATE.slow = true; console.info('书法字体加载较慢，暂用回退字体（就绪后自动替换）'); } }, 10000);
}
function textCanvas(text, { size = 48, color = '#fff', bg = 'rgba(16,20,26,0.78)', pad = 14, weight = 500, border = 'rgba(255,255,255,0.25)', font = FONT, stroke = 0 } = {}) {
  const c = cnv(8), ctx = c.getContext('2d'); ctx.font = `${weight} ${size}px ${font}`;
  const lines = String(text).split('\n');
  const w = Math.ceil(Math.max(...lines.map(l => ctx.measureText(l).width))) + pad * 2;
  const lh = size * 1.25, hgt = Math.ceil(lh * lines.length) + pad * 2 - (lh - size);
  c.width = w; c.height = hgt;
  const draw = (fam) => {
    const x = c.getContext('2d'); x.clearRect(0, 0, w, hgt);
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, hgt); if (border) { x.strokeStyle = border; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, hgt - 2); } }
    x.font = `${weight} ${size}px ${fam}`; x.fillStyle = color; x.strokeStyle = color; x.lineJoin = 'round'; x.lineWidth = stroke * size; x.textBaseline = 'middle'; x.textAlign = 'center';
    lines.forEach((l, i) => { const mw = x.measureText(l).width, s = Math.min(1, (w - pad * 2) / Math.max(1, mw));   // 新字体按原画布宽度适配
      x.save(); x.translate(w / 2, pad + i * lh + size / 2); x.scale(s, 1); x.fillText(l, 0, 0); if (stroke) x.strokeText(l, 0, 0); x.restore(); });
  };
  draw(font);
  c.redraw = draw;
  return c;
}
/* 书法字画布：先用回退字体绘制，书法字体就绪后在原画布重绘（tex 为已建好的 CanvasTexture 列表） */
function brushCanvasJob(c, text, fam, texs) { onBrushFont(text, () => { c.redraw(fam.split(',')[0]); for (const t of texs) t.needsUpdate = true; }, fam); }
function makeLabel(text, height = 1.2, opts = {}) {
  const c = textCanvas(text, opts);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO;
  const m = new THREE.SpriteMaterial({ map: t, depthTest: opts.depthTest !== false, transparent: true, fog: false, sizeAttenuation: !opts.screen });
  const s = new THREE.Sprite(m); s.scale.set(height * c.width / c.height, height, 1);
  s.userData.fx = true; s.renderOrder = 5;
  if (opts.left) s.center.set(0, 0.5);
  return s;
}

/* —— 石材干挂板：w×h m 板块，板缝深色；返回 {map, normal} —— */
function stonePanels({ S = 512, base, vary = 10, speck = 0.35, joint = 'rgba(80,72,60,0.85)', pw = 1.2, ph = 0.6, tileM = 2.4, jw = 3, veins = false }) {
  const c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
  noiseFill(c, base, 10);
  hx.fillStyle = 'rgb(200,200,200)'; hx.fillRect(0, 0, S, S);
  const nx = Math.round(tileM / pw), ny = Math.round(tileM / ph), cw = S / nx, ch = S / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = rr(-vary, vary);
    ctx.fillStyle = `rgba(${base[0] + v},${base[1] + v},${base[2] + v * 0.8},0.55)`; ctx.fillRect(i * cw, j * ch, cw, ch);
    const g = ctx.createLinearGradient(i * cw, j * ch, (i + 1) * cw, (j + 1) * ch);
    g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.05)'); ctx.fillStyle = g; ctx.fillRect(i * cw, j * ch, cw, ch);
  }
  for (let i = 0; i < S * S * 0.012; i++) { ctx.fillStyle = `rgba(${rand() < .5 ? '70,64,56' : '250,246,236'},${speck})`; ctx.fillRect(rand() * S, rand() * S, 1.3, 1.3); }
  if (veins) for (let i = 0; i < 18; i++) { ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = rr(0.5, 1.5); ctx.beginPath(); let x = rand() * S, y = rand() * S; ctx.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rr(-30, 30); y += rr(-14, 14); ctx.lineTo(x, y); } ctx.stroke(); }
  ctx.strokeStyle = joint; ctx.lineWidth = jw; hx.strokeStyle = 'rgb(40,40,40)'; hx.lineWidth = jw + 1;
  for (let j = 0; j <= ny; j++) for (const k of [ctx, hx]) { k.beginPath(); k.moveTo(0, j * ch); k.lineTo(S, j * ch); k.stroke(); }
  for (let i = 0; i <= nx; i++) for (const k of [ctx, hx]) { k.beginPath(); k.moveTo(i * cw, 0); k.lineTo(i * cw, S); k.stroke(); }
  return { map: tex(c, { tile: tileM }), normal: tex(heightToNormal(h, 2.5), { srgb: false, tile: tileM }) };
}
function brickTex({ S = 512, tileM = 1.2, red = [150, 78, 58], mortar = '#a89a8c', bw = 0.24, bh = 0.06, v = 26 }) {
  const c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
  ctx.fillStyle = mortar; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#303030'; hx.fillRect(0, 0, S, S);
  const pw = bw * S / tileM, ph = bh * S / tileM; let row = 0;
  for (let y = 0; y < S - 0.5; y += ph, row++) {
    const off = (row % 2) * pw / 2;
    for (let x = -off; x < S; x += pw) {
      const d = (rand() - 0.5) * v, burnt = rand() < 0.08 ? -30 : 0;
      ctx.fillStyle = `rgb(${red[0] + d + burnt},${red[1] + d * 0.6 + burnt * 0.6},${red[2] + d * 0.5 + burnt * 0.4})`;
      ctx.fillRect(x + 1.2, y + 1.2, pw - 2.4, ph - 2.4);
      const hv = 170 + rand() * 60 | 0; hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(x + 1.5, y + 1.5, pw - 3, ph - 3);
    }
  }
  const img = ctx.getImageData(0, 0, S, S), dd = img.data; for (let i = 0; i < S * S; i++) { const n = (rand() - 0.5) * 14; dd[i * 4] += n; dd[i * 4 + 1] += n; dd[i * 4 + 2] += n; } ctx.putImageData(img, 0, 0);
  return { map: tex(c, { tile: tileM }), normal: tex(heightToNormal(h, 2), { srgb: false, tile: tileM }) };
}
function buildTextures2() {
  // 米黄色石材干挂板（主教学楼、科技楼框架、图书馆圆塔水平带）
  // v5：板缝对比度降低（实拍 L014 远看板缝细而浅），板块间色差略增；大尺度色差由 M.beige 的世界坐标噪声叠加（04-materials）
  let t = stonePanels({ base: [216, 199, 167], vary: 10, pw: 1.2, ph: 0.6, tileM: 2.4, veins: true, joint: 'rgba(150,134,110,0.55)', jw: 2 });
  TEX.beige = t.map; TEX.beigeN = t.normal;
  // 仿大理石大板（高三楼，用户确认）：1.2 × 1.2 m，浅色石纹
  t = stonePanels({ base: [228, 223, 214], vary: 9, pw: 1.2, ph: 1.2, tileM: 2.4, veins: true, joint: 'rgba(110,104,96,0.95)', jw: 4, speck: 0.12 });
  TEX.marble = t.map; TEX.marbleN = t.normal;
  // 深灰石材（图书馆）
  t = stonePanels({ base: [92, 94, 98], vary: 7, pw: 1.2, ph: 0.8, tileM: 2.4, joint: 'rgba(40,42,46,0.9)', speck: 0.25 });
  TEX.darkStone = t.map; TEX.darkStoneN = t.normal;
  // 灰色石材（体育馆）
  t = stonePanels({ base: [158, 158, 154], vary: 8, pw: 1.2, ph: 0.6, tileM: 2.4, joint: 'rgba(84,84,82,0.9)' });
  TEX.grayStone = t.map; TEX.grayStoneN = t.normal;
  // 米黄色面砖（礼堂）
  t = stonePanels({ base: [222, 204, 168], vary: 9, pw: 0.24, ph: 0.06, tileM: 1.2, joint: 'rgba(170,154,128,0.9)', jw: 2, speck: 0.15 });
  TEX.beigeTile = t.map; TEX.beigeTileN = t.normal;
  // 红砖（艺术楼、国际部）
  t = brickTex({ red: [156, 72, 52], mortar: '#b8aa98' }); TEX.redBrick = t.map; TEX.redBrickN = t.normal;
  // 老教学楼砖墙（略灰暗）
  t = brickTex({ red: [138, 84, 66], mortar: '#9f958a', v: 34 }); TEX.oldBrick = t.map; TEX.oldBrickN = t.normal;
  // 浅色涂料/面砖
  { const c = cnv(256); noiseFill(c, [228, 224, 214], 8); const x = c.getContext('2d');
    for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(rand() * 256, rand() * 256, 0, rand() * 256, rand() * 256, 60); g.addColorStop(0, 'rgba(150,140,120,0.05)'); g.addColorStop(1, 'rgba(150,140,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
    TEX.paint = tex(c, { tile: 3 }); }
  // 木瓦/旧瓦屋面（深色）：行距 0.2 m
  { const S = 512, c = cnv(S), h = cnv(S), x = c.getContext('2d'), hx = h.getContext('2d');
    x.fillStyle = '#3a3330'; x.fillRect(0, 0, S, S); hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
    const rows = 10, rh = S / rows;
    for (let r = 0; r < rows; r++) { let px = -(r % 2) * 20; while (px < S) { const w = rr(26, 52), v = rr(-14, 14);
      x.fillStyle = `rgb(${58 + v},${52 + v},${48 + v})`; x.fillRect(px + 1, r * rh + 1, w - 2, rh - 1);
      const g = hx.createLinearGradient(0, r * rh, 0, (r + 1) * rh); g.addColorStop(0, '#202020'); g.addColorStop(1, '#e0e0e0'); hx.fillStyle = g; hx.fillRect(px + 1, r * rh, w - 2, rh);
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px + 1, (r + 1) * rh - 3, w - 2, 3);
      if (rand() < 0.15) { x.fillStyle = 'rgba(90,100,70,0.25)'; x.fillRect(px + rr(0, w / 2), r * rh + rr(0, rh / 2), rr(6, 18), rr(4, 10)); }
      px += w; } }
    TEX.shingle = tex(c, { tile: 2.0 }); TEX.shingleN = tex(heightToNormal(h, 3), { srgb: false, tile: 2.0 }); }
  // 青灰筒瓦（亭/廊）：垄距 0.25 m
  { const S = 256, c = cnv(S), h = cnv(S), x = c.getContext('2d'), hx = h.getContext('2d');
    for (let i = 0; i < S; i++) { const v = Math.cos((i / S) * Math.PI * 2 * 4); const l = 92 + v * 18; x.fillStyle = `rgb(${l},${l + 3},${l + 6})`; x.fillRect(i, 0, 1, S); const hv = 128 + v * 120; hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(i, 0, 1, S); }
    x.fillStyle = 'rgba(40,44,48,0.5)'; for (let j = 0; j < 8; j++) x.fillRect(0, j * 32, S, 2);
    TEX.tileRoof = tex(c, { tile: 1.0 }); TEX.tileRoofN = tex(heightToNormal(h, 3), { srgb: false, tile: 1.0 }); }
  // 混凝土砖铺装（浅灰，0.2×0.1 人字/错缝）
  { const S = 512, c = cnv(S), h = cnv(S), x = c.getContext('2d'), hx = h.getContext('2d');
    x.fillStyle = '#8f8c86'; x.fillRect(0, 0, S, S); hx.fillStyle = '#404040'; hx.fillRect(0, 0, S, S);
    const bw = S / 10, bh = S / 20; let row = 0;
    for (let y = 0; y < S; y += bh, row++) { const off = (row % 2) * bw / 2; for (let px = -off; px < S; px += bw) {
      const v = rr(-12, 12), tint = rand() < 0.12 ? 18 : 0; x.fillStyle = `rgb(${178 + v - tint},${174 + v - tint},${166 + v})`; x.fillRect(px + 1.5, y + 1.5, bw - 3, bh - 3);
      hx.fillStyle = '#d0d0d0'; hx.fillRect(px + 1.5, y + 1.5, bw - 3, bh - 3); } }
    const img = x.getImageData(0, 0, S, S), dd = img.data; for (let i = 0; i < S * S; i++) { const n = (rand() - 0.5) * 18; dd[i * 4] += n; dd[i * 4 + 1] += n; dd[i * 4 + 2] += n; } x.putImageData(img, 0, 0);
    TEX.paver = tex(c, { tile: 2.0 }); TEX.paverN = tex(heightToNormal(h, 1.5), { srgb: false, tile: 2.0 }); }
  // 广场花岗岩大板（0.6×0.6）
  t = stonePanels({ base: [176, 172, 164], vary: 10, pw: 0.6, ph: 0.6, tileM: 2.4, joint: 'rgba(96,92,86,0.9)', jw: 2 });
  TEX.granite = t.map; TEX.graniteN = t.normal;
  // 平屋面（浅灰卷材/细石）
  { const c = cnv(256); noiseFill(c, [150, 150, 146], 26); const x = c.getContext('2d'); x.strokeStyle = 'rgba(90,90,88,0.5)'; x.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke(); } TEX.roof = tex(c, { tile: 4 }); }
  // 玻璃幕墙（竖向/横向框格）：1 块 = 1.5 × 1.8 m
  { const S = 256, c = cnv(S), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#6f9fae'); g.addColorStop(0.5, '#4f7f92'); g.addColorStop(1, '#3d6a7c'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(255,255,255,${rr(0.02, 0.07)})`; x.fillRect(rr(0, S), 0, rr(4, 30), S); }
    x.fillStyle = '#d8d9d6'; x.fillRect(0, 0, S, 6); x.fillRect(0, 0, 6, S);
    TEX.curtain = tex(c, { tile: 1.5, tileV: 1.8 }); }
  // 水面
  { const S = 256, c = cnv(S), h = cnv(S); noiseFill(c, [60, 110, 120], 10); noiseFill(h, [128, 128, 128], 60);
    const hx = h.getContext('2d'); hx.filter = 'blur(3px)'; hx.drawImage(h, 0, 0);
    TEX.water = tex(c, { tile: 4 }); TEX.waterN = tex(heightToNormal(h, 1.2), { srgb: false, tile: 3 }); }
  // 碑刻（墨色字迹）
  { const c = cnv(512, 256), x = c.getContext('2d'); x.fillStyle = '#1d1d1f'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = 'rgba(214,190,130,0.85)';
    for (let col = 0; col < 18; col++) for (let k = 0; k < 9; k++) { const cx = 490 - col * 27, cy = 18 + k * 26; for (let s = 0; s < 4; s++) x.fillRect(cx + rr(-8, 4), cy + rr(-8, 6), rr(2, 11), rr(1.5, 3)); }
    TEX.stele = new THREE.CanvasTexture(c); TEX.stele.colorSpace = THREE.SRGBColorSpace; }
  // 白墙字帖（艺术楼后花园）
  { const c = cnv(512, 256), x = c.getContext('2d'); x.fillStyle = '#efece4'; x.fillRect(0, 0, 512, 256);
    for (let p = 0; p < 4; p++) { const px = 16 + p * 124; x.fillStyle = '#f7f2e2'; x.fillRect(px, 20, 108, 216); x.strokeStyle = '#7a5a3a'; x.lineWidth = 3; x.strokeRect(px, 20, 108, 216);
      x.fillStyle = '#222'; for (let col = 0; col < 4; col++) for (let k = 0; k < 7; k++) { const cx = px + 86 - col * 22, cy = 36 + k * 28; for (let s = 0; s < 3; s++) x.fillRect(cx + rr(-6, 4), cy + rr(-6, 6), rr(2, 10), rr(1.5, 3)); } }
    TEX.callig = new THREE.CanvasTexture(c); TEX.callig.colorSpace = THREE.SRGBColorSpace; }
  // 校外住宅窗格（重绘：浅色涂料 + 窗 + 空调位）
  { const c = cnv(256, 232), x = c.getContext('2d'); x.fillStyle = '#c4c1b9'; x.fillRect(0, 0, 256, 232);
    const _sv = _seed; for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${rand() < .5 ? '90,86,78' : '235,232,224'},0.06)`; x.fillRect(rand() * 256, rand() * 232, rr(4, 30), rr(2, 8)); } _seed = _sv;
    { const g = x.createLinearGradient(0, 50, 0, 170); g.addColorStop(0, '#6b7c8a'); g.addColorStop(1, '#3f4a55'); x.fillStyle = g; } x.fillRect(30, 50, 90, 120); x.fillRect(150, 70, 70, 100);
    x.fillStyle = 'rgba(40,40,40,0.25)'; x.fillRect(30, 46, 90, 4); x.fillRect(150, 66, 70, 4); x.fillStyle = 'rgba(230,226,214,0.55)'; x.fillRect(74, 50, 3, 120); x.fillRect(184, 70, 3, 100);
    x.strokeStyle = '#eeeeea'; x.lineWidth = 5; x.strokeRect(30, 50, 90, 120); x.strokeRect(150, 70, 70, 100);
    x.fillStyle = '#c1beb6'; x.fillRect(0, 220, 256, 12); x.fillStyle = '#e9e8e2'; x.fillRect(150, 172, 70, 26);
    TEX.resi = tex(c, { tile: 3.3, tileV: 3.0 }); }
  // 校外住宅（暖色）
  { const c = cnv(256, 232), x = c.getContext('2d'); x.fillStyle = '#bfb09c'; x.fillRect(0, 0, 256, 232);
    const _sv = _seed; for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${rand() < .5 ? '90,80,66' : '236,226,208'},0.06)`; x.fillRect(rand() * 256, rand() * 232, rr(4, 30), rr(2, 8)); } _seed = _sv;
    { const g = x.createLinearGradient(0, 56, 0, 172); g.addColorStop(0, '#657480'); g.addColorStop(1, '#3b4650'); x.fillStyle = g; } x.fillRect(36, 56, 76, 116); x.fillRect(146, 56, 76, 116);
    x.fillStyle = 'rgba(40,36,30,0.25)'; x.fillRect(36, 52, 76, 4); x.fillRect(146, 52, 76, 4); x.fillStyle = 'rgba(236,228,214,0.55)'; x.fillRect(73, 56, 3, 116); x.fillRect(183, 56, 3, 116);
    x.strokeStyle = '#f0ebe2'; x.lineWidth = 5; x.strokeRect(36, 56, 76, 116); x.strokeRect(146, 56, 76, 116);
    x.fillStyle = '#b29b82'; x.fillRect(0, 220, 256, 12);
    TEX.resi2 = tex(c, { tile: 3.3, tileV: 3.0 }); }
  const _svV12 = _seed;
  // v12 校外街区地面（示意）：灰色硬地 + 小路网格 + 零星绿地/屋面色块；512px = 160 m
  { const S = 512, c = cnv(S), x = c.getContext('2d'); noiseFill(c, [122, 123, 118], 14);
    for (let i = 0; i < 46; i++) { const w = rr(26, 80), h = rr(22, 70), px = rand() * S, py = rand() * S, k = rand();
      x.fillStyle = k < 0.42 ? `rgba(${92 + rand() * 20 | 0},${116 + rand() * 18 | 0},${84 + rand() * 14 | 0},0.55)` : k < 0.75 ? 'rgba(160,158,150,0.5)' : 'rgba(112,112,108,0.45)';
      drawWrapped(x, S, px, py, Math.max(w, h), (X, Y) => x.fillRect(X - w / 2, Y - h / 2, w, h)); }
    x.strokeStyle = 'rgba(84,86,88,0.5)'; x.lineWidth = 6; for (const p of [64, 320]) { x.beginPath(); x.moveTo(0, p); x.lineTo(S, p); x.stroke(); x.beginPath(); x.moveTo(p + 60, 0); x.lineTo(p + 60, S); x.stroke(); }
    x.strokeStyle = 'rgba(96,98,98,0.28)'; x.lineWidth = 3; for (const p of [190, 450]) { x.beginPath(); x.moveTo(0, p); x.lineTo(S, p); x.stroke(); x.beginPath(); x.moveTo(p - 40, 0); x.lineTo(p - 40, S); x.stroke(); }
    TEX.cityGround = tex(c); TEX.cityGround.repeat.set(2600 / 160, 2600 / 160); TEX.cityGround.center.set(0.5, 0.5); TEX.cityGround.rotation = 0.31; }   // 校外大地面 UV 为 0–1
  // v12 住宅夜间亮窗：8×8 个立面单元（与 TEX.resi 的窗位对齐），约 30% 的窗亮灯
  { const c = cnv(512, 464), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 464); const u = 64, v = 58, k = 0.25;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) for (const [wx, wy, ww, wh] of [[33, 53, 80, 116], [148, 60, 72, 110]]) { if (rand() > 0.3) continue;
      x.fillStyle = rand() < 0.75 ? `rgba(255,${196 + rand() * 30 | 0},${120 + rand() * 40 | 0},${rr(0.55, 1)})` : `rgba(200,225,255,${rr(0.5, 0.9)})`; x.fillRect(i * u + wx * k, j * v + wy * k, ww * k, wh * k); }
    TEX.resiLit = tex(c, { tile: 3.3 * 8, tileV: 3.0 * 8 }); }
  _seed = _svV12;
  // 铁艺栏杆（竖杆间距 0.15 m）：256px = 0.6 m 宽 × 1.55 m 高
  { const c = cnv(128, 256), x = c.getContext('2d'); x.clearRect(0, 0, 128, 256); x.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 14, 0, 4, 256);
    TEX.bars = tex(c, { srgb: true }); TEX.bars.repeat.set(1 / 0.6, 1); }
  // 常春藤/秋藤（叶片噪点，带透明）
  { const S = 256, c = cnv(S), x = c.getContext('2d'); x.clearRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { const px = rand() * S, py = rand() * S, r = rr(2, 5); const autumn = rand();
      x.fillStyle = autumn < 0.45 ? `rgb(${150 + rr(0, 60)},${40 + rr(0, 30)},${30})` : autumn < 0.75 ? `rgb(${190 + rr(0, 40)},${110 + rr(0, 50)},${40})` : `rgb(${60 + rr(0, 30)},${100 + rr(0, 40)},${40})`;
      drawWrapped(x, S, px, py, r, (a, b) => { x.beginPath(); x.ellipse(a, b, r, r * 0.7, rr(0, 3), 0, 7); x.fill(); }); }
    TEX.ivy = tex(c, { tile: 2.5 }); }
  // 窗玻璃图集（2×2 四种变体，单元 = 一樘窗）：浅青蓝玻璃 + 天空反光渐变 + 斜向高光 + 室内窗帘暗示（实拍 L013 L014 L017）
  // 实例化窗玻璃在着色器里按实例位置哈希选单元（04-materials glassAtlas）
  { const S = 512, H = S / 2, c = cnv(S), x = c.getContext('2d');
    for (let cell = 0; cell < 4; cell++) {
      const ox = (cell % 2) * H, oy = Math.floor(cell / 2) * H;
      x.save(); x.beginPath(); x.rect(ox, oy, H, H); x.clip();
      const g = x.createLinearGradient(0, oy, 0, oy + H);   // canvas 上方 = 窗上部（flipY）
      g.addColorStop(0, '#a6ccd6'); g.addColorStop(0.3, '#6f9cab'); g.addColorStop(0.65, '#4b7584'); g.addColorStop(1, '#3a5f6d');
      x.fillStyle = g; x.fillRect(ox, oy, H, H);
      // 室内暗部（下半部分透出室内）
      const gi = x.createLinearGradient(0, oy + H * 0.45, 0, oy + H); gi.addColorStop(0, 'rgba(40,52,58,0)'); gi.addColorStop(1, 'rgba(40,52,58,0.35)'); x.fillStyle = gi; x.fillRect(ox, oy, H, H);
      // 窗帘：每格（按三联分 3 段）随机拉开程度；白/米色竖褶
      for (let k = 0; k < 3; k++) {
        const sx = ox + H * k / 3, sw = H / 3, mode = (cell * 3 + k * 5) % 4;
        const cw = mode === 0 ? sw * 0.95 : mode === 1 ? sw * 0.45 : mode === 2 ? sw * 0.25 : 0;
        if (!cw) continue;
        const left = (k + cell) % 2 === 0, cx0 = left ? sx + 3 : sx + sw - cw - 3;
        const tint = cell === 3 && k === 1 ? [200, 214, 222] : [232, 234, 228];
        for (let f = 0; f < cw; f += 3) { const a = 0.5 + 0.25 * Math.sin(f * 0.9 + k); x.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${a.toFixed(2)})`; x.fillRect(cx0 + f, oy + H * 0.06, 2.2, H * 0.9); }
      }
      // 天空/对面楼的斜向反光
      for (let i = 0; i < 3; i++) { x.fillStyle = `rgba(255,255,255,${rr(0.06, 0.16).toFixed(2)})`; x.beginPath(); const bx = ox + rr(-40, H); x.moveTo(bx, oy); x.lineTo(bx + rr(20, 50), oy); x.lineTo(bx + rr(60, 110), oy + H); x.lineTo(bx + rr(30, 60), oy + H); x.fill(); }
      const gt = x.createLinearGradient(0, oy, 0, oy + H * 0.3); gt.addColorStop(0, 'rgba(235,248,252,0.35)'); gt.addColorStop(1, 'rgba(235,248,252,0)'); x.fillStyle = gt; x.fillRect(ox, oy, H, H * 0.3);
      x.restore();
    }
    TEX.winGlass = new THREE.CanvasTexture(c); TEX.winGlass.colorSpace = THREE.SRGBColorSpace; TEX.winGlass.anisotropy = MAX_ANISO; TEX.winGlass.wrapS = TEX.winGlass.wrapT = THREE.RepeatWrapping; }
  // 塔楼弧形幕墙层间栏板（浅青灰铝板，竖缝 1.2 m；实拍 L014）
  { const c = cnv(256, 64), x = c.getContext('2d'); noiseFill(c, [196, 214, 210], 5);
    const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.08)'); x.fillStyle = g; x.fillRect(0, 0, 256, 64);
    x.fillStyle = 'rgba(90,110,110,0.55)'; x.fillRect(0, 0, 2, 64); x.fillRect(128, 0, 2, 64); x.fillRect(0, 0, 256, 2); x.fillRect(0, 62, 256, 2);
    TEX.spandrel = tex(c, { tile: 2.4, tileV: 1 }); }
}
