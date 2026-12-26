import { randomUUID, randomInt } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { COURT_SIM, LNSY_VENUES, OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, INTENSITY_LEVELS, MATCH_RULES as rules }
  from '../../../shared/basketball-constants.js';
import { WS_SERVER_EVENTS as events, WS_CLIENT_COMMANDS as commands } from '../../../shared/protocol.js';
import { team, roster, teamInfo, tactics, meta, fail, decode } from '../db/store.js';
import { getFatigueMultiplier, getFoulTroubleMultiplier, analyze, clamp, validateTactics } from './tacticsMath.js';
import { blankStats, teamStats, buildReport, saveResult, sides, other } from './report.js';
import { shotLocation, planMovement, animateCourt } from './court.js';

const pair = fn => ({home:fn('home'),away:fn('away')});
const sign = side => side==='home'?1:-1;
const speeds = [0,1,2,4];
const round = v => Math.round(v*10)/10;
const boost = (p,n) => { p.energy=Math.min(100,p.energy+n); };
const recover = (p,n) => { p.stamina=Math.min(100,p.stamina+n); };

export function seededRandom(seed) {
  let n=seed>>>0;
  return () => {
    n=(Math.imul(1664525,n)+1013904223)>>>0;
    return n/4294967296;
  };
}

function choose(players,weight,rand) {
  const weights = players.map(weight);
  let n = rand()*weights.reduce((a,b)=>a+b,0);
  return players.find((_,i)=>(n-=weights[i])<=0) ?? players.at(-1);
}

function publicPlayer(p) {
  const { id,side,teamId,nameCn,nameEn,jersey,pos,slot,ovr,x,y,z,vx,vz,facing,action,hasBall,
    fouledOut,mood,energy,pts,reb,oreb,dreb,ast,stl,blk,tov,pf,fgm,fga,tpm,tpa,ftm,fta,art,trait }=p;
  return { id,side,teamId,nameCn,nameEn,jersey,num:jersey,jerseyNum:jersey,pos,slot,ovr,x,y,z,vx,vz,facing,action,hasBall,
    stamina:round(p.stamina),fouls:pf,fouledOut,mood,energy,skillEnergy:energy,pts,reb,oreb,dreb,ast,stl,blk,tov,pf,
    fgm,fga,tpm,tpa,ftm,fta,art,trait,min:round(p.min) };
}

function gameRoster(db,club,side) {
  const players=roster(db,club.id);
  const [ace,second]=players.slice(0,5).sort((a,b)=>b.ovr-a.ovr);
  return players.map((p,i) => ({
    ...p,...blankStats(),side,slot:i,x:-sign(side)*(2+i%5),y:0,z:((i%5)-2)*2.45,
    vx:0,vz:0,facing:sign(side)*Math.PI/2,action:'idle',hasBall:false,stamina:100-p.fatigue,
    fouledOut:false,mood:'normal',energy:p===ace?100:p===second && p.ovr>=90?80:45,misses:0,hot:0,
  }));
}

export class MatchEngine extends EventEmitter {
  constructor({db,homeTeam,awayTeam,fixture=null,venueId,plateMode,speed=1,seed=randomInt(2**32),autoCoach=false}) {
    super();
    validateTactics({venueId,plateMode});
    if (!speeds.includes(speed)) fail('比赛速度只能为 0、1、2 或 4');
    this.db=db;
    this.matchId='match_'+randomUUID();
    this.fixture=fixture;
    this.gameLabel=fixture?.gameLabel ?? `G${48+meta(db).day}`;
    this.day=fixture?.day ?? meta(db).day;
    this.venueId=venueId ?? fixture?.venueId ?? homeTeam.venueId;
    this.plateMode=plateMode ?? homeTeam.plateMode ?? LNSY_VENUES[this.venueId].defaultPlate;
    this.rand=seededRandom(seed);
    this.teams={home:homeTeam,away:awayTeam};
    this.players=pair(side=>gameRoster(db,this.teams[side],side));
    this.lineups=pair(side=>this.players[side].slice(0,5));
    this.benches=pair(side=>this.players[side].slice(5));
    this.activeTactics=pair(side=>{
      const {offensePlay,defenseScheme,intensity}=tactics(this.teams[side]);
      return {offensePlay,defenseScheme,intensity};
    });
    this.status='live';
    this.speed=speed;
    this.quarter=1;
    this.remaining=rules.quarterSeconds*10;
    this.score=pair(()=>0);
    this.quarterScores=pair(()=>[0]);
    this.teamFouls=pair(()=>0);
    this.timeouts=pair(()=>rules.timeoutsPerHalf);
    this.momentum=0;
    this.run=0;
    this.autoCoach=autoCoach;
    this.shots=[];
    this.timeline=[];
    this.recentLogs=[];
    this.activeDare=null;
    this.dareCount=0;
    this.elapsed=0;
    this.pauseTicks=0;
    this.completed=false;
    this.disposed=false;
    this.setMaxListeners(0);
    this.begin('home');
  }

