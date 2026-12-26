// ============================================================================
// COURT BOSS // 4-Plate Risograph 3D Cel-Shading & Screenprint Post-Processor
// Implements comic-poster-ui Section 1:
//   Plate 1 (Far Sky)         -> Halftone Ben-Day Sky Dome + Sun/Moon + Rays
//   Plate 2 (Far Buildings)   -> Flat Deep Indigo Cel + Lit Chalk-Yellow Windows
//   Plate 3 (Midground Props) -> Warm Contrast Base + 45deg Dark-Ink Halftone Dots
//   Plate 4 (Playable Ground) -> Flat Two-Tone Cel Court/Turf + #fbf0d9 Lines
//   Post-Process              -> Sobel #0d1430 Ink Outlines + 6fps Line Boil +
//                                (1.6px,-1.2px) Misregistration + Linen Grain +
//                                2-Tone Impact Frame Flash
// Reversible: setEnabled(false) restores the authentic realistic LNSY campus!
// ============================================================================

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const RISO_PLATES = {
  dusk: {
    id: 'dusk',
    skyTop: 0xc21f2c,
    skyHorizon: 0xf2452b,
    skyBottom: 0x8f1a2c,
    skyDotColor: 0x7a1024,
    sunColor: 0xffd34d,
    sunRimColor: 0xfbf0d9,
    sunDir: new THREE.Vector3(-0.38, 0.34, -0.86).normalize(),
    sunRadius: 0.088,
    starAmount: 0.0,
    rayStrength: 0.16,
    fogColor: 0xd9382c,
    fogNear: 260,
    fogFar: 980,
    // Plate 2: Buildings
    bldWall: 0x1c2f86,
    bldWallAlt: 0x243996,
    bldRoof: 0x111c54,
    bldWindowDark: 0x0e1848,
    bldWindowLit: 0xffd34d,
    bldDome: 0x2a52b8,
    // Plate 3: Midground Props
    midBase: 0xff9a5a,
    midAlt: 0xf07d42,
    midDark: 0xd65e32,
    midDotInk: 0x131d4a,
    midFoliage: 0xff9a5a,
    // Plate 4: Playable Ground
    courtGreenA: 0x239a78,
    courtGreenB: 0x0f6a62,
    courtAsphaltA: 0x284369,
    courtAsphaltB: 0x1d3150,
    turfA: 0x239a78,
    turfB: 0x0f6a62,
    trackColor: 0xd64b33,
    lawnColor: 0x1b6d5b,
    roadColor: 0x263159,
    paperLine: 0xfbf0d9,
    rimColor: 0xf2452b,
    stanchionColor: 0x16414f,
    // Lighting
    hemiSky: 0xffe4c4,
    hemiGround: 0x3b2859,
    hemiIntensity: 1.25,
    sunLightColor: 0xfff0d4,
    sunLightIntensity: 1.45,
    outlineStrength: 0.92,
    inkColor: 0x0d1430,
    paperColor: 0xfbf0d9,
  },
  day: {
    id: 'day',
    skyTop: 0xff9d1c,
    skyHorizon: 0xffc928,
    skyBottom: 0xe68917,
    skyDotColor: 0xd96e14,
    sunColor: 0xfff4d6,
    sunRimColor: 0xfbf0d9,
    sunDir: new THREE.Vector3(-0.34, 0.52, -0.78).normalize(),
    sunRadius: 0.082,
    starAmount: 0.0,
    rayStrength: 0.14,
    fogColor: 0xf5b832,
    fogNear: 300,
    fogFar: 1120,
    // Plate 2: Buildings
    bldWall: 0x233b7a,
    bldWallAlt: 0x2d488f,
    bldRoof: 0x152554,
    bldWindowDark: 0x12224d,
    bldWindowLit: 0xffd34d,
    bldDome: 0x2864b8,
    // Plate 3: Midground Props
    midBase: 0xe8a855,
    midAlt: 0xd98f3b,
    midDark: 0xc2772b,
    midDotInk: 0x14204a,
    midFoliage: 0xe8a855,
    // Plate 4: Playable Ground
    courtGreenA: 0x239a78,
    courtGreenB: 0x137763,
    courtAsphaltA: 0x304a73,
    courtAsphaltB: 0x23385c,
    turfA: 0x239a78,
    turfB: 0x137763,
    trackColor: 0xde5635,
    lawnColor: 0x257f61,
    roadColor: 0x36446b,
    paperLine: 0xfbf0d9,
    rimColor: 0xe2311f,
    stanchionColor: 0x174854,
    // Lighting
    hemiSky: 0xfff8e6,
    hemiGround: 0x3e4e73,
    hemiIntensity: 1.38,
    sunLightColor: 0xfff7e2,
    sunLightIntensity: 1.55,
    outlineStrength: 0.88,
    inkColor: 0x0d1430,
    paperColor: 0xfbf0d9,
  },
  night: {
    id: 'night',
    skyTop: 0x0b1748,
    skyHorizon: 0x122a7c,
    skyBottom: 0x081033,
    skyDotColor: 0x070e2e,
    sunColor: 0xfbf0d9,
    sunRimColor: 0xffd34d,
    sunDir: new THREE.Vector3(-0.35, 0.46, -0.82).normalize(),
    sunRadius: 0.068,
    starAmount: 0.85,
    rayStrength: 0.11,
    fogColor: 0x0e1d59,
    fogNear: 240,
    fogFar: 920,
    // Plate 2: Buildings
    bldWall: 0x121c4a,
    bldWallAlt: 0x182561,
    bldRoof: 0x0a1030,
    bldWindowDark: 0x090f2b,
    bldWindowLit: 0xffd34d,
    bldDome: 0x1e4494,
    // Plate 3: Midground Props
    midBase: 0x34517a,
    midAlt: 0x294269,
    midDark: 0x1f3354,
    midDotInk: 0x09102e,
    midFoliage: 0x34517a,
    // Plate 4: Playable Ground
    courtGreenA: 0x1b7e68,
    courtGreenB: 0x0f5852,
    courtAsphaltA: 0x22385e,
    courtAsphaltB: 0x172745,
    turfA: 0x1b7e68,
    turfB: 0x0f5852,
    trackColor: 0x8c3340,
    lawnColor: 0x14454f,
    roadColor: 0x172042,
    paperLine: 0xfbf0d9,
    rimColor: 0xf2452b,
    stanchionColor: 0x1b334f,
    // Lighting
    hemiSky: 0x9db4eb,
    hemiGround: 0x141d42,
    hemiIntensity: 1.18,
    sunLightColor: 0xffefc9,
    sunLightIntensity: 1.25,
    outlineStrength: 0.94,
    inkColor: 0x0d1430,
    paperColor: 0xfbf0d9,
  },
};

