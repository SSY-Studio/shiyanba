import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const sun = {
  day: new THREE.Vector3(-0.34, 0.52, -0.78).normalize(),
  dusk: new THREE.Vector3(-0.38, 0.34, -0.86).normalize(),
  night: new THREE.Vector3(0.45, 0.51, -0.9).normalize(),
};

function plate(id, skyHorizon, skyTop, buildings, roofsTrim, midground, trees, courtJ,
  courtL, turf, track, outerGround, windowDark, windowLit, hemi, direct) {
  const night = id === 'night';
  return {
    id, skyHorizon, skyTop, sunDir: sun[id], sunColor: night ? 0xfbf0d9 : 0xffd34d,
    windowDark, windowLit, hemi, direct,
    colors: {
      buildings, roofsTrim, midground, trees, courtJ, courtL, track, turf, outerGround,
      midgroundAlt: night ? 0xa4b2da : 0xffebca,
      dome: night ? 0x3576c8 : 0x338dd8, stanchions: night ? 0x457a89 : 0x1c5157,
      courtKeys: night ? 0x498abc : 0x13526e, floodLens: night ? 0xffefb4 : 0xfff4d8,
    },
  };
}

export const RISO_PLATES = {
  day: plate('day', 0xffc928, 0xff9d1c, 0x233b7a, 0x152554, 0xe8a855, 0xf3ae48,
    0x2fad84, 0x354c73, 0x239a78, 0xe65339, 0x327b68, 0x112450, 0xffd34d, 2.35, 2),
  dusk: plate('dusk', 0xf2452b, 0xc21f2c, 0x1c2f86, 0x111c54, 0xff9a5a, 0xff974a,
    0x239a78, 0x284369, 0x239a78, 0xd64b33, 0x216858, 0x0e1848, 0xffd34d, 2.25, 1.85),
  night: plate('night', 0x122a7c, 0x0b1748, 0x121c4a, 0x0b1234, 0x34517a, 0x476397,
    0x187c72, 0x243357, 0x197363, 0xac3544, 0x153454, 0x0a102c, 0xffd34d, 2, 1.8),
};

export const CLEAN_PLATES = {
  day: plate('day', 0xd8f3ff, 0x3897e8, 0xf6dcc0, 0x62677b, 0xe9c7a5, 0x65af61,
    0x38b586, 0x596577, 0x55ae61, 0xe4654e, 0x87b071, 0x416586, 0xabdbed, 2.2, 2.4),
  dusk: plate('dusk', 0xffba65, 0x717cb6, 0xe5b58c, 0x574f61, 0xf7b17a, 0x90a553,
    0x2a9578, 0x505975, 0x56965e, 0xc95d44, 0x697b58, 0x384969, 0xffd583, 2, 2),
  night: plate('night', 0x345684, 0x09142f, 0x61769b, 0x2d3b58, 0x687997, 0x2b635c,
    0x207c72, 0x334566, 0x26695b, 0x984341, 0x264655, 0x182645, 0xffd287, 1.8, 1.6),
};

export function createToonGradientMap() {
  const map = new THREE.DataTexture(new Uint8Array([
    71, 71, 71, 255, 158, 158, 158, 255, 255, 255, 255, 255,
  ]), 3, 1);
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}

