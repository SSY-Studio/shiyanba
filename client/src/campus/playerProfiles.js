import * as THREE from 'three';
import {
  SHIYAN_24, PLAYER_VISUAL_PROFILES as faces, canonicalPlayerId, getVisualProfileForPlayer,
} from '@shared/basketball-constants.js';

const V = THREE.Vector3;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const SM = (a, b, x) => smoothstep(clamp((x - a) / (b - a), 0, 1), 0, 1);
const INK = '#0d1430',
  PAPER = '#fbf0d9',
  GOLD = '#ffd34d',
  EY = 1.611;
const styles = { PG: 'dribbler', SG: 'playmaker', SF: 'slasher', PF: 'power', C: 'rim' };

function profile(p) {
  const face = faces[p.id];
  const kit = p.kitPalette;
  return {
    ...face, id: p.id, visualProfileId: face.id, name: p.nameCn, jerseyNum: p.jersey,
    pos: p.pos, style: styles[p.pos], weightKg: p.weightKg, heightCm: p.h,
    g: face.glasses, h: face.hair, skinSh: face.skinShadow,
    skinDeep: p.id === 's22' ? '#69392d' : '#ad6145',
    headband: p.id === 's19' ? '#6e2438' : face.accessories.headband,
    sleeve: face.tattoo ? 'R' : 'none', wristband: p.id === 's23' ? 'both' : 'none',
    kit, teamColor: kit.primary, wordmark: p.nameEn, trim: kit.secondary,
  };
}

export const PLAYER_VISUAL_PROFILES = Object.fromEntries(SHIYAN_24.map((p) => [p.id, profile(p)]));
// Academy players borrow the face seed only. Their kit always comes from their team.
const academy = new Map(SHIYAN_24.map(({ id }) => {
  const f = PLAYER_VISUAL_PROFILES[id];
  return [id, { ...f, kit: null, teamColor: '#1b56e0', trim: PAPER, wordmark: 'ACADEMY',
    headband: null, sleeve: 'none', wristband: 'none', tattoo: null, beard: false, hairColor: null }];
}));

export function getPlayerVisualProfile(p = {}) {
  const id = canonicalPlayerId(p.id ?? p.playerId ?? p);
  if (Object.hasOwn(PLAYER_VISUAL_PROFILES, id)) return PLAYER_VISUAL_PROFILES[id];
  const face = getVisualProfileForPlayer(p);
  return /^v\d{2}$/.test(id) ? PLAYER_VISUAL_PROFILES[face.playerId] : academy.get(face.playerId);
}

export function tallScale(heightCm, pos) {
  return clamp(Number(heightCm) || { PG: 186, SG: 193, SF: 200, PF: 206, C: 212 }[pos] || 190, 160, 235) / 171;
}

/* —— 画脸 —— */
// 缩小版不是把大图缩一缩（线会糊掉），而是每一级重新画：越小笔画越粗、细节越少
const S0 = 512,
  X0 = -0.1,
  Y1 = 1.75,
  W0 = 394;
