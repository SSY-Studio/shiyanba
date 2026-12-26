import { COURT_SIM, PLAY_PHASES } from '../../../shared/basketball-constants.js';
import { clamp } from './tacticsMath.js';
import { resolveCollisions, steerPlayer } from './physics.js';

const { hoopOffsetFromCenter:rim, rimHeight } = COURT_SIM;
const formations = {
  horns_pnr:[[4.8,0],[11.6,-6.85],[11.6,6.85],[7.8,-2.4],[7.8,2.4]],
  five_out:[[4.6,0],[6.8,-5.4],[6.8,5.4],[11.9,-6.85],[11.9,6.85]],
  princeton:[[6.1,-4.8],[6.1,4.8],[11.4,-6.6],[10.7,5.8],[7.6,0]],
  iso_clutch:[[6.8,3.4],[11.9,-6.85],[7.2,-5.8],[4.2,-3.5],[12.2,6.85]],
};
const labels = {
  horns_pnr:['双塔跟进','牛角落位','牛角双掩护','借挡拆顺下'],
  five_out:['提速推进','五外拉开','底角外弹掩护','转移到弱侧'],
  princeton:['双翼推进','高位策应','弱侧下掩护','反跑切后门'],
  iso_clutch:['推进找王牌','四人拉空','强侧变向','单挑攻筐'],
};
const zone = [[7,-2.2],[7,2.2],[10.8,-4.4],[10.8,4.4],[11.2,0]];
const box = [[7.4,-3],[7.4,3],[10.7,-3.5],[10.7,3.5]];
const mix = (a,b,t) => a+(b-a)*t;
const round = n => Math.round(n*1000)/1000;
const squareDistance = (a,b) => (a.x-b.x)**2 + (a.z-b.z)**2;

export function shotLocation(rand,dir,analysis) {
  const roll = rand(), side = rand()<0.5 ? -1:1;
  if (roll<analysis.threeRate*0.34) {
    return { x:dir*(10.4+rand()*2.6),z:side*(6.65+rand()*0.33),zone:'corner' };
  }
  const zone = roll<analysis.threeRate?'three':roll<analysis.threeRate+analysis.rimRate?'rim'
    : rand()<0.49?'paint':'mid';
  const radius = { three:6.88, rim:0.55,paint:2.35,mid:4.65 }[zone]+rand()*(
    { three:1.15,rim:1.48,paint:2,mid:1.9 }[zone]);
  const angle = side*rand()*(zone==='three'?0.88:1.22);
  return { x:dir*(rim-radius*Math.cos(angle)),z:Math.sin(angle)*radius,zone };
}

export function releaseSpot(a,dir) {
  const x=round(a.x), z=round(a.z), dx=Math.abs(x-dir*rim);
  const d2=dx*dx+z*z;
  const three=Math.abs(z)>=COURT_SIM.cornerThreeZ ? dx<=2.99 : d2>=COURT_SIM.threePointRadius**2;
  const zone=three ? (Math.abs(z)>=COURT_SIM.cornerThreeZ?'corner':'three')
    : d2<=2.2**2?'rim':d2<=4.5**2?'paint':'mid';
  return {x,z,zone};
}

export function nearestDefender(a,defense) {
  let nearest=defense[0], best=squareDistance(a,nearest);
  for (let i=1;i<5;i++) {
    const distance=squareDistance(a,defense[i]);
    if (distance<best) { nearest=defense[i]; best=distance; }
  }
  return nearest;
}

function schedulePass(p,slot,start) {
  const from=p.passes.length?p.passes.at(-1).to:p.carrier;
  if (slot!==from) p.passes.push({from,to:slot,start,end:start+4,x:0,z:0});
}

