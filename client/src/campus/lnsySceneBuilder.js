// ============================================================================
// COURT BOSS // Real LNSY Campus 3D Scene Builder & Verified Venue Metrics
// Wraps the vendored procedural LNSY campus (377 parts: Main Building, Dome,
// Pergola, Flag Platform, 400m Track, Football Field, Grandstand, Gymnasium,
// 6x15m Floodlights, Trees, Basketball Courts J/L/N with real 3.05m hoops).
// ============================================================================

import * as THREE from 'three';
import { COURT_SIM, LNSY_VENUES } from '../../../shared/basketball-constants.js';
import { assembleLnsyCampus } from './lnsyBundle.js';

const LOCAL_RIM_CENTER = new THREE.Vector3(1.575, 3.05, 0);
const LOCAL_BASE_ORIGIN = new THREE.Vector3(0, 0, 0);

/**
 * Extract all hoop base & rim world coordinates from a basketball site part
 * (e.g. 'site.J' or 'site.L') directly from the built InstancedMesh matrices.
 */
function extractSiteHoops(campus, sitePartId) {
  const hoopsPart = campus.PARTS.get(`${sitePartId}.hoops`);
  if (!hoopsPart || !hoopsPart.object) return [];

  hoopsPart.object.updateMatrixWorld(true);
  const rimMesh = hoopsPart.object.children.find(
    (c) => c.isInstancedMesh && c.material === campus.M.rim
  );
  if (!rimMesh) return [];

  const instMat = new THREE.Matrix4();
  const out = [];
  for (let i = 0; i < rimMesh.count; i++) {
    rimMesh.getMatrixAt(i, instMat);
    const rim = LOCAL_RIM_CENTER.clone().applyMatrix4(instMat).applyMatrix4(rimMesh.matrixWorld);
    const base = LOCAL_BASE_ORIGIN.clone().applyMatrix4(instMat).applyMatrix4(rimMesh.matrixWorld);
    out.push({ index: i, base, rim });
  }
  return out;
}

/**
 * Compute exact runtime world bounds, surface elevation, and exact rim targets
 * for lnsy_j_east, lnsy_j_west, and lnsy_l_ne directly from the built meshes.
 */
function computeVerifiedVenueMetrics(campus) {
  const metrics = {};

  // --- SITE J (East & West courts, alongX = true) ---
  const jSurfPart = campus.PARTS.get('site.J.surface');
  const jHoops = extractSiteHoops(campus, 'site.J');
  let jBox = null;
  if (jSurfPart && jSurfPart.object) {
    jSurfPart.object.updateMatrixWorld(true);
    jBox = new THREE.Box3().setFromObject(jSurfPart.object);
  }

  if (jHoops.length >= 4 && jBox) {
    const surfaceY = jBox.max.y; // exact top of court lines (~0.625m)
    const jWidth = Math.max(10, (jBox.max.z - jBox.min.z) - 1.0);
    // Sort hoops by base.x ascending: [westEndOfWest, eastEndOfWest, westEndOfEast, eastEndOfEast]
    const sorted = [...jHoops].sort((a, b) => a.base.x - b.base.x);

    const buildAlongXVenue = (id, hMinus, hPlus) => {
      const baseMeta = LNSY_VENUES[id];
      const cx = (hMinus.base.x + hPlus.base.x) * 0.5;
      const cz = (hMinus.base.z + hPlus.base.z) * 0.5;
      const length = Math.abs(hPlus.base.x - hMinus.base.x);
      return {
        ...baseMeta,
        cx,
        cz,
        y: surfaceY,
        surfaceY,
        length,
        width: jWidth,
        alongX: true,
        // Sim +X attacks East (+X world), Sim -X attacks West (-X world)
        rimPlus: hPlus.rim.clone(),
        rimMinus: hMinus.rim.clone(),
        rimHeightAboveSurface: hPlus.rim.y - surfaceY,
        hoopBases: [hMinus.base.clone(), hPlus.base.clone()],
      };
    };

    metrics.lnsy_j_west = buildAlongXVenue('lnsy_j_west', sorted[0], sorted[1]);
    metrics.lnsy_j_east = buildAlongXVenue('lnsy_j_east', sorted[2], sorted[3]);
  }

  // --- SITE L (2x2 North-South courts, alongX = false; NE court = east col, north row) ---
  const lSurfPart = campus.PARTS.get('site.L.surface');
  const lHoops = extractSiteHoops(campus, 'site.L');
  let lBox = null;
  if (lSurfPart && lSurfPart.object) {
    lSurfPart.object.updateMatrixWorld(true);
    lBox = new THREE.Box3().setFromObject(lSurfPart.object);
  }

  if (lHoops.length >= 8 && lBox) {
    const surfaceY = lBox.max.y; // exact top of court lines (~-0.25m)
    const midX = (lBox.min.x + lBox.max.x) * 0.5;
    const midZ = (lBox.min.z + lBox.max.z) * 0.5;
    // NE court: east half (x > midX) AND north half (z < midZ)
    const neHoops = lHoops
      .filter((h) => h.base.x > midX && h.base.z < midZ)
      .sort((a, b) => b.base.z - a.base.z); // [southEnd (larger z), northEnd (smaller z)]

    if (neHoops.length >= 2) {
      const hSouth = neHoops[0]; // corresponds to local -X (sim -X) under rotateY(+PI/2)
      const hNorth = neHoops[1]; // corresponds to local +X (sim +X) under rotateY(+PI/2)
      const cx = (hSouth.base.x + hNorth.base.x) * 0.5;
      const cz = (hSouth.base.z + hNorth.base.z) * 0.5;
      const length = Math.abs(hSouth.base.z - hNorth.base.z);
      const colW = (lBox.max.x - lBox.min.x) * 0.5;
      const width = Math.max(8, colW - 2.0);
      metrics.lnsy_l_ne = {
        ...LNSY_VENUES.lnsy_l_ne,
        cx,
        cz,
        y: surfaceY,
        surfaceY,
        length,
        width,
        alongX: false,
        // Under placeGeo rotateY(+PI/2): local +X -> world -Z (North), local -X -> world +Z (South)
        rimPlus: hNorth.rim.clone(),
        rimMinus: hSouth.rim.clone(),
        rimHeightAboveSurface: hNorth.rim.y - surfaceY,
        hoopBases: [hSouth.base.clone(), hNorth.base.clone()],
      };
    }
  }

  // Fallback for any venue not matched above
  for (const [id, v] of Object.entries(LNSY_VENUES)) {
    if (!metrics[id]) {
      const rimOff = Math.max(1, v.length * 0.5 - 1.575);
      const rimY = v.y + COURT_SIM.rimHeight - 0.075;
      metrics[id] = {
        ...v,
        surfaceY: v.y,
        rimPlus: v.alongX
          ? new THREE.Vector3(v.cx + rimOff, rimY, v.cz)
          : new THREE.Vector3(v.cx, rimY, v.cz - rimOff),
        rimMinus: v.alongX
          ? new THREE.Vector3(v.cx - rimOff, rimY, v.cz)
          : new THREE.Vector3(v.cx, rimY, v.cz + rimOff),
        rimHeightAboveSurface: rimY - v.y,
        hoopBases: [],
      };
    }
  }

  return metrics;
}