export function paintFaceTexture(f) {
  const L = Array.from({ length: 6 }, (_, i) => draw(f, i)),
    t = new THREE.CanvasTexture(L[0]);
  t.mipmaps = L;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  return t;
}
function draw(f, lv) {
  const { skin: SKIN, skinSh: SH, skinDeep: DEEP } = f;
  const S = S0 >> lv,
    W = W0 >> lv,
    K = S / 0.26,
    X = (x) => (x - X0) * K,
    Y = (y) => (Y1 - y) * K,
    px = 1 / K,
    far = lv >= 3,
    thin = lv ? 1.15 * px : 0,
    spec = lv > 3;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = S;
  const c = cv.getContext('2d');
  c.fillStyle = SKIN;
  c.fillRect(0, 0, W, S);
  c.lineCap = c.lineJoin = 'round';
  const L = f.l,
    low = (y) => EY + (y - EY) * L,
    poly = (p, col) => {
      c.fillStyle = col;
      c.beginPath();
      p.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
      c.closePath();
      c.fill();
    },
    line = (p, w, col = INK) => {
      c.strokeStyle = col;
      c.lineWidth = Math.max(w, thin) * K;
      c.beginPath();
      p.forEach((q, i) => (i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1]))));
      c.stroke();
    };
  const wd = f.w,
    jw = f.j,
    F = f.h ? f.h.F : [1.63, 1.645, 1.655, 1.66, 1.66, 1.66, 1.655, 1.645, 1.63];
  // 侧脸和下颌：一整块硬边的影子
  poly(
    [
      [-0.1, 1.75],
      [-0.066 * wd, 1.6],
      [-0.043 * wd, low(1.571)],
      [-0.052 * wd, low(1.556)],
      [-0.031 * jw, low(1.526)],
      [-0.014, low(1.51)],
      [0.03, low(1.503)],
      [0.1, low(1.512)],
      [0.1, 1.484],
      [0.03, 1.474],
      [-0.03, 1.472],
      [-0.1, 1.478],
    ],
    SH
  );
  poly(
    [
      [0.1, 1.6],
      [0.069 * wd, 1.59],
      [0.061 * wd, low(1.552)],
      [0.1, low(1.53)],
    ],
    SH
  );
  // 额头整个罩在头发的影子里（暗肤色）；发际线下面垂几缕墨色的尖；眼窝是两块带棱角的墨影，在鼻梁上连起来，太阳穴留出来，不能连成一条眼罩
  let r = ((f.seed || 7) * 9973) % 2147483647 || 1;
  const R = () => (r = (r * 16807) % 2147483647) / 2147483647,
    fr = (x) => {
      const u = clamp((x / wd + 0.07) / 0.14, 0, 1) * 8,
        i = Math.min(7, u | 0);
      return lerp(F[i], F[i + 1], u - i);
    };
  const mid = fr(0),
    T = -0.0015 + R() * 0.003;
  poly(
    [
      [-0.1, 1.76],
      [-0.1, 1.592],
      [-0.064 * wd, 1.597],
      [-0.04 * wd, 1.607],
      [-0.01, 1.603],
      [0.004, 1.606],
      [0.036 * wd, 1.613],
      [0.054 * wd, 1.626],
      [0.066 * wd, Math.max(1.63, fr(0.066))],
      [0.1, 1.65],
      [0.1, 1.76],
    ],
    SH
  );
  {
    // 发丝的影子：贴着发际线，有长有短，偏向一侧
    const N = 6,
      E = [
        [-0.1, 1.6],
        [-0.074 * wd, 1.603 + T],
      ],
      big = 1 + ((R() * 3) | 0),
      part = f.h && f.h.part ? f.h.part[0] * 0.1 : 9,
      deep = clamp((mid - 1.612) * 0.62, 0.006, 0.034);
    for (let i = 0; i < N; i++) {
      const x0 = (-0.066 + (i * 0.132) / N) * wd,
        a = (0.132 * wd) / N,
        m = x0 + a * (0.3 + R() * 0.4) + (part < 9 ? Math.sign(x0 + a / 2 - part) * 0.003 : -0.002),
        k = i === big ? 1.25 : 0.35 + R() * 0.5,
        near = Math.abs(x0 + a / 2 - part) < a * 0.6 ? 0.2 : 1;
      E.push([x0, fr(x0) - 0.003], [m, fr(m) - deep * k * near]);
    }
    E.push([0.066 * wd, fr(0.066 * wd) - 0.002], [0.08 * wd, 1.612], [0.1, 1.612]);
    poly([[-0.1, 1.76], ...E, [0.1, 1.76]], INK);
  }
  if (!f.g) {
    // 不戴眼镜：刘海的影子斜着压过眼睛（暗肤色，下沿硬边），影子里每只眼只有一道凌厉的墨锋，看不出眼神
    // 影子的斜向、垂下来的发尖、墨锋的角度和粗细每个人不同
    const k = f.seed || 7,
      tilt = [0.007, -0.006, 0.002, -0.009, 0.01][k % 5],
      low0 = [1.59, 1.586, 1.593][k % 3],
      sl = [0.0055, 0.0085, 0.003, 0.007][k % 4],
      th = [0.0068, 0.0085, 0.01][(k >> 1) % 3],
      side = k % 2 ? 1 : -1;
    const e = (x) => low0 + (tilt * x) / 0.06;
    poly(
      [
        [-0.1, 1.7],
        [-0.1, e(-0.06) + 0.012],
        [-0.062 * wd, e(-0.06) + 0.008],
        [-0.047 * wd, e(-0.047) - 0.004],
        [-0.034 * wd, e(-0.034) + 0.003],
        [-0.022 * wd, e(-0.022) - 0.003],
        [-0.01, e(0) + 0.01],
        [0, e(0) + 0.016],
        [0.01, e(0) + 0.01],
        [0.021 * wd, e(0.021) - 0.004],
        [0.033 * wd, e(0.033) + 0.003],
        [0.046 * wd, e(0.046) - 0.003],
        [0.061 * wd, e(0.06) + 0.009],
        [0.1, e(0.06) + 0.013],
        [0.1, 1.7],
      ],
      DEEP
    );
    for (const q of [-1, 1]) {
      // 墨锋：靠鼻梁低、向外挑，尾巴收尖
      const w = (far ? 1.6 : 1.45) * th,
        y = 1.611,
        A = far ? 1.12 : 1;
      poly(
        [
          [q * 0.0135, y - 0.0015 - sl * 0.4],
          [q * 0.015, y - sl * 0.4 + w * 0.55],
          [q * 0.036 * wd, y + sl * 0.5 + w * 0.55],
          [q * 0.056 * wd * A, y + sl * 0.62],
          [q * 0.0455 * wd, y + sl * 0.1 - w * 0.35],
          [q * 0.03 * wd, y - sl * 0.1 - w * 0.62],
        ],
        INK
      );
    }
    // 两三缕发尖：一侧长，一侧短
    const H = (x) => fr(x) + 0.035,
      tip = (x, y, w, d) =>
        poly(
          [
            [x - w, H(x - w)],
            [x + w, H(x + w)],
            [x + w * 0.5 + d * 0.6, lerp(y, fr(x), 0.5)],
            [x + d, y],
            [x - w * 0.45 + d * 0.4, lerp(y, fr(x), 0.55)],
          ],
          INK
        );
    const x1 = side * [0.02, 0.034, 0.01, 0.042][k % 4],
      b = [1.6, 1.59, 1.606][(k >> 2) % 3];
    tip(x1, b, 0.0095, side * 0.012);
    tip(x1 + side * 0.015, b + 0.014, 0.0075, side * 0.012);
    tip(x1 - side * 0.016, b + 0.02, 0.008, side * 0.008);
    tip(-side * 0.045, 1.622, 0.0085, -side * 0.006);
  }
  // 鼻子：一笔下来，底下一个小三角
  if (!spec) {
    poly(
      [
        [-0.0025, 1.594],
        [-0.0105, low(1.5725)],
        [-0.0125, low(1.5655)],
        [0.0015, low(1.5605)],
        [-0.0035, low(1.5695)],
      ],
      SH
    );
    poly(
      [
        [-0.0125, low(1.5655)],
        [-0.0045, low(1.5645)],
        [0.0055, low(1.5665)],
        [-0.001, low(1.5612)],
      ],
      far ? DEEP : INK
    );
  }
  // Repaint at each mip level, keeping the lip opening and jaw silhouette crisp.
  if (f.beard) {
    const beard = (points, color) => poly(points.map(([x, y]) => [x * jw, low(y)]), color);
    beard([[-0.074, 1.603], [-0.053, 1.562], [-0.023, 1.548], [0, 1.557],
      [0.024, 1.548], [0.051, 1.562], [0.075, 1.603], [0.068, 1.535],
      [0.032, 1.497], [0, 1.49], [-0.036, 1.498], [-0.068, 1.536]], '#522f2c');
    beard([[-0.018, 1.537], [0, 1.545], [0.019, 1.539], [0, 1.529]], SH);
    if (!far) beard([[0.027, 1.538], [0.056, 1.555], [0.037, 1.523], [0, 1.504]], '#864534');
  }
  // 嘴：一道收尖的短线，不带表情
  {
    const y = low(1.5385),
      m = 0.0165;
    if (!spec)
      poly(
        [
          [-m, y + 0.0006],
          [-0.002, y + 0.0011],
          [m * 0.8, y + 0.0016],
          [0.001, y - (far ? 0.004 : 0.0016)],
        ],
        INK
      );
    if (!far)
      poly(
        [
          [-0.0075, y - 0.0095],
          [0.0065, y - 0.0088],
          [0, y - 0.0118],
        ],
        SH
      );
  }
  // 眼镜：影子里只看得见镜框的反光和一道斜光
  if (f.g) {
    const [st, gw0, gh0, gt, gc] = f.g,
      gw = gw0 * (far ? 1.05 : 1),
      gh = gh0 * (far ? 1.05 : 1),
      gy = EY - 0.003,
      ed = 0.0322;
    for (const q of [-1, 1]) {
      const x = q * ed,
        box = new Path2D(),
        rr = st === 'rect' ? 0.0055 : 0.0095;
      if (st === 'round') box.ellipse(X(x), Y(gy), gw * K, gh * K, 0, 0, 7);
      else box.roundRect(X(x - gw), Y(gy + gh), gw * 2 * K, gh * 2 * K, rr * K);
      if (spec) {
        c.fillStyle = INK;
        c.beginPath();
        c.ellipse(X(x), Y(gy), gw * 0.92 * K, gh * 1.15 * K, 0, 0, 7);
        c.fill();
        continue;
      } // 最远：两块分开的镜片，不连成一条
      c.save();
      c.clip(box);
      c.fillStyle = PAPER;
      c.fillRect(X(x - gw), Y(gy + gh), gw * 2 * K, gh * 2 * K);
      {
        // 近看：细框，整片反光，上沿压着刘海的影子，看不见眼睛
        poly(
          [
            [x - gw, gy + gh],
            [x + gw, gy + gh],
            [x + gw, gy + gh * 0.3],
            [x + gw * 0.45, gy + gh * 0.48],
            [x + gw * 0.12, gy + gh * 0.05],
            [x - gw * 0.25, gy + gh * 0.42],
            [x - gw * 0.6, gy + gh * 0.12],
            [x - gw, gy + gh * 0.36],
          ],
          INK
        );
        poly(
          [
            [x + gw * 0.72, gy - gh * 0.05],
            [x + gw * 0.9, gy - gh * 0.05],
            [x + gw * 0.42, gy - gh],
            [x + gw * 0.16, gy - gh],
          ],
          '#9fb6dc'
        );
      }
      c.restore();
      const stroke = (w, col) => {
        c.strokeStyle = col;
        c.lineWidth = Math.max(w, thin) * K;
        c.stroke(box);
      };
      {
        stroke(Math.max(gt + 0.001, far ? 0.0046 : 0.003), INK);
        if (!far) stroke(gt * 0.58, gc);
        if (st === 'half') {
          c.save();
          c.beginPath();
          c.rect(X(x - gw - 0.01), Y(gy + gh + 0.01), (gw * 2 + 0.02) * K, (gh * 0.9 + 0.01) * K);
          c.clip();
          stroke(0.0052, INK);
          c.restore();
        }
      }
      line(
        [
          [x + q * gw, gy + gh * 0.55],
          [q * 0.1, gy + gh * 0.55 + 0.003],
        ],
        0.0026,
        INK
      );
    }
    if (!spec)
      line(
        [
          [-(ed - gw), gy + gh * 0.35],
          [-0.002, gy + gh * 0.62],
          [0.002, gy + gh * 0.62],
          [ed - gw, gy + gh * 0.35],
        ],
        0.0028,
        INK
      );
  }
  return cv;
}
/* —— 脸型：颧骨、下颌、下巴长短、耳朵 —— */
function warp(f, x, y, z, o) {
  const k = SM(1.468, 1.51, y),
    up = SM(1.7, 1.62, y),
    w = lerp(f.j, f.w, SM(1.53, 1.6, y)),
    ear = Math.abs(x) > 0.0715 && y > 1.55 && y < 1.64 ? (f.ear || 0) * SM(0.0715, 0.083, Math.abs(x)) : 0;
  o[0] = x * lerp(1, w, k * lerp(0.45, 1, up)) + Math.sign(x) * ear;
  o[1] = y < EY ? y + (EY - y) * (1 - f.l) * k * (z > 0.03 ? 1 : 0.5) : y;
  o[2] = z;
  return o;
}
/* —— 头发：从头皮往外长，厚度和刘海照着每个人的轮廓 —— */
let skull = null;
const HC = new V(0, 1.635, 0.03);
export function skullOf(body) {
  // 从头心向四周量一圈头皮的距离，存成表
  if (skull) return skull;
  const g = body.geometry,
    p = g.attributes.position,
    ix = g.index.array,
    T = [],
    a = new V(),
    b = new V(),
    c = new V();
  for (let i = 0; i < ix.length; i += 3)
    if (p.getY(ix[i]) > 1.5 && Math.abs(p.getX(ix[i])) < 0.0745) T.push([ix[i], ix[i + 1], ix[i + 2]]);
  // 从同一点射出去的线，每块三角形的几个叉积先算一次就够；算法和 THREE.Ray.intersectTriangle 一样，结果一位不差
  const N = T.length,
    W = new Float64Array(N * 10);
  T.forEach((t, k) => {
    a.fromBufferAttribute(p, t[0]);
    b.fromBufferAttribute(p, t[1]).sub(a);
    c.fromBufferAttribute(p, t[2]).sub(a);
    const n = new V().crossVectors(b, c),
      d = new V().subVectors(HC, a),
      q = new V().crossVectors(d, c),
      e = new V().crossVectors(b, d);
    W.set([n.x, n.y, n.z, q.x, q.y, q.z, e.x, e.y, e.z, d.dot(n)], k * 10);
  });
  // 一块三角形只照得到它朝着的那一小片方向：先算出它张开多大一个角，只跟这一片里的线比，不用每条线都跟全部三角形比一遍（原来六十毫秒，现在几毫秒）
  const A = 48,
    E = 25,
    R = new Float32Array(A * E),
    D = new Float64Array(A * E * 3),
    M = new Float64Array(A * E),
    dir = new V(),
    h = new V(),
    LOW = -0.95,
    STEP = (Math.PI / 2 - LOW) / (E - 1);
  for (let i = 0; i < A; i++)
    for (let j = 0; j < E; j++) {
      const th = (i / A) * 6.28318,
        ph = lerp(LOW, Math.PI / 2, j / (E - 1));
      D.set([Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)], (i * E + j) * 3);
    }
  T.forEach((t, n) => {
    a.fromBufferAttribute(p, t[0]).sub(HC).normalize();
    b.fromBufferAttribute(p, t[1]).sub(HC).normalize();
    c.fromBufferAttribute(p, t[2]).sub(HC).normalize();
    const k = n * 10,
      mid = dir.copy(a).add(b).add(c).normalize(),
      wide = Math.acos(clamp(Math.min(mid.dot(a), mid.dot(b), mid.dot(c)), -1, 1)) + 0.01,
      ph0 = Math.asin(clamp(mid.y, -1, 1));
    const all = !(wide < 1.5),
      j0 = all ? 0 : Math.max(0, Math.floor((ph0 - wide - LOW) / STEP)),
      j1 = all ? E - 1 : Math.min(E - 1, Math.ceil((ph0 + wide - LOW) / STEP)),
      pole = all || Math.abs(ph0) + wide > 1.56,
      half = pole ? A : (Math.asin(Math.min(1, Math.sin(wide) / Math.cos(ph0))) / 6.28318) * A + 1,
      i0 = pole ? 0 : Math.floor((Math.atan2(mid.x, mid.z) / 6.28318) * A - half),
      i1 = pole ? A - 1 : Math.min(i0 + A - 1, Math.ceil(i0 + half * 2 + 1));
    for (let q = i0; q <= i1; q++)
      for (let j = j0; j <= j1; j++) {
        const o = (((q % A) + A) % A) * E + j,
          x = D[o * 3],
          y = D[o * 3 + 1],
          z = D[o * 3 + 2];
        let dn = x * W[k] + y * W[k + 1] + z * W[k + 2],
          s = 1;
        if (dn < 0) {
          s = -1;
          dn = -dn;
        } else if (!(dn > 0)) continue;
        const u = s * (x * W[k + 3] + y * W[k + 4] + z * W[k + 5]);
        if (u < 0) continue;
        const v = s * (x * W[k + 6] + y * W[k + 7] + z * W[k + 8]);
        if (v < 0 || u + v > dn) continue;
        const w = -s * W[k + 9];
        if (w < 0) continue;
        M[o] = Math.max(
          M[o],
          h
            .copy(HC)
            .addScaledVector(dir.set(x, y, z), w / dn)
            .distanceTo(HC)
        );
      }
  });
  for (let k = 0; k < R.length; k++) R[k] = M[k] || 0.09;
  return (skull = (th, ph) => {
    const u = ((((th / 6.28318) % 1) + 1) % 1) * A,
      v = clamp((ph + 0.95) / (Math.PI / 2 + 0.95), 0, 1) * (E - 1),
      i = u | 0,
      j = Math.min(E - 2, v | 0),
      q = (a, b) => R[(a % A) * E + b];
    return lerp(lerp(q(i, j), q(i + 1, j), u - i), lerp(q(i, j + 1), q(i + 1, j + 1), u - i), v - j);
  });
}
const at = (A, u) => {
  const x = clamp(u, 0, 1) * (A.length - 1),
    i = Math.min(A.length - 2, x | 0);
  return lerp(A[i], A[i + 1], x - i);
};
export function buildHairGeometry(f, id, body) {
  const H = f.h,
    sk = skullOf(body),
    NA = 104,
    NR = 22,
    P = [],
    U = [],
    I = [],
    o = [0, 0, 0];
  let s = [...id].reduce((a, q) => (a * 31 + q.charCodeAt(0)) >>> 0, 9) || 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    lock = Array.from({ length: H.n * 2 + 2 }, () => [rnd(), rnd(), rnd()]);
  const tuft = Array.from({ length: 24 }, () => rnd()),
    bump = (al) => {
      const u = (al / 3.6 + 0.5) * H.n * 0.62,
        i = Math.floor(u),
        k = u - i,
        a = tuft[((i % 24) + 24) % 24];
      return (H.cu ? Math.sin(k * Math.PI) : k < 0.7 ? k / 0.7 : (1 - k) / 0.3) * (0.35 + a) - 0.5;
    };
  const strand = (th) => {
    const u = ((((th / 6.28318) % 1) + 1) % 1) * H.n * 2,
      i = u | 0,
      k = u - i,
      a = lock[i % (H.n * 2)];
    return { saw: k < 0.62 ? k / 0.62 : (1 - k) / 0.38, a };
  };
  for (let i = 0; i <= NA; i++) {
    const th = (i / NA) * 6.28318 - Math.PI,
      at0 = Math.abs(th),
      sx = Math.sin(th),
      q = strand(th);
    // 下沿的高度：前面是刘海，两侧鬓角，绕过耳朵，后面到后颈
    const front = Math.max(f.headband ? 1.679 : 1.59, at(H.F, 0.5 + clamp((sx * 0.078) / 0.14, -0.5, 0.5))),
      side = H.S,
      ear = 1.632,
      nape = 1.55;
    let yb =
      at0 < 0.98
        ? front
        : at0 < 1.24
          ? lerp(front, side + 0.012, SM(0.98, 1.16, at0))
          : at0 < 1.46
            ? lerp(side + 0.012, ear, SM(1.26, 1.44, at0))
            : at0 < 2.5
              ? lerp(ear, nape, SM(1.62, 2.4, at0))
              : nape;
    if (at0 > 1.8) yb += (q.saw - 0.5) * 0.009;
    if (at0 < 1.2) yb -= (q.saw * (0.5 + q.a[0]) - 0.45) * 0.011 * (0.55 + H.sp * 0.5);
    let ph0 = -0.9,
      ph1 = Math.PI / 2;
    for (let n = 0; n < 16; n++) {
      const m = (ph0 + ph1) / 2;
      if (HC.y + Math.sin(m) * sk(th, m) < yb) ph0 = m;
      else ph1 = m;
    }
    const pb = ph0;
    for (let j = 0; j < NR; j++) {
      const v = j / (NR - 2),
        ph = j === NR - 1 ? pb : lerp(Math.PI / 2, pb, Math.min(1, v)),
        r = sk(th, ph),
        cx = sx * Math.cos(ph),
        cy = Math.sin(ph),
        al = Math.atan2(cx, Math.max(cy, -0.2) + 0.12),
        T = at(H.T, 0.5 + al / 3.6) * lerp(1, 1.28, SM(1.2, 0.3, Math.abs(al))),
        fr = Math.max(0, Math.cos(th)) * Math.cos(ph),
        bk = Math.max(0, -Math.cos(th)) * Math.cos(ph);
      let t = T * (1 - fr * 0.5 - bk * 0.12);
      const edge = SM(1, 0.72, v);
      t = Math.max(0.0065, t * lerp(at0 < 1.2 ? 0.62 : 0.3, 1, edge));
      const spike = (q.saw - 0.4) * (0.4 + q.a[1] * 0.9) * H.sp * 0.017 * SM(0.0, 0.14, v);
      t = Math.max(0.005, t + spike + (q.a[2] - 0.5) * H.sp * 0.009 * SM(0.0, 0.2, v));
      t = Math.max(0.005, t + bump(al + Math.cos(th) * 0.35) * H.sp * 0.0105 * SM(1, 0.8, v));
      const lowBack = SM(1.5, 1.8, at0) * SM(1.655, 1.6, HC.y + cy * r);
      t = lerp(t, 0.006, lowBack);
      if (H.part) t *= 1 - 0.55 * Math.exp(-(((al - H.part[0]) / 0.16) ** 2)) * SM(-0.2, 0.5, Math.cos(th) + 0.3);
      if (j === NR - 1) t = -0.002;
      const R = r + t;
      warp(f, cx * R, HC.y + cy * R, HC.z + Math.cos(th) * Math.cos(ph) * R, o);
      P.push(...o);
      U.push(i / NA, Math.min(1, v));
    }
  }
  for (let i = 0; i < NA; i++)
    for (let j = 0; j < NR - 1; j++) {
      const a = i * NR + j,
        b = a + NR;
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  // 头顶支出来的几撮：只给头发本来就蓬的人，剪影上能认
  (H.pk || []).forEach(([th, ph, l, sw, up]) => {
    const r =
        sk(th, ph) +
        at(H.T, 0.5 + Math.atan2(Math.sin(th) * Math.cos(ph), Math.max(Math.sin(ph), -0.2) + 0.12) / 3.6) * 0.55,
      d = new V(Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)),
      t = new V(Math.cos(th), 0, -Math.sin(th)),
      u = new V().crossVectors(d, t).normalize(),
      b0 = P.length / 3,
      W = 0.017;
    for (let s = 0; s < 3; s++) {
      const c = HC.clone()
          .addScaledVector(d, r + l * s * 0.33)
          .addScaledVector(t, sw * (s / 3) ** 1.6)
          .addScaledVector(u, (up || 0) * (s / 3) ** 1.6),
        w = W * (1 - s * 0.24);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.25664,
          q = c
            .clone()
            .addScaledVector(t, Math.cos(a) * w)
            .addScaledVector(u, Math.sin(a) * w * 0.7);
        warp(f, q.x, q.y, q.z, o);
        P.push(...o);
        U.push(0.2, 0.08);
      }
    }
    const c = HC.clone()
      .addScaledVector(d, r + l)
      .addScaledVector(t, sw)
      .addScaledVector(u, up || 0);
    P.push(c.x, c.y, c.z);
    U.push(0.2, 0.08);
    for (let k = 0; k < 5; k++) {
      const n = (k + 1) % 5;
      for (let s = 0; s < 2; s++) {
        const a = b0 + s * 5;
        I.push(a + k, a + n, a + 5 + k, a + 5 + k, a + n, a + 5 + n);
      }
      I.push(b0 + 10 + k, b0 + 10 + n, b0 + 15);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return bindHead(g, body);
}
export function buildHairTexture(profile, id) {
  const H = profile.h; // 整块墨色，加几缕高光
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d'),
    br = H.c === 'b';
  x.fillStyle = profile.hairColor || (br ? '#2a1a26' : INK);
  x.fillRect(0, 0, 512, 128);
  let s = id.length * 977 + id.charCodeAt(id.length - 1) * 131;
  const r = () => (s = (s * 16807 + 7) % 2147483647) / 2147483647;
  for (let i = 0; i < H.n * 2.2; i++) {
    const u = r() * 512,
      v = 40 + r() * 26,
      l = 14 + r() * 30,
      w = 1.5 + r() * 3.2;
    x.fillStyle = br ? (r() < 0.5 ? '#7a4630' : '#4d2c2a') : r() < 0.4 ? '#3f5296' : '#26336a';
    x.beginPath();
    x.moveTo(u - w, v);
    x.quadraticCurveTo(u, v - 6, u + w, v);
    x.lineTo(u + (r() - 0.5) * 5, v + l);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
const SEG = {
  Arm: [[0.189, 1.368, 0.012], [0.358, 1.176, 0.014], 0.95],
  ForeArm: [[0.358, 1.176, 0.014], [0.485, 1.054, 0.195], 0.75],
  UpLeg: [[0.104, 0.923, -0.011], [0.143, 0.48, 0.027], 1.15],
  Leg: [[0.143, 0.48, 0.027], [0.187, 0.07, 0.006], 0.85],
};
function fatBones() {
  return boneNames.map((name) => {
    const m = /^(Left|Right)(Arm|ForeArm|UpLeg|Leg)$/.exec(name);
    if (m) {
      const S = SEG[m[2]],
        x = m[1] === 'Left' ? 1 : -1;
      return { a: new V(S[0][0] * x, S[0][1], S[0][2]), b: new V(S[1][0] * x, S[1][1], S[1][2]), k: S[2] };
    }
    return /^(Hips|LHipJoint|RHipJoint|LowerBack|Spine|Spine1)$/.test(name) ? 1 : 0;
  });
}
function fat(base, w) {
  const e = (w - 1) * 2.1;
  const g = base.clone();
  g.userData = {};
  const P = g.attributes.position,
    I = g.attributes.skinIndex,
    W = g.attributes.skinWeight,
    B = axes,
    p = new V(),
    d = new V(),
    q = new V(),
    t = new V(),
    sm = THREE.MathUtils.smoothstep;
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    d.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const v = W.getComponent(i, k),
        b = v && B[I.getComponent(i, k)];
      if (!b) continue;
      if (b === 1) {
        const belly = Math.exp(-(((p.y - 1.06) / 0.13) ** 2)),
          up = 1 - sm(p.y, 1.3, 1.43),
          f = (0.62 + (e > 0 ? 0.55 : 0.1) * belly) * up;
        q.set(p.x * f * 0.92, 0, (p.z - 0.012) * f * (p.z > 0 && e > 0 ? 1.25 : 1));
      } else {
        t.subVectors(b.b, b.a);
        const u = clamp(q.subVectors(p, b.a).dot(t) / t.lengthSq(), 0, 1),
          end = b.k === 0.75 || b.k === 0.85 ? 1 - sm(u, 0.62, 0.95) : 1,
          top = b.k === 0.95 ? 0.35 + 0.65 * sm(u, 0, 0.35) : 1;
        q.copy(p)
          .sub(b.a)
          .addScaledVector(t, -u)
          .multiplyScalar(b.k * end * top);
      }
      d.addScaledVector(q, v);
    }
    P.setXYZ(i, p.x + d.x * e, p.y + d.y * e, p.z + d.z * e);
  }
  return g;
}

const boneNames =
  'Hips LHipJoint LeftUpLeg LeftLeg LeftFoot LeftToeBase LowerBack Spine Spine1 LeftShoulder LeftArm LeftForeArm LeftHand LeftFingerBase LeftHandFinger1 LThumb Neck Neck1 Head RightShoulder RightArm RightForeArm RightHand RightFingerBase RightHandFinger1 RThumb RHipJoint RightUpLeg RightLeg RightFoot RightToeBase'.split(
    ' '
  );
const axes = fatBones();
const fields = { position: 3, normal: 3, uv: 2, skinIndex: 4, skinWeight: 4 };

function bindHead(g, body) {
  const n = g.attributes.position.count,
    idx = body.skeleton.bones.findIndex((b) => b.name === 'Head');
  const ids = new Uint16Array(n * 4),
    weights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    ids[i * 4] = idx;
    weights[i * 4] = 1;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(ids, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  return g;
}

// Decode interleaved GLTF attributes once. All parts share the same bind matrix.
export function preparePlayerGeometry(source) {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of Object.entries(fields)) {
    const a = source.attributes[name];
    if (!a) continue;
    const A = name === 'skinIndex' ? Uint16Array : Float32Array;
    const b = new THREE.BufferAttribute(new A(a.count * size), size);
    for (let i = 0; i < a.count; i++) {
      b.setXY(i, a.getX(i), a.getY(i));
      if (size >= 3) b.setZ(i, a.getZ(i));
      if (size === 4) b.setW(i, a.getW(i));
    }
    g.setAttribute(name, b);
  }
  if (source.index) g.setIndex(source.index.clone());
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

export function mergeSkinnedGeometries(parts) {
  const gs = parts.filter(Boolean).map((g) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    return g.index ? g.toNonIndexed() : g;
  });
  const count = gs.reduce((n, g) => n + g.attributes.position.count, 0),
    merged = new THREE.BufferGeometry();
  for (const [name, size] of Object.entries(fields)) {
    const A = name === 'skinIndex' ? Uint16Array : Float32Array;
    const data = new A(count * size);
    let offset = 0;
    for (const g of gs) {
      const a = g.attributes[name];
      if (a) data.set(a.array, offset);
      offset += g.attributes.position.count * size;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  return merged;
}

function split(g, select) {
  const yes = [],
    no = [],
    ids = g.index.array;
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i],
      b = ids[i + 1],
      c = ids[i + 2];
    (select(a, b, c) ? yes : no).push(a, b, c);
  }
  return [g.clone().setIndex(yes), g.setIndex(no)];
}

export function buildWarpedBodyAndFace(f, baseBodyGeo, baseEyesGeo, bodyW = f.bodyW) {
  const body = fat(baseBodyGeo, bodyW),
    eyes = baseEyesGeo.clone(),
    o = [];
  for (const g of [body, eyes]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.46) p.setXYZ(i, ...warp(f, p.getX(i), p.getY(i), p.getZ(i), o));
    g.computeVertexNormals();
  }
  const p = body.attributes.position,
    ix = body.index.array,
    face = [],
    skin = [];
  const underKit = (i) => {
    const x = Math.abs(p.getX(i)),
      y = p.getY(i);
    return y > 0.69 && y < 1.405 && x < (y < 1.17 ? 0.19 : 0.135);
  };
  const front = (i) => p.getY(i) > 1.475 && Math.abs(p.getX(i)) < 0.1 && p.getZ(i) > 0.018;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i],
      b = ix[i + 1],
      c = ix[i + 2];
    if (underKit(a) && underKit(b) && underKit(c)) continue;
    (front(a) && front(b) && front(c) ? face : skin).push(a, b, c);
  }
  const faceGeo = body.clone().setIndex(face);
  for (const g of [faceGeo, eyes]) {
    const { position: p, uv } = g.attributes;
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, clamp((p.getX(i) - X0) / 0.2, 0.01, 0.99), clamp(1 - (Y1 - p.getY(i)) / 0.26, 0.01, 0.99));
  }
  return { bodyGeo: body.setIndex(skin), faceGeo, eyeGeo: eyes };
}