  get clock() { return this.remaining/10; }
  get shotClock() { return round(Math.max(0,this.shotTicks)/100); }

  context(side) {
    return { team:this.teams[side],lineup:this.lineups[side],tactics:this.activeTactics[side] };
  }

  matchup(side) {
    return analyze(this.context(side),this.context(other(side)),this.quarter,sign(side)*this.momentum);
  }

  snapshot() {
    return {
      matchId:this.matchId,gameLabel:this.gameLabel,status:this.status,clock:this.clock,quarter:this.quarter,
      shotClock:this.shotClock,speed:this.speed,score:{...this.score},quarterScores:pair(s=>[...this.quarterScores[s]]),
      possession:this.possession,ball:{...this.ball},players:sides.flatMap(s=>this.lineups[s].map(publicPlayer)),
      homeBench:this.benches.home.map(publicPlayer),awayBench:this.benches.away.map(publicPlayer),
      homeTeam:teamInfo(this.teams.home),awayTeam:teamInfo(this.teams.away),
      homeColor:this.teams.home.primaryColor,awayColor:this.teams.away.primaryColor,
      homeStats:teamStats(this.players.home),awayStats:teamStats(this.players.away),
      teamFouls:{...this.teamFouls},timeouts:{...this.timeouts},momentum:round(this.momentum),
      activeTactics:pair(s=>({...this.activeTactics[s]})),tacticalMatchup:this.matchup(this.possession),
      activeDare:this.activeDare?{...this.activeDare}:null,recentLogs:[...this.recentLogs],
      venueId:this.venueId,plateMode:this.plateMode,
    };
  }

  log(category,side,headline,detail,player,popText) {
    const id=`log_${this.timeline.length+1}`;
    const event={ id,category,side,headline,detail };
    if (player) {
      event.playerId=player.id;
      event.worldPos=[player.x,player.y+2.25,player.z];
      if (popText) {
        event.popText=popText;
        event.popColor=this.teams[side].secondaryColor;
        event.speech={playerId:player.id,text:popText};
      }
    }
    this.timeline.push({...event,quarter:this.quarter,clock:this.clock,score:{...this.score}});
    this.recentLogs.push(headline);
    if (this.recentLogs.length>6) this.recentLogs.shift();
    this.emit(events.CALLOUT,event);
  }

