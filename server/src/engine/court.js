import { COURT_SIM, PLAY_PHASES } from '../../../shared/basketball-constants.js';
import { clamp } from './tacticsMath.js';
import { clearKnockdown, resolveCollisions, steerPlayer } from './physics.js';

const { hoopOffsetFromCenter:rim, rimHeight } = COURT_SIM;
export const FT_PREP_TICKS = 15;
export const FT_FLIGHT_TICKS = 12;
export const FT_RESULT_TICKS = 10;
export const FT_REBOUND_TICKS = 8;
const formations = {
  horns_pnr:[[4.6,0],[11.8,-6.75],[11.8,6.75],[7.8,-2.5],[7.8,2.5]],
  five_out:[[4.5,0],[7.2,-5.8],[7.2,5.8],[11.9,-6.8],[11.9,6.8]],
  princeton:[[5.6,4.6],[10.8,6.5],[5.6,-4.6],[10.8,-6.5],[7.6,0]],
  iso_clutch:[[6.6,4.4],[11.9,-6.8],[7.4,-5.9],[4.3,-2.4],[11.6,-2.2]],
};
const labels = {
  horns_pnr:['双塔跟进','牛角落位','牛角双掩护','借挡拆顺下'],
  five_out:['提速推进','五外拉开','传切 · 弱侧掩护','外弹补位'],
  princeton:['双翼推进','高位策应','背掩护 · 切后门','顺下或外弹'],
  iso_clutch:['推进找王牌','四人拉空','强侧变向','单挑攻筐'],
};
const zone = [[6.4,-2.5],[6.4,2.5],[10.4,-4.6],[10.4,4.6],[11,0]];
const box = [[7,-3.1],[7,3.1],[10.6,-3.4],[10.6,3.4]];
const outlets = [[8,-4.6],[8,4.6],[10.6,2.2],[10.6,-2.2],[11.4,0]];
const crash = [[4.8,-2.8],[5.2,2.8],[11,0],[10.3,-1.6],[10.3,1.6]];
// Match the height-ranked lane marks so rebounders seal their own side of the key.
const ftOutlets = [[11.4,-1.1],[11.4,1.1],[9.5,1.6],outlets[0],outlets[1]];
const ftCrash = [crash[3],crash[4],crash[0],crash[1]];
const mix = (a,b,t) => a+(b-a)*t;
const squareDistance = (a,b) => (a.x-b.x)**2 + (a.z-b.z)**2;

// Normalize -0 at the center line so the shot chart survives a JSON round trip.
export function coord(n) {
  const mm=Math.round(n*1000);
  return mm===0?0:mm/1000;
}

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
  const x=coord(a.x), z=coord(a.z), dx=Math.abs(x-dir*rim);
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

const standing = a => !a.knockdownTicks && !a.getUpTicks;

function schedulePass(p,slot,start) {
  const from=p.passes.length?p.passes.at(-1).to:p.carrier;
  // A player on the floor cannot receive an early outlet or reversal.
  const receiver=p.attack[slot];
  if (receiver.knockdownTicks+receiver.getUpTicks>=start+4-p.age) {
    slot=p.attack.findIndex(a=>a.slot!==from && standing(a));
  }
  if (slot>=0 && slot!==from) p.passes.push({from,to:slot,start,end:start+4,x:0,z:0});
}

