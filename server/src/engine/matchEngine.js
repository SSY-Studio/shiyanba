import { randomUUID, randomInt } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { canonicalPlayerId, COURT_SIM, LNSY_VENUES, OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, INTENSITY_LEVELS, MATCH_RULES as rules, getUltimateForPlayer, possessionTempo }
  from '../../../shared/basketball-constants.js';
import { WS_SERVER_EVENTS as events, WS_CLIENT_COMMANDS as commands } from '../../../shared/protocol.js';
import { team, roster, teamInfo, tactics, meta, fail, decode } from '../db/store.js';
import { getFatigueMultiplier, getFoulTroubleMultiplier, analyze, clamp, validateTactics, seededRandom } from './tacticsMath.js';
import { blankStats, teamStats, buildReport, saveResult, sides, other, computePlayerRating, ratingTier } from './report.js';
import { coord, shotLocation, planMovement, animateCourt, updateBall, playContext, releaseSpot, nearestDefender,
  layoutFreeThrow, FT_PREP_TICKS, FT_FLIGHT_TICKS, FT_RESULT_TICKS, FT_REBOUND_TICKS } from './court.js';
import { TICK_HZ, TICK_INTERVAL_MS, initPlayerBody, emitContact, clearKnockdown, triggerKnockdown } from './physics.js';
import { initAnalytics, laneFor, shotQuality, trackShot, trackLead, samplePressure, liveAnalytics } from './analytics.js';
import { initUltimates, evaluateManualUltimateState, evaluateAutoUltimate, evaluateLiveDefensiveUltimate, applyUltimateShotOutcome, triggerCoachAwaken, clearUltimatePause }
  from './ultimates.js';

export { seededRandom };

const pair = fn => ({home:fn('home'),away:fn('away')});
const sign = side => side==='home'?1:-1;
const speeds = [0,1,2,4];
const round = v => Math.round(v*10)/10;
const hundredths = n => Math.round(n*100)/100;
const energyGain = base => round(base * 0.6);
const boost = (p,n) => { p.energy=Math.min(100,round(p.energy+energyGain(n))); };
const recover = (p,n) => { p.stamina=Math.min(100,p.stamina+n); };

function choose(players,weight,rand) {
  const weights = players.map(weight);
  let n = rand()*weights.reduce((a,b)=>a+b,0);
  return players.find((_,i)=>weights[i]>0 && (n-=weights[i])<=0) ?? players.at(-1);
}

function halfCourtShooter(offense,attack,ace,spot,selected) {
  const three=spot.zone==='three' || spot.zone==='corner';
  if (offense==='iso_clutch') return ace;
  if (offense==='princeton') {
    // Keep the hub's own jumper from the free throw line. Rim attempts
    // still go to the backdoor cutter.
    if (spot.zone==='mid' && selected.slot>=3) return attack[4];
    if (!three) return attack[2];
    return selected.slot===4?attack[1]:selected;
  }
  if (offense==='five_out' && spot.zone==='rim') return attack[0];
  if (offense==='horns_pnr') {
    // Keep the two corner spacers in place. Finish inside via the guard or
    // the roller, and use the opposite (popping) elbow for a big's three.
    const roller=spot.z<0?3:4;
    if (!three) return selected.slot>=3?attack[roller]:attack[0];
    if (spot.zone==='corner') return attack[spot.z<0?1:2];
    if (selected.slot===roller) return attack[7-roller];
  }
  return selected;
}

function publicPlayer(p,g) {
  const manual=evaluateManualUltimateState(g,p);
  const { id,side,teamId,nameCn,nameEn,jersey,pos,slot,ovr,x,y,z,vx,vz,facing,action,hasBall,
    fouledOut,mood,energy,pts,reb,oreb,dreb,ast,stl,blk,tov,pf,fgm,fga,tpm,tpa,ftm,fta,art,trait }=p;
  const rating=computePlayerRating(p);
  return { id,side,teamId,nameCn,nameEn,jersey,num:jersey,jerseyNum:jersey,pos,slot,ovr,
    x:coord(x),y:coord(y),z:coord(z),vx:hundredths(vx),vz:hundredths(vz),facing:coord(facing),action,hasBall,
    knockdownKind:p.knockdownKind ?? null,knockdownDir:p.knockdownDir?{...p.knockdownDir}:null,
    knockdownProgress:action==='knockdown' && p.knockdownTotalTicks>0?coord(clamp(1-p.knockdownTicks/p.knockdownTotalTicks,0,1)):
      action==='get_up' && p.getUpTotalTicks>0?coord(clamp(1-p.getUpTicks/p.getUpTotalTicks,0,1)):0,
    ballHand:p.ballHand,defRole:p.defRole ?? null,contactBump:p.contactBump,rating,rtg:rating,ratingTier:ratingTier(rating),
    stamina:round(p.stamina),fouls:pf,fouledOut,mood,energy,skillEnergy:energy,pts,reb,oreb,dreb,ast,stl,blk,tov,pf,
    fgm,fga,tpm,tpa,ftm,fta,art,trait,min:round(p.min),
    ultId:p.ultId,ultName:p.ultName,ultEn:p.ultEn,ultTrigger:p.ultTrigger,ultKind:p.ultKind,
    ultTheme:p.ultTheme,ultArt:p.ultArt,...manual,ultReady:manual.ultManualAllowed,
    awakened:p.hot>0,hot:p.hot,visualProfileId:p.visualProfileId,heightCm:p.heightCm,weightKg:p.weightKg };
}

function publicBall(b) {
  return {state:b.state,carrierId:b.carrierId,x:coord(b.x),y:coord(b.y),z:coord(b.z),
    fromX:coord(b.fromX),fromZ:coord(b.fromZ),targetX:coord(b.targetX),targetZ:coord(b.targetZ),
    arcHeight:coord(b.arcHeight),progress:coord(b.progress)};
}

function gameRoster(players,side) {
  const [ace,second]=players.slice(0,5).sort((a,b)=>b.ovr-a.ovr);
  // Materialize the complete set of properties once. Growing each roster row
  // in place leaves the physics loop with slow dictionary-backed lookups.
  return players.map((p,i) => {
    const ult=getUltimateForPlayer(p);
    return { ...initPlayerBody({
      // A single field order keeps academy and signature players on the same
      // fast path, without copying card metadata or career stats into physics.
      id:p.id,teamId:p.teamId,nameCn:p.nameCn,nameEn:p.nameEn,jersey:p.jersey,pos:p.pos,
      isStarter:p.isStarter,ovr:p.ovr,ratings:p.ratings,art:p.art,trait:p.trait,
      heightCm:p.heightCm,weightKg:p.weightKg,visualProfileId:p.visualProfileId,
      ultId:p.ultId,ultName:p.ultName,ultEn:p.ultEn,ultTrigger:p.ultTrigger,ultKind:p.ultKind,
      ultTriggerMode:ult.triggerMode,ultSideScope:ult.sideScope,
      ultTheme:p.ultTheme,ultArt:p.ultArt,...blankStats(),side,slot:i,x:-sign(side)*(2+i%5),y:0,z:((i%5)-2)*2.45,
      facing:sign(side)*Math.PI/2,stamina:100-(p.fatigue ?? 0),xPts:0,
      fouledOut:false,mood:'normal',energy:p===ace?100:p===second && p.ovr>=86?85:i<5?60:45,misses:0,hot:0,
    }) };
  });
}