export function deflateJerseySleeves(base, w = 1) {
  const g = fat(base, w),
    { position: p, uv } = g.attributes,
    src = base.attributes.position;
  const a = new V(...SEG.Arm[0]),
    axis = new V(...SEG.Arm[1]).sub(a),
    v = new V(),
    center = new V();
  for (let i = 0; i < p.count; i++) {
    const x = src.getX(i),
      y = src.getY(i),
      front = Math.abs(uv.getX(i) - (0.25 + 0.641 * x)) < Math.abs(uv.getX(i) - (0.75 - 0.641 * x));
    uv.setXY(i, front ? 0.25 + 0.641 * x : 0.75 - 0.641 * x, 1.092 - 0.714 * y);
    if (Math.abs(x) <= 0.165 || y < 1.16) continue;
    v.fromBufferAttribute(p, i);
    v.x = Math.abs(v.x);
    const u = clamp(center.subVectors(v, a).dot(axis) / axis.lengthSq(), 0, 1);
    center.copy(a).addScaledVector(axis, u);
    const k = SM(0.165, 0.235, Math.abs(x)) * SM(1.16, 1.25, y);
    v.lerp(center, k * (0.26 + 0.47 * SM(0.05, 0.54, u)));
    p.setXYZ(i, v.x * Math.sign(x), v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// Keep both ends of a triangle on the same side of the cylindrical seam.
function roll(geo, x0, y0, w, h, coords) {
  const g = geo.index ? geo.toNonIndexed() : geo,
    { position: p, uv } = g.attributes;
  const theta = [],
    t = [];
  for (let i = 0; i < p.count; i += 3) {
    for (let j = 0; j < 3; j++) [theta[j], t[j]] = coords(p.getX(i + j), p.getY(i + j), p.getZ(i + j), i + j);
    const seam = Math.max(...theta) - Math.min(...theta) > Math.PI;
    for (let j = 0; j < 3; j++) {
      const a = theta[j] + (seam && theta[j] < 0 ? 2 * Math.PI : 0);
      uv.setXY(i + j, x0 + w * clamp((a + Math.PI) / (3 * Math.PI), 0.008, 0.992), y0 + h * clamp(t[j], 0.012, 0.988));
    }
  }
  return g;
}

function shorts(base, w) {
  const g = fat(base, w),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      x = p.getX(i),
      z = p.getZ(i);
    const k = 1 + 0.105 * (1 - SM(0.56, 0.76, y));
    p.setXYZ(i, x + (x - Math.sign(x) * 0.125) * (k - 1), y, 0.022 + (z - 0.022) * k);
  }
  g.computeVertexNormals();
  return roll(g, 0, 0.5, 0.5, 0.28, (x, y, z) => [
    Math.atan2(z - 0.022, Math.abs(x) - lerp(0.115, 0.05, SM(0.78, 1, y))),
    (1.026 - y) / 0.5,
  ]);
}

function socks(base, w) {
  const g = fat(base, w),
    p = g.attributes.position;
  const [shins, crew] = split(g, (a, b, c) => Math.max(p.getY(a), p.getY(b), p.getY(c)) > 0.245);
  const q = shins.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i),
      y = q.getY(i),
      u = clamp((y - 0.07) / 0.41, 0, 1);
    q.setXYZ(i, lerp(Math.sign(x) * lerp(0.187, 0.143, u), x, 0.93), y, lerp(lerp(0.006, 0.027, u), q.getZ(i), 0.93));
  }
  const ankle = crew.toNonIndexed(),
    a = ankle.attributes.position;
  ankle.computeBoundingBox();
  const top = ankle.boundingBox.max.y;
  for (let i = 0; i < a.count; i++) {
    const y = a.getY(i);
    a.setY(i, y + (0.245 - top) * SM(0.16, top, y));
  }
  return [
    shins,
    roll(ankle, 0.5, 0.5, 0.5, 0.5, (x, y, z) => [Math.atan2(z - 0.014, Math.abs(x) - 0.175), (0.245 - y) / 0.166]),
  ];
}

