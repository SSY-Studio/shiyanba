// ============================================================================
// COURT BOSS // MatchRenderer3D
// Full real-time 3D Basketball Match Renderer staged directly on the authentic
// LNSY Campus with 4-Plate Risograph Cel-Shading, 10 Stylized Manga Players,
// Hand-Inked Basketball + Rim Swish / Confetti / Speedlines / Impact Flash VFX,
// and Broadcast / Vertical / Hero Cameras.
// ============================================================================

import * as THREE from 'three';
import { COURT_SIM, POSITIONS } from '../../../shared/basketball-constants.js';
import {
  buildLnsyCampusScene,
  mapSimToVenueWorld,
  mapSimDirToWorld,
  getVenueRimWorld,
} from './lnsySceneBuilder.js';
import {
  RisographPipeline,
  RISO_PLATES,
  createToonGradientMap,
} from './risographPass.js';

const DEFAULT_HOME_COLOR = '#e2311f';
const DEFAULT_AWAY_COLOR = '#1b56e0';
const INK_HEX = 0x0d1430;
const PAPER_HEX = 0xfbf0d9;
const ACCENT_YELLOW_HEX = 0xffd34d;

const SKIN_PALETTE = [0xf2c8a2, 0xe8b992, 0xdba57b, 0xf5d0ae, 0xc98d63];
const HAIR_PALETTE = [0x14192e, 0x261a24, 0x1a264a, 0x3b221e, 0x111524];

const POS_HEIGHT_SCALE = {
  PG: 0.94,
  SG: 0.98,
  SF: 1.02,
  PF: 1.06,
  C: 1.11,
};

function parseColorHex(val, fallback) {
  if (typeof val === 'number') return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      return new THREE.Color(val.trim()).getHex();
    } catch (_) {}
  }
  return new THREE.Color(fallback).getHex();
}

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Procedural crisp hand-inked basketball texture (vermilion-orange + bold navy ribs).
 */