// Keep foreshortened lane markings continuous without multisampling the entire
// render target. UVs encode half the painted width in the ground plane.
export function stabilizeChalk(material) {
  const size = { value: new THREE.Vector2() };
  material.onBeforeRender = renderer => renderer.getDrawingBufferSize(size.value);
  material.onBeforeCompile = shader => {
    shader.uniforms.uSize = size;
    shader.vertexShader = 'uniform vec2 uSize;\nvarying float vCoverage;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        vec3 toEye = cameraPosition - position;
        float depth = max(0., -(modelViewMatrix * vec4(position, 1.)).z);
        float pixel = 2. * depth / (uSize.y * projectionMatrix[1][1]);
        float width = max(length(uv), 0.001);
        vec2 axis = uv / width;
        float slope = dot(toEye.xz, axis) / max(1., abs(toEye.y));
        float halfPixel = 0.55 * pixel * sqrt(1. + slope * slope);
        float radius = clamp(halfPixel, width, 0.22);
        vec3 transformed = position;
        transformed.xz += axis * (radius - width);
        vCoverage = min(1., width / max(halfPixel, 0.001));
      `);
    shader.fragmentShader = 'varying float vCoverage;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', 'outgoingLight *= 0.33 + 0.67 * vCoverage;\n#include <opaque_fragment>');
  };
}

// Only the midground program contains the diagonal screen. Its density follows
// the surface orientation, leaving the players and chalk unaffected.
export function createMidgroundMaterial(gradientMap) {
  const mat = new THREE.MeshToonMaterial({ gradientMap });
  const print = mat.userData.print = { value: true };
  mat.onBeforeCompile = shader => {
    shader.uniforms.uPrint = print;
    shader.fragmentShader = 'uniform bool uPrint;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      if (uPrint) {
        vec2 p = gl_FragCoord.xy;
        vec2 cell = fract(vec2(p.x + p.y, p.y - p.x) / 7.0) - 0.5;
        float facing = dot(normal, normalize(vec3(-0.5, 0.8, 0.35)));
        float radius = 0.32 - 0.13 * facing;
        float ink = 1.0 - smoothstep(radius - 0.08, radius + 0.08, length(cell));
        outgoingLight = mix(diffuseColor.rgb, vec3(0.005, 0.009, 0.042), ink * 0.94);
      }
      #include <opaque_fragment>`);
  };
  return mat;
}

function getPlate(mode, enabled) {
  const set = enabled ? RISO_PLATES : CLEAN_PLATES;
  return set[mode] || set.dusk;
}

export function applyCampusPalette(materials, windows, lights, mode, enabled) {
  const p = getPlate(mode, enabled);
  for (const [name, color] of Object.entries(p.colors)) {
    const mat = materials[name];
    mat.color.setHex(color);
    if (mat.userData.print) mat.userData.print.value = enabled;
  }
  // A fixed sequence preserves the identity of each lit room across switches.
  const lit = new THREE.Color(p.windowLit), dark = new THREE.Color(p.windowDark);
  let seed = 917;
  for (let i = 0; i < windows.count; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    windows.setColorAt(i, seed / 4294967296 < 0.42 ? lit : dark);
  }
  windows.instanceColor.needsUpdate = true;
  const { hemi, sun } = lights;
  hemi.color.setHex(p.id === 'night' ? 0xccddff : 0xfff5ea);
  hemi.groundColor.setHex(enabled ? 0xabb3e5 : 0xb3afab);
  hemi.intensity = p.hemi;
  sun.intensity = p.direct;
  sun.color.setHex(p.id === 'dusk' ? 0xffd7b7 : 0xfff9ee);
  sun.position.copy(p.sunDir).multiplyScalar(100);
}