export function highTops(base) {
  const g = base.clone(),
    { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      y = Math.max(0, p.getY(i));
    p.setY(i, y);
    uv.setXY(i, 0.5 * clamp((z + 0.065) / 0.275, 0.01, 0.99), 0.78 + 0.16 * clamp(1 - (y + 0.005) / 0.215, 0.02, 0.98));
  }
  g.computeVertexNormals();
  return g;
}

function limbs(body, side, wrist) {
  if (side === 'none') return;
  const a = new V(...SEG.Arm[0]),
    b = new V(...SEG.Arm[1]);
  const upper = b.clone().sub(a),
    lower = new V(...SEG.ForeArm[1]).sub(b);
  const mid = upper.clone().normalize().add(lower.clone().normalize()).normalize();
  const p = body.attributes.position,
    n = body.attributes.normal,
    v = new V(),
    q = new V();
  const u = new Float32Array(p.count).fill(-1),
    lo = wrist ? 0.84 : 0.59,
    hi = wrist ? 0.96 : 0.83;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (Math.abs(v.x) < 0.215 || v.y < 0.91 || v.y > 1.39 || (side !== 'both' && (v.x > 0 ? 'L' : 'R') !== side))
      continue;
    v.x = Math.abs(v.x);
    const k = SM(-0.05, 0.05, q.subVectors(v, b).dot(mid));
    u[i] =
      lerp(q.subVectors(v, a).dot(upper) / upper.lengthSq(), 1 + q.subVectors(v, b).dot(lower) / lower.lengthSq(), k) *
      0.5;
  }
  const [shell] = split(
    body.clone(),
    (i, j, k) => Math.min(u[i], u[j], u[k]) >= 0 && Math.min(u[i], u[j], u[k]) < hi && Math.max(u[i], u[j], u[k]) > lo
  );
  const { position, uv } = shell.attributes;
  for (const i of new Set(shell.index.array)) {
    const t = clamp(u[i], lo, hi),
      axis = t < 0.5 ? upper : lower;
    v.fromBufferAttribute(p, i).addScaledVector(q.fromBufferAttribute(n, i), wrist ? 0.011 : 0.0015);
    q.copy(axis);
    q.x *= Math.sign(v.x);
    v.addScaledVector(q, 2 * (t - u[i]));
    position.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(
      i,
      (wrist ? 0.24 : 0) + (wrist ? 0.12 : 0.22) * lerp(0.02, 0.98, (t - lo) / (hi - lo)),
      0.97 + 0.023 * n.getZ(i)
    );
  }
  return shell;
}

