import { COURT_SIM, ULTIMATE_RULES as rules, getUltimateForPlayer } from '../../../shared/basketball-constants.js';
import { WS_SERVER_EVENTS as events } from '../../../shared/protocol.js';
import { fail } from '../db/store.js';
import { clamp, getFatigueMultiplier, seededRandom } from './tacticsMath.js';
import { recoil, resolveCollisions, triggerKnockdown } from './physics.js';
import { coord, nearestDefender } from './court.js';
import { other } from './report.js';

const DURATIONS = { omenSec: 1.15, cutinSec: 1.45, climaxSec: 2.25, landSec: 0.95, totalSec: 5.8 };
const CAMEL_DURATIONS = { omenSec: 0.95, cutinSec: 1.25, climaxSec: 4.4, landSec: 0.95, totalSec: 7.55 };
const sign = side => side === 'home' ? 1 : -1;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const position = a => [a.x, a.y, a.z].map(n => Math.round(n * 1000) / 1000);

export function clearUltimatePause(engine) {
  engine.ultPauseTicks = 0;
  engine.activeUltimate = null;
}

export function initUltimates(engine, seed) {
  engine.ultRand = seededRandom((seed ^ 0x9e3779b9) >>> 0);
  engine.ultCount = 0;
  engine.ultEventSeq = 0;
  engine.lastUltTick = -rules.cooldownTicks;
  engine.ultHistory = [];
  clearUltimatePause(engine);
}

// A matching situation supplies the omen's reason from the measured release.
function when(g, player, ult) {
  const p = g.play;
  const zone = p.spot.zone;
  const inside = zone === 'rim' || zone === 'paint';
  const tight = Math.abs(g.score.home - g.score.away) <= 6;
  const star = Boolean(ult.playerId);
  switch (ult.archetype) {
    case 'ankle_break_drive':
      if (!inside && zone !== 'mid') return;
      if (p.screenHit) return '借掩护甩开领防人';
      if (p.fast) return '转换快攻中持球加速';
      if (star && (p.contestDist <= 3.2 || inside)) return inside ? '突破杀入禁区终结' : '贴身防守下变向突破';
      return;
    case 'deep_three_arrow':
      if (!p.three) return;
      if (p.openCatch) return '空位接球，三分出手';
      if (zone === 'corner') return '底角接应，三分出手';
      if (star) return tight || g.quarter >= 4 ? '关键回合，外线拔起' : '弧顶远投出手';
      return;
    case 'tomahawk_slam':
      if (p.dunk) return '冲向篮圈，起跳扣篮';
      if (zone === 'rim' || p.fast) return p.fast ? '快攻抢在回防前出手' : '空切直抵篮下';
      if (star && zone === 'paint') return '强势冲筐终结';
      return;
    case 'putback_quake':
      if (p.oreb) return '前场篮板，二次起跳';
      if (star && inside) return tight ? '比分紧咬，内线强攻' : '篮下卡位强起终结';
      return;
    case 'desert_camel':
      if (player.side !== g.possession && (inside || p.fast || distance(player, p.shooter) <= 6.2)) {
        return p.fast ? '对手快攻反击，沙漠骆驼拦截！' : '对手近筐强攻，沙漠骆驼启动！';
      }
      return;
    case 'chasedown_fortress':
      if (inside && (distance(player, p.shooter) <= 5.8 ||
        Math.hypot(player.x - p.dir * COURT_SIM.hoopOffsetFromCenter, player.z) <= 4.0)) {
        return '对手近筐出手，协防封盖';
      }
      return;
    case 'symphony_dime':
      if (p.passCount >= 2 && (player === p.shooter || player === p.passer)) {
        return `${p.passCount} 次传球，${player === p.shooter ? '接应终结' : '送出最后一传'}`;
      }
      return;
    case 'stepback_dagger':
      if (!p.three && zone !== 'mid') return;
      if (p.contestDist <= 3.2) return '迎着贴防后撤跳投';
      if (p.offense === 'five_out') return '五外拉开，后撤出手';
      if (star && p.three) return '外线干拔三分出手';
      return;
    case 'iso_bulldoze':
      if (p.three) return;
      if (p.offense === 'iso_clutch') return '强侧拉开，王牌单打';
      if (p.contestDist <= 2.8) return '顶住贴防，强攻出手';
      if (g.quarter >= 2 || inside) return '强硬单打接管进攻';
  }
}