function createBasketballTexture() {
  const W = 512;
  const H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');

  // Vibrant comic orange-vermilion leather base
  ctx.fillStyle = '#f25c24';
  ctx.fillRect(0, 0, W, H);

  // Subtle Risograph pebble dots
  ctx.fillStyle = 'rgba(13, 20, 48, 0.14)';
  for (let y = 6; y < H; y += 10) {
    for (let x = 4; x < W; x += 10) {
      ctx.beginPath();
      ctx.arc(x + ((y / 10) % 2) * 5, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bold deep-navy hand-inked seams
  ctx.strokeStyle = '#0d1430';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';

  // Equator seam
  ctx.beginPath();
  ctx.moveTo(0, H * 0.5);
  ctx.lineTo(W, H * 0.5);
  ctx.stroke();

  // Meridian seams
  for (const x of [W * 0.25, W * 0.75]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Classic curved side-panel ribs
  ctx.lineWidth = 6;
  for (const cx of [W * 0.25, W * 0.75]) {
    ctx.beginPath();
    ctx.ellipse(cx, H * 0.5, W * 0.18, H * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Crisp paper specular highlight crescent
  ctx.fillStyle = 'rgba(251, 240, 217, 0.32)';
  ctx.beginPath();
  ctx.ellipse(W * 0.14, H * 0.3, 28, 14, -0.35, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural front+back jersey CanvasTexture with crisp bold jersey number,
 * vintage collar/armhole stripes, and subtle manga halftone shoulder accent.
 */
function createJerseyTexture(teamHex, numberStr, isHome) {
  const W = 256;
  const H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');

  const mainCss = '#' + (teamHex & 0xffffff).toString(16).padStart(6, '0');
  const trimCss = isHome ? '#fbf0d9' : '#ffd34d';
  const numCss = '#fbf0d9';

  ctx.fillStyle = mainCss;
  ctx.fillRect(0, 0, W, H);

  // Subtle shoulder halftone dots
  ctx.fillStyle = 'rgba(13, 20, 48, 0.22)';
  for (let y = 12; y < 86; y += 12) {
    for (let x = 8; x < W; x += 12) {
      ctx.beginPath();
      ctx.arc(x + ((y / 12) % 2) * 6, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Side vertical vintage racing stripes (Box UV: left/right sides at x near edges, front/back centered)
  ctx.fillStyle = trimCss;
  ctx.fillRect(0, 0, 14, H);
  ctx.fillRect(W - 14, 0, 14, H);
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(14, 0, 5, H);
  ctx.fillRect(W - 19, 0, 5, H);

  // Top collar V-band & bottom waist trim
  ctx.fillStyle = trimCss;
  ctx.fillRect(0, 0, W, 16);
  ctx.fillRect(0, H - 14, W, 14);
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(0, 16, W, 5);
  ctx.fillRect(0, H - 19, W, 5);

  // Bold comic jersey number with heavy deep-navy outline
  const label = String(numberStr ?? '7');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 124px "Barlow Condensed", "Impact", "Arial Black", sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#0d1430';
  ctx.strokeText(label, W * 0.5, H * 0.54);
  ctx.fillStyle = numCss;
  ctx.fillText(label, W * 0.5, H * 0.54);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural dashed chalk-yellow target landing ring texture (for pass/shot target).
 */
function createDashedRingTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const cx = S / 2;
  const cy = S / 2;
  const r = 98;
  const segments = 12;

  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2 / segments) * 0.62;
    // Bold dark-navy comic outline behind dash
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0 - 0.03, a1 + 0.03);
    ctx.strokeStyle = '#0d1430';
    ctx.lineWidth = 22;
    ctx.stroke();

    // Chalk-yellow fill dash
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 13;
    ctx.stroke();
  }

  // Inner crosshair dot
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1430';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd34d';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural flat team-colored ground ring texture (bold comic double ring).
 */
function createGroundRingTexture(isCarrier = false) {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  const cx = S / 2;
  const cy = S / 2;

  // Outer ink stroke
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.strokeStyle = '#0d1430';
  ctx.lineWidth = isCarrier ? 30 : 22;
  ctx.stroke();

  // White/tintable main ring (colored via material.color!)
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = isCarrier ? 18 : 13;
  ctx.stroke();

  if (isCarrier) {
    // Forward direction chevron at +Z/+X facing indicator
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.lineTo(cx + 28, 38);
    ctx.lineTo(cx - 28, 38);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#0d1430';
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural bold-outlined paper slip confetti texture (never soft glow orbs!).
 */
function createConfettiTexture() {
  const S = 64;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(7, 7, S - 14, S - 14);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create an inverted-hull BackSide material that inflates geometry cleanly along
 * vertex normals to render a crisp team-colored vinyl sticker silhouette rim!
 */
function createStickerRimMaterial(colorHex, thickness = 0.042) {
  const m = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.BackSide,
  });
  m.userData._rimWidth = { value: thickness };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRimWidth = m.userData._rimWidth;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uRimWidth;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed += normalize(normal) * uRimWidth;'
      );
  };
  m.customProgramCacheKey = () => 'stickerHullRimV1';
  return m;
}

/**
 * Stylized Sports-Manga Cel-Shaded 3D Basketball Player Avatar
 * with inverted-hull team-colored sticker silhouette rim, Canvas jersey number,
 * articulated arms/legs, ground team ring, and flat directional cel shadow.
 */
class PlayerAvatar3D {
  constructor(index, side, sharedAssets) {
    this.index = index;
    this.side = side; // 'home' | 'away'
    this.shared = sharedAssets;

    this.playerId = `${side}_${index}`;
    this.jerseyNum = '';
    this.teamColorHex = side === 'home' ? parseColorHex(DEFAULT_HOME_COLOR) : parseColorHex(DEFAULT_AWAY_COLOR);
    this.posCode = POSITIONS[index % 5];

    // Smoothed sim-space state
    this.simX = side === 'home' ? -4 : 4;
    this.simZ = (index % 5 - 2) * 2.2;
    this.targetSimX = this.simX;
    this.targetSimZ = this.simZ;
    this.worldPos = new THREE.Vector3();
    this.facingYaw = side === 'home' ? Math.PI * 0.5 : -Math.PI * 0.5;
    this.targetYaw = this.facingYaw;
    this.speed = 0;
    this.hasBall = false;
    this.isShooting = false;
    this.jumpOffset = 0;
    this.animPhase = index * 1.17;
    this.action = 'idle';

    this.root = new THREE.Group();
    this.root.name = `Player_${side}_${index}`;

    // Articulated body container (sits at feet y = 0, scaled by position height)
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    const skinHex = SKIN_PALETTE[(index * 2 + (side === 'away' ? 1 : 0)) % SKIN_PALETTE.length];
    const hairHex = HAIR_PALETTE[(index + (side === 'away' ? 2 : 0)) % HAIR_PALETTE.length];

    this.matSkin = new THREE.MeshToonMaterial({ color: skinHex, gradientMap: sharedAssets.gradientMap });
    this.matHair = new THREE.MeshToonMaterial({ color: hairHex, gradientMap: sharedAssets.gradientMap });
    this.matJersey = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: sharedAssets.gradientMap });
    this.matShorts = new THREE.MeshToonMaterial({ color: this.teamColorHex, gradientMap: sharedAssets.gradientMap });
    this.matShoe = new THREE.MeshToonMaterial({
      color: side === 'home' ? PAPER_HEX : INK_HEX,
      gradientMap: sharedAssets.gradientMap,
    });
    this.matShoeAccent = new THREE.MeshToonMaterial({ color: this.teamColorHex, gradientMap: sharedAssets.gradientMap });
    this.matRim = createStickerRimMaterial(this.teamColorHex, 0.044);
    this.matHeadband = new THREE.MeshToonMaterial({
      color: side === 'home' ? ACCENT_YELLOW_HEX : PAPER_HEX,
      gradientMap: sharedAssets.gradientMap,
    });

    this._jerseyTex = null;
    this._buildRig(index);
    this._buildGroundMarkers();
    this.setIdentity({ jerseyNum: index + 1, pos: this.posCode, teamColor: this.teamColorHex });
  }

  _addPartWithRim(parent, geo, mat, pos, rot) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    parent.add(m);

    const rim = new THREE.Mesh(geo, this.matRim);
    rim.position.copy(m.position);
    rim.rotation.copy(m.rotation);
    parent.add(rim);
    return m;
  }

  _buildRig(index) {
    const G = this.shared.geoms;

    // Pelvis / Shorts block (height ~0.92m)
    this.hips = new THREE.Group();
    this.hips.position.y = 0.92;
    this.bodyGroup.add(this.hips);
    this._addPartWithRim(this.hips, G.pelvis, this.matShorts, [0, 0.02, 0]);

    // Torso / Jersey (athletic tapered V-chest: front & back show bold jersey number, sides solid)
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.y = 0.14;
    this.hips.add(this.torsoPivot);
    const torsoMats = [
      this.matShorts,
      this.matShorts,
      this.matShorts,
      this.matShorts,
      this.matJersey,
      this.matJersey,
    ];
    this._addPartWithRim(this.torsoPivot, G.torso, torsoMats, [0, 0.28, 0]);

    // Head + stylized sports-manga hair silhouette
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.64, 0.01);
    this.torsoPivot.add(this.headGroup);
    this._addPartWithRim(this.headGroup, G.neck, this.matSkin, [0, 0.02, 0]);
    this._addPartWithRim(this.headGroup, G.head, this.matSkin, [0, 0.16, 0]);
    this._addPartWithRim(this.headGroup, G.hairCap, this.matHair, [0, 0.21, -0.02]);

    // Spiky / swept manga hair crest silhouette (unique per player)
    const crestRot = (index % 3 - 1) * 0.18;
    this._addPartWithRim(this.headGroup, G.hairSpikes, this.matHair, [0, 0.28, -0.03], [0.22, crestRot, 0]);
    if (index % 2 === 0) {
      // Athletic headband accent
      this._addPartWithRim(this.headGroup, G.headband, this.matHeadband, [0, 0.21, 0]);
    }

    // Left & Right Articulated Arms (shoulder pivot)
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.27, 0.52, 0);
    this.torsoPivot.add(this.leftArm);
    this._addPartWithRim(this.leftArm, G.shoulder, this.matSkin, [0, -0.03, 0]);
    this._addPartWithRim(this.leftArm, G.armUpper, this.matSkin, [0, -0.17, 0]);
    this._addPartWithRim(this.leftArm, G.armLower, this.matSkin, [0, -0.43, 0.02]);
    this._addPartWithRim(this.leftArm, G.wristband, this.matHeadband, [0, -0.52, 0.02]);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.27, 0.52, 0);
    this.torsoPivot.add(this.rightArm);
    this._addPartWithRim(this.rightArm, G.shoulder, this.matSkin, [0, -0.03, 0]);
    this._addPartWithRim(this.rightArm, G.armUpper, this.matSkin, [0, -0.17, 0]);
    this._addPartWithRim(this.rightArm, G.armLower, this.matSkin, [0, -0.43, 0.02]);
    this._addPartWithRim(this.rightArm, G.wristband, this.matHeadband, [0, -0.52, 0.02]);

    // Left & Right Articulated Legs (hip pivot, sneaker soles sit 100% flush at y = 0.000m!)
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.13, 0.0, 0);
    this.hips.add(this.leftLeg);
    this._addPartWithRim(this.leftLeg, G.shortsLeg, this.matShorts, [0, -0.17, 0]);
    this._addPartWithRim(this.leftLeg, G.calf, this.matSkin, [0, -0.55, 0]);
    this._addPartWithRim(this.leftLeg, G.shoe, this.matShoe, [0, -0.85, 0.05]);
    this._addPartWithRim(this.leftLeg, G.shoeCollar, this.matShoeAccent, [0, -0.78, 0.02]);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.13, 0.0, 0);
    this.hips.add(this.rightLeg);
    this._addPartWithRim(this.rightLeg, G.shortsLeg, this.matShorts, [0, -0.17, 0]);
    this._addPartWithRim(this.rightLeg, G.calf, this.matSkin, [0, -0.55, 0]);
    this._addPartWithRim(this.rightLeg, G.shoe, this.matShoe, [0, -0.85, 0.05]);
    this._addPartWithRim(this.rightLeg, G.shoeCollar, this.matShoeAccent, [0, -0.78, 0.02]);
  }

  _buildGroundMarkers() {
    // Crisp flat team-colored ground ring directly under feet
    this.ringMat = new THREE.MeshBasicMaterial({
      color: this.teamColorHex,
      map: this.shared.ringTexNormal,
      transparent: true,
      alphaTest: 0.15,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
    });
    this.groundRing = new THREE.Mesh(this.shared.geoms.groundRing, this.ringMat);
    this.groundRing.position.y = 0.022;
    this.root.add(this.groundRing);

    // Crisp directional flat cel shadow disc (zero dynamic shadow-map cost!)
    this.shadowMat = new THREE.MeshBasicMaterial({
      color: INK_HEX,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.shadowDisc = new THREE.Mesh(this.shared.geoms.shadowDisc, this.shadowMat);
    this.shadowDisc.position.y = 0.014;
    this.root.add(this.shadowDisc);
  }

  setIdentity({ playerId, jerseyNum, pos, teamColor }) {
    if (playerId !== undefined && playerId !== null) this.playerId = String(playerId);
    const numStr = String(jerseyNum ?? this.jerseyNum ?? (this.index + 1));
    const colorHex = teamColor !== undefined ? parseColorHex(teamColor, this.side === 'home' ? DEFAULT_HOME_COLOR : DEFAULT_AWAY_COLOR) : this.teamColorHex;
    const posStr = pos || this.posCode || 'SF';

    if (numStr !== this.jerseyNum || colorHex !== this.teamColorHex) {
      this.jerseyNum = numStr;
      this.teamColorHex = colorHex;

      if (this._jerseyTex) this._jerseyTex.dispose();
      this._jerseyTex = createJerseyTexture(colorHex, numStr, this.side === 'home');
      this.matJersey.map = this._jerseyTex;
      this.matJersey.needsUpdate = true;

      this.matShorts.color.setHex(colorHex);
      this.matShoeAccent.color.setHex(colorHex);
      if (!this.hasBall) {
        this.matRim.color.setHex(colorHex);
        this.ringMat.color.setHex(colorHex);
      }
    }

    if (posStr !== this.posCode) {
      this.posCode = posStr;
      const sc = POS_HEIGHT_SCALE[posStr] || 1.0;
      this.bodyGroup.scale.set(sc * 0.96, sc, sc * 0.96);
    }
  }

  update(dt, elapsedTime, venue, sunDir, ballWorldPos) {
    // Smooth exponential interpolation from 10Hz snapshot targets to 60fps
    const blend = 1 - Math.exp(-Math.min(0.1, dt) * 14.0);
    const prevX = this.simX;
    const prevZ = this.simZ;
    this.simX += (this.targetSimX - this.simX) * blend;
    this.simZ += (this.targetSimZ - this.simZ) * blend;

    const dx = this.simX - prevX;
    const dz = this.simZ - prevZ;
    const instSpeed = dt > 0.0005 ? Math.hypot(dx, dz) / dt : 0;
    this.speed += (instSpeed - this.speed) * Math.min(1, dt * 10);

    mapSimToVenueWorld(venue, this.simX, 0, this.simZ, this.worldPos);
    this.root.position.copy(this.worldPos);

    // Compute world-space facing yaw (face movement dir, or face ball/hoop when stationary)
    if (this.speed > 0.55) {
      const wDir = mapSimDirToWorld(venue, dx, dz, _tmpVecA);
      this.targetYaw = Math.atan2(wDir.x, wDir.z);
    } else if (ballWorldPos) {
      const bx = ballWorldPos.x - this.worldPos.x;
      const bz = ballWorldPos.z - this.worldPos.z;
      if (bx * bx + bz * bz > 0.04) {
        this.targetYaw = Math.atan2(bx, bz);
      }
    }

    // Shortest-angle yaw lerp
    let diff = this.targetYaw - this.facingYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.facingYaw += diff * Math.min(1, dt * 12);
    this.bodyGroup.rotation.y = this.facingYaw;

    // Ground ring highlight: pulsing chalk-yellow #ffd34d for ball carrier!
    if (this.hasBall) {
      if (this.ringMat.map !== this.shared.ringTexCarrier) {
        this.ringMat.map = this.shared.ringTexCarrier;
        this.ringMat.needsUpdate = true;
      }
      this.ringMat.color.setHex(ACCENT_YELLOW_HEX);
      this.matRim.color.setHex(ACCENT_YELLOW_HEX);
      const pulse = 1.12 + Math.sin(elapsedTime * 9.0) * 0.1;
      this.groundRing.scale.set(pulse, 1, pulse);
      this.groundRing.rotation.y = this.facingYaw;
    } else {
      if (this.ringMat.map !== this.shared.ringTexNormal) {
        this.ringMat.map = this.shared.ringTexNormal;
        this.ringMat.needsUpdate = true;
      }
      this.ringMat.color.setHex(this.teamColorHex);
      this.matRim.color.setHex(this.teamColorHex);
      this.groundRing.scale.set(0.95, 1, 0.95);
    }

    // Procedural basketball stride, dribble, jump-shot & defensive animations
    const runNorm = Math.min(1, this.speed / 6.2);
    this.animPhase += dt * (2.6 + runNorm * 10.5);
    const s = Math.sin(this.animPhase);
    const c = Math.cos(this.animPhase);

    // Jump-shot / rebound lift
    const wantJump = this.action === 'shoot' || this.action === 'dunk' || this.action === 'rebound' ? 0.52 : 0;
    this.jumpOffset += (wantJump - this.jumpOffset) * Math.min(1, dt * 14);
    const strideBob = runNorm * Math.abs(s) * 0.08;
    this.bodyGroup.position.y = this.jumpOffset + strideBob;

    // Leg swing
    this.leftLeg.rotation.x = s * 0.72 * runNorm;
    this.rightLeg.rotation.x = -s * 0.72 * runNorm;

    // Forward athletic lean
    this.torsoPivot.rotation.x = 0.08 + runNorm * 0.22;

    if (this.jumpOffset > 0.14) {
      // Textbook jump-shot gooseneck release!
      this.rightArm.rotation.set(-2.65, 0, -0.14);
      this.leftArm.rotation.set(-2.35, 0, 0.18);
      this.torsoPivot.rotation.x = -0.06;
    } else if (this.hasBall) {
      // Active dribble rhythm
      const dribblePump = Math.sin(elapsedTime * 13.5) * 0.35;
      this.rightArm.rotation.set(-0.78 + dribblePump, 0, -0.22);
      this.leftArm.rotation.set(-0.48 - s * 0.25 * runNorm, 0, 0.26);
    } else if (this.action === 'defend' || (!this.hasBall && runNorm < 0.35)) {
      // Active defensive / ready stance with raised hands
      this.leftArm.rotation.set(-0.82 + c * 0.12, 0, 0.38);
      this.rightArm.rotation.set(-0.82 - c * 0.12, 0, -0.38);
    } else {
      // Running arm swing
      this.leftArm.rotation.set(-s * 0.68 * runNorm, 0, 0.14);
      this.rightArm.rotation.set(s * 0.68 * runNorm, 0, -0.14);
    }

    // Crisp directional flat cel ground shadow projected opposite sunDir
    const sx = -sunDir.x * (0.48 + this.jumpOffset * 0.65);
    const sz = -sunDir.z * (0.48 + this.jumpOffset * 0.65);
    const shScale = Math.max(0.65, 1.0 - this.jumpOffset * 0.32);
    this.shadowDisc.position.set(sx, 0.014, sz);
    this.shadowDisc.scale.set(shScale * 1.05, 1, shScale * 1.48);
    this.shadowDisc.rotation.y = Math.atan2(-sunDir.x, -sunDir.z);
  }

  getHeadWorldPos(out = new THREE.Vector3()) {
    const sc = POS_HEIGHT_SCALE[this.posCode] || 1.0;
    return out.set(this.worldPos.x, this.worldPos.y + 1.98 * sc + this.jumpOffset, this.worldPos.z);
  }

  dispose() {
    if (this._jerseyTex) this._jerseyTex.dispose();
    for (const m of [
      this.matSkin,
      this.matHair,
      this.matJersey,
      this.matShorts,
      this.matShoe,
      this.matShoeAccent,
      this.matRim,
      this.matHeadband,
      this.ringMat,
      this.shadowMat,
    ]) {
      try { m.dispose(); } catch (_) {}
    }
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpProj = new THREE.Vector3();
const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();

/**
 * Shared procedural geometries & textures reused across all 10 PlayerAvatar3D instances.
 */
function createSharedPlayerAssets(gradientMap) {
  const groundRing = new THREE.PlaneGeometry(1.45, 1.45);
  groundRing.rotateX(-Math.PI / 2);

  const shadowDisc = new THREE.CircleGeometry(0.46, 20);
  shadowDisc.rotateX(-Math.PI / 2);

  return {
    gradientMap,
    ringTexNormal: createGroundRingTexture(false),
    ringTexCarrier: createGroundRingTexture(true),
    geoms: {
      pelvis: new THREE.BoxGeometry(0.42, 0.24, 0.26),
      torso: new THREE.BoxGeometry(0.46, 0.56, 0.28),
      neck: new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8),
      head: new THREE.SphereGeometry(0.165, 14, 12),
      hairCap: new THREE.SphereGeometry(0.178, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairSpikes: new THREE.ConeGeometry(0.15, 0.22, 6),
      headband: new THREE.CylinderGeometry(0.172, 0.172, 0.045, 14, 1, true),
      shoulder: new THREE.SphereGeometry(0.085, 10, 8),
      armUpper: new THREE.CylinderGeometry(0.068, 0.058, 0.28, 8),
      armLower: new THREE.CylinderGeometry(0.055, 0.048, 0.28, 8),
      wristband: new THREE.CylinderGeometry(0.056, 0.056, 0.055, 8),
      shortsLeg: new THREE.CylinderGeometry(0.11, 0.1, 0.34, 8),
      calf: new THREE.CylinderGeometry(0.068, 0.052, 0.44, 8),
      shoe: new THREE.BoxGeometry(0.135, 0.14, 0.29),
      shoeCollar: new THREE.BoxGeometry(0.145, 0.06, 0.18),
      groundRing,
      shadowDisc,
    },
    dispose() {
      this.ringTexNormal.dispose();
      this.ringTexCarrier.dispose();
      for (const g of Object.values(this.geoms)) g.dispose();
    },
  };
}

/**
 * 2D-Styled 3D Confetti Burst System:
 * Flat-shaded, bold-outlined rectangular paper slips tumbling in team colors & gold.
 */
class ComicConfettiSystem {
  constructor(scene, maxCount = 140) {
    this.maxCount = maxCount;
    this.particles = [];
    this.tex = createConfettiTexture();
    this.geo = new THREE.PlaneGeometry(0.24, 0.13);
    this.mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, maxCount);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
  }

  burst(origin, colors, count = 65) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxCount) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 5.2;
      const up = 3.2 + Math.random() * 4.8;
      this.particles.push({
        pos: origin.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.4)),
        vel: new THREE.Vector3(Math.cos(angle) * spd, up, Math.sin(angle) * spd),
        rot: new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28),
        rVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        life: 0,
        maxLife: 1.5 + Math.random() * 1.2,
        scale: 0.75 + Math.random() * 0.65,
        color: colors[i % colors.length],
      });
    }
  }

  update(dt, floorY) {
    if (!this.particles.length) {
      this.mesh.count = 0;
      this.mesh.visible = false;
      return;
    }

    let alive = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      // Fluttering paper gravity & air drag
      p.vel.y -= 7.4 * dt;
      p.vel.multiplyScalar(1 - Math.min(0.2, dt * 1.45));
      p.pos.addScaledVector(p.vel, dt);
      p.pos.x += Math.sin(p.life * 9.0 + i) * 0.45 * dt;
      if (p.pos.y < floorY + 0.05) {
        p.pos.y = floorY + 0.05;
        p.vel.y *= -0.15;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
      }

      p.rot.x += p.rVel.x * dt;
      p.rot.y += p.rVel.y * dt;
      p.rot.z += p.rVel.z * dt;

      const fade = p.life > p.maxLife * 0.75 ? 1 - (p.life - p.maxLife * 0.75) / (p.maxLife * 0.25) : 1;
      const sc = p.scale * Math.max(0.05, fade);
      _tmpQuat.setFromEuler(p.rot);
      _tmpScale.set(sc, sc, sc);
      _tmpMat4.compose(p.pos, _tmpQuat, _tmpScale);
      this.mesh.setMatrixAt(alive, _tmpMat4);
      this.mesh.setColorAt(alive, _tmpColor.setHex(p.color));
      alive++;
    }

    this.mesh.count = alive;
    this.mesh.visible = alive > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
  }
}

