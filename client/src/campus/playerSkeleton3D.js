import * as T from 'three';
import { mapSimToVenueWorld } from './lnsyMapData.js';

const { sin, cos, atan2, PI, max, min, abs } = Math;
const { clamp } = T.MathUtils;
const ink = '#0d1430', paper = '#fbf0d9';
const heights = { PG: .94, SG: .98, SF: 1.02, PF: 1.06, C: 1.11 };
const aliases = { idle: 'idle_ready', run: 'jog', shoot: 'jump_shot', defend: 'defensive_slide', dribble: 'dribble_drive' };
const temp = new T.Vector3(), stamp = new T.Object3D(), gold = new T.Color(0xffd34d);

export function sticker(color, width) {
  const mat = new T.MeshBasicMaterial({ color, side: T.BackSide });
  mat.onBeforeCompile = s => {
    s.uniforms.uRimWidth = { value: width };
    s.vertexShader = 'uniform float uRimWidth;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed += normalize(normal) * uRimWidth;');
  };
  return mat;
}

// Repaint in place on substitutions, retaining both the canvas and GL texture.
export function createPlayerAtlas(teamHex, jerseyNum, isHome, skinHex, hairHex, trimHex, map) {
  if (!map) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
  }
  const ctx = map.image.getContext('2d'), css = c => new T.Color(c).getStyle();
  const team = css(teamHex), trim = css(trimHex);
  ctx.fillStyle = team;
  ctx.fillRect(0, 0, 256, 256);
  ctx.textAlign = 'center';
  ctx.font = '1000 102px Impact, sans-serif';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  for (const x of [64,192]) {
    ctx.fillStyle = trim;
    for (const i of [-1,1]) {
      ctx.fillRect(x + i * 51 - 3, 0, 7, 192);
      ctx.fillRect(x + i * 60 - 1, 0, 2, 192);
    }
    ctx.fillRect(x - 64, 171, 128, 6);
    ctx.fillRect(x - 64, 182, 128, 3);
    ctx.strokeStyle = ink;
    ctx.strokeText(jerseyNum, x, 137, 80);
    ctx.fillStyle = isHome ? paper : '#fff5de';
    ctx.fillText(jerseyNum, x, 137, 80);
  }
  [skinHex,hairHex,team,trim,paper,ink,isHome ? paper : ink,'#ffd34d'].forEach((c,i) => {
    ctx.fillStyle = css(c);
    ctx.fillRect(i * 32, 192, 32, 64);
  });
  map.needsUpdate = true;
  return map;
}

