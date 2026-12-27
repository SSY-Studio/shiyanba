import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createLnsyArena } from './lnsyArena.js';
import { mapSimToVenueWorld as world, getVenueRimWorld as rim } from './lnsyMapData.js';
import { RisographPipeline, RISO_PLATES, createToonGradientMap } from './risographPass.js';
import { PlayerRigManager, sticker, preloadPlayerAssets } from './playerSkeleton3D.js';
import { UltimateDirector3D } from './ultimateDirector3D.js';
import { SnapshotClock } from './snapshotClock.js';

const { PI, sin, cos, max, min, abs } = Math, { clamp } = T.MathUtils;
const gold = 0xffd34d, ink = 0x0d1430, paper = 0xfbf0d9;
const tones = { screen: gold, body_bump: 0xf2452b, boxout: paper, block: 0x38bdf8, knockdown: 0xe2311f, elbow: 0xe8ae3d };
const ftSlots = [[11.15,-2.55],[11.15,2.55],[10.1,-2.55],[10.1,2.55],[9.05,2.55],[8.2,0]];
const ftEnd = (ft, sign) => ft?.dir || (ft?.side ? ft.side==='away' ? -1 : 1 : sign);
const A = new T.Vector3(), B = new T.Vector3(), stamp = new T.Object3D(), color = new T.Color();
const canvas = () => document.createElement('canvas');
const flat = g => g.rotateX(-PI/2);
const ring = (r,w,n=48) => new T.RingGeometry(r-w,r,n);
const basic = (color,options) => new T.MeshBasicMaterial({ color,...options });
let _pool;
let pendingPool;

// Let input, socket messages and paints run between expensive GPU setup tasks.
function yieldTask() {
  return window.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
}