export class MatchEngine extends EventEmitter {
  constructor({db,homeTeam,awayTeam,isClassic=false,homePlayers,awayPlayers,
    fixture=null,venueId,plateMode,speed=1,seed=randomInt(2**32),autoCoach=false,
    isOnline=false,allowSpeedControl=!isOnline,matchMode=isOnline?'online_pvp':isClassic?'ai_classic':'career',
    onlineMeta=null,onComplete=null}) {
    super();
    validateTactics({venueId,plateMode});
    this.isOnline=Boolean(isOnline);
    this.allowSpeedControl=Boolean(allowSpeedControl);
    this.matchMode=matchMode;
    this.onlineMeta=onlineMeta ? { ...onlineMeta } : null;
    this.onComplete=typeof onComplete==='function' ? onComplete : null;
    if (!this.allowSpeedControl) speed=1;
    else if (!speeds.includes(speed)) fail('比赛速度只能为 0、1、2 或 4');
    this.db=db;
    this.matchId='match_'+randomUUID();
    this.fixture=fixture;
    this.isClassic=isClassic;
    this.day=(isClassic || isOnline) ? 0 : fixture?.day ?? meta(db).day;
    this.gameLabel=isOnline ? (matchMode==='online_friendly' ? 'FRIENDLY' : 'ONLINE')
      : isClassic ? 'CLASSIC' : fixture?.gameLabel ?? `G${48+this.day}`;
    this.venueId=venueId ?? fixture?.venueId ?? homeTeam.venueId;
    this.plateMode=plateMode ?? homeTeam.plateMode ?? LNSY_VENUES[this.venueId].defaultPlate;
    this.rand=seededRandom(seed);
    this.teams={home:homeTeam,away:awayTeam};
    const drafted={home:homePlayers,away:awayPlayers};
    this.players=pair(side=>gameRoster((isClassic || isOnline || drafted[side]) ? drafted[side] : roster(db,this.teams[side].id),side));
    this.lineups=pair(side=>this.players[side].slice(0,5));
    this.benches=pair(side=>this.players[side].slice(5));
    this.bodies=[...this.lineups.home,...this.lineups.away];
    this.ball={};
    this.physicsTick=0;
    this.contacts=[];
    this.contactExpiry=[];
    this.contactId=0;
    this.ftQueue=[];
    this.foulCallSeq=0;
    this.activeFoulCall=null;
    this.foulCallUntilTick=-1;
    initAnalytics(this);
    initUltimates(this, seed);
    this.activeTactics=pair(side=>{
      const {offensePlay,defenseScheme,intensity}=tactics(this.teams[side]);
      return {offensePlay,defenseScheme,intensity};
    });
    this.status='live';
    this.speed=speed;
    this.lastLiveSpeed=speed>0?speed:1;
    this.quarter=1;
    this.remaining=rules.quarterSeconds*TICK_HZ;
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

  emit(event, ...args) {
    if (event === events.CONTACT_EVENT && args[0]?.kind === 'screen') {
      const screener = this.bodies.find(p => p.id === args[0].actorId);
      if (screener) boost(screener, 8);
    }
    return super.emit(event, ...args);
  }

  get clock() { return round(this.remaining/TICK_HZ); }
  get shotClock() { return round(Math.max(0,this.shotTicks)/100); }

  context(side) {
    return { team:this.teams[side],lineup:this.lineups[side],tactics:this.activeTactics[side] };
  }

  matchup(side) {
    return analyze(this.context(side),this.context(other(side)),this.quarter,sign(side)*this.momentum);
  }

  refreshMatchup() {
    const p=this.play;
    p.analysis=this.matchup(this.possession);
    p.lockSlot=p.attack.findIndex(a=>a.id===p.analysis.lockedId);
    const scheme=this.activeTactics[other(this.possession)].defenseScheme;
    const reversalChanged=(p.scheme==='zone_23')!==(scheme==='zone_23');
    if (scheme!==p.scheme) {
      p.scheme=scheme;
      p.switched=false;
    }
    // A new call can replace the opening set until the first pass leaves
    // the hand. Once committed, finish that sequence without teleporting the ball.
    const offense=this.activeTactics[this.possession].offensePlay;
    if (p.freeThrow || p.pendingFreeThrow || p.passIndex || p.released || p.fast || p.quick) return;
    const ace=p.attack.reduce((a,b)=>a.ovr>=b.ovr?a:b);
    if (!reversalChanged && p.offense===offense && p.ace===ace.slot) return;
    p.ace=ace.slot;
    p.offense=offense;
    p.shooter=halfCourtShooter(offense,p.attack,ace,p.spot,p.shooter);
    p.defender=p.defense[p.shooter.slot];
    p.dunk=p.dunk && p.shooter.ratings.ath>=80;
    p.passes.length=0;
    planMovement(this);
  }

  snapshot() {
    const homeStats=teamStats(this.players.home), awayStats=teamStats(this.players.away);
    const tacticalMatchup=this.matchup(this.possession);
    const homeMatchup=this.possession==='home'?tacticalMatchup:this.matchup('home');
    return {
      matchId:this.matchId,isClassic:this.isClassic,gameLabel:this.gameLabel,status:this.status,clock:this.clock,quarter:this.quarter,
      isOnline:this.isOnline,allowSpeedControl:this.allowSpeedControl,matchMode:this.matchMode,
      onlineMeta:this.onlineMeta ? { ...this.onlineMeta } : null,
      physicsTick:this.physicsTick,shotClock:this.shotClock,speed:this.speed,score:{...this.score},quarterScores:pair(s=>[...this.quarterScores[s]]),
      possession:this.possession,ball:publicBall(this.ball),players:this.bodies.map(p=>publicPlayer(p,this)),
      playContext:playContext(this.play,this),contacts:this.contacts.slice(),
      liveAnalytics:liveAnalytics(this,homeStats,awayStats,homeMatchup,this.completed),
      homeBench:this.benches.home.map(p=>publicPlayer(p,this)),awayBench:this.benches.away.map(p=>publicPlayer(p,this)),
      homeTeam:teamInfo(this.teams.home),awayTeam:teamInfo(this.teams.away),
      homeColor:this.teams.home.primaryColor,awayColor:this.teams.away.primaryColor,
      homeStats,awayStats,
      teamFouls:{...this.teamFouls},timeouts:{...this.timeouts},momentum:round(this.momentum),
      activeTactics:pair(s=>({...this.activeTactics[s]})),tacticalMatchup,
      activeDare:this.activeDare?{...this.activeDare}:null,recentLogs:[...this.recentLogs],
      activeUltimate:this.activeUltimate ? { ...this.activeUltimate } : null,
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
    if (category==='foul' || category==='timeout') samplePressure(this,category,side);
    this.emit(events.CALLOUT,event);
  }

  begin(side,{oreb=false,fast=false,inbound=false,retained=false,outlet=null,offTov=false}={}) {
    this.possession=side;
    this.shotTicks=oreb?rules.offensiveReboundShotClock*100:retained?
      Math.max(this.shotTicks,rules.offensiveReboundShotClock*100):rules.shotClockSeconds*100;
    const attack=this.lineups[side], defense=this.lineups[other(side)], rand=this.rand;
    const analysis=this.matchup(side), offense=this.activeTactics[side].offensePlay;
    const dir=sign(side);
    const spot=oreb?{x:dir*11.8,z:0.5,zone:'rim'}:shotLocation(rand,dir,analysis);
    const three=['corner','three'].includes(spot.zone);
    const ace=attack.reduce((a,b)=>a.ovr>=b.ovr?a:b);
    let shooter=choose(attack,a=>{
      const skill=three?a.ratings.sht:a.ratings.fin;
      return Math.exp((skill+a.ovr-165)/22)*(a.hot?5:1)*(a.id===analysis.lockedId?0.65:1)
        *(a.id===analysis.mismatchTargetId?1.22:1)*(offense==='iso_clutch' && a===ace?3.4:1);
    },rand);
    if (oreb && outlet?.slot<5) shooter=outlet;
    else if (!fast && !oreb) shooter=halfCourtShooter(offense,attack,ace,spot,shooter);
    const defender=defense[shooter.slot];
    const realRemaining=Math.max(2,Math.ceil(this.remaining/rules.clockTimeScale));
    const quick=oreb || realRemaining<24;
    const tempo=possessionTempo(analysis.pace);
    const duration=(oreb?14:fast?42:61)+(rand()-0.5)*(oreb?6:10);
    const stall=rand()<0.008 && !quick;
    const releaseAt=Math.max(1,Math.min(realRemaining-1,stall?125:Math.min(74,Math.round(duration/tempo))));
    const roll=rand();
    const turnover=!quick && !stall && roll<analysis.turnoverRate;
    const reach=!quick && !stall && !turnover && roll<analysis.turnoverRate+analysis.foulRate*0.32;
    const whistleAt=turnover || reach?Math.max(1,Math.floor(releaseAt*0.62)):releaseAt;
    const dunk=spot.zone==='rim' && shooter.ratings.ath>=80 && rand()<0.32;
    this.play={age:0,analysis,offense,dir,spot,three,shooter,defender,inbound,fast,quick,dunk,outlet,oreb,offTov,
      scored:retained?Boolean(this.play?.scored):false,awakenedPlayer:null,
      releaseAt,flightTime:dunk?6:three?13:10,next:whistleAt,turnover,reach,
      steal:turnover && roll<analysis.stealRate,released:false,carom:null,rebounder:null,
      lockSlot:attack.findIndex(a=>a.id===analysis.lockedId),
      attack,defense,scheme:this.activeTactics[other(side)].defenseScheme,weak:spot.z<0?-1:1,ace:ace.slot,
      phase:'transition',phaseIndex:0,passes:[],passCount:0,pass:null,lastCatch:-100,passIndex:0,
      screenHit:false,driveContact:null,kickout:false,switched:false,screenActive:false,read:false,
      handler:0,screenSlot:0,cutSlot:0,screenTarget:null,carrier:0,passer:null,setupAt:0,screenAt:0,readAt:0,
      releaseClock:0,contestDist:0,openCatch:false,lane:null,xMakeProb:0,xPts:0,caromAt:0,reboundRoll:0,
      pendingUltimate:null,hotShot:false,liveDefenseChecked:false,freeThrow:null,pendingFreeThrow:null};
    planMovement(this);
  }

  condition(steps) {
    const seconds=steps/TICK_HZ;
    this.elapsed+=steps;
    for (const side of sides) {
      const {intensity,defenseScheme}=this.activeTactics[side];
      const load=0.18*INTENSITY_LEVELS[intensity-1].drainMod*
        (side===this.possession?1:DEFENSIVE_SCHEMES[defenseScheme].staminaDrain);
      for (const p of this.lineups[side]) {
        // Minutes are scaled to a 48-minute NBA box score.
        p.min+=seconds/15;
        const role=p===this.play.shooter || p===this.play.defender?1.12:0.94;
        p.stamina=Math.max(0,p.stamina-seconds*load*(1.18-0.0035*p.ratings.ath)*role);
        if (p.stamina<35) p.mood='gloomy';
      }
      for (const p of this.benches[side]) recover(p,seconds*1.6);
    }
  }

  points(player,n,awardEnergy=true) {
    const side=player.side;
    this.score[side]+=n;
    this.quarterScores[side][this.quarter-1]+=n;
    player.pts+=n;
    const stats=this.advanced[side];
    if (!player.isStarter) stats.benchPts+=n;
    if (side===this.possession && this.play.oreb) stats.secondChancePts+=n;
    if (side===this.possession && this.play.offTov) stats.ptsOffTov+=n;
    trackLead(this);
    this.run=side==='home'?Math.max(0,this.run)+n:Math.min(0,this.run)-n;
    this.momentum=clamp(this.momentum*0.89+sign(side)*n*4,-100,100);
    if (Math.abs(this.run)>=8 && Math.abs(this.run)-n<8) samplePressure(this,'run',side);
    if (this.play && side===this.possession) this.play.scored=true;
    if (awardEnergy) boost(player,18);
  }

  foul(defender,delayTicks=0) {
    defender.pf++;
    defender.mood='angry';
    this.teamFouls[defender.side]++;
    if (defender.pf>=rules.foulOutLimit) {
      defender.fouledOut=true;
      // A coach may have replaced the contesting defender while the shot was airborne.
      if (defender.slot<5) this.rotate(defender.side,defender,true,delayTicks);
      else this.log('foul',defender.side,`${defender.nameCn}六犯离场！`,'该球员本场无法再登场。',defender);
    }
  }

  setFoulCall({kind,offender,victim,ftsTotal=0,ftsCurrent=0,ftsMade=0,labelCn,detailCn,noCall=false},durationTicks=30) {
    this.activeFoulCall={
      id:`foul_${++this.foulCallSeq}`,kind,offenderId:offender?.id ?? null,offenderName:offender?.nameCn ?? '',
      victimId:victim?.id ?? null,victimName:victim?.nameCn ?? '',ftsTotal,ftsCurrent,ftsMade,labelCn,detailCn,noCall,
    };
    this.foulCallUntilTick=this.physicsTick+durationTicks;
  }

  queueFreeThrows({shooter,count,foulKind,offender,andOne=false,technical=false,awardEnergy=true,
    liveReboundOnFinalMiss=true,afterSide=null,afterOptions=null,delayTicks=0,awakening=false}) {
    const labels={
      and_one:'打成 2+1 · 加罚',
      shooting_foul:count===3?'三分投篮犯规 · 三罚':'投篮犯规 · 两罚',
      bonus_foul:'团队犯满 · 奖励两罚',
      technical:'技术犯规 · 一罚',
    };
    const labelCn=labels[foulKind];
    const detailCn=`${offender?.nameCn ?? '防守方'}犯规，${shooter.nameCn}走上罚球线（${count}罚）`;
    this.ftQueue.push({shooter,side:shooter.side,count,foulKind,offender,andOne,technical,awardEnergy,
      liveReboundOnFinalMiss,afterSide,afterOptions,awakening,labelCn,detailCn});
    const p=this.play;
    if (p.freeThrow || p.pendingFreeThrow) return;
    const ft=this.ftQueue.shift();
    if (delayTicks>0) {
      p.pendingFreeThrow=ft;
      ft.waitTicks=delayTicks;
      p.phase='finish';
      p.phaseIndex=4;
      p.screenActive=false;
      p.pass=null;
      this.setFoulCall({kind:foulKind,offender,victim:shooter,ftsTotal:count,labelCn,detailCn},delayTicks);
      updateBall(this);
    } else this.startFreeThrow(ft);
  }

  startFreeThrow(ft) {
    const p=this.play;
    this.possession=ft.side;
    for (const a of this.bodies) {
      clearKnockdown(a);
      a.staggerTicks=a.celebrateTicks=a.screenBraceTicks=a.bumpCooldown=a.boxoutWins=0;
      a.contactBump=null;
    }
    p.pendingFreeThrow=null;
    p.dir=sign(ft.side);
    p.attack=this.lineups[ft.side];
    p.defense=this.lineups[other(ft.side)];
    p.shooter=ft.shooter;
    p.carrier=ft.shooter.slot;
    p.released=p.screenActive=false;
    p.carom=p.pass=null;
    p.freeThrow={...ft,dir:p.dir,totalAttempts:ft.count,attemptIndex:1,madeSoFar:0,tick:0,stage:'prep',
      lastResult:null,resultTick:0,resultProgress:0,attemptResults:Array(ft.count).fill(null),missSide:1};
    this.setFoulCall({kind:ft.foulKind,offender:ft.offender,victim:ft.shooter,ftsTotal:ft.count,ftsCurrent:1,
      labelCn:ft.labelCn,detailCn:ft.detailCn},90);
    layoutFreeThrow(this);
    updateBall(this);
  }

  resolveFreeThrowRimContact() {
    const p=this.play, ft=p.freeThrow, {shooter}=ft;
    const pct=clamp(0.56+0.0038*shooter.ratings.sht-(1-getFatigueMultiplier(shooter.stamina))*0.08
      -(this.quarter>=4 && this.clock<20?0.035:0),0.45,0.96);
    shooter.fta++;
    this.advanced[ft.side].xPts+=pct;
    shooter.xPts+=pct;
    const made=this.rand()<pct;
    const result=made?'made':'miss';
    ft.attemptResults[ft.attemptIndex-1]=result;
    ft.lastResult=result;
    if (made) {
      shooter.ftm++;
      ft.madeSoFar++;
      this.points(shooter,1,ft.awardEnergy);
      this.activeFoulCall.ftsMade=ft.madeSoFar;
    }
    if (!made && ft.attemptIndex===ft.totalAttempts && !ft.technical && ft.liveReboundOnFinalMiss!==false &&
        this.ftQueue.length===0 && this.remaining>0) {
      this.closeFreeThrows(ft);
      p.released=true;
      p.releaseAt=p.age-FT_FLIGHT_TICKS;
      this.startRebound(ft);
      return;
    }
    ft.stage='result';
    ft.resultTick=0;
    ft.resultProgress=0;
    ft.missSide=(ft.attemptIndex+this.physicsTick)%2===0?1:-1;
    this.foulCallUntilTick=Math.max(this.foulCallUntilTick,this.physicsTick+FT_RESULT_TICKS+25);
    layoutFreeThrow(this);
    updateBall(this);
  }

  closeFreeThrows(ft) {
    this.log('foul',ft.side,`${ft.shooter.nameCn}${ft.andOne?'打成加罚':ft.technical?'执行技术罚球':'走上罚球线'}`,
      `${ft.totalAttempts} 罚 ${ft.madeSoFar} 中`,ft.shooter,ft.andOne?'AND 1!':`${ft.madeSoFar}/${ft.totalAttempts}`);
    this.foulCallUntilTick=this.physicsTick+15;
    this.play.freeThrow=null;
  }

  finishFreeThrowResult() {
    const p=this.play, ft=p.freeThrow;
    if (ft.attemptIndex<ft.totalAttempts) {
      this.activeFoulCall.ftsCurrent=++ft.attemptIndex;
      ft.tick=0;
      ft.stage='prep';
      ft.lastResult=null;
      ft.resultTick=0;
      ft.resultProgress=0;
      this.foulCallUntilTick=Math.max(this.foulCallUntilTick,this.physicsTick+90);
      layoutFreeThrow(this);
      updateBall(this);
      return;
    }
    this.closeFreeThrows(ft);
    if (this.ftQueue.length) return this.startFreeThrow(this.ftQueue.shift());
    if (this.remaining<=0) {
      p.phase='finish';
      p.phaseIndex=4;
      p.released=true;
      return this.endPeriod();
    }
    this.nextPossession(ft.afterSide ?? other(ft.side),ft.afterOptions ?? {
      inbound:true,awakening:ft.awakening,awakenedPlayer:p.awakenedPlayer,
    });
  }

  // A last eligible player can foul out on a play that otherwise resumes with an inbound.
  resumeAfterFoul(afterSide,afterOptions) {
    const ft=this.ftQueue.at(-1) ?? this.play.pendingFreeThrow ?? this.play.freeThrow;
    if (ft) {
      ft.afterSide=afterSide;
      ft.afterOptions=afterOptions;
    } else this.nextPossession(afterSide,afterOptions);
  }

  release() {
    const p=this.play, side=this.possession, opp=other(side);
    const drive=p.driveContact;
    const charge=drive && !p.kickout && drive.attacker===p.shooter && drive.planted && !p.turnover &&
      !p.reach && this.shotTicks>0 && this.rand()<clamp(0.045-drive.edge*0.001,0.01,0.14);
    if (this.shotTicks<=0 || p.turnover || charge) {
      const steal=this.shotTicks>0 && p.steal;
      const handler=charge?p.shooter:p.passer;
      handler.tov++;
      if (charge) {
        triggerKnockdown(this,handler,drive.defender,'charge',{duration:20,pushSpeed:3.1,contactKind:'knockdown'});
        this.setFoulCall({kind:'charge',offender:handler,victim:drive.defender,labelCn:'带球撞人 · 进攻犯规',
          detailCn:`${handler.nameCn}撞倒提前站定的${drive.defender.nameCn}，球权交换。`});
        this.foul(handler);
        this.log('foul',side,`${handler.nameCn}带球撞人`,'防守提前站定，球权交换。',handler);
      } else if (steal) {
        p.defender.stl++;
        boost(p.defender,16);
        p.defender.mood='happy';
        this.log('steal',opp,`${p.defender.nameCn}抢断！`,`截下${handler.nameCn}的传球，反击启动。`,p.defender,'断!!');
      } else this.log('turnover',side,this.shotTicks<=0?'24 秒进攻违例':`${handler.nameCn}传球出界`,'攻守交换。',handler);
      this.resumeAfterFoul(opp,{offTov:true,fast:steal,inbound:!steal,outlet:steal?p.defender:null});
      return;
    }
    if (p.reach) {
      // A forced substitution or technical can change the lineup and the current shooter.
      const offender=p.defender, shooter=p.passer;
      this.foul(offender);
      if (this.teamFouls[opp]>=rules.teamBonusFouls) {
        this.queueFreeThrows({shooter,count:2,foulKind:'bonus_foul',offender});
      } else {
        if (!p.freeThrow && !p.pendingFreeThrow) {
          this.setFoulCall({kind:'reach_in',offender,victim:shooter,labelCn:'防守犯规 · 边线发球',
            detailCn:`${offender.nameCn}防守拉人犯规，进攻方保留球权。`});
        }
        this.log('foul',opp,`${offender.nameCn}防守犯规`,'边线发球，进攻方保留球权。',offender);
        this.resumeAfterFoul(side,{inbound:true,retained:true,offTov:p.offTov,oreb:p.oreb});
      }
      return;
    }
    this.measureRelease();
    evaluateAutoUltimate(this);
  }

  measureRelease(awakening=false) {
    const p=this.play, a=p.shooter;
    p.spot=releaseSpot(a,p.dir);
    const zone=p.spot.zone;
    p.three=zone==='corner' || zone==='three';
    p.dunk=p.dunk && zone==='rim';
    p.flightTime=p.dunk?6:p.three?13:10;
    const nearest=nearestDefender(a,p.defense);
    p.defender=nearest;
    const distance=hundredths(Math.hypot(a.x-nearest.x,a.z-nearest.z));
    p.contestDist=awakening?Math.max(0.84,distance):distance;
    p.openCatch=p.contestDist>=1.7 && (awakening ? p.passCount>0 : p.lastCatch>=p.age-8 && p.passer!==a);
    p.hotShot=!awakening && a.hot>0;
    p.lane=laneFor(p.spot.z,p.dir);
    const skill=(zone==='rim' || zone==='paint'?a.ratings.fin:a.ratings.sht)*getFatigueMultiplier(a.stamina);
    p.xMakeProb=shotQuality(zone,p.contestDist,skill,p.openCatch,p.screenHit,p.fast,p.dunk);
    p.xPts=hundredths(p.xMakeProb*(p.three?3:2));
    p.released=true;
    p.releaseClock=this.clock;
    p.releaseAt=p.age;
    p.phase='finish';
    p.phaseIndex=4;
    p.next=p.age+p.flightTime;
    a.hasBall=false;
    a.action=p.dunk?'dunk':'jump_shot';
    updateBall(this);
  }

  resolveShot() {
    if (this.play.pendingUltimate) return applyUltimateShotOutcome(this);
    const p=this.play, opp=other(this.possession), a=p.shooter, d=p.defender;
    const {zone}=p.spot, {analysis:m,three}=p;
    const scheme=DEFENSIVE_SCHEMES[this.activeTactics[opp].defenseScheme];
    const trouble=getFoulTroubleMultiplier(d.pf,this.quarter,this.activeTactics[opp].intensity);
    const close=zone==='rim' || zone==='paint';
    const drive=p.driveContact?.attacker===a && !p.kickout?p.driveContact:null;
    const defense=d.ratings.def*getFatigueMultiplier(d.stamina)*trouble.defMod;
    const blocking=drive && close ? (drive.planted?0.04:0.12) : 0;
    const foul=this.rand()<m.foulRate*(three?0.32:close?1.04:0.6)*trouble.foulMod*(d.mood==='angry'?1.05:1)+blocking;
    const blocked=!foul && p.contestDist<=1.8 && this.rand()<(close?0.105:0.033)*(defense/85)*(1-m.spacingScore*0.0022);
    const mismatch=scheme.id==='switch_all' && m.mismatchTargetId===a.id && m.mismatchEdge>12 && close;
    const probability=p.xMakeProb+(82-defense)*0.0031 + m.efgDelta/(three?1.5:1)
      + (m.expectedORtg/(1+m.matchupDelta)-111)*0.0024
      + (three?1-scheme.threeDefMod:1-scheme.rimDefMod)*0.115
      + (a.mood==='happy'?0.03:a.mood==='gloomy'?-0.04:0)
      + (p.hotShot?0.14:0)+(mismatch?0.04:0)+(drive && close?clamp(drive.edge*0.002,-0.06,0.08):0)
      - (a.id===m.lockedId?0.09:0)-(foul?0.18:0);
    const made=!blocked && this.rand()<clamp(probability,0.13,0.94);
    this.settleShot({ made, blocked, foul });
  }

  // Every release uses the same attempt, assist, shot chart and possession bookkeeping.
  settleShot({ made, blocked, foul, recoveredByShooter=false }, ultimate=null) {
    const p=this.play, side=this.possession, opp=other(side), a=p.shooter, d=p.defender;
    const {x,z,zone}=p.spot, {three}=p;
    const awakening=ultimate?.source==='coach_awaken';
    // A miss or an and-one can defer the possession change until after a rebound or free throw.
    if (awakening) p.awakenedPlayer=ultimate.player;
    if (p.contestDist<=1.8 || blocked) this.advanced[opp].contests++;
    const points=made?(three?3:2):0;
    if (p.hotShot && a.hot) a.hot--;
    if (!foul || made) {
      a.fga++; if (three) a.tpa++;
      a.xPts+=p.xPts;
      this.advanced[side].xPts+=p.xPts;
    }
    if (made) {
      a.fgm++; if (three) a.tpm++;
      this.points(a,points,!awakening);
      if (zone==='rim' || zone==='paint') a.paintPts+=points;
      if (p.fast) a.fastbreakPts+=points;
      if (p.dunk || three) samplePressure(this,p.dunk?'dunk':'3pt',side);
      if (p.dunk || three || ultimate) {
        a.celebrateTicks=ultimate?8:6;
        a.action='celebrate';
      }
      if (p.passCount && p.passer!==a && (ultimate || this.rand()<OFFENSIVE_PLAYS[p.offense].assistMod*0.74)) {
        p.passer.ast++; boost(p.passer,14);
      }
      a.misses=0; a.mood='happy';
      if (!ultimate) this.log('score',side,`${a.nameCn}${p.dunk?'暴扣得手':three?'三分命中':'两分打进'}`,
        `${this.teams[side].shortCn}再添 ${points} 分`,a,`+${points}`);
    } else {
      a.misses++;
      a.mood=awakening && !blocked?'happy':blocked?'angry':a.misses>=3?'gloomy':'normal';
      if (blocked) {
        const blocker=ultimate?.player ?? d;
        blocker.blk++;
        if (!awakening) boost(blocker,16);
        if (!ultimate) {
          emitContact(this,'block',d,a,1);
          this.log('block',opp,`${d.nameCn}封盖！`,`挡下${a.nameCn}的出手。`,d,'大帽!!');
        }
      }
    }
    if (ultimate) {
      const { player, skillName, outcomeHeadline, outcomeDetail, statTag }=ultimate;
      this.log('skill',player.side,`${player.nameCn} · ${skillName} · ${outcomeHeadline}`,outcomeDetail,player,statTag);
    }
    const event={id:`s${this.shots.length+1}`,playerId:a.id,playerName:a.nameCn,jersey:a.jersey,side,made,
      points,zone,x,z,courtX:x,courtZ:z,quarter:this.quarter,clock:p.releaseClock,swish:made && !p.dunk && this.rand()<0.58,
      xPts:p.xPts,contestDist:p.contestDist,openCatch:p.openCatch,lane:p.lane,
      buzzerBeater:made && this.remaining===0,isDunk:p.dunk,blocked,foul,countsAsAttempt:!foul || made};
    this.recordShot(event);
    if (recoveredByShooter) {
      // A defensive steal on the putback must preserve the original shot, even at the horn.
      a.reb++;
      a.oreb++;
      boost(a,12);
      this.log('rebound',side,`${a.nameCn}抢到前场篮板`,'落地时遭遇夹击。',a);
      return;
    }
    if (foul) {
      const hard=!three && (zone==='rim' || zone==='paint') && (!made || Boolean(p.driveContact) || this.rand()<0.55);
      // Preserve the released FGA if the shooter was subbed out in flight.
      const shooter=a.slot<5?a:p.attack[p.carrier];
      if (hard) triggerKnockdown(this,d,shooter,'hard_foul',{duration:16,pushSpeed:2.8,contactKind:'knockdown'});
      const delayTicks=hard?25:0;
      this.foul(d,delayTicks);
      this.queueFreeThrows({shooter,count:made?1:three?3:2,foulKind:made?'and_one':'shooting_foul',
        offender:d,andOne:made,awardEnergy:!awakening,delayTicks,awakening});
      return;
    }
    if (blocked && awakening) {
      this.nextPossession(opp,{fast:true,outlet:ultimate.player,awakening,awakenedPlayer:ultimate.player});
      return;
    }
    if (made || this.remaining<=0) {
      this.nextPossession(opp,{inbound:true,awakening,awakenedPlayer:p.awakenedPlayer});
      return;
    }
    this.startRebound();
  }

  recordShot(event) {
    this.shots.push(event);
    trackShot(this,event);
    this.emit(events.SHOT_EVENT,event);
  }

  startRebound(ft=null) {
    const p=this.play;
    p.carom={x:p.dir*(COURT_SIM.hoopOffsetFromCenter-0.5-this.rand()*2.8),z:this.rand()*5-2.5,y:1.65,
      ticks:ft?FT_REBOUND_TICKS:5,fromY:ft?3.08:COURT_SIM.rimHeight,arc:ft?1.05:0.65,
      laneDefense:ft?.laneDefense.map(a=>a.slot),laneOffense:ft?.laneOffense.map(a=>a.slot)};
    p.phase='rebound_battle';
    p.phaseIndex=5;
    p.caromAt=p.age;
    p.reboundRoll=this.rand();
    p.rebounder=this.pickRebounder();
    p.next=p.age+p.carom.ticks;
    updateBall(this);
  }

  pickRebounder() {
    const p=this.play;
    return choose(this.bodies,r=>{
      if (r.knockdownTicks || r.getUpTicks) return 0;
      const distance2=(r.x-p.carom.x)**2+(r.z-p.carom.z)**2;
      const position=(1+r.boxoutWins*0.8)/(1+0.24*distance2);
      return Math.max(1,r.heightCm-174)*r.ratings.ath*position*(r.side===this.possession?0.36:1);
    },()=>p.reboundRoll);
  }

  rebound() {
    const r=this.play.rebounder, oreb=r.side===this.possession;
    r.reb++;
    if (oreb) {
      r.oreb++;
      boost(r,12);
      this.log('rebound',r.side,`${r.nameCn}抢到前场篮板`,'进攻时间回到 14 秒。',r);
    } else { r.dreb++; boost(r,10); }
    const {awakenedPlayer}=this.play;
    this.nextPossession(r.side,{oreb,fast:!oreb && this.rand()<0.24,outlet:r,
      awakening:Boolean(awakenedPlayer),awakenedPlayer});
  }

  swap(out,into) {
    const {side,slot}=out, seat=into.slot;
    if (out.knockdownKind) {
      out.action='idle_ready';
      out.vx=out.vz=0;
    }
    clearKnockdown(out);
    clearKnockdown(into);
    this.lineups[side][slot]=into;
    this.bodies[slot+(side==='home'?0:5)]=into;
    this.benches[side][seat-5]=out;
    Object.assign(into,{slot,x:out.x,y:out.y,z:out.z,vx:out.vx,vz:out.vz,facing:out.facing,
      action:out.action,defRole:out.defRole ?? null,hasBall:out.hasBall,ballHand:out.ballHand,ax:0,az:0,boxoutWins:0,
      maxSpeed:Math.max(into.maxSpeed,Math.hypot(out.vx,out.vz))});
    Object.assign(out,{slot:seat,hasBall:false,defRole:null,action:'idle_ready',y:0,contactBump:null,staggerTicks:0,
      screenBraceTicks:0,bumpCooldown:0,celebrateTicks:0});
    const p=this.play;
    if (p) {
      if (p.screenTarget===out) p.screenTarget=into;
      if (p.outlet===out) p.outlet=into;
      for (const key of ['passer','shooter','defender','rebounder']) {
        if (p[key]===out && (!p.released || key==='rebounder')) p[key]=into;
      }
      if (this.ball.carrierId===out.id) this.ball.carrierId=into.id;
      for (const ft of [p.freeThrow,p.pendingFreeThrow,...this.ftQueue]) {
        if (ft?.shooter!==out) continue;
        ft.shooter=into;
        ft.detailCn=ft.detailCn.replace(out.nameCn,into.nameCn);
        if (ft===p.freeThrow || ft===p.pendingFreeThrow) {
          p.shooter=into;
          p.carrier=slot;
          Object.assign(this.activeFoulCall,{victimId:into.id,victimName:into.nameCn,detailCn:ft.detailCn});
        }
      }
      if (p.freeThrow) {
        layoutFreeThrow(this,true);
        updateBall(this);
      }
    }
    this.log('sub',side,out.fouledOut?`${out.nameCn}六犯离场！`:`${into.nameCn}替补登场`,
      `${into.nameCn}换下${out.nameCn}。`,into);
  }

  rotate(side,out,forced=false,delayTicks=0) {
    const eligible=this.benches[side].filter(p=>!p.fouledOut && (forced || p.stamina>74 && p.pf<5));
    const value=p=>p.ovr+p.stamina*0.12+(p.pos===out.pos?12:0)-p.pf;
    eligible.sort((a,b)=>value(b)-value(a));
    if (eligible.length) this.swap(out,eligible[0]);
    else if (forced) {
      // As in a depleted NBA roster, keep five on court and assess a technical.
      out.fouledOut=false;
      this.log('foul',side,'替补席无人可换','犯满球员留场，对方获得技术罚球。',out);
      this.queueFreeThrows({shooter:this.lineups[other(side)][0],count:1,foulKind:'technical',offender:out,
        technical:true,liveReboundOnFinalMiss:false,afterSide:other(side),afterOptions:{inbound:true},delayTicks});
    }
  }

  nextPossession(side,options) {
    if (!options?.retained) {
      const play=this.play;
      const lane=play.lane ?? laneFor(play.attack[play.carrier].z,play.dir);
      this.lanes[this.possession][lane]++;
    }
    if (!options?.retained && (side!==this.possession || options?.camelStop)) {
      const prevPossession=this.possession;
      const defendersSide=other(prevPossession);
      const defensiveStop=Boolean(options?.camelStop || !this.play?.scored);
      const skipPlayer=options?.awakening ? options.awakenedPlayer : null;
      for (const s of sides) {
        const reward=6+(defensiveStop && s===defendersSide ? 4 : 0);
        for (const a of this.lineups[s]) if (a!==skipPlayer) boost(a,reward);
      }
    }
    if (!this.remaining) return this.endPeriod();
    const awayIsHuman=this.isOnline && this.matchMode==='online_pvp';
    for (const s of sides) {
      const ai=(s==='away' && !awayIsHuman) || this.autoCoach;
      for (const a of [...this.lineups[s]]) {
        const trouble=a.pf>=(this.quarter<=2?3:this.quarter===3?4:5);
        if (a.stamina<(ai?58:43) || (ai && trouble && this.clock>30)) this.rotate(s,a);
      }
    }
    this.begin(side,options);
    // Leave the coach in control immediately after an awakening, at every speed.
    if (options?.awakening) return;
    if (!awayIsHuman && this.run>=8 && this.timeouts.away>0) this.timeout('away');
    else if (this.autoCoach && this.run<=-8 && this.timeouts.home>0) this.timeout('home');
  }

  endPeriod() {
    this.log('period',this.score.home>=this.score.away?'home':'away',`第 ${this.quarter} 节结束`,
      `${this.score.home} 比 ${this.score.away}`);
    if (this.quarter>=rules.quarters && this.score.home!==this.score.away) return this.finish();
    this.quarter++;
    const ot=this.quarter>rules.quarters;
    const awayIsHuman=this.isOnline && this.matchMode==='online_pvp';
    this.remaining=(ot?rules.overtimeSeconds:rules.quarterSeconds)*TICK_HZ;
    this.teamFouls=pair(()=>0);
    this.run=0;
    if (this.quarter===3) this.timeouts=pair(()=>rules.timeoutsPerHalf);
    if (ot) this.timeouts=pair(()=>1);
    for (const s of sides) {
      this.quarterScores[s].push(0);
      for (const a of this.players[s]) recover(a,ot?10:18);
      if (s==='home' ? !this.autoCoach : awayIsHuman) continue;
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
      description:'在接下来的 25 秒内拿到 6 分。',durationSec:25,rewardText:`全队气势 +25，场上球员能量 +${energyGain(15)}`,
      riskText:'失败时气势 -18',accepted:false,remainingSec:25};
    this.emit(events.DARE_OFFER,{...this.activeDare});
  }

  checkDare(final=false) {
    if (this.isOnline) return;
    if (!final && this.quarter>=4 && Math.abs(this.score.home-this.score.away)<=10 && !this.clutchOffered) {
      this.clutchOffered=true;
      this.offerDare();
    }
    const dare=this.activeDare;
    if (!dare?.accepted) return;
    dare.remainingSec=Math.max(0,(dare.deadline-this.elapsed)/TICK_HZ);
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
    if (!this.isOnline && (manual || (this.quarter>=3 && Math.abs(this.score.home-this.score.away)<=10))) this.offerDare();
  }

  // A ball released before the horn stays live until it reaches the rim.
  // Live playback and fast-forward always integrate one identical physics tick.
  advance() {
    clearUltimatePause(this);
    if (this.completed || this.disposed) return;
    if (this.pauseTicks) {
      this.pauseTicks=0;
      this.status='live';
    }
    const p=this.play;
    if (p.freeThrow || p.pendingFreeThrow) {
      // Only physics time runs during the whistle, recovery and each attempt.
      p.age++;
      const ft=p.freeThrow;
      if (ft?.stage==='result') ft.resultTick++;
      else if (ft) ft.tick++;
      animateCourt(this);
      if (p.pendingFreeThrow) {
        if (--p.pendingFreeThrow.waitTicks===0) this.startFreeThrow(p.pendingFreeThrow);
      } else if (ft.stage==='result') {
        if (ft.resultTick>=FT_RESULT_TICKS) this.finishFreeThrowResult();
      } else if (ft.tick===FT_PREP_TICKS+FT_FLIGHT_TICKS) this.resolveFreeThrowRimContact();
      if (!this.completed) this.checkDare();
      return;
    }
    if (this.remaining>0) {
      const clockStep=Math.min(this.remaining,rules.clockTimeScale);
      this.condition(clockStep);
      this.remaining-=clockStep;
      const bucketTicks=10*TICK_HZ;
      if (Math.ceil((this.elapsed+rules.clockTimeScale)/bucketTicks)>Math.ceil(this.elapsed/bucketTicks) || this.remaining===0) {
        samplePressure(this);
      }
    }
    p.age++;
    if (!p.released) this.shotTicks-=20;
    animateCourt(this);
    const horn=!this.remaining && (!p.released || p.carom);
    if (horn) this.endPeriod();
    else if (!p.released && !p.carom && !p.pass && (p.phase==='screen_action' || p.phase==='read_react')) {
      evaluateLiveDefensiveUltimate(this);
    }
    // A successful interception has already installed a new possession.
    if (!horn && this.play===p && (p.age>=p.next || (!p.released && this.shotTicks<=0))) {
      if (p.carom) {
        // Reuse the release roll so late seals can change the rebound winner.
        p.rebounder=this.pickRebounder();
        this.rebound();
      } else if (p.released) this.resolveShot();
      else this.release();
    }
    if (!this.completed) this.checkDare();
  }

  tick() {
    if (this.disposed || this.completed) return;
    if (this.ultPauseTicks) {
      if (this.speed===4) clearUltimatePause(this);
      else {
        if (this.speed && --this.ultPauseTicks===0) clearUltimatePause(this);
        if (this.listenerCount(events.SNAPSHOT)) this.emit(events.SNAPSHOT,this.snapshot());
        return;
      }
    }
    if (this.pauseTicks && this.speed && --this.pauseTicks===0) this.status='live';
    for (let n=0;n<this.speed && this.status==='live';n++) {
      this.advance();
      if (this.ultPauseTicks && (this.speed===1 || this.speed===2)) break;
    }
    if (!this.completed && this.listenerCount(events.SNAPSHOT)) this.emit(events.SNAPSHOT,this.snapshot());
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
      },TICK_INTERVAL_MS);
    }
    return this;
  }

  handleCommand(message,actorSide='home') {
    const side=actorSide==='away'?'away':'home';
    if (this.disposed || this.completed) return;
    const data=message?.payload ?? message?.data ?? message;
    if (!data || typeof data!=='object' || Array.isArray(data)) fail('指令格式无效');
    switch (message.type) {
      case commands.SET_SPEED:
        if (!this.allowSpeedControl && data.speed!==1) fail('联机模式不支持倍速或跳过比赛');
        if (!speeds.includes(data.speed)) fail('比赛速度无效');
        if (data.speed>0) this.lastLiveSpeed=data.speed;
        this.speed=data.speed;
        if (this.speed===4) clearUltimatePause(this);
        if (this.speed>0) { this.status='live'; this.pauseTicks=0; }
        break;
      case commands.RESUME_MATCH:
        this.status='live';
        this.pauseTicks=0;
        this.speed=this.allowSpeedControl ? Math.max(1,this.speed || this.lastLiveSpeed || 1) : 1;
        break;
      case commands.SET_TACTICS: {
        validateTactics(data);
        const tactics=this.activeTactics[side];
        for (const k of ['offensePlay','defenseScheme','intensity']) if (data[k]!==undefined) tactics[k]=data[k];
        this.refreshMatchup();
        this.log('tactics',side,'战术指令已传达',OFFENSIVE_PLAYS[tactics.offensePlay].nameCn);
        break;
      }
      case commands.SET_VENUE_PLATE:
        validateTactics({plateMode:data.plateMode ?? ''});
        this.plateMode=data.plateMode;
        break;
      case commands.SUBSTITUTE: {
        const out=this.lineups[side].find(a=>a.id===canonicalPlayerId(data.outPlayerId));
        const into=this.benches[side].find(a=>a.id===canonicalPlayerId(data.inPlayerId));
        if (!out || !into || into.fouledOut) fail('换人无效，请检查场上和替补名单');
        this.swap(out,into);
        this.refreshMatchup();
        break;
      }
      case commands.TRIGGER_SKILL:
        triggerCoachAwaken(this,data.playerId==null?null:canonicalPlayerId(data.playerId),side);
        break;
      case commands.ULTIMATE_DONE:
        if (data.ultEventId && this.activeUltimate?.ultEventId!==data.ultEventId) return;
        clearUltimatePause(this);
        break;
      case commands.CALL_TIMEOUT:
        if (this.speed>0) this.lastLiveSpeed=this.speed;
        this.timeout(side,true);
        clearUltimatePause(this);
        break;
      case commands.RESOLVE_DARE:
        if (!this.activeDare || this.activeDare.accepted || this.activeDare.dareId!==data.dareId ||
          typeof data.accept!=='boolean') fail('挑战指令无效');
        if (data.accept) Object.assign(this.activeDare,{accepted:true,base:this.score.home,deadline:this.elapsed+this.activeDare.durationSec*TICK_HZ});
        else this.activeDare=null;
        break;
      case commands.SIM_TO_END:
        if (!this.allowSpeedControl) fail('联机模式不支持倍速或跳过比赛');
        return this.simToEnd();
      default: fail('未知教练指令');
    }
    this.emit(events.SNAPSHOT,this.snapshot());
  }

  simToEnd() {
    clearUltimatePause(this);
    if (this.disposed) return this.final;
    if (!this.completed) this.speed=4;
    while (!this.completed) {
      this.status='live';
      this.pauseTicks=0;
      this.advance();
    }
    return this.final;
  }

  finish() {
    clearUltimatePause(this);
    if (this.completed) return this.final;
    this.checkDare(true);
    // Group fractional FT probabilities in box-score order before rounding the team totals.
    for (const side of sides) this.advanced[side].xPts=this.players[side].reduce((sum,a)=>sum+a.xPts,0);
    const report=buildReport(this);
    if (this.isClassic || this.isOnline) {
      report.isClassic=true;
      report.isOnline=this.isOnline;
      report.matchMode=this.matchMode;
      if (this.onlineMeta) report.onlineMeta={ ...this.onlineMeta };
      report.ultimates=this.ultHistory.slice();
    } else {
      saveResult(this.db,report,this.fixture);
    }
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
    this.onComplete?.(this.final);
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
  constructor(db, { completedTtlMs = 10 * 60 * 1000 } = {}) {
    this.db = db;
    this.games = new Map();
    this.completedTtlMs = completedTtlMs;
    this.cleanupTimers = new Map();
  }

  scheduleCleanup(game) {
    game.once(events.FINAL, () => {
      const id = game.matchId;
      if (this.games.get(id) !== game) return;
      const timer = setTimeout(() => {
        if (this.games.get(id) === game && game.completed) this.remove(id);
      }, this.completedTtlMs);
      timer.unref();
      this.cleanupTimers.set(id, timer);
    });
  }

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
    const active=[...this.games.values()].find(g=>!g.isClassic && !g.completed);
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
    this.scheduleCleanup(game);
    // Keep the last final available to a reconnecting spectator.
    const finals=[...this.games.values()].filter(g=>!g.isClassic && g.completed);
    for (const old of finals.slice(0,-1)) this.remove(old.matchId);
    return game.start();
  }

  startClassic({ room, homeTeam, awayTeam, homePlayers, awayPlayers, venueId, plateMode,
    isOnline = false, allowSpeedControl = !isOnline, matchMode, onlineMeta = null, onComplete = null }) {
    if (room?.matchId) fail('本房间已开赛', 409);
    const game = new MatchEngine({ isClassic: true, homeTeam, awayTeam, homePlayers, awayPlayers, venueId, plateMode,
      isOnline, allowSpeedControl, matchMode, onlineMeta, onComplete, speed: 1 });
    this.games.set(game.matchId, game);
    if (room) room.matchId = game.matchId;
    this.scheduleCleanup(game);
    return game.start();
  }

  startClassicMatch(options) {
    return this.startClassic(options);
  }

  startOnlineMatch({ room = null, homeTeam, awayTeam, homePlayers, awayPlayers, venueId, plateMode,
    matchMode = 'online_pvp', onlineMeta = null, onComplete = null }) {
    return this.startClassic({ room, homeTeam, awayTeam, homePlayers, awayPlayers, venueId, plateMode,
      isOnline: true, allowSpeedControl: false, matchMode, onlineMeta, onComplete });
  }

  finishActive() {
    for (const game of this.games.values()) if (!game.isClassic && !game.completed) game.simToEnd();
  }

  remove(id) {
    clearTimeout(this.cleanupTimers.get(id));
    this.cleanupTimers.delete(id);
    const game = this.games.get(id);
    if (!game) return;
    game.emit('disposed');
    game.dispose();
    this.games.delete(id);
  }

  dispose({ careerOnly = false } = {}) {
    for (const [id, game] of this.games) if (!careerOnly || !game.isClassic) this.remove(id);
  }
}
