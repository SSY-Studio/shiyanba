import { COURT_SIM, ULTIMATE_RULES as rules, getUltimateForPlayer } from '../../../shared/basketball-constants.js';
import { WS_SERVER_EVENTS as events } from '../../../shared/protocol.js';
import { fail } from '../db/store.js';
import { clamp, getFatigueMultiplier, seededRandom } from './tacticsMath.js';
import { recoil, resolveCollisions } from './physics.js';
import { nearestDefender } from './court.js';

const DURATIONS = { omenSec: 1.15, cutinSec: 1.45, climaxSec: 2.25, landSec: 0.95, totalSec: 5.8 };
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
      if (star && p.contestDist <= 2.5) return '贴身防守下变向突破';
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
      return;
    case 'putback_quake':
      if (p.oreb) return '前场篮板，二次起跳';
      if (star && inside && (tight || p.attack.some(a => a.misses > 0))) {
        return tight ? '比分紧咬，内线强攻' : '队友投失后冲抢篮下';
      }
      return;
    case 'chasedown_fortress':
      if (inside && (distance(player, p.shooter) <= 4.8 ||
        Math.hypot(player.x - p.dir * COURT_SIM.hoopOffsetFromCenter, player.z) <= 3.2)) {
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
      if (p.contestDist <= 2.6) return '迎着贴防后撤跳投';
      if (p.offense === 'five_out') return '五外拉开，后撤出手';
      return;
    case 'iso_bulldoze':
      if (p.three) return;
      if (p.offense === 'iso_clutch') return '强侧拉开，王牌单打';
      if (p.contestDist <= 2.2) return '顶住贴防，强攻出手';
      if (g.quarter >= 3) return '下半场王牌接管进攻';
  }
}

function canTrigger(g) {
  return g.ultCount < rules.maxPerMatch && g.physicsTick - g.lastUltTick >= rules.cooldownTicks &&
    g.play.released && !g.play.carom && !g.play.pendingUltimate;
}

export function evaluateAutoUltimate(g) {
  const p = g.play;
  if (!canTrigger(g)) return;
  const candidates = [p.shooter];
  if (p.passer && p.passer !== p.shooter && getUltimateForPlayer(p.passer).archetype === 'symphony_dime') {
    candidates.push(p.passer);
  }
  for (const d of p.defense) if (d.ultKind === 'guard') candidates.push(d);
  for (const player of candidates) {
    if (player.stamina < 25) continue;
    const ult = getUltimateForPlayer(player);
    if ((ult.kind === 'guard') !== (player.side !== g.possession)) continue;
    const triggerReason = when(g, player, ult);
    if (!triggerReason) continue;
    // Keep the first two highlights likely even in a slow game, then taper
    // repeat appearances without forcing a trigger in an ineligible possession.
    const pace = g.ultCount < 2 ? (g.quarter >= 3 ? 2 : 1) : g.ultCount < 4 ? 0.7 : 0.24;
    let weight = (ult.playerId ? 0.05 : 0.022) * pace;
    if (ult.playerId && ult.archetype === 'deep_three_arrow' && (p.openCatch || g.quarter >= 4 ||
      Math.abs(g.score.home - g.score.away) <= 6)) weight *= 1.4;
    if (g.ultRand() < weight) {
      return resolveUltimate(g, player, ult, { source: 'auto', triggerReason });
    }
  }
}