function texture(ball) {
  const c = canvas();
  c.width = ball ? 256 : 32;
  c.height = ball ? 128 : 48;
  const pen = c.getContext('2d');
  // Preserve the original UV layout, including the seam width and slip border.
  pen.scale(c.width / (ball ? 512 : 48), c.height / (ball ? 256 : 80));
  pen.fillStyle = ball?'#f66a24':'#0d1430';
  pen.fillRect(0,0,ball ? 512 : 48,ball ? 256 : 80);
  if (ball) {
    pen.strokeStyle = '#0d1430';
    pen.lineWidth = 7;
    pen.beginPath();
    for (let i=0; i<=512; i+=128) {
      pen.moveTo(i,0);
      pen.lineTo(i,256);
    }
    for (const s of [-1,0,1]) {
      pen.moveTo(0,128+s*89);
      for (let i=1; i<=512; i++) pen.lineTo(i,128+s*(57+32*cos(i*PI/128)));
    }
    pen.stroke();
  } else {
    pen.fillStyle = '#fffaf0';
    pen.fillRect(5,5,38,70);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = T.LinearFilter;
  return map;
}

class MangaSpeedlinesOverlay {
  constructor() {
    this.canvas = canvas();
    this.canvas.className = 'court-speedlines-canvas';
    this.ctx = this.canvas.getContext('2d');
    this.canvas.width = this.life = 0;
  }
  update(dt) {
    if (!this.life) return;
    const c = this.ctx, w = this.canvas.width/2, h = this.canvas.height/2;
    this.life = max(0,this.life-dt);
    c.clearRect(0,0,w*2,h*2);
    if (!this.life) return;
    c.fillStyle = '#0d1430';
    c.globalAlpha = min(.84,this.life*3);
    c.beginPath();
    for (let i=0; i<96; i++) {
      const a = i*.06545, x = cos(a), y = sin(a);
      const u = w*x, v = h*y, r = 1/max(abs(x),abs(y));
      const k = r*(.58+.34*abs(sin(i*31+this.life*5)));
      c.moveTo(w+u*r,h+v*r);
      c.lineTo(w+u*k,h+v*k);
      c.lineTo(w+u*r-9*y,h+v*r+9*x);
    }
    c.fill();
  }
}

async function buildPool(getSnapshot, venueId) {
  const renderer = new T.WebGLRenderer({ powerPreference:'high-performance', antialias:true });
  renderer.setPixelRatio(min(1.5,devicePixelRatio));
  renderer.shadowMap.enabled = renderer.info.autoReset = false;
  await yieldTask();
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(46,1,.35,3400);
  const gradientMap = createToonGradientMap(), arena = createLnsyArena(scene,{ gradientMap });
  const pipe = new RisographPipeline({ renderer,scene,camera,arena });
  const rigs = new PlayerRigManager(scene);
  try {
    await yieldTask();
    await rigs.prepareLineup(scene, gradientMap, getSnapshot(), renderer, yieldTask);
  } catch (error) {
    rigs.dispose();
    pipe.dispose();
    arena.dispose();
    gradientMap.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }
  const speedlines = new MangaSpeedlinesOverlay();
  const hoops = ['stanchions','backboards','borders','rims','nets'].map(k=>arena.meshes[k]);
  const bases = hoops[0].instanceMatrix.array.slice();
  const fx = new T.Group();
  scene.add(fx);
  function add(g,m,count) {
    const o = count ? new T.InstancedMesh(g,m,count) : new T.Mesh(g,m);
    o.frustumCulled = false;
    fx.add(o);
    return o;
  }
  const sphere = new T.SphereGeometry(.121,24,16);
  const ball = add(sphere,new T.MeshToonMaterial({ gradientMap, map:texture(true) }));
  ball.add(new T.Mesh(sphere,sticker(ink,.014)));
  const shadow = add(flat(new T.CircleGeometry(.16,20)),basic(ink,{ transparent:true, depthWrite:false }));
  const floor = { polygonOffset:true, polygonOffsetFactor:-3, polygonOffsetUnits:-8 };
  const ftMarkers = add(flat(new T.PlaneGeometry(.075,1)),basic(paper,{
    ...floor,transparent:true,opacity:.55,depthWrite:false,
  }),6);
  ftMarkers.visible = false;
  const decal = g => add(flat(g),basic(gold,floor));
  const dash = ring(.6,.062,64);
  dash.setIndex(Array.from(dash.index.array).filter((_,i)=>i%24<15));
  const target = decal(dash);
  const arrow = new T.Shape();
  arrow.moveTo(-.34,.83).lineTo(0,1.14).lineTo(.34,.83).lineTo(.34,.69).lineTo(0,.98).lineTo(-.34,.69);
  const pickParts = [ring(.75,.052),new T.ShapeGeometry(arrow)];
  const pick = decal(mergeGeometries(pickParts));
  for (const g of pickParts) g.dispose();
  const lane = add(flat(new T.PlaneGeometry(.063,.29)),basic(gold,{...floor,transparent:true,opacity : .77,depthWrite:false}),64);
  const ripple = add(flat(ring(1,.089)),basic(gold,{ side:T.DoubleSide }));
  const star = new T.Shape();
  for (let i=0; i<24; i++) {
    const r = i%2 ? .26:i%4 ? .67:1;
    star[i?'lineTo':'moveTo'](r*cos(i*PI/12),r*sin(i*PI/12));
  }
  const impacts = Array.from({length:4},()=>({
    visible:false, position:new T.Vector3(), color:new T.Color(),
  }));
  // One RGBA per hit, shared by its expanding ring and collapsing star.
  const hitColors = new T.InstancedBufferAttribute(new Float32Array(impacts.length*4),4);
  const bursts = [ring(.82,.047),new T.ShapeGeometry(star)].map(g=>{
    g.setAttribute('color',hitColors);
    return add(g,basic(0xffffff,{ vertexColors:true,transparent:true,depthWrite:false }),impacts.length);
  });
  const slips = add(new T.PlaneGeometry(.086,.145),basic(paper,{map:texture(false),side:T.DoubleSide}),88);
  slips.setColorAt(0,color);
  const director = new UltimateDirector3D({ scene,camera,arena,pipe,rigs,ball,speedlines });
  const liveCamera = camera.clone(), liveBall = new T.Vector3();
  liveCamera.ball = liveBall;
  const p = { renderer,scene,camera,arena,pipe,rigs,speedlines,ball,shadow,target,pick,lane,hoops,bases,
    director,liveCamera,liveBall,ftMarkers,
    ripple,impacts,bursts,hitColors,slips,focus:new T.Vector3(),from:new T.Vector3(),to:new T.Vector3() };
  p.lost = e => {
    e.preventDefault();
    const owner = p.owner, snap = owner?.snap;
    owner?.dispose();
    p.destroy();
    if (owner) {
      owner.init(snap, owner.getLatestSnapshot).catch(error => {
        if (owner.ticket) console.error('[LiveMatch] WebGL recovery failed:', error);
      });
    }
  };
  renderer.domElement.addEventListener('webglcontextlost',p.lost);
  p.destroy = () => {
    if (p.destroyed) return;
    p.destroyed = true;
    renderer.domElement.removeEventListener('webglcontextlost',p.lost);
    director.dispose();
    pipe.dispose();
    arena.dispose();
    rigs.dispose();
    gradientMap.dispose();
    fx.traverse(o=>{
      if (!o.isMesh) return;
      o.material.map?.dispose();
      o.material.dispose();
      // The ball and its ink outline use the same sphere.
      if (o.geometry !== o.parent?.geometry) o.geometry.dispose();
      o.dispose?.();
    });
    fx.removeFromParent();
    speedlines.canvas.width = speedlines.canvas.height = 0;
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    if (_pool === p) _pool = null;
  };
  // Compile both output formats while the render targets are still small.
  // Include effects that would otherwise compile on the first shot or ultimate.
  try {
    rigs.update(.1, 0, arena.getVenue(venueId), RISO_PLATES.dusk.sunDir, ball.position, 1);
    const culled = [];
    scene.traverse(o => {
      if (o.isMesh && o.frustumCulled) {
        culled.push(o);
        o.frustumCulled = false;
      }
    });
    for (const mesh of director.getWarmupMeshes()) mesh.visible = true;
    ftMarkers.visible = true;
    pipe.setEnabled(false);
    await renderer.compileAsync(scene, camera);
    if (p.destroyed) throw new Error('WebGL context lost during warmup');
    pipe.render(0);
    await yieldTask();
    if (p.destroyed) throw new Error('WebGL context lost during warmup');
    pipe.setEnabled(true);
    renderer.setRenderTarget(pipe.composer.readBuffer);
    await renderer.compileAsync(scene, camera);
    if (p.destroyed) throw new Error('WebGL context lost during warmup');
    renderer.setRenderTarget(null);
    pipe.render(0);
    director.hideAllEffects();
    ftMarkers.visible = false;
    for (const o of culled) o.frustumCulled = true;
  } catch (error) {
    p.destroy();
    throw error;
  }
  return p;
}

function acquirePool(getSnapshot, venueId) {
  if (_pool) return _pool;
  // Warmup and a fast start click must share the same WebGL context.
  pendingPool ??= buildPool(getSnapshot, venueId).then(prepared => {
    _pool = prepared;
    setTimeout(() => {
      if (_pool === prepared && !prepared.owner) prepared.destroy();
    }, 120000);
    return prepared;
  }).finally(() => { pendingPool = null; });
  return pendingPool;
}

export async function warmCourt(venueId, signal, lineup) {
  if (_pool || pendingPool || signal.aborted) return;
  await preloadPlayerAssets();
  if (window.requestIdleCallback) await new Promise(resolve => requestIdleCallback(resolve, { timeout: 1500 }));
  if (_pool || pendingPool || signal.aborted || document.hidden) return;
  await acquirePool(() => lineup, venueId);
}

export class MatchRenderer3D {
  constructor({ container, venueId='lnsy_j_east', plateMode='dusk', risograph=true, cameraMode='broadcast', onFrame=null }) {
    Object.assign(this,{ container,venueId,plateMode,risograph,cameraMode,onFrame });
    this.seen = new Set();
    this.dribbleOffset = new T.Vector3();
    this.switchFrom = new T.Vector3();
    this.perf = { fps:0, frameMs:0, drawCalls:0 };
    this.renderScale = 1;
    this.recoverySamples = 0;
    this.sampleTime = this.sampleFrames = 0;
    this.frame = { playersScreen:Array.from({length:10},()=>({})),ballScreen:{},perf:this.perf };
    this.resize = () => {
      if (!this.p) return;
      const { camera,pipe,speedlines } = this.p;
      const w = this.container.clientWidth || 2, h = this.container.clientHeight || 2;
      if (this.w === w && this.h === h) return;
      this.p.liveCamera.aspect = camera.aspect = w/h;
      camera.updateProjectionMatrix();
      this.w = w;
      this.h = h;
      const c = speedlines.canvas;
      pipe.resize(w,h,this.renderScale);
      c.width = w;
      c.height = h;
    };
    this.loop = now => {
      this.raf = requestAnimationFrame(this.loop);
      const dt = now>this.last ? (now-this.last)/1000 : 1/60;
      this.last = now;
      this.adaptResolution(dt);
      this.draw(dt);
    };
  }

  // Adjust only the 3D buffer after sustained GPU pressure. Leave the HUD,
  // camera coordinates and simulation at their original resolution and rate.
  adaptResolution(dt) {
    if (document.hidden || dt > .5 || this.speed === 0) {
      this.sampleTime = this.sampleFrames = this.recoverySamples = 0;
      return;
    }
    this.sampleTime += dt;
    this.sampleFrames++;
    if (this.sampleTime < 2) return;
    const fps = this.sampleFrames / this.sampleTime;
    this.sampleTime = this.sampleFrames = 0;
    // Require three smooth intervals to avoid toggling quality on borderline GPUs.
    this.recoverySamples = fps > 57 && this.renderScale < 1 ? this.recoverySamples + 1 : 0;
    if (fps < 44 && this.renderScale > .75) this.renderScale -= .125;
    else if (this.recoverySamples >= 3) this.renderScale += .125;
    else return;
    this.recoverySamples = 0;
    this.p.pipe.resize(this.w, this.h, this.renderScale);
  }

  async init(initialSnapshot, getLatestSnapshot) {
    if (this.p) return;
    this.getLatestSnapshot = getLatestSnapshot;
    const getSnapshot = getLatestSnapshot ?? (() => initialSnapshot);
    const start = performance.now(), ticket = this.ticket = {};
    await preloadPlayerAssets();
    if (ticket!==this.ticket) return;
    const warm = !!_pool;
    const p = await acquirePool(getSnapshot, this.venueId);
    if (ticket!==this.ticket) return;
    p.owner?.dispose();
    this.p = p;
    this.w = this.h = 0;
    const { renderer,rigs,speedlines } = p;
    p.owner = this;
    p.director.setSoundMuted(this.soundMuted);
    this.motion = new SnapshotClock();
    this.arc = 0;
    this.players = rigs.players;
    this.ftShooter = null;
    for (const player of this.players) player.reset();
    this.carrier = this.players[0];
    this.dribbleOffset.set(0, 0, 0);
    this.switchFrom.set(0, 0, 0);
    this.ball = { state:'dribble', x:-4,z:0 };
    this.phase = this.time = this.punch = this.shake = this.hit = this.hold = 0;
    this.sign = this.speed = 1;
    this.fastSkip = false;
    this.lastUltimateId = null;
    const host = this.container;
    if (getComputedStyle(host).position==='static') host.style.position = 'relative';
    for (const c of [renderer.domElement,speedlines.canvas]) {
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      host.appendChild(c);
    }
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(host);
    window.addEventListener('resize',this.resize);
    this.setVenue(this.venueId);
    this.setCameraMode(this.cameraMode);
    this.setPlateMode(this.plateMode);
    this.setRisograph(this.risograph);
    this.resize();
    const snapshot = getSnapshot();
    if (snapshot) this.applySnapshot(snapshot);
    this.perf.campusDrawCalls = p.arena.getCampusDrawCalls();
    this.draw(0);
    this.perf.initMs = performance.now()-start;
    this.perf.pooledReentry = warm;
    this.emaFps = null;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  clear() {
    const p = this.p;
    this.ftResultKey = null;
    this.ftCaromDir = 0;
    p.director.skip();
    p.slips.visible = p.target.visible = p.ripple.visible = p.lane.visible = p.pick.visible = p.ftMarkers.visible = false;
    for (const o of p.impacts) o.visible = false;
    for (const batch of p.bursts) batch.visible = false;
    p.speedlines.update(2);
    p.arena.triggerNetSwish(A,0);
    p.pipe.clear();
  }

  dispose(opts={}) {
    this.ticket = null;
    this.seen.clear();
    const p = this.p;
    if (p) {
      cancelAnimationFrame(this.raf);
      this.observer.disconnect();
      window.removeEventListener('resize',this.resize);
      this.clear();
      p.director.releaseLazyProps?.();
      p.rigs.releaseDynamicAssets?.();
      // Drop references to the last frame's disposed props while the pool is idle.
      p.renderer.renderLists.dispose();
      p.renderer.domElement.remove();
      p.speedlines.canvas.remove();
      this.prevSnap = this.snap = this.p = p.owner = this.players = this.carrier = this.ftShooter = null;
    }
    if (opts?.hard && _pool && !_pool.owner) _pool.destroy();
  }

  setVenue(id) {
    this.venueId = id;
    if (!this.p) return;
    this.clear();
    for (const player of this.players) player.resetMotion();
    this.prevSnap = null;
    const v = this.venue = this.p.arena.getVenue(id), b = this.ball;
    this.dribbleId = null;
    this.venueId = v.id;
    world(v,b.x,b.y??1,b.z,this.p.ball.position);
    this.p.liveBall.copy(this.p.ball.position);
    this.p.from.copy(this.p.ball.position);
    this.p.to.copy(this.p.from);
    this.tracking = false;
    this.cameraStep(0);
    this.restoreCamera();
    if (this.snap) {
      this.hold = 0;
      this.indicators(this.snap.playContext);
    }
  }

  setPlateMode(mode) {
    this.plateMode = RISO_PLATES[mode]?mode:'dusk';
    this.p?.pipe.setPlateMode(this.plateMode);
  }

  setRisograph(enabled) {
    this.risograph = !!enabled;
    this.p?.pipe.setEnabled(this.risograph);
  }

  setCameraMode(mode) {
    this.cameraMode = mode==='hero'||mode==='vertical'?mode:'broadcast';
    this.tracking = false;
  }

  find(id) {
    if (id!=null) for (const p of this.players) if (String(p.playerId)===String(id)) return p;
  }

  applySnapshot(s) {
    const p = this.p;
    if (!p || !s) return;
    const first = !this.snap, b = s.ball || this.ball, prev = this.ball;
    this.prevSnap = this.snap;
    const newStep = this.motion.receive(this.prevSnap, s, performance.now() / 1000);
    this.snap = s;
    this.sign = s.possession==='away'?-1:1;
    this.speed = s.speed ?? 1;
    this.fastSkip = this.speed>=4 || !!s.simToEnd || s.status==='final';
    if (this.fastSkip) this.skipUltimateVfx();
    if (s.players) this.carrier = p.rigs.sync(s,b,first,newStep);
    else if (b.carrierId!=null) this.carrier = this.find(b.carrierId);
    const play = s.playContext, prevPlay = this.prevSnap?.playContext;
    const ft = play?.phase==='free_throw' ? play.freeThrow : null;
    const ftCarom = play?.phase==='rebound_battle' && prevPlay?.phase==='free_throw' && prevPlay.freeThrow;
    if (play?.phase!=='rebound_battle') this.ftCaromDir = 0;
    if (ft && prevPlay?.phase!=='free_throw' && this.cameraMode==='broadcast' && p.liveCamera.aspect<1)
      this.tracking = false;
    if (ft || ftCarom) this.hold = 0;
    this.ftShooter = ft ? this.find(ft.shooterId) : null;
    for (const c of s.contacts || []) this.triggerContactVfx(c);
    this.ball = b;
    if (b.state!=='dribble') this.dribbleId = null;
    if (newStep || prev.state!==b.state || prev.carrierId!==b.carrierId ||
        prev.x!==b.x || prev.y!==b.y || prev.z!==b.z) {
      if (b.state==='dribble' && b.progress!=null) {
        const error = b.progress - this.phase;
        this.phase = first || b.carrierId!==prev.carrierId || prev.state!==b.state
          ? b.progress : this.phase + (error - Math.round(error)) * .15;
      }
      this.arc = b.state===prev.state ? 4*(b.arcHeight||0)*((b.progress||0)-(prev.progress||0))**2 : 0;
      p.from.copy(p.liveBall);
      world(this.venue,b.x??0,b.y??1,b.z??0,p.to);
    }
    // Result snapshots keep progress at 1 while the ball drops or kicks off the iron.
    if (ft?.stage!=='result' && b.state==='shot' &&
        (b.progress>=.999 || abs(abs(b.x)-12.425)<.01 && abs(b.z)<.01 && abs(b.y-3.05)<.01))
      rim(this.venue,b.targetX??b.x??this.sign,p.to);
    if (ftCarom) {
      // A faster playback speed can skip the first rebound sample.
      this.ftCaromDir = ftEnd(ftCarom,this.sign);
      rim(this.venue,this.ftCaromDir,p.from);
      this.arc = 4*(b.arcHeight||0)*(b.progress||0)**2;
    }
    if (first) p.from.copy(p.to);
    // A reconnect may receive the in-flight snapshot without the original
    // match:ultimate message. Never replay the same sequence after a skip.
    const active = s.activeUltimate;
    if (active?.ultEventId && active.ultEventId!==this.lastUltimateId && !this.fastSkip)
      this.triggerUltimateVfx(active);
    if (ft?.stage==='result') this.triggerFreeThrowResult(play,ft.lastResult);
    else if (ftCarom) this.triggerFreeThrowResult(prevPlay,'miss');
    if (!ft || ft.stage==='prep') this.ftResultKey = null;
    if (!this.isUltimateActive()) this.indicators(play);
  }

  indicators(play) {
    const { lane,pick,target,ftMarkers } = this.p, v = this.venue, b = this.ball;
    ftMarkers.visible = play?.phase==='free_throw';
    if (ftMarkers.visible) {
      const sign = ftEnd(play.freeThrow,this.sign);
      stamp.rotation.set(0,v.alongX ? 0 : PI/2,0);
      for (let i=0; i<ftSlots.length; i++) {
        const slot = ftSlots[i];
        world(v,sign*slot[0],.029,slot[1],stamp.position);
        // Extend beyond the selection rings so chalk stays visible under feet.
        stamp.scale.set(1,1,i===5 ? 1.72 : 1.34);
        stamp.updateMatrix();
        ftMarkers.setMatrixAt(i,stamp.matrix);
      }
      ftMarkers.instanceMatrix.needsUpdate = true;
    }
    target.visible = play?.freeThrow?.stage!=='result' && (b.state==='shot'||b.state==='pass'||b.state==='rebound');
    if (target.visible) world(v,b.targetX??12.425*this.sign,.045,b.targetZ??0,target.position);
    const s = play?.screenActive, l = play?.passLane;
    pick.visible = !!s;
    if (s) {
      const man = this.find(s.screenerId);
      world(v,s.x??man?.x??0,.04,s.z??man?.z??0,pick.position);
      rim(v,this.sign,A).sub(pick.position);
      pick.rotation.y = Math.atan2(-A.x,-A.z);
    }
    lane.visible = !!l?.active;
    if (!lane.visible) return;
    world(v,l.fromX,.034,l.fromZ,A);
    world(v,l.toX,.034,l.toZ,B);
    const n = lane.count = clamp(Math.round(A.distanceTo(B)*2),1,64);
    stamp.rotation.set(0,Math.atan2(B.x-A.x,B.z-A.z),0);
    stamp.scale.setScalar(1);
    for (let i=0; i<n; i++) {
      stamp.position.lerpVectors(A,B,(i+.5)/n);
      stamp.updateMatrix();
      lane.setMatrixAt(i,stamp.matrix);
    }
    lane.instanceMatrix.needsUpdate = true;
  }

  triggerUltimateVfx(event,onPhaseChange) {
    if (!this.p || this.fastSkip) {
      onPhaseChange?.({ phase:'done',progress:1,skipped:true,event });
      return false;
    }
    if (event?.ultEventId && event.ultEventId===this.p.director.event?.ultEventId) {
      if (onPhaseChange) this.p.director.subscribe(onPhaseChange);
      return true;
    }
    this.clear();
    this.lastUltimateId = event?.ultEventId;
    this.hold = this.shake = this.punch = 0;
    const p = this.p;
    return p.director.trigger(event,this.venue,state=>{
      if (state.phase==='done' && this.p===p) {
        this.restoreHoops = true;
        this.cameraStep(0);
        this.restoreCamera();
        if (this.snap) this.indicators(this.snap.playContext);
      }
      onPhaseChange?.(state);
    });
  }

  skipUltimateVfx() { this.p?.director.skip(); }
  isUltimateActive() { return !!this.p?.director.isActive(); }
  setSoundMuted(muted) {
    this.soundMuted = !!muted;
    this.p?.director.setSoundMuted(this.soundMuted);
  }

  spawnImpact(position,tone,power) {
    const o = this.p.impacts[this.hit++%this.p.impacts.length];
    o.visible = true;
    o.startedAt = performance.now();
    o.power = power;
    o.color.setHex(tone);
    o.position.copy(position);
  }

  triggerContactVfx(c) {
    if (!this.p || !c || this.isUltimateActive()) return;
    if (c.id!=null) {
      if (this.seen.has(c.id)) return;
      this.seen.add(c.id);
      if (this.seen.size>100) this.seen.delete(this.seen.values().next().value);
    }
    const heavy = c.kind==='knockdown' || c.kind==='elbow';
    const f = heavy ? clamp((c.intensity??1)*(c.kind==='elbow' ? 1.42 : 1.25),1.02,1.48) : c.intensity??.65;
    world(this.venue,c.x,c.y??1.15,c.z,A);
    this.spawnImpact(A,tones[c.kind]??0xf2452b,f);
    const a = this.find(c.actorId), b = this.find(c.targetId);
    const dx = (b?.x??c.x)-(a?.x??c.x), dz = (b?.z??c.z)-(a?.z??c.z);
    b?.triggerRecoil(dx||(!dz?this.sign:0),dz,f);
    a?.triggerRecoil(-dx||(!dz?-this.sign:0),-dz,f*.46);
    if (f>=.72) this.shake = max(this.shake,f*(heavy ? 1.23 : 1));
  }

  triggerCutinVfx() {
    if (!this.p || this.isUltimateActive()) return;
    this.p.pipe.triggerImpactFlash(.016);
    this.p.speedlines.life = .8;
    this.punch = 1;
  }

  triggerFreeThrowResult(play,result) {
    if (this.fastSkip || this.isUltimateActive() || (result!=='made' && result!=='miss')) return;
    const ft = play.freeThrow;
    const key = `${play.foulCall?.id ?? 'ft'}|${ft.shooterId}|${ft.attemptIndex}|${ft.totalAttempts}`;
    if (this.ftResultKey===key) return;
    this.ftResultKey = key;
    this.showRimResult(ftEnd(ft,this.sign),result==='made',{ freeThrow:true });
  }

  triggerShotVfx(e={}) {
    if (!this.p || this.isUltimateActive()) return;
    // A match:shot event can precede the contact snapshot. Only the snapshot
    // identifies the attempt and distinguishes a dead ball from a live carom.
    if (this.snap?.playContext?.phase==='free_throw' || e.zone==='ft' || e.isFreeThrow) return;
    const sign = e.side ? e.side==='away'?-1:1 : this.sign;
    const made = e.made!==false, big = e.points>=3||e.buzzerBeater||e.isDunk||e.zone==='dunk';
    this.showRimResult(sign,made,{ big });
  }

  showRimResult(sign,made,{ big=false,freeThrow=false }) {
    const { ripple,slips,arena,ball } = this.p;
    rim(this.venue,sign,A);
    ripple.position.copy(A);
    ripple.material.color.setHex(made?gold:0xf2452b);
    ripple.visible = true;
    ripple.age = 0;
    if (!freeThrow && this.ball.state==='shot') {
      ball.position.copy(ripple.position);
      this.hold = .064;
    }
    if (!made) {
      if (freeThrow) {
        this.spawnImpact(A,0xf2452b,.9);
        this.shake = max(this.shake,.35);
      }
      return;
    }
    arena.triggerNetSwish(A,freeThrow?1.25:big?1.4:1);
    if (big) this.triggerCutinVfx();
    slips.visible = true;
    slips.position.copy(ripple.position);
    slips.count = big?88:44;
    slips.age = 0;
    const team = this.players[sign>0?0:5].teamColor;
    for (let i=0; i<slips.count; i++) slips.setColorAt(i,color.set(i%2?team:i%4?paper:gold));
    slips.instanceColor.needsUpdate = true;
  }

  effects(dt) {
    const { impacts,bursts,hitColors,ripple,slips,pick,target,speedlines,camera } = this.p;
    speedlines.update(dt);
    pick.scale.setScalar(1+.045*sin(this.time*8));
    target.rotation.y = this.time;
    if (ripple.visible) {
      ripple.visible = (ripple.age+=dt)<.48;
      ripple.scale.setScalar(.23+2.2*ripple.age);
    }
    const now = performance.now();
    let count = 0;
    for (const o of impacts) {
      if (!o.visible) continue;
      // Age from contact time, since a throttled frame can span several hits.
      const age = (now-o.startedAt)/1000;
      if (age>=.42) {
        o.visible = false;
        continue;
      }
      hitColors.setXYZW(count,o.color.r,o.color.g,o.color.b,Math.exp(-10*age));
      stamp.position.copy(o.position);
      stamp.quaternion.copy(camera.quaternion);
      stamp.scale.setScalar((.35+age*3)*o.power);
      stamp.updateMatrix();
      bursts[0].setMatrixAt(count,stamp.matrix);
      stamp.scale.multiplyScalar(max(0,1.76-6.6*age));
      stamp.updateMatrix();
      bursts[1].setMatrixAt(count,stamp.matrix);
      count++;
    }
    if (count) hitColors.needsUpdate = true;
    for (const batch of bursts) {
      batch.visible = count>0;
      batch.count = count;
      if (count) batch.instanceMatrix.needsUpdate = true;
    }
    if (!slips.visible) return;
    const t = slips.age += dt;
    slips.visible = t<1.85;
    stamp.scale.setScalar(1.12);
    for (let i=0; i<slips.count; i++) {
      const d = (.7+i%9*.34)*t, a = i*2.4;
      stamp.position.set(cos(a)*d,(1.3+i%7*.6-5*t)*t,sin(a)*d);
      stamp.rotation.set(i+7*t,i*t,a+5*t);
      stamp.updateMatrix();
      slips.setMatrixAt(i,stamp.matrix);
    }
    slips.instanceMatrix.needsUpdate = true;
  }

  moveBall(dt,cinemaDt,controlled) {
    const { ball,shadow,rigs,from,to,ripple } = this.p;
    const v = this.venue, sun = RISO_PLATES[this.plateMode].sunDir;
    const pos = ball.position, c = this.ftShooter || this.carrier, floor = v.floorY+.121;
    const ft = this.snap?.playContext?.freeThrow;
    const shooting = c?.action==='free_throw_shot';
    const prep = c?.action==='free_throw_prep';
    const handBall = (prep || shooting) && (ft?.stage==='prep' || ft?.stage==='release');
    const down = c?.action==='knockdown' || c?.action==='get_up';
    const phase = abs(cos(PI*(this.phase+=dt*2.5)));
    const progress = this.motion.advance(dt/max(1,this.speed));
    rigs.update(dt,this.time,v,sun,pos,phase,progress,this.motion.span,cinemaDt);
    if (controlled || this.hold>0 || !c || down || handBall || this.ball.state!=='dribble') this.dribbleId = null;
    if (controlled) {
      // Keep the live endpoint independent of the director's hand and rim path.
      this.p.liveBall.copy(to);
    } else if (this.hold>0) {
      this.hold-=dt;
      pos.copy(ripple.position);
    } else if (handBall) {
      c.getHandWorldPos(c.ballHand,A);
      c.getHandWorldPos(c.ballHand==='L'?'R':'L',B);
      // Center the gather between the palms. Roll off the shooting fingers
      // before the simulation starts its first free flight interpolation.
      pos.copy(A).lerp(B,.49*c.ftGather*(1-c.ftLift));
      pos.y += .042*c.ftGather + .069*c.ftLift;
      if (prep) pos.y = floor + max(0,pos.y-floor)*c.ftBounce;
    } else if (c && !down && !shooting && this.ball.state==='dribble') {
      c.getHandWorldPos(c.ballHand,A);
      // Interpolate in the moving carrier's frame, keeping the real bounce height.
      if (this.dribbleId!==c.playerId) {
        this.dribbleId = c.playerId;
        this.switchTime = .09;
      } else if (this.dribbleHand!==c.ballHand) {
        this.switchFrom.copy(this.dribbleOffset);
        this.switchTime = 0;
      }
      this.dribbleHand = c.ballHand;
      this.dribbleOffset.subVectors(A,c.root.position);
      if (this.switchTime<.09) {
        this.switchTime += dt;
        const u = T.MathUtils.smoothstep(this.switchTime,0,.09);
        this.dribbleOffset.lerp(this.switchFrom,1-u);
      }
      pos.copy(c.root.position).add(this.dribbleOffset);
      pos.y = A.y;
      if (c.action!=='jump_shot' && c.action!=='dunk') pos.y = floor + max(0,A.y-floor)*phase;
    } else {
      const u = min(1,progress);
      const prevFt = this.prevSnap?.playContext?.freeThrow;
      if (ft?.stage==='result' && ft.lastResult==='made' && prevFt?.stage==='result' &&
          prevFt.resultProgress<.7 && ft.resultProgress>.7) {
        // The floor contact in freeThrowResult falls between ticks 6 and 7.
        const hit = (.7-prevFt.resultProgress)/(ft.resultProgress-prevFt.resultProgress);
        world(v,this.ball.targetX??this.ball.x,.24,0,A);
        if (u<hit) pos.lerpVectors(from,A,u/hit);
        else pos.lerpVectors(A,to,(u-hit)/(1-hit));
      } else {
        pos.lerpVectors(from,to,u);
        pos.y = max(floor,pos.y+this.arc*u*(1-u));
      }
    }
    if (!controlled) this.p.liveBall.copy(pos);
    const spin = handBall && !controlled ? dt*(1-c.ftGather) : dt;
    ball.rotation.x += spin*9;
    ball.rotation.z += spin*4;
    const h = max(0,pos.y-floor), air = clamp(h/4.8,0,1);
    shadow.position.set(pos.x-h*.19*sun.x,v.floorY+.023,pos.z-h*.19*sun.z);
    shadow.scale.setScalar(1-.32*air);
    shadow.material.opacity = .82-.50*air;
  }

  restoreCamera() {
    const { camera,liveCamera } = this.p;
    camera.position.copy(liveCamera.position);
    camera.quaternion.copy(liveCamera.quaternion);
    camera.fov = liveCamera.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // Cut only the support and board in the line of sight. Keep the rim and net
  // visible at impact. All five batches use the same surveyed mount matrices.
  cinemaHoops() {
    const { hoops,bases,camera,director } = this.p;
    const a = camera.position, b = director.focus;
    const dx = b.x-a.x, dz = b.z-a.z, length = max(.001,dx*dx+dz*dz);
    for (let n=0; n<hoops.length; n++) {
      const attr = hoops[n].instanceMatrix;
      let changed = false;
      for (let i=13; i<bases.length; i+=16) {
        const x = bases[i-1]-a.x, z = bases[i+1]-a.z;
        const t = (x*dx+z*dz)/length;
        const block = n<3 && t>-.18 && t<.99 && a.y+(b.y-a.y)*t<bases[i]+4.35 &&
          (x-dx*t)**2+(z-dz*t)**2<2.1;
        const y = block ? -100:bases[i];
        if (attr.array[i]!==y) { attr.array[i]=y; changed=true; }
      }
      if (changed) attr.needsUpdate = true;
    }
  }

  // Keep the surveyed camera corridors. Never interpolate through the
  // stanchions when possession flips the baseline camera.
  cameraStep(dt) {
    const { liveCamera:c,focus,liveBall:b } = this.p, v = this.venue;
    const { cx:x,cz:z,floorY:y,alongX:j } = v, s = this.sign, m = this.cameraMode;
    const f = this.punch = max(0,this.punch-dt*2.4);
    // Cut away near-baseline hoops (including the neighbouring J support).
    if (this.restoreHoops || !this.tracking || this.end!==s && m==='vertical') {
      this.restoreHoops = false;
      const { hoops,bases } = this.p;
      for (const mesh of hoops) {
        const attr = mesh.instanceMatrix;
        for (let i=13; i<bases.length; i+=16) {
          const d = j ? x-bases[i-1] : bases[i+1]-z;
          const near = s*d>v.length/2-.1 && abs(j?bases[i+1]-z:bases[i-1]-x)<1;
          attr.array[i] = m==='vertical' && near ? -100 : bases[i];
        }
        attr.needsUpdate = true;
      }
    }
    let fov = 48;
    if (m==='vertical') {
      const lat = clamp((this.ball.z||0)*.28,-2.2,2.2);
      if (this.end!==s) this.tracking = false;
      if (j) {
        A.set(x-s*(v.length*.5+6.4),y+9.4,z+lat);
        B.set(x+s*5.2,y+1.5,z+lat*.45);
      } else {
        A.set(x+lat,y+8.8,z+s*(v.length*.5+6.2));
        B.set(x+lat*.45,y+1.4,z-s*4.6);
      }
    } else if (m==='hero') {
      const off = this.ball.x>=0?1:-1, d = v.length*.58, k = f*1.4;
      if (j) A.set(clamp(b.x-off*3.2,x-d,x+d),y+4.1-k*.25,z+9.2-k*.8);
      else A.set(x+8.6-k*.8,y+3.9-k*.25,clamp(b.z+off*3,z-d,z+d));
      B.set(b.x-(j?0 : .8),clamp(b.y,y+1.2,y+3.4)+.55,b.z-(j ? .8:0));
      fov = 50;
    } else if (this.snap?.playContext?.phase==='free_throw' || this.ftCaromDir) {
      // Follow the arc gently, keeping the floor in view. The shorter L court
      // needs a more side-on view past the rebounder nearest the basket.
      const ft = this.snap.playContext.freeThrow, dir = this.ftCaromDir || ftEnd(ft,s);
      const lift = ft?.stage==='flight' ? .32*sin(PI*(this.ball.progress||0)) : 0;
      world(v,10.34*dir,1.78+lift,0,B);
      const d = (j ? 1 : .94)*max(1,.8/c.aspect);
      A.set(B.x+(j ? -2.9*dir : 9.3)*d, y+1.65+7.85*d, B.z+(j ? 9.3 : 1.3*dir)*d);
      fov = clamp(360/PI*Math.atan(.46/c.aspect),44,68);
    } else {
      if (j) {
        const pan = clamp((b.x-x)*.21,-3,3);
        A.set(x+pan,y+13.5-f*.56,z+20.6-f*1.6);
        B.set(x+pan*.85,y+1.2,z-1);
      } else {
        const pan = clamp((b.z-z)*.24,-2.7,2.7);
        A.set(x+15.7-f*1.4,y+11.2-f*.42,z+pan);
        B.set(x-1.1,y+1.35,z+pan*.85);
      }
      fov = clamp(360/PI*Math.atan(.76/c.aspect),46,76);
    }
    const k = this.tracking ? 1-Math.exp(-dt*4.8) : 1;
    this.end = s;
    this.tracking = true;
    c.fov += (fov-c.fov)*k;
    c.updateProjectionMatrix();
    c.position.lerp(A,k);
    focus.lerp(B,k);
    this.shake = max(0,this.shake-5*dt);
    B.copy(focus).x += .13*this.shake*sin(107*this.time);
    c.lookAt(B);
    c.updateMatrixWorld();
  }

  project(pos,out) {
    A.copy(pos).project(this.p.camera);
    out.x = (1+A.x)*.5*this.w;
    out.y = (1-A.y)*.5*this.h;
    out.visible = abs(A.x)<=1 && abs(A.y)<=1 && abs(A.z)<=1;
    return out;
  }

  projectSimToScreen(x,y=0,z=0,out={}) {
    if (this.p) return this.project(world(this.venue,x,y,z,B),out);
    out.visible = false;
    return out;
  }

  getBallScreenPos() {
    return this.p?this.project(this.p.ball.position,this.frame.ballScreen):{visible:false};
  }

  getPerfStats() { return this.perf; }

  draw(rawDt) {
    const { renderer,arena,pipe } = this.p, { info } = renderer;
    const { frame,perf } = this, step = min(.1,rawDt);
    const p = this.p, { director } = p;
    const active = director.isActive(), frozen = director.frozen;
    if (active) this.cameraStep(step);
    const control = director.update(rawDt,this.venue,p.liveCamera);
    if (this.p!==p) return;
    const scale = director.getTimeScale(), dt = step*this.speed*scale;
    this.time += dt;
    if (!control.ballControlled) p.ball.position.copy(p.liveBall);
    if (!director.frozen || !frozen) this.moveBall(dt,step,control.ballControlled);
    if (!active) this.cameraStep(step);
    if (control.cameraControlled && director.stage!=='land') this.cinemaHoops();
    else if (control.cameraControlled) this.restoreHoops = true;
    else this.restoreCamera();
    if (control.suppressLiveEffects) p.speedlines.update(step);
    else this.effects(step);
    arena.update(step,this.time);
    info.reset();
    pipe.render(step,this.time);
    perf.drawCalls = info.render.calls;
    perf.triangles = info.render.triangles;
    perf.geometries = info.memory.geometries;
    perf.textures = info.memory.textures;
    if (!rawDt) return;
    perf.frameMs += (rawDt*1000-perf.frameMs)*(perf.frameMs && rawDt<1 ? .08 : 1);
    const instantFps = 1 / max(.001,rawDt);
    const previous = this.emaFps ?? instantFps;
    this.emaFps = max(1,previous + .15*(instantFps-previous));
    perf.fps = Math.round(this.emaFps);
    if (!this.onFrame) return;
    const ballScreen = this.getBallScreenPos();
    const ftView = this.cameraMode==='broadcast' && (this.ftShooter || this.ftCaromDir);
    const ballRadius = max(8,this.h*.016);
    for (let i=0; i<10; i++) {
      const p = this.players[i], out = frame.playersScreen[i];
      p.getHeadWorldPos(B).y += .25;
      this.project(B,out);
      // Nameplates sit just above the projected head. Keep a raised hand or
      // a low bounce behind the near lane players clear of their labels.
      if (ftView && ballScreen.visible && abs(out.x-ballScreen.x)<62+ballRadius &&
          abs(out.y-23-ballScreen.y)<17+ballRadius) out.visible = false;
      out.id = p.playerId;
      out.jerseyNum = p.jerseyNum;
      out.side = p.side;
      out.sideColor = p.sideColor;
      out.hasBall = p.hasBall;
      out.headX = out.x;
      out.headY = out.y;
    }
    frame.dt = rawDt;
    frame.time = this.time;
    frame.venueId = this.venueId;
    frame.cameraMode = this.cameraMode;
    frame.plateMode = this.plateMode;
    frame.risograph = this.risograph;
    this.onFrame(frame);
  }
}