/**
 * 2D Screen-Edge Dark-Ink Manga Speedlines Overlay Canvas.
 * Sharp radial spikes bursting inward from viewport edges at 12fps comic cadence.
 */
class MangaSpeedlinesOverlay {
  constructor(container) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'court-speedlines-canvas';
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '2';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.intensity = 0;
    this.duration = 0.7;
    this.timer = 0;
    this.lastStep = -1;
    this.accentHex = '#ffd34d';
  }

  resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.floor(width * dpr));
    const h = Math.max(2, Math.floor(height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.lastStep = -1;
    }
  }

  trigger(durationSec = 0.75, accentHex = '#ffd34d') {
    this.duration = Math.max(0.25, durationSec);
    this.timer = this.duration;
    this.intensity = 1.0;
    this.accentHex = accentHex;
    this.lastStep = -1;
  }

  update(dt, elapsedTime) {
    if (this.timer <= 0) {
      if (this.intensity > 0) {
        this.intensity = 0;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
      return;
    }

    this.timer = Math.max(0, this.timer - dt);
    this.intensity = Math.min(1, this.timer / this.duration);

    // Crisp 12fps comic animation cadence
    const step = Math.floor(elapsedTime * 12.0);
    if (step === this.lastStep && this.timer > 0) return;
    this.lastStep = step;

    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (this.intensity <= 0.02) return;

    const cx = W * 0.5;
    const cy = H * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.08;
    const innerBase = Math.min(W, H) * (0.36 + (1 - this.intensity) * 0.24);
    const spikes = 76;

    // Seeded pseudo-random per comic step
    let s = (step * 9781 + 4129) | 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) | 0;
      return ((s >>> 0) % 10000) / 10000;
    };

    ctx.save();
    ctx.globalAlpha = Math.min(0.92, this.intensity * 1.15);

    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI * 2 + (rnd() - 0.5) * 0.045;
      const reach = innerBase * (0.76 + rnd() * 0.52);
      const halfAngle = 0.008 + rnd() * 0.017;

      const tipX = cx + Math.cos(a) * reach;
      const tipY = cy + Math.sin(a) * reach;
      const b1X = cx + Math.cos(a - halfAngle) * outerR;
      const b1Y = cy + Math.sin(a - halfAngle) * outerR;
      const b2X = cx + Math.cos(a + halfAngle) * outerR;
      const b2Y = cy + Math.sin(a + halfAngle) * outerR;

      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(b1X, b1Y);
      ctx.lineTo(b2X, b2Y);
      ctx.closePath();

      const pick = rnd();
      ctx.fillStyle = pick > 0.86 ? this.accentHex : pick > 0.78 ? '#fbf0d9' : '#0d1430';
      ctx.fill();
    }
    ctx.restore();
  }

  dispose() {
    if (this.canvas.parentElement) this.canvas.parentElement.removeChild(this.canvas);
  }
}

