import { escapeHtml as esc, formatClock, ratingTierClass } from './coreHelpers.js';

const sides = ['home', 'away'];
const lanes = ['left', 'middle', 'right'];
const positions = ['PG', 'SG', 'SF', 'PF', 'C'];
const num = (value, fallback = 0) => value != null && Number.isFinite(+value) ? +value : fallback;
const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, v));
const round = (v) => Math.round(v * 10) / 10;
const pct = (a, b) => b ? round(a * 100 / b) : 0;
const bySide = (fn) => ({ home: fn('home'), away: fn('away') });
const list = (items) => Array.isArray(items) ? items.filter(Boolean) : [];
const isThree = (s) => +s.points === 3 || /three|corner|3pt|三分/i.test(s.zone);
const playerName = (p) => p.nameCn || p.playerName || p.name?.replace(/^#\d+\s*/, '') || '—';
const jersey = (p) => p.num ?? p.jerseyNum ?? p.jersey ?? p.name?.match(/^#(\d+)/)?.[1] ?? '–';
const zoneLabels = { three: '弧顶三分', corner: '底角三分', mid: '中距离', paint: '油漆区', rim: '篮下' };

// Historical reports may contain only selected shots. Extrapolate their mean
// quality to the recorded attempts, then account for trips to the line.
export function shotValue(s) {
  const quality = s.isDunk ? 0.88 : ({ rim: 0.635, paint: 0.43, mid: 0.415, corner: 0.385 })[s.zone];
  return num(s.xPts ?? s.xPTS, (isThree(s) ? 3 : 2) * (quality ?? (isThree(s) ? 0.355 : 0.48)));
}

function estimatePoints(shots, stats, points) {
  shots = shots.filter((shot) => shot.countsAsAttempt !== false);
  if (!shots.length && !stats.fga && !stats.fta) return points;
  const value = shots.length ? shots.reduce((sum, s) => sum + shotValue(s), 0) / shots.length : 1.02;
  return round(value * Math.max(shots.length, num(stats.fga)) + num(stats.fta) * 0.76);
}

// The compact HUD only needs scores, probabilities and expected points.
export function scoreMetrics(source = {}, shots = source.shots || source.liveAnalytics?.recentShots || []) {
  const live = source.liveAnalytics || source;
  const sb = source.scoreboard || {};
  const score = bySide((side) => num(source.score?.[side] ?? sb[side + 'Score'] ?? sb[side]?.score ??
    source[side + 'Score'] ?? source[side + 'Pts'] ?? source[side + 'Stats']?.pts));
  const xEstimated = {};
  const xPts = bySide((side) => {
    const stats = source[side + 'Stats'] || {};
    const value = live.xPts?.[side] ?? live.xPTS?.[side] ?? source.xPts?.[side] ?? source.xPTS?.[side] ??
      stats.xPts ?? stats.xPTS ?? live.advanced?.[side]?.xPts;
    xEstimated[side] = value == null;
    return value != null ? num(value) : estimatePoints(shots.filter((s) => s?.side === side), stats, score[side]);
  });
  const prob = live.winProb ?? source.winProb ?? {};
  const given = prob.home != null || prob.away != null;
  const scale = Math.max(num(prob.home), num(prob.away)) <= 1 ? 100 : 1;
  const margin = score.home - score.away;
  const fallback = source.scoreboard && margin ? (margin > 0 ? 100 : 0) : 100 / (1 + Math.exp(-margin / 9));
  const home = round(clamp(!given ? fallback : prob.home != null ? num(prob.home) * scale : 100 - num(prob.away) * scale));
  return { homePts: score.home, awayPts: score.away, xPts, xEstimated,
    winProb: { home, away: round(100 - home) }, winEstimated: !given && !source.scoreboard };
}

function shotLane(s) {
  const z = num(s.courtZ ?? s.z) * (num(s.courtX ?? s.x) < 0 ? -1 : 1);
  return s.lane || (Math.abs(z) < 2.2 ? 'middle' : z < 0 ? 'left' : 'right');
}

function channels(raw, shots) {
  if (raw && lanes.every((key) => raw[key] != null)) {
    return Object.fromEntries(lanes.map((key) => [key, clamp(num(raw[key]))]));
  }
  if (!shots.length) return { left: 0, middle: 0, right: 0 };
  const share = (lane) => Math.round(shots.filter((s) => shotLane(s) === lane).length * 100 / shots.length);
  const left = share('left');
  const right = Math.min(100 - left, share('right'));
  return { left, middle: 100 - left - right, right };
}

function periodClock(ev) {
  const clock = String(ev.clock ?? '');
  const overtime = clock.match(/^OT(\d+)/);
  const q = num(ev.quarter ?? clock.match(/^Q(\d+)/)?.[1], overtime ? 4 + Number(overtime[1]) : 1);
  const parts = clock.match(/(\d+):(\d+)/);
  const seconds = parts ? Number(parts[1]) * 60 + Number(parts[2]) : num(ev.clock ?? ev.clockSec);
  return { q, seconds };
}

function estimatePressure(source) {
  const sb = source.scoreboard || source;
  const split = sb.quarterScores ?? source.quarterScores;
  const quarters = list(sb.quarters ?? source.quarters ?? (Array.isArray(split) ? split :
    split?.home?.map((home, i) => ({ home, away: split.away?.[i] }))));
  const events = list(source.timeline);
  if (!quarters?.length && !events.length) return [];
  const periods = Math.max(quarters.length, ...events.map((e) => periodClock(e).q));
  const series = [];
  let pressure = 0;
  for (let q = 1; q <= periods; q++) {
    const row = quarters?.[q - 1] || {};
    const diff = num(row.home ?? row.a ?? row[0]) - num(row.away ?? row.b ?? row[1]);
    const length = q > 4 ? 60 : 180;
    const buckets = Array(length / 10).fill(0);
    for (const ev of events) {
      const { q: period, seconds } = periodClock(ev);
      if (period !== q || !ev.side) continue;
      const slot = clamp(Math.floor((length - seconds) / 10), 0, buckets.length - 1);
      buckets[slot] += (ev.side === 'home' ? 1 : -1) * num(ev.points, 1);
    }
    buckets.forEach((impulse, i) => {
      const trend = diff * (1 + 0.45 * Math.sin((i + 1) * 0.86));
      pressure = clamp(pressure * 0.74 + trend + impulse * 10, -100, 100);
      series.push({ tSec: (series.length + 1) * 10, quarter: q, val: Math.round(pressure) });
    });
  }
  return series;
}

function lineup(source, side) {
  const box = list(source.boxScoreBySide?.[side] ?? (source.boxScore || source.box_score)?.filter?.((p) => p.side === side));
  const live = source[side + 'Players'] ?? source.players?.[side] ??
    (Array.isArray(source.players) ? source.players.filter((p) => p.side === side) : null);
  const players = list(live ?? box).map((p) => ({ ...p.stats, ...p, side }));
  if (!live) players.sort((a, b) => Number(!!b.isStarter) - Number(!!a.isStarter));
  const bench = source[side + 'Bench'] ?? source.bench?.[side];
  return { five: players.slice(0, 5), bench: bench ? list(bench).map((p) => ({ ...p.stats, ...p, side })) : players.slice(5) };
}

function teamStats(source, side, players, bench, points) {
  const live = source.liveAnalytics || source;
  const totals = {};
  for (const key of ['fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'reb', 'oreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'paintPts', 'fastbreakPts']) {
    totals[key] = players.reduce((sum, p) => sum + num(p[key] ?? (key === 'pf' ? p.fouls : null)), 0);
  }
  if (!players.some((p) => p.fouls != null || p.pf != null)) totals.pf = source.teamFouls?.[side];
  const labels = { 投篮命中率: 'fgPct', 三分命中率: 'tpPct', 罚球命中率: 'ftPct', 篮板: 'reb',
    进攻篮板: 'oreb', 助攻: 'ast', 抢断: 'stl', 盖帽: 'blk', 失误: 'tov', 内线得分: 'paintPts', 犯规: 'pf' };
  Object.assign(totals, source[side + 'Stats']);
  for (const row of list(source.tugStats ?? source.tug_stats)) {
    const key = row.key ?? labels[row.label ?? row.name];
    if (key) totals[key] = num(row[side] ?? row[side === 'home' ? 'a' : 'b'], totals[key]);
  }
  const t = { ...totals, ...source.advanced?.[side], ...live.advanced?.[side] };
  return {
    ...t,
    fgPct: t.fgPct ?? pct(t.fgm, t.fga), tpPct: t.tpPct ?? pct(t.tpm, t.tpa),
    ftPct: t.ftPct ?? pct(t.ftm, t.fta), efgPct: t.efgPct ?? pct(t.fgm + 0.5 * t.tpm, t.fga),
    tsPct: t.tsPct ?? pct(points, 2 * (t.fga + 0.44 * t.fta)),
    benchPts: t.benchPts ?? bench.reduce((sum, p) => sum + num(p.pts), 0),
    fouls: t.fouls ?? t.pf,
  };
}

export function normalizeLiveAnalytics(source = {}) {
  const live = source.liveAnalytics || source;
  const shots = list(source.shots ?? live.recentShots ?? source.recentShots);
  const metrics = scoreMetrics(source, shots);
  const rosters = bySide((side) => lineup(source, side));
  const advanced = bySide((side) => {
    const { five, bench } = rosters[side];
    return teamStats(source, side, [...five, ...bench], bench, metrics[side + 'Pts']);
  });
  const momentum = list(live.momentumSeries ?? source.momentumSeries);
  return {
    ...metrics, advanced, shots,
    homePlayers: rosters.home.five, awayPlayers: rosters.away.five,
    homeBench: rosters.home.bench, awayBench: rosters.away.bench,
    momentumSeries: momentum.length ? momentum : estimatePressure(source),
    momentumEstimated: !momentum.length,
    attackZones: bySide((side) => channels(live.attackZones?.[side] ?? source.attackZones?.[side],
      shots.filter((s) => s.side === side))),
    tacticalEdge: live.tacticalEdge ?? source.tacticalEdge ?? {},
    leadChanges: live.leadChanges ?? source.leadChanges ?? live.advanced?.leadChanges,
    ties: live.ties ?? source.ties ?? live.advanced?.ties,
  };
}

export function renderMomentumWaveSVG(series, {
  homeColor = '#1b56e0', awayColor = '#e2311f', width = 390, height = 112,
} = {}) {
  const data = list(series);
  const periods = Math.max(4, ...data.map((p) => num(p.quarter)));
  const duration = 720 + (periods - 4) * 60;
  const zero = (height - 18) / 2;
  const amplitude = zero - 9;
  const inner = width - 12;
  const step = inner / (duration / 10);
  const icons = { '3pt': '三分', dunk: '扣篮', run: '连续得分', timeout: '暂停', foul: '犯规' };
  const markers = [];
  const tips = [];
  const bars = data.map((p, i) => {
    const value = clamp(num(p.val), -100, 100);
    const x = clamp(6 + num(p.tSec, (i + 1) * 10) * inner / duration - step / 2, 6, width - 6);
    const y = zero - amplitude * value / 100;
    const title = esc(`Q${p.quarter || 1} · ${num(p.tSec, (i + 1) * 10)}s · ${icons[p.icon] || '攻势'} ${value > 0 ? '+' : ''}${value}`);
    if (icons[p.icon]) {
      // Stagger neighboring milestones, keeping a thin leader to the exact bar tip.
      const dir = value >= 0 ? -1 : 1;
      const start = clamp(y + dir * 5, 5, 2 * zero - 5);
      let cy = start;
      const overlaps = (v) => tips.some((tip) => Math.abs(tip.x - x) < 9 && Math.abs(tip.y - v) < 9);
      if (overlaps(cy)) {
        for (const offset of [10, 20, -10, 30, -20]) {
          const next = start + dir * offset;
          if (next < 5 || next > 2 * zero - 5 || (next - zero) * dir < 5 || overlaps(next)) continue;
          cy = next;
          break;
        }
        markers.push(`<path d="M${x} ${y}V${cy}" stroke="#ffd34d" stroke-width=".8"/>`);
      }
      tips.push({ x, y: cy });
      markers.push(`<g><title>${title}</title><circle cx="${x}" cy="${cy}" r="4.3" stroke="#090e24" fill="${p.icon === 'foul' ? '#ef4a2a' : '#ffd34d'}"/>
        <text x="${x}" y="${cy + 2.5}" fill="#090e24" font-size="7.5">${({ '3pt': '3', dunk: '★', run: '↑', timeout: 'T', foul: '!' })[p.icon]}</text></g>`);
    }
    return `<rect x="${x - step / 2}" y="${Math.min(y, zero)}" width="${Math.max(1, step - 1)}" height="${Math.abs(y - zero)}" fill="${esc(value >= 0 ? homeColor : awayColor)}"><title>${title}</title></rect>`;
  });
  const labels = Array.from({ length: periods }, (_, i) => {
    const start = Math.min(i, 4) * 180 + Math.max(0, i - 4) * 60;
    const x = 6 + start * inner / duration;
    return `<path d="M${x} 4 V${zero * 2}" stroke="#fbf0d93b"/>
      <text x="${x + (i < 4 ? 90 : 30) * inner / duration}" y="${height - 4}" fill="#c6cfec">${i < 4 ? 'Q' + (i + 1) : 'OT' + (i - 3)}</text>`;
  });
  return `<svg class="pro-wave" viewBox="0 0 ${width} ${height}" role="img" aria-label="比赛攻势，主队向上、客队向下" text-anchor="middle" font-size="11">
    <path d="M6 ${zero - amplitude / 2} H${width - 6} M6 ${zero + amplitude / 2} H${width - 6}" stroke="#fbf0d942" stroke-dasharray="3 4"/>
    ${labels.join('')}<g shape-rendering="crispEdges">${bars.join('')}</g>
    <path d="M6 ${zero} H${width - 6}" stroke="#fbf0d9" opacity=".84"/>${markers.join('')}
  </svg>`;
}

function legend({ homeName = '主队', awayName = '客队' }, title) {
  return `<div class="pro-legend"><b>${esc(homeName)}</b><span>${title}</span><b>${esc(awayName)}</b></div>`;
}

function splitBar(home, marker = false) {
  return `<div class="pro-split${marker ? ' with-marker' : ''}"><i style="width:${clamp(home)}%"></i></div>`;
}

export function renderWinProbAndXptsHTML(data, { homeName = '主队', awayName = '客队', compact = false } = {}) {
  const { winProb: win, tacticalEdge: edge = {} } = data;
  const delta = round(num(edge.deltaPct));
  const cards = sides.map((side) => {
    const actual = data[side + 'Pts'];
    const expected = data.xPts[side];
    const diff = round(actual - expected);
    return `<div><b>${actual} <small>PTS</small></b><span>${data.xEstimated?.[side] ? '≈ ' : ''}${expected.toFixed(1)} xPTS</span>
      <strong class="${diff < 0 ? 'negative' : 'positive'}">${diff > 0 ? '+' : ''}${diff.toFixed(1)}</strong></div>`;
  }).join('');
  const play = edge.homePlayCn || edge.homePlay;
  const scheme = edge.awaySchemeCn || edge.awayScheme;
  return `<section class="pro-block pro-outlook ${compact ? 'compact' : ''}">
    ${legend({ homeName, awayName }, data.winEstimated ? '估算胜率' : '胜率 WIN %')}
    <div class="pro-odds"><b>${win.home}%</b><b>${win.away}%</b></div>${splitBar(win.home, true)}
    <div class="pro-xpts">${cards}</div>
    ${compact || !(play || scheme || edge.label) ? '' : `<div class="pro-edge">
      <span>${esc(play || '主队进攻')} <small>VS</small> ${esc(scheme || '客队防守')}</span>
      <b>${esc(edge.label || '战术对位')}${edge.deltaPct == null ? '' : ` · ${delta > 0 ? '+' : ''}${delta}% ${delta > 0 ? '优势' : delta < 0 ? '劣势' : '均势'}`}</b>
      ${splitBar(50 + delta)}
    </div>`}
  </section>`;
}

export function renderMomentumHTML(data, names) {
  const kpis = [['paintPts', '禁区得分'], ['fastbreakPts', '快攻得分'], ['screenContacts', '掩护碰撞'],
    ['biggestLead', '最大领先'], ['contests', '干扰投篮']];
  return `<div class="pro-summary">
    <section class="pro-block">
      ${legend(names, data.momentumEstimated ? '攻势走势 · 估算' : '攻势走势 MOMENTUM')}
      ${renderMomentumWaveSVG(data.momentumSeries)}
      <div class="pro-record">交替领先 <b>${num(data.leadChanges, '—')}</b> 次 <i></i> 战平 <b>${num(data.ties, '—')}</b> 次</div>
    </section>
    ${renderWinProbAndXptsHTML(data, names)}
    <div class="pro-kpis">${kpis.map(([key, label]) => `<div><span>${label}</span><b>${num(data.advanced.home[key], '—')} <em>–</em> ${num(data.advanced.away[key], '—')}</b></div>`).join('')}</div>
  </div>`;
}

const statGroups = [
  ['投篮与预期得分', [['fgPct', '投篮命中率 FG%'], ['tpPct', '三分命中率 3P%'], ['ftPct', '罚球命中率 FT%'],
    ['efgPct', '有效命中率 eFG%'], ['tsPct', '真实命中率 TS%'], ['xPts', '预期得分 xPTS']]],
  ['内线与快攻', [['paintPts', '禁区得分'], ['fastbreakPts', '快攻得分'], ['secondChancePts', '二次进攻'],
    ['ptsOffTov', '失误转化'], ['benchPts', '替补得分']]],
  ['对抗与团队', [['reb', '总篮板 (前板)'], ['ast', '助攻'], ['stl', '抢断'], ['blk', '盖帽'],
    ['screenContacts', '掩护碰撞'], ['fouls', '犯规'], ['tov', '失误']]],
];

export function renderGroupedFotMobStatsHTML(data, names = {}) {
  function row([key, label]) {
    const t = data.advanced;
    const values = bySide((side) => key === 'xPts' ? data.xPts[side] : t[side][key]);
    const { home, away } = values;
    const lower = key === 'fouls' || key === 'tov';
    const lead = home == null || away == null || home === away ? '' : (home > away) !== lower ? 'home' : 'away';
    const chip = (side) => {
      const v = values[side];
      let text = v == null ? '—' : String(round(num(v)));
      if (key === 'reb') text += ` (${num(t[side].oreb)})`;
      if (key === 'xPts') text = (data.xEstimated?.[side] ? '≈ ' : '') + num(v).toFixed(1);
      if (key.endsWith('Pct') && v != null) text += '%';
      return `<b class="${lead === side ? 'lead-' + side : ''}">${text}</b>`;
    };
    return `<div class="pro-stat"><div>${chip('home')}<span>${label}</span>${chip('away')}</div>
      ${splitBar(home + away ? pct(home, home + away) : 50)}</div>`;
  }
  return `${legend(names, '全队对比')}<div class="pro-groups">${statGroups.map(([title, rows]) =>
    `<section class="pro-block"><h3 class="bc-section-title">${title}</h3>${rows.map(row).join('')}</section>`).join('')}</div>`;
}

const courtLines = `<g fill="none" stroke="#fbf0d982" stroke-width="1.4">
  <rect x="8" y="8" width="374" height="234"/>
  <path d="M135 8v97h120V8" fill="#4c8dff1a"/><circle cx="195" cy="105" r="31"/>
  <path d="M30 8v52C83 190 307 190 360 60V8 M171 242a24 24 0 0 1 48 0"/>
  <path d="M177 25h36M170 35a25 25 0 0 0 50 0"/>
  <circle cx="195" cy="35" r="6" stroke="#ffd34d" stroke-width="2"/>
</g>`;

function filterShots(shots, side, id) {
  return list(shots).filter((s) => s.countsAsAttempt !== false && (side === 'all' || s.side === side) &&
    (id === 'all' || String(s.playerId ?? s.player ?? s.playerName) === String(id)));
}

export function renderHalfCourtShotMapSVG(shots, {
  filterSide = 'all', filterPlayerId = 'all', width = 390, height = 250,
} = {}) {
  const marks = filterShots(shots, filterSide, filterPlayerId).map((s) => {
    const metric = s.courtZ != null || s.z != null;
    const z = num(s.courtZ ?? s.z) * (num(s.courtX ?? s.x) < 0 ? -1 : 1);
    const x = metric ? 195 + z * 374 / 15 : 8 + num(s.x, 50) * 3.74;
    const y = metric ? 8 + (14 - Math.abs(num(s.courtX ?? s.x))) * 234 / 14 : 8 + num(s.y, 35) * 2.34;
    const tip = `${s.playerName || s.name || '球员'} · ${zoneLabels[s.zone] || s.zone || '投篮'} · ${s.made ? '命中' : '未中'} ${num(s.points)} 分 · ${s.xPts == null ? '≈' : ''}${shotValue(s).toFixed(2)} xPTS`;
    return `<g transform="translate(${clamp(x, 14, 376).toFixed(1)} ${clamp(y, 14, 236).toFixed(1)})"><title>${esc(tip)}</title>
      ${s.made ? '<circle r="5.3" fill="#4ade80" stroke="#0d1430" stroke-width="1.7"/>' :
        '<path d="M-4 -4L4 4M-4 4L4 -4" stroke="#fb7185" stroke-width="2.7" stroke-linecap="round"/>'}</g>`;
  });
  return `<svg class="pro-map" viewBox="0 0 ${width} ${height}" role="img" aria-label="半场投篮分布，共 ${marks.length} 次出手">
    <g transform="scale(${width / 390} ${height / 250})"><rect width="390" height="250" fill="#111c3f"/>${courtLines}${marks.join('')}</g></svg>`;
}

export function renderAttackZonesSVG(attackZones, { homeName = '主队', awayName = '客队' } = {}) {
  return `<svg class="pro-channels" viewBox="0 0 390 228" role="img" aria-label="${esc(homeName)}与${esc(awayName)}的进攻通道" text-anchor="middle">
    <rect width="390" height="228" fill="#111c3f"/>
    <g transform="scale(1 .9)" opacity=".4">${courtLines}</g>
    <path d="M130 5V223M260 5V223" stroke="#fbf0d969" stroke-dasharray="4 4"/>
    ${lanes.map((key, i) => {
      const home = clamp(num(attackZones?.home?.[key]));
      const away = clamp(num(attackZones?.away?.[key]));
      const h = 52 + home * 0.76;
      const w = 23 + home * 0.25;
      return `<g transform="translate(${65 + i * 130},0)">
        <text y="23" fill="#fbf0d9" font-size="13">${['左翼 LEFT', '中路 PAINT', '右翼 RIGHT'][i]}</text>
        <path d="M0 ${158 - h} L${w + 12} ${186 - h} H${w} V158 H${-w} V${186 - h} H${-w - 12}Z" fill="#1b56e0" fill-opacity="${0.46 + home * 0.0054}" stroke="#4c8dff" stroke-width="2"/>
        <text y="151" font-size="23" fill="#fbf0d9">${home}%</text>
        <rect x="-46" width="92" y="178" height="29" fill="#e2311f" rx="3"/>
        <text y="199" font-size="19" fill="#fbf0d9">${away}%</text>
      </g>`;
    }).join('')}</svg>`;
}

export function renderShotsHTML(data, names, side = 'all', id = 'all', playerFilter = false) {
  const allShots = filterShots(data.shots, side, 'all');
  const selected = id === 'all' ? allShots : filterShots(allShots, side, id);
  const made = selected.filter((s) => s.made).length;
  const threes = selected.filter(isThree);
  const expected = selected.reduce((v, s) => v + shotValue(s), 0);
  const players = new Map();
  for (const s of allShots) {
    const key = s.playerId ?? s.player ?? s.playerName;
    if (key == null) continue;
    const p = players.get(String(key)) || { name: s.playerName || s.name || key, made: 0, att: 0, pts: 0 };
    p.att++;
    if (s.made) {
      p.made++;
      p.pts += num(s.points, isThree(s) ? 3 : 2);
    }
    players.set(String(key), p);
  }
  return `<div class="pro-shots">
    <section class="pro-block">
      <div class="pro-filters">
        ${[['all', '全部'], ['home', names.homeName], ['away', names.awayName]].map(([key, label]) =>
          `<button data-shot-side="${key}" aria-pressed="${key === side}">${esc(label)}</button>`).join('')}
        ${playerFilter ? `<select aria-label="筛选投篮球员" id="shot-player" class="comic-select"
          data-select-variant="ink" data-select-size="compact" data-select-badge="球员" data-select-tone="blue"
          data-select-menu-title="SHOT FILTER · 筛选投篮球员">
          <option value="all" data-meta="${allShots.length}投" data-sub="查看全场筛选范围内的全部出手分布">全部球员</option>
          ${[...players].map(([key, p]) => `<option value="${esc(key)}" ${key === String(id) ? 'selected' : ''}
            data-meta="${p.made}/${p.att}" data-sub="命中率 ${pct(p.made, p.att)}% · 得分 ${p.pts}">${esc(p.name)}</option>`).join('')}</select>` : ''}
      </div>
      ${renderHalfCourtShotMapSVG(data.shots, { filterSide: side, filterPlayerId: id })}
      <div class="pro-shot-key"><span class="positive">● 命中 ${made}</span><span class="negative">× 未中 ${selected.length - made}</span>
        <span>FG ${pct(made, selected.length)}%</span><span>3P ${pct(threes.filter((s) => s.made).length, threes.length)}%</span>
        <span>${selected.some((s) => s.xPts == null) ? '≈ ' : ''}${expected.toFixed(1)} xPTS</span></div>
    </section>
    <section class="pro-block">${legend(names, '全队进攻通道')}
      ${renderAttackZonesSVG(data.attackZones, names)}
    </section>
  </div>`;
}

export function ratingPill(value) {
  if (value == null) return '<span class="rating-pill">—</span>';
  const tier = ratingTierClass(value);
  return `<span class="rating-pill ${tier}">${tier === 'star' ? '★ ' : ''}${num(value).toFixed(1)}</span>`;
}

export function renderRatingsCourtHTML(homePlayers, awayPlayers, {
  homeName = '主队', awayName = '客队', showSide = 'both', homeBench = [], awayBench = [], compactTable = true,
} = {}) {
  function team(side, name, players, bench) {
    const remaining = list(players).slice(0, 5);
    const slots = positions.map((pos) => {
      const i = remaining.findIndex((p) => (p.pos || p.position) === pos);
      return i < 0 ? null : remaining.splice(i, 1)[0];
    });
    return `<section class="pro-block pro-team ${side}"><h3 class="bc-section-title">${esc(name)}</h3>
      <div class="pro-court"><svg viewBox="0 0 390 250" preserveAspectRatio="none" aria-hidden="true">${courtLines}</svg>
        ${slots.map((match, i) => {
          const p = match || remaining.shift();
          if (!p) return '';
          return `<div class="pro-node slot-${positions[i]}">
            ${ratingPill(p.rating ?? p.rtg)}
            <b>${esc(positions[i])} · #${esc(jersey(p))} ${esc(playerName(p))}</b>
            <small>${num(p.pts)} PTS / ${num(p.ast)} AST</small>
          </div>`;
        }).join('')}
      </div>
      ${compactTable ? `<table class="pro-box"><thead><tr><th>球员</th><th>PTS</th><th>REB</th><th>AST</th><th>FG</th><th>评分</th></tr></thead>
        <tbody>${[...list(players), ...list(bench)].map((p) => `<tr><td>#${esc(jersey(p))} ${esc(playerName(p))}</td>
          <td>${num(p.pts)}</td><td>${num(p.reb)}</td><td>${num(p.ast)}</td><td>${num(p.fgm)}/${num(p.fga)}</td>
          <td>${ratingPill(p.rating ?? p.rtg)}</td></tr>`).join('')}</tbody></table>` : ''}
    </section>`;
  }
  return `<div class="pro-ratings">
    ${showSide !== 'away' ? team('home', homeName, homePlayers, homeBench) : ''}
    ${showSide !== 'home' ? team('away', awayName, awayPlayers, awayBench) : ''}
  </div>`;
}

function eventType(ev) {
  const tag = [ev.type, ev.category, ev.kind, ev.tag, ev.headline, ev.text].join(' ');
  if (ev.type === 'ultimate' || ev.isUltimate || ev.category === 'skill' || /大招|王牌觉醒/.test(tag)) return 'ultimate';
  if (ev.type === 'contact') return 'contact';
  if (ev.category === 'turnover') return 'other';
  if (ev.category === 'score' || ev.type === 'score' || ev.made) return 'score';
  if (/foul|timeout|暂停|犯规/.test(tag)) return 'pause';
  if (ev.made === false) return ev.blocked ? 'contact' : 'other';
  if (ev.points > 0 || /得分|命中|进球|打进|扣篮|三分穿针|突破得手/.test(tag)) return 'score';
  if (/contact|bump|screen|boxout|tactic|block|skill|碰撞|掩护|盖帽|战术|觉醒|卡位/.test(tag)) return 'contact';
  return 'other';
}

export function renderEventsHTML(events, filter = 'all', newestFirst = false) {
  const rows = list(events).map((ev) => {
    const freeThrows = ev.detail?.match?.(/\d+\s*罚\s*(\d+)\s*中/);
    return { ev, type: eventType(ev), ...periodClock(ev), freeThrows };
  }).filter(({ type, freeThrows }) => filter === 'all' || type === filter ||
    (filter === 'contact' && type === 'ultimate') ||
    (filter === 'score' && Number(freeThrows?.[1]) > 0))
    .sort((a, b) => a.q - b.q || b.seconds - a.seconds);
  if (newestFirst) rows.reverse();
  return `<div class="pro-filters">
    ${[['all', '全部'], ['score', '得分'], ['ultimate', '⚡ 大招'], ['contact', '碰撞战术'], ['pause', '暂停犯规']].map(([key, label]) =>
      `<button data-event-filter="${key}" aria-pressed="${key === filter}">${label}</button>`).join('')}</div>
    <div class="pro-timeline">${rows.map(({ ev, type, q, seconds, freeThrows }) => {
      const clock = `${q > 4 ? 'OT' + (q - 4) : 'Q' + q} ${formatClock(seconds)}`;
      const h = ev.score?.home ?? ev.homeScore;
      const a = ev.score?.away ?? ev.awayScore;
      const who = ev.playerName || ev.nameCn;
      const title = ev.text || ev.headline || ev.label || ev.detail || ev.category || '比赛回合';
      const ultimate = type === 'ultimate';
      const description = ultimate
        ? (ev.skillName ? [who, ev.skillName, ev.outcomeHeadline].filter(Boolean).join(' · ') : title)
        : (who && title.startsWith(who) ? title.slice(who.length).trim() : title);
      const badge = ultimate ? '⚡ 大招' : who || ev.tag || ({ score: '得分', contact: '对抗', pause: '停表', other: '回合' })[type];
      const stat = ultimate && (ev.statTag || ev.popText);
      const detail = ultimate && (ev.outcomeDetail || ev.detail);
      return `<article class="pro-event ${ev.side === 'away' ? 'away' : 'home'}">
        <time>${esc(clock)}${h != null && a != null ? `<b>${num(h)} – ${num(a)}</b>` : ''}</time>
        <div><span class="event-tag ${type}">${esc(badge)}</span>
          ${stat ? `<span class="event-ult-stat num">${esc(stat)}</span>` : ''}
          ${esc(description)}${freeThrows && !title.includes(freeThrows[0]) ? ` · ${esc(freeThrows[0])}` : ''}${ev.xPts != null ? `<small>${num(ev.xPts).toFixed(2)} xPTS</small>` : ''}
          ${detail && detail !== description ? `<span class="event-ult-detail">${esc(detail)}</span>` : ''}
        </div></article>`;
    }).join('') || '<p>暂无符合筛选条件的回合</p>'}</div>`;
}