  begin(side,{oreb=false,fast=false,inbound=false,retained=false,outlet=null}={}) {
    this.possession=side;
    this.shotTicks=oreb?rules.offensiveReboundShotClock*100:retained?
      Math.max(this.shotTicks,rules.offensiveReboundShotClock*100):rules.shotClockSeconds*100;
    const attack=this.lineups[side], defense=this.lineups[other(side)], rand=this.rand;
    const analysis=this.matchup(side), offense=this.activeTactics[side].offensePlay;
    const dir=sign(side),spot=shotLocation(rand,dir,analysis);
    const three=['corner','three'].includes(spot.zone);
    const ace=attack.reduce((a,b)=>a.ovr>=b.ovr?a:b);
    const shooter=choose(attack,a=>{
      const skill=three?a.ratings.sht:a.ratings.fin;
      return Math.exp((skill+a.ovr-165)/22)*(a.hot?5:1)*(a.id===analysis.lockedId?0.65:1)
        *(a.id===analysis.mismatchTargetId?1.22:1)*(offense==='iso_clutch' && a===ace?3.4:1);
    },rand);
    const scheme=this.activeTactics[other(side)].defenseScheme;
    const defender=defense[scheme==='switch_all'?4-shooter.slot:shooter.slot];
    const passer=offense==='princeton'?attack[4]:attack[0];
    const quick=oreb || this.remaining<14;
    const tempo=clamp((analysis.pace/96)**0.65,0.81,1.23);
    const duration=(oreb?10:fast?23:33)+(rand()-0.5)*(oreb?5:12);
    const stall=rand()<0.008 && !quick;
    const releaseAt=Math.max(1,Math.min(this.remaining-1,stall?115:Math.round(duration/tempo)));
    const roll=rand();
    const turnover=!quick && !stall && roll<analysis.turnoverRate;
    const reach=!quick && !stall && !turnover && roll<analysis.turnoverRate+analysis.foulRate*0.32;
    const whistleAt=turnover || reach?Math.max(1,Math.floor(releaseAt*0.62)):releaseAt;
    const dunk=spot.zone==='rim' && shooter.ratings.ath>=80 && rand()<0.32;
    this.play={age:0,analysis,offense,dir,spot,three,shooter,defender,passer,inbound,fast,quick,dunk,outlet,
      passAt:Math.max(0,Math.floor(releaseAt*0.59)),releaseAt,flightTime:dunk?4:three?9:7,
      next:whistleAt,turnover,reach,steal:turnover && roll<analysis.stealRate,released:false};
    planMovement(this);
    animateCourt(this,1);
  }

  condition(steps) {
    const seconds=steps/10;
    this.elapsed+=steps;
    for (const side of sides) {
      const {intensity,defenseScheme}=this.activeTactics[side];
      const load=0.24*INTENSITY_LEVELS[intensity-1].drainMod*
        (side===this.possession?1:DEFENSIVE_SCHEMES[defenseScheme].staminaDrain);
      for (const p of this.lineups[side]) {
        // Minutes are scaled to a 48-minute NBA box score.
        p.min+=seconds/15;
        const role=p===this.play.shooter || p===this.play.defender?1.12:0.94;
        p.stamina=Math.max(0,p.stamina-seconds*load*(1.18-0.0035*p.ratings.ath)*role);
        if (p.stamina<35) p.mood='gloomy';
      }
      for (const p of this.benches[side]) recover(p,seconds*2.1);
    }
  }

  points(player,n) {
    const side=player.side;
    this.score[side]+=n;
    this.quarterScores[side][this.quarter-1]+=n;
    player.pts+=n;
    this.run=side==='home'?Math.max(0,this.run)+n:Math.min(0,this.run)-n;
    this.momentum=clamp(this.momentum*0.89+sign(side)*n*4,-100,100);
    boost(player,12);
  }

  foul(defender) {
    defender.pf++;
    defender.mood='angry';
    this.teamFouls[defender.side]++;
    if (defender.pf>=rules.foulOutLimit) {
      defender.fouledOut=true;
      // A coach may have replaced the contesting defender while the shot was airborne.
      if (defender.slot<5) this.rotate(defender.side,defender,true);
      else this.log('foul',defender.side,`${defender.nameCn}六犯离场！`,'该球员本场无法再登场。',defender);
    }
  }

  freeThrows(player,count,andOne=false) {
    const pct=clamp(0.56+0.0038*player.ratings.sht-(1-getFatigueMultiplier(player.stamina))*0.08
      -(this.quarter>=4 && this.clock<20?0.035:0),0.45,0.96);
    let makes=0;
    for (let i=0;i<count;i++) {
      player.fta++;
      if (this.rand()<pct) { player.ftm++; makes++; }
    }
    if (makes) this.points(player,makes);
    this.log('foul',player.side,`${player.nameCn}${andOne?'打成加罚':'走上罚球线'}`,
      `${count} 罚 ${makes} 中`,player,andOne?'AND 1!':`${makes}/${count}`);
  }

