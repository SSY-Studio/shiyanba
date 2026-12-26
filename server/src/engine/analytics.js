import { OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, MATCH_RULES, PHYSICS_SIM } from '../../../shared/basketball-constants.js';
import { clamp } from './tacticsMath.js';

const round = n => Math.round(n * 100) / 100;
const pct = (n, d) => d ? Math.round(n * 1000 / d) / 10 : 0;
const base = { corner:0.385, three:0.355, rim:0.635, paint:0.43, mid:0.415 };
const bucketTicks = 10 * PHYSICS_SIM.tickHz;

export function initAnalytics(g) {
  const counters = () => ({ xPts:0, secondChancePts:0, ptsOffTov:0, benchPts:0, screenContacts:0, contests:0, biggestLead:0 });
  const lanes = () => ({ left:0, middle:0, right:0 });
  g.advanced = { home:counters(), away:counters() };
  g.lanes = { home:lanes(), away:lanes() };
  g.lastLeader = null;
  g.leadChanges = 0;
  g.ties = 0;
  g.momentumSeries = [];
  g.recentShots = [];
}

export function laneFor(z, dir) {
  return Math.abs(z) < 2.2 ? 'middle' : z * dir < 0 ? 'left' : 'right';
}

export function shotQuality(zone, distance, skill, openCatch, screened, fast, dunk) {
  const space = distance >= 2.6 ? 0.065 : distance >= 1.8 ? 0.03 : distance >= 1 ? -0.025 : -0.098;
  return clamp(base[zone] + space + (skill - 82) * 0.0031 + (openCatch ? 0.035 : 0)
    + (screened ? 0.024 : 0) + (fast ? 0.065 : 0) + (dunk ? 0.17 : 0), 0.12, 0.94);
}

export function trackShot(g, shot) {
  const { xPts, contestDist, openCatch, lane, zone, made, points, x, z, side, playerId,
    playerName, jersey, quarter, clock, isDunk } = shot;
  if (g.recentShots.length >= 24) g.recentShots.shift();
  g.recentShots.push({ xPts, contestDist, openCatch, lane, zone, made, points, x, z, courtX:x, courtZ:z,
    side, playerId, playerName, jersey, quarter, clock, isDunk });
}

export function trackLead(g) {
  const margin = g.score.home - g.score.away;
  if (!margin) {
    g.ties++;
    return;
  }
  const leader = margin > 0 ? 'home' : 'away';
  if (g.lastLeader && g.lastLeader !== leader) g.leadChanges++;
  g.lastLeader = leader;
  g.advanced[leader].biggestLead = Math.max(g.advanced[leader].biggestLead, Math.abs(margin));
}

const priority = { foul:1, '3pt':2, dunk:3, run:4, timeout:5 };

export function samplePressure(g, icon, side) {
  // Buckets are (t-10, t]. Replace the current point rather than mutate an
  // earlier snapshot. Keep the highest-priority milestone in a busy bucket.
  const tSec = Math.max(1, Math.ceil(g.elapsed / bucketTicks)) * 10;
  const series = g.momentumSeries;
  const last = series[series.length - 1];
  const point = { tSec, quarter:g.quarter, val:Math.round(clamp(g.momentum, -100, 100)) || 0 };
  if (last?.tSec === tSec) {
    if (last.icon && (!icon || priority[last.icon] >= priority[icon])) {
      icon = last.icon;
      side = last.side;
    }
    series.pop();
  }
  if (icon) { point.icon = icon; point.side = side; }
  series.push(point);
  if (series.length > 90) series.shift();
}

function channels({ left, middle, right }) {
  const total = left + middle + right;
  if (!total) return { left:33, middle:34, right:33 };
  const l = Math.round(100 * left / total), r = Math.min(100 - l, Math.round(100 * right / total));
  return { left:l, middle:100 - l - r, right:r };
}

function advancedStats(counters, stats) {
  return { ...counters, xPts:round(counters.xPts), efgPct:pct(stats.fgm + 0.5 * stats.tpm, stats.fga),
    tsPct:pct(stats.pts, 2 * (stats.fga + 0.44 * stats.fta)), paintPts:stats.paintPts, fastbreakPts:stats.fastbreakPts };
}

function winProbability(g, net, final) {
  const seconds = g.remaining / PHYSICS_SIM.tickHz + Math.max(0, MATCH_RULES.quarters - g.quarter) * MATCH_RULES.quarterSeconds;
  const fraction = seconds / (MATCH_RULES.quarters * MATCH_RULES.quarterSeconds);
  const margin = g.score.home - g.score.away;
  const adjusted = margin + (g.possession === 'home' ? 0.6 : -0.6) + g.momentum * 0.026 + net * fraction * 0.36;
  const home = final ? (margin > 0 ? 100 : 0) : Math.round(1000 / (1 + Math.exp(-3 * adjusted / Math.sqrt(seconds + 12)))) / 10;
  return { home, away:Math.round((100 - home) * 10) / 10 };
}

export function liveAnalytics(g, home, away, matchup, final = false) {
  const homePlay = g.activeTactics.home.offensePlay, awayScheme = g.activeTactics.away.defenseScheme;
  const advanced = { home:advancedStats(g.advanced.home, home), away:advancedStats(g.advanced.away, away) };
  return {
    xPts:{ home:advanced.home.xPts, away:advanced.away.xPts },
    winProb:winProbability(g, matchup.netRating, final),
    momentumSeries:g.momentumSeries.slice(),
    attackZones:{ home:channels(g.lanes.home), away:channels(g.lanes.away) },
    advanced, leadChanges:g.leadChanges, ties:g.ties, recentShots:g.recentShots.slice(),
    tacticalEdge:{
      label:matchup.matchupLabelCn, deltaPct:round(matchup.matchupDelta * 100), advantage:matchup.matchupAdvantage,
      homePlay, homePlayCn:OFFENSIVE_PLAYS[homePlay].nameCn, awayScheme, awaySchemeCn:DEFENSIVE_SCHEMES[awayScheme].nameCn,
      summaryCn:matchup.summaryCn,
    },
  };
}