// Slots stay stable through substitutions. Each pass is a real transfer, with
// its own release point, receiver and catch time, even on a zone reversal.
export function planMovement(g) {
  const p=g.play, {attack,defense}=p;
  p.handler=p.offense==='iso_clutch'?p.ace:p.offense==='princeton'?4:
    p.offense==='five_out'?(p.weak<0?2:1):0;
  p.screenSlot=p.offense==='iso_clutch'?-1:p.offense==='princeton'?3:p.weak<0?3:4;
  p.cutSlot=p.offense==='princeton'?2:p.offense==='five_out'?(p.weak<0?1:2):p.handler;
  p.screenTarget=defense[p.cutSlot];
  p.carrier=p.outlet && p.outlet.slot<5?p.outlet.slot:0;
  if (!standing(attack[p.carrier])) p.carrier=attack.findIndex(standing);
  if (p.shooter.knockdownTicks+p.shooter.getUpTicks>=p.releaseAt-p.age-4 && !standing(p.shooter)) {
    p.shooter=attack[p.carrier];
    p.defender=defense[p.carrier];
  }
  p.setupAt=Math.floor(p.releaseAt*0.42);
  p.screenAt=Math.floor(p.releaseAt*0.63);
  p.readAt=Math.floor(p.releaseAt*0.81);
  for (let i=0;i<5;i++) {
    attack[i].defRole=null;
    defense[i].defRole='transition';
  }
  for (let i=0;i<10;i++) {
    const a=g.bodies[i];
    a.boxoutWins=0;
    a.hasBall=false;
    a.y=0;
    if (a.knockdownKind && standing(a)) clearKnockdown(a);
    if (!a.celebrateTicks && !a.staggerTicks && standing(a)) a.action='jog';
  }
  // A defender may still be recovering from a screen when his team steals
  // the ball. Wait for his feet to settle before launching the outlet.
  const readyAt=p.age+attack[p.carrier].staggerTicks+1;
  if (p.fast || p.quick) {
    // A break has only one pass. Delay it until the finisher can catch it.
    const start=Math.max(readyAt,p.age+p.shooter.knockdownTicks+p.shooter.getUpTicks+1,
      Math.min(19,Math.floor(p.releaseAt*0.4)));
    if (p.releaseAt>8 && start<=p.releaseAt-5) schedulePass(p,p.shooter.slot,start);
    else if (standing(p.shooter)) p.carrier=p.shooter.slot;
    else {
      p.shooter=attack[p.carrier];
      p.defender=defense[p.carrier];
    }
  } else {
    const five=p.offense==='five_out';
    const first=five && p.carrier!==0 && p.scheme!=='zone_23'?0:
      p.carrier!==1 && p.handler!==1?1:p.carrier!==2 && p.handler!==2?2:3;
    schedulePass(p,first,Math.max(readyAt,Math.min(19,Math.floor(p.releaseAt*0.16))));
    if (p.scheme==='zone_23' || (five && first!==0)) {
      const reverse=five?0:first!==2 && p.handler!==2?2:first!==1 && p.handler!==1?1:3;
      schedulePass(p,reverse,Math.floor(p.releaseAt*0.33));
    }
    schedulePass(p,p.handler,Math.floor(p.releaseAt*0.48));
    schedulePass(p,p.shooter.slot,Math.max(0,p.releaseAt-8));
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
  if (p.read || p.pass || p.fast || p.quick || p.age<p.readAt || p.age>p.releaseAt-5 || p.passCount>=4) return;
  const carrier=p.attack[p.carrier], contact=p.driveContact;
  let help=0;
  for (let i=0;i<5;i++) if (squareDistance(p.defense[i],carrier)<2.4**2) help++;
  const horns=p.offense==='horns_pnr', iso=p.offense==='iso_clutch';
  const weakCorner=horns?p.attack[p.weak<0?2:1]:null;
  const tagged=horns && p.scheme==='man_to_man' && carrier.slot===0 && p.age>p.readAt &&
    p.defense[weakCorner.slot].z*p.weak>-3 && p.attack[p.screenSlot].x*p.dir>6;
  // Read the low man stepping across the lane before the drive makes contact.
  const lowMan=iso?p.defense[p.ace===4?0:4]:null;
  const stunt=iso && !p.three && carrier.slot===p.ace && carrier.x*p.dir>=7 &&
    (lowMan.x-carrier.x)*p.dir>0 && lowMan.z*p.weak>-0.9 && squareDistance(lowMan,carrier)<3.2**2;
  // A post entry or a rub against the screener's man isn't a double team.
  if (!tagged && !stunt && (help<2 || carrier.action==='post_up' || contact?.attacker!==carrier)) return;
  p.read=true;
  if (!tagged && !stunt && contact.edge>12) return;
  let receiver=null, best=1.8**2;
  for (let i=0;i<5;i++) {
    const wing=p.attack[i];
    if (wing===carrier || !standing(wing) || wing.x*p.dir<7 || (tagged && wing!==weakCorner)) continue;
    if (iso) {
      const role=isoRole(p,i);
      if (role!==1 && role!==4) continue;
    } else if (Math.abs(wing.z)<5 || wing.x*p.dir<9.5) continue;
    const gap=squareDistance(wing,nearestDefender(wing,p.defense));
    if (gap>best) { receiver=wing; best=gap; }
  }
  if (!receiver) return;
  p.kickout=true;
  p.shooter=receiver;
  p.defender=nearestDefender(receiver,p.defense);
  const dump=iso && isoRole(p,receiver.slot)===4;
  const side=iso || tagged?-p.weak:receiver.z<0?-1:1;
  p.spot={x:(dump?11.6:iso?11.9:11.8)*p.dir,z:side*(dump?2.2:horns?6.75:6.8),zone:dump?'paint':'corner'};
  p.three=!dump;
  p.dunk=false;
  p.passes.length=p.passIndex;
  schedulePass(p,receiver.slot,Math.max(p.age,p.releaseAt-8));
}

function isoRole(p,i) {
  return i===p.ace?0:i===0?p.ace:i;
}

// Targets use attacking coordinates. A short look-ahead opens the lanes now,
// instead of aiming diagonally at the far baseline from the other end.
function offenseTarget(p,i) {
  const a=p.attack[i], stage=p.phaseIndex, s=p.weak, dir=p.dir;
  const iso=p.offense==='iso_clutch', role=iso?isoRole(p,i):i;
  const anchor=formations[p.offense][role];
  let x=anchor[0], z=iso?anchor[1]*s:anchor[1];
  if (stage===0 && !p.quick) {
    if (iso) {
      // The far corner and dunker run ahead of the opposite wing and
      // safety. Don't send four runners down two identical tracks.
      if (role===2 || role===3) {
        const lead=role===2?1:4;
        const runner=p.attack[lead===p.ace?0:lead];
        x=Math.min(x,Math.max(a.x*dir,runner.x*dir-3.6));
        z=-s*(role===2?4.7:p.scheme==='full_press'?3.2:2.4);
      } else if (role===4 && p.scheme!=='full_press') z=-s*3.2;
    } else {
      if (i===0) z=a.x*dir<=2?0.4*s:z;
      else if (i<3) z=z<0?-6.5:6.5;
      else if (i===3) z=(z<0?-1:1)*(a.x*dir<-2?1.8:3.2);
      else if (p.attack[0].x*dir<=2) {
        x=Math.max(a.x*dir,p.attack[0].x*dir-3.5);
        z=1.8;
      } else if (p.offense==='five_out' && a.x*dir<6.8) z=2.8;
    }
    if (p.fast && a===p.shooter) { x=p.spot.x*dir; z=p.spot.z; }
    x=Math.min(x,a.x*dir+(!iso && (i===1 || i===2)?1.5:3.5));
  } else if (p.fast || p.quick) {
    if (a===p.shooter) { x=p.spot.x*dir; z=p.spot.z; }
    else if (p.oreb && i<2) { x=crash[i][0]; z=crash[i][1]; }
    else if (i>=3) { x=10.5; z=i===3?-3:3; }
  } else if (iso && (role===3 || role===4) && x-a.x*dir>1.8) {
    // Take the outside shoulder of pressure before settling into the
    // weak-side safety and dunker spots. Don't drift back through the lane.
    z=-s*(role===4?3.4:2.9);
  } else if (stage===1 && (i===1 || i===2) && !iso && x-a.x*dir>2) {
    z=Math.sign(z)*6.85;
  } else if (stage===1 && p.offense==='five_out' && i>=3 && a.x*dir<6.8) {
    // Clear the inside shoulder of the wing before flaring to the corner.
    z=i===3?-3.4:3.4;
  } else if (stage>=2) {
    const screen=stage===2;
    if (p.offense==='horns_pnr') {
      if (i===p.screenSlot) {
        x=screen?5.8:11.3;
        z=s*(screen?1.15:0.6);
      } else if (i>=3) {
        x=screen?6.5:6.2;
        z=-s*(screen?3.8:4.2);
      } else if (i===0) {
        x=screen?6.4:8.8;
        z=s*(screen?2.2:2.4);
        if (!screen && a===p.shooter) { x=p.spot.x*dir; z=p.spot.z; }
      }
    } else if (p.offense==='five_out') {
      const corner=p.shooter.slot===p.cutSlot && p.spot.zone==='corner';
      if (i===0) {
        x=screen?8.4:corner?4.8:11.8;
        z=s*(screen?3.3:corner?2.2:6.8);
      } else if (i===p.screenSlot) {
        x=screen?9.3:7.4;
        z=s*(screen?6:5.8);
      } else if (i===p.cutSlot) {
        // Curl off the outside shoulder before filling the vacated top.
        const curl=screen && p.age<p.screenAt+3 && squareDistance(a,p.attack[p.screenSlot])<3.5**2;
        x=curl?8.6:corner?11.8:4.8;
        z=s*(curl?5.7:corner?6.8:2.2);
      } else if (i>=3 && a.x*dir<7.4) z=i===3?-2.8:2.8;
      if (!screen && a===p.shooter && p.spot.zone==='rim') {
        x=p.spot.x*dir;
        z=p.spot.z;
      }
    } else if (p.offense==='princeton') {
      if (i===3) { x=screen?8.8:11.4; z=screen?-2.8:-6.4; }
      if (i===2) {
        x=screen?10.6:p.three?6.6:11.5;
        z=screen?-1.6:p.three?-5.8:-0.9;
      }
      if (!screen && i===0) { x=4.8; z=3.8; }
      if (!screen && i===1) { x=11.2; z=6.5; }
    } else if (role===0) {
      x=screen?7.8:a===p.shooter?p.spot.x*dir:10.6;
      z=screen?s*3.1:a===p.shooter?p.spot.z:s*1.4;
    }
    if (!screen && p.kickout && a===p.shooter) { x=p.spot.x*dir; z=p.spot.z; }
  }
  if (iso && role!==0 && !p.fast && !p.quick && a.z*s>-2.2 && stage>=1) {
    // Clear the driving lane before continuing downcourt against pressure.
    x=Math.min(x,Math.max(3.8,a.x*dir+1.5));
    z=-s*Math.max(3.4,-s*z);
  }
  a.targetX=x;
  a.targetZ=z;
}

// Reuse the five bodies as the target buffer. Never move a protected target.
// If the landmarks already diverge, only bend the route around the teammate.
function spaceAttack(p) {
  const a=p.attack, screen=p.phaseIndex===2?p.screenSlot:-1;
  const ball=p.pass?p.pass.to:p.carrier, shooter=p.phaseIndex===3?p.shooter.slot:-1;
  for (let i=0;i<4;i++) {
    for (let j=i+1;j<5;j++) {
      if ((i===screen && j===p.cutSlot) || (j===screen && i===p.cutSlot)) continue;
      const fixedI=i===ball || i===screen || i===shooter;
      const fixedJ=j===ball || j===screen || j===shooter;
      if (fixedI && fixedJ) continue;
      const yieldI=fixedJ || (!fixedI && (j===p.cutSlot || (p.phaseIndex===3 && j===p.screenSlot)));
      const mover=yieldI?a[i]:a[j], other=yieldI?a[j]:a[i];
      const dx=mover.targetX-other.targetX, dz=mover.targetZ-other.targetZ;
      const gap2=dx*dx+dz*dz, dist2=squareDistance(mover,other);
      if (gap2>=3.5**2 && dist2>=3.5**2) continue;
      let x=mover.targetX, z=mover.targetZ;
      if (gap2<3.5**2 && p.offense==='horns_pnr' && mover.slot===p.screenSlot &&
          other.slot===0 && p.spot.zone==='rim') {
        // A guard turning the corner owns the near block. Keep the roller
        // moving downhill to the far dunker spot rather than backing up.
        z=other.targetZ-p.weak*Math.sqrt(3.5**2-dx*dx);
      } else if (gap2<3.5**2) {
        const k=3.5/Math.sqrt(gap2 || 1);
        x=other.targetX+dx*k;
        z=other.targetZ+(gap2?dz*k:(z<0?-3.5:3.5));
      } else {
        const rx=(mover.x-other.x)*p.dir, rz=mover.z-other.z;
        const vx=x-mover.x*p.dir, vz=z-mover.z;
        if (rx*vx+rz*vz>=0 && Math.abs(rz)>=Math.abs(dz)*0.8) continue;
        const side=Math.abs(dz)>1 && vx>0?Math.sign(dz):rz*vx<rx*vz?-1:1;
        const bend=1.5*(3.5-Math.sqrt(dist2))/Math.max(1,Math.sqrt(vx*vx+vz*vz));
        x-=side*vz*bend;
        z+=side*vx*bend;
      }
      mover.targetX=clamp(x,3.8,12.6);
      if (p.offense==='iso_clutch' && mover.slot!==p.ace) z=-p.weak*Math.max(2.2,-z*p.weak);
      mover.targetZ=clamp(z,-6.9,6.9);
    }
  }
}

function offenseStep(p,i) {
  const a=p.attack[i], dir=p.dir, stage=p.phaseIndex;
  const set=!p.fast && !p.quick;
  if (set && p.offense==='iso_clutch' && i!==p.ace) {
    // Recover the weak-side running lane first, even after a fall in the backcourt.
    if (a.z*p.weak>-2.2 && stage>=1) a.targetX=Math.min(a.targetX,a.x*dir+1.5);
    if (p.scheme==='full_press' && stage>=1) a.targetZ=-p.weak*Math.max(3.2,-p.weak*a.targetZ);
  }
  const x=a.targetX*dir, z=a.targetZ, dist2=(a.x-x)**2+(a.z-z)**2;
  let action='jog', pace=1;
  if (stage===0 || (stage===1 && !a.hasBall && dist2>9)) {
    action='sprint';
    pace=1.12;
  } else if (set && stage===2 && i===p.screenSlot && !a.hasBall && dist2<0.65**2) {
    action='set_screen';
    p.screenActive=true;
  } else if (set && p.offense==='princeton' && i===4) action='post_up';
  else if (dist2>9 || (stage===2 && p.offense==='princeton' && i===p.cutSlot)) {
    action='sprint';
    if (stage===3 && p.offense==='horns_pnr' && i===p.screenSlot) pace=1.12;
  } else if (dist2<0.08) action='idle_ready';
  if (a.hasBall) {
    if (action!=='post_up' && stage===2 && (p.offense==='iso_clutch' || p.age<p.screenAt+4)) {
      action='crossover';
      if (p.age===p.screenAt+2) a.ballHand=a.ballHand==='R'?'L':'R';
    } else if (action!=='post_up') {
      action='dribble_drive';
      if (stage!==0 && !p.screenHit && !p.fast) pace=0.9;
      if (Math.abs(z-a.z)>0.65) a.ballHand=(z-a.z)*dir>0?'R':'L';
    }
  } else if (p.pass?.from===i) action='pass';
  if (a===p.shooter && p.releaseAt-p.age<=2) {
    a.y=Math.sin(Math.PI*(p.age-p.releaseAt+2)/7)*(p.dunk?1.04:0.68);
    action=p.dunk?'dunk':'jump_shot';
    if (p.age===p.releaseAt) pace=0;
  }
  steerPlayer(a,x,z,action,pace);
  a.facing=stage===0 && !a.hasBall?Math.atan2(a.vx,a.vz):Math.atan2(dir*rim-a.x,-a.z);
}

function matchupSlot(p,i) {
  if (!p.switched) return i;
  return i===p.cutSlot?p.screenSlot:i===p.screenSlot?p.cutSlot:i;
}

// Pick once before anyone moves. In a box-and-one the chaser never abandons
// the star to close out on an unrelated catch.
function onBallSlot(p,ball) {
  if (p.scheme!=='zone_23' && p.scheme!=='box_one') return matchupSlot(p,ball.slot);
  if (p.scheme==='box_one' && ball.slot===p.lockSlot) return p.lockSlot;
  let nearest=-1, best=Infinity;
  for (let i=0;i<5;i++) {
    if (i===p.lockSlot) continue;
    const d2=squareDistance(ball,p.defense[i]);
    if (d2<=best) { nearest=i; best=d2; }
  }
  // Outside pickup range the closest zone player runs the closeout but
  // doesn't take the ball until he reaches the perimeter.
  if (p.phaseIndex===3 && ball===p.shooter) p.defender=p.defense[nearest];
  return best<=3.6**2?nearest:-1;
}

function defenseStep(p,i,ball,onBall) {
  const d=p.defense[i], dir=p.dir, stage=p.phaseIndex, slot=matchupSlot(p,i);
  const mark=p.attack[slot], bx=ball.x*dir, bz=ball.z;
  let mx=mark.x*dir, mz=mark.z;
  const locked=mark.id===p.analysis.lockedId, press=p.scheme==='full_press';
  const area=p.scheme==='zone_23' || (p.scheme==='box_one' && !locked);
  const base=area?(p.scheme==='zone_23'?zone[i]:box[i-(i>p.lockSlot?1:0)]):null;
  const guarding=i===onBall, ball2=squareDistance(d,ball);
  const drop=stage>=2 && p.offense==='horns_pnr' && !p.fast && !p.quick &&
    slot===p.screenSlot && !locked && (p.scheme==='man_to_man' || p.scheme==='box_one');
  const tag=stage===3 && p.offense==='horns_pnr' && p.scheme==='man_to_man' && slot===(p.weak<0?2:1);
  const jump=p.age-p.releaseAt, contest=d===p.defender && jump>=-2 && jump<=5;
  const close=stage===3 && ball===p.shooter && (guarding || (onBall<0 && d===p.defender));
  // Beat a trailing finisher to his lane rather than following him into
  // traffic at half court. Once level, guard his actual position.
  if (stage>=1 && !press && !guarding && !locked && !drop && mark.targetX>mx+1) {
    mx+=Math.min(3,mark.targetX-mx);
    mz=mix(mz,mark.targetZ,0.6);
  }
  let x,z,role;
  if (stage===0) {
    // Sprint to the goal side of the anticipated lane. Only the press picks
    // up in the backcourt, with the last big still protecting the basket.
    role='transition';
    if (press && i!==4) {
      x=mx+0.85;
      z=mix(mz,mark.targetZ,0.35);
    } else {
      const anchor=formations[p.offense][p.offense==='iso_clutch'?isoRole(p,i):i];
      x=base?base[0]:Math.max(6,anchor[0]+1);
      z=base?base[1]:anchor[1]*0.86;
      if (!base && p.offense==='iso_clutch') {
        const role=isoRole(p,i);
        z=p.weak*(role===4?1.7:role===3?-0.3:role===2?-3:role===1?-5.6:4.4);
      }
      x=Math.min(x,d.x*dir+(area && Math.abs(z)>2?2.5:6));
    }
  } else if (close || contest) {
    const a=p.shooter, dx=rim-a.x*dir;
    const cushion=p.three?(press || locked?0.96:1.46):0.78;
    const scale=cushion/Math.max(0.1,Math.sqrt(dx*dx+a.z*a.z));
    x=a.x*dir+dx*scale;
    z=a.z*(1-scale);
    role='on_ball';
    if (!contest && ball2>2.4**2) {
      if (locked) role='chaser';
      else if (area && !guarding) role='help_shell';
    }
  } else if (locked) {
    x=mx+0.72;
    z=mix(mz,bz,0.18);
    role=guarding && ball2<=2.7**2?'on_ball':'chaser';
  } else if (drop) {
    x=stage===2?Math.min(10,mx+2):Math.min(11.6,mx+0.9);
    z=mix(mz,0,stage===2?0.45:0.35);
    role='drop';
  } else if (guarding) {
    x=bx+(press?0.72:1.12);
    z=bz*(press?0.97:0.9);
    role='on_ball';
  } else if (area) {
    x=base[0]+clamp((bx-7)*0.12,-1.5,0.7);
    z=base[1]+bz*0.22;
    // When a low defender takes the ball, the guards fan back out rather
    // than triple-teaming the same pick at the nail.
    if (stage>=1 && p.offense==='horns_pnr' && base[0]<8 && (stage>=2 || p.scheme==='box_one')) {
      z=Math.sign(base[1])*4.8+bz*0.1;
    } else if (stage===1 && base[0]<8 && onBall>=2) {
      z=Math.sign(base[1])*4.3+bz*0.1;
    }
    role='help_shell';
  } else if (press) {
    if (i===4) {
      x=clamp(bx+3,9.8,11.8);
      z=bz*0.32;
    } else if (i===(onBall===0?1:0) && Math.abs(bz)>3.8) {
      x=bx-0.6;
      z=bz-Math.sign(bz)*1.1;
    } else {
      x=mix(mx,bx,0.24)+0.45;
      z=mix(mz,bz,0.31);
    }
    role=i===4?'help_shell':'deny';
  } else if (tag) {
    x=10.6;
    z=-p.weak*2.6;
    role='help_shell';
  } else if (stage===3 && p.offense==='iso_clutch' && isoRole(p,slot)===4) {
    x=mix(mx,bx+1,0.4);
    z=mix(mz,bz,0.48);
    role='help_shell';
  } else if ((mz*bz<0 && Math.abs(bz)>1.2) || squareDistance(mark,ball)>7**2) {
    x=clamp(mx+1.5,6.2,11.8);
    z=mz*0.52+clamp(bz*0.07,-0.4,0.4);
    role='help_shell';
  } else {
    x=clamp(mix(mx,bx,0.28)+1.05,4.4,12.1);
    z=mix(mz,bz,0.30);
    role='deny';
  }
  if (p.offense==='five_out' && stage===2 && !area && !locked && !guarding && !p.switched) {
    if (slot===p.screenSlot) {
      x=10.9;
      z=4.8*p.weak;
    } else if (slot===p.cutSlot) {
      x=mx+0.5;
      z=mz+0.7*p.weak;
    }
  }
  if (p.offense==='princeton' && (stage===2 || (press && stage===3)) && !area && !locked && !p.switched && !guarding) {
    // Top-lock the cutter. His screener's defender protects the short corner
    // instead of squeezing three defenders into the high-post entry.
    if (slot===p.cutSlot) {
      x=mx-0.45;
      z=mz-0.8;
    } else if (slot===p.screenSlot) {
      x=11.3;
      z=-4.6;
    }
  }
  if (stage===2 && p.screenSlot>=0 && !p.switched && !locked && !area) {
    const screener=p.attack[p.screenSlot];
    if (p.screenActive && d===p.screenTarget && !p.screenHit) {
      x=screener.x*dir-0.18;
      z=screener.z;
    } else if (p.scheme==='switch_all' && slot===p.screenSlot &&
        (screener.x*dir-screener.targetX)**2+(screener.z-screener.targetZ)**2<1.8**2) {
      x=screener.x*dir+0.45;
      z=screener.z;
    }
  }
  // Off-ball teammates fan out to cover gaps. The two defenders involved
  // in the screen keep their coverage while the rest protect the perimeter.
  const inPick=stage===2 && !area && (i===p.cutSlot || (i===p.screenSlot && p.scheme==='switch_all'));
  if (stage>0 && !guarding && !close && !contest && !locked && !drop && !inPick && !tag) {
    const clearance=area || press?3.8:3.5;
    let pushX=0, pushZ=0;
    for (let j=0;j<5;j++) {
      if (i===j) continue;
      const mate=p.defense[j];
      const dx=x-(mate.x+mate.vx*0.18)*dir, dz=z-(mate.z+mate.vz*0.18);
      const gap2=dx*dx+dz*dz;
      if (gap2>=clearance**2) continue;
      const k=clearance/Math.sqrt(Math.max(0.01,gap2))-1;
      pushX+=dx*k;
      pushZ+=dz*k;
    }
    x+=clamp(pushX,-1.8,1.8);
    z+=clamp(pushZ,-1.8,1.8);
    if (p.scheme==='box_one') {
      // Leave the middle to the face guard and the dropping big.
      const side=Math.sign(base[1]);
      z=side*Math.max(z*side,base[0]<8 && p.offense==='horns_pnr'?4.7:3.1);
      if (p.offense==='princeton' && base[0]<8) {
        // Guard the two slots outside the high-post entry.
        x=Math.min(x,5.2);
        z=side*Math.max(3.9,side*z);
      }
      if (p.offense==='five_out' && base[0]<8) {
        // Deny the return pass above the screen instead of trailing the cut.
        x=Math.min(x,6.2);
        z=side*Math.max(5.8,side*z);
      }
    }
  }
  x=clamp(x,-13.5,13.5)*dir;
  z=clamp(z,-7,7);
  const dist2=(d.x-x)**2+(d.z-z)**2, speed2=d.vx*d.vx+d.vz*d.vz;
  const recover=dist2>3**2 || speed2>3.5**2 || (guarding && ball2>2.7**2);
  const run=dist2>3**2 || p.fast || speed2>4.6**2?'sprint':'jog';
  let action, pace=1;
  if (stage===0 || (p.fast && !contest && !close && (dist2>3.2**2 || d.x*dir<bx-1))) {
    role='transition';
    action=run;
    if (stage===0) pace=1.12;
  } else if (contest) {
    d.y=Math.sin(Math.PI*(jump+2)/7)*0.68;
    action='closeout_contest';
    pace=0.75;
  } else if (close) {
    const far=ball2>2.4**2;
    action=far?'sprint':'closeout_contest';
    pace=far?1.06:0.78;
  } else if (recover) {
    action=run;
  } else if (role==='on_ball' || (!area && !locked && role!=='drop' && mark.action==='post_up' &&
    squareDistance(d,mark)<=2.4**2)) {
    action='defensive_slide';
    role='on_ball';
    pace=0.46;
  } else {
    action=dist2<0.25 && speed2<1.2**2?'idle_ready':dist2>2.8**2 && role==='deny'?'sprint':'jog';
  }
  d.defRole=role;
  steerPlayer(d,x,z,action,pace);
  d.facing=action==='sprint' || (action==='jog' && (recover || role==='transition'))?
    Math.atan2(d.vx,d.vz):Math.atan2(ball.x-d.x,ball.z-d.z);
}

function reboundStep(p,a,i,defense) {
  const dir=p.dir, jump=p.age-p.releaseAt;
  const lanes=defense?p.carom?.laneDefense:p.carom?.laneOffense;
  let x,z,boxout,pace=1;
  if (lanes) {
    const rank=lanes.indexOf(i);
    const spot=defense?ftOutlets[rank]:ftCrash[rank];
    x=spot?spot[0]*dir:a.x;
    z=spot?spot[1]:a.z;
    boxout=rank>=0 && rank<(defense?3:2);
  } else {
    const spot=defense?outlets[i]:crash[i];
    x=spot[0]*dir;
    z=spot[1];
    boxout=defense?i>=2:i>=3;
    // When a guard contests at the rim, the low wings of a 2–3 zone
    // seal their own blocks instead of crossing through the landing area.
    if (defense && (i===2 || i===3) && p.scheme==='zone_23' && p.spot.zone==='rim' && p.defender.slot<2) z=-z;
    // A guard caught on the wrong block exits along the near sideline first.
    if (defense && i<2 && a.x*dir>10 && a.z*z<0 && Math.abs(a.z)<3.8) z=-z;
    if (!defense && i===2) {
      boxout=a!==p.shooter && a.x*dir>8.5;
      if (!boxout) { x=7.2*dir; z=a.z<0?-5.6:5.6; }
    }
  }
  if (defense) a.defRole=boxout?'help_shell':'deny';
  let action;
  if (jump<=5 && a===(defense?p.defender:p.shooter)) {
    if (defense) a.defRole='on_ball';
    a.y=Math.sin(Math.PI*(jump+2)/7)*(defense || !p.dunk?0.68:1.04);
    action=defense?'closeout_contest':p.dunk?'dunk':'jump_shot';
    x=a.x;
    z=a.z;
    pace=defense?0.75:0;
  } else {
    if (p.carom && a===p.rebounder) {
      x=p.carom.x;
      z=p.carom.z;
      a.y=0.76*Math.sin(Math.PI*(p.age-p.caromAt)/p.carom.ticks);
      boxout=true;
    }
    const dist2=(a.x-x)**2+(a.z-z)**2;
    action=boxout && dist2<=2.6**2?'rebound_boxout':dist2<0.25?'idle_ready':
      dist2>9 && (!defense || boxout)?'sprint':'jog';
  }
  steerPlayer(a,x,z,action,pace);
  a.facing=Math.atan2(dir*rim-a.x,-a.z);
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

const ftDefense = [[11.15,-2.55],[11.15,2.55],[9.05,2.55],[5.2,-2.2],[5.2,2.2]];
const ftOffense = [[10.10,-2.55],[10.10,2.55],[4.5,-0.8],[4.5,0.8]];
const tallestFirst = (a,b) => b.heightCm-a.heightCm || b.slot-a.slot;

function placeAtLine(a,dir,x,z,action,role) {
  a.x=dir*x;
  a.z=z;
  a.facing=Math.atan2(dir*rim-a.x,-z);
  a.y=a.vx=a.vz=a.ax=a.az=0;
  a.action=action;
  a.defRole=role;
  a.hasBall=false;
}

export function layoutFreeThrow(g, lineupChanged=false) {
  const p=g.play, ft=p.freeThrow, {dir,shooter,tick}=ft;
  p.phaseIndex=6;
  p.phase='free_throw';
  if (ft.stage==='result') {
    ft.resultProgress=coord(clamp(ft.resultTick/(FT_RESULT_TICKS-1),0,1));
  } else {
    ft.stage=tick<FT_PREP_TICKS?'prep':tick===FT_PREP_TICKS?'release':'flight';
  }
  const prep=ft.stage==='prep';
  placeAtLine(shooter,dir,8.2,0,prep?'free_throw_prep':'free_throw_shot',null);
  shooter.hasBall=prep;
  if (ft.stage==='release' || ft.stage==='flight') {
    shooter.y=0.08*Math.sin(Math.PI*(tick-FT_PREP_TICKS+1)/(FT_FLIGHT_TICKS+1));
  }
  // Non-shooters stay on their marks until a substitution changes the lineup.
  if (!ft.laneDefense || lineupChanged) {
    ft.laneDefense=p.defense.toSorted(tallestFirst);
    ft.laneOffense=p.attack.filter(a=>a!==shooter).sort(tallestFirst);
    for (let i=0;i<5;i++) {
      const [x,z]=ftDefense[i];
      placeAtLine(ft.laneDefense[i],dir,x,z,i<3?'rebound_boxout':'idle_ready',i<3?'help_shell':'deny');
    }
    for (let i=0;i<4;i++) {
      const [x,z]=ftOffense[i];
      placeAtLine(ft.laneOffense[i],dir,x,z,i<2?'rebound_boxout':'idle_ready',null);
    }
  }
}

function dribble(b,a,dir,tick) {
  const progress=(tick%6)/6, hand=a.ballHand==='R'?1:-1;
  const x=a.x+0.22*dir, z=a.z+hand*0.37*dir;
  flight(b,'dribble',x,0.18+Math.abs(Math.cos(progress*Math.PI))*1.06,z,x,1.24,z,0,0);
  b.carrierId=a.id;
  b.progress=progress;
}

// Keep the completed shot's origin and rim target throughout the follow-through.
function freeThrowResult(b,ft,hx) {
  const r=ft.resultProgress;
  if (ft.lastResult==='made') {
    b.x=hx;
    b.z=0;
    if (r<=0.25) b.y=mix(rimHeight,2.45,r/0.25);
    else if (r<=0.70) {
      const u=(r-0.25)/0.45;
      b.y=mix(2.45,0.24,u*u);
    } else {
      const u=(r-0.70)/0.30;
      b.y=0.24+0.41*Math.sin(u*Math.PI*0.85);
      b.x=hx-ft.dir*0.12*u;
    }
  } else {
    b.x=mix(hx,ft.dir*10.8,r);
    b.z=mix(0,ft.missSide*0.95,r);
    if (r<=0.30) {
      const u=r/0.30;
      b.y=3.08+0.47*Math.sin(u*Math.PI*0.5);
    } else {
      const u=(r-0.30)/0.70;
      b.y=mix(3.55,0.24,u*u);
    }
  }
}

export function updateBall(g) {
  const p=g.play, b=g.ball, hx=p.dir*rim, a=p.attack[p.carrier];
  if (p.freeThrow) {
    const {stage,shooter,tick}=p.freeThrow;
    if (stage==='prep') dribble(b,shooter,p.dir,tick);
    else {
      const progress=stage==='result'?1:clamp((tick-FT_PREP_TICKS)/FT_FLIGHT_TICKS,0,1);
      flight(b,'shot',shooter.x,2.35,shooter.z,hx,rimHeight,0,progress,1.75);
      if (stage==='result') freeThrowResult(b,p.freeThrow,hx);
    }
  } else if (p.pendingFreeThrow) {
    // Hold the dead ball at the rim while the whistle and recovery play out.
    flight(b,'shot',p.spot.x,2.35,p.spot.z,hx,rimHeight,0,1,1.72);
  } else if (p.carom) {
    const {fromY,x,y,z,ticks,arc}=p.carom;
    flight(b,'rebound',hx,fromY,0,x,y,z,(p.age-p.caromAt)/ticks,arc);
  } else if (p.released) {
    flight(b,'shot',p.spot.x,p.dunk?3.19:2.35,p.spot.z,hx,rimHeight,0,
      (p.age-p.releaseAt)/p.flightTime,p.dunk?0.26:p.three?2.65:1.72);
  } else if (p.pass) {
    const pass=p.pass, to=p.attack[pass.to];
    flight(b,'pass',pass.x,1.35,pass.z,to.x,1.5,to.z,(p.age-pass.start)/(pass.end-pass.start),0.32);
  } else if (p.inbound && p.age<3) {
    flight(b,'inbound',-p.dir*13.4,1.55,0,a.x,1.25,a.z,p.age/3,0.42);
  } else dribble(b,a,p.dir,p.age);
}

export function animateCourt(g) {
  const p=g.play;
  g.physicsTick++;
  while (g.contactExpiry.length && g.contactExpiry[0]<=g.physicsTick) {
    g.contactExpiry.shift();
    g.contacts.shift();
  }
  if (p.freeThrow || p.pendingFreeThrow) {
    if (p.freeThrow) layoutFreeThrow(g);
    else {
      p.phase='finish';
      p.phaseIndex=4;
      for (const a of g.bodies) {
        a.hasBall=false;
        a.y=0;
        steerPlayer(a,a.x,a.z,'idle_ready',0.35);
      }
      resolveCollisions(g.bodies);
    }
    updateBall(g);
    return;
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
    a.defRole=null;
    a.y=0;
    a.hasBall=i===carrier;
    p.defense[i].y=0;
    if (p.released) {
      reboundStep(p,a,i,false);
      reboundStep(p,p.defense[i],i,true);
    } else offenseTarget(p,i);
  }
  if (!p.released) {
    if (p.phaseIndex>=1 && !p.fast && !p.quick) spaceAttack(p);
    for (let i=0;i<5;i++) offenseStep(p,i);
    if (p.screenActive && p.scheme==='switch_all' && p.age>=p.screenAt+3) p.switched=true;
    const ball=p.attack[p.pass?p.pass.to:p.carrier];
    const onBall=p.phaseIndex===0?-1:onBallSlot(p,ball);
    if (p.phaseIndex===3 && ball===p.shooter && onBall>=0) p.defender=p.defense[onBall];
    for (let i=0;i<5;i++) defenseStep(p,i,ball,onBall);
  }
  resolveCollisions(g.bodies,g);
  updateBall(g);
}

export function playContext(p,g) {
  const ft=p.freeThrow, dead=ft || p.pendingFreeThrow;
  const screen=!dead && p.screenActive?p.attack[p.screenSlot]:null;
  const pass=dead?null:p.pass, receiver=pass?p.attack[pass.to]:null;
  const stepLabel=ft?.stage==='result'?(ft.lastResult==='made'?'罚球命中':'罚球偏出')
    :ft?(ft.stage==='prep'?'罚球准备':'罚球出手'):dead?'犯规吹罚':p.carom?'篮下卡位 · 拼抢篮板':p.released?(p.dunk?'起跳暴扣':'出手 · 争抢落点')
    :p.kickout?'遭遇夹击 · 分到底角':p.oreb?'前场板 · 二次进攻':p.fast?'抢先快攻'
    :p.scheme==='zone_23' && p.passIndex===2 && p.pass?'横传转移 · 调动联防':labels[p.offense][p.phaseIndex];
  return {phase:p.phase,stepLabel,offensePlay:p.offense,defenseScheme:p.scheme,passCount:p.passCount,
    foulCall:g.activeFoulCall && g.physicsTick<g.foulCallUntilTick?{...g.activeFoulCall}:null,
    freeThrow:ft?{shooterId:ft.shooter.id,shooterName:ft.shooter.nameCn,side:ft.side,dir:ft.dir,
      attemptIndex:ft.attemptIndex,totalAttempts:ft.totalAttempts,madeSoFar:ft.madeSoFar,stage:ft.stage,
      lastResult:ft.lastResult,resultProgress:ft.resultProgress,attemptResults:ft.attemptResults.slice()}:null,
    screenActive:screen?{screenerId:screen.id,screenerName:screen.nameCn,x:coord(screen.x),z:coord(screen.z),
      targetId:p.screenTarget.id,hit:p.screenHit}:null,
    passLane:pass?{fromId:p.attack[pass.from].id,toId:receiver.id,fromX:coord(pass.x),fromZ:coord(pass.z),
      toX:coord(receiver.x),toZ:coord(receiver.z),active:true}:null};
}