/**
 * Main MatchRenderer3D class matching the frozen frontend/coordinator API contract.
 */
export class MatchRenderer3D {
  constructor({
    container,
    venueId = 'lnsy_j_east',
    plateMode = 'dusk',
    risograph = true,
    cameraMode = 'broadcast',
    onFrame = null,
  } = {}) {
    this.container = container;
    this.venueId = venueId || 'lnsy_j_east';
    this.plateMode = RISO_PLATES[plateMode] ? plateMode : 'dusk';
    this.risographEnabled = risograph !== false;
    this.cameraMode = ['broadcast', 'vertical', 'hero'].includes(cameraMode) ? cameraMode : 'broadcast';
    this.onFrame = typeof onFrame === 'function' ? onFrame : null;

    this._initialized = false;
    this._disposed = false;
    this._rafId = null;
    this._resizeObserver = null;
    this._onWindowResize = null;
    this._lastTime = 0;
    this._elapsed = 0;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.campusHandle = null;
    this.risoPipeline = null;
    this.venue = null;

    this.gradientMap = null;
    this.sharedPlayerAssets = null;
    this.players = [];
    this.playerById = new Map();

    // Basketball & target markers
    this.ballGroup = null;
    this.ballMesh = null;
    this.ballOutline = null;
    this.ballShadow = null;
    this.ballTex = null;
    this.targetRing = null;
    this.targetRingTex = null;
    this.rimRippleMesh = null;
    this.rimRippleTimer = 0;
    this.confetti = null;
    this.speedlines = null;

    // Live match state
    this.latestSnapshot = null;
    this.homeColorHex = parseColorHex(DEFAULT_HOME_COLOR);
    this.awayColorHex = parseColorHex(DEFAULT_AWAY_COLOR);
    this.possessionSide = 'home';

    this.ballState = {
      simX: 0,
      simY: 1.1,
      simZ: 0,
      targetSimX: 0,
      targetSimY: 1.1,
      targetSimZ: 0,
      worldPos: new THREE.Vector3(),
      carrierId: null,
      state: 'dribble',
      showTargetRing: false,
      ringSimX: 0,
      ringSimZ: 0,
    };

    // Smooth camera state
    this._camPos = new THREE.Vector3();
    this._camTarget = new THREE.Vector3();
    this._camInitialized = false;
    this._camPunch = 0;
    this._viewW = 1280;
    this._viewH = 720;
  }