function rating(r, ult) {
  switch (ult.archetype) {
    case 'deep_three_arrow':
    case 'stepback_dagger': return r.sht;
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
  p.dunk = ult.archetype === 'tomahawk_slam' || ult.archetype === 'putback_quake' || Boolean(ult.putbackOnAttack);
  g.measureRelease(true);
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

export function resolveUltimate(g, player, ult, { source, triggerReason }) {
  const p = g.play;
  const manual = source === 'coach_awaken';
  if (!manual && !canTrigger(g)) return;
  if (manual) {
    if (!g.lineups.home.includes(player) || player.fouledOut || player.energy < rules.awakenCost) {
      fail('王牌觉醒需要场上球员积累至少 75 点能量');
    }
    player.energy -= rules.awakenCost;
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
  const payload = {
    ultEventId: `ult_${++g.ultEventSeq}`, ultId: ult.id, kind: ult.kind, archetype: ult.archetype,
    theme: ult.theme, soundId: ult.soundId, playerId: player.id, playerName: player.nameCn,
    playerNameEn: player.nameEn, jerseyNum: player.jersey, pos: player.pos, side: player.side,
    targetId: target.id, targetName: target.nameCn, skillName: ult.nameCn, skillEn: ult.nameEn,
    triggerReason, omenLine: ult.omenLine, art: ult.art, eyeAnchor: ult.eyeAnchor, palette: ult.palette,
    source, success, ...outcome(p, ult, action, success, target, source),
    worldOrigin: position(player), targetPos: position(target),
    contextNote: `第${g.quarter}节 · ${g.clock}秒 · ${g.score.home}–${g.score.away}`,
    durations: { ...DURATIONS }, awakenedShots: player.hot,
  };
  if (!manual) g.ultCount++;
  g.lastUltTick = g.physicsTick;
  g.ultHistory.push({ ...payload, tick: g.physicsTick, okRate });
  const resolvesShot = action === 'finish' || (action === 'block' && (!manual || success));
  if (resolvesShot) p.pendingUltimate = { ...payload, player };
  if (g.speed === 1 || g.speed === 2) {
    g.activeUltimate = payload;
    g.ultPauseTicks = rules.cinemaPauseTicks;
  }
  g.emit(events.ULTIMATE, payload);
  g.emit(events.CUTIN, {
    playerId: player.id, playerName: player.nameCn, jerseyNum: player.jersey, side: player.side,
    skillName: ult.nameCn, skillEn: ult.nameEn, desc: ult.desc, art: ult.art,
  });
  if (!manual) return payload;
  if (resolvesShot) {
    applyUltimateShotOutcome(g);
    return payload;
  }
  if (success && action === 'steal' && p.released) {
    // A shot in flight already counts as an attempt. The blitz traps the
    // putback on the catch, so the steal has a real possession to take away.
    g.settleShot({ made: false, blocked: false, foul: false });
    target.reb++;
    target.oreb++;
    g.log('rebound', target.side, `${target.nameCn}抢到前场篮板`, '落地时遭遇夹击。', target);
  }
  momentum(g, player, success ? 12 : 4);
  g.log('skill', player.side, `${player.nameCn} · ${ult.nameCn} · ${payload.outcomeHeadline}`,
    payload.outcomeDetail, player, payload.statTag);
  if (success && action === 'steal') {
    player.stl++;
    target.tov++;
    recoil(g, player, target, 'body_bump');
    g.nextPossession(player.side, { offTov: true, fast: true, outlet: player, awakening: true });
  } else if (success && action === 'boxout') {
    player.boxoutWins++;
    recoil(g, player, target, 'boxout');
  }
  return payload;
}

export function applyUltimateShotOutcome(g) {
  const p = g.play;
  const pending = p.pendingUltimate;
  if (!pending) return;
  p.pendingUltimate = null;
  const { player, success } = pending;
  const defending = player.side !== g.possession;
  if (success) {
    recoil(g, player, defending ? p.shooter : p.defender, defending ? 'block' : 'body_bump');
    momentum(g, player, defending ? 12 : 8);
  } else {
    momentum(g, player, -4);
  }
  const andOne = !defending && success && !p.three && pending.archetype === 'iso_bulldoze';
  g.settleShot({ made: defending ? !success : success, blocked: defending && success, foul: andOne }, pending);
}

export function triggerCoachAwaken(g, playerId) {
  const player = playerId == null ? g.lineups.home.reduce((a, b) => a.energy >= b.energy ? a : b)
    : g.lineups.home.find(a => a.id === playerId);
  return resolveUltimate(g, player, getUltimateForPlayer(player), {
    source: 'coach_awaken', triggerReason: '教练指令 · 王牌觉醒',
  });
}
