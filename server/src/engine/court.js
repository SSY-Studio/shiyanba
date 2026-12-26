import { COURT_SIM } from '../../../shared/basketball-constants.js';
import { clamp } from './tacticsMath.js';
import { other } from './report.js';

const { hoopOffsetFromCenter: rim,rimHeight,halfLength,halfWidth } = COURT_SIM;
const limitX = halfLength-0.5, limitZ = halfWidth-0.5;
const formations = {
  horns_pnr:[[4.5,0],[12.6,-6.8],[12.6,6.8],[8.2,-2.5],[8.2,2.5]],
  five_out:[[4.6,0],[6.8,-5.4],[6.8,5.4],[12.5,-6.85],[12.5,6.85]],
  princeton:[[6.4,-4.8],[6.4,4.8],[12,-6.5],[12,6.5],[7.6,0]],
  iso_clutch:[[6.8,3.4],[12.6,-6.8],[7.2,-5.8],[4.2,-3.5],[12.2,6.8]],
};
const zone = [[7,-2.2],[7,2.2],[11,-4.4],[11,4.4],[11.2,0]];
const mix = (a,b,t) => a+(b-a)*t;
const smooth = t => t*t*(3-2*t);
const unit = n => clamp(n,0,1);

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

// Each cut has two continuous legs. Interpolate from the actual previous locations,
// so changing possession or substituting never teleports players across the floor.
export function planMovement(g) {
  const p = g.play, attack = g.lineups[g.possession], defense = g.lineups[other(g.possession)];
  const scheme = g.activeTactics[other(g.possession)].defenseScheme;
  const shape = formations[p.offense];
  const paths = [];
  function path(player,x,z,endX,endZ,action) {
    paths.push({ player, x0:player.x,z0:player.z,x:p.dir*x,z,ex:p.dir*endX,ez:endZ,action });
  }
  for (const a of attack) {
    let [x,z] = shape[a.slot];
    let ex=x, ez=z, action='cut';
    if (p.offense==='horns_pnr' && a.slot>=3) {
      x=6.3; z=a.slot===3?-1.55:1.55;
      ex=a.slot===4?11.4:8.5; ez=z*1.3; action='screen';
    } else if (p.offense==='princeton' && [2,3].includes(a.slot)) {
      ex=11.6; ez=z*0.17;
    } else if (p.offense==='iso_clutch' && a.slot===0 && a!==p.shooter) {
      ex=4.1; ez=-1.2;
    }
    if (a===p.shooter) { ex=p.dir*p.spot.x; ez=p.spot.z; action='drive'; }
    path(a,x,z,ex,ez,action);
  }
  for (const d of defense) {
    const idx = scheme==='switch_all'?4-d.slot:d.slot;
    const mark = paths[idx];
    let x=mark.x*p.dir+1, z=mark.z*0.9, ex=mark.ex*p.dir+0.8, ez=mark.ez*0.86;
    if (scheme==='zone_23' || (scheme==='box_one' && mark.player.id!==p.analysis.lockedId)) {
      [x,z]=zone[d.slot]; ex=mix(x,p.spot.x*p.dir,0.23); ez=mix(z,p.spot.z,0.23);
    } else if (scheme==='full_press' && d.slot<2) {
      x=1.6; z=d.slot?-1:1;
    } else if (scheme==='box_one') {
      x-=0.55; z=mark.z;
    }
    if (d===p.defender) { ex=p.spot.x*p.dir+0.72; ez=p.spot.z*0.92+0.25; }
    path(d,x,z,ex,ez,'defend');
  }
  p.paths=paths;
  if (p.outlet) p.outlet={id:p.outlet.id,x:p.outlet.x,z:p.outlet.z,y:1.65};
}

function flight(state,from,to,t,arcHeight) {
  return { state,carrierId:null,x:mix(from.x,to.x,t),z:mix(from.z,to.z,t),
    y:mix(from.y,to.y,t)+4*arcHeight*t*(1-t),fromX:from.x,fromZ:from.z,targetX:to.x,targetZ:to.z,
    arcHeight,progress:t };
}

