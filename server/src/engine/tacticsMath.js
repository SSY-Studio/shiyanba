import { OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, INTENSITY_LEVELS, POSITIONS, LNSY_VENUES }
  from '../../../shared/basketball-constants.js';
import { fail } from '../db/store.js';

export const clamp = (n,low,high) => Math.min(high,Math.max(low,n));

export function seededRandom(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

const round = n => Math.round(n*10)/10;
const mean = (xs,fn) => xs.reduce((n,x,i)=>n+fn(x,i),0)/xs.length;
const rate = (p,key) => (p.ratings?.[key] ?? p[key] ?? p.ovr ?? 80)*getFatigueMultiplier(p.stamina ?? 100);

export function validateTactics(options) {
  const { offensePlay,defenseScheme,intensity,venueId,plateMode } = options;
  if (offensePlay!==undefined && (typeof offensePlay!=='string' || !Object.hasOwn(OFFENSIVE_PLAYS,offensePlay))) fail('进攻战术无效');
  if (defenseScheme!==undefined && (typeof defenseScheme!=='string' || !Object.hasOwn(DEFENSIVE_SCHEMES,defenseScheme))) fail('防守方案无效');
  if (intensity!==undefined && !INTENSITY_LEVELS.some(i=>i.lvl===intensity)) fail('强度必须为 1 至 5');
  if (venueId!==undefined && (typeof venueId!=='string' || !Object.hasOwn(LNSY_VENUES,venueId))) fail('场地无效');
  if (plateMode!==undefined && !['day','dusk','night'].includes(plateMode)) fail('场景时段无效');
}

export function getFatigueMultiplier(stamina) {
  if (stamina>=65) return 1;
  if (stamina>=35) return 0.86+0.14*(stamina-35)/30;
  return 0.72+0.14*(Math.max(0,stamina)/35)**1.8;
}

export function getFoulTroubleMultiplier(fouls,quarter,intensity) {
  return intensity!==5 && (fouls>=5 || (fouls>=4 && quarter<4))
    ? { defMod:0.92,foulMod:0.75 } : { defMod:1,foulMod:1 };
}

export function computeSpacingGravity(lineup) {
  if (!lineup.length) return 0;
  const shooters = lineup.filter(p=>rate(p,'sht')>=80).length;
  return round(clamp((mean(lineup,p=>rate(p,'sht'))-55)*1.85+shooters*26/lineup.length,0,100));
}

export function evaluateTacticalMatchup({
  offenseLineup: offense, defenseLineup: defense, offensePlayId='horns_pnr', defenseSchemeId='man_to_man',
  offIntensity=3,defIntensity=3,offChemistry=80,defChemistry=80,momentum=0,quarter=1,
}) {
  validateTactics({offensePlay:offensePlayId,defenseScheme:defenseSchemeId,intensity:offIntensity});
  validateTactics({intensity:defIntensity});
  if (!offense?.length || !defense?.length) fail('对位分析需要攻防阵容');
  const play = OFFENSIVE_PLAYS[offensePlayId], scheme = DEFENSIVE_SCHEMES[defenseSchemeId];
  const oi = INTENSITY_LEVELS[offIntensity-1], di = INTENSITY_LEVELS[defIntensity-1];
  const sign = play.countersDefense.includes(scheme.id) ? 1 : play.counteredBy.includes(scheme.id) ? -1 : 0;
  const matchupAdvantage = sign===1?'counter':sign===-1?'countered':'neutral';
  const matchupLabelCn = ['战术受制','势均力敌','战术克制'][sign+1];
  const matchupDelta = sign*0.075, efgDelta = sign*0.045;
  const star = offense.reduce((a,b) => (a.pts||0)+a.ovr>=(b.pts||0)+b.ovr?a:b);
  const lockedId = scheme.id==='box_one' ? star.id:null;
  const switchAll = scheme.id==='switch_all';
  const trouble = p => getFoulTroubleMultiplier(p.fouls??p.pf??0,quarter,defIntensity);
  const stop = p => rate(p,'def')*trouble(p).defMod;
  let edge = -Infinity, mismatchTargetId, mismatchDefenderId;
  for (const [i,p] of offense.entries()) {
    const d = defense[(switchAll ? offense.length-1-i:i)%defense.length];
    const big = POSITIONS.indexOf(p.pos)>=3;
    const skill = big ? rate(p,'fin') : 0.6*rate(p,'sht')+0.4*rate(p,'ath');
    let diff = skill-stop(d);
    if (switchAll && big && POSITIONS.indexOf(d.pos)<2) diff += 9;
    if (switchAll && p.pos==='PG') diff += Math.max(0,rate(p,'ath')-rate(d,'ath'))*0.6;
    if (lockedId && p.id===lockedId) diff -= 14;
    if (diff>edge) { edge=diff; mismatchTargetId=p.id; mismatchDefenderId=d.id; }
  }
  const spacingScore = computeSpacingGravity(offense);
  const attack = mean(offense,p=>rate(p,'sht')*0.36+rate(p,'fin')*0.39+rate(p,'ply')*0.25);
  const defenseRating = mean(defense,stop);
  const threeRate = clamp(0.35*play.threeRateMod+(spacingScore-60)*0.0014+(1-scheme.threeDefMod)*0.48,0.19,0.61);
  const rimRate = clamp(0.31*play.rimRateMod+(1-scheme.rimDefMod)*0.43,0.18,0.88-threeRate);
  const midRate = 1-rimRate-threeRate;
  const stealMod = play.id==='princeton' ? 1+(scheme.stealMod-1)*0.4 : scheme.stealMod;
  const stealRate = clamp(0.073*stealMod*di.defMod*(1+(defenseRating-attack)*0.009),0.03,0.16);
  const turnoverRate = clamp((stealRate+0.048)*play.turnoverMod-sign*0.008+(oi.paceMod-1)*0.065,0.075,0.24);
  const foulRate = clamp(0.156*scheme.foulMod*mean(defense,p=>trouble(p).foulMod),0.06,0.25);
  const pace = round(96*play.paceMod*oi.paceMod);
  const base = 111+(attack-defenseRating)*0.59+(offChemistry-defChemistry)*0.14
    + (oi.offMod-di.defMod)*48 + momentum*0.045 + clamp(edge,-15,22)*0.13
    + (spacingScore-60)*0.047 - (turnoverRate-0.13)*55 - (lockedId?1.6:0);
  const expectedORtg = round(clamp(base*(1+matchupDelta),75,148));
  const ownStops = mean(offense,p=>rate(p,'def')*getFoulTroubleMultiplier(p.fouls??p.pf??0,quarter,offIntensity).defMod);
  const expectedDRtg = round(clamp(111+(mean(defense,p=>rate(p,'fin'))-ownStops)*0.48
    +(di.offMod-oi.defMod)*48+(defChemistry-offChemistry)*0.12,75,148));
  const netRating = round(expectedORtg-expectedDRtg);
  const target = offense.find(p=>p.id===mismatchTargetId);
  const summaryCn = `${play.nameCn}对上${scheme.nameCn}，${matchupLabelCn}。优先为${target?.nameCn ?? '侧翼'}创造机会，预计每百回合得 ${expectedORtg} 分。`;
  return { expectedORtg,expectedDRtg,netRating,pace,threeRate,rimRate,midRate,turnoverRate,stealRate,
    foulRate,spacingScore,matchupAdvantage,matchupDelta,efgDelta,matchupLabelCn,summaryCn,
    mismatchTargetId,mismatchDefenderId,lockedId,mismatchEdge:round(edge) };
}

export function analyze(offense,defense,quarter=1,momentum=0) {
  const a=offense.team ?? offense, b=defense.team ?? defense;
  const at=offense.tactics ?? a, bt=defense.tactics ?? b;
  return evaluateTacticalMatchup({
    offenseLineup:offense.lineup ?? offense.starters,defenseLineup:defense.lineup ?? defense.starters,
    offensePlayId:at.offensePlay,defenseSchemeId:bt.defenseScheme,offIntensity:at.intensity,
    defIntensity:bt.intensity,offChemistry:a.chemistry,defChemistry:b.chemistry,quarter,momentum,
  });
}

export function projectMatchupWinPct(homeContext,awayContext) {
  const projected = (a,b) => a.netRating ?? (a.offenseLineup ? evaluateTacticalMatchup(a) : analyze(a,b)).netRating;
  const net = (projected(homeContext,awayContext)-projected(awayContext,homeContext))/2+2.6;
  return round(clamp(100/(1+Math.exp(-net/8.8)),5,95));
}