function headband(f, body) {
  if (!f.headband) return;
  const sk = skullOf(body),
    g = new THREE.BufferGeometry(),
    points = [],
    uv = [],
    indices = [],
    o = [];
  for (let i = 0; i <= 64; i++)
    for (let j = 0; j <= 4; j++) {
      const a = (i * Math.PI) / 32,
        y = 1.652 + (0.026 * j) / 4;
      let phi = 0;
      for (let k = 0; k < 5; k++) phi = Math.asin(clamp((y - HC.y) / sk(a, phi), -0.95, 0.95));
      const r = sk(a, phi) * Math.cos(phi) + 0.005;
      points.push(...warp(f, r * Math.sin(a), y, HC.z + r * Math.cos(a), o));
      uv.push(0.382 + (0.116 * i) / 64, 0.998 - (0.056 * j) / 4);
      const k = i * 5 + j;
      if (i && j) indices.push(k - 6, k - 1, k, k - 6, k, k - 5);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return bindHead(g, body);
}

export function makeFoldCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 140; i++) {
    const x = 512 * rand(),
      y = 512 * rand(),
      d = rand() * 32 - 16;
    ctx.fillStyle = i % 2 ? INK : PAPER;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + d, y + 24, x + d + 3, y + rand() * 65);
    ctx.lineTo(x + rand() * 4, y);
    ctx.fill();
  }
  return canvas;
}