function canTrigger(g) {
  return g.ultCount < rules.maxPerMatch && g.physicsTick - g.lastUltTick >= rules.cooldownTicks &&
    !g.play.carom && !g.play.pendingUltimate && !g.play.freeThrow && !g.play.pendingFreeThrow;
}

function triggerPace(g) {
  return g.ultCount < 4 ? 1.25 : g.ultCount < 8 ? 0.90 : 0.60;
}

export function evaluateLiveDefensiveUltimate(g) {
  const p = g.play;
  if (p.liveDefenseChecked || p.released || p.pass || !canTrigger(g)) return;
  if (p.age !== p.readAt && !(p.fast && p.age === Math.max(1, Math.floor(p.releaseAt * 0.7)))) return;
  p.liveDefenseChecked = true;
  const carrier = p.attack[p.carrier];
  if (!p.fast && carrier.x * p.dir <= 4) return;
  for (const d of p.defense) {
    if (d.stamina < 25 || d.knockdownTicks || d.getUpTicks) continue;
    const ult = getUltimateForPlayer(d);
    if (ult.archetype !== 'desert_camel' || (!p.fast && distance(d, carrier) > 8)) continue;
    if (g.ultRand() < 0.18 * triggerPace(g)) {
      return resolveUltimate(g, d, ult, {
        source: 'auto', triggerReason: p.fast ? '对手快攻反击，沙漠骆驼拦截！' : '对手持球强攻，沙漠骆驼启动！',
      });
    }
  }
}

export function evaluateAutoUltimate(g) {
  const p = g.play;
  if (!p.released || !canTrigger(g)) return;
  const candidates = [p.shooter];
  if (p.passer && p.passer !== p.shooter && getUltimateForPlayer(p.passer).archetype === 'symphony_dime') {
    candidates.push(p.passer);
  }
  for (const d of p.defense) if (d.ultKind === 'guard') candidates.push(d);
  for (const player of candidates) {
    if (player.stamina < 25 || player.knockdownTicks || player.getUpTicks) continue;
    const ult = getUltimateForPlayer(player);
    const defending = player.side !== g.possession;
    if (ult.sideScope === 'offense' && defending) continue;
    if (ult.sideScope === 'defense' && !defending) continue;
    const triggerReason = when(g, player, ult);
    if (!triggerReason) continue;
    const base = !ult.playerId ? 0.09 : ult.triggerMode === 'auto_only' ? 0.19 : 0.15;
    let weight = base * triggerPace(g);
    if (ult.playerId && ult.archetype === 'deep_three_arrow' && (p.openCatch || g.quarter >= 4 ||
      Math.abs(g.score.home - g.score.away) <= 6)) weight *= 1.25;
    if (g.ultRand() < weight) {
      return resolveUltimate(g, player, ult, { source: 'auto', triggerReason });
    }
  }
}

function rating(r, ult) {
  switch (ult.archetype) {
    case 'deep_three_arrow':
    case 'stepback_dagger': return r.sht;
    case 'desert_camel': return 0.45 * r.fin + 0.35 * r.ath + 0.20 * r.def;
    case 'chasedown_fortress': return 0.65 * r.def + 0.35 * r.ath;
    case 'symphony_dime': return 0.5 * r.ply + 0.5 * r.sht;
    default: return 0.6 * r.fin + 0.4 * r.ath;
  }
}