  release() {
    const p=this.play, side=this.possession, opp=other(side);
    if (this.shotTicks<=0 || p.turnover) {
      const handler=p.passer;
      handler.tov++;
      if (p.steal) {
        p.defender.stl++;
        boost(p.defender,10);
        p.defender.mood='happy';
        this.log('steal',opp,`${p.defender.nameCn}抢断！`,`截下${handler.nameCn}的传球，反击启动。`,p.defender,'断!!');
      } else this.log('turnover',side,this.shotTicks<=0?'24 秒进攻违例':`${handler.nameCn}传球出界`,'攻守交换。',handler);
      this.nextPossession(opp,{fast:p.steal,inbound:!p.steal,outlet:p.steal?p.defender:null});
      return;
    }
    if (p.reach) {
      this.foul(p.defender);
      if (this.teamFouls[opp]>=rules.teamBonusFouls) {
        this.freeThrows(p.passer,2);
        this.nextPossession(opp,{inbound:true});
      } else {
        this.log('foul',opp,`${p.defender.nameCn}防守犯规`,'边线发球，进攻方保留球权。',p.defender);
        this.nextPossession(side,{retained:true});
      }
      return;
    }
    p.released=true;
    p.releaseClock=this.clock;
    p.next=p.age+p.flightTime;
    animateCourt(this,1);
  }

  resolveShot() {
    const p=this.play, side=this.possession, opp=other(side), a=p.shooter, d=p.defender;
    const {x,z,zone}=p.spot, {analysis:m,three}=p;
    const scheme=DEFENSIVE_SCHEMES[this.activeTactics[opp].defenseScheme];
    const trouble=getFoulTroubleMultiplier(d.pf,this.quarter,this.activeTactics[opp].intensity);
    const close=zone==='rim' || zone==='paint';
    const skill=(close?a.ratings.fin:a.ratings.sht)*getFatigueMultiplier(a.stamina);
    const defense=d.ratings.def*getFatigueMultiplier(d.stamina)*trouble.defMod;
    const foul=this.rand()<m.foulRate*(three?0.32:close?1.04:0.6)*trouble.foulMod*(d.mood==='angry'?1.05:1);
    const blocked=!foul && this.rand()<(close?0.082:0.022)*(defense/85)*(1-m.spacingScore*0.0022);
    const base={corner:0.386,three:0.354,rim:0.669,paint:0.453,mid:0.425}[zone];
    const mismatch=scheme.id==='switch_all' && m.mismatchTargetId===a.id && m.mismatchEdge>12 && close;
    const probability=base+(skill-defense)*0.0031 + m.efgDelta/(three?1.5:1)
      + (m.expectedORtg/(1+m.matchupDelta)-111)*0.0024
      + (three?1-scheme.threeDefMod:1-scheme.rimDefMod)*0.115
      + (a.mood==='happy'?0.03:a.mood==='gloomy'?-0.04:0)
      + (a.hot?0.14:0)+(p.fast?0.065:0)+(mismatch?0.04:0)+(p.dunk?0.17:0)
      - (a.id===m.lockedId?0.09:0)-(foul?0.18:0);
    const made=!blocked && this.rand()<clamp(probability,0.13,0.94);
    const points=made?(three?3:2):0;
    if (a.hot) a.hot--;
    if (!foul || made) {
      a.fga++; if (three) a.tpa++;
    }
    if (made) {
      a.fgm++; if (three) a.tpm++;
      this.points(a,points);
      if (close) a.paintPts+=points;
      if (p.fast) a.fastbreakPts+=points;
      if (!p.quick && p.passer!==a && this.rand()<OFFENSIVE_PLAYS[p.offense].assistMod*0.74) {
        p.passer.ast++; boost(p.passer,10);
      }
      a.misses=0; a.mood='happy';
      this.log('score',side,`${a.nameCn}${p.dunk?'暴扣得手':three?'三分命中':'两分打进'}`,
        `${this.teams[side].shortCn}再添 ${points} 分`,a,`+${points}`);
    } else {
      a.misses++;
      a.mood=blocked?'angry':a.misses>=3?'gloomy':'normal';
      if (blocked) {
        d.blk++; boost(d,10);
        this.log('block',opp,`${d.nameCn}封盖！`,`挡下${a.nameCn}的出手。`,d,'大帽!!');
      }
    }
    const event={id:`s${this.shots.length+1}`,playerId:a.id,playerName:a.nameCn,jersey:a.jersey,side,made,
      points,zone,x,z,courtX:x,courtZ:z,quarter:this.quarter,clock:p.releaseClock,swish:made && !p.dunk && this.rand()<0.58,
      buzzerBeater:made && this.remaining===0,isDunk:p.dunk,blocked,foul,countsAsAttempt:!foul || made};
    this.shots.push(event);
    this.emit(events.SHOT_EVENT,event);
    if (foul) {
      this.foul(d);
      this.freeThrows(a,made?1:three?3:2,made);
    }
    if (made || foul || this.remaining<=0) {
      this.nextPossession(opp,{inbound:true});
      return;
    }
    const reboundSide=this.rand()<0.237?side:opp;
    p.rebounder=choose(this.lineups[reboundSide],r=>Math.max(1,r.heightCm-174)*(r.ratings.ath/80),this.rand);
    p.carom={x:p.dir*(COURT_SIM.hoopOffsetFromCenter-0.5-this.rand()*2.8),z:this.rand()*5-2.5,y:1.65};
    p.next=p.age+4;
  }