// Elliptic sections in bind space. The seam runs under the left arm.
// Rows are [height, half width, half depth, forward offset, lateral offset].
function uniformGeometry() {
  const p = [], uv = [], ids = [], weights = [], faces = [];
  function part(b, color, x, rows, n = 10, parent = b, joint = 0) {
    const start = p.length / 3;
    for (let j = 0; j < rows.length; j++) {
      const [y,w,d=w,z=0,dx=0] = rows[j];
      const t = clamp(.5 + (y - joint) * (b === 2 ? -4 : 8), 0, 1);
      for (let i = 0; i <= n; i++) {
        const a = (2*i/n - .5) * PI, k = p.length / 3;
        p.push(x + dx + w*sin(a), y, z + d*cos(a));
        if (color < 0) uv.push(i/n, .26 + .73 * (y-.98)/.59);
        else uv.push((color+.5)/8, .125);
        ids.push(b,parent,0,0);
        weights.push(1-t,t,0,0);
        if (i && j) faces.push(k-n-2,k-n-1,k, k-n-2,k,k-1);
      }
    }
    for (let i = 1, end = p.length/3-n-1; i < n-1; i++)
      faces.push(start,start+i+1,start+i, end,end+i,end+i+1);
  }
  part(0,2,0,[[.84,.185,.122],[.96,.19,.138],[1.04,.16,.105]]);
  part(2,-1,0,[[.98,.18,.136],[1.14,.16,.117],[1.32,.21,.134],[1.47,.247,.15],[1.54,.18,.12],[1.57,.087,.09]],20,1,1.28);
  part(3,0,0,[[1.51,.075],[1.69,.077]]);
  part(4,0,0,[[1.596,.055,.065,.036],[1.65,.112,.122,.016],[1.75,.13,.135],[1.83,.096,.111]],14);
  part(4,1,0,[[1.74,.133,.14],[1.82,.144,.151],[1.88,.095,.102,-.018]]);
  part(4,3,0,[[1.736,.139,.146],[1.772,.144,.15]]);
  for (let i = -2; i <= 2; i++)
    part(4,1,i*.046,[[1.815,.055,.102,.011],[1.934-abs(i)*.027,.002,.004,-.065,.035]],5);
  for (const s of [1,-1]) {
    const a = s > 0 ? 5 : 8, h = a+6, x = .239*s, u = .099*s;
    part(4,5,.054*s,[[1.689,.018,.006,.136],[1.712,.025,.009,.135]],6);
    part(a,0,x,[[1.14,.055],[1.21,.064],[1.36,.082],[1.47,.097],[1.53,.076],[1.559,.028]]);
    part(a+1,s>0?0:6,x,[[.865,.043],[1.055,.069],[1.15,.058],[1.21,.05]],10,a,1.17);
    part(a+1,3,x,[[.892,.054],[.955,.06]]);
    part(a+2,0,x,[[.744,.028,.037],[.786,.049,.077],[.854,.044,.068],[.894,.037]],8);
    part(h,0,u,[[.478,.073],[.56,.085],[.82,.113]]);
    part(h,2,u,[[.615,.12,.129],[.825,.114,.145],[.97,.096,.127]],12,0,.92);
    part(h,3,u,[[.63,.124,.136],[.66,.124,.137]]);
    part(h+1,0,u,[[.157,.043],[.358,.076],[.45,.063],[.533,.075],[.58,.063]],10,h,.52);
    part(h+1,4,u,[[.1,.048],[.292,.072]]);
    part(h+1,2,u,[[.24,.069],[.262,.072]]);
    part(h+2,6,u,[[.021,.08,.157,.057],[.083,.079,.15,.056],[.122,.07,.096],[.17,.064,.077]]);
    part(h+2,5,u,[[0,.079,.157,.058],[.03,.084,.162,.058]]);
    part(h+2,7,u,[[.033,.083,.158,.058],[.055,.082,.157,.058]]);
  }
  const g = new T.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// Pose channels: pelvis drop/sway/lift, lean/twist/roll, gaze, then two
// [step, spread, lift, shoulder, flare, elbow, cross, wrist, yaw] chains.
export class PlayerSkeleton3D {
  constructor(index, geometry, gradientMap) {
    const root = this.root = new T.Group(), bones = this.bones = [];
    const bone = (name, parent, y, x = 0) => {
      const b = new T.Bone();
      b.name = name;
      b.position.set(x,y,0);
      (bones[parent] || root).add(b);
      bones.push(b);
    };
    bone('pelvis',-1,.94);
    bone('spine',0,.13);
    bone('chest',1,.23);
    bone('neck',2,.24);
    bone('head',3,.16);
    for (const s of ['L','R']) {
      bone('shoulder'+s,2,.18,s==='L' ? .239:-.239);
      bone('elbow'+s,bones.length-1,-.31);
      bone('hand'+s,bones.length-1,-.3);
    }
    for (const s of ['L','R']) {
      bone('hip'+s,0,0,s==='L' ? .099:-.099);
      bone('knee'+s,bones.length-1,-.42);
      bone('ankle'+s,bones.length-1,-.42);
    }
    root.updateMatrixWorld();
    this.skeleton = new T.Skeleton(bones);
    this.index = index;
    this.side = index < 5 ? 'home' : 'away';
    this.matRim = sticker(0x1b56e0,.021);
    this.mat = new T.MeshToonMaterial({ gradientMap });
    for (const m of [this.mat,this.matRim]) {
      const mesh = new T.SkinnedMesh(geometry,m);
      mesh.frustumCulled = false;
      mesh.boundingSphere = geometry.boundingSphere;
      mesh.bind(this.skeleton,root.matrixWorld);
      root.add(mesh);
    }
    this.pose = new Float32Array(26);
    this.vel = new Float32Array(26);
    this.goals = new Float32Array(26);
    this.setIdentity({ playerId: this.side+'_'+index%5, jerseyNum: index+1,
      pos: Object.keys(heights)[index%5], teamColor: index<5?'#e2311f':'#1b56e0' });
    this.reset();
  }

  reset() {
    const i = this.index%5, s = this.index<5 ? 1 : -1;
    this.x = this.simX = -s*[4,2,2,6,1][i];
    this.z = this.simZ = s*[0,-4,4,2,0][i];
    this.yaw = this.facing = s*PI/2;
    this.beat = this.index;
    this.age = this.speed = this.jumpHeight = 0;
    this.action = 'idle_ready';
    this.hasBall = !this.index;
    this.ballHand = 'R';
    this.bump = this.height = this.airborne = null;
    this.pose.fill(0);
    this.vel.fill(0);
    this.pose[0] = .065;
  }

  setIdentity({ playerId, jerseyNum, pos, teamColor }) {
    const i = this.index;
    this.pos = pos;
    const h = heights[pos] || 1;
    this.root.scale.set(h*(.96+i%4*.027),h,h);
    if (playerId === this.playerId && jerseyNum === this.jerseyNum && teamColor === this.teamColor) return;
    this.playerId = playerId;
    this.jerseyNum = jerseyNum;
    this.teamColor = teamColor;
    this.matRim.color.set(teamColor);
    this.mat.map = createPlayerAtlas(teamColor,jerseyNum,i<5,
      [0xf2bc94,0xe49b6c,0xb77452,0xfcd4ac,0x975839][i%5],
      [0x141930,0x502438,0x292749][i%3],i<5?0xffd34d:paper,this.mat.map);
  }

  applyTarget(p) {
    this.x = p.simX ?? p.x ?? this.x;
    this.z = p.simZ ?? p.z ?? this.z;
    this.speed = Math.hypot(p.vx || 0,p.vz || 0);
    this.facing = p.facing ?? this.facing;
    this.height = p.y;
    this.hasBall = !!p.hasBall;
    this.ballHand = p.ballHand || 'R';
    const action = aliases[p.action] || p.action || (this.hasBall?'dribble_drive':'idle_ready');
    if (action !== this.action) this.age = this.airborne = 0;
    if (p.y>0) this.airborne = 1;
    this.action = action;
    const b = p.contactBump;
    if (b && !this.bump) this.triggerRecoil(b.dx,b.dz,b.intensity);
    this.bump = b;
  }

  triggerRecoil(dx,dz,intensity=1) {
    const k = intensity / (Math.hypot(dx,dz) || 1), a = this.yaw;
    this.vel[3] = 23*k*(sin(a)*dx+cos(a)*dz);
    this.vel[5] = -23*k*(cos(a)*dx-sin(a)*dz);
    this.vel[1] = -.3*this.vel[5];
  }

  update(dt, elapsed, venue, sunDir, ball, phase=1) {
    const { root, bones:b, action:a, pose:q, vel, goals:g } = this;
    const k = 1-Math.exp(-19*dt);
    this.simX += (this.x-this.simX)*k;
    this.simZ += (this.z-this.simZ)*k;
    const turn = this.facing - this.yaw + (a==='post_up'?PI:0);
    this.yaw += atan2(sin(turn),cos(turn))*k;
    root.rotation.y = this.yaw + (venue.alongX?0:PI/2);
    const pos = mapSimToVenueWorld(venue,this.simX,0,this.simZ,root.position);
    const t = this.age += dt, beat = this.beat += dt*min(15,9+this.speed);
    const stride = sin(beat), cross = a==='crossover', drive = a==='dribble_drive'||cross;
    const fast = a==='sprint', run = fast || a==='jog' || drive;
    const shot = a==='jump_shot', dunk = a==='dunk', box = a==='rebound_boxout';
    const slide = a==='defensive_slide', block = a==='closeout_contest', hit = a==='screen_hit_stagger';
    const post = a==='post_up', screen = a==='set_screen', cheer = a==='celebrate';
    const heavy = this.pos==='PF'||this.pos==='C', side = this.ballHand==='L'?1:-1;
    const rise = shot||dunk||block||box;
    const air = max(0,sin(PI*clamp((t-(box ? .23 : .09))/.48,0,1)));
    const jump = this.airborne ? this.height||0 : air*(dunk?1:shot ? .64:box ? .73 : .29);
    const up = rise ? jump/root.scale.y : cheer ? .22*abs(stride):0;
    const release = clamp((t-.12)*7,0,1);
    const whip = cross ? side*cos(t*16) : 0;
    const aim = this.hasBall || shot || dunk;
    if (aim) ball = temp.fromArray(this.index<5?venue.rimPlus:venue.rimMinus);
    const dx = ball.x-pos.x, dz = ball.z-pos.z, look = atan2(dx,dz)-root.rotation.y;
    g[0] = slide ? .24:screen||post||box ? .18:drive ? .135:run ? .074:hit ? .16 : .065;
    if (rise) g[0] = up>.02 ? .026:t<.67 ? .19 : .08;
    if (run) g[0] -= .041*stride*stride;
    g[1] = slide ? .098*stride:cross ? .13*whip:run ? .045*stride:0;
    g[2] = up;
    g[3] = fast||drive ? .43:hit?-.39:post?-.19:rise ? .08:run ? .25 : .14+.026*sin(elapsed*3+this.index);
    g[4] = cross ? .58*whip:post ? .44:shot?-.29*side:run ? .27*stride:0;
    g[5] = -.32*whip;
    g[6] = clamp(atan2(sin(look),cos(look))-g[4],-1,1);
    g[7] = -g[3]+(shot||dunk?-.38:clamp(atan2(pos.y+1.65+up-ball.y,Math.hypot(dx,dz)),-.52,.52));

    for (let i=0; i<2; i++) {
      const j = 8+9*i, s = 1-2*i, swing = s*stride, main = s===side;
      const pump = fast ? .86 : .53, pass = a==='pass'?clamp((t-.045)*10,0,1):0;
      g[j] = run?swing*(fast ? .39 : .26):hit||block||pass?s*.245 : .055*s;
      g[j+1] = slide ? .34+.07*swing:screen||post||hit||box ? .29:run ? .035 : .105;
      g[j+2] = run?max(0,-s*cos(beat))*(fast ? .41 : .19):slide?max(0,swing)*.08:up*(dunk ? .3+s*.14 : .13);
      let lift=.32, flare=.23, flex=1.1, fold=0, wrist=0, yaw=0;
      if (drive && main) {
        lift=.66; flare=.32-.43*whip*s; flex=.74; yaw=-.38*whip;
      } else if (drive) {
        lift=.85; flare=.89; flex=.7;
      } else if (run) {
        lift=-.22-pump*swing; flex=fast?1.57:1.15;
      } else if (screen) {
        lift=.68; flare=-.12; flex=1.56; fold=-1.24; yaw=-s*.1;
      } else if (hit) {
        lift=-.7; flare=1.19; flex=.47;
      } else if (post||slide||box) {
        const reach = post&&main||box&&up>.06;
        lift=reach?2.77 : .56; flare=reach ? .24:1.22+.14*swing; flex=reach ? .23:slide ? .39:1.45;
      } else if (block||cheer) {
        lift=main?2.94:2.05; flare=main ? .17 : .88; flex=cheer ? .82+.65*stride : .16;
      } else if (shot||dunk) {
        const shoot = main||dunk&&heavy;
        lift=dunk&&shoot?3.36-.76*release:1.04+release*(shoot?1.69:1.08);
        flare=shoot ? .06 : .27; flex=1.55-release*(shoot?1.47 : .88);
        wrist=shoot?-.48+release*1.65:0; yaw=-s*.29;
      } else if (a==='pass') {
        lift=.46+pass*1.12; flex=1.97-1.93*pass; fold=-.67*(1-pass);
        wrist=.69*pass; yaw=-s*.18;
      }
      g[j+3]=lift; g[j+4]=flare*s; g[j+5]=flex;
      g[j+6]=fold*s; g[j+7]=wrist; g[j+8]=yaw;
    }

    for (let i=0; i<q.length; i++) {
      const w = i===2?51:i===6||i===7?16:i<6?26:38, e = Math.exp(-w*dt);
      const d = q[i]-g[i], u = (vel[i]+w*d)*dt;
      vel[i] = (vel[i]-w*u)*e;
      q[i] = g[i]+(d+u)*e;
    }
    this.jumpHeight = q[2]*root.scale.y;
    b[0].position.set(q[1],.94-q[0]+q[2],0);
    b[1].scale.y = 1+q[2]*.04-.23*max(0,q[0]-.08);
    b[1].rotation.set(.54*q[3],0,q[5]);
    b[2].rotation.set(.46*q[3],q[4],0);
    b[3].rotation.set(q[7]*.4,q[6]*.4,0);
    b[4].rotation.set(q[7]*.6,q[6]*.6,0);
    for (let i=0; i<2; i++) {
      const j = 8+9*i, s = 1-2*i, arm = 5+i*3, leg = arm+6;
      const bounce = (drive||this.hasBall&&a==='idle_ready')&&s===side ? phase-.5 : 0;
      b[arm].rotation.set(-q[j+3],q[j+8],q[j+4],'YXZ');
      b[arm+1].rotation.set(-q[j+5]-.97*bounce,0,q[j+6]);
      b[arm+2].rotation.set(q[j+7]-.92*bounce,a==='pass'?s*.68:0,0);
      // Solve equal-length legs to the foot target, cancelling tilt at the sole.
      const y = .84-q[0]-q[j+2], x = s*q[j+1]-q[1], z = q[j];
      const bend = Math.acos(min(1,Math.hypot(x,y,z)/.84));
      b[leg].rotation.set(-bend-atan2(z,Math.hypot(x,y)),0,atan2(x,y),'ZXY');
      b[leg+1].rotation.x = 2*bend;
      b[leg+2].quaternion.multiplyQuaternions(b[leg].quaternion,b[leg+1].quaternion).invert();
    }
    root.updateMatrixWorld();
  }

  getHandWorldPos(side,out) { return out.setFromMatrixPosition(this.bones[side==='L'?7:10].matrixWorld); }
  getHeadWorldPos(out) { return out.setFromMatrixPosition(this.bones[4].matrixWorld); }
}

export class PlayerRigManager {
  constructor(scene, gradient) {
    const geo = this.geometry = uniformGeometry();
    this.players = Array.from({ length:10 }, (_,i) => {
      const p = new PlayerSkeleton3D(i,geo,gradient);
      scene.add(p.root);
      return p;
    });
    const batch = (g,m) => {
      const mesh = new T.InstancedMesh(g.rotateX(-PI/2),new T.MeshBasicMaterial(m),10);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    this.rings = batch(new T.RingGeometry(.403,.465,36),{});
    this.shadows = batch(new T.CircleGeometry(1,20),{color:ink,transparent:true,opacity : .63,depthWrite:false});
  }

  sync(s,b,first) {
    const list = s.players, flat = Array.isArray(list), home = flat?list:list.home||[];
    const away = flat?null:list.away||[];
    let h=0, a=5, carrier=null;
    for (let i=0; i<home.length+(away?.length||0); i++) {
      const r = i<home.length?home[i]:away[i-home.length];
      const visitor = flat ? (r.side||r.teamSide||(h>=5?'away':'home'))==='away' : i>=home.length;
      const p = this.players[visitor?a++:h++];
      if (!p) continue;
      const playerId = r.id ?? r.playerId ?? p.playerId;
      const team = visitor?s.awayColor||s.awayTeam?.color:s.homeColor||s.homeTeam?.color;
      p.setIdentity({ playerId, jerseyNum:r.jerseyNum??r.num??r.jersey??r.number??p.jerseyNum,
        teamColor:r.teamColor||team||p.teamColor, pos:r.pos||r.position||p.pos });
      p.applyTarget(r);
      if (b.carrierId!=null) p.hasBall = String(playerId)===String(b.carrierId);
      if (p.hasBall) carrier = p;
      if (first) {
        p.simX = p.x;
        p.simZ = p.z;
        p.yaw = p.facing;
      }
    }
    return carrier;
  }

  update(dt,time,v,sun,ball,phase) {
    const { rings, shadows, players } = this;
    for (let i=0; i<10; i++) {
      const p = players[i];
      p.update(dt,time,v,sun,ball,phase);
      temp.copy(p.root.position);
      temp.y += .018;
      stamp.position.copy(temp);
      stamp.rotation.y = 0;
      stamp.scale.setScalar(p.hasBall?1.13+.08*sin(9*time):1);
      stamp.updateMatrix();
      rings.setMatrixAt(i,stamp.matrix);
      rings.setColorAt(i,p.hasBall?gold:p.matRim.color);
      const d = .25+.44*p.jumpHeight;
      stamp.position.set(temp.x-d*sun.x,temp.y-.01,temp.z-d*sun.z);
      stamp.rotation.y = atan2(sun.x,sun.z);
      stamp.scale.set(.31,1,.57+d*.38);
      stamp.updateMatrix();
      shadows.setMatrixAt(i,stamp.matrix);
    }
    rings.instanceColor.needsUpdate = rings.instanceMatrix.needsUpdate = shadows.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const p of this.players) {
      p.root.removeFromParent();
      p.skeleton.dispose();
      p.mat.map.dispose();
      p.mat.dispose();
      p.matRim.dispose();
    }
    this.geometry.dispose();
    for (const m of [this.rings,this.shadows]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
}