export function computeUltimateOkRate(g, player, ult, { source, target } = {}) {
  const p = g.play;
  const defending = player.side !== g.possession;
  const opponent = target ?? (defending ? p.shooter : p.defender);
  const skill = rating(player.ratings, ult) * getFatigueMultiplier(player.stamina);
  const resistance = defending ? opponent.ratings.fin : opponent.ratings.def;
  const gap = p.released ? p.contestDist : distance(player, opponent);
  const space = clamp((gap - 1.7) * 0.04, -0.06, 0.08);
  const matchup = (defending ? -1 : 1) * (space + p.analysis.matchupDelta * 0.6);
  return clamp(0.65 + (skill - 82) * 0.006 - (resistance - 82) * 0.003 + matchup
    + sign(player.side) * g.momentum * 0.0009 + (source === 'coach_awaken' ? 0.12 : 0), 0.35, 0.90);
}

function prepareAwakenedShot(g, player, ult) {
  const p = g.play;
  const deep = ['deep_three_arrow', 'stepback_dagger'].includes(ult.archetype);
  const mid = ['symphony_dime', 'iso_bulldoze'].includes(ult.archetype);
  player.x = p.dir * (deep ? 4.8 : mid ? 7 : 11.5);
  player.z = p.weak * (deep ? 1.8 : mid ? 1.4 : 0.55);
  player.vx = player.vz = 0;
  for (const a of p.attack) a.hasBall = false;
  resolveCollisions(g.bodies);
  p.shooter = player;
  p.carrier = player.slot;
  p.pass = null;
  p.screenActive = false;
  p.dunk = ['tomahawk_slam', 'putback_quake', 'desert_camel'].includes(ult.archetype) || Boolean(ult.putbackOnAttack);
  g.measureRelease(true);
}

function camelOutcome(ult, player, target, success) {
  return {
    camelRimSign: sign(player.side), outcomeTag: success ? 'camel_score' : 'camel_miss',
    statTag: success ? '+2 · 零吹罚' : 'MISS', pointsAwarded: success ? 2 : 0,
    outcomeHeadline: success ? ult.okHeadline : ult.missHeadline,
    outcomeDetail: success
      ? `${player.nameCn}铁肘放倒${target.nameCn}裁判零吹罚，反击暴扣拿下 2 分 + SIUUU！`
      : `${player.nameCn}骆驼变身冲太猛，扣篮弹出！`,
  };
}

function outcome(p, ult, action, success, target, source) {
  const points = p.three ? 3 : 2;
  let outcomeHeadline = success ? ult.okHeadline : ult.missHeadline;
  let outcomeDetail, outcomeTag, statTag;
  const pointsAwarded = action === 'finish' && success ? points : 0;
  if (action === 'finish') {
    outcomeTag = success ? 'made' : 'miss';
    statTag = success ? `+${points}` : 'MISS';
    if (ult.kind === 'guard') outcomeHeadline = success ? '篮下强起得分！' : '近筐出手偏出';
    outcomeDetail = `${p.shooter.nameCn}${points}分出手${success ? '命中' : '未中'}。`;
  } else if (action === 'block') {
    outcomeTag = success ? 'block' : 'beaten';
    statTag = success ? 'BLK' : 'MISS';
    outcomeDetail = success ? `封盖了${target.nameCn}的出手。` : source === 'auto'
      ? `${target.nameCn}避开封盖，拿下${points}分。` : `${target.nameCn}避开封盖，球仍在空中。`;
  } else if (action === 'steal') {
    outcomeTag = success ? 'steal' : 'escape';
    statTag = success ? 'STL' : 'MISS';
    outcomeHeadline = success ? '抢断反击！' : '夹击落空';
    if (p.released) {
      outcomeDetail = success ? `${target.nameCn}抢回投失的球，落地时被抄走。` : '未能截下落点，投篮继续。';
    } else {
      outcomeDetail = success ? `从${target.nameCn}手中断球，快攻启动。` : `${target.nameCn}护住球，进攻继续。`;
    }
  } else {
    outcomeTag = success ? 'boxout' : 'contested';
    statTag = success ? 'BOX' : 'MISS';
    outcomeHeadline = success ? '抢占篮板位置！' : '卡位受阻';
    outcomeDetail = success ? `挤开${target.nameCn}，争取篮板落点。` : `${target.nameCn}守住位置，继续争抢。`;
  }
  return { outcomeTag, outcomeHeadline, outcomeDetail, pointsAwarded, statTag };
}