  rebound() {
    const r=this.play.rebounder, oreb=r.side===this.possession;
    r.reb++;
    if (oreb) {
      r.oreb++;
      this.log('rebound',r.side,`${r.nameCn}抢到前场篮板`,'进攻时间回到 14 秒。',r);
    } else { r.dreb++; boost(r,6); }
    this.nextPossession(r.side,{oreb,fast:!oreb && this.rand()<0.24,outlet:r});
  }

  swap(out,into) {
    const {side,slot}=out, seat=into.slot;
    this.lineups[side][slot]=into;
    this.benches[side][seat-5]=out;
    Object.assign(into,{slot,x:out.x,y:out.y,z:out.z,vx:out.vx,vz:out.vz,facing:out.facing,
      action:out.action,hasBall:out.hasBall});
    Object.assign(out,{slot:seat,hasBall:false,action:'bench',y:0});
    const p=this.play;
    if (p) {
      for (const path of p.paths) if (path.player===out) path.player=into;
      for (const key of ['passer','shooter','defender','rebounder']) {
        if (p[key]===out && (!p.released || key==='rebounder')) p[key]=into;
      }
      if (this.ball.carrierId===out.id) this.ball.carrierId=into.id;
    }
    this.log('sub',side,out.fouledOut?`${out.nameCn}六犯离场！`:`${into.nameCn}替补登场`,
      `${into.nameCn}换下${out.nameCn}。`,into);
  }

  rotate(side,out,forced=false) {
    const eligible=this.benches[side].filter(p=>!p.fouledOut && (forced || p.stamina>74 && p.pf<5));
    const value=p=>p.ovr+p.stamina*0.12+(p.pos===out.pos?12:0)-p.pf;
    eligible.sort((a,b)=>value(b)-value(a));
    if (eligible.length) this.swap(out,eligible[0]);
    else if (forced) {
      // As in a depleted NBA roster, keep five on court and assess a technical.
      out.fouledOut=false;
      this.log('foul',side,'替补席无人可换','犯满球员留场，对方获得技术罚球。',out);
      this.freeThrows(this.lineups[other(side)][0],1);
    }
  }

  nextPossession(side,options) {
    if (!this.remaining) return this.endPeriod();
    for (const s of sides) {
      for (const a of [...this.lineups[s]]) {
        const ai=s==='away' || this.autoCoach;
        const trouble=a.pf>=(this.quarter<=2?3:this.quarter===3?4:5);
        if (a.stamina<(ai?58:43) || (ai && trouble && this.clock>30)) this.rotate(s,a);
      }
    }
    this.begin(side,options);
    if (this.run>=8 && this.timeouts.away>0) this.timeout('away');
    else if (this.autoCoach && this.run<=-8 && this.timeouts.home>0) this.timeout('home');
  }