function position(path,t) {
  const start = t<=0.68, k = smooth(start ? t/0.68 : (t-0.68)/0.32);
  return { x:clamp(start?mix(path.x0,path.x,k):mix(path.x,path.ex,k),-limitX,limitX),
    z:clamp(start?mix(path.z0,path.z,k):mix(path.z,path.ez,k),-limitZ,limitZ) };
}

export function animateCourt(g,steps) {
  const p=g.play, age=p.age;
  const t=unit(age/p.releaseAt), shot=unit((age-p.releaseAt)/p.flightTime);
  const bounce=unit((age-p.releaseAt-p.flightTime)/4);
  const passing = p.passer!==p.shooter && age>=p.passAt && age<p.passAt+4 && !p.quick;
  const carrier = age>=p.releaseAt && p.released || passing ? null
    : age>=p.passAt+4 || p.quick ? p.shooter : p.passer;
  const hoop={x:p.dir*rim,y:rimHeight,z:0};
  for (const path of p.paths) {
    const a=path.player, target=position(path,t);
    if (p.carom && a===p.rebounder) {
      target.x=mix(target.x,p.carom.x,smooth(bounce));
      target.z=mix(target.z,p.carom.z,smooth(bounce));
    }
    a.vx=(target.x-a.x)*10/steps; a.vz=(target.z-a.z)*10/steps;
    a.x=target.x; a.z=target.z;
    a.facing = Math.abs(a.vx)+Math.abs(a.vz)>0.08 ? Math.atan2(a.vx,a.vz)
      : Math.atan2((a.side===g.possession?hoop.x:p.spot.x)-a.x,(a.side===g.possession?0:p.spot.z)-a.z);
    a.y=0; a.hasBall=a===carrier; a.action=a.hasBall?'dribble':path.action;
    if ((a===p.shooter || a===p.defender) && age>=p.releaseAt-2 && age<=p.releaseAt+5) {
      a.y=Math.sin(Math.PI*(age-p.releaseAt+2)/7)*(a===p.shooter && p.dunk?1.04:0.68);
      a.action=a===p.defender?'block':p.dunk?'dunk':'shoot';
    }
    if (p.carom && a===p.rebounder) {
      a.y=0.76*Math.sin(bounce*Math.PI);
      a.action='rebound';
    }
  }
  if (p.carom) g.ball=flight('rebound',hoop,p.carom,bounce,0.65);
  else if (p.released) g.ball=flight('shot',{ ...p.spot,y:p.dunk?3.19:2.35 },hoop,shot,p.dunk?0.26:p.three?2.65:1.72);
  else if (passing) {
    const from=position(p.paths[p.passer.slot],p.passAt/p.releaseAt);
    const to=position(p.paths[p.shooter.slot],unit((p.passAt+4)/p.releaseAt));
    g.ball=flight('pass',{...from,y:1.35},{...to,y:1.5},(age-p.passAt)/4,0.32);
  } else if (p.outlet && p.outlet.id!==carrier.id && age<3 && p.releaseAt>=4) {
    const to=position(p.paths[carrier.slot],3/p.releaseAt);
    g.ball=flight('pass',p.outlet,{ ...to,y:1.25 },age/3,0.4);
    carrier.hasBall=false;
  } else if (p.inbound && age<3) {
    const to=position(p.paths[carrier.slot],unit(3/p.releaseAt));
    g.ball=flight('inbound',{ x:-p.dir*13.4,z:0,y:1.55 },{...to,y:1.25},age/3,0.42);
    carrier.hasBall=false;
  } else {
    const progress=(age%4)/4;
    g.ball={ state:'dribble',carrierId:carrier.id,x:carrier.x,y:0.18+Math.abs(Math.cos(progress*Math.PI))*1.06,
      z:carrier.z,fromX:carrier.x,fromZ:carrier.z,targetX:carrier.x,targetZ:carrier.z,arcHeight:0,progress };
  }
}