// Slots stay stable through substitutions. Each pass is a real transfer, with
// its own release point, receiver and catch time, even on a zone reversal.
export function planMovement(g) {
  const p=g.play, {attack,defense}=p;
  p.handler=p.offense==='iso_clutch'?p.ace:p.offense==='princeton'?4:0;
  p.screenSlot=p.offense==='iso_clutch'?-1:p.offense==='princeton'?3:p.weak<0?3:4;
  p.cutSlot=p.offense==='princeton'?2:p.offense==='five_out'?(p.weak<0?1:2):p.handler;
  p.screenTarget=defense[p.cutSlot];
  p.carrier=p.outlet && p.outlet.slot<5?p.outlet.slot:0;
  p.setupAt=Math.floor(p.releaseAt*0.35);
  p.screenAt=Math.floor(p.releaseAt*0.58);
  p.readAt=Math.floor(p.releaseAt*0.79);
  for (let i=0;i<10;i++) {
    const a=g.bodies[i];
    a.boxoutWins=0;
    a.hasBall=false;
    a.y=0;
    if (!a.celebrateTicks && !a.staggerTicks) a.action='jog';
  }
  // A defender may still be recovering from a screen when his team steals
  // the ball. Wait for his feet to settle before launching the outlet.
  const readyAt=p.age+attack[p.carrier].staggerTicks+1;
  if (p.fast || p.quick) {
    if (p.releaseAt>8 && readyAt<=p.releaseAt-5) schedulePass(p,p.shooter.slot,Math.max(readyAt,Math.floor(p.releaseAt*0.4)));
    else p.carrier=p.shooter.slot;
  } else {
    const first=p.carrier!==1 && p.handler!==1 ? 1 : p.carrier!==2 && p.handler!==2 ? 2 : 3;
    schedulePass(p,first,Math.max(readyAt,Math.floor(p.releaseAt*0.17)));
    if (p.scheme==='zone_23') {
      const reverse=first!==2 && p.handler!==2?2:first!==1 && p.handler!==1?1:3;
      schedulePass(p,reverse,Math.floor(p.releaseAt*0.32));
    }
    schedulePass(p,p.handler,Math.floor(p.releaseAt*0.46));
    schedulePass(p,p.shooter.slot,p.releaseAt-8);
  }
  p.passer=attack[p.carrier];
  p.inbound=p.inbound && p.releaseAt>=10;
  attack[p.carrier].hasBall=!(p.inbound && p.age<3);
  updateBall(g);
}

function advancePass(p) {
  if (p.pass && p.age>=p.pass.end) {
    p.carrier=p.pass.to;
    p.lastCatch=p.age;
    p.passCount++;
    p.pass=null;
  }
  const next=p.passes[p.passIndex];
  if (next && !p.pass && p.age>=next.start) {
    p.passIndex++;
    p.pass=next;
    const a=p.attack[next.from];
    p.passer=a;
    next.x=a.x;
    next.z=a.z;
    a.ballHand=(p.attack[next.to].z-a.z)*p.dir>0?'R':'L';
  }
}

function readHelp(p) {
  const contact=p.driveContact;
  if (p.read || p.pass || p.fast || p.quick || p.age<p.readAt || p.age>p.releaseAt-5) return;
  const carrier=p.attack[p.carrier];
  let help=0;
  for (let i=0;i<5;i++) if (squareDistance(p.defense[i],carrier)<2.4**2) help++;
  if (contact?.attacker!==carrier && help<2) return;
  p.read=true;
  if (contact && contact.edge>12 && help<2) return;
  if (p.passCount>=4) return;
  let corner=null, best=1.8**2;
  for (let i=0;i<5;i++) {
    const wing=p.attack[i];
    if (wing===carrier || Math.abs(wing.z)<5 || wing.x*p.dir<7) continue;
    const gap=squareDistance(wing,nearestDefender(wing,p.defense));
    if (gap>best) { corner=wing; best=gap; }
  }
  if (!corner) return;
  p.kickout=true;
  p.shooter=corner;
  p.defender=nearestDefender(corner,p.defense);
  p.spot={x:11.8*p.dir,z:corner.z<0?-6.85:6.85,zone:'corner'};
  p.three=true;
  p.dunk=false;
  p.passes.length=p.passIndex;
  schedulePass(p,corner.slot,Math.max(p.age,p.releaseAt-8));
}

