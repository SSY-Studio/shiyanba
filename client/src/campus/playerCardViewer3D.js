import * as T from 'three';
import { PlayerSkeleton3D, preloadPlayerAssets } from './playerSkeleton3D.js';

const stage = {
  cx: 0, cz: 0, alongX: true, length: 28, width: 15, floorY: 0,
  rimHeightAboveSurface: 3.05, rimPlus: [0, 3.05, 12], rimMinus: [0, 3.05, -12],
};

export async function createPlayerCardViewer(host, player, current) {
  const assets = await preloadPlayerAssets();
  if (!current()) return;
  if (!assets) throw new Error('球员模型不可用');
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.05, 18);
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  const events = new AbortController();
  const { signal } = events;
  const props = [];
  let actor, observer, frame;

  function dispose() {
    cancelAnimationFrame(frame);
    events.abort();
    observer?.disconnect();
    actor?.dispose();
    for (const mesh of props) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  try {
    const subject = { ...player, x: 0, z: 0, facing: 0, action: 'idle_ready', hasBall: false,
      teamColor: player.team?.primaryColor || player.teamColor,
      secondaryColor: player.team?.secondaryColor || player.secondaryColor };
    actor = new PlayerSkeleton3D(0, null, null, null, subject);
    actor.sideColor = '#0d1430';
    actor.sync(subject, null, true);
    actor.setSilhouette(false);
    const framing = Math.max(1, actor.root.scale.y / 1.1);
    scene.add(actor.root);
    function disc(radius, y, color, thickness = 0.015) {
      const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, thickness, 80),
        new T.MeshBasicMaterial({ color }));
      mesh.position.y = y - thickness / 2;
      scene.add(mesh);
      props.push(mesh);
      return mesh;
    }
    disc(0.74, -0.027, '#0d1430', 0.095);
    disc(0.733, -0.014, '#ffd34d', 0.058);
    disc(0.735, -0.01, '#0d1430');
    disc(0.707, -0.006, '#fbf0d9');
    disc(0.635, -0.003, '#1b56e0');
    disc(0.606, 0, '#fbf0d9');
    const shadow = disc(0.38, 0.002, '#b5a28e');
    shadow.scale.z = 0.56;

    const controls = document.createElement('div');
    const spin = document.createElement('button');
    controls.append('水平拖动 · 360°', spin);
    host.replaceChildren(canvas, controls);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let auto = !reduced;
    let pointer, from, startAngle, angle = -0.32, target = angle;
    function setAuto(on) {
      auto = on;
      spin.textContent = on ? '暂停旋转' : '自动旋转';
      spin.setAttribute('aria-pressed', String(on));
    }
    setAuto(auto);
    spin.addEventListener('click', () => setAuto(!auto), { signal });
    canvas.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId);
      pointer = e.pointerId;
      from = e.clientX;
      startAngle = target;
      setAuto(false);
    }, { signal });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === pointer) target = startAngle - (e.clientX - from) * 6.28 / canvas.clientWidth;
    }, { signal });
    canvas.addEventListener('lostpointercapture', () => { pointer = null; }, { signal });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    function resize() {
      const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const light = new T.Vector3(0.48, 0.8, 0.65).normalize();
    const gaze = new T.Vector3(0, 1.5, 4);
    let previous = performance.now(), elapsed = 0;
    function draw(now) {
      const dt = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      elapsed += dt;
      if (auto) target += dt * 0.48;
      angle = T.MathUtils.lerp(angle, target, 1 - Math.exp(-18 * dt));
      actor.update(dt, elapsed, stage, light, gaze);
      const distance = Math.max(4.13 * framing, 2.88 / camera.aspect);
      camera.position.set(Math.sin(angle) * distance, 1.55, Math.cos(angle) * distance);
      camera.lookAt(0, 0.92 * framing, 0);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(draw);
    }
    draw(previous);
    return { dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