/**
 * Shared 3-band crisp cel-shading gradient map (NearestFilter, zero smooth blur).
 */
export function createToonGradientMap() {
  const data = new Uint8Array([
    158, 158, 158, 255,
    218, 218, 218, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hexCss(hex) {
  return '#' + (hex & 0xffffff).toString(16).padStart(6, '0');
}

/**
 * Procedural 45-degree diagonal dark-ink halftone dot screen texture for Midground Props.
 */
function createHalftoneScreenTexture(baseHex, inkHex, dotRadius = 3.2, spacing = 12) {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = hexCss(baseHex);
  ctx.fillRect(0, 0, S, S);

  // Subtle paper weave warmth
  ctx.fillStyle = 'rgba(251, 240, 217, 0.06)';
  for (let y = 0; y < S; y += 4) ctx.fillRect(0, y, S, 1);

  // 45-degree staggered halftone dot matrix
  ctx.fillStyle = hexCss(inkHex);
  ctx.globalAlpha = 0.42;
  const step = spacing;
  for (let row = -2; row <= S / step + 2; row++) {
    for (let col = -2; col <= S / step + 2; col++) {
      const x = col * step + (row % 2 === 0 ? 0 : step * 0.5);
      const y = row * (step * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1.0;

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.38, 0.38);
  t.needsUpdate = true;
  return t;
}

/**
 * Procedural Far Architecture indigo facade with crisp panel lines and randomly
 * lit flat chalk-yellow windows (for city backdrop & large walls).
 */
function createBuildingLitWindowsTexture(wallHex, winDarkHex, winLitHex, seedBase = 17, litRatio = 0.34) {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = hexCss(wallHex);
  ctx.fillRect(0, 0, S, S);

  // Architectural horizontal floor bands in deep navy ink
  ctx.fillStyle = 'rgba(13, 20, 48, 0.38)';
  const rows = 8;
  const cols = 8;
  const rh = S / rows;
  const cw = S / cols;
  for (let r = 0; r < rows; r++) {
    ctx.fillRect(0, r * rh, S, 3);
  }

  // Deterministic pseudo-random lit chalk-yellow window blocks
  let s = seedBase | 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = rnd() < litRatio;
      const wx = col * cw + 10;
      const wy = r * rh + 12;
      const ww = cw - 20;
      const wh = rh - 22;
      ctx.fillStyle = hexCss(lit ? winLitHex : winDarkHex);
      ctx.fillRect(wx, wy, ww, wh);
      // Crisp ink sill & mullion
      ctx.strokeStyle = '#0d1430';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(wx, wy, ww, wh);
      if (lit) {
        // Subtle chalk highlight strip inside lit window
        ctx.fillStyle = 'rgba(251, 240, 217, 0.38)';
        ctx.fillRect(wx + 3, wy + 3, ww - 6, 4);
      }
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.085, 0.085);
  t.needsUpdate = true;
  return t;
}

/**
 * Procedural campus building wall texture (flat indigo with subtle ink course lines
 * so the REAL 3D window meshes on LNSY buildings pop cleanly without clashing).
 */
function createCampusWallIndigoTexture(wallHex, inkHex) {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = hexCss(wallHex);
  ctx.fillRect(0, 0, S, S);

  // Subtle architectural stone-course silkscreen linework
  ctx.strokeStyle = hexCss(inkHex);
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 2;
  for (let y = 0; y < S; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y + 1);
    ctx.lineTo(S, y + 1);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.12;
  for (let x = 0; x < S; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x + 1, 0);
    ctx.lineTo(x + 1, S);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.28, 0.28);
  t.needsUpdate = true;
  return t;
}

/**
 * Procedural 2-tone striped cel court/turf texture (flat silkscreen bands, crisp).
 */
function createTwoToneStripeTexture(colorA, colorB, stripeScale = 0.14) {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = hexCss(colorA);
  ctx.fillRect(0, 0, S / 2, S);
  ctx.fillStyle = hexCss(colorB);
  ctx.fillRect(S / 2, 0, S / 2, S);

  // Micro screenprint ink grain along band edge
  ctx.fillStyle = 'rgba(13, 20, 48, 0.08)';
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % S;
    const y = (i * 137) % S;
    ctx.fillRect(x, y, 2, 2);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(stripeScale, stripeScale);
  t.needsUpdate = true;
  return t;
}

/**
 * Custom Risograph Halftone Sky Dome (Plate 1).
 * Saturated vertical gradient + Ben-Day halftone dots + flat sun/moon disk + faint rays.
 */
export function createRisographSkyDome(plateMode = 'dusk') {
  const p = RISO_PLATES[plateMode] || RISO_PLATES.dusk;
  const uniforms = {
    uTop: { value: new THREE.Color(p.skyTop) },
    uHorizon: { value: new THREE.Color(p.skyHorizon) },
    uBottom: { value: new THREE.Color(p.skyBottom) },
    uDotColor: { value: new THREE.Color(p.skyDotColor) },
    uSunColor: { value: new THREE.Color(p.sunColor) },
    uSunRimColor: { value: new THREE.Color(p.sunRimColor) },
    uSunDir: { value: p.sunDir.clone() },
    uSunRadius: { value: p.sunRadius },
    uStarAmount: { value: p.starAmount },
    uRayStrength: { value: p.rayStrength },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vec4 clipPos = projectionMatrix * mvPosition;
        gl_Position = clipPos.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      uniform vec3 uDotColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunRimColor;
      uniform vec3 uSunDir;
      uniform float uSunRadius;
      uniform float uStarAmount;
      uniform float uRayStrength;
      uniform float uTime;

      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;

        // 1. Saturated 2-stop gradient
        vec3 col = h >= 0.0
          ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.62))
          : mix(uHorizon, uBottom, clamp(-h * 4.5, 0.0, 1.0));

        // 2. Faint rotating radial sunburst rays anchored on sun/moon
        vec3 sDir = normalize(uSunDir);
        vec3 upRef = abs(sDir.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 sRight = normalize(cross(upRef, sDir));
        vec3 sUp = cross(sDir, sRight);

        float sunCos = dot(d, sDir);
        float sunAng = acos(clamp(sunCos, -1.0, 1.0));
        float px = dot(d, sRight);
        float py = dot(d, sUp);
        float rayAngle = atan(py, px) + uTime * 0.015;
        float rays = step(0.18, sin(rayAngle * 18.0));
        float rayFade = smoothstep(0.0, 0.09, h + 0.05) * smoothstep(1.35, 0.14, sunAng);
        col = mix(col, mix(col, uSunColor, 0.45), rays * rayFade * uRayStrength);

        // 3. Ben-Day halftone dots on rotated spherical grid
        float az = atan(d.x, d.z);
        vec2 skyUv = vec2(az * 24.0, asin(clamp(h, -1.0, 1.0)) * 36.0);
        mat2 rot45 = mat2(0.7071, -0.7071, 0.7071, 0.7071);
        vec2 cell = fract(rot45 * skyUv) - 0.5;
        float distDot = length(cell);
        float dotMask = smoothstep(0.32, 0.25, distDot);
        float dotBand = smoothstep(0.04, 0.72, clamp(h, 0.0, 1.0)) * 0.46;
        col = mix(col, uDotColor, dotMask * dotBand);

        // 4. Crisp comic night stars (Night plate only)
        if (uStarAmount > 0.05 && h > 0.08) {
          vec2 starGrid = floor(vec2(az * 46.0, h * 92.0));
          vec2 starFrac = fract(vec2(az * 46.0, h * 92.0)) - 0.5;
          float rnd = hash21(starGrid);
          if (rnd > 0.965) {
            float st = smoothstep(0.22, 0.08, length(starFrac));
            col = mix(col, uSunRimColor, st * uStarAmount * 0.85);
          }
        }

        // 5. Flat comic sun/moon disk + thin cream outer ring
        float disk = smoothstep(uSunRadius + 0.004, uSunRadius - 0.003, sunAng);
        float ring = smoothstep(uSunRadius + 0.018, uSunRadius + 0.012, sunAng)
                   * smoothstep(uSunRadius + 0.004, uSunRadius + 0.009, sunAng);
        col = mix(col, uSunRimColor, ring * 0.65);
        col = mix(col, uSunColor, disk);

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 20), material);
  mesh.name = 'RisographSkyDome';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    uniforms,
    setPlate(mode) {
      const pl = RISO_PLATES[mode] || RISO_PLATES.dusk;
      uniforms.uTop.value.setHex(pl.skyTop);
      uniforms.uHorizon.value.setHex(pl.skyHorizon);
      uniforms.uBottom.value.setHex(pl.skyBottom);
      uniforms.uDotColor.value.setHex(pl.skyDotColor);
      uniforms.uSunColor.value.setHex(pl.sunColor);
      uniforms.uSunRimColor.value.setHex(pl.sunRimColor);
      uniforms.uSunDir.value.copy(pl.sunDir);
      uniforms.uSunRadius.value = pl.sunRadius;
      uniforms.uStarAmount.value = pl.starAmount;
      uniforms.uRayStrength.value = pl.rayStrength;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      if (mesh.parent) mesh.parent.remove(mesh);
    },
  };
}