function momentum(g, player, amount) {
  g.momentum = clamp(g.momentum + sign(player.side) * amount, -100, 100);
}

export function evaluateManualUltimateState(g, player, ult = getUltimateForPlayer(player)) {
  const inFreeThrow = Boolean(g.play?.freeThrow || g.play?.pendingFreeThrow);
  const onCourt = player.slot < 5 && !player.fouledOut;
  let blockReason = null;
  if (ult.triggerMode === 'auto_only') blockReason = '仅自动触发';
  else if (inFreeThrow) blockReason = '罚球中不可用';
  else if (player.knockdownTicks || player.getUpTicks) blockReason = '倒地恢复中';
  else if (ult.sideScope === 'offense' && player.side !== g.possession) blockReason = '仅进攻回合可用';
  else if (ult.sideScope === 'defense' && player.side === g.possession) blockReason = '仅防守回合可用';
  else if (player.energy < rules.awakenCost) blockReason = '能量不足';
  return {
    ultTriggerMode: ult.triggerMode, ultSideScope: ult.sideScope,
    ultManualAllowed: onCourt && blockReason === null, ultBlockReason: blockReason,
  };
}

export function resolveUltimate(g, player, ult, { source, triggerReason, actorSide = 'home' }) {
  const side = actorSide === 'away' ? 'away' : 'home';
  const p = g.play;
  if (p.freeThrow || p.pendingFreeThrow) fail('罚球期间无法发动王牌觉醒');
  const manual = source === 'coach_awaken';
  const camel = ult?.archetype === 'desert_camel';
  if (!manual && (!canTrigger(g) || (!p.released && !camel))) return;
  if (manual) {
    const requirement = `王牌觉醒需要场上球员积累至少 ${rules.awakenCost} 点能量`;
    if (!player || !ult || !g.lineups[side].includes(player) || player.fouledOut) fail(requirement);
    const { ultBlockReason } = evaluateManualUltimateState(g, player, ult);
    if (ultBlockReason === '仅自动触发') fail('该技能仅支持自动触发');
    if (ultBlockReason === '倒地恢复中') fail('球员起身后才能发动王牌觉醒');
    if (ultBlockReason === '能量不足') fail(requirement);
    if (ultBlockReason) fail(ultBlockReason);
    if (camel && p.released && (player.side === g.possession || p.pendingUltimate || p.carom)) {
      fail('当前投篮或篮板争抢结束后才能发动沙漠骆驼');
    }
    player.energy = Math.round((player.energy - rules.awakenCost) * 10) / 10;
    player.hot = rules.awakenOverdriveShots;
    player.mood = 'happy';
    if (p.released && player === p.shooter) p.hotShot = false;
  }
  const defending = player.side !== g.possession;
  // A second command cannot rewrite an announced result, steal a teammate's
  // shot, or count a loose rebound as a turnover.
  let action, target;
  if (manual && p.released && (!defending || p.pendingUltimate || p.carom || (!g.remaining && ult.kind !== 'guard'))) {
    action = 'boxout';
    target = nearestDefender(player, defending ? p.attack : p.defense);
  } else if (defending) {
    action = p.released && ult.kind === 'guard' ? 'block' : 'steal';
    target = action === 'block' ? p.shooter : p.attack[p.carrier];
  } else {
    action = 'finish';
    if (manual) prepareAwakenedShot(g, player, ult);
    target = p.defender;
  }
  const okRate = computeUltimateOkRate(g, player, ult, { source, target });
  const success = g.ultRand() < okRate;
  const durations = camel ? CAMEL_DURATIONS : DURATIONS;
  const pauseTicks = g.speed !== 1 && g.speed !== 2 ? 0 : camel
    ? Math.min(105, Math.round((durations.omenSec + durations.cutinSec + durations.climaxSec) * 15))
    : rules.cinemaPauseTicks;
  const payload = {
    ultEventId: `ult_${++g.ultEventSeq}`, ultId: ult.id, kind: ult.kind, archetype: ult.archetype,
    choreoId: ult.choreoId, theme: ult.theme, soundId: ult.soundId, playerId: player.id, playerName: player.nameCn,
    playerNameEn: player.nameEn, jerseyNum: player.jersey, pos: player.pos, side: player.side,
    targetId: target.id, targetName: target.nameCn, skillName: ult.nameCn, skillEn: ult.nameEn,
    triggerReason, omenLine: ult.omenLine, art: ult.art, eyeAnchor: ult.eyeAnchor, palette: ult.palette,
    source, success, ...(camel ? camelOutcome(ult, player, target, success) : outcome(p, ult, action, success, target, source)),
    worldOrigin: position(player), targetPos: position(target),
    contextNote: `第${g.quarter}节 · ${g.clock}秒 · ${g.score.home}–${g.score.away}`,
    durations: { ...durations }, awakenedShots: player.hot,
  };
  if (!manual) g.ultCount++;
  g.lastUltTick = g.physicsTick;
  g.ultHistory.push({ ...payload, tick: g.physicsTick, okRate });
  const resolvesShot = action === 'finish' || (action === 'block' && (!manual || success));
  const pending = { ...payload, player, okRate };
  if (resolvesShot) p.pendingUltimate = pending;
  g.activeUltimate = pauseTicks ? payload : null;
  g.ultPauseTicks = pauseTicks;
  if (camel) {
    g.setFoulCall({ kind: 'no_call_camel', offender: player, victim: target, labelCn: '裁判视而不见 · 零吹罚！',
      detailCn: `${player.nameCn}铁肘放倒${target.nameCn}，裁判视而不见零吹罚！`, noCall: true }, Math.max(45, pauseTicks + 25));
  }
  g.emit(events.ULTIMATE, payload);
  g.emit(events.CUTIN, {
    playerId: player.id, playerName: player.nameCn, jerseyNum: player.jersey, side: player.side,
    skillName: ult.nameCn, skillEn: ult.nameEn, desc: ult.desc, art: ult.art,
  });
  if (camel && !resolvesShot) {
    settleCamel(g, pending, target);
    return payload;
  }
  if (!manual) return payload;
  if (resolvesShot) {
    applyUltimateShotOutcome(g);
    return payload;
  }
  if (success && action === 'steal' && p.released) {
    // A shot in flight already counts as an attempt. The blitz traps the
    // putback on the catch, so the steal has a real possession to take away.
    g.settleShot({ made: false, blocked: false, foul: false, recoveredByShooter: true });
  }
  momentum(g, player, success ? 12 : 4);
  g.log('skill', player.side, `${player.nameCn} · ${ult.nameCn} · ${payload.outcomeHeadline}`,
    payload.outcomeDetail, player, payload.statTag);
  if (success && action === 'steal') {
    player.stl++;
    target.tov++;
    recoil(g, player, target, 'body_bump');
    g.nextPossession(player.side, { offTov: true, fast: true, outlet: player, awakening: true, awakenedPlayer: player });
  } else if (success && action === 'boxout') {
    player.boxoutWins++;
    recoil(g, player, target, 'boxout');
  }
  return payload;
}

