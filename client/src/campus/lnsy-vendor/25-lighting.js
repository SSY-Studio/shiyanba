/* ============================ 天空、环境光、阳光与昼夜 ============================ */
const LIGHTS = {};
const SKY = {};
const GLOWS = [];
let _glowTex = null;
function glowTexture() {
  if (!_glowTex) {
    const c = cnv(128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,248,225,1)'); g.addColorStop(0.2, 'rgba(255,232,185,0.55)'); g.addColorStop(1, 'rgba(255,226,175,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  return _glowTex;
}
function glowSprite() {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false });
  const s = new THREE.Sprite(m); s.userData.fx = true; s.userData.glow = true; s.visible = false; GLOWS.push(s); return s;
}
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cloud: { value: 1 }, top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, haze: { value: new THREE.Color() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 haze; uniform float cloud; varying vec3 vDir;
      float hS(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nS(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hS(i), hS(i+vec2(1,0)), f.x), mix(hS(i+vec2(0,1)), hS(i+vec2(1,1)), f.x), f.y); }
      float fbmS(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * nS(p); p = p * 2.03 + 17.0; a *= 0.5; } return v; }
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, top, pow(clamp(h,0.0,1.0), 0.5)) : mix(horizon, bottom, clamp(-h*5.0,0.0,1.0));
        float s = max(dot(d, sunDir), 0.0);
        c += haze * pow(1.0 - abs(h), 6.0) * (0.35 + 0.65 * pow(s, 3.0));
        if (h > 0.02 && cloud > 0.01) {   // v12 高空薄云（程序噪声，仅白天）
          vec2 uv = d.xz / (h + 0.18) * 1.15; float n = fbmS(uv + vec2(3.1, 1.7));
          float cov = smoothstep(0.50, 0.78, n) * smoothstep(0.02, 0.22, h) * cloud;
          vec3 cc = mix(vec3(0.82, 0.85, 0.90), vec3(1.0, 0.98, 0.95), smoothstep(0.55, 0.9, n)) + sunCol * 0.10 * pow(s, 4.0);
          c = mix(c, cc, cov * 0.72);
        }
        c += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 40.0) * 0.25 + pow(s, 6.0) * 0.08);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
