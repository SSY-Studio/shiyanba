/* ============================ 渲染核心 ============================ */
const canvasHost = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;   // 静态场景：按需更新阴影
renderer.shadowMap.needsUpdate = true;
canvasHost.appendChild(renderer.domElement);
const MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdfe4e6, 450, 1900);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 4000);
camera.position.set(260, 330, 260);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.9;     // 允许仰视（中庭穹顶、塔楼）；地面以下由 constrainCamera 限制
controls.minDistance = 0.6;
controls.maxDistance = 1300;
controls.target.set(-30, 0, -170);
controls.screenSpacePanning = true;
controls.update();

const modelRoot = new THREE.Group();
modelRoot.name = 'modelRoot';
scene.add(modelRoot);

function markShadowDirty() { renderer.shadowMap.needsUpdate = true; }

/* —— 后处理：GTAO 环境光遮蔽（高画质）—— */
const QUALITY = { level: 'high', composer: null, gtao: null };
function setupComposer() {
  const w = window.innerWidth, h = window.innerHeight, pr = renderer.getPixelRatio();
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, w, h, {}, { radius: 2.2, distanceExponent: 1.6, thickness: 4.0, scale: 1.15, samples: 12, distanceFallOff: 0.6, screenSpaceRadius: false });
  gtao.blendIntensity = 0.85;
  // 法线/深度预渲染时隐藏精灵、线、网片等（避免网面被当成实体产生遮蔽）
  gtao.overrideVisibility = function () {
    const cache = this._visibilityCache;
    this.scene.traverse(o => { cache.set(o, o.visible); if (o.isPoints || o.isLine || o.isSprite || o.userData.noAO) o.visible = false; });
  };
  // AO 以半分辨率计算以控制开销
  const _ss = gtao.setSize.bind(gtao);
  gtao.setSize = (W, H) => _ss(Math.max(1, Math.round(W * 0.5)), Math.max(1, Math.round(H * 0.5)));
  gtao.setSize(w * pr, h * pr);
  composer.addPass(gtao);
  composer.addPass(new OutputPass());
  QUALITY.composer = composer; QUALITY.gtao = gtao;
}
function setQuality(level) {
  QUALITY.level = level;
  const sz = CONFIG.shadowMapSize[level] || 2048;
  if (LIGHTS.sun && LIGHTS.sun.shadow.mapSize.x !== sz) {
    LIGHTS.sun.shadow.mapSize.set(sz, sz);
    if (LIGHTS.sun.shadow.map) { LIGHTS.sun.shadow.map.dispose(); LIGHTS.sun.shadow.map = null; }
  }
  renderer.setPixelRatio(level === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (QUALITY.composer) { QUALITY.composer.setPixelRatio(renderer.getPixelRatio()); QUALITY.composer.setSize(window.innerWidth, window.innerHeight); }
  markShadowDirty();
}
const _rv = new THREE.Vector3();
function renderFrame() {
  // 平面反射：仅“高”画质、全局不透明、且相机在 160 m 内时启用
  if (typeof REFLECTORS !== 'undefined') for (const r of REFLECTORS) { const wp = r.getWorldPosition(_rv); r.visible = QUALITY.level === 'high' && STATE.globalOpacity > 0.99 && camera.position.distanceTo(wp) < 160; }
  if (QUALITY.level === 'high' && QUALITY.composer) QUALITY.composer.render();
  else renderer.render(scene, camera);
}

/* 确定性随机数 */
let _seed = 20241110;
function rand() {
  _seed |= 0; _seed = (_seed + 0x6D2B79F5) | 0;
  let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (a, b) => a + (b - a) * rand();
const lerp = (a, b, t) => a + (b - a) * t;
// 实景核对补充轮廓（地图未画、由 Esri 卫星图 z19 量取，世界坐标 m）：并入 MAP.polys 供建筑/场地复用
for (const [k, p] of Object.entries(CONFIG.extraPolys || {})) MAP.polys[k] = p;
const WP = (k) => MAP.polys[k];                         // 世界坐标多边形
const MW = (mx, my) => mapToWorld(mx, my);              // 地图点 → 世界 [x,z]