function settleCamel(g, pending, target) {
  const { player, side, success, okRate, camelRimSign: dir } = pending;
  const manual = pending.source === 'coach_awaken';
  const p = g.play;
  if (side === g.possession) {
    if (success) {
      triggerKnockdown(g, player, target, 'elbow', { duration: 24, pushSpeed: 3.4, contactKind: 'elbow' });
      if (!p.fast) player.fastbreakPts += 2;
    }
    momentum(g, player, success ? 8 : -4);
    return g.settleShot({ made: success, blocked: false, foul: false }, pending);
  }

  if (!success) {
    momentum(g, player, manual ? 4 : -4);
    if (!manual && p.released) return g.settleShot({ made: true, blocked: false, foul: false }, pending);
  } else {
    if (p.released) g.settleShot({ made: false, blocked: false, foul: false, recoveredByShooter: true });
    triggerKnockdown(g, player, target, 'elbow', { duration: 24, pushSpeed: 3.4, contactKind: 'elbow' });
    player.stl++;
    target.tov++;
    player.fga++;
    player.fgm++;
    player.paintPts += 2;
    player.fastbreakPts += 2;
    const xPts = Math.round(clamp(okRate, 0.35, 0.94) * 2 * 100) / 100;
    player.xPts += xPts;
    g.advanced[side].xPts += xPts;
    g.advanced[side].ptsOffTov += 2;
    g.points(player, 2, !manual);
    player.celebrateTicks = 12;
    player.action = 'celebrate';
    player.misses = 0;
    player.mood = 'happy';
    const x = coord(dir * 11.4), z = coord(dir * 0.4);
    g.recordShot({
      id: `s${g.shots.length + 1}`, side, playerId: player.id, playerName: player.nameCn, jersey: player.jersey,
      made: true, points: 2, zone: 'rim', x, z, courtX: x, courtZ: z, quarter: g.quarter, clock: g.clock,
      swish: false, xPts, contestDist: 1.9, openCatch: false, lane: 'middle', buzzerBeater: g.remaining === 0,
      isDunk: true, blocked: false, foul: false, countsAsAttempt: true,
    });
  }
  g.log('skill', side, `${player.nameCn} · ${pending.skillName} · ${pending.outcomeHeadline}`,
    pending.outcomeDetail, player, pending.statTag);
  if (success) g.nextPossession(other(side), {
    inbound: true, awakening: manual, camelStop: true, awakenedPlayer: manual ? player : null,
  });
}