function buildEnvMaps() {
  // 用独立的天空场景生成 PMREM 环境贴图（昼 / 夜各一张）
  const pm = new THREE.PMREMGenerator(renderer);
  const mk = (t) => {
    const s = new THREE.Scene(), m = skyMaterial(); setSkyUniforms(m, t);
    s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m));
    const gr = new THREE.Mesh(new THREE.CircleGeometry(90, 32).rotateX(-Math.PI / 2).translate(0, -8, 0), new THREE.MeshBasicMaterial({ color: t ? 0x0a0c10 : 0x7d8572 }));
    s.add(gr);
    const rt = pm.fromScene(s, 0.02); return rt.texture;
  };
  SKY.envDay = mk(0); SKY.envNight = mk(1);
  pm.dispose();
  scene.environment = SKY.envDay;
}
const DAYN = {
  top: [new THREE.Color(0x3d7cc9), new THREE.Color(0x03060f)], horizon: [new THREE.Color(0xd5e2ec), new THREE.Color(0x141c2e)], bottom: [new THREE.Color(0xa7aa98), new THREE.Color(0x05070a)],
  haze: [new THREE.Color(0xf6dcb8), new THREE.Color(0x1a2236)],
  fog: [new THREE.Color(0xd3dde4), new THREE.Color(0x0d1320)],
  hemiSky: [new THREE.Color(0xdfe9f7), new THREE.Color(0x2c3c66)], hemiGround: [new THREE.Color(0x8a8670), new THREE.Color(0x0e1216)],
  sunCol: [new THREE.Color(0xffe3c0), new THREE.Color(0x9fb4e0)],
};
const _c = new THREE.Color();
function lerpC(pair, t) { return _c.copy(pair[0]).lerp(pair[1], t); }
function setSkyUniforms(m, t) {
  m.uniforms.top.value.copy(lerpC(DAYN.top, t)); m.uniforms.horizon.value.copy(lerpC(DAYN.horizon, t)); m.uniforms.bottom.value.copy(lerpC(DAYN.bottom, t));
  m.uniforms.haze.value.copy(lerpC(DAYN.haze, t)).multiplyScalar(0.35);
  const sd = (LIGHTS.sunDayDir || new THREE.Vector3(-0.42, 0.55, 0.72)).clone().lerp(new THREE.Vector3(-0.5, 0.7, 0.5), t).normalize();
  m.uniforms.sunDir.value.copy(sd); m.uniforms.cloud.value = Math.max(0, 1 - t * 1.5);
  m.uniforms.sunCol.value.setRGB(1, 0.86, 0.66).multiplyScalar(Math.max(0, 1 - t * 1.6));
}
function buildSkyAndLights() {
  LIGHTS.sunDayDir = new THREE.Vector3(-0.42, 0.55, 0.72).normalize();      // 西南方向、高度角约 33°：暖色午后阳光
  SKY.mat = skyMaterial();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), SKY.mat); dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.noAO = true;
  scene.add(dome); SKY.dome = dome;
  buildEnvMaps();
  // 星点 + 月亮
  const sp = [];
  for (let i = 0; i < 1600; i++) { const u = rand(), v = rand() * 0.95 + 0.04, th = u * Math.PI * 2, ph = Math.acos(v); sp.push(Math.sin(ph) * Math.cos(th) * 2800, Math.cos(ph) * 2800, Math.sin(ph) * Math.sin(th) * 2800); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  SKY.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  SKY.stars.visible = false; scene.add(SKY.stars);
  const mc = cnv(128), mx = mc.getContext('2d'), mg = mx.createRadialGradient(64, 64, 0, 64, 64, 64);
  mg.addColorStop(0, 'rgba(240,244,255,1)'); mg.addColorStop(0.32, 'rgba(225,232,250,1)'); mg.addColorStop(0.38, 'rgba(180,200,240,0.25)'); mg.addColorStop(1, 'rgba(150,170,220,0)');
  mx.fillStyle = mg; mx.fillRect(0, 0, 128, 128);
  SKY.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), transparent: true, opacity: 0, fog: false, depthWrite: false }));
  SKY.moon.position.set(-900, 1200, 1400); SKY.moon.scale.setScalar(220); SKY.moon.visible = false; scene.add(SKY.moon);

  LIGHTS.hemi = new THREE.HemisphereLight(0xdfe9f7, 0x8a8670, 0.55); scene.add(LIGHTS.hemi);
  const sun = new THREE.DirectionalLight(0xffe3c0, 3.2);
  sun.castShadow = true;
  const S = CONFIG.shadowMapSize.high; sun.shadow.mapSize.set(S, S);
  const sc = sun.shadow.camera; sc.left = -265; sc.right = 265; sc.top = 265; sc.bottom = -265; sc.near = 50; sc.far = 1400;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.5;
  sun.target.position.set(-28, 0, -168); scene.add(sun, sun.target);
  LIGHTS.sun = sun;
  // 投光灯（相邻两杆合并为 1 盏聚光灯以控制开销）
  LIGHTS.flood = [];
  for (let i = 0; i < FLOOD.length; i += 2) {
    const a = FLOOD[i], b = FLOOD[Math.min(i + 1, FLOOD.length - 1)];
    const l = new THREE.SpotLight(0xfff1d6, 0, 140, 0.72, 0.6, 1.3);
    l.position.copy(a.pos).add(b.pos).multiplyScalar(0.5); l.target.position.copy(a.target).add(b.target).multiplyScalar(0.5);
    scene.add(l, l.target); LIGHTS.flood.push(l);
  }
  // 立面/雕塑射灯
  LIGHTS.spots = [];
  for (const s of NIGHT_SPOTS) { const l = new THREE.SpotLight(s.color, 0, s.dist, s.angle, 0.6, 1.4); l.userData.max = s.intensity; l.position.set(...s.pos); l.target.position.set(...s.target); scene.add(l, l.target); LIGHTS.spots.push(l); }
  for (const p of SCULPT_SPOTS.slice(0, 3)) { const l = new THREE.SpotLight(0xffd9a6, 0, 22, 0.55, 0.7, 1.5); l.userData.max = 35; l.position.set(p[0] + 4, 0.4, p[2] + 4); l.target.position.set(p[0], p[1], p[2]); scene.add(l, l.target); LIGHTS.spots.push(l); }
  // 室内灯（器材室、科技楼中庭）
  LIGHTS.interior = INTERIOR_LIGHTS.map(p => { const l = new THREE.PointLight(0xfff0dc, 0, 30, 2); l.position.copy(p); scene.add(l); return l; });
  // 路灯/壁灯光晕（单个 Points，按顶点尺寸）
  {
    const pos = [], size = []; for (const [x, y, z, s] of GLOW_PTS) { pos.push(x, y, z); size.push(s); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: glowTexture() }, opacity: { value: 0 }, scale: { value: 600 } },
      vertexShader: `attribute float size; uniform float scale; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float opacity; void main(){ vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(c.rgb * c.a * opacity, c.a * opacity); }` });
    SKY.glowPts = new THREE.Points(g, m); SKY.glowPts.visible = false; SKY.glowPts.frustumCulled = false; scene.add(SKY.glowPts);
  }
  for (const s of GLOWS) if (!s.parent) scene.add(s);
  applyNight(0);
}
function applyNight(t) {
  STATE.night = t;
  setSkyUniforms(SKY.mat, t);
  const sd = LIGHTS.sunDayDir.clone().lerp(new THREE.Vector3(-0.5, 0.7, 0.5).normalize(), t).normalize();
  LIGHTS.sun.position.copy(LIGHTS.sun.target.position).addScaledVector(sd, 700);
  scene.fog.color.copy(lerpC(DAYN.fog, t));
  LIGHTS.hemi.color.copy(lerpC(DAYN.hemiSky, t)); LIGHTS.hemi.groundColor.copy(lerpC(DAYN.hemiGround, t));
  LIGHTS.hemi.intensity = lerp(0.6, 0.95, t);   // v5：夜间环境光略提，近景不出现大片死黑
  LIGHTS.sun.color.copy(lerpC(DAYN.sunCol, t)); LIGHTS.sun.intensity = lerp(3.2, 0.62, t);
  scene.environment = t > 0.5 ? SKY.envNight : SKY.envDay;
  SKY.stars.material.opacity = Math.max(0, t * 1.3 - 0.3); SKY.stars.visible = t > 0.25;
  SKY.moon.material.opacity = t; SKY.moon.visible = t > 0.05;
  const on = THREE.MathUtils.smoothstep(t, 0.25, 0.9);
  for (const l of LIGHTS.flood) { l.intensity = on * 520; }
  for (const l of LIGHTS.spots) l.intensity = on * l.userData.max * 4;
  for (const l of LIGHTS.interior) l.intensity = lerp(3, 32, on);
  for (const e of NIGHT_EMISSIVE) e.mat.emissiveIntensity = lerp(e.day, e.night, on);
  for (const g of GLOWS) { g.material.opacity = on * 0.9; g.visible = on > 0.01; }
  if (SKY.glowPts) { SKY.glowPts.material.uniforms.opacity.value = on; SKY.glowPts.visible = on > 0.01; }
  if (POOL_MAT.m) { POOL_MAT.m.opacity = on; POOL_MAT.mesh.visible = on > 0.01; }
  if (typeof G_WATER_REFL !== 'undefined' && G_WATER_REFL.obj) { const u = G_WATER_REFL.obj.material.uniforms; u.color.value.setRGB(lerp(0.62, 1.15, on), lerp(0.69, 1.1, on), lerp(0.67, 1.0, on)); u.opacity.value = lerp(0.62, 0.8, on); }
  renderer.toneMappingExposure = lerp(1.0, 1.25, t);
  syncAllOv();
  markShadowDirty();
}
let nightAnim = null;
function setNight(on) { nightAnim = { from: STATE.night, to: on ? 1 : 0, t0: performance.now(), dur: 1000 }; }
function updateNight() {
  if (!nightAnim) return;
  const k = Math.min(1, (performance.now() - nightAnim.t0) / nightAnim.dur), e = k * k * (3 - 2 * k);
  applyNight(lerp(nightAnim.from, nightAnim.to, e));
  if (k >= 1) nightAnim = null;
}
