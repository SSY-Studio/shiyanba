import * as THREE from 'three';

// World metres, +X east and +Z south. The hoop base sits 75 mm below the chalk.
function court(id, cx, cz, alongX, plus, minus) {
  const floorY = alongX ? 0.625 : -0.250;
  const rimY = alongX ? 3.600 : 2.725;
  const rim = end => alongX ? [end, rimY, cz] : [cx, rimY, end];
  return {
    id, cx, cz, floorY, surfaceY: floorY, rimY, rimHeightAboveSurface: 2.975,
    length: alongX ? 29.26975 : 22.026, width: alongX ? 14.3705 : 9.65475,
    alongX, rimPlus: rim(plus), rimMinus: rim(minus),
  };
}

export const LNSY_EXACT_COURTS = {
  lnsy_j_east: court('lnsy_j_east', 37.207625, -67.38325, true, 50.2675, 24.14775),
  lnsy_j_west: court('lnsy_j_west', 6.437875, -67.38325, true, 19.49775, -6.622),
  lnsy_l_ne: court('lnsy_l_ne', -82.830375, -92.647, false, -102.085, -83.209),
};

export const courts = [
  ...Object.values(LNSY_EXACT_COURTS),
  court('lnsy_l_nw', -94.485125, -92.647, false, -102.085, -83.209),
  court('lnsy_l_sw', -94.485125, -67.821, false, -77.259, -58.383),
  court('lnsy_l_se', -82.830375, -67.821, false, -77.259, -58.383),
];

export function mapSimToVenueWorld(v, simX, simY = 0, simZ = 0, out = new THREE.Vector3()) {
  const half = v.length / 2;
  const x = Math.abs(simX) <= 12.425
    ? simX / 12.425 * (half - 1.575)
    : simX + Math.sign(simX) * (half - 14);
  const z = simZ / 15 * v.width;
  const y = v.floorY + simY / 3.05 * v.rimHeightAboveSurface;
  return out.set(v.cx + (v.alongX ? x : z), y, v.cz + (v.alongX ? z : -x));
}

export function mapSimDirToWorld(v, dx, dz, out = new THREE.Vector3()) {
  return v.alongX ? out.set(dx, 0, dz) : out.set(dz, 0, -dx);
}

export function getVenueRimWorld(v, attackSign = 1, out = new THREE.Vector3()) {
  return out.fromArray(attackSign < 0 ? v.rimMinus : v.rimPlus);
}

// Survey outlines without duplicate closing points. Tower and flag are converted
// from map points (410.7, 821) and (543, 958) at 0.4803 metres per unit.
export const campus = {
  main: [[-65.673,-111.958], [-65.996,-83.105], [-57.337,-83.057], [-57.465,-88.839], [-38.709,-88.653], [-39.062,-82.9], [-13.565,-82.783], [-13.213,-88.535], [46.409,-87.772], [46.331,-78.634], [55.948,-78.527], [58.345,-78.38], [58.59,-98.094], [50.89,-98.084], [50.518,-107.731], [49.08,-107.819], [39.463,-107.927], [27.928,-108.152], [27.517,-101.44], [-13.379,-101.538], [-13.115,-105.853], [-19.347,-106.234], [-21.148,-108.269], [-25.912,-109.042], [-29.835,-107.839], [-31.87,-106.039], [-56.408,-106.097], [-56.056,-111.85]],
  tech: [[11.432,-168.83], [60.087,-169.701], [60.811,-118.65], [48.767,-118.425], [49.08,-107.819], [39.463,-107.927], [39.12,-118.053], [12.186,-118.258]],
  gym: [[-144.52,-105.236], [-120.941,-105.236], [-121.127,-39.323], [-144.706,-39.323]],
  library: [[-128.964,-123.532], [-121.264,-123.542], [-118.691,-126.271], [-112.85,-127.357], [-93.283,-124.716], [-92.177,-127.054], [-88.704,-128.766], [-85.016,-126.134], [-85.192,-123.258], [-86.297,-120.92], [-88.753,-120.108], [-88.469,-109.023], [-124.092,-108.798], [-123.916,-111.674], [-129.669,-112.026]],
  auditorium: [[12.107,-203.435], [58.815,-203.944], [59.03,-176.021], [12.323,-175.513]],
  senior3: [[-66.906,-327.61], [-66.652,-316.046], [-13.203,-316.623], [-13.007,-327.679], [-24.092,-327.395], [-24.249,-332.698], [-55.077,-332.179], [-54.862,-327.835]],
  canteen: [[-54.98,-373.075], [-44.374,-373.388], [-44.482,-387.35], [-0.201,-387.526], [0.005,-343.724], [-4.789,-344.018], [-10.092,-343.861], [-54.823,-344.194]],
  tower: [-42.5, -17.1],
  libraryTower: [-87.67388179955162, -124.37225113817794, 4.41876],
  flag: [-28.27006220816457, -54.810972268536375],
  track: { straight: 84.39, R0: 36.5, R8: 46.26, west: -85.094, east: 80.1725 },
  field: [105, 68],
  platform: [-71.2, 57.2, -47, 0.55],
  westLow: [[-121,-109], [-88.5,-109], [-88.5,-105.6], [-71.6,-105.6],
    [-71.9,-83.4], [-71.9,-49.3], [-85,-49.3], [-95.054,-52.775], [-121,-53.5]],
  pergola: [21.82275, -76.5185, 60.5395],
  tennis: [56.75, 91.8, -78.2, -46.75],
  flood: [-101.8, -102.06, -58.408],
  stand: [-90, 54, 47.76],
};

const pitch = 124.8 / 9;
export const planeRow = Array.from({ length: 12 }, (_, i) => i < 10
  ? [-69.4 + i * pitch, -48.8] : [-69.4, -48.8 - (i - 9) * pitch])
  .filter(([x]) => Math.abs(x - campus.flag[0]) >= 12);