function offenseStep(p,i) {
  const a=p.attack[i], dir=p.dir, stage=p.phaseIndex;
  const role=p.offense==='iso_clutch' ? (i===p.ace?0:i===0?p.ace:i) : i;
  const anchor=formations[p.offense][role];
  let x=anchor[0], z=anchor[1], action=stage===0?'sprint':'jog', pace=1;
  const screen=i===p.screenSlot && !p.fast && !p.quick;
  if (p.fast || p.quick) {
    if (a===p.shooter) { x=p.spot.x*dir; z=p.spot.z; }
    else if (i>=3) { x=11; z=i===3?-2:2; }
  } else if (p.offense==='horns_pnr') {
    if (screen && stage<3) {
      x=stage===2?6.35:7.4;
      z=p.weak*(stage===2?1.15:2.15);
    } else if (i===0 && stage>=2) {
      x=stage===2?6.3:10.9;
      z=p.weak*(stage===2?2.15:1.2);
    } else if (i>=3 && stage>=3) {
      x=screen?11.6:5.4;
      z=screen?-0.5*p.weak:-3*p.weak;
    }
  } else if (p.offense==='five_out') {
    if (screen && stage===2) { x=9.4; z=p.weak*6.2; }
    if (i===p.cutSlot && stage>=2) { x=11.8; z=p.weak*6.87; }
  } else if (p.offense==='princeton') {
    if (screen && stage<=2) { x=9.5; z=-4.3; }
    if (i===p.cutSlot && stage>=2) { x=11.8; z=-0.7; action='sprint'; }
    if (i===4 && stage>=1) action='post_up';
  } else if (role===0 && stage>=2) {
    x=stage===2?7.3:11.4;
    z=stage===2?2.2:0.65;
  }
  if (a===p.shooter && stage>=3 && !p.released) {
    x=p.spot.x*dir;
    z=p.spot.z;
  }
  if (screen && stage===2 && !a.hasBall && (Math.abs(a.x*dir-x)<1.7 || squareDistance(a,p.screenTarget)<2.25)) {
    action='set_screen';
    p.screenActive=true;
  }
  if (a.hasBall) {
    if (p.offense==='princeton' && i===4 && !p.quick && !p.fast) action='post_up';
    else if (stage===2 && p.age<p.screenAt+4) {
      action='crossover';
      if (p.age===p.screenAt+2) a.ballHand=a.ballHand==='R'?'L':'R';
    } else {
      action='dribble_drive';
      pace=p.screenHit || stage===0 || p.fast?1:0.9;
      if (Math.abs(z-a.z)>0.65) a.ballHand=(z-a.z)*dir>0?'R':'L';
    }
  } else if (p.pass?.from===i) action='pass';
  else if (action==='jog' && (x*dir-a.x)**2+(z-a.z)**2<0.08) action='idle_ready';
  const jump=p.age-p.releaseAt;
  if (a===p.shooter && jump>=-2 && jump<=5) {
    a.y=Math.sin(Math.PI*(jump+2)/7)*(p.dunk?1.04:0.68);
    action=p.dunk?'dunk':'jump_shot';
    if (jump>=0) { x=a.x*dir; z=a.z; pace=0; }
  } else if (p.released && (i>=3 || a.x*dir>8 && Math.abs(a.z)<4)) {
    action='rebound_boxout';
    x=11.8;
    z=(i%2?1:-1)*0.85;
  }
  if (a===p.rebounder && p.carom) {
    x=p.carom.x*dir;
    z=p.carom.z;
    a.y=0.76*Math.sin(Math.PI*(p.age-p.caromAt)/5);
  }
  steerPlayer(a,x*dir,z,action,pace);
  a.facing=Math.atan2(dir*rim-a.x,-a.z);
}

function defenseStep(p,i,ball) {
  const d=p.defense[i], dir=p.dir, stage=p.phaseIndex;
  let slot=i;
  if (p.switched) {
    if (i===p.cutSlot) slot=p.screenSlot;
    if (i===p.screenSlot) slot=p.cutSlot;
  }
  const mark=p.attack[slot], locked=mark.id===p.analysis.lockedId;
  const pressure=p.scheme==='full_press' || locked;
  let x=mark.x*dir+(pressure?0.72:1.2), z=mark.z*(pressure?1:0.9);
  let action='defensive_slide';
  const help=p.scheme==='zone_23' || p.scheme==='box_one' && !locked;
  if (help) {
    const base=p.scheme==='zone_23'?zone[i]:box[i-(i>p.lockSlot?1:0)];
    x=base[0]+clamp((ball.x*dir-7)*0.12,-1.7,0.7);
    z=base[1]+ball.z*0.24;
  } else if (stage<2 && !pressure) {
    // Get goal-side first, then turn to pick up the man in transition.
    x=Math.max(6,x);
  } else if (p.offense==='iso_clutch' && stage===3 && slot!==p.ace && i>=3) {
    x=mix(x,ball.x*dir+0.65,0.52);
    z=mix(z,ball.z,0.52);
  }
  if (p.screenActive && d===p.screenTarget && !p.switched && !p.screenHit && !locked) {
    const screener=p.attack[p.screenSlot];
    x=screener.x*dir-0.18;
    z=screener.z;
  } else if (stage===3 && (mark===p.shooter && !help || d===p.defender && help) &&
    (p.shooter.hasBall || p.pass?.to===p.shooter.slot && p.age>=p.pass.start+2)) {
    // Help defenders must first read the pass. Close from the basket side,
    // leaving a cushion on the perimeter to avoid flying past a pump fake.
    const cushion=p.three?(pressure?0.96:1.46):0.78;
    const dx=rim-p.shooter.x*dir, dz=-p.shooter.z;
    const k=cushion/Math.max(0.1,Math.sqrt(dx*dx+dz*dz));
    x=p.shooter.x*dir+dx*k;
    z=p.shooter.z+dz*k;
    action='closeout_contest';
  }
  const jump=p.age-p.releaseAt;
  if (d===p.defender && jump>=-2 && jump<=5) {
    d.y=Math.sin(Math.PI*(jump+2)/7)*0.68;
    action='closeout_contest';
  } else if (p.released && (i>=3 || d.x*dir>8 && Math.abs(d.z)<4)) {
    x=12.25;
    z=(i%2?1:-1)*0.72;
    action='rebound_boxout';
  }
  if (d===p.rebounder && p.carom) {
    x=p.carom.x*dir;
    z=p.carom.z;
    d.y=0.76*Math.sin(Math.PI*(p.age-p.caromAt)/5);
  }
  steerPlayer(d,x*dir,z,action);
  d.facing=Math.atan2(ball.x-d.x,ball.z-d.z);
}