/**
 * Map canonical simulation coordinates (simX in [-14,14], simY >= 0, simZ in [-7.5,7.5])
 * cleanly into exact LNSY campus 3D world space for the active venue.
 *
 * For alongX = true (J-East, J-West):
 *   +simX -> +worldX (East), +simZ -> +worldZ (South)
 * For alongX = false (L-NE, rotated +90 deg around Y):
 *   +simX -> -worldZ (North), +simZ -> +worldX (East)
 */
export function mapSimToVenueWorld(venue, simX, simY = 0, simZ = 0, out = new THREE.Vector3()) {
  // Piecewise longitudinal mapping anchoring:
  //   simX = 0        -> exact midcourt center
  //   |simX| = 12.425 -> exact real campus hoop rim (L/2 - 1.575m), avoiding -33.6cm overshoot on L-NE
  //   |simX| = 14.0   -> exact real campus baseline (L/2)
  const halfLen = venue.length * 0.5;
  const rimDist = Math.max(1.0, halfLen - 1.575);
  const absX = Math.abs(simX);
  const signX = simX >= 0 ? 1 : -1;
  let localLong;
  if (absX <= COURT_SIM.hoopOffsetFromCenter) {
    localLong = (simX / COURT_SIM.hoopOffsetFromCenter) * rimDist;
  } else {
    const baselineSpan = Math.max(0.01, COURT_SIM.halfLength - COURT_SIM.hoopOffsetFromCenter);
    const t = (absX - COURT_SIM.hoopOffsetFromCenter) / baselineSpan;
    localLong = signX * (rimDist + t * 1.575);
  }

  const nz = simZ / COURT_SIM.halfWidth; // [-1, 1]
  const localWide = nz * (venue.width * 0.5);

  // Vertical mapping anchoring simY = 0 -> surfaceY and simY = 3.05 -> exact real campus rimY
  const yScale = (venue.rimHeightAboveSurface || 2.975) / COURT_SIM.rimHeight;
  const wy = venue.surfaceY + simY * yScale;

  if (venue.alongX) {
    out.set(venue.cx + localLong, wy, venue.cz + localWide);
  } else {
    out.set(venue.cx + localWide, wy, venue.cz - localLong);
  }
  return out;
}

/**
 * Map a canonical sim-space direction vector (dx, dz) into LNSY world space.
 */
export function mapSimDirToWorld(venue, dx, dz, out = new THREE.Vector3()) {
  if (venue.alongX) {
    out.set(dx, 0, dz);
  } else {
    out.set(dz, 0, -dx);
  }
  return out;
}