/**
 * Post-processing shader implementing:
 *  - Screenprint Misregistration: color fill shifted by (1.6px, -1.2px) vs ink outlines
 *  - 6fps Hand-Drawn Line Boil: outline Sobel coords wobble at floor(uTime * 6.0)
 *  - Crisp Deep-Navy (#0d1430) luminance + chromatic Sobel ink outlines
 *  - Subtle warm linen paper grain overlay
 *  - uImpactFlash: 1-2 frame high-contrast two-tone (--ink / --paper) inversion flash
 */
export const RisographPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uMisregPx: { value: new THREE.Vector2(1.6, -1.2) },
    uInkColor: { value: new THREE.Color(0x0d1430) },
    uPaperColor: { value: new THREE.Color(0xfbf0d9) },
    uOutlineStrength: { value: 0.9 },
    uGrainStrength: { value: 0.042 },
    uImpactFlash: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform vec2 uMisregPx;
    uniform vec3 uInkColor;
    uniform vec3 uPaperColor;
    uniform float uOutlineStrength;
    uniform float uGrainStrength;
    uniform float uImpactFlash;

    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(234.34, 435.345));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    vec3 toPerceptual(vec3 lin) {
      return pow(max(lin, vec3(0.0)), vec3(1.0 / 2.2));
    }

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));

      // 1. 6fps hand-drawn line boil offset for the ink outline pass
      float boilFrame = floor(uTime * 6.0);
      vec2 cellCoord = floor(vUv * uResolution * 0.065);
      float bx = hash21(cellCoord + vec2(boilFrame * 13.7, 3.1)) - 0.5;
      float by = hash21(cellCoord + vec2(7.3, boilFrame * 19.3)) - 0.5;
      vec2 boilUv = vUv + vec2(bx, by) * texel * 1.15;

      // 2. Screenprint misregistration: color fill shifted by (1.6px, -1.2px)
      vec2 fillUv = clamp(vUv + uMisregPx * texel, vec2(0.001), vec2(0.999));
      vec4 baseSample = texture2D(tDiffuse, fillUv);
      vec3 fillColor = baseSample.rgb;

      // 3. 3x3 Sobel luminance + chromatic edge detector (perceptual space)
      vec3 tl = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2(-1.0,  1.0) * texel, 0.0, 1.0)).rgb);
      vec3 tc = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2( 0.0,  1.0) * texel, 0.0, 1.0)).rgb);
      vec3 tr = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2( 1.0,  1.0) * texel, 0.0, 1.0)).rgb);
      vec3 ml = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2(-1.0,  0.0) * texel, 0.0, 1.0)).rgb);
      vec3 mr = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2( 1.0,  0.0) * texel, 0.0, 1.0)).rgb);
      vec3 bl = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2(-1.0, -1.0) * texel, 0.0, 1.0)).rgb);
      vec3 bc = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2( 0.0, -1.0) * texel, 0.0, 1.0)).rgb);
      vec3 br = toPerceptual(texture2D(tDiffuse, clamp(boilUv + vec2( 1.0, -1.0) * texel, 0.0, 1.0)).rgb);

      // RGB Sobel catches plate-to-plate color boundaries even at equal luminance
      vec3 gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      vec3 gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float chromaEdge = length(gx) + length(gy);

      float lGx = -luma(tl) - 2.0 * luma(ml) - luma(bl) + luma(tr) + 2.0 * luma(mr) + luma(br);
      float lGy = -luma(tl) - 2.0 * luma(tc) - luma(tr) + luma(bl) + 2.0 * luma(bc) + luma(br);
      float lumaEdge = sqrt(lGx * lGx + lGy * lGy);

      float edgeMag = max(lumaEdge * 1.12, chromaEdge * 0.44);
      float inkMask = smoothstep(0.24, 0.56, edgeMag) * uOutlineStrength;

      vec3 col = mix(fillColor, uInkColor, inkMask);

      // 4. Subtle warm linen paper grain overlay
      vec2 pxPos = vUv * uResolution;
      float linenX = sin(pxPos.x * 1.57) * 0.5 + 0.5;
      float linenY = sin(pxPos.y * 1.57) * 0.5 + 0.5;
      float speckle = hash21(floor(pxPos * 0.75)) - 0.5;
      float grain = ((linenX * linenY - 0.25) * 0.5 + speckle * 0.9) * uGrainStrength;
      col = mix(col, uPaperColor, clamp(grain, 0.0, 0.08));
      col *= (1.0 + clamp(grain, -0.05, 0.05));

      // 5. High-contrast 2-tone Impact Frame Flash (--ink / --paper inversion)
      if (uImpactFlash > 0.01) {
        float lum = luma(toPerceptual(col));
        vec3 twoTone = mix(uPaperColor, uInkColor, step(0.46, lum));
        col = mix(col, twoTone, clamp(uImpactFlash, 0.0, 1.0));
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Classify every LNSY campus mesh into its Risograph depth-plate role.
 */
function classifyCampusMesh(mesh) {
  const pid = (mesh.userData && mesh.userData.partId) || '';
  const origMat = mesh.material;
  const mk = (origMat && origMat.userData && origMat.userData.key) || '';
  const hasAlphaCutout = !!(origMat && origMat.alphaTest > 0.01 && origMat.map);

  // Preserve & stylize court lines & track lines first (ultra-high contrast #fbf0d9)
  if (mk === 'paint' || mk === 'turfLine') {
    return 'courtLine';
  }

  // Basketball hoop components (preserve full readability!)
  if (pid.includes('.hoops') || mk === 'rimRed' || mk === 'pc' || mk === 'steelGreen') {
    if (mk === 'rimRed') return 'hoopRim';
    if (mk === 'pc') return 'hoopBoard';
    if (mk === 'net') return 'hoopNet';
    if (mk === 'steelWhite') return 'courtLine';
    return 'hoopStanchion';
  }
  if (mk === 'net') return 'hoopNet';

  // Playable Basketball Courts & Sport Surfaces (Plate 4)
  if (pid.startsWith('site.J') || pid.startsWith('site.M') || pid.startsWith('ground.frontRubber')) {
    if (mk === 'epdm' || mk === 'acrylic') return 'courtGreen';
  }
  if (pid.startsWith('site.L') || pid.startsWith('site.O') || pid.startsWith('ground.westLow')) {
    if (mk === 'asphalt' || mk === 'roadAsphalt') return 'courtAsphalt';
  }
  if (pid.startsWith('site.N') || pid.startsWith('site.K') || pid.startsWith('site.Q')) {
    if (mk === 'acrylic' || mk === 'concrete') return 'courtGreen';
  }
  if (pid.startsWith('field.')) {
    if (mk === 'turf') return 'turf';
    if (mk === 'epdm') return 'track';
  }
  if (pid.startsWith('track.') || pid.startsWith('ground.endRubber') || pid.startsWith('events.')) {
    if (mk === 'epdm') return 'track';
  }
  if (pid.startsWith('ground.lawn')) return 'lawn';
  if (
    pid.startsWith('ground.paths') ||
    pid.startsWith('city.streets') ||
    pid.startsWith('ground.eastLane') ||
    pid.startsWith('ground.outer') ||
    pid.startsWith('ground.apron') ||
    pid.startsWith('ground.plaza') ||
    pid.startsWith('ground.shedPocket')
  ) {
    return 'road';
  }

  // Lighting accents (floodlight LEDs, building gold letters, red flag)
  if (mk === 'led') return 'accentLit';
  if (mk === 'gold') return 'accentGold';
  if (mk === 'redSign' || mk === 'redLacquer' || mk === 'orangeSteel') return 'accentCrimson';

  // Far Architecture / Buildings (Plate 2)
  if (pid.startsWith('city.resi')) {
    return 'cityBuilding';
  }
  if (pid.startsWith('b.') || pid.startsWith('shed.')) {
    if (mk === 'blueGlass') return 'bldDome';
    if (mk === 'glass' || mk === 'curtainGlass' || mk === 'bridgeGlass') return 'bldWindow';
    if (
      mk === 'roofMembrane' ||
      mk === 'shingle' ||
      mk === 'grayTile' ||
      mk === 'glazedTile' ||
      mk === 'trimBlue'
    ) {
      return 'bldRoof';
    }
    if (mk === 'windowFrame' || mk === 'aluDark' || mk === 'stainless') return 'bldRoof';
    if (hasAlphaCutout) return 'midFoliage';
    return 'bldWall';
  }

  // Midground Props: Trees, Pergola, Walls, Grandstand, Floodlight Poles, Landmarks, Fences (Plate 3)
  if (hasAlphaCutout) return 'midFoliage';
  if (pid.startsWith('ground.trees') || pid.startsWith('ground.hedges') || pid.startsWith('lm.pergola')) {
    return 'midProp';
  }
  if (
    pid.startsWith('stand.') ||
    pid.startsWith('lm.') ||
    pid.startsWith('ground.wall') ||
    pid.startsWith('ground.cornerWall') ||
    pid.startsWith('ground.lowWall') ||
    pid.startsWith('ground.platform') ||
    pid.startsWith('ground.planes') ||
    pid.startsWith('ground.props') ||
    pid.startsWith('ground.gate') ||
    pid.startsWith('ground.bikeShed') ||
    pid.startsWith('site.flood') ||
    pid.includes('.fence')
  ) {
    if (mk === 'glass' || mk === 'curtainGlass') return 'bldWindow';
    if (mk === 'seatPlastic') return 'midPropAlt';
    return 'midProp';
  }

  return 'midProp';
}

/**
 * Create a custom alpha-tested Risograph halftone cel material for instanced trees,
 * grapevines, and fences — keeps the original texture's alpha silhouette while
 * painting our Plate 3 warm base fill + 45-degree diagonal dark-ink halftone dots!
 */
function createAlphaHalftoneMaterial(origMat, gradientMap, plate) {
  const m = new THREE.MeshToonMaterial({
    color: new THREE.Color(plate.midFoliage),
    map: origMat.map || null,
    alphaTest: origMat.alphaTest || 0.32,
    side: origMat.side !== undefined ? origMat.side : THREE.DoubleSide,
    gradientMap,
  });

  const sharedUniforms = {
    uRisoBase: { value: new THREE.Color(plate.midFoliage) },
    uRisoInk: { value: new THREE.Color(plate.midDotInk) },
  };
  m.userData._risoUniforms = sharedUniforms;

  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRisoBase = sharedUniforms.uRisoBase;
    shader.uniforms.uRisoInk = sharedUniforms.uRisoInk;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRisoWPos;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          vec4 rWp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            rWp = instanceMatrix * rWp;
          #endif
          vRisoWPos = (modelMatrix * rWp).xyz;
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRisoBase;
        uniform vec3 uRisoInk;
        varying vec3 vRisoWPos;`
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv );
          diffuseColor.a *= sampledDiffuseColor.a;
        #endif
        // 45-degree diagonal dark-ink halftone dot screen in world/screen plane
        vec2 rp = (vRisoWPos.xz + vec2(vRisoWPos.y * 0.72, -vRisoWPos.y * 0.45)) * 1.85;
        mat2 r45 = mat2(0.7071, -0.7071, 0.7071, 0.7071);
        vec2 cell = fract(r45 * rp) - 0.5;
        float dotHit = smoothstep(0.32, 0.22, length(cell));
        diffuseColor.rgb = mix(uRisoBase, uRisoInk, dotHit * 0.42);`
      );
  };
  m.customProgramCacheKey = () => 'risoAlphaHalftoneV1';
  return m;
}

