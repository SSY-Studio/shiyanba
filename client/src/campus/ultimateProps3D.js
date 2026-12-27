import * as T from 'three';

const { sin, cos, PI, max, min, abs } = Math;
const { clamp, smoothstep, lerp } = T.MathUtils;
const INK = 0x0d1430, PAPER = 0xfbf0d9, GOLD = 0xffd34d, SAND = 0xe8ae3d, CLAY = 0xc85024;
const TAU = PI * 2;
const COBALT = 0x1b56e0, RED = 0xe2311f, PINK = 0xee8fae, ICE = 0x7be8ff;
export const SIU_STOMP = 0.885, SHATTER_BEAT = 0.255, BUZZER_RELEASE = 0.4;
export const LEFT_CUT = 0.215, RIGHT_CUT = 0.374, TEMPO = 8;
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const oval = () => new T.SphereGeometry(1, 16, 12);
const tuft = () => new T.ConeGeometry(1, 1, 7);
const facet = () => new T.OctahedronGeometry(1);
const palette = (...hex) => hex.map((c) => new T.Color(c));

// Bake indexed and non-indexed primitives into a single draw. Colors are
// linear, with the fourth component reserved for printed (unlit) details.
function mergeParts(parts) {
  const xyz = [], normals = [], colors = [], indices = [];
  const stamp = new T.Object3D(), tint = new T.Color();
  for (const [g, hex, pos, rot, scale, unlit] of parts) {
    const base = xyz.length / 3;
    stamp.position.set(0, 0, 0);
    stamp.rotation.set(0, 0, 0);
    stamp.scale.setScalar(1);
    if (pos) stamp.position.fromArray(pos);
    if (rot) stamp.rotation.fromArray(rot);
    if (scale) stamp.scale.fromArray(scale);
    stamp.updateMatrix();
    g.applyMatrix4(stamp.matrix);
    tint.setHex(hex);
    const { position, normal } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      xyz.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colors.push(tint.r, tint.g, tint.b, unlit ? 1 : 0);
    }
    const count = g.index ? g.index.count : position.count;
    for (let i = 0; i < count; i++) indices.push(base + (g.index ? g.index.getX(i) : i));
    g.dispose();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('aColor', new T.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  return geometry;
}

function cel(outlineWidth = 0) {
  return new T.ShaderMaterial({
    uniforms: {
      uSun: { value: new T.Vector3(-0.38, 0.8, 0.47).normalize() },
      uSil: { value: 0 }, uSilRim: { value: new T.Color(PAPER) }, uFlash: { value: 0 },
      uInk: { value: new T.Color(INK) }, uPaper: { value: new T.Color(PAPER) },
      uWidth: { value: outlineWidth },
    },
    side: outlineWidth ? T.BackSide : T.FrontSide,
    vertexShader: `
      attribute vec4 aColor;
      varying vec4 paint;
      varying vec3 n;
      uniform float uWidth;
      void main() {
        vec4 p = vec4(position + normal * uWidth, 1.);
        vec3 localN = normal;
        paint = aColor;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          mat3 m = mat3(instanceMatrix);
          localN = m * (normal / max(vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])),vec3(.000001)));
        #endif
        #ifdef USE_INSTANCING_COLOR
          if (aColor.a < .5) paint.rgb *= instanceColor;
        #endif
        n = normalMatrix * localN;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      varying vec4 paint;
      varying vec3 n;
      uniform vec3 uSun, uSilRim, uInk, uPaper;
      uniform float uSil, uFlash, uWidth;
      void main() {
        vec3 N = normalize(n);
        float light = step(-.09, dot(N, mat3(viewMatrix) * uSun));
        float edge = 1. - abs(N.z);
        vec3 c = paint.rgb * mix(vec3(.56,.51,.63),vec3(1.),max(light,paint.a));
        c = mix(c, uPaper, .32 * step(.77,edge) * light * (1.-paint.a));
        c = mix(c, uPaper, uFlash);
        if (uWidth > 0.) c = uInk;
        c = mix(c, mix(uInk,uSilRim,max(step(.6,edge),sign(uWidth))),uSil);
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
}

function prop(parts, outlineWidth = 0, materials) {
  const g = mergeParts(parts), mesh = new T.Mesh(g, cel());
  mesh.frustumCulled = false;
  materials?.push(mesh.material);
  if (outlineWidth) {
    const outline = new T.Mesh(g, cel(outlineWidth));
    outline.frustumCulled = false;
    materials?.push(outline.material);
    mesh.add(outline);
  }
  return mesh;
}

function release(root) {
  root.removeFromParent();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry !== o.parent?.geometry) o.geometry.dispose();
    o.material.dispose();
    o.dispose?.();
  });
}

export function createCamelHeadProp() {
  const group = new T.Group(), materials = [];
  const ochre = 0xc38735, honey = 0xe5b35c, dark = 0x8f571e, cream = 0xeec477;
  const skull = [
    [oval(), 0xd99c43, [0, -0.076, -0.018], null, [0.131, 0.09, 0.122]],
    [oval(), honey, [0, 0.018, -0.005], null, [0.151, 0.15, 0.145]],
    [oval(), honey, [0, 0.004, 0.136], [0.25, 0, 0], [0.09, 0.086, 0.153]],
    [oval(), 0xd99c43, [0, 0.018, 0.198], [0.42, 0, 0], [0.079, 0.067, 0.097]],
  ];
  const detail = [];
  for (let i = 0; i < 11; i++) {
    const a = TAU * i / 11;
    skull.push([tuft(), i % 2 ? ochre : 0xd99c43, [0.102 * sin(a), -0.102, 0.099 * cos(a) - 0.013],
      [PI - 0.32 * cos(a), 0, 0.32 * sin(a)], [0.042, 0.108, 0.041]]);
  }
  for (let i = -2; i <= 2; i++) {
    skull.push([tuft(), i % 2 ? dark : ochre, [0.034 * i, 0.154 - 0.011 * abs(i), 0.012 - 0.023 * i],
      [-0.48, 0, -0.63 + i * 0.13], [0.048, 0.124 - 0.01 * abs(i), 0.053]]);
  }
  for (const s of [-1, 1]) {
    skull.push(
      [oval(), honey, [s * 0.086, -0.025, 0.065], null, [0.069, 0.081, 0.089]],
      [oval(), cream, [s * 0.043, -0.032, 0.259], [0.18, 0, 0], [0.064, 0.062, 0.083]]
    );
    const yaw = s * 0.58;
    detail.push(
      [oval(), INK, [s * 0.052, -0.015, 0.334], [-0.31, s * 0.25, s * 0.45], [0.023, 0.008, 0.006], true],
      [oval(), INK, [s * 0.092, 0.041, 0.106], [0, yaw, 0], [0.051, 0.037, 0.025], true],
      [oval(), PAPER, [s * 0.094, 0.041, 0.11], [0, yaw, 0], [0.048, 0.034, 0.024], true],
      [oval(), INK, [s * 0.095, 0.041, 0.134], [0, yaw, 0], [0.016, 0.022, 0.009], true],
      [oval(), PAPER, [s * 0.095 - 0.003, 0.043, 0.144], null, [0.004, 0.004, 0.003], true],
      [oval(), 0xd79c45, [s * 0.1, 0.066, 0.114], [0, yaw, s * 0.19], [0.055, 0.023, 0.027]],
      [oval(), INK, [s * 0.103, 0.048, 0.126], [0, yaw, s * 0.19], [0.055, 0.0045, 0.016], true],
      [oval(), dark, [s * 0.086, 0.093 + s * 0.005, 0.098], [0, yaw, s * 0.32], [0.059, 0.017, 0.023]],
      [box(0.028, 0.028, 0.019), PAPER, [s * 0.016, -0.09 + s * 0.002, 0.313], [0.14, 0, 0.09], null, true]
    );
    for (let i = 0; i < 4; i++) {
      detail.push([tuft(), INK, [s * (0.129 + 0.009 * i), 0.06 + i * 0.002, 0.109 - i * 0.007],
        [0.22, 0, -s * (0.38 + i * 0.27)], [0.005, 0.047 + i * 0.004, 0.005], true]);
    }
  }
  detail.push(
    [oval(), INK, [0, -0.057, 0.326], [0.42, 0, 0], [0.004, 0.026, 0.006], true],
    [oval(), INK, [0, -0.079, 0.27], [0.09, 0, 0.115], [0.101, 0.011, 0.059], true],
    [oval(), INK, [0.098, -0.058, 0.246], [-0.44, 0, -0.52], [0.006, 0.021, 0.027], true]
  );
  group.add(prop(skull, 0.0048, materials), prop(detail, 0, materials));
  const jaw = new T.Group();
  jaw.position.set(0, -0.061, 0.126);
  jaw.add(prop([
    [oval(), ochre, [0, -0.032, 0.084], [0.1, 0, 0.08], [0.085, 0.033, 0.101]],
    [oval(), cream, [0, -0.046, 0.136], [0, 0, 0.08], [0.081, 0.025, 0.051]],
    [oval(), 0x662e29, [0, -0.019, 0.106], null, [0.076, 0.019, 0.067]],
    [tuft(), 0x9d6224, [0, -0.078, 0.103], [PI + 0.28, 0, 0.15], [0.041, 0.088, 0.043]],
    [tuft(), ochre, [-0.026, -0.067, 0.097], [PI, 0, -0.32], [0.032, 0.072, 0.035]],
  ], 0.0035, materials));
  group.add(jaw);
  function ear(s) {
    const joint = new T.Group();
    joint.position.set(s * 0.13, 0.09, -0.04);
    joint.add(prop([
      [oval(), honey, [0, 0.055, 0], null, [0.04, 0.074, 0.028]],
      [oval(), 0xf2cfa0, [0, 0.062, 0.017], null, [0.026, 0.051, 0.014]],
    ], 0.0038, materials));
    group.add(joint);
    return joint;
  }
  const leftEar = ear(1), rightEar = ear(-1);
  let flap = 0;
  function update(time, speed, roar, dt) {
    const run = clamp(speed / 6, 0, 1);
    flap += (run - flap) * (1 - Math.exp(-14 * dt));
    const sway = (0.065 + flap * 0.43) * sin(16 * time);
    leftEar.rotation.set(-0.26 + sway, 0.27, -0.77 + sway - roar * 0.31);
    rightEar.rotation.set(-0.22 - sway, -0.27, 0.75 + sway + roar * 0.26);
    jaw.rotation.x = 0.045 + (0.02 + 0.085 * flap) * (1 + sin(18 * time)) + 0.65 * roar;
    group.rotation.z = 0.027 * flap * sin(time * 12);
  }
  update(0, 0, 0, 0);
  return {
    group, leftEar, rightEar, jaw, materials, update,
    setSun(sun) {
      for (let i = 0; i < materials.length; i++) materials[i].uniforms.uSun.value.copy(sun);
    },
    setSilhouette(on, rimHex = PAPER) {
      for (let i = 0; i < materials.length; i++) {
        const u = materials[i].uniforms;
        u.uSil.value = on ? 1 : 0;
        u.uSilRim.value.set(rimHex);
      }
    },
    dispose() { release(group); },
  };
}

function batch(parts, count, stroke = 0) {
  const m = new T.InstancedMesh(mergeParts(parts), cel(), count);
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.setColorAt(0, new T.Color());
  m.instanceColor.setUsage(T.DynamicDrawUsage);
  if (stroke) {
    // The ink shell shares the exact same transform buffer and geometry.
    const edge = new T.InstancedMesh(m.geometry, cel(stroke), count);
    edge.instanceMatrix = m.instanceMatrix;
    edge.frustumCulled = false;
    m.add(edge);
  }
  return m;
}

function put(mesh, stamp, index, tint) {
  stamp.updateMatrix();
  mesh.setMatrixAt(index, stamp.matrix);
  mesh.setColorAt(index, tint);
}

function show(mesh) {
  mesh.visible = true;
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
}

function stage(scene, all) {
  for (const m of all) {
    m.frustumCulled = m.visible = false;
    scene.add(m);
  }
  return {
    all,
    hide() {
      for (let i = 0; i < all.length; i++) all[i].visible = false;
    },
    dispose() {
      for (let i = 0; i < all.length; i++) release(all[i]);
    },
  };
}

// Sand whorls and scalloped impact waves share the desert print shader.
function printDisc(radius, mode, a, b, c) {
  const m = new T.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uMode: { value: mode },
      uA: { value: new T.Color(a) }, uB: { value: new T.Color(b) },
      uC: { value: new T.Color(c) }, uInk: { value: new T.Color(INK) },
    },
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 pt;
      void main() {
        pt = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 pt;
      uniform float uTime, uMode;
      uniform vec3 uA, uB, uC, uInk;
      void main() {
        float r = length(pt);
        float a = atan(pt.y,pt.x) + uTime;
        vec3 color;
        if (uMode > 1.5) {
          float teeth = pow(max(0.,cos(a*24.)),6.);
          float edge = .88 + teeth * .115 - r;
          if (edge < 0. || r < .74) discard;
          color = min(edge,r-.74) < .027 ? uInk : uA;
        } else {
          float band = fract(a*.795775 + r*(2.32 + .18*sin(3.*a)) - uTime*2.);
          if (r < .14 || r > .86+.13*band || (band>.82 && r>.42)) discard;
          color = band < .09 ? uInk : band < .53 ? uA : band < .74 ? uB : uC;
        }
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const disc = new T.Mesh(new T.CircleGeometry(radius, 48), m);
  disc.rotation.x = -PI / 2;
  return disc;
}

function offset(out, from, forward, d, side, lateral, y) {
  out.copy(from).addScaledVector(forward, d).addScaledVector(side, lateral);
  out.y += y;
  return out;
}

function rays(count, inner, outer, color) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = TAU * i / count, h = (outer - inner) * (i % 2 ? 0.66 : 1);
    parts.push([tuft(), color, [-sin(a) * (inner + h / 2), cos(a) * (inner + h / 2), 0],
      [0, 0, a], [0.095, h, 0.04]]);
  }
  return parts;
}

export function createDesertStageFX(scene) {
  const disc = printDisc(4, 0, SAND, CLAY, PAPER);
  const dust = batch([[box(1, 1, 1), 0xffffff]], 72);
  const sunburst = prop([
    [new T.TorusGeometry(0.87, 0.085, 6, 48), SAND],
    [new T.TorusGeometry(0.72, 0.024, 6, 48), PAPER],
    ...rays(28, 0.93, 1.48, GOLD),
  ], 0.022);
  const waves = [printDisc(1, 2, SAND, PAPER, INK), printDisc(1, 2, PAPER, SAND, INK)];
  const confetti = batch([[box(0.064, 0.205, 0.014), 0xffffff]], 64);
  const { all, hide, dispose } = stage(scene, [disc, dust, sunburst, ...waves, confetti]);
  const stamp = new T.Object3D(), colors = palette(SAND, GOLD, PAPER, CLAY);
  const behind = new T.Vector3();
  function update(d) {
    hide();
    const { playProgress: p, heroPos: h, camera, right: r, forward: f, floor, miss } = d;
    const t = p * d.durations[2];
    if (p < 0.32) {
      disc.visible = true;
      disc.position.copy(h);
      disc.position.y = floor + 0.04;
      disc.scale.setScalar((0.2 + 0.8 * smoothstep(p, 0, 0.12)) * (1 - smoothstep(p, 0.18, 0.32)));
      disc.material.uniforms.uTime.value = t * 2.1;
    }
    if (p < 0.21 || (!miss && p >= SIU_STOMP)) {
      const size = p < 0.21 ? smoothstep(p, 0, 0.055) * (1 - smoothstep(p, 0.15, 0.21))
        : 0.97 + 0.08 * sin(PI * smoothstep(p, SIU_STOMP, 1));
      sunburst.visible = true;
      behind.set(0, 0, -1).applyQuaternion(camera.quaternion);
      sunburst.position.copy(h).addScaledVector(behind, 1.1);
      sunburst.position.y += 1.56;
      sunburst.quaternion.copy(camera.quaternion);
      sunburst.rotateZ(t * 0.44);
      sunburst.scale.setScalar(size);
    }
    if (p < 0.76) {
      const trail = smoothstep(p, 0.4, 0.52);
      for (let i = 0; i < 72; i++) {
        const u = (i * 0.618 + t * (0.75 + 0.06 * (i % 5))) % 1;
        const a = i * 2.4 + t * 5.5 + u * 1.8, radius = 0.5 + 0.13 * (i % 9) + 0.39 * u;
        const size = (0.038 + 0.093 * sin(PI * u)) * (1 - smoothstep(p, 0.72, 0.76));
        offset(stamp.position, h, f, lerp(radius * cos(a), -u * 4.6, trail), r,
          sin(a) * radius * (1 - trail * 0.52), 0.08 + u * (1.87 - trail * 0.95));
        stamp.rotation.set(a, i + t * 3, t * 7);
        stamp.scale.set(size, size, size * (1 + trail * 1.5));
        put(dust, stamp, i, colors[i % 3]);
      }
      show(dust);
    }
    const stomp = p >= SIU_STOMP && !miss, slam = p >= 0.72 && !miss;
    const age = (p - (stomp ? SIU_STOMP : slam ? 0.72 : 0.27)) * d.durations[2];
    if (age >= 0 && age < 0.56) {
      for (let i = 0; i < 2; i++) {
        const wave = waves[i], u = age / 0.56;
        wave.visible = true;
        wave.position.copy(stomp ? h : slam ? d.rim : d.contact);
        if (!i || stomp) {
          wave.rotation.set(-PI / 2, 0, 0);
          if (!slam || stomp) wave.position.y = floor + 0.055 + i * 0.007;
        } else {
          wave.quaternion.copy(camera.quaternion);
        }
        const reach = stomp ? (i ? 0.88 : 1.62) : (i ? 2.28 : 3.6);
        const radius = 0.32 + reach * (1 - (1 - u) ** 3);
        if (stomp) {
          // Keep the near lip above the letterbox while the wave spreads past both shoes.
          wave.rotation.set(-PI / 2, d.attacker.yaw, 0, 'YXZ');
          wave.scale.set(radius * min(1, camera.aspect * 1.26), radius * 0.49, 1);
        } else wave.scale.setScalar(radius);
        wave.material.uniforms.uTime.value = age * (i ? -1.4 : 1.4);
      }
    }
    if (stomp) {
      const u = clamp((p - SIU_STOMP) / (1 - SIU_STOMP), 0, 1);
      for (let i = 0; i < 64; i++) {
        const a = i * 2.4, radius = 0.86 + u * (0.94 + i % 8 * 0.27);
        stamp.position.set(h.x + radius * cos(a), floor + 0.14 + u * (4.1 + i % 9 * 0.36 - 3.75 * u),
          h.z + radius * sin(a));
        stamp.rotation.set(i + u * 11, u * 9 + a, a - u * 6);
        stamp.scale.setScalar((0.67 + 0.09 * (i % 6)) * (0.25 + 0.75 * smoothstep(u, 0, 0.17)));
        put(confetti, stamp, i, colors[i % 4]);
      }
      show(confetti);
    }
  }
  return { all, update, hide, dispose };
}

function cutout(points, depth) {
  const shape = new T.Shape();
  for (let i = 0; i < points.length; i += 2)
    shape[i ? 'lineTo' : 'moveTo'](points[i], points[i + 1]);
  shape.closePath();
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

function makeSlate() {
  const body = [
    [box(1.3, 0.82, 0.095), INK],
    [box(1.31, 0.15, 0.105), PAPER, [0, 0.34, 0]],
    [box(1.1, 0.028, 0.012), PAPER, [0, -0.085, 0.051]],
    [box(0.024, 0.23, 0.012), PAPER, [0, -0.2, 0.051]],
    [box(0.56, 0.085, 0.012), GOLD, [-0.255, 0.086, 0.051]],
  ];
  const top = [[box(1.3, 0.15, 0.105), PAPER, [0.61, 0, 0]]];
  for (let i = 0; i < 5; i++) {
    body.push([box(0.12, 0.15, 0.11), INK, [-0.51 + i * 0.25, 0.34, 0], [0, 0, 0.47]]);
    top.push([box(0.12, 0.15, 0.11), INK, [0.1 + i * 0.25, 0, 0], [0, 0, -0.47]]);
  }
  top.push([oval(), GOLD, [0.012, 0, 0.056], null, [0.06, 0.06, 0.021]]);
  const slate = prop(body, 0.019), hinge = prop(top, 0.018);
  hinge.position.set(-0.61, 0.493, 0);
  slate.add(hinge);
  const outline = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? 0.21 : 0.46, a = i * PI / 5;
    outline.push(sin(a) * radius, cos(a) * radius);
  }
  const star = prop([[cutout(outline, 0.15), GOLD], [facet(), PAPER, [0, 0, 0.077], null, [0.09, 0.14, 0.055]]], 0.022);
  return { slate, hinge, star };
}

// Four relief bands travel over the printed well. The other two prints
// use the same broken spokes, with a travelling edge only on the glass.
function courtPrint(radius, kind) {
  const material = new T.ShaderMaterial({
    uniforms: {
      uKind: { value: kind }, uTime: { value: 0 },
      uInk: { value: new T.Color(INK) }, uBlue: { value: new T.Color(COBALT) },
      uDark: { value: new T.Color(0x172447) }, uGold: { value: new T.Color(GOLD) },
      uPaper: { value: new T.Color(PAPER) },
    },
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 pt;
      void main() {
        pt = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 pt;
      uniform vec3 uInk, uBlue, uDark, uGold, uPaper;
      uniform float uKind, uTime;
      void main() {
        float a = atan(pt.y,pt.x), r = length(pt);
        vec3 c;
        if (uKind < .5) {
          float tick = fract(a * 3.81972 + r * .59 + uTime);
          c = r < .19 || r > .971 ? uInk : uDark;
          if (r > .19 && r < .94 && tick < .11) c = uBlue;
          if (r > .91 && r < .96 && tick < .64) c = uGold;
          if (abs(r - .21) < .012) c = uPaper;
        } else {
          // Angular breaks with sharp, non-sinusoidal kinks and forked tips.
          float kink = abs(fract(r*4. + .24*sin(a*5.))-.5);
          float ray = a*2.22817 + .57*kink + .23*sin(a*4.) + .5;
          float spoke = abs(fract(ray)-.5) * r;
          float fork = abs(fract(ray + 1.46*(r-.48))-.5) * r;
          float line = min(spoke, r > .48 && r < .84 ? fork*1.45 : 1.);
          float extent = .81 + .17*cos(floor(ray)*7.9);
          float edge = uKind > 1.5 ? abs(r-.85-.055*kink) : 1.;
          if (r > extent) line = 1.;
          float width = .027 - .017*r;
          if (line > width && edge > .036) discard;
          c = line < width*.47 || edge < .02 ? (uKind > 1.5 ? uPaper : uGold) : uInk;
        }
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const disc = new T.Mesh(new T.CircleGeometry(radius, 80), material);
  disc.rotation.x = -PI / 2;
  return disc;
}

// Bend a static, subdivided strip in the vertex shader. Its centreline is
// the same parabola as the ball, including the surveyed rim height.
function flightRail() {
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      start: { value: new T.Vector3() }, goal: { value: new T.Vector3() },
      loft: { value: 0 }, travel: { value: 0 }, fade: { value: 0 },
      ink: { value: new T.Color(INK) }, gold: { value: new T.Color(GOLD) },
      paper: { value: new T.Color(PAPER) },
    },
    vertexShader: `
      uniform vec3 start, goal;
      uniform float loft, travel, fade;
      varying vec2 rail;
      void main() {
        float t = uv.x;
        vec3 center = mix(start,goal,t);
        center.y += 4.*loft*t*(1.-t);
        vec3 tangent = goal-start + vec3(0.,4.*loft*(1.-2.*t),0.);
        vec3 width = normalize(cross(tangent,cameraPosition-center));
        rail = vec2(t,uv.y*2.-1.);
        float pulse = 1. - smoothstep(.01,.16,abs(travel-t));
        center += width * rail.y * (.046+.038*pulse) * (1.-fade);
        gl_Position = projectionMatrix * viewMatrix * vec4(center,1.);
      }`,
    fragmentShader: `
      varying vec2 rail;
      uniform float travel, fade;
      uniform vec3 ink, gold, paper;
      void main() {
        float dash = fract(rail.x*32. - travel*3.);
        float edge = abs(rail.y);
        if (rail.x < fade || (rail.x > travel && dash > .61)) discard;
        vec3 c = edge > .73 ? ink : dash < .29 || abs(rail.x-travel) < .058 ? paper : gold;
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(new T.PlaneGeometry(1, 1, 72, 1), mat);
}

function makeGravity(stamp) {
  const well = courtPrint(1.62, 0);
  const bands = batch([
    [new T.RingGeometry(0.86, 1, 72), INK, null, null, null, true],
    [new T.RingGeometry(0.89, 0.965, 72), 0xffffff, [0, 0, 0.004]],
  ], 4);
  const orbit = batch([
    [new T.RingGeometry(1.753, 1.86, 6, 1, -0.072, 0.144), INK, null, null, null, true],
    [new T.RingGeometry(1.78, 1.835, 6, 1, -0.066, 0.132), 0xffffff, [0, 0, 0.005]],
    [box(0.15, 0.035, 0.028), 0xffffff, [1.98, 0, 0]],
  ], 36);
  const rail = flightRail(), flare = prop(rays(18, 0.32, 1.12, GOLD), 0.016);
  const colors = palette(GOLD, PAPER, COBALT, PAPER);
  function update(d) {
    const { playProgress: p, floor, heroPos: h, shotProgress: flight, hitAge } = d;
    const size = (0.27 + 0.73 * smoothstep(p, 0, 0.15)) * (1 - smoothstep(p, 0.46, 0.69));
    if (size > 0) {
      well.visible = true;
      well.position.set(h.x, floor + 0.035, h.z);
      well.scale.setScalar(size);
      well.material.uniforms.uTime.value = 4 * p;
      for (let i = 0; i < 4; i++) {
        const u = (i * 0.25 + 2 - p * 1.82) % 1;
        stamp.position.set(h.x, floor + 0.047 + 0.048 * u, h.z);
        stamp.scale.setScalar(size * (0.28 + 1.29 * u));
        stamp.rotation.set(-PI / 2, 0, 0, 'XYZ');
        put(bands, stamp, i, colors[i]);
      }
      for (let i = 0; i < 36; i++) {
        const a = TAU * i / 36 + p * 3.5, pulse = max(0, cos(a * 4 - p * 41)) ** 4;
        stamp.position.set(h.x, floor + 0.078 + pulse * 0.135, h.z);
        stamp.scale.setScalar(size * (1 + 0.047 * pulse));
        stamp.rotation.set(-PI / 2, 0, a, 'XYZ');
        put(orbit, stamp, i, colors[pulse > 0.52 ? 1 : i % 3 ? 2 : 0]);
      }
      show(bands);
      show(orbit);
    }
    if (flight >= 0 && hitAge < 0.33) {
      rail.visible = true;
      const u = rail.material.uniforms;
      u.start.value.copy(d.release);
      u.goal.value.copy(d.point);
      u.loft.value = d.shotLoft;
      u.travel.value = min(1, flight);
      u.fade.value = smoothstep(hitAge, 0, 0.33);
    }
    if (!d.miss && hitAge >= 0 && hitAge < 0.4) {
      flare.visible = true;
      flare.position.copy(d.point);
      flare.quaternion.copy(d.camera.quaternion);
      flare.rotateZ(hitAge * 1.8);
      flare.scale.setScalar((0.53 + hitAge * 3.5) * (1 - smoothstep(hitAge, 0.19, 0.4)));
    }
  }
  return { meshes: [well, bands, orbit, rail, flare], update };
}

function makeMetronome(stamp) {
  const face = [
    [box(0.64, 0.53, 0.29), INK, null, null, null, true],
    [box(0.59, 0.48, 0.025), 0xffffff, [0, 0, 0.15]],
    [box(0.53, 0.415, 0.026), INK, [0, 0, 0.166], null, null, true],
    [box(0.16, 0.032, 0.11), GOLD, [0, 0.272, 0]],
  ];
  // Segment bits run clockwise from the top, with the crossbar last.
  const digits = [0x66, 0x4f, 0x5b, 0x06, 0x3f]; // 24 down to 20
  const segments = [];
  for (let n = 0; n < 2; n++) {
    const mask = n ? 0x7f : 0x5b;
    for (let j = 0; j < 7; j++) {
      if (!(mask & (1 << j))) continue;
      const horizontal = j % 3 === 0;
      const x = (n ? 0.116 : -0.116) + (horizontal ? 0 : j < 3 ? 0.08 : -0.08);
      const y = j === 6 ? 0 : j === 0 ? 0.153 : j === 3 ? -0.153 : j === 1 || j === 5 ? 0.077 : -0.077;
      if (n) segments.push(face.reduce((size, part) => size + part[0].attributes.position.count, 0));
      face.push([box(horizontal ? 0.147 : 0.038, horizontal ? 0.035 : 0.122, 0.018),
        PAPER, [x, y, 0.182], null, null, true]);
    }
  }
  const clocks = batch(face, 6, 0.009);
  const leds = clocks.geometry.attributes.aColor.setUsage(T.DynamicDrawUsage);
  segments.push(leds.count);
  const off = new T.Color(INK);
  let displayed = -1;
  const bars = batch([
    [box(0.087, 1, 0.086), 0xffffff],
    [box(0.103, 0.105, 0.103), PAPER, [0, 0.43, 0], null, null, true],
  ], 16, 0.012);
  const pendulum = prop([
    [box(0.074, 1.09, 0.062), GOLD, [0, 0.53, 0]],
    [box(0.182, 0.24, 0.131), RED, [0, 0.74, 0]],
    [box(0.187, 0.057, 0.14), PAPER, [0, 0.74, 0]],
    [oval(), GOLD, null, null, [0.149, 0.149, 0.094]],
    [oval(), INK, [0, 0, 0.066], null, [0.068, 0.068, 0.052]],
  ], 0.016);
  const colors = palette(GOLD, RED, PAPER);
  function update(d) {
    const { playProgress: p, heroPos: h, camera, forward: f, right: r } = d;
    const phase = p * TEMPO * PI, swing = cos(phase);
    const size = (0.42 + 0.58 * smoothstep(p, 0, 0.07)) * (1 - smoothstep(p, 0.57, 0.76));
    if (!size) return;
    const digit = min(4, Math.floor(p * (d.durations[2] - d.hold)));
    if (digit !== displayed) {
      displayed = digit;
      for (let j = 0; j < 7; j++) {
        const c = digits[digit] & (1 << j) ? colors[2] : off;
        for (let k = segments[j]; k < segments[j + 1]; k++) leds.setXYZ(k, c.r, c.g, c.b);
      }
      leds.needsUpdate = true;
    }
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1, row = i >> 1, beat = max(0, swing * s) ** 6;
      offset(stamp.position, h, f, (row - 1) * 1.52, r, s * 1.68,
        0.85 + 0.14 * sin(phase + i) + 0.52 * row + 0.13 * beat);
      stamp.quaternion.copy(camera.quaternion);
      stamp.rotateY(-s * 0.29);
      stamp.rotateZ(s * (0.055 + 0.07 * beat));
      stamp.scale.setScalar(size * (0.76 + beat * 0.16));
      put(clocks, stamp, i, colors[beat > 0.24 ? 0 : 1]);
    }
    for (let i = 0; i < 16; i++) {
      const s = i % 2 ? 1 : -1, row = i >> 1;
      const pulse = max(0, s * cos(phase - row * 0.78));
      const height = size * (0.19 + 0.62 * pulse ** 3);
      offset(stamp.position, h, f, 0.5 * (row - 3.5), r, s * 1.12, 0.04 + height / 2);
      stamp.rotation.set(0, d.yaw, 0);
      stamp.scale.set(size, height, size);
      put(bars, stamp, i, colors[pulse > 0.91 ? 2 : row % 4 ? 0 : 1]);
    }
    show(clocks);
    show(bars);
    pendulum.visible = true;
    offset(pendulum.position, h, f, -0.52, r, -0.77, 1.31);
    pendulum.quaternion.copy(camera.quaternion);
    pendulum.rotateZ(0.73 * swing);
    pendulum.scale.setScalar(size);
  }
  return { meshes: [clocks, bars, pendulum], update };
}

function makeShatter(stamp) {
  const plank = [-0.36, -0.098, 0.22, -0.098, 0.33, -0.033, 0.24, -0.015,
    0.37, 0.102, -0.32, 0.102, -0.235, 0.031, -0.3, 0.007, -0.23, -0.049];
  const slabs = batch([
    [cutout(plank, 0.084), INK, null, null, null, true],
    [cutout(plank, 0.04), 0xffffff, [0, 0, 0.044], null, [0.94, 0.87, 1]],
    [box(0.32, 0.008, 0.005), 0xc8843b, [0.027, 0.043, 0.065], null, null, true],
    [box(0.18, 0.007, 0.005), PAPER, [-0.067, -0.023, 0.065], null, null, true],
  ], 28);
  const zig = [-0.105, 0, 0.191, 0.462, 0.024, 0.41, 0.151, 0.89,
    -0.199, 0.267, -0.02, 0.321];
  const bolts = batch([
    [cutout(zig, 0.028), INK, null, null, null, true],
    [cutout(zig, 0.039), 0xffffff, [0, 0.071, 0], null, [0.77, 0.81, 1]],
  ], 18);
  const crack = courtPrint(2.05, 1);
  const wood = palette(0xe5b35c, 0xc8843b, 0xe5b35c, COBALT), flash = palette(GOLD, 0x49ebff);
  function update(d) {
    const { playProgress: p, contact, forward: f, right: r } = d;
    if (p < SHATTER_BEAT || p >= 0.85) return;
    const age = p - SHATTER_BEAT, spread = smoothstep(age, 0, 0.14);
    const size = 1 - smoothstep(p, 0.62, 0.85);
    crack.position.copy(contact);
    crack.position.y = d.floor + 0.043;
    crack.visible = true;
    crack.scale.setScalar((0.42 + 0.58 * smoothstep(age, 0, 0.06)) * size);
    for (let i = 0; i < 28; i++) {
      const a = 2.4 * i, u = clamp(age / (0.22 + (i % 7) * 0.029), 0, 1);
      const radius = 0.24 + 0.14 * (i % 5) + (0.52 + 0.09 * (i % 8)) * spread;
      const lift = 4 * u * (1 - u) * (0.44 + (i % 7) * 0.132);
      offset(stamp.position, contact, f, cos(a) * radius, r, sin(a) * radius, 0.1 + lift);
      const tumble = i % 3 ? (i % 2 ? u : -u) * TAU : 0.65 * sin(u * PI);
      stamp.rotation.set(-PI / 2 + tumble, d.yaw + u * a,
        sin(u * PI) * i * 0.33, 'YXZ');
      stamp.scale.setScalar(size * (0.72 + 0.09 * (i % 6)));
      put(slabs, stamp, i, wood[i % 4]);
    }
    show(slabs);
    if (age >= 0.29) return;
    for (let i = 0; i < 18; i++) {
      const a = TAU * i / 18, radius = 0.41 + 0.33 * (i % 3) + spread * 0.87;
      offset(stamp.position, contact, f, cos(a) * radius, r, sin(a) * radius, 0.065);
      stamp.quaternion.copy(d.camera.quaternion);
      stamp.rotateZ(-0.94 * sin(a) + 0.14 * cos(age * 120 + i));
      stamp.scale.setScalar((0.76 + 0.57 * abs(cos(i + age * 43))) * (1 - smoothstep(age, 0.12, 0.29)));
      put(bolts, stamp, i, flash[i % 2]);
    }
    show(bolts);
  }
  return { meshes: [crack, slabs, bolts], update };
}

function makeDribbler(accent) {
  // Pose each limb between its joints once, then mirror the entire frozen pose.
  const parts = [
    [oval(), INK, [0.29, 1.45, 0.29], [0.26, 0, -0.27], [0.144, 0.18, 0.151]],
    [oval(), INK, [0.159, 1.079, 0.129], [0.42, 0, -0.38], [0.239, 0.394, 0.154]],
    [oval(), INK, [0.019, 0.786, 0.002], null, [0.231, 0.163, 0.158]],
    [oval(), INK, [-0.56, 0.073, -0.23], [0, -0.71, 0], [0.091, 0.074, 0.176]],
    [oval(), INK, [0.41, 0.072, 0.29], [0, 0.33, 0], [0.091, 0.073, 0.168]],
    [oval(), INK, [0.78, 0.691, 0.426], [0, 0.25, 0.17], [0.099, 0.052, 0.098]],
    [oval(), PAPER, [0.79, 0.495, 0.437], null, [0.139, 0.139, 0.139], true],
  ];
  function limb(ax, ay, az, bx, by, bz, radius) {
    const delta = new T.Vector3(bx - ax, by - ay, bz - az);
    const geo = new T.CapsuleGeometry(radius, delta.length(), 4, 10);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()));
    parts.push([geo, INK, [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2]]);
  }
  limb(0.22, 1.21, 0.18, 0.28, 1.39, 0.27, 0.094);
  limb(-0.11, 0.77, 0, -0.36, 0.43, 0.09, 0.12);
  limb(-0.36, 0.43, 0.09, -0.54, 0.13, -0.26, 0.076);
  limb(0.14, 0.76, 0, 0.48, 0.46, 0.41, 0.126);
  limb(0.48, 0.46, 0.41, 0.4, 0.129, 0.235, 0.074);
  limb(0.37, 1.236, 0.18, 0.629, 1.003, 0.23, 0.085);
  limb(0.629, 1.003, 0.23, 0.777, 0.707, 0.42, 0.063);
  limb(0.039, 1.258, 0.19, -0.231, 1.126, 0.07, 0.079);
  limb(-0.231, 1.126, 0.07, -0.49, 1.16, 0.235, 0.064);
  const mat = new T.ShaderMaterial({
    transparent: true,
    uniforms: {
      uInk: { value: new T.Color(INK) }, uRim: { value: new T.Color(accent) }, uAlpha: { value: 1 },
    },
    vertexShader: `
      attribute vec4 aColor;
      varying vec3 n, localN;
      varying float ball;
      void main() {
        n = normalMatrix * normal;
        localN = normal;
        ball = aColor.a;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 n, localN;
      varying float ball;
      uniform vec3 uInk, uRim;
      uniform float uAlpha;
      void main() {
        float edge = 1. - abs(normalize(n).z);
        float dots = length(fract(gl_FragCoord.xy / 4.) - .5);
        float print = step(.55,edge) + step(.28,edge)*step(dots,.26);
        if (ball > .5) {
          vec3 b = normalize(localN);
          float seam = min(abs(b.y),min(abs(b.x),abs(abs(b.x)-.68)));
          print = step(.053,seam);
        }
        float rim = min(1.,print);
        gl_FragColor = vec4(mix(uInk,uRim,rim),(.57+.4*rim)*uAlpha);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(mergeParts(parts), mat);
}

function makePhantoms(stamp) {
  const ghosts = [makeDribbler(PINK), makeDribbler(GOLD)];
  const shape = [-0.28, -0.093, 0.098, 0, -0.28, 0.093, 0.031, 0.086, 0.33, 0, 0.031, -0.086];
  const wedges = batch([
    [cutout(shape, 0.027), INK, null, null, null, true],
    [cutout(shape, 0.035), 0xffffff, null, null, [0.79, 0.72, 1]],
  ], 16);
  const colors = palette(PINK, GOLD, INK);
  const delta = new T.Vector3(), across = new T.Vector3(1, 0, 0);
  function update(d) {
    const { playProgress: p, heroPos: h } = d;
    if (p < LEFT_CUT || p >= 0.76) return;
    for (let j = 0; j < 2; j++) {
      const ghost = ghosts[j], origin = j ? d.rightCut : d.leftCut;
      const age = p - (j ? RIGHT_CUT : LEFT_CUT);
      const alpha = age < 0 ? 0 : 1 - smoothstep(age, 0.19, 0.38);
      ghost.visible = alpha > 0;
      ghost.position.copy(origin);
      ghost.rotation.y = d.yaw + (j ? -0.22 : 0.46);
      ghost.scale.set(j ? 1 : -1, 1, 1).multiplyScalar(d.hero.root.scale.y);
      ghost.material.uniforms.uAlpha.value = alpha;
      delta.subVectors(h, origin);
      const length = delta.length();
      if (length > 0.001) delta.multiplyScalar(1 / length);
      else delta.copy(d.forward);
      stamp.quaternion.setFromUnitVectors(across, delta);
      for (let i = 0; i < 8; i++) {
        const u = (i + 0.5) / 8;
        stamp.position.lerpVectors(origin, h, u);
        stamp.position.y += 0.37 + 0.31 * (i % 4) + u * d.attacker.y;
        const size = alpha * min(1, length * 1.1) * (0.84 + 0.16 * sin(57 * p + i));
        stamp.scale.set(size * (1.3 - u * 0.38), size, size);
        put(wedges, stamp, j * 8 + i, colors[i % 3 ? 0 : j ? 1 : 2]);
      }
    }
    show(wedges);
  }
  return { meshes: [...ghosts, wedges], update };
}

function rectangle(parts, w, h, line, depth, z, color) {
  for (const s of [-1, 1]) {
    parts.push([box(w, line, depth), color, [0, s * (h - line) / 2, z], null, null, true],
      [box(line, h - 2 * line, depth), color, [s * (w - line) / 2, 0, z], null, null, true]);
  }
}

function mount(mesh, d, depth) {
  // lnsyArena mounts a 1.80 x 1.05 m board 41 cm behind the rim.
  // A wing shot changes the flight vector, never the board's normal.
  mesh.position.copy(d.rim).addScaledVector(d.basketAxis, depth);
  mesh.position.y += 0.375;
  mesh.rotation.y = d.boardYaw;
  mesh.visible = true;
}

function makeBuzzer(stamp) {
  const trim = [];
  rectangle(trim, 1.94, 1.19, 0.137, 0.064, 0, INK);
  rectangle(trim, 1.909, 1.159, 0.087, 0.078, 0, 0xf2452b);
  rectangle(trim, 1.735, 0.985, 0.022, 0.081, 0, 0xfff5de);
  const frame = prop(trim);
  const ice = batch([
    [facet(), 0xffffff],
    [facet(), PAPER, [0.29, 0.14, 0], null, [0.42, 0.69, 0.74], true],
    [facet(), COBALT, [-0.25, -0.21, -0.03], null, [0.44, 0.66, 0.78]],
  ], 36, 0.065);
  const colors = palette(ICE, PAPER, ICE, COBALT);
  function update(d) {
    const { playProgress: p, heroPos: h, hitAge, forward: f, right: r } = d;
    if (p < BUZZER_RELEASE) return;
    mount(frame, d, 0.391);
    frame.material.uniforms.uFlash.value = 0.31 * max(0, cos((p - BUZZER_RELEASE) * 65)) ** 6;
    const burst = d.miss ? 0 : 1 - (1 - clamp(hitAge / 0.5, 0, 1)) ** 3;
    const frost = d.miss ? 0 : smoothstep(p, 0.74, 0.84);
    const freeze = smoothstep(p, BUZZER_RELEASE, 0.64) * (1 - smoothstep(hitAge, 0.25, 0.55));
    for (let i = 0; i < 36; i++) {
      const feet = i >= 24, a = 2.4 * i, s = feet ? frost : freeze;
      const radius = feet ? 0.39 + (0.4 + 0.097 * (i % 4)) * frost :
        0.38 + 0.055 * (i % 5) + burst * (0.96 + (i % 7) * 0.19);
      const height = feet ? 0.085 + 0.059 * (i % 3) :
        (0.21 + burst * 0.97) * sin(i * 4.73) - 0.52 * burst * burst;
      offset(stamp.position, feet ? h : d.rim, f, radius * cos(a), r, radius * sin(a), height);
      stamp.rotation.set(feet ? 0.64 : 0.81 + burst * i, d.yaw + a, feet ? 0.19 : 0.64 * cos(i), 'YXZ');
      stamp.scale.set(0.077 * s, (0.17 + 0.046 * (i % 5)) * s, 0.074 * s);
      put(ice, stamp, i, colors[i % 4]);
    }
    show(ice);
  }
  return { meshes: [frame, ice], update };
}

function makeGrid() {
  const parts = [];
  rectangle(parts, 2.46, 1.54, 0.105, 0.064, 0, INK);
  rectangle(parts, 2.39, 1.47, 0.039, 0.08, 0, RED);
  for (let i = -4; i <= 4; i++)
    parts.push([box(0.018, 1.33, 0.019), RED, [i * 0.25, 0, 0], null, null, true]);
  for (let i = -2; i <= 2; i++)
    parts.push([box(2.25, 0.017, 0.017), i ? RED : GOLD, [0, i * 0.229, 0], null, null, true]);
  for (const s of [-1, 1]) {
    for (let i = -6; i <= 6; i++)
      parts.push([box(0.078, 0.116, 0.087), GOLD, [i * 0.149, s * 0.719, 0], [0, 0, -0.52], null, true]);
    for (const v of [-1, 1]) {
      parts.push([box(0.367, 0.083, 0.103), GOLD, [s * 1.1, v * 0.797, 0]],
        [box(0.085, 0.31, 0.103), GOLD, [s * 1.24, v * 0.608, 0]]);
    }
  }
  // Cut the warning placard from strokes so it stays sharp without an atlas.
  parts.push([box(1.39, 0.321, 0.074), INK, [0, 0.726, 0.058]]);
  const glyphs = [
    '000202202022', '0002022222202000', '0121', '000202220111', '02000020', '021122111110',
  ];
  for (let i = 0; i < glyphs.length; i++) {
    const glyph = glyphs[i];
    for (let j = 0; j < glyph.length; j += 4) {
      const x = +glyph[j], y = +glyph[j + 1];
      const dx = (glyph[j + 2] - x) * 0.071, dy = (glyph[j + 3] - y) * 0.097;
      parts.push([box(Math.hypot(dx, dy) + 0.02, 0.035, 0.02), GOLD,
        [(i - 2.5) * 0.217 + (x - 1) * 0.071 + dx / 2, 0.726 + (y - 1) * 0.097 + dy / 2, 0.1],
        [0, 0, Math.atan2(dy, dx)], null, true]);
    }
  }
  return prop(parts, 0.008);
}

function makeSwat() {
  const grid = makeGrid(), glass = courtPrint(1.44, 2);
  const palm = [-0.23, -0.47, -0.36, -0.18, -0.62, 0.008, -0.63, 0.083, -0.56, 0.128,
    -0.327, 0.034, -0.437, 0.462, -0.393, 0.522, -0.321, 0.51, -0.174, 0.163,
    -0.205, 0.621, -0.146, 0.681, -0.079, 0.65, -0.024, 0.194, 0.049, 0.577,
    0.117, 0.605, 0.167, 0.561, 0.133, 0.126, 0.273, 0.392, 0.34, 0.402,
    0.374, 0.348, 0.284, 0.015, 0.238, -0.267, 0.13, -0.462];
  const hand = prop([
    [cutout(palm, 0.06), INK],
    [cutout(palm, 0.072), GOLD, null, null, [0.93, 0.94, 1], true],
    [cutout(palm, 0.081), RED, null, null, [0.81, 0.83, 1], true],
    [cutout([-0.22, 0.014, 0.11, 0.069, -0.102, -0.073, 0.07, -0.06, -0.145, -0.294,
      -0.066, -0.134, -0.216, -0.145], 0.013), GOLD, [0, 0, 0.044], null, null, true],
  ], 0.018);
  function update(d) {
    const { playProgress: p, hitAge: age, camera, point } = d;
    if (p < 0.29 || !d.guard) return;
    mount(grid, d, 0.297);
    grid.scale.y = smoothstep(p, 0.29, 0.51) * (1 - smoothstep(p, 0.85, 1));
    grid.material.uniforms.uFlash.value = 0.26 * max(0, cos((p - 0.72) * 74)) ** 4;
    if (d.miss || age < 0 || age >= 0.51) return;
    hand.visible = glass.visible = true;
    hand.position.copy(point);
    hand.quaternion.copy(camera.quaternion);
    hand.rotateZ(-0.23);
    hand.scale.setScalar((0.79 + 0.34 * sin(PI * min(1, age / 0.23))) * (1 - smoothstep(age, 0.23, 0.43)));
    glass.position.copy(point);
    glass.quaternion.copy(camera.quaternion);
    glass.scale.setScalar((0.42 + 0.83 * smoothstep(age, 0, 0.23)) * (1 - smoothstep(age, 0.33, 0.51)));
  }
  return { meshes: [grid, hand, glass], update };
}

function makeOscar() {
  const { slate, hinge, star } = makeSlate();
  function update(d) {
    const { playProgress: p, heroPos: h, forward: f, right: r, camera } = d;
    const t = p * d.durations[2], bloom = smoothstep(p, 0.72, 0.95);
    slate.visible = p < 0.76;
    slate.quaternion.copy(camera.quaternion);
    offset(slate.position, h, f, -0.72, r, 1.02, 2.18 + 0.15 * sin(4 * t));
    slate.scale.setScalar(smoothstep(p, 0, 0.16) * (1 - smoothstep(p, 0.58, 0.76)));
    hinge.rotation.z = 0.54 * (1 - smoothstep(p, 0.32, 0.38)) + 0.055 * max(0, sin((p - 0.38) * 70)) *
      (1 - smoothstep(p, 0.38, 0.43)) * (p > 0.38 ? 1 : 0);
    star.visible = p >= 0.38;
    offset(star.position, h, f, -0.18, r, -0.95, 1.8 + 0.62 * sin(PI * p));
    star.rotation.set(0.16, d.yaw + t * 4, -0.25 + 0.14 * sin(t * 7));
    star.scale.setScalar(smoothstep(p, 0.38, 0.5) + bloom * 0.55);
  }
  return { meshes: [slate, star], update };
}

export function createSignaturePropsStage(scene) {
  const stamp = new T.Object3D();
  const factories = new Map([
    ['shanxi_gravity', () => makeGravity(stamp)],
    ['haoxuan_metronome', () => makeMetronome(stamp)],
    ['yanfei_shatter', () => makeShatter(stamp)],
    ['messi_phantom', () => makePhantoms(stamp)],
    ['bellingham_buzzer', () => makeBuzzer(stamp)],
    ['mabo_spike', makeSwat],
    ['tailin_oscar', makeOscar],
  ]);
  const created = new Map(), allocated = [];
  let activeChoreo = null;

  function ensure(choreoId) {
    if (created.has(choreoId)) return created.get(choreoId);
    const factory = factories.get(choreoId);
    if (!factory) return;
    const fx = factory();
    for (const m of fx.meshes) {
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
      allocated.push(m);
    }
    created.set(choreoId, fx);
    return fx;
  }

  function hideAll() {
    for (let i = 0; i < allocated.length; i++) allocated[i].visible = false;
    activeChoreo = null;
  }

  return {
    get all() { return allocated; },
    get activeChoreo() { return activeChoreo; },
    prepare(choreoId) { return ensure(choreoId); },
    update(choreoId, d) {
      hideAll();
      const fx = ensure(choreoId);
      if (!fx) return;
      activeChoreo = choreoId;
      fx.update(d);
    },
    hideAll,
    dispose() {
      hideAll();
      for (const m of allocated) release(m);
      allocated.length = 0;
      created.clear();
    },
  };
}