  async init() {
    if (this._initialized || this._disposed) return;
    if (!this.container) throw new Error('MatchRenderer3D requires a DOM container element.');

    // Ensure container can host positioned overlay canvas
    const computedPos = window.getComputedStyle ? window.getComputedStyle(this.container).position : '';
    if (!computedPos || computedPos === 'static') {
      this.container.style.position = 'relative';
    }

    const rect = this.container.getBoundingClientRect();
    this._viewW = Math.max(2, Math.round(rect.width || this.container.clientWidth || window.innerWidth || 1280));
    this._viewH = Math.max(2, Math.round(rect.height || this.container.clientHeight || window.innerHeight || 720));

    // Create WebGLRenderer safely (handles software/SwiftShader gracefully)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this._viewW, this._viewH, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.risographEnabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xd9382c, 260, 980);

    this.camera = new THREE.PerspectiveCamera(46, this._viewW / this._viewH, 0.35, 3400);

    // 1. Build authentic LNSY Campus 3D world (medium shadow map for 60fps & crisp look)
    this.campusHandle = buildLnsyCampusScene({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      shadowQuality: 'medium',
      includeCity: true,
      includeSection: false,
    });
    this.venue = this.campusHandle.getVenue(this.venueId);

    // 2. Attach 4-Plate Risograph cel-shading & screenprint post-processing pipeline
    this.risoPipeline = new RisographPipeline({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      campusHandle: this.campusHandle,
      plateMode: this.plateMode,
      enabled: this.risographEnabled,
    });
    this.risoPipeline.resize(this._viewW, this._viewH);

    // 3. Build 10 stylized sports-manga 3D players (5 Home + 5 Away)
    this.gradientMap = createToonGradientMap();
    this.sharedPlayerAssets = createSharedPlayerAssets(this.gradientMap);
    this._buildPlayers();

    // 4. Build cel-shaded 3D basketball, dashed target ring, rim ripple & confetti
    this._buildBasketballAndVfx();

    // 5. Mount 2D screen-edge manga speedlines overlay
    this.speedlines = new MangaSpeedlinesOverlay(this.container);
    this.speedlines.resize(this._viewW, this._viewH);

    // Seed initial pre-tipoff formation so first frame is immediately alive
    this._seedDefaultTipoff();

    // Snap camera immediately to selected venue & mode
    this._updateCamera(1.0, true);

    // Observe container resizing
    this._onWindowResize = () => this._handleResize();
    window.addEventListener('resize', this._onWindowResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this._handleResize());
      this._resizeObserver.observe(this.container);
    }