/**
 * Create a Risograph randomly-lit window material for LNSY building glass panes!
 * Works on both InstancedMesh windows and regular window meshes: lights ~44% of
 * window panes in flat chalk-yellow (#ffd34d) and keeps the rest deep ink navy!
 */
function createRisoWindowMaterial(plate) {
  const sharedUniforms = {
    uWinDark: { value: new THREE.Color(plate.bldWindowDark) },
    uWinLit: { value: new THREE.Color(plate.bldWindowLit) },
    uLitThreshold: { value: 0.56 },
  };

  const m = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  m.userData._risoUniforms = sharedUniforms;

  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWinDark = sharedUniforms.uWinDark;
    shader.uniforms.uWinLit = sharedUniforms.uWinLit;
    shader.uniforms.uLitThreshold = sharedUniforms.uLitThreshold;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWinWPos;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          vec4 wPos = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wPos = instanceMatrix * wPos;
          #endif
          vWinWPos = (modelMatrix * wPos).xyz;
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uWinDark;
        uniform vec3 uWinLit;
        uniform float uLitThreshold;
        varying vec3 vWinWPos;
        float winHash(vec3 p) {
          vec3 q = floor(p * vec3(0.45, 0.34, 0.45));
          return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wh = winHash(vWinWPos);
        float isLit = step(uLitThreshold, wh);
        diffuseColor.rgb = mix(uWinDark, uWinLit, isLit);`
      );
  };
  m.customProgramCacheKey = () => 'risoBuildingWindowV1';
  return m;
}

/**
 * Full 4-Plate Risograph controller wrapping:
 *  - Reversible campus material plate converter
 *  - Halftone Sky Dome
 *  - EffectComposer + RisographPostShader + OutputPass
 */
export class RisographPipeline {
  constructor({ renderer, scene, camera, campusHandle, plateMode = 'dusk', enabled = true }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.campusHandle = campusHandle;
    this.campus = campusHandle.campus;
    this.plateMode = RISO_PLATES[plateMode] ? plateMode : 'dusk';
    this.enabled = enabled;

    this.gradientMap = createToonGradientMap();
    this.skyDome = createRisographSkyDome(this.plateMode);
    this.scene.add(this.skyDome.mesh);

    this._meshRecords = [];
    this._alphaMats = new Map();
    this._sharedMats = null;
    this._sharedTex = [];
    this._savedState = {
      toneMapping: renderer.toneMapping,
      toneMappingExposure: renderer.toneMappingExposure,
      fogColor: scene.fog ? scene.fog.color.clone() : new THREE.Color(0xdfe4e6),
      fogNear: scene.fog ? scene.fog.near : 450,
      fogFar: scene.fog ? scene.fog.far : 1900,
    };

    this._impactTimer = 0;
    this._impactDuration = 0.08;
    this._composer = null;
    this._renderPass = null;
    this._risoPass = null;
    this._outputPass = null;
    this._renderTarget = null;

    this._buildSharedPlateMaterials(this.plateMode);
    this._captureCampusMeshes();
    this._setupComposer();
    this.applyState();
  }

  _disposeSharedTextures() {
    for (const t of this._sharedTex) {
      try { t.dispose(); } catch (_) {}
    }
    this._sharedTex = [];
  }

  _buildSharedPlateMaterials(plateMode) {
    const p = RISO_PLATES[plateMode] || RISO_PLATES.dusk;
    this._disposeSharedTextures();

    const texHalftone = createHalftoneScreenTexture(p.midBase, p.midDotInk, 3.3, 12);
    const texHalftoneAlt = createHalftoneScreenTexture(p.midAlt, p.midDotInk, 3.6, 11);
    const texBldWall = createCampusWallIndigoTexture(p.bldWall, p.inkColor);
    const texCityLit = createBuildingLitWindowsTexture(
      p.bldWall,
      p.bldWindowDark,
      p.bldWindowLit,
      29,
      plateMode === 'night' ? 0.52 : plateMode === 'dusk' ? 0.38 : 0.24
    );
    const texCourtGreen = createTwoToneStripeTexture(p.courtGreenA, p.courtGreenB, 0.14);
    const texCourtAsphalt = createTwoToneStripeTexture(p.courtAsphaltA, p.courtAsphaltB, 0.14);
    const texTurf = createTwoToneStripeTexture(p.turfA, p.turfB, 0.12);

    this._sharedTex.push(
      texHalftone,
      texHalftoneAlt,
      texBldWall,
      texCityLit,
      texCourtGreen,
      texCourtAsphalt,
      texTurf
    );

    if (!this._sharedMats) {
      this._sharedMats = {
        bldWall: new THREE.MeshToonMaterial({ color: 0xffffff, map: texBldWall, gradientMap: this.gradientMap }),
        cityBuilding: new THREE.MeshToonMaterial({ color: 0xffffff, map: texCityLit, gradientMap: this.gradientMap }),
        bldRoof: new THREE.MeshToonMaterial({ color: p.bldRoof, gradientMap: this.gradientMap }),
        bldDome: new THREE.MeshToonMaterial({ color: p.bldDome, gradientMap: this.gradientMap }),
        bldWindow: createRisoWindowMaterial(p),
        midProp: new THREE.MeshToonMaterial({ color: 0xffffff, map: texHalftone, gradientMap: this.gradientMap }),
        midPropAlt: new THREE.MeshToonMaterial({ color: 0xffffff, map: texHalftoneAlt, gradientMap: this.gradientMap }),
        courtGreen: new THREE.MeshToonMaterial({ color: 0xffffff, map: texCourtGreen, gradientMap: this.gradientMap }),
        courtAsphalt: new THREE.MeshToonMaterial({ color: 0xffffff, map: texCourtAsphalt, gradientMap: this.gradientMap }),
        turf: new THREE.MeshToonMaterial({ color: 0xffffff, map: texTurf, gradientMap: this.gradientMap }),
        track: new THREE.MeshToonMaterial({ color: p.trackColor, gradientMap: this.gradientMap }),
        lawn: new THREE.MeshToonMaterial({ color: p.lawnColor, gradientMap: this.gradientMap }),
        road: new THREE.MeshToonMaterial({ color: p.roadColor, gradientMap: this.gradientMap }),
        courtLine: new THREE.MeshBasicMaterial({
          color: p.paperLine,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -6,
          side: THREE.DoubleSide,
        }),
        hoopRim: new THREE.MeshToonMaterial({
          color: p.rimColor,
          emissive: new THREE.Color(p.rimColor),
          emissiveIntensity: 0.25,
          gradientMap: this.gradientMap,
        }),
        hoopBoard: new THREE.MeshBasicMaterial({
          color: p.paperLine,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        hoopNet: new THREE.MeshBasicMaterial({
          color: p.paperLine,
          map: this.campus.TEX && this.campus.TEX.net ? this.campus.TEX.net : null,
          alphaTest: 0.3,
          side: THREE.DoubleSide,
        }),
        hoopStanchion: new THREE.MeshToonMaterial({ color: p.stanchionColor, gradientMap: this.gradientMap }),
        accentLit: new THREE.MeshBasicMaterial({ color: p.bldWindowLit }),
        accentGold: new THREE.MeshBasicMaterial({ color: p.bldWindowLit }),
        accentCrimson: new THREE.MeshToonMaterial({ color: p.rimColor, gradientMap: this.gradientMap }),
      };
    } else {
      const m = this._sharedMats;
      m.bldWall.map = texBldWall; m.bldWall.needsUpdate = true;
      m.cityBuilding.map = texCityLit; m.cityBuilding.needsUpdate = true;
      m.bldRoof.color.setHex(p.bldRoof);
      m.bldDome.color.setHex(p.bldDome);
      m.bldWindow.userData._risoUniforms.uWinDark.value.setHex(p.bldWindowDark);
      m.bldWindow.userData._risoUniforms.uWinLit.value.setHex(p.bldWindowLit);
      m.bldWindow.userData._risoUniforms.uLitThreshold.value =
        plateMode === 'night' ? 0.42 : plateMode === 'dusk' ? 0.56 : 0.72;
      m.midProp.map = texHalftone; m.midProp.needsUpdate = true;
      m.midPropAlt.map = texHalftoneAlt; m.midPropAlt.needsUpdate = true;
      m.courtGreen.map = texCourtGreen; m.courtGreen.needsUpdate = true;
      m.courtAsphalt.map = texCourtAsphalt; m.courtAsphalt.needsUpdate = true;
      m.turf.map = texTurf; m.turf.needsUpdate = true;
      m.track.color.setHex(p.trackColor);
      m.lawn.color.setHex(p.lawnColor);
      m.road.color.setHex(p.roadColor);
      m.courtLine.color.setHex(p.paperLine);
      m.hoopRim.color.setHex(p.rimColor);
      m.hoopRim.emissive.setHex(p.rimColor);
      m.hoopBoard.color.setHex(p.paperLine);
      m.hoopNet.color.setHex(p.paperLine);
      m.hoopStanchion.color.setHex(p.stanchionColor);
      m.accentLit.color.setHex(plateMode === 'day' ? p.paperLine : p.bldWindowLit);
      m.accentGold.color.setHex(p.bldWindowLit);
      m.accentCrimson.color.setHex(p.rimColor);

      for (const alphaMat of this._alphaMats.values()) {
        alphaMat.color.setHex(p.midFoliage);
        if (alphaMat.userData._risoUniforms) {
          alphaMat.userData._risoUniforms.uRisoBase.value.setHex(p.midFoliage);
          alphaMat.userData._risoUniforms.uRisoInk.value.setHex(p.midDotInk);
        }
      }
    }
  }

  _captureCampusMeshes() {
    const p = RISO_PLATES[this.plateMode] || RISO_PLATES.dusk;
    this.campus.modelRoot.traverse((obj) => {
      if (!obj.isMesh || (obj.userData && obj.userData.fx)) return;
      const role = classifyCampusMesh(obj);
      const origMat = obj.material;
      let risoMat = this._sharedMats[role] || this._sharedMats.midProp;

      if (role === 'midFoliage') {
        const cacheKey = origMat.uuid;
        if (!this._alphaMats.has(cacheKey)) {
          this._alphaMats.set(cacheKey, createAlphaHalftoneMaterial(origMat, this.gradientMap, p));
        }
        risoMat = this._alphaMats.get(cacheKey);
      }

      this._meshRecords.push({
        mesh: obj,
        origMat,
        risoMat,
        role,
      });
    });
  }

  _setupComposer() {
    try {
      const size = this.renderer.getSize(new THREE.Vector2());
      const pr = this.renderer.getPixelRatio();
      const rtW = Math.max(2, Math.floor(size.width * pr));
      const rtH = Math.max(2, Math.floor(size.height * pr));

      // UnsignedByteType guarantees full WebGL + SwiftShader compatibility!
      this._renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
        type: THREE.UnsignedByteType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
      });

      this._composer = new EffectComposer(this.renderer, this._renderTarget);
      this._composer.setPixelRatio(pr);
      this._composer.setSize(size.width, size.height);

      this._renderPass = new RenderPass(this.scene, this.camera);
      this._risoPass = new ShaderPass(RisographPostShader);
      this._outputPass = new OutputPass();

      this._composer.addPass(this._renderPass);
      this._composer.addPass(this._risoPass);
      this._composer.addPass(this._outputPass);

      this._risoPass.uniforms.uResolution.value.set(rtW, rtH);
    } catch (err) {
      console.warn('[RisographPipeline] Composer init fallback to direct render:', err);
      this._composer = null;
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    this.applyState();
  }

  setPlateMode(plateMode) {
    if (!RISO_PLATES[plateMode]) return;
    this.plateMode = plateMode;
    this._buildSharedPlateMaterials(plateMode);
    this.skyDome.setPlate(plateMode);
    this.applyState();
  }

  triggerImpactFlash(durationSec = 0.085) {
    this._impactDuration = Math.max(0.04, durationSec);
    this._impactTimer = this._impactDuration;
  }

  applyState() {
    const p = RISO_PLATES[this.plateMode] || RISO_PLATES.dusk;
    const { SKY, LIGHTS, GLOWS, POOL_MAT } = this.campus;

    if (this.enabled) {
      // Swap all campus meshes to 4-Plate Risograph cel/halftone materials
      for (const rec of this._meshRecords) {
        rec.mesh.material = rec.risoMat;
        // Preserve westLow sunken court L visibility (-0.25m) without outerMat's custom discard shader
        if (rec.mesh.userData && rec.mesh.userData.partId === 'ground.outer') {
          if (rec.origY === undefined) rec.origY = rec.mesh.position.y;
          rec.mesh.position.y = rec.origY - 0.28;
        }
      }

      // Show Risograph halftone sky dome, hide realistic sky/stars/moon/additive glows
      this.skyDome.mesh.visible = true;
      if (SKY.dome) SKY.dome.visible = false;
      if (SKY.stars) SKY.stars.visible = false;
      if (SKY.moon) SKY.moon.visible = false;
      if (SKY.glowPts) SKY.glowPts.visible = false;
      if (POOL_MAT && POOL_MAT.mesh) POOL_MAT.mesh.visible = false;
      if (GLOWS) for (const g of GLOWS) g.visible = false;

      // Exact spot-ink color preservation (disable ACES desaturation in Risograph mode)
      this.scene.environment = null;
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.toneMappingExposure = 1.0;

      if (this.scene.fog) {
        this.scene.fog.color.setHex(p.fogColor);
        this.scene.fog.near = p.fogNear;
        this.scene.fog.far = p.fogFar;
      }

      // Clean directional cel lighting matched to the active Risograph plate
      if (LIGHTS.hemi) {
        LIGHTS.hemi.color.setHex(p.hemiSky);
        LIGHTS.hemi.groundColor.setHex(p.hemiGround);
        LIGHTS.hemi.intensity = p.hemiIntensity;
      }
      if (LIGHTS.sun) {
        LIGHTS.sun.color.setHex(p.sunLightColor);
        LIGHTS.sun.intensity = p.sunLightIntensity;
        LIGHTS.sun.position.copy(LIGHTS.sun.target.position).addScaledVector(p.sunDir, 600);
      }
      if (LIGHTS.flood) {
        const floodI = this.plateMode === 'night' ? 180 : 0;
        for (const l of LIGHTS.flood) l.intensity = floodI;
      }
      if (LIGHTS.spots) for (const l of LIGHTS.spots) l.intensity = 0;

      // Update post-processing uniforms
      if (this._risoPass) {
        this._risoPass.uniforms.uInkColor.value.setHex(p.inkColor);
        this._risoPass.uniforms.uPaperColor.value.setHex(p.paperColor);
        this._risoPass.uniforms.uOutlineStrength.value = p.outlineStrength;
      }
    } else {
      // Restore 100% authentic realistic LNSY campus!
      for (const rec of this._meshRecords) {
        rec.mesh.material = rec.origMat;
        if (rec.origY !== undefined) rec.mesh.position.y = rec.origY;
      }
      this.skyDome.mesh.visible = false;
      if (SKY.dome) SKY.dome.visible = true;

      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      if (this.scene.fog) {
        this.scene.fog.near = this._savedState.fogNear;
        this.scene.fog.far = this._savedState.fogFar;
      }
      this.campusHandle.setRealisticTimeOfDay(this.plateMode);
    }

    if (this.campus.markShadowDirty) this.campus.markShadowDirty();
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    const pr = this.renderer.getPixelRatio();
    if (this._composer) {
      this._composer.setPixelRatio(pr);
      this._composer.setSize(width, height);
    }
    if (this._risoPass) {
      this._risoPass.uniforms.uResolution.value.set(
        Math.max(2, Math.floor(width * pr)),
        Math.max(2, Math.floor(height * pr))
      );
    }
  }

  render(dt, elapsedTime) {
    this.skyDome.uniforms.uTime.value = elapsedTime;

    if (this._impactTimer > 0) {
      this._impactTimer = Math.max(0, this._impactTimer - dt);
    }

    if (this.enabled && this._composer && this._risoPass) {
      this._risoPass.uniforms.uTime.value = elapsedTime;
      const flashVal = this._impactTimer > 0 ? Math.min(1.0, (this._impactTimer / this._impactDuration) * 1.4) : 0.0;
      this._risoPass.uniforms.uImpactFlash.value = flashVal;
      this._composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    // Restore original references first so campus disposes cleanly
    for (const rec of this._meshRecords) {
      rec.mesh.material = rec.origMat;
    }
    this._meshRecords = [];

    this._disposeSharedTextures();
    if (this._sharedMats) {
      for (const m of Object.values(this._sharedMats)) {
        try { m.dispose(); } catch (_) {}
      }
      this._sharedMats = null;
    }
    for (const m of this._alphaMats.values()) {
      try { m.dispose(); } catch (_) {}
    }
    this._alphaMats.clear();

    try { this.gradientMap.dispose(); } catch (_) {}
    try { this.skyDome.dispose(); } catch (_) {}

    if (this._composer) {
      try { this._composer.dispose(); } catch (_) {}
      this._composer = null;
    }
    if (this._renderTarget) {
      try { this._renderTarget.dispose(); } catch (_) {}
      this._renderTarget = null;
    }
  }
}