export function applyUltimateShotOutcome(g) {
  const p = g.play;
  const pending = p.pendingUltimate;
  if (!pending) return;
  p.pendingUltimate = null;
  const { player, success } = pending;
  const defending = player.side !== g.possession;
  if (pending.archetype === 'desert_camel') return settleCamel(g, pending, defending ? p.shooter : p.defender);
  if (success) {
    recoil(g, player, defending ? p.shooter : p.defender, defending ? 'block' : 'body_bump');
    momentum(g, player, defending ? 12 : 8);
  } else {
    momentum(g, player, -4);
  }
  const andOne = !defending && success && !p.three && pending.archetype === 'iso_bulldoze';
  g.settleShot({ made: defending ? !success : success, blocked: defending && success, foul: andOne }, pending);
}

export function triggerCoachAwaken(g, playerId, actorSide = 'home') {
  const side = actorSide === 'away' ? 'away' : 'home';
  if (g.play.freeThrow || g.play.pendingFreeThrow) fail('罚球期间无法发动王牌觉醒');
  const lineup = g.lineups[side];
  let player;
  if (playerId == null) {
    const standing = lineup.filter(a => !a.knockdownTicks && !a.getUpTicks && !a.fouledOut)
      .sort((a, b) => b.energy - a.energy);
    player = standing.find(a => evaluateManualUltimateState(g, a).ultManualAllowed)
      ?? standing.find(a => getUltimateForPlayer(a).triggerMode === 'manual_or_auto')
      ?? standing[0];
  } else {
    player = lineup.find(a => a.id === playerId);
  }
  return resolveUltimate(g, player, player ? getUltimateForPlayer(player) : null, {
    source: 'coach_awaken', triggerReason: '教练指令 · 王牌觉醒', actorSide: side,
  });
}