function flight(b,state,x,y,z,tx,ty,tz,t,arc) {
  b.state=state;
  b.carrierId=null;
  b.x=mix(x,tx,t);
  b.y=mix(y,ty,t)+4*arc*t*(1-t);
  b.z=mix(z,tz,t);
  b.fromX=x;
  b.fromZ=z;
  b.targetX=tx;
  b.targetZ=tz;
  b.arcHeight=arc;
  b.progress=t;
}

export function updateBall(g) {
  const p=g.play, b=g.ball, hx=p.dir*rim, a=p.attack[p.carrier];
  if (p.carom) {
    flight(b,'rebound',hx,rimHeight,0,p.carom.x,p.carom.y,p.carom.z,(p.age-p.caromAt)/5,0.65);
  } else if (p.released) {
    flight(b,'shot',p.spot.x,p.dunk?3.19:2.35,p.spot.z,hx,rimHeight,0,
      (p.age-p.releaseAt)/p.flightTime,p.dunk?0.26:p.three?2.65:1.72);
  } else if (p.pass) {
    const pass=p.pass, to=p.attack[pass.to];
    flight(b,'pass',pass.x,1.35,pass.z,to.x,1.5,to.z,(p.age-pass.start)/(pass.end-pass.start),0.32);
  } else if (p.inbound && p.age<3) {
    flight(b,'inbound',-p.dir*13.4,1.55,0,a.x,1.25,a.z,p.age/3,0.42);
  } else {
    const progress=(p.age%6)/6, hand=a.ballHand==='R'?1:-1;
    const x=a.x+0.22*p.dir, z=a.z+hand*0.37*p.dir;
    flight(b,'dribble',x,0.18+Math.abs(Math.cos(progress*Math.PI))*1.06,z,x,1.24,z,0,0);
    b.carrierId=a.id;
    b.progress=progress;
  }
}

export function animateCourt(g) {
  const p=g.play;
  g.physicsTick++;
  while (g.contactExpiry.length && g.contactExpiry[0]<=g.physicsTick) {
    g.contactExpiry.shift();
    g.contacts.shift();
  }
  p.phaseIndex=p.carom?5:p.released?4:p.fast || p.quick?(p.age<p.setupAt?0:3)
    :p.age<p.setupAt?0:p.age<p.screenAt?1:p.age<p.readAt?2:3;
  p.phase=PLAY_PHASES[p.phaseIndex];
  p.screenActive=false;
  if (!p.released) {
    readHelp(p);
    advancePass(p);
  }
  const carrier=p.released || p.pass || p.inbound && p.age<3 ? -1:p.carrier;
  for (let i=0;i<5;i++) {
    const a=p.attack[i];
    a.y=0;
    a.hasBall=i===carrier;
    offenseStep(p,i);
  }
  if (p.screenActive && p.scheme==='switch_all' && p.age>=p.screenAt+3) p.switched=true;
  const focus=p.released || p.pass?g.ball:p.attack[p.carrier];
  for (let i=0;i<5;i++) {
    p.defense[i].y=0;
    defenseStep(p,i,focus);
  }
  resolveCollisions(g.bodies,g);
  updateBall(g);
}

export function playContext(p) {
  const screen=p.screenActive?p.attack[p.screenSlot]:null;
  const pass=p.pass, receiver=pass?p.attack[pass.to]:null;
  const stepLabel=p.carom?'篮下卡位 · 拼抢篮板':p.released?(p.dunk?'起跳暴扣':'出手 · 争抢落点')
    :p.kickout?'遭遇夹击 · 分到底角':p.oreb?'前场板 · 二次进攻':p.fast?'抢先快攻'
    :p.scheme==='zone_23' && p.passIndex===2 && p.pass?'横传转移 · 调动联防':labels[p.offense][p.phaseIndex];
  return {phase:p.phase,stepLabel,offensePlay:p.offense,defenseScheme:p.scheme,passCount:p.passCount,
    screenActive:screen?{screenerId:screen.id,screenerName:screen.nameCn,x:round(screen.x),z:round(screen.z),
      targetId:p.screenTarget.id,hit:p.screenHit}:null,
    passLane:pass?{fromId:p.attack[pass.from].id,toId:receiver.id,fromX:round(pass.x),fromZ:round(pass.z),
      toX:round(receiver.x),toZ:round(receiver.z),active:true}:null};
}