function printNumber(ctx, text, x, y, size, trim, back) {
  const layer = document.createElement('canvas');
  layer.width = 224;
  layer.height = size + 26;
  const pen = layer.getContext('2d');
  const outline = new THREE.Color(trim).getHSL({}, THREE.SRGBColorSpace).l < 0.48 ? PAPER : INK;
  const type = (c, dx, dy, color, stroke) => {
    c.save();
    c.translate(104 + dx, size + dy);
    c.transform(1, 0, -0.12, 1, 0, 0);
    c.font = '900 ' + size + 'px "Barlow Condensed",Impact,sans-serif';
    c.textAlign = 'center';
    c.lineJoin = 'round';
    if (stroke) {
      c.lineWidth = 10;
      c.strokeStyle = stroke;
      c.strokeText(text, 0, 0, 156);
    }
    c.fillStyle = color;
    c.fillText(text, 0, 0, 156);
    c.restore();
  };
  // Mask the dots with just the glyph fill, keeping the keyline clean.
  type(pen, 0, 0, trim);
  if (back) {
    pen.globalCompositeOperation = 'source-atop';
    pen.fillStyle = outline;
    pen.globalAlpha = 0.27;
    pen.beginPath();
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 35; i++) {
        const cx = 6 * i + (j % 2) * 3, cy = size - 61 + j * 6, radius = 0.4 + 0.155 * j;
        pen.moveTo(cx + radius, cy);
        pen.arc(cx, cy, radius, 0, Math.PI * 2);
      }
    pen.fill();
  }
  ctx.save();
  ctx.translate(x - 104, y - size);
  type(ctx, 4, 5, INK, INK);
  type(ctx, 0, 0, trim, outline);
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