export function createRisographSkyDome(plateMode = 'dusk') {
  const uniforms = {
    uHorizon: { value: new THREE.Color() }, uTop: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() },
    uPrint: { value: true }, uNight: { value: false },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uHorizon, uTop, uSunColor, uSunDir;
      uniform bool uPrint, uNight;
      void main() {
        vec3 dir = normalize(vDir);
        float y = smoothstep(-0.06, 0.83, dir.y);
        vec3 col = mix(uHorizon, uTop, y);
        float d = distance(dir, uSunDir);
        if (uPrint) {
          vec2 grid = gl_FragCoord.xy / 7.0;
          float dotDist = min(length(fract(grid) - 0.5), length(fract(grid + 0.5) - 0.5));
          float r = mix(0.09, 0.22, y);
          col *= 0.76 + 0.24 * smoothstep(r - 0.055, r + 0.055, dotDist);
          vec3 tangent = normalize(cross(uSunDir, vec3(0., 1., 0.)));
          float a = atan(dot(dir, tangent), dot(dir, cross(tangent, uSunDir)));
          float rays = step(0.2, sin(a * 28.)) * (1. - smoothstep(0.1, 1.4, d));
          col = mix(col, uSunColor, rays * 0.06);
        } else {
          col = mix(col, uSunColor, 0.34 * exp(-7.0 * d));
        }
        float radius = uNight ? 0.055 : 0.084;
        col = mix(col, uSunColor, 1.0 - smoothstep(radius, radius + 0.002, d));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  mesh.name = 'skyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  function setPlate(mode, enabled = true) {
    const p = getPlate(mode, enabled);
    uniforms.uPrint.value = enabled;
    uniforms.uNight.value = p.id === 'night';
    uniforms.uHorizon.value.setHex(p.skyHorizon);
    uniforms.uTop.value.setHex(p.skyTop);
    uniforms.uSunDir.value.copy(p.sunDir);
    uniforms.uSunColor.value.setHex(p.sunColor);
  }
  setPlate(plateMode);
  return {
    mesh, material, uniforms, setPlate,
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

export const RisographPostShader = {
  uniforms: {
    tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 }, uFlash: { value: false },
    uInkMode: { value: 0 }, uInkTone: { value: new THREE.Color(0xfbf0d9) }, uChromatic: { value: 0 },
    uInk: { value: new THREE.Color(0x0d1430) }, uPaper: { value: new THREE.Color(0xfbf0d9) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform vec3 uInk, uPaper, uInkTone;
    uniform float uTime, uInkMode, uChromatic;
    uniform bool uFlash;
    const vec3 luma = vec3(0.2126, 0.7152, 0.0722);
    float noiseAt(vec2 p) {
      vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    vec3 readInk(vec2 p) {
      vec3 c = texture2D(tDiffuse, p).rgb;
      float y = dot(c, luma);
      return vec3(y, 0.53 * (c.rb - y));
    }
    void main() {
      vec2 px = gl_FragCoord.xy;
      float tick = floor(uTime * 6.0);
      vec2 cell = floor(px / 6.0) + tick;
      vec2 jitter = vec2(noiseAt(cell), noiseAt(cell.yx + 9.7)) - 0.5;
      vec2 p = vUv + jitter * uTexel * 0.84;
      vec2 x = vec2(uTexel.x, 0.), y = vec2(0., uTexel.y);
      vec3 a = readInk(p - x + y), b = readInk(p + y), c = readInk(p + x + y);
      vec3 d = readInk(p - x), f = readInk(p + x);
      vec3 g = readInk(p - x - y), h = readInk(p - y), i = readInk(p + x - y);
      vec3 gx = c + 2. * f + i - a - 2. * d - g;
      vec3 gy = a + 2. * b + c - g - 2. * h - i;
      float edge = smoothstep(0.36, 1.75, sqrt(dot(gx,gx) + dot(gy,gy)));
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      vec3 offset = texture2D(tDiffuse, vUv + uTexel * vec2(1.6, -1.2) * (1.0 + uChromatic * 4.5)).rgb;
      col = mix(col, offset, vec3(0.34, 0.13, 0.22));
      // Retain a bright core on chalk and net threads narrower than two pixels.
      float highlight = smoothstep(0.34, 0.83, dot(col, luma));
      col = mix(col, uInk, edge * (0.79 - highlight * 0.55));
      float linen = noiseAt(px) + 0.3 * noiseAt(floor(px * vec2(0.19, 1.0)))
        + 0.3 * noiseAt(floor(px * vec2(1.0, 0.19))) - 0.8;
      col += linen * (col * 0.048 + 0.005) * vec3(1.0, 0.91, 0.75);
      if (uInkMode > 0.5) {
        float t = step(0.42, dot(col, luma));
        col = mix(uInk, uInkTone, uInkMode > 1.5 ? 1.0 - t : t);
      }
      if (uFlash) col = dot(col, luma) < 0.23 ? uPaper : uInk;
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
};

export class RisographPipeline {
  constructor({ renderer, scene, camera, arena, plateMode = 'dusk', enabled = true }) {
    this.renderer = renderer;
    this.scene = scene;
    this.arena = arena;
    this.plateMode = RISO_PLATES[plateMode] ? plateMode : 'dusk';
    this.originalFog = scene.fog;
    this.originalTone = renderer.toneMapping;
    this.originalRatio = renderer.getPixelRatio();
    this.fog = scene.fog = new THREE.Fog(0xffffff, 95, 510);
    this.skyDome = createRisographSkyDome(this.plateMode);
    scene.add(this.skyDome.mesh);
    this.time = 0;
    this.flash = 0;
    this.ratio = Math.min(1.5, this.originalRatio);
    if (this.originalRatio !== this.ratio) renderer.setPixelRatio(this.ratio);
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false,
    });
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new RenderPass(scene, camera);
    this.post = new ShaderPass(RisographPostShader);
    this.post.material.depthWrite = this.post.material.depthTest = false;
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.post);
    this.setCamera(camera);
    this.setEnabled(enabled);
    const size = renderer.getSize(new THREE.Vector2());
    this.resize(size.x, size.y);
  }

  resize(w, h, scale = 1) {
    const width = Math.max(1, Math.floor(w)), height = Math.max(1, Math.floor(h));
    const ratio = this.ratio * scale;
    this.renderer.setDrawingBufferSize(width, height, ratio);
    const x = Math.max(1, Math.floor(width * ratio)), y = Math.max(1, Math.floor(height * ratio));
    // EffectComposer retains its original pixel ratio across buffer resizes.
    this.composer.setSize(x / this.ratio, y / this.ratio);
    this.post.uniforms.uTexel.value.set(1 / x, 1 / y);
  }

  setPlateMode(mode) {
    if (!RISO_PLATES[mode]) return;
    this.plateMode = mode;
    const p = getPlate(mode, this.enabled);
    this.fog.color.setHex(p.skyHorizon);
    this.fog.near = this.enabled ? 110 : 85;
    this.fog.far = this.enabled ? 560 : 475;
    this.skyDome.setPlate(mode, this.enabled);
    this.arena.applyPalette(mode, this.enabled);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    this.renderer.toneMapping = this.enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.clear();
    this.setPlateMode(this.plateMode);
  }

  setCinemaPost({ inkMode = 0, inkTone = 0xfbf0d9, chromatic = 0 } = {}) {
    const u = this.post.uniforms;
    u.uInkMode.value = inkMode;
    u.uInkTone.value.set(inkTone);
    u.uChromatic.value = THREE.MathUtils.clamp(chromatic, 0, 1.5);
  }

  clear() {
    this.flash = 0;
    this.post.uniforms.uFlash.value = false;
    this.setCinemaPost();
  }

  setCamera(camera) {
    this.camera = this.renderPass.camera = camera;
  }

  triggerImpactFlash(dur = 0.033) {
    if (this.enabled) this.flash = Math.max(0, dur);
  }

  render(dt = 0, elapsed = this.time + dt) {
    this.time = elapsed;
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.post.uniforms.uTime.value = elapsed;
    this.post.uniforms.uFlash.value = this.flash > 0;
    this.flash = Math.max(0, this.flash - dt);
    this.composer.render(dt);
  }

  dispose() {
    this.skyDome.dispose();
    this.post.dispose();
    this.renderPass.dispose();
    this.composer.dispose();
    if (this.scene.fog === this.fog) this.scene.fog = this.originalFog;
    this.renderer.toneMapping = this.originalTone;
    if (this.ratio !== this.originalRatio) this.renderer.setPixelRatio(this.originalRatio);
  }
}