  endPeriod() {
    this.log('period',this.score.home>=this.score.away?'home':'away',`第 ${this.quarter} 节结束`,
      `${this.score.home} 比 ${this.score.away}`);
    if (this.quarter>=rules.quarters && this.score.home!==this.score.away) return this.finish();
    this.quarter++;
    const ot=this.quarter>rules.quarters;
    this.remaining=(ot?rules.overtimeSeconds:rules.quarterSeconds)*10;
    this.teamFouls=pair(()=>0);
    this.run=0;
    if (this.quarter===3) this.timeouts=pair(()=>rules.timeoutsPerHalf);
    if (ot) this.timeouts=pair(()=>1);
    for (const s of sides) {
      this.quarterScores[s].push(0);
      for (const a of this.players[s]) recover(a,ot?10:18);
      if (s==='home' && !this.autoCoach) continue;
      const opponent=this.activeTactics[other(s)];
      const counter=OFFENSIVE_PLAYS[opponent.offensePlay].counteredBy[0];
      const offense=Object.values(OFFENSIVE_PLAYS).find(play=>play.countersDefense.includes(opponent.defenseScheme));
      const own=this.activeTactics[s];
      own.defenseScheme=counter ?? 'man_to_man';
      // Keep a productive offense. Seek a counter when scoring has stalled.
      const previous=this.quarterScores[s][this.quarter-2];
      if (previous<26 || this.score[s]+6<this.score[other(s)]) own.offensePlay=offense?.id ?? 'princeton';
      own.intensity=this.score[s]+6<this.score[other(s)]?4:3;
      this.log('tactics',s,`${this.teams[s].shortCn}调整防守`,DEFENSIVE_SCHEMES[own.defenseScheme].nameCn);
    }
    this.begin([2,3].includes(this.quarter) || (ot && this.quarter%2)?'away':'home');
    this.status='quarter_break';
    this.pauseTicks=15;
  }

  offerDare() {
    if (this.activeDare) return;
    this.activeDare={dareId:`dare_${++this.dareCount}`,clock:this.clock,title:'烈火连击',
      description:'在接下来的 25 秒内拿到 6 分。',durationSec:25,rewardText:'全队气势 +25，场上球员能量 +15',
      riskText:'失败时气势 -18',accepted:false,remainingSec:25};
    this.emit(events.DARE_OFFER,{...this.activeDare});
  }

  checkDare(final=false) {
    if (!final && this.quarter>=4 && Math.abs(this.score.home-this.score.away)<=10 && !this.clutchOffered) {
      this.clutchOffered=true;
      this.offerDare();
    }
    const dare=this.activeDare;
    if (!dare?.accepted) return;
    dare.remainingSec=Math.max(0,(dare.deadline-this.elapsed)/10);
    const success=this.score.home-dare.base>=6;
    if (!success && dare.remainingSec>0 && !final) return;
    this.momentum=clamp(this.momentum+(success?25:-18),-100,100);
    if (success) for (const p of this.lineups.home) boost(p,15);
    this.log('dare','home',success?'烈火连击成功！':'挑战未完成',success?dare.rewardText:dare.riskText);
    this.activeDare=null;
  }

  timeout(side,manual=false) {
    if (!this.timeouts[side] || this.status!=='live') fail('当前无法再叫暂停');
    this.timeouts[side]--;
    this.run=0;
    if (this.momentum*sign(side)<0) this.momentum=0;
    for (const a of this.players[side]) recover(a,16);
    this.status='timeout';
    this.pauseTicks=manual?0:18;
    if (manual) this.speed=0;
    this.log('timeout',side,`${this.teams[side].shortCn}请求暂停`,'围成一圈，恢复体能，重新布置攻防。');
    if (manual || (this.quarter>=3 && Math.abs(this.score.home-this.score.away)<=10)) this.offerDare();
  }