export function paintKitAtlas(f, player, fold) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const css = (color) => (typeof color === 'number' ? new THREE.Color(color).getStyle() : color);
  const kit = f.kit || {
    primary: css(player.teamColor ?? f.teamColor), secondary: css(player.trim ?? f.trim),
    pattern: 'side', number: PAPER, socks: PAPER,
  };
  const team = kit.primary;
  const trim = kit.secondary;
  // A near-black jersey and near-black shorts still need a visible stripe.
  const lightness = (color) => new THREE.Color(color).getHSL({}, THREE.SRGBColorSpace).l;
  const shortsInk = kit.shorts && Math.abs(lightness(kit.shorts) - lightness(team)) > 0.16 ? team : trim;
  const edge = f.kit && ['s03', 's22'].includes(f.id) ? '#d5a442' : trim;
  const shoe = { base: kit.shorts || team, sole: PAPER, accent: kit.sneakerAccent || trim, collar: team, lace: PAPER };
  const rect = (color, ...args) => {
    ctx.fillStyle = color;
    ctx.fillRect(...args);
  };
  const stripe = (color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const fill = (color) => {
    ctx.fillStyle = color;
    ctx.fill();
  };
  const rib = (width) => {
    fill(f.skin);
    stripe(INK, width + 8);
    stripe(edge, width);
    ctx.save();
    ctx.setLineDash([1.5, 4.5]);
    ctx.globalAlpha = 0.38;
    stripe(INK, width - 1);
    ctx.restore();
  };
  // Torso UVs are centred on 256 / 768. Each leg wraps once around a 512px panel.
  function panel(x, y, h, shorts, back = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, 512, h);
    ctx.clip();
    rect(shorts ? kit.shorts || team : team, 0, 0, 512, h);
    const ink = shorts ? shortsInk : trim;
    if (shorts) ctx.globalAlpha = 0.72;
    switch (kit.pattern) {
      case 'vstripes':
        for (let i = -4; i <= 4; i++) rect(ink, 272 + i * 64, 0, 32, h);
        break;
      case 'hstripes':
        for (let i = 16; i < h; i += 75) rect(ink, 0, i, 512, 32);
        break;
      case 'half':
        rect(ink, back ? 0 : 256, 0, 256, h);
        break;
      case 'side':
        rect(ink, 0, 0, shorts ? 65 : 181, h);
        rect(ink, shorts ? 447 : 331, 0, 181, h);
        break;
      case 'sash':
        ctx.beginPath();
        ctx.moveTo(back ? 105 : 407, 0);
        ctx.lineTo(back ? 407 : 105, h);
        stripe(ink, 64);
        break;
      case 'solid': break;
    }
    ctx.restore();
  }
  panel(0, 0, 512, false);
  panel(512, 0, 512, false, true);
  panel(0, 512, 286, true);
  if (fold) {
    ctx.globalAlpha = 0.08;
    ctx.drawImage(fold, 0, 0, 1024, 800);
    ctx.globalAlpha = 1;
  }
  for (const back of [false, true]) {
    const cx = back ? 768 : 256;
    ctx.save();
    ctx.translate(cx, 0);
    ctx.lineJoin = 'round';
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      rect(INK, 93, 210, 21, 285);
      rect(edge, 96, 210, 14, 285);
      rect(INK, 89, 220, 1.5, 272);
      ctx.globalAlpha = 0.55;
      for (let y = 224; y < 485; y += 8) rect(PAPER, 91, y, 1, 4);
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.moveTo(80, 168);
      ctx.lineTo(145, 235);
      ctx.lineTo(93, 286);
      fill(INK);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(108, 0);
      ctx.bezierCurveTo(103, 85, 72, 164, 121, 225);
      ctx.lineTo(256, 292);
      ctx.lineTo(256, 0);
      rib(8);
      ctx.restore();
    }
    ctx.globalAlpha = 0.24;
    rect(INK, -144, 470, 288, 26);
    ctx.globalAlpha = 1;
    rect(INK, -144, 476, 288, 2);
    rect(INK, -144, 485, 288, 3);
    ctx.beginPath();
    ctx.moveTo(-67, 0);
    if (back) ctx.quadraticCurveTo(0, 147, 67, 0);
    else {
      ctx.lineTo(-46, 63);
      ctx.lineTo(0, 119);
      ctx.lineTo(46, 63);
      ctx.lineTo(67, 0);
    }
    rib(10);
    ctx.textAlign = 'center';
    ctx.font = '900 34px "Smiley Sans","Microsoft YaHei",sans-serif';
    const mark = back ? player.name || f.name : player.wordmark || f.wordmark;
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.fillStyle = PAPER;
    const y = back ? 137 : 176;
    ctx.strokeText(mark, 0, y, 169);
    ctx.fillText(mark, 0, y, 169);
    printNumber(ctx, String(player.jerseyNum ?? f.jerseyNum), 0, back ? 353 : 333, back ? 205 : 168, kit.number, back);
    ctx.restore();
  }
  // The cylindrical wrap puts the outside of both thighs at x = 171.
  rect(INK, 146, 512, 50, 286);
  rect(edge, 151, 512, 40, 286);
  rect(INK, 163, 512, 16, 286);
  rect(team, 166, 512, 10, 286);
  rect(INK, 0, 512, 512, 39);
  rect(team, 0, 517, 512, 29);
  for (const y of [522, 539]) rect(INK, 0, y, 512, 2);
  rect(edge, 0, 528, 512, 6);
  rect(INK, 0, 758, 512, 40);
  rect(edge, 0, 763, 512, 14);
  rect(kit.shorts || team, 0, 780, 512, 12);
  rect(trim, 0, 783, 512, 5);

  rect(kit.socks, 512, 512, 512, 512);
  ctx.globalAlpha = 0.15;
  for (let i = 516; i < 1024; i += 12) rect('#e7d9c2', i, 512, 3, 512);
  ctx.globalAlpha = 1;
  rect(INK, 512, 521, 512, 5);
  rect(INK, 512, 539, 512, 34);
  rect(team, 512, 544, 512, 24);
  rect(INK, 512, 582, 512, 17);
  rect(edge, 512, 586, 512, 9);

  // Side projection of the high-top. The toe only occupies the lowest 28 px.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 798, 512, 165);
  ctx.clip();
  ctx.lineJoin = ctx.lineCap = 'round';
  rect(shoe.base, 0, 798, 512, 165);
  ctx.beginPath();
  ctx.moveTo(0, 798);
  ctx.lineTo(229, 798);
  ctx.lineTo(196, 843);
  ctx.quadraticCurveTo(120, 874, 0, 853);
  fill(shoe.collar);
  stripe(INK, 6);
  ctx.beginPath();
  ctx.moveTo(4, 824);
  ctx.quadraticCurveTo(112, 844, 212, 819);
  stripe(INK, 13);
  stripe(shoe.accent, 6);
  rect(INK, 46, 800, 27, 70);
  rect(shoe.accent, 51, 801, 17, 62);
  rect(INK, 51, 843, 17, 4);

  ctx.beginPath();
  ctx.moveTo(12, 887);
  ctx.lineTo(100, 875);
  ctx.quadraticCurveTo(157, 903, 172, 934);
  ctx.lineTo(277, 942);
  ctx.lineTo(361, 913);
  ctx.lineTo(512, 932);
  ctx.lineTo(512, 951);
  ctx.lineTo(0, 951);
  ctx.closePath();
  fill(shoe.collar);
  stripe(INK, 5);
  ctx.beginPath();
  ctx.moveTo(35, 859);
  ctx.lineTo(201, 912);
  ctx.lineTo(274, 909);
  ctx.lineTo(191, 931);
  ctx.lineTo(77, 910);
  ctx.closePath();
  fill(shoe.accent);
  stripe(INK, 5);

  // The eyestay follows the actual ankle-to-vamp contour of player.glb.
  for (let i = 0; i < 6; i++) {
    const x = 162 + i * 31, y = 863 + 18 * i - 1.1 * i * i;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    fill(INK);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 23, y - 27 + i * 2);
    stripe(INK, 10);
    stripe(shoe.lace, 5);
  }
  ctx.beginPath();
  ctx.moveTo(363, 950);
  ctx.quadraticCurveTo(400, 917, 512, 938);
  ctx.lineTo(512, 953);
  fill(shoe.accent);
  stripe(INK, 5);

  // Mudguard, foam and rubber share one edge right around the toe bumper.
  ctx.beginPath();
  ctx.moveTo(0, 932);
  ctx.quadraticCurveTo(120, 930, 245, 940);
  ctx.quadraticCurveTo(356, 945, 512, 941);
  ctx.lineTo(512, 963);
  ctx.lineTo(0, 963);
  fill(shoe.sole);
  stripe(INK, 5);
  rect(INK, 46, 938, 106, 12);
  rect(shoe.accent, 50, 941, 98, 6);
  rect(INK, 0, 952, 512, 11);
  for (let x = 14; x < 512; x += 24) rect(shoe.base, x, 953, 5, 4);
  ctx.restore();
  rect(f.skin, 0, 963, 512, 61);
  if (f.tattoo) {
    rect('#443944', 12, 963, 9, 61);
    rect('#3e3441', 29, 963, 32, 61);
    rect('#59434a', 71, 963, 8, 61);
    for (let x = 95; x < 206; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 963);
      ctx.lineTo(x + 14, 995);
      ctx.lineTo(x, 1024);
      stripe('#483947', 9);
    }
  }
  rect(GOLD, 240, 963, 134, 61);
  rect('#cc862d', 252, 963, 6, 61);
  rect('#cc862d', 353, 963, 6, 61);
  rect(f.headband || team, 383, 963, 129, 61);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