    this._initialized = true;
    this._lastTime = performance.now();
    this._loop(this._lastTime);
  }

  _buildPlayers() {
    const homeNums = [7, 11, 3, 15, 24];
    const awayNums = [1, 10, 23, 34, 55];

    for (let i = 0; i < 5; i++) {
      const p = new PlayerAvatar3D(i, 'home', this.sharedPlayerAssets);
      p.setIdentity({ playerId: `home_${i}`, jerseyNum: homeNums[i], pos: POSITIONS[i], teamColor: this.homeColorHex });
      this.scene.add(p.root);
      this.players.push(p);
    }
    for (let i = 0; i < 5; i++) {
      const p = new PlayerAvatar3D(i, 'away', this.sharedPlayerAssets);
      p.setIdentity({ playerId: `away_${i}`, jerseyNum: awayNums[i], pos: POSITIONS[i], teamColor: this.awayColorHex });
      this.scene.add(p.root);
      this.players.push(p);
    }
  }

  _buildBasketballAndVfx() {
    // Cel-shaded hand-inked basketball (radius 0.145m slightly stylized for broadcast legibility)
    this.ballGroup = new THREE.Group();
    this.ballGroup.name = 'CelBasketball';

    this.ballTex = createBasketballTexture();
    const ballGeo = new THREE.SphereGeometry(0.16, 18, 14);
    const ballMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: this.ballTex,
      gradientMap: this.gradientMap,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballGroup.add(this.ballMesh);

    // Bold deep-navy inverted-hull comic outline around the basketball
    const outlineMat = createStickerRimMaterial(INK_HEX, 0.028);
    this.ballOutline = new THREE.Mesh(ballGeo, outlineMat);
    this.ballGroup.add(this.ballOutline);
    this.scene.add(this.ballGroup);

    // Flat directional ground shadow for the ball
    const shGeo = new THREE.CircleGeometry(0.22, 16);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      color: INK_HEX,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -5,
    });
    this.ballShadow = new THREE.Mesh(shGeo, shMat);
    this.scene.add(this.ballShadow);

    // Dashed chalk-yellow target landing ring on the court floor
    this.targetRingTex = createDashedRingTexture();
    const trGeo = new THREE.PlaneGeometry(1.55, 1.55);
    trGeo.rotateX(-Math.PI / 2);
    const trMat = new THREE.MeshBasicMaterial({
      map: this.targetRingTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
    });
    this.targetRing = new THREE.Mesh(trGeo, trMat);
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);

    // Rim swish / impact ripple ring mounted dynamically at the active campus hoop rim
    const rimGeo = new THREE.RingGeometry(0.24, 0.56, 24);
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshBasicMaterial({
      color: ACCENT_YELLOW_HEX,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.rimRippleMesh = new THREE.Mesh(rimGeo, rimMat);
    this.rimRippleMesh.visible = false;
    this.scene.add(this.rimRippleMesh);

    // Flat-shaded bold-outlined paper slip confetti system
    this.confetti = new ComicConfettiSystem(this.scene, 140);
  }

  _seedDefaultTipoff() {
    const homeCoords = [
      [-4.2, 0.0],
      [-2.0, -4.2],
      [-2.2, 4.4],
      [-6.5, -2.5],
      [-1.0, 0.2],
    ];
    const awayCoords = [
      [4.5, 0.2],
      [2.4, 4.0],
      [2.6, -4.1],
      [6.4, 2.4],
      [1.0, -0.2],
    ];
    for (let i = 0; i < 5; i++) {
      this.players[i].simX = this.players[i].targetSimX = homeCoords[i][0];
      this.players[i].simZ = this.players[i].targetSimZ = homeCoords[i][1];
      this.players[i].hasBall = i === 0;
    }
    for (let i = 0; i < 5; i++) {
      this.players[5 + i].simX = this.players[5 + i].targetSimX = awayCoords[i][0];
      this.players[5 + i].simZ = this.players[5 + i].targetSimZ = awayCoords[i][1];
      this.players[5 + i].hasBall = false;
    }
    this.ballState.simX = this.ballState.targetSimX = homeCoords[0][0] + 0.35;
    this.ballState.simZ = this.ballState.targetSimZ = homeCoords[0][1];
    this.ballState.simY = this.ballState.targetSimY = 1.0;
    this.ballState.carrierId = 'home_0';
    this.ballState.state = 'dribble';
  }

  _handleResize() {
    if (!this._initialized || this._disposed || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width || this.container.clientWidth || 2));
    const h = Math.max(2, Math.round(rect.height || this.container.clientHeight || 2));
    if (w === this._viewW && h === this._viewH) return;
    this._viewW = w;
    this._viewH = h;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.risoPipeline) this.risoPipeline.resize(w, h);
    if (this.speedlines) this.speedlines.resize(w, h);
  }

  applySnapshot(snapshot) {
    if (!snapshot || this._disposed) return;
    this.latestSnapshot = snapshot;

    // Optional venue / plate sync if snapshot carries them explicitly
    if (snapshot.homeTeam && snapshot.homeTeam.color) {
      this.homeColorHex = parseColorHex(snapshot.homeTeam.color, DEFAULT_HOME_COLOR);
    } else if (snapshot.homeColor) {
      this.homeColorHex = parseColorHex(snapshot.homeColor, DEFAULT_HOME_COLOR);
    }
    if (snapshot.awayTeam && snapshot.awayTeam.color) {
      this.awayColorHex = parseColorHex(snapshot.awayTeam.color, DEFAULT_AWAY_COLOR);
    } else if (snapshot.awayColor) {
      this.awayColorHex = parseColorHex(snapshot.awayColor, DEFAULT_AWAY_COLOR);
    }
    if (snapshot.possession === 'home' || snapshot.possession === 'away') {
      this.possessionSide = snapshot.possession;
    }

    // Flatten players array (supports flat array[10] or { home: [], away: [] })
    let rawPlayers = [];
    if (Array.isArray(snapshot.players)) {
      rawPlayers = snapshot.players;
    } else if (snapshot.players && (Array.isArray(snapshot.players.home) || Array.isArray(snapshot.players.away))) {
      rawPlayers = [
        ...(snapshot.players.home || []).map((p) => ({ ...p, side: 'home' })),
        ...(snapshot.players.away || []).map((p) => ({ ...p, side: 'away' })),
      ];
    }

    const ball = snapshot.ball || null;
    const carrierId = ball && ball.carrierId != null ? String(ball.carrierId) : null;

    const homeList = [];
    const awayList = [];
    for (let i = 0; i < rawPlayers.length; i++) {
      const rp = rawPlayers[i];
      const side = rp.side || rp.teamSide || (i < 5 ? 'home' : 'away');
      if (side === 'home') homeList.push(rp);
      else awayList.push(rp);
    }

    this.playerById.clear();
    const syncSlot = (avatar, rp, defaultColorHex) => {
      if (!rp) return;
      const pid = rp.id != null ? String(rp.id) : avatar.playerId;
      const jersey = rp.jerseyNum ?? rp.number ?? rp.jersey ?? avatar.jerseyNum;
      const pos = rp.pos || rp.position || avatar.posCode;
      const col = rp.teamColor || defaultColorHex;
      avatar.setIdentity({ playerId: pid, jerseyNum: jersey, pos, teamColor: col });

      if (typeof rp.x === 'number' && Number.isFinite(rp.x)) {
        avatar.targetSimX = Math.max(-14.3, Math.min(14.3, rp.x));
      }
      if (typeof rp.z === 'number' && Number.isFinite(rp.z)) {
        avatar.targetSimZ = Math.max(-7.8, Math.min(7.8, rp.z));
      }

      avatar.hasBall = Boolean(rp.hasBall) || (carrierId !== null && pid === carrierId);
      avatar.action = rp.action || rp.state || (avatar.hasBall ? 'dribble' : 'idle');
      this.playerById.set(pid, avatar);
    };

    for (let i = 0; i < 5; i++) {
      syncSlot(this.players[i], homeList[i], this.homeColorHex);
      syncSlot(this.players[5 + i], awayList[i], this.awayColorHex);
    }

    // Update ball target & flight ring
    if (ball) {
      if (typeof ball.x === 'number' && Number.isFinite(ball.x)) this.ballState.targetSimX = ball.x;
      if (typeof ball.y === 'number' && Number.isFinite(ball.y)) this.ballState.targetSimY = Math.max(0.16, ball.y);
      if (typeof ball.z === 'number' && Number.isFinite(ball.z)) this.ballState.targetSimZ = ball.z;
      this.ballState.carrierId = carrierId;
      this.ballState.state = ball.state || 'dribble';

      const inAir = ball.state === 'pass' || ball.state === 'shot' || ball.state === 'rebound';
      if (inAir && typeof ball.targetX === 'number' && typeof ball.targetZ === 'number') {
        this.ballState.showTargetRing = true;
        this.ballState.ringSimX = ball.targetX;
        this.ballState.ringSimZ = ball.targetZ;
      } else {
        this.ballState.showTargetRing = false;
      }
    }
  }

  triggerShotVfx(shotEvent = {}) {
    if (!this._initialized || this._disposed || !this.venue) return;

    const side = shotEvent.side || this.possessionSide || 'home';
    const attackSign = side === 'home' ? 1 : -1;
    const rimPos = getVenueRimWorld(this.venue, attackSign, _tmpVecA);
    const made = shotEvent.made !== false;
    const points = Number(shotEvent.points) || 2;
    const isBigPlay = Boolean(shotEvent.buzzerBeater || shotEvent.isDunk || shotEvent.zone === 'dunk' || (made && points >= 3));
    const teamColor = side === 'home' ? this.homeColorHex : this.awayColorHex;

    // Position expanding cel rim ripple right around the REAL LNSY campus rim
    if (this.rimRippleMesh) {
      this.rimRippleMesh.position.copy(rimPos);
      this.rimRippleMesh.position.y -= 0.04;
      this.rimRippleMesh.material.color.setHex(made ? ACCENT_YELLOW_HEX : 0xf2452b);
      this.rimRippleMesh.scale.set(0.6, 0.6, 0.6);
      this.rimRippleMesh.visible = true;
      this.rimRippleTimer = made ? 0.55 : 0.34;
    }

    if (made) {
      // Flat-shaded bold-outlined tumbling paper confetti!
      const palette = [teamColor, ACCENT_YELLOW_HEX, PAPER_HEX, teamColor];
      const count = isBigPlay ? 85 : 42;
      if (this.confetti) {
        this.confetti.burst(rimPos, palette, count);
      }
      if (isBigPlay) {
        // 1-2 frame high-contrast --ink/--paper impact flash + radial speedlines!
        if (this.risoPipeline) this.risoPipeline.triggerImpactFlash(0.085);
        if (this.speedlines) this.speedlines.trigger(0.75, '#ffd34d');
        this._camPunch = 1.0;
      } else if (this.speedlines) {
        this.speedlines.trigger(0.38, '#fbf0d9');
      }
    } else if (this.confetti) {
      // Subtle 14-slip clank sparks on missed shot
      this.confetti.burst(rimPos, [PAPER_HEX, INK_HEX], 14);
    }
  }

  triggerCutinVfx() {
    if (!this._initialized || this._disposed) return;
    if (this.risoPipeline) this.risoPipeline.triggerImpactFlash(0.095);
    if (this.speedlines) this.speedlines.trigger(1.05, '#ffd34d');
    this._camPunch = 1.2;
  }

  setVenue(venueId) {
    if (!venueId) return;
    this.venueId = venueId;
    if (this.campusHandle) {
      this.venue = this.campusHandle.getVenue(venueId);
      this._camInitialized = false;
      this._updateCamera(1.0, true);
      if (this.campusHandle.campus && this.campusHandle.campus.markShadowDirty) {
        this.campusHandle.campus.markShadowDirty();
      }
    }
  }

  setPlateMode(plateMode) {
    if (!RISO_PLATES[plateMode]) return;
    this.plateMode = plateMode;
    if (this.risoPipeline) {
      this.risoPipeline.setPlateMode(plateMode);
    }
  }

  setRisograph(enabled) {
    this.risographEnabled = Boolean(enabled);
    if (this.risoPipeline) {
      this.risoPipeline.setEnabled(this.risographEnabled);
    }
    const rimW = this.risographEnabled ? 0.044 : 0.022;
    for (const p of this.players) {
      if (p.matRim && p.matRim.userData._rimWidth) {
        p.matRim.userData._rimWidth.value = rimW;
      }
    }
  }

  setCameraMode(mode) {
    if (!['broadcast', 'vertical', 'hero'].includes(mode)) return;
    this.cameraMode = mode;
  }

  projectSimToScreen(simX, simY = 0, simZ = 0) {
    if (!this._initialized || !this.camera || !this.venue) {
      return { x: 0, y: 0, visible: false };
    }
    const world = mapSimToVenueWorld(this.venue, simX, simY, simZ, _tmpVecB);
    return this._projectWorldToScreen(world);
  }

  _projectWorldToScreen(worldVec) {
    _tmpProj.copy(worldVec).project(this.camera);
    const inFront = _tmpProj.z >= -1 && _tmpProj.z <= 1;
    const x = (_tmpProj.x * 0.5 + 0.5) * this._viewW;
    const y = (-_tmpProj.y * 0.5 + 0.5) * this._viewH;
    const visible = inFront && x >= -80 && x <= this._viewW + 80 && y >= -80 && y <= this._viewH + 80;
    return { x, y, visible };
  }

  getBallScreenPos() {
    if (!this._initialized || !this.camera) {
      return { x: 0, y: 0, visible: false };
    }
    return this._projectWorldToScreen(this.ballState.worldPos);
  }

  _updateBall(dt, elapsedTime, sunDir) {
    const b = this.ballState;
    const smooth = 1 - Math.exp(-Math.min(0.1, dt) * 18.0);
    b.simX += (b.targetSimX - b.simX) * smooth;
    b.simY += (b.targetSimY - b.simY) * smooth;
    b.simZ += (b.targetSimZ - b.simZ) * smooth;

    let displaySimY = b.simY;
    let displaySimX = b.simX;
    let displaySimZ = b.simZ;

    // When dribbling, sync realistic bounce height near carrier's right hand
    if (b.state === 'dribble' && b.carrierId && this.playerById.has(b.carrierId)) {
      const carrier = this.playerById.get(b.carrierId);
      const bounce = Math.abs(Math.sin(elapsedTime * 6.75));
      displaySimY = 0.16 + bounce * 0.94;
      displaySimX = carrier.simX + (carrier.side === 'home' ? 0.34 : -0.34);
      displaySimZ = carrier.simZ + 0.24;
    }

    mapSimToVenueWorld(this.venue, displaySimX, displaySimY, displaySimZ, b.worldPos);

    // Clamp shot trajectory endpoints cleanly onto the REAL LNSY hoop rim center!
    if (b.state === 'shot' && Math.abs(b.simX) > 10.6 && Math.abs(b.simZ) < 1.35) {
      const rimTarget = getVenueRimWorld(this.venue, b.simX >= 0 ? 1 : -1, _tmpVecA);
      const pull = Math.min(1, Math.max(0, (Math.abs(b.simX) - 10.6) / 1.85));
      b.worldPos.x = THREE.MathUtils.lerp(b.worldPos.x, rimTarget.x, pull * 0.72);
      b.worldPos.z = THREE.MathUtils.lerp(b.worldPos.z, rimTarget.z, pull * 0.72);
    }

    this.ballGroup.position.copy(b.worldPos);

    // Spin ball briskly on shots/passes, rhythmically during dribble
    const spinRate = b.state === 'shot' ? 12.0 : b.state === 'pass' ? 9.0 : 4.5;
    this.ballMesh.rotation.x += dt * spinRate;
    this.ballMesh.rotation.z -= dt * spinRate * 0.65;

    // Ground shadow directly beneath ball offset along sun ray
    const altitude = Math.max(0, b.worldPos.y - this.venue.surfaceY);
    const shScale = Math.max(0.42, 1.0 - altitude * 0.12);
    this.ballShadow.position.set(
      b.worldPos.x - sunDir.x * altitude * 0.35,
      this.venue.surfaceY + 0.018,
      b.worldPos.z - sunDir.z * altitude * 0.35
    );
    this.ballShadow.scale.set(shScale, 1, shScale);

    // Dashed chalk-yellow target landing ring for passes/shots/rebounds
    if (b.showTargetRing) {
      mapSimToVenueWorld(this.venue, b.ringSimX, 0, b.ringSimZ, _tmpVecA);
      this.targetRing.position.set(_tmpVecA.x, this.venue.surfaceY + 0.028, _tmpVecA.z);
      this.targetRing.rotation.y = elapsedTime * 2.2;
      const ringPulse = 0.92 + Math.sin(elapsedTime * 11.0) * 0.1;
      this.targetRing.scale.set(ringPulse, 1, ringPulse);
      this.targetRing.visible = true;
    } else {
      this.targetRing.visible = false;
    }

    // Rim swish / clank ripple decay
    if (this.rimRippleTimer > 0 && this.rimRippleMesh) {
      this.rimRippleTimer = Math.max(0, this.rimRippleTimer - dt);
      const t = 1 - this.rimRippleTimer / 0.55;
      const sc = 0.65 + t * 2.1;
      this.rimRippleMesh.scale.set(sc, sc, sc);
      this.rimRippleMesh.material.opacity = Math.max(0, (1 - t) * 0.92);
      if (this.rimRippleTimer <= 0) this.rimRippleMesh.visible = false;
    }
  }

  _updateCamera(dt, instant = false) {
    if (!this.venue || !this.camera) return;

    const v = this.venue;
    const bPos = this.ballState.worldPos;
    const ballSimX = this.ballState.simX;
    const ballSimZ = this.ballState.simZ;

    // Punch zoom decay on clutch plays & cut-ins
    if (this._camPunch > 0) {
      this._camPunch = Math.max(0, this._camPunch - dt * 2.4);
    }

    const desiredPos = _tmpVecA;
    const desiredTarget = _tmpVecB;

    if (this.cameraMode === 'broadcast') {
      // Elevated TV broadcast angle framing the FULL real LNSY court + iconic campus architecture!
      // On J-East/J-West: camera sits inside the south plane-tree line looking North at Main Building & Dome!
      // On L-NE: camera sits on the open East road looking West at the 6x15m Floodlights & Gymnasium!
      if (v.alongX) {
        const panX = THREE.MathUtils.clamp((bPos.x - v.cx) * 0.38, -5.6, 5.6);
        const punchZoom = this._camPunch * 1.6;
        desiredPos.set(v.cx + panX, v.surfaceY + 10.6 - punchZoom * 0.35, v.cz + 14.2 - punchZoom);
        desiredTarget.set(v.cx + panX * 0.85, v.surfaceY + 1.45, v.cz - 1.2);
      } else {
        const panZ = THREE.MathUtils.clamp((bPos.z - v.cz) * 0.38, -4.4, 4.4);
        const punchZoom = this._camPunch * 1.4;
        desiredPos.set(v.cx + 13.4 - punchZoom, v.surfaceY + 10.2 - punchZoom * 0.3, v.cz + panZ);
        desiredTarget.set(v.cx - 1.1, v.surfaceY + 1.35, v.cz + panZ * 0.85);
      }
      this.camera.fov += (46 - this.camera.fov) * (instant ? 1 : Math.min(1, dt * 6));
    } else if (this.cameraMode === 'vertical') {
      // Baseline NBA 2K-style elevated behind-offense view looking down the length of the court
      const atkSign = this.possessionSide === 'away' ? -1 : 1;
      const latFollow = THREE.MathUtils.clamp(ballSimZ * 0.28, -2.2, 2.2);
      if (v.alongX) {
        const backX = v.cx - atkSign * (v.length * 0.5 + 6.4);
        desiredPos.set(backX, v.surfaceY + 9.4, v.cz + latFollow);
        desiredTarget.set(v.cx + atkSign * 5.2, v.surfaceY + 1.5, v.cz + latFollow * 0.45);
      } else {
        // On L-NE: +simX is North (-Z), so behind Home offense is South (+Z)
        const backZ = v.cz + atkSign * (v.length * 0.5 + 6.2);
        desiredPos.set(v.cx + latFollow, v.surfaceY + 8.8, backZ);
        desiredTarget.set(v.cx + latFollow * 0.45, v.surfaceY + 1.4, v.cz - atkSign * 4.6);
      }
      this.camera.fov += (48 - this.camera.fov) * (instant ? 1 : Math.min(1, dt * 6));
    } else {
      // 'hero' mode: dynamic lower-angle sports-manga action cam following ball-carrier!
      const focusX = bPos.x;
      const focusZ = bPos.z;
      const focusY = Math.max(v.surfaceY + 1.2, Math.min(v.surfaceY + 3.4, bPos.y));
      const punchZoom = this._camPunch * 1.4;

      if (v.alongX) {
        const sideOffset = ballSimX >= 0 ? -3.2 : 3.2;
        desiredPos.set(
          THREE.MathUtils.clamp(focusX + sideOffset, v.cx - v.length * 0.58, v.cx + v.length * 0.58),
          v.surfaceY + 4.1 - punchZoom * 0.25,
          v.cz + 9.2 - punchZoom * 0.8
        );
        desiredTarget.set(focusX, focusY + 0.55, focusZ - 0.8);
      } else {
        const sideOffset = ballSimX >= 0 ? 3.0 : -3.0;
        desiredPos.set(
          v.cx + 8.6 - punchZoom * 0.8,
          v.surfaceY + 3.9 - punchZoom * 0.25,
          THREE.MathUtils.clamp(focusZ + sideOffset, v.cz - v.length * 0.58, v.cz + v.length * 0.58)
        );
        desiredTarget.set(focusX - 0.8, focusY + 0.55, focusZ);
      }
      this.camera.fov += (50 - this.camera.fov) * (instant ? 1 : Math.min(1, dt * 6));
    }

    this.camera.updateProjectionMatrix();

    if (instant || !this._camInitialized) {
      this._camPos.copy(desiredPos);
      this._camTarget.copy(desiredTarget);
      this._camInitialized = true;
    } else {
      const k = 1 - Math.exp(-Math.min(0.1, dt) * 4.8);
      this._camPos.lerp(desiredPos, k);
      this._camTarget.lerp(desiredTarget, k);
    }

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camTarget);
  }

  _loop = (now) => {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(this._loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    this._elapsed += dt;

    const plate = RISO_PLATES[this.plateMode] || RISO_PLATES.dusk;
    const sunDir = plate.sunDir;

    // 1. Update ball & target ring
    this._updateBall(dt, this._elapsed, sunDir);

    // 2. Update all 10 cel-shaded players
    for (let i = 0; i < this.players.length; i++) {
      this.players[i].update(dt, this._elapsed, this.venue, sunDir, this.ballState.worldPos);
    }

    // 3. Update tumbling comic confetti & manga speedlines
    if (this.confetti) this.confetti.update(dt, this.venue.surfaceY);
    if (this.speedlines) this.speedlines.update(dt, this._elapsed);

    // 4. Update smooth camera & campus tree LOD
    this._updateCamera(dt, false);
    if (this.campusHandle) this.campusHandle.update(this.camera.position);

    // 5. Render 4-Plate Risograph cel world (or realistic campus when risograph=false)
    if (this.risoPipeline) {
      this.risoPipeline.render(dt, this._elapsed);
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // 6. Emit diegetic HUD projection payload to frontend callback
    if (this.onFrame) {
      const ballScreen = this.getBallScreenPos();
      const playersScreen = this.players.map((p) => {
        const headPos = p.getHeadWorldPos(_tmpVecA);
        const headScr = this._projectWorldToScreen(headPos);
        const feetScr = this._projectWorldToScreen(p.worldPos);
        return {
          id: p.playerId,
          side: p.side,
          jerseyNum: p.jerseyNum,
          hasBall: p.hasBall,
          x: headScr.x,
          y: headScr.y,
          visible: headScr.visible,
          headX: headScr.x,
          headY: headScr.y,
          feetX: feetScr.x,
          feetY: feetScr.y,
        };
      });

      this.onFrame({
        dt,
        time: this._elapsed,
        ballScreen,
        playersScreen,
        cameraMode: this.cameraMode,
        venueId: this.venueId,
        plateMode: this.plateMode,
        risograph: this.risographEnabled,
      });
    }
  };

  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._onWindowResize) {
      window.removeEventListener('resize', this._onWindowResize);
      this._onWindowResize = null;
    }

    for (const p of this.players) p.dispose();
    this.players = [];
    this.playerById.clear();

    if (this.sharedPlayerAssets) {
      this.sharedPlayerAssets.dispose();
      this.sharedPlayerAssets = null;
    }
    if (this.gradientMap) {
      this.gradientMap.dispose();
      this.gradientMap = null;
    }

    if (this.ballMesh) {
      this.ballMesh.geometry.dispose();
      this.ballMesh.material.dispose();
    }
    if (this.ballOutline) this.ballOutline.material.dispose();
    if (this.ballTex) this.ballTex.dispose();
    if (this.ballShadow) {
      this.ballShadow.geometry.dispose();
      this.ballShadow.material.dispose();
    }
    if (this.targetRing) {
      this.targetRing.geometry.dispose();
      this.targetRing.material.dispose();
    }
    if (this.targetRingTex) this.targetRingTex.dispose();
    if (this.rimRippleMesh) {
      this.rimRippleMesh.geometry.dispose();
      this.rimRippleMesh.material.dispose();
    }
    if (this.confetti) {
      this.confetti.dispose();
      this.confetti = null;
    }
    if (this.speedlines) {
      this.speedlines.dispose();
      this.speedlines = null;
    }

    if (this.risoPipeline) {
      this.risoPipeline.dispose();
      this.risoPipeline = null;
    }
    if (this.campusHandle) {
      this.campusHandle.dispose();
      this.campusHandle = null;
    }

    if (this.renderer) {
      const dom = this.renderer.domElement;
      try { this.renderer.dispose(); } catch (_) {}
      if (dom && dom.parentElement) dom.parentElement.removeChild(dom);
      this.renderer = null;
    }

    this.scene = null;
    this.camera = null;
  }
}