  // The clock uses integer tenths, the shot clock hundredths. Fast-forward jumps
  // only to the next whistle, release, rim contact, rebound or period boundary.
  advance(fast=false) {
    const p=this.play;
    let steps=p.next-p.age;
    if (!p.released) steps=Math.min(steps,Math.ceil(this.shotTicks/22));
    if (!p.released || p.carom) steps=Math.min(steps,this.remaining);
    if (!fast) steps=Math.min(steps,1);
    if (this.activeDare?.accepted) steps=Math.min(steps,Math.max(1,this.activeDare.deadline-this.elapsed));
    const playing=Math.min(this.remaining,steps);
    this.condition(playing);
    this.remaining-=playing;
    p.age+=steps;
    if (!p.released) this.shotTicks-=steps*22;
    animateCourt(this,Math.max(1,steps));
    if (this.remaining===0 && (!p.released || p.carom)) this.endPeriod();
    else if (p.age>=p.next || (!p.released && this.shotTicks<=0)) {
      if (p.carom) this.rebound();
      else if (p.released) this.resolveShot();
      else this.release();
    }
    if (!this.completed) this.checkDare();
  }

  tick() {
    if (this.disposed || this.completed) return;
    if (this.pauseTicks && this.speed && --this.pauseTicks===0) this.status='live';
    for (let n=0;n<this.speed && this.status==='live';n++) this.advance();
    if (!this.completed) this.emit(events.SNAPSHOT,this.snapshot());
  }

  start() {
    if (!this.timer && !this.completed && !this.disposed) {
      this.timer=setInterval(()=>{
        try { this.tick(); }
        catch (err) {
          clearInterval(this.timer);
          this.timer=null;
          this.speed=0;
          this.emit('matchError',err);
        }
      },100);
    }
    return this;
  }

  handleCommand(message) {
    if (this.disposed || this.completed) return;
    const data=message?.payload ?? message?.data ?? message;
    if (!data || typeof data!=='object' || Array.isArray(data)) fail('指令格式无效');
    switch (message.type) {
      case commands.SET_SPEED:
        if (!speeds.includes(data.speed)) fail('比赛速度无效');
        this.speed=data.speed;
        if (this.speed>0) { this.status='live'; this.pauseTicks=0; }
        break;
      case commands.SET_TACTICS: {
        validateTactics(data);
        const tactics=this.activeTactics.home;
        for (const k of ['offensePlay','defenseScheme','intensity']) if (data[k]!==undefined) tactics[k]=data[k];
        this.play.analysis=this.matchup(this.possession);
        this.log('tactics','home','战术指令已传达',OFFENSIVE_PLAYS[tactics.offensePlay].nameCn);
        break;
      }
      case commands.SET_VENUE_PLATE:
        validateTactics({plateMode:data.plateMode ?? ''});
        this.plateMode=data.plateMode;
        break;
      case commands.SUBSTITUTE: {
        const out=this.lineups.home.find(a=>a.id===data.outPlayerId);
        const into=this.benches.home.find(a=>a.id===data.inPlayerId);
        if (!out || !into || into.fouledOut) fail('换人无效，请检查场上和替补名单');
        this.swap(out,into);
        this.play.analysis=this.matchup(this.possession);
        break;
      }
      case commands.TRIGGER_SKILL: {
        const player=data.playerId==null?this.lineups.home.reduce((a,b)=>a.energy>=b.energy?a:b)
          :this.lineups.home.find(a=>a.id===data.playerId);
        if (!player || player.energy<75) fail('技能需要场上球员积累至少 75 点能量');
        player.energy-=75; player.hot=2; player.mood='happy';
        this.emit(events.CUTIN,{playerId:player.id,playerName:player.nameCn,jerseyNum:player.jersey,side:'home',
          skillName:player.trait,skillEn:player.traitEn,desc:player.traitDesc,art:player.art});
        this.log('skill','home',`${player.nameCn}发动${player.trait}`,'接下来两次出手获得加成。',player);
        break;
      }
      case commands.CALL_TIMEOUT: this.timeout('home',true); break;
      case commands.RESOLVE_DARE:
        if (!this.activeDare || this.activeDare.accepted || this.activeDare.dareId!==data.dareId ||
          typeof data.accept!=='boolean') fail('挑战指令无效');
        if (data.accept) Object.assign(this.activeDare,{accepted:true,base:this.score.home,deadline:this.elapsed+250});
        else this.activeDare=null;
        break;
      case commands.SIM_TO_END: return this.simToEnd();
      default: fail('未知教练指令');
    }
    this.emit(events.SNAPSHOT,this.snapshot());
  }