// Weld nearby bind-space vertices and discard collapsed faces. Preserve each
// representative's original skin weights so the outline follows the same rig.
function silhouette(parts) {
  const cells = new Map(),
    indices = [],
    points = [],
    weights = [],
    joints = [];
  for (const g of parts) {
    const { position: p, skinIndex, skinWeight } = g.attributes,
      tri = [];
    const count = g.index?.count ?? p.count;
    for (let i = 0; i < count; i++) {
      const k = g.index ? g.index.array[i] : i;
      const x = p.getX(k),
        y = p.getY(k),
        z = p.getZ(k);
      const key = Math.round(x * 58) * 65536 + Math.round(y * 58) * 256 + Math.round(z * 58);
      let id = cells.get(key);
      if (id === undefined) {
        id = points.length / 3;
        cells.set(key, id);
        points.push(x, y, z);
        for (let j = 0; j < 4; j++) {
          joints.push(skinIndex.getComponent(k, j));
          weights.push(skinWeight.getComponent(k, j));
        }
      }
      tri[i % 3] = id;
      if (i % 3 === 2 && tri[0] !== tri[1] && tri[1] !== id && tri[0] !== id) indices.push(...tri);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((points.length / 3) * 2), 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function buildPlayerParts(base, f) {
  const { bodyGeo, faceGeo, eyeGeo } = buildWarpedBodyAndFace(f, base.body.geometry, base.eyes);
  const [shins, crew] = socks(base.socks, f.bodyW);
  const hair = buildHairGeometry(f, f.id, base.body);
  const tank = deflateJerseySleeves(base.jersey, f.bodyW),
    pants = shorts(base.shorts, f.bodyW);
  const kit = mergeSkinnedGeometries([
    tank,
    pants,
    crew,
    base.shoes,
    limbs(bodyGeo, f.sleeve, false),
    limbs(bodyGeo, f.wristband, true),
    headband(f, base.body),
  ]);
  const body = mergeSkinnedGeometries([bodyGeo, shins]),
    face = mergeSkinnedGeometries([faceGeo, eyeGeo]);
  return { kit, body, face, hair, rim: silhouette([body, kit, faceGeo, hair]) };
}

export function createPlayerCelMaterial(kind, map, color = 0xffffff) {
  const m = new THREE.MeshBasicMaterial({ color, map, side: kind === 'hair' ? THREE.DoubleSide : THREE.FrontSide });
  const uniforms = (m.userData.cel = {
    uSun: { value: new V() },
    uSil: { value: 0 },
    uSilRim: { value: new THREE.Color(PAPER) },
    uAwaken: { value: 0 },
  });
  const flat = kind === 'face' || kind === 'hair';
  m.customProgramCacheKey = () => (flat ? 'court-flat-v3' : 'court-cel-v3');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      'varying vec3 vCelNormal;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      #ifdef USE_SKINNING
        vCelNormal = transformedNormal;
      #else
        vCelNormal = normalMatrix * normal;
      #endif
    `
      );
    s.fragmentShader =
      'varying vec3 vCelNormal; uniform vec3 uSun, uSilRim; uniform float uSil, uAwaken;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 direction = normalize(vCelNormal);
      float edge = 1. - abs(direction.z);
      float lit = step(-.09, dot(direction, mat3(viewMatrix) * uSun));
      ${flat ? '' : 'outgoingLight *= mix(vec3(.54, .56, .77), vec3(1.), lit);'}
      outgoingLight = mix(outgoingLight,vec3(1.,.651,.074),uAwaken*step(.67,edge));
      outgoingLight = mix(outgoingLight,mix(vec3(.004,.007,.03),uSilRim,step(.53,edge)),uSil);
      #include <opaque_fragment>
    `
      );
  };
  return m;
}