/**
 * Return the exact 3D world center of the REAL campus hoop rim for the requested attack side.
 * attackSign > 0 => Home attacking (+simX hoop), attackSign < 0 => Away attacking (-simX hoop).
 */
export function getVenueRimWorld(venue, attackSign = 1, out = new THREE.Vector3()) {
  const src = attackSign >= 0 ? venue.rimPlus : venue.rimMinus;
  return out.copy(src);
}

/**
 * Build and mount the complete authentic LNSY campus into an existing Three.js scene.
 */
export function buildLnsyCampusScene({
  renderer,
  scene,
  camera,
  shadowQuality = 'medium',
  includeCity = true,
  includeSection = false,
} = {}) {
  if (!scene.fog) {
    scene.fog = new THREE.Fog(0xdfe4e6, 450, 1900);
  }

  const campus = assembleLnsyCampus({
    renderer,
    scene,
    camera,
    shadowQuality,
    includeCity,
    includeSection,
  });

  const venues = computeVerifiedVenueMetrics(campus);

  return {
    campus,
    venues,
    modelRoot: campus.modelRoot,
    getVenue(venueId) {
      return venues[venueId] || venues.lnsy_j_east;
    },
    setRealisticTimeOfDay(plateMode) {
      if (plateMode === 'night') {
        campus.applyNight(1.0);
      } else if (plateMode === 'dusk') {
        campus.applyNight(0.55);
      } else {
        campus.applyNight(0.0);
      }
    },
    update(cameraPos) {
      if (cameraPos && campus.updateTreeLOD) {
        campus.updateTreeLOD(false);
      }
    },
    dispose() {
      disposeLnsyCampusScene(scene, campus);
    },
  };
}

/**
 * Cleanly dispose all Three.js geometries, materials, textures, and scene additions
 * created by assembleLnsyCampus so SPA navigation never leaks GPU memory.
 */
export function disposeLnsyCampusScene(scene, campus) {
  if (!campus) return;

  const disposedGeo = new Set();
  const disposedMat = new Set();
  const disposedTex = new Set();

  const disposeMaterial = (m) => {
    if (!m || disposedMat.has(m)) return;
    disposedMat.add(m);
    for (const k of Object.keys(m)) {
      const v = m[k];
      if (v && v.isTexture && !disposedTex.has(v)) {
        disposedTex.add(v);
        try { v.dispose(); } catch (_) {}
      }
    }
    try { m.dispose(); } catch (_) {}
  };

  if (campus.modelRoot) {
    campus.modelRoot.traverse((o) => {
      if (o.geometry && !disposedGeo.has(o.geometry)) {
        disposedGeo.add(o.geometry);
        try { o.geometry.dispose(); } catch (_) {}
      }
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(disposeMaterial);
        else disposeMaterial(o.material);
      }
      if (o.userData && o.userData.baseMat) disposeMaterial(o.userData.baseMat);
      if (o.userData && o.userData.ovMat) disposeMaterial(o.userData.ovMat);
    });
    if (campus.modelRoot.parent) campus.modelRoot.parent.remove(campus.modelRoot);
  }

  if (campus.TEX) {
    for (const t of Object.values(campus.TEX)) {
      if (t && t.isTexture && !disposedTex.has(t)) {
        disposedTex.add(t);
        try { t.dispose(); } catch (_) {}
      }
    }
  }

  if (campus.SKY) {
    for (const obj of [campus.SKY.dome, campus.SKY.stars, campus.SKY.moon, campus.SKY.glowPts]) {
      if (!obj) continue;
      if (obj.geometry) try { obj.geometry.dispose(); } catch (_) {}
      if (obj.material) disposeMaterial(obj.material);
      if (obj.parent) obj.parent.remove(obj);
    }
    for (const env of [campus.SKY.envDay, campus.SKY.envNight]) {
      if (env && !disposedTex.has(env)) {
        disposedTex.add(env);
        try { env.dispose(); } catch (_) {}
      }
    }
  }

  if (campus.GLOWS) {
    for (const g of campus.GLOWS) {
      if (g.material) disposeMaterial(g.material);
      if (g.parent) g.parent.remove(g);
    }
  }

  if (campus.LIGHTS) {
    const removeLight = (l) => {
      if (!l) return;
      if (l.shadow && l.shadow.map) try { l.shadow.map.dispose(); } catch (_) {}
      if (l.target && l.target.parent) l.target.parent.remove(l.target);
      if (l.parent) l.parent.remove(l);
    };
    removeLight(campus.LIGHTS.hemi);
    removeLight(campus.LIGHTS.sun);
    for (const arr of [campus.LIGHTS.flood, campus.LIGHTS.spots, campus.LIGHTS.interior]) {
      if (Array.isArray(arr)) arr.forEach(removeLight);
    }
  }

  if (scene) {
    scene.environment = null;
  }
}