  simToEnd() {
    if (this.disposed) return this.final;
    while (!this.completed) {
      this.status='live';
      this.pauseTicks=0;
      this.advance(true);
    }
    return this.final;
  }

  finish() {
    if (this.completed) return this.final;
    this.checkDare(true);
    const report=buildReport(this);
    saveResult(this.db,report,this.fixture);
    this.completed=true;
    this.speed=0;
    this.status='final';
    this.activeDare=null;
    clearInterval(this.timer);
    this.timer=null;
    this.final={matchId:this.matchId,reportId:this.matchId,homeScore:this.score.home,awayScore:this.score.away,
      score:{...this.score},finalScore:{...this.score},winnerSide:report.scoreboard.winnerSide,mvp:report.mvp,report};
    this.emit(events.SNAPSHOT,this.snapshot());
    this.emit(events.FINAL,this.final);
    return this.final;
  }

  dispose() {
    clearInterval(this.timer);
    this.timer=null;
    this.disposed=true;
    this.removeAllListeners();
  }
}

export class MatchManager {
  constructor(db) { this.db=db; this.games=new Map(); }

  get(id) { return this.games.get(id); }

  start(options={}) {
    const { day,userTeamId }=meta(this.db);
    const row=this.db.prepare(`SELECT * FROM schedule WHERE day=? AND status='scheduled'
      AND (home_team_id=? OR away_team_id=?)`).get(day,userTeamId,userTeamId);
    const scheduled=decode(row);
    const opponent=scheduled && (scheduled.homeTeamId===userTeamId?scheduled.awayTeamId:scheduled.homeTeamId);
    const { awayTeamId=opponent,venueId,plateMode,speed }=options;
    validateTactics({venueId,plateMode});
    if (speed!==undefined && !speeds.includes(speed)) fail('比赛速度无效');
    if (!awayTeamId || awayTeamId===userTeamId) fail('请选择有效对手，或推进到下一个比赛日');
    const active=[...this.games.values()].find(g=>!g.completed);
    if (active) {
      if (active.teams.away.id===awayTeamId) return active;
      fail('请先完成进行中的比赛',409);
    }
    const homeTeam=team(this.db,userTeamId), awayTeam=team(this.db,awayTeamId);
    if (!scheduled && this.db.prepare(`SELECT 1 FROM schedule WHERE day=? AND status='completed'
      AND ((home_team_id=? AND away_team_id=?) OR (home_team_id=? AND away_team_id=?))`)
      .get(day,userTeamId,awayTeamId,awayTeamId,userTeamId)) fail('本日对阵已经完成，请推进赛程',409);
    const game=new MatchEngine({db:this.db,homeTeam,awayTeam,fixture:opponent===awayTeamId?scheduled:null,
      venueId:venueId ?? (scheduled?.awayTeamId===userTeamId && opponent===awayTeamId ?
        scheduled.venueId : homeTeam.venueId),plateMode,speed});
    this.games.set(game.matchId,game);
    // Keep the last final available to a reconnecting spectator.
    for (const [id,g] of this.games) if (g.completed && this.games.size>2) { g.dispose(); this.games.delete(id); }
    return game.start();
  }

  finishActive() {
    for (const game of this.games.values()) if (!game.completed) game.simToEnd();
  }

  dispose() {
    for (const game of this.games.values()) { game.emit('disposed'); game.dispose(); }
    this.games.clear();
  }
}
