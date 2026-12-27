import '../styles/classic.css';
import { POSITIONS, OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, LNSY_VENUES, SHIYAN_24, getUltimateForPlayer } from '@shared/basketball-constants.js';
import { cardThumbnail, escapeHtml as esc, normalizePlayer, PLAY_DIAGRAMS, triggerComicPop } from './helpers.js';
import { api } from '../api/client.js';
import { courtSfx } from '../audio/courtSoundEngine.js';

const venues = { lnsy_j_east: '东场 J-East', lnsy_j_west: '西场 J-West', lnsy_l_ne: '灯光 L-NE' };
const lighting = { day: '日', dusk: '暮', night: '夜' };
const plates = { day: '白昼', dusk: '黄昏', night: '夜场' };
const rules = { rank: '顺位 #1→#24', random: '随机抽选' };
const draftRules = { rank: '超时顺位 #1→#24', random: '超时随机' };
const offense = {
  horns_pnr: ['牛角双挡拆', '顺下外弹'],
  five_out: ['五外跑轰', '拉开三分'],
  princeton: ['普林斯顿', '高位后门'],
  iso_clutch: ['王牌单挑', '四拉一单打'],
};
const defense = {
  man_to_man: ['全场人盯人', '均衡对位'],
  zone_23: ['2-3联防', '收缩护筐'],
  box_one: ['一盯四联', '锁死王牌'],
  switch_all: ['无限换防', '封锁三分'],
  full_press: ['全场紧逼', '双人包夹'],
};
const hands = { rock: '石头', scissors: '剪刀', paper: '布' };

const AUTO_ONLY_IDS = new Set(['s01', 's02', 's04', 's08', 's13', 's17', 's19', 's24']);
const DEFENSE_SCOPE_IDS = new Set(['s01', 's06', 's09', 's23']);
const BOTH_SCOPE_IDS = new Set(['s21']);
const stars = SHIYAN_24.map(normalizePlayer).sort((a, b) => a.draftRank - b.draftRank);
const starById = new Map(stars.map((p) => [p.id, p]));

function getUltTags(player) {
  const ult = getUltimateForPlayer(player);
  const mode = player.ultTriggerMode ?? ult.triggerMode ?? player.ultimate?.triggerMode ??
    (AUTO_ONLY_IDS.has(player.id) ? 'auto_only' : 'manual_or_auto');
  const side = player.ultSideScope ?? player.sideScope ?? ult.sideScope ?? player.ultimate?.sideScope ??
    (BOTH_SCOPE_IDS.has(player.id) ? 'both' : DEFENSE_SCOPE_IDS.has(player.id) ? 'defense' : 'offense');
  return `<span class="ult-tags">
    ${mode === 'auto_only' ? '<span class="is-auto">仅自动</span>' : '<span class="is-manual">手动+自动</span>'}
    ${side === 'both' ? '<span class="is-both">攻防双端</span>' :
      side === 'defense' ? '<span class="is-def">防守</span>' : '<span class="is-off">进攻</span>'}
  </span>`;
}

// Normalize only the record being read. Leave opaque live-match snapshots intact.
function fields(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return Object.fromEntries(Object.entries(value ?? {}).map(([key, val]) =>
    [key.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), val]));
}

function list(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return []; }
  }
  return Array.isArray(value) ? value : [];
}
const num = (value) => Number(value) || 0;
const signed = (value) => (num(value) > 0 ? '+' : '') + num(value);
const flag = (value) => Boolean(value && value !== '0' && value !== 'false');
const clubName = (value) => typeof value === 'object' ? fields(value).clubName ?? value?.name : value;
const isFriendly = (mode) => ['friendly_ai', 'online_friendly'].includes(mode);
const roomIdOf = (raw) => typeof raw === 'string' ? raw : fields(raw).roomId ?? raw?.id;
const statusInfo = {
  online: ['● 在线空闲', 0], in_match: ['⚡ 比赛中', 1], offline: ['○ 离线', 2],
};

function epoch(value) {
  if (!value) return 0;
  if (!Number.isFinite(Number(value))) return Date.parse(value) || 0;
  return Number(value) * (Number(value) < 1e11 ? 1000 : 1);
}

function stamp(value) {
  const time = epoch(value);
  if (!time) return '—';
  const d = new Date(time);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function tactics(raw) {
  const t = fields(raw);
  return {
    offensePlay: Object.hasOwn(offense, t.offensePlay) ? t.offensePlay : 'horns_pnr',
    defenseScheme: Object.hasOwn(defense, t.defenseScheme) ? t.defenseScheme : 'man_to_man',
    intensity: [1, 2, 3, 4, 5].includes(Number(t.intensity)) ? Number(t.intensity) : 3,
  };
}

// Users, lobby clubs and ranking rows share the same identity fields.
function club(raw) {
  const u = fields(raw);
  const status = u.status ?? u.presence;
  return {
    id: String(u.id ?? u.userId ?? ''), clubName: u.clubName ?? u.name ?? '俱乐部',
    coachName: u.coachName ?? '',
    isAdmin: flag(u.isAdmin), points: num(u.points), wins: num(u.wins), losses: num(u.losses),
    ptsFor: num(u.ptsFor), ptsAgainst: num(u.ptsAgainst), streak: u.streak ?? 0, rank: num(u.rank),
    diff: num(u.diff ?? u.pointDiff ?? u.netDiff ?? (num(u.ptsFor) - num(u.ptsAgainst))),
    status: Object.hasOwn(statusInfo, status) ? status : flag(u.inMatch) ? 'in_match' : flag(u.online) ? 'online' : 'offline',
    tactics: tactics(u.tactics ?? u.defaultTactics),
    wishIds: list(u.wishIds ?? u.defaultLineup).filter((id) => starById.has(id)),
  };
}

function invite(raw) {
  const i = typeof raw === 'string' ? { code: raw } : fields(raw);
  return {
    code: i.code, used: flag(i.used) || !!(i.usedBy || i.usedByClub || i.usedAt),
    usedByClub: i.usedByClub || i.usedByName || i.usedBy, usedByCoach: i.usedByCoach ?? '',
    createdAt: i.createdAt, usedAt: i.usedAt,
  };
}

function challenge(raw) {
  const c = fields(raw?.challenge ?? raw);
  return {
    id: String(c.id ?? c.challengeId ?? ''), fromUserId: String(c.fromUserId ?? c.challengerId ?? c.challengerUserId ?? ''),
    fromClub: clubName(c.fromClub ?? c.fromClubName ?? c.challengerClub ?? c.challengerName),
    challengerCoach: c.challengerCoach ?? c.fromCoach ?? '',
    targetCoach: c.targetCoach ?? '',
    targetUserId: String(c.targetUserId ?? c.toUserId ?? ''),
    targetClub: clubName(c.targetClub ?? c.targetClubName ?? c.targetName),
    venueId: c.venueId, plateMode: c.plateMode, expiresAt: epoch(c.expiresAt),
  };
}

function notice(raw) {
  const n = fields(raw);
  const p = { ...n, ...fields(n.payload) };
  const delta = num(p.pointsDelta ?? p.ptsDelta ?? p.delta ?? p.awayPtsDelta);
  return {
    id: n.id, kind: n.kind, read: flag(n.read), createdAt: n.createdAt,
    opponent: clubName(p.challengerClub ?? p.opponentClub ?? p.homeClub ?? p.awayClub),
    challengerCoach: p.challengerCoach ?? p.homeCoach ?? '',
    defenderClub: clubName(p.defenderClub ?? p.awayClub), defenderCoach: p.defenderCoach ?? p.awayCoach ?? '',
    score: p.scoreText ?? (p.homeScore != null && p.awayScore != null ? `${p.homeScore} : ${p.awayScore}` : ''),
    delta, defended: flag(p.defended ?? p.defenderWon ?? p.won ?? (delta > 0)),
    summary: p.summary ?? p.text ?? p.message,
  };
}

function normalizeRoom(raw, old, solo, user) {
  const r = fields(raw);
  const mode = solo ? 'classic' : r.mode ?? old?.mode ?? 'pvp';
  const pvp = !solo && !isFriendly(mode);
  const mySeat = pvp && Number(r.mySeat ?? old?.mySeat) === 1 ? 1 : 0;
  const picks = list(r.picks ?? old?.picks).map((item) => {
    const pick = fields(item);
    return { ...pick, seat: Number(pick.seat) };
  });
  const records = list(r.seats).map(fields);
  const meta = fields(r.onlineMeta ?? r.initialSnapshot?.onlineMeta);
  const seats = [0, 1].map((seat) => {
    const prev = old?.seats[seat];
    const record = records.find((item) => Number(item.seat) === seat) ??
      (records[seat]?.seat == null ? records[seat] : null);
    const s = { ...prev, ...record };
    const mine = seat === mySeat;
    const hand = record && 'rpsChoice' in record ? record.rpsChoice :
      mine && 'myRpsChoice' in r ? r.myRpsChoice : prev?.rpsSubmitted;
    const side = seat === 0 ? 'home' : 'away';
    const name = solo ? (mine ? user.clubName : '蓝霆精选队')
      : s.clubName ?? s.name ?? meta[side + 'Club'] ?? (mine ? user.clubName : '挑战者');
    const coachName = solo ? (mine ? user.coachName : 'AI 教练')
      : s.coachName ?? meta[side + 'Coach'] ?? (mine ? user.coachName : '');
    const playerIds = [...new Set([...list(s.playerIds), ...list(s.starterIds), ...list(s.benchIds),
      ...picks.filter((p) => p.seat === seat).map((p) => p.playerId)])].filter((id) => starById.has(id));
    const ordered = [...new Set([...list(s.starterIds), ...list(s.benchIds), ...playerIds])].filter((id) => starById.has(id));
    return {
      ...s, seat, mine, clubName: name, coachName, label: `${mine ? '我方' : '对手'} · ${name}`,
      role: mine ? '主帅' : pvp ? '真人实时' : solo ? 'AI 教练' : 'AI 托管友谊赛',
      playerIds, starterIds: ordered.slice(0, 5), benchIds: ordered.slice(5),
      tactics: tactics(s.tactics ?? prev?.tactics), ready: flag(s.ready),
      rpsSubmitted: flag(record?.rpsSubmitted ?? hand),
    };
  });
  const venueId = Object.hasOwn(venues, r.venueId) ? r.venueId : old?.venueId ?? 'lnsy_j_east';
  const result = fields(r.rpsResult);
  return {
    ...old, ...r, roomId: roomIdOf(r) ?? old?.roomId, mode, solo, pvp, mySeat, seats,
    me: seats[mySeat], rival: seats[1 - mySeat], picks, pool: list(r.pool ?? old?.pool),
    currentSeat: Number(r.currentSeat ?? old?.currentSeat ?? 0),
    pickDeadlineAt: epoch(r.pickDeadlineAt ?? old?.pickDeadlineAt),
    lineupDeadlineAt: epoch(r.lineupDeadlineAt ?? r.setupDeadlineAt ?? old?.lineupDeadlineAt),
    serverNow: epoch(r.serverNow) || Date.now(), aiPending: flag(r.aiPending),
    rpsResult: r.rpsResult && { ...result, winnerSeat: result.winnerSeat == null ? null : Number(result.winnerSeat) },
    venueId, plateMode: Object.hasOwn(plates, r.plateMode) ? r.plateMode : old?.plateMode ?? LNSY_VENUES[venueId].defaultPlate,
    autoPickMode: (r.autoPickMode ?? seats[mySeat].autoPickMode) === 'random' ? 'random' : 'rank',
  };
}

function coachLine(name) {
  return name ? `<span class="coach-line">主帅 ${esc(name)}</span>` : '';
}

function clubLabel(name, coach) {
  return esc(coach ? `${name} · 主帅 ${coach}` : name);
}

// Stamp the silhouette behind the cel so the vinyl edge never crosses a finger.
const silhouettes = {
  rock: 'M38 91 38 69Q38 49 58 51L64 52Q70 35 88 40L95 44Q111 32 126 48L130 55Q154 46 158 71L160 114 144 148H58L50 139Q26 126 31 104Z',
  scissors: 'M54 146 45 126Q27 95 48 86L72 92 42 31Q39 14 58 13L98 77 118 18Q130 1 143 15L126 90Q153 68 167 91L155 130 137 150Z',
  paper: 'M59 149 15 92Q10 73 28 73L55 98 39 35Q41 17 58 25L77 77 74 18Q80 2 95 13L103 73 116 19Q128 7 138 22L127 80 151 45Q169 40 168 58L150 119 137 150Z',
};
const fingers = {
  rock: `<path fill="var(--cel-skin-mid)" stroke="none" d="M157 72 156 112 139 144H69L85 122Q118 125 132 94L108 87 124 81 130 59 136 79Z"/>
    <path d="M62 53 66 83Q79 98 96 83L94 45M96 83Q112 94 129 81L128 53M129 81Q136 95 157 84M41 81Q46 95 66 83"/>
    <path fill="var(--cel-skin-hi)" d="M50 139Q26 126 31 104L42 84Q48 75 69 83L105 90Q117 105 96 114L73 113 83 124"/>`,
  scissors: `<path fill="var(--cel-skin-mid)" stroke="none" d="M55 144 90 129 110 102 139 29 126 92 164 92 153 128 137 146Z"/>
    <path d="M159 107Q143 117 134 99L138 82M134 99Q116 119 105 103L109 86"/>
    <path fill="var(--cel-skin-hi)" d="M45 126Q27 95 48 86L88 91Q109 111 79 118L65 116 75 129"/>`,
  paper: `<path fill="var(--cel-skin-mid)" stroke="none" d="M68 144Q120 126 140 89L165 56 148 117 135 147Z"/>
    <path d="M57 99Q83 96 91 126M80 88Q105 100 132 89M110 129 129 108"/>`,
};

function emblem(choice, decorative = false) {
  const label = decorative ? 'aria-hidden="true"' : `aria-label="${hands[choice]}" role="img"`;
  return `<svg viewBox="0 -5 200 220" ${label}>
    <g stroke="var(--ink)" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path stroke="#fff5de" stroke-width="16" d="${silhouettes[choice]} M52 144H145L148 179H139V201H60V179H51Z"/>
      <path fill="var(--cel-skin-hi)" d="${silhouettes[choice]}"/>
      ${fingers[choice]}
      <path fill="var(--cel-skin-mid)" stroke="none" d="m62 133 38 2 43-13-9 26-68 2Z"/>
      <path fill="var(--paper)" d="M52 144H145L148 179H51Z"/>
      <path fill="var(--side)" d="M60 178H139V201H60Z"/>
      <path stroke="var(--side)" d="M63 157H134M64 167H135"/>
    </g></svg>`;
}

function header(room, step, title) {
  const mode = room.solo ? '🏀 单人 AI 练习赛 · 可倍速' : room.pvp ? '⚡ 真人实时联机 PvP' : '🤖 离线 AI 托管友谊赛';
  return `<header class="classic-title">
    <h1>${title}</h1><span class="room-sticker">${mode}</span>
    ${step === 3 && room.lineupDeadlineAt ? '<span class="lineup-clock">排阵剩余 <b data-lineup-clock></b>s</span>' : ''}
    <ol aria-label="对战进度">${['猜拳', '选秀', '排阵'].map((s, i) =>
      `<li ${i + 1 === step ? 'class="active" aria-current="step"' : i + 1 < step ? 'class="done"' : ''}>0${i + 1} ${s}</li>`).join('')}</ol>
    <button type="button" class="btn-paper" data-leave>← 返回大厅</button>
  </header>`;
}

function playDiagram(id) {
  const { positions, arrows } = PLAY_DIAGRAMS[id];
  return `<svg viewBox="0 0 100 94" aria-hidden="true" class="play-sketch">
    <path d="M3 90V4H97V90ZM34 4V39Q50 59 66 39V4M42 15H58M10 4V22A40 40 0 0 0 90 22V4" fill="none" stroke="currentColor" stroke-width="3" opacity=".6"/>
    ${arrows.map(({ from, to }) => `<path d="M${from}L${to}" stroke="currentColor" stroke-width="3" stroke-dasharray="5 3"/>`).join('')}
    ${Object.entries(positions).map(([pos, { x, y }]) =>
      `<circle cx="${x}" cy="${y}" r="${pos === 'PG' ? 8 : 5}" fill="currentColor"/>`).join('')}
  </svg>`;
}

function choices(label, key, options, current, tactical = false) {
  const group = tactical ? 'tactic' : 'config';
  return `<div class="classic-choices" role="group" aria-label="${label}" data-${group}-group="${key}">
    ${Object.entries(options).map(([id, option]) => {
      const active = current === id;
      const [name, tag] = Array.isArray(option) ? option : [option];
      const play = OFFENSIVE_PLAYS[id] || DEFENSIVE_SCHEMES[id];
      return `<button type="button" class="classic-choice${active ? ' active' : ''}" aria-pressed="${active}"
        data-${group}-key="${key}" data-${group}-val="${id}"${play ? ` title="${esc(play.desc)}"` : ''}>
        ${key === 'offensePlay' ? playDiagram(id) : ''}
        <span>${name}${key === 'plateMode' ? ` <small>${id.toUpperCase()}</small>` : ''}</span>
        ${tag ? `<small class="play-tag">${tag}</small>` : ''}
        ${key === 'venueId' ? `<small class="light-tag">${lighting[LNSY_VENUES[id].defaultPlate]}</small>` : ''}
      </button>`;
    }).join('')}
  </div>`;
}

function markChoice(group, value) {
  for (const button of group.querySelectorAll('button')) {
    const active = (button.dataset.configVal ?? button.dataset.tacticVal) === value;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

function rulesText(mode, venue, plate) {
  return `8秒限时 · ${rules[mode]} · ${venues[venue]} · ${plates[plate]}`;
}

function drawnCourt(venue, plate) {
  return `<div class="online-court-draw"><span>随机抽签</span>${venues[venue]} · ${plates[plate]}</div>`;
}

function duel(room, venue, plate, show) {
  const r = show && room.rpsResult;
  const revealing = room.phase !== 'rps';
  const waiting = room.pvp && !revealing && room.me.rpsSubmitted;
  const hand = (seat) => {
    const choice = r?.choices?.[seat.seat] ?? (seat.seat ? r?.aiChoice ?? r?.awayChoice : r?.choice ?? r?.homeChoice) ??
      (seat.mine || r ? (seat.rpsChoice ?? (seat.mine ? room.myRpsChoice : null)) : null);
    return Object.hasOwn(hands, choice) ? choice : 'rock';
  };
  const side = (seat, n, choice = hand(seat)) => `<div class="duel-side side-${n} ${r && !r.tie ? (r.winnerSeat === seat.seat ? 'won' : 'lost') : ''}">
    <div class="duel-plaque">
      <strong>${esc(seat.label)}</strong>
      <span>${seat.coachName ? `主帅 ${esc(seat.coachName)}` : seat.role}${r ? ` · ${hands[choice]}` : ''}</span>
    </div>
    <div class="duel-hand">${emblem(choice)}</div></div>`;
  return `${header(room, 1, '猜拳定先手')}
    <div class="duel-arena">
      ${side(room.me, 0)}${side(room.rival, 1)}
      <b class="duel-vs">VS</b>
      <div class="duel-rules-sticker" aria-live="polite">${rulesText(room.autoPickMode, venue, plate)}</div>
      ${r ? `<strong role="status" class="duel-result ${r.tie ? 'tie' : ''}">${r.tie ? '平局！再来！' : r.winnerSeat !== room.mySeat ? '对手获得首签！' : '你赢了！获得首签权！'}</strong>` : ''}
    </div>
    <section class="classic-dock duel-dock">
      <div class="duel-body">
        <div class="duel-zones" ${revealing ? 'inert' : ''}>
          <div class="duel-pick">
            <h2 class="classic-heading">出拳决胜 <small>PICK YOUR HAND</small></h2>
            ${waiting ? '<div class="room-waiting" role="status">已出拳 · 等待对手出拳...</div>' : `<div class="duel-actions" role="group" aria-label="选择手势">${Object.entries(hands).map(([id, name]) =>
              `<button type="button" data-hand="${id}">${emblem(id, true)}<span>${name}<small>${id.toUpperCase()}</small></span></button>`).join('')}</div>`}
          </div>
          <div class="duel-config">
            <h2 class="classic-heading">赛前规则 <small>PRE-DRAFT RULES</small></h2>
            <div><strong>8秒超时规则</strong>${choices('8秒超时规则', 'autoPickMode', rules, room.autoPickMode)}</div>
            <div><strong>LNSY 校园赛场</strong>${room.solo
              ? choices('LNSY 校园赛场', 'venueId', venues, venue) : drawnCourt(venue, plate)}</div>
          </div>
        </div>
        ${revealing ? `<div class="duel-reveal-bar">
          <strong>${room.aiPending ? 'AI 准备首签…' : '首签倒计时 <b></b>s'}</strong>
          <button type="button" class="btn-racing" data-advance>立即进入选秀 →</button>
        </div>` : ''}
      </div>
      <footer class="duel-footer">
        <ol class="duel-flow" aria-label="对战流程">
          <li aria-current="step">① 猜拳定先手</li><li>② 24人池 8秒 1-1选秀</li><li>③ 10人排阵战术</li><li>④ LNSY 3D 5v5决战</li>
        </ol>
        <span class="classic-room">房间 #${esc(String(room.roomId).slice(0, 6))} · ${room.rival.role} · 服务端已就绪</span>
      </footer>
    </section>`;
}

const art = (p) => `<img draggable="false" decoding="async" src="${esc(cardThumbnail(p.art))}" alt="">`;

function rosterStrip(seat, players, last, turn) {
  return `<section class="pick-strip side-${Number(!seat.mine)}${turn ? ' is-turn' : ''}">
    <h2><span><span class="pick-identity" title="${clubLabel(seat.label, seat.coachName)}">
      <span>${esc(seat.label)}</span>${coachLine(seat.coachName)}</span> <b>${seat.playerIds.length}/10</b></span>${turn ? '<small>本轮选人</small>' : ''}</h2>
    <div>${Array.from({ length: 10 }, (_, i) => {
      const p = players.get(seat.playerIds[i]);
      return p ? `<div class="draft-slot ${last === p.id ? 'just-picked' : ''}" title="${esc(p.nameCn)} · #${p.num} ${p.pos}">${art(p)}
        <b>#${p.num} <small>${p.pos}</small></b><span>${esc(p.nameCn)}</span></div>`
        : `<div class="draft-slot empty">${String(i + 1).padStart(2, '0')}</div>`;
    }).join('')}</div></section>`;
}

function board(players, room) {
  return `${header(room, 2, '限时选秀')}
    <div class="draft-top"></div>
    <div class="draft-layout">
      <div class="draft-pool">${[...players.values()].map((p) =>
        `<button type="button" class="draft-tile" data-pick="${p.id}" data-position="${p.pos}">
          <span class="draft-photo">${art(p)}
            <b>${p.ovr}<small>${p.pos}</small></b><i class="${p.draftRank <= 3 ? 'top-rank' : ''}">#${p.draftRank}</i>
            <span>${esc(p.cardGroup)}</span></span>
          <span class="draft-name"><strong>${esc(p.nameCn)}</strong><small>⚡ ${esc(p.ultName)}</small>${getUltTags(p)}</span>
          <em></em>
        </button>`).join('')}</div>
      <aside class="classic-scout" aria-label="球员档案"></aside>
    </div>
    <div class="classic-dock draft-options">
      <strong>超时规则</strong>${choices('超时规则', 'autoPickMode', draftRules, room.autoPickMode)}
      ${room.pvp ? '' : '<button type="button" class="btn-paper" data-fast>一键快进剩余选人</button>'}
      ${room.solo ? '<button type="button" class="btn-ink-outline" data-reset>重新开始猜拳</button>' : ''}
    </div>`;
}

function scout(p, available, waiting) {
  return `<div class="scout-portrait" data-position="${p.pos}">${art(p)}
      <b>${p.ovr}<small>OVR</small></b><i>顺位 #${p.draftRank}</i><span>#${p.num} · ${p.pos}</span>
    </div>
    <div class="scout-copy">
      <h2>${esc(p.nameCn)} <small>${p.h} CM</small></h2>
      <div class="scout-bars">${p.stats.map(({ key, val }) =>
        `<div>${esc(key)}<i><i style="width:${val}%"></i></i><b>${val}</b></div>`).join('')}</div>
      <p>${esc(p.bio)}</p>
      <div class="scout-ultimate">
        <span>招牌大招</span> ${getUltTags(p)}
        <strong>⚡ ${esc(p.ultName)}</strong><p>${esc(p.ultTrigger)}</p>
      </div>
      <button type="button" class="btn-racing" data-confirm ${waiting || !available ? 'disabled' : ''}>
        ${!available ? '已被选中' : waiting ? '等待我方回合' : '选入我方阵容'}</button>
    </div>`;
}

const average = (team, stat) => team.reduce((sum, p) => sum + (stat ? p.ratings[stat] : p.ovr), 0) / team.length;

function lineupSheet(team, seat, selected) {
  const enemy = !seat.mine;
  const starters = team.slice(0, 5);
  const star = starters.reduce((a, b) => a.ovr >= b.ovr ? a : b);
  const tag = enemy ? 'div' : 'button';
  return `<section class="lineup-sheet side-${Number(enemy)}">
    ${enemy ? '<span class="intel-stamp">SCOUT INTEL</span>' : ''}
    <h2><span>${esc(seat.label)}${coachLine(seat.coachName)}<small>${enemy ? `(${seat.role}) · SCOUT REPORT` : '10 人大名单 · STARTING FIVE'}</small></span>
      <span class="lineup-avg">首发均评 <b>${average(starters).toFixed(1)}</b></span></h2>
    ${enemy ? '<p>重点盯防对方首发招牌大招</p>' :
      `<p role="status" class="swap-prompt${selected ? ' active' : ''}">${selected
        ? `已选 ${esc(selected.nameCn)} · 请再点一人完成换位` : '依次点选任意两人互换位置'}</p>`}
    <div class="lineup-list">
      ${team.map((p, i) => `${i === 5 ? `<h3>轮换替补 <small>BENCH</small>
          <span class="lineup-avg">替补均评 <b>${average(team.slice(5)).toFixed(1)}</b></span></h3>` : ''}
        <${tag} class="lineup-row" data-slot="${POSITIONS[i] || 'BENCH'}"
          ${enemy ? '' : `type="button" data-swap="${p.id}" aria-pressed="${selected?.id === p.id}"`}>
          <b>${POSITIONS[i] || '替补'}</b>
          <i>${art(p)}</i>
          <span class="lineup-player">${esc(p.nameCn)} <small>#${p.num} · ${p.pos}</small>
            <span class="lineup-skill"><span class="lineup-ult">⚡ ${esc(p.ultName)}</span>${getUltTags(p)}</span>
          </span>
          <strong class="${p.ovr >= 90 ? 'elite' : ''}">${p.ovr}</strong>
        </${tag}>`).join('')}
    </div>
    ${enemy ? `<div class="threat-clip">
      <strong>头号威胁 · ${esc(star.nameCn)}</strong> <span>⚡ ${esc(star.ultName)}</span>
      <p>触发条件 · ${esc(star.ultTrigger)}</p>
    </div>` : ''}
  </section>`;
}

// Read both matchups from the same counter lists the simulation uses.
function matchupHint(plan, rival, shooting, defending, athleticism) {
  const play = OFFENSIVE_PLAYS[plan.offensePlay];
  const attack = OFFENSIVE_PLAYS[rival.offensePlay];
  const offenseTip = {
    horns_pnr: shooting >= 85 ? '挡拆后外弹' : '挡拆后顺下',
    five_out: shooting >= 82 ? '拉开投三分' : '传出空位再投',
    princeton: athleticism >= 85 ? '反跑切篮下' : '高位找空切',
    iso_clutch: shooting >= 85 ? '拉开做单打' : '强突造杀伤',
  };
  const defenseTip = {
    man_to_man: defending >= 84 ? '贴身盯防' : '注意协防',
    zone_23: defending >= 84 ? '收缩护筐' : '补防底角',
    box_one: defending >= 84 ? '专盯王牌' : '协防王牌',
    switch_all: athleticism >= 85 ? '换防守外线' : '当心错位',
    full_press: athleticism >= 88 ? '提速夹击' : '紧逼耗体能',
  };
  const off = play.counteredBy.includes(rival.defenseScheme) ? '进攻受制'
    : play.countersDefense.includes(rival.defenseScheme) ? '进攻占优' : '进攻均势';
  const def = attack.counteredBy.includes(plan.defenseScheme) ? '防守占优'
    : attack.countersDefense.includes(plan.defenseScheme) ? '防守受压' : '防守均势';
  return `${off}，${offenseTip[play.id]} · ${def}，${defenseTip[plan.defenseScheme]}`;
}

function matchup(starters, rivals, plan, room) {
  const home = average(starters);
  const away = average(rivals);
  const diff = home - away;
  const [sht, def, ath] = ['sht', 'def', 'ath'].map((key) => average(starters, key));
  return `<div class="matchup-scores">
      <span>${esc(room.me.label)} <b>${home.toFixed(1)}</b></span>
      <b>Δ ${diff > 0 ? '+' : ''}${diff.toFixed(1)}</b>
      <span>${esc(room.rival.label)} <b>${away.toFixed(1)}</b></span>
    </div>
    <div class="matchup-meter" aria-hidden="true"><i style="width:${100 * home / (home + away)}%"></i></div>
    <div class="matchup-stats">
      <span>投射 <b>${sht.toFixed(1)}</b></span>
      <span>防守 <b>${def.toFixed(1)}</b></span>
      <span>体能 <b>${ath.toFixed(1)}</b></span>
    </div>
    <p>${matchupHint(plan, room.rival.tactics, sht, def, ath)}</p>`;
}

function tacticBoard({ offensePlay, defenseScheme, intensity }) {
  return `<section>
        <h3 class="classic-heading">进攻战术 <small>OFFENSE</small></h3>
        ${choices('进攻战术', 'offensePlay', offense, offensePlay, true)}
      </section>
      <section>
        <h3 class="classic-heading">防守阵型 <small>DEFENSE</small></h3>
        ${choices('防守阵型', 'defenseScheme', defense, defenseScheme, true)}
      </section>
      <fieldset class="intensity-bar"><legend class="classic-heading">比赛强度 <small>INTENSITY</small></legend>
        ${['死守', '稳健', '平衡', '疾风', '狂轰'].map((name, i) =>
          `<label style="--level:var(--int-${i + 1})"><input type="radio" name="intensity" value="${i + 1}" ${intensity === i + 1 ? 'checked' : ''}>
            <span><b>${i + 1}</b> ${name}</span></label>`).join('')}
      </fieldset>`;
}

function lineup(room, team, rivals, plan, venue, plate, locked, swap) {
  return `${header(room, 3, '开赛排阵')}<div class="lineup-grid">
    ${lineupSheet(team, room.me, swap)}
    <form class="classic-dock lineup-book">
      <h2 class="classic-heading">主帅战术板 <small>GAME PLAN</small></h2>
      <section class="matchup-panel" aria-label="首发对位分析" aria-live="polite">
        ${matchup(team.slice(0, 5), rivals.slice(0, 5), plan, room)}
      </section>
      ${tacticBoard(plan)}
      <section>
        <h3 class="classic-heading">球场与孔版时段 <small>LNSY COURT</small></h3>
        ${room.solo ? choices('LNSY 校园赛场', 'venueId', venues, venue, true) +
          choices('孔版时段', 'plateMode', plates, plate, true) : drawnCourt(venue, plate)}
      </section>
      <div class="lineup-submit">
        ${locked ? '<div class="room-waiting" role="status">✅ 我方排阵已锁定，等待对手确认开战...</div>' :
          '<button class="btn-racing" type="submit">开球决战！<small>TIP-OFF 5v5</small></button>'}
        ${room.solo ? '<button class="btn-ink-outline" type="button" data-reset>重新开始猜拳</button>' : ''}
      </div>
    </form>
    ${lineupSheet(rivals, room.rival)}
  </div>`;
}

function poster(title, subtitle, action = '') {
  return `<section class="online-empty"><h2>${title}</h2><p>${subtitle}</p>${action}</section>`;
}

function metrics(u) {
  return `<div class="online-metrics">
    <span>积分<b>${u.points}</b></span>
    <span>战绩 W-L<b>${u.wins}-${u.losses}</b></span>
    <span>净胜 DIFF<b>${signed(u.diff)}</b></span>
  </div>`;
}

function hubHeader(user, connected, activeRoom) {
  return `<header class="classic-dock online-hub-header">
    <div class="online-identity">
      <div>${user.isAdmin ? '<span class="online-badge gold">★ 球馆管理员</span>' : ''}
      <span class="online-badge ${connected ? 'green' : ''}" data-connection>${connected ? '● 在线已连线' : '○ 重连中'}</span></div>
      <h1>${esc(user.clubName)}</h1>
      ${user.coachName ? `<p class="coach-line">主帅 · ${esc(user.coachName)}</p>` : ''}
    </div>
    ${metrics(user)}
    <div class="online-actions"><button class="btn-paper" data-refresh>↻ 刷新</button>
      <button class="btn-ink-outline" data-logout>退出登录</button></div>
  </header>
  ${activeRoom ? `<aside class="online-return">⚡ 你有一场进行中的联机对战房
    <button class="btn-danger" data-rejoin>立即回到对战房 →</button></aside>` : ''}`;
}

function hubTabs(user, tab, count) {
  const tabs = { lobby: '约战大厅 LOBBY', history: '对战记录 HISTORY', rankings: '积分排行榜 RANKINGS', preset: '球队默认预设 PRESET' };
  if (user.isAdmin) tabs.admin = '邀请码管理 ADMIN';
  return Object.entries(tabs).map(([key, label]) =>
    `<button class="para-tab${tab === key ? ' active' : ''}" data-tab="${key}" aria-pressed="${tab === key}">
      ${label}${key === 'lobby' && count ? ` <b>${count}</b>` : ''}</button>`).join('');
}

function versusButtons(u, compact = false, modal = false) {
  const id = esc(u.id);
  const live = u.status === 'online';
  return `<div class="online-actions">
    ${live ? `<button class="online-challenge" data-challenge="${id}">${compact ? '⚡ 挑战' : '⚡ 发起实时联机挑战'}</button>` : ''}
    ${!compact || !live ? `<button class="btn-paper" data-friendly="${id}">${compact ? '友谊赛' :
      live ? '🤖 AI 友谊赛' : '🤖 发起友谊赛 (AI托管)'}</button>` : ''}
    ${modal ? '' : `<button class="btn-ink-outline" data-h2h="${id}" aria-label="H2H · ${esc(u.clubName)}">H2H</button>`}
  </div>`;
}

function noticeSheet(unread) {
  return `<aside class="print-sheet online-notices-sheet">
    <div class="online-bar"><h2>📰 你不在的时候 · 离线友谊赛战报</h2><button data-read class="btn-paper">标为已读 ✓</button></div>
    ${unread.map((n) => `<article>
      <h3>${clubLabel(n.opponent || '友谊赛', n.challengerCoach)} <b>${esc(n.score)}</b>
        ${n.defenderClub || n.defenderCoach ? `<span>守擂 · ${clubLabel(n.defenderClub || '我方', n.defenderCoach)}</span>` : ''}</h3>
      <span><b>${signed(n.delta)}</b> ${n.defended ? '守擂成功' : n.delta === 0 ? '不扣分' : '积分变动'}</span>
      <p>${esc(n.summary)}</p><time>${stamp(n.createdAt)}</time>
    </article>`).join('')}
  </aside>`;
}

function lobbyPanel(user, { clubs, incoming, outgoing, notices }, loading) {
  const unread = notices.filter((n) => !n.read);
  const sorted = [...clubs].sort((a, b) => statusInfo[a.status][1] - statusInfo[b.status][1] || b.points - a.points);
  const opponent = (id, name, coach) => {
    const rival = clubs.find((u) => u.id === id);
    return clubLabel(name || rival?.clubName || '对手', coach || rival?.coachName);
  };
  const count = (s) => clubs.filter((u) => u.status === s).length;
  const clock = (c) => `<b data-expiry="${c.expiresAt}">${timeLeft(c.expiresAt)}</b>s`;
  return `${incoming.map((c) => `<aside class="online-dare">
    <div><h2>⚡ ${opponent(c.fromUserId, c.fromClub, c.challengerCoach)} 向你发起挑战！</h2>
      <span>${esc(venues[c.venueId] || 'LNSY 校园赛场')} · ${esc(plates[c.plateMode] || '默认时段')} · 剩余 ${clock(c)}</span></div>
    <div class="online-actions"><button class="btn-racing" data-accept="${esc(c.id)}">⚡ 接受开战!</button>
      <button class="btn-paper" data-reject="${esc(c.id)}">拒绝</button></div>
  </aside>`).join('')}
  ${outgoing ? `<aside class="online-wait">
    <div>⏳ 已向 ${opponent(outgoing.targetUserId, outgoing.targetClub, outgoing.targetCoach)} 发起实时挑战，等待回应 (${clock(outgoing)})...
      <div class="online-fuse"><i data-fuse></i></div></div>
    <button class="btn-paper" data-friendly="${esc(outgoing.targetUserId)}">改打 AI 友谊赛</button>
  </aside>` : ''}
  ${unread.length ? noticeSheet(unread) : ''}
  <div class="online-bar online-toolbar">
    <div class="online-actions"><span class="online-badge green">在线空闲 <b>${count('online')}</b></span>
      <span class="online-badge gold">比赛中 <b>${count('in_match')}</b></span>
      <span class="online-badge">总俱乐部 <b>${clubs.length}</b></span></div>
    <button class="btn-paper" data-practice>🏀 单人 AI 练习赛 (可倍速)</button>
  </div>
  <div class="online-clubs-grid">${sorted.map((u) => {
    const own = u.id === user.id;
    return `<article class="online-club${own ? ' inverted' : ''}">
      <div class="online-bar"><span class="online-badge ${u.status === 'online' ? 'green' : u.status === 'in_match' ? 'gold' : ''}">
        ${statusInfo[u.status][0]}</span>${own ? '<span class="online-badge">我方俱乐部</span>' : ''}</div>
      <h2>${u.isAdmin ? '★ ' : ''}${esc(u.clubName)}${coachLine(u.coachName)}</h2>
      ${metrics(u)}${own ? '<button class="btn-ink-outline" data-tab="preset">球队默认预设 →</button>' : versusButtons(u)}
    </article>`;
  }).join('')}</div>
  ${loading ? poster('球馆连线中', '正在同步俱乐部名单…') :
    !clubs.some((u) => u.id !== user.id) ? poster('谁来接战？', '球馆首战，等你开场！', user.isAdmin ?
      '<button class="btn-racing" data-tab="admin">邀请码管理 →</button>' :
      '<button class="btn-racing" data-practice>单人 AI 练习赛 →</button>') : ''}`;
}

function matchStrips(matches) {
  if (!matches.length) return poster('首战待揭幕', '赢下第一场，写下交手记录！');
  return `<div class="online-results">${matches.map((raw) => {
    const m = fields(raw);
    const home = clubName(m.homeClub ?? m.homeClubName ?? m.homeName ?? m.home);
    const away = clubName(m.awayClub ?? m.awayClubName ?? m.awayName ?? m.away);
    const counted = flag(m.counted ?? m.isCounted ?? m.ranked ?? m.pointsCounted);
    return `<article><span>${esc(home)}${coachLine(m.homeCoach)}</span><b>${esc(m.scoreText ?? `${m.homeScore ?? '–'} : ${m.awayScore ?? '–'}`)}</b>
      <span>${esc(away)}${coachLine(m.awayCoach)}</span><div><span class="online-badge">${isFriendly(m.mode) ? 'AI友谊赛' : '真人PvP'}</span>
      <span class="online-badge${counted ? ' gold' : ''}">${counted ? '计分' : '友谊'}</span></div></article>`;
  }).join('')}</div>`;
}

function historyPanel(user, { matches, page, pages, total }) {
  if (!total) return poster('暂无对战记录', '完成一场联机对战后，就能在这里回看完整战报。');
  const rows = matches.map(m => {
    const home = m.homeUserId === user.id;
    const won = home ? m.homeScore > m.awayScore : m.awayScore > m.homeScore;
    const points = home ? m.homePtsDelta : m.awayPtsDelta;
    const mode = isFriendly(m.mode) ? (home ? '挑战 AI' : 'AI 守擂') : '真人对战';
    return `<button type="button" class="online-history-row" data-report="${esc(m.matchId)}">
      <span class="online-badge${won ? ' gold' : ''}">${won ? '胜' : '负'}</span>
      <span class="history-meta">${stamp(m.createdAt)}<small>${mode} · ${home ? '主场' : '客场'}</small></span>
      <span class="history-home">${esc(m.homeClub)}${coachLine(m.homeCoach)}</span>
      <b>${m.homeScore} : ${m.awayScore}</b>
      <span>${esc(m.awayClub)}${coachLine(m.awayCoach)}</span>
      <span class="history-points">${m.counted ? signed(points) + ' PT' : '不计分'}</span>
      <span class="history-action">详细战报 →</span>
    </button>`;
  }).join('');
  return `<section class="ink-dock online-rankings-dock">
    <div class="online-bar">
      <h2 class="classic-heading">我的对战记录 <small>共 ${total} 场</small></h2>
      ${pages > 1 ? `<div class="online-actions">
        <button class="btn-ink-outline" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>上一页</button>
        <span>${page} / ${pages}</span>
        <button class="btn-ink-outline" data-page="${page + 1}" ${page === pages ? 'disabled' : ''}>下一页</button>
      </div>` : ''}
    </div>
    <div class="online-table">${rows}</div>
  </section>`;
}

function rankingsPanel(user, { season, rankings, matches }) {
  return `<section class="ink-dock online-rankings-dock">
    <h2 class="classic-heading">积分排行榜 <small>RANKINGS ${esc(season)}</small></h2>
    <div class="online-table">
      <div class="online-rank-row table-labels"><span>#排名</span><span>俱乐部</span><span>积分</span>
        <span>W-L</span><span>净胜分</span><span>连胜</span><span>操作</span></div>
      ${rankings.map((u, i) => {
        const me = u.id === user.id;
        const rank = u.rank || i + 1;
        return `<article class="online-rank-row${me || rank === 1 ? ' inverted' : ''}">
          <b>#${rank}</b><h3><i class="presence ${u.status}" title="${statusInfo[u.status][0]}"></i>
            ${esc(u.clubName)} ${me ? '<span class="online-badge">我方</span>' : ''}${coachLine(u.coachName)}</h3>
          <b data-label="积分">${u.points}</b><b data-label="W-L">${u.wins}-${u.losses}</b>
          <b data-label="净胜">${signed(u.diff)}</b><b data-label="连胜">${esc(u.streak)}</b>
          ${me ? '<span></span>' : versusButtons(u, true)}
        </article>`;
      }).join('') || poster('榜首虚位以待', '约战一场，拿下首分！')}
    </div>
  </section>
  <section class="ink-dock online-rankings-dock"><h2 class="classic-heading">最近对战 <small>RECENT MATCHES</small></h2>
    ${matchStrips(matches)}</section>`;
}

function h2hPanel(target, data) {
  const s = fields(data.summary);
  const diff = num(s.ptsFor) - num(s.ptsAgainst);
  return `<div class="online-bar"><h2 class="classic-heading">
      <span>交手记录 · ${esc(clubName(data.target) ?? target.clubName)}${coachLine(fields(data.target).coachName ?? target.coachName)}</span></h2>
    <button class="btn-paper" data-close>✕ 关闭</button></div>
    <div class="online-metrics">
      <span>交手战绩 W-L · ${num(s.total ?? s.games ?? (num(s.wins) + num(s.losses)))} 场<b>${num(s.wins)}-${num(s.losses)}</b></span>
      <span>总得分对比<b>${num(s.ptsFor)} : ${num(s.ptsAgainst)}</b></span>
      <span>净胜分<b>${signed(diff)}</b></span>
      <span>今日计分场次<b>${num(s.todayCounted ?? s.todayCount ?? s.dailyCount)} / 3</b></span>
    </div>${matchStrips(list(data.matches))}${versusButtons(target, false, true)}`;
}

function wishes(wishIds) {
  const ordered = [...new Set([...wishIds, ...starById.keys()])];
  return ordered.map((id) => {
    const p = starById.get(id);
    const rank = wishIds.indexOf(id) + 1;
    return `<button type="button" class="online-wish" data-wish="${id}" aria-pressed="${!!rank}">
      ${art(p)}<span>${esc(p.nameCn)}<small>${p.pos} · ${p.ovr}</small></span>
      <b>${rank ? `#${rank}` : `顺位 ${p.draftRank}`}</b></button>`;
  }).join('');
}

function presetPanel(preset) {
  return `<aside class="print-sheet online-tip"><h2>离线也能守擂！</h2>
    <p>离线时，AI 会优先挑选心愿名单中的球员，按你的战术迎战。守擂成功 <b>+1</b> 积分，失利不扣分。</p></aside>
    <form class="online-preset">
      <div class="classic-dock lineup-book"><h2 class="classic-heading">默认战术板 <small>GAME PLAN</small></h2>
        <label class="online-coach-field">教练名 COACH NAME
          <input name="coachName" required minlength="2" maxlength="16" autocomplete="nickname" value="${esc(preset.coachName)}">
        </label>
        ${tacticBoard(preset.tactics)}
        <button type="submit" class="btn-racing">💾 保存离线防守预设</button>
      </div>
      <section class="classic-dock online-wishes">
        <div class="online-bar"><h2 class="classic-heading">选秀心愿单 <small>DRAFT ORDER</small></h2>
          <button type="button" class="btn-paper" data-defaults>重置默认顺位</button></div>
        <p>按点击顺序优先选取最多 10 人，再点一次移除。其余球员按默认顺位排列。</p>
        <div class="online-wish-grid">${wishes(preset.wishIds)}</div>
      </section>
    </form>`;
}

function adminPanel(invites, generated) {
  const unused = invites.filter((i) => !i.used).length;
  return `<section class="classic-dock online-admin-dock">
    <div class="online-bar"><h2 class="classic-heading">邀请码管理 <small>ADMIN</small></h2>
      <div class="online-actions"><span class="online-badge gold">总计 <b>${invites.length}</b></span>
        <span class="online-badge green">未使用 <b>${unused}</b></span>
        <span class="online-badge">已使用 <b>${invites.length - unused}</b></span></div></div>
    <div class="online-actions"><button class="btn-racing" data-generate>⚡ 一键生成 10 个邀请码</button>
      <button class="btn-paper" data-copy-unused ${unused ? '' : 'disabled'}>📋 复制全部未使用邀请码</button></div>
    ${generated.length ? `<div class="print-sheet online-tray">
      <div class="online-bar"><h3>本次新生成 · ${generated.length} 张</h3><button class="btn-paper" data-copy-new>复制本批</button></div>
      <div>${generated.map((code) => `<button data-copy="${esc(code)}" title="点击复制"><b>${esc(code)}</b></button>`).join('')}</div>
    </div>` : ''}
    <div class="online-table">
      <div class="online-invite table-labels"><span>邀请码</span><span>状态</span><span>创建时间</span><span>操作</span></div>
      ${invites.map((i) => `<article class="online-invite">
        <b>${esc(i.code)}</b><span class="online-badge${i.used ? '' : ' green'}" ${i.usedAt ? `title="注册于 ${stamp(i.usedAt)}"` : ''}>
          ${i.used ? `已由 ${esc(i.usedByClub || '球队')}${i.usedByCoach ? ` · ${esc(i.usedByCoach)}` : ''} 注册` : '● 未使用'}</span>
        <time>${stamp(i.createdAt)}</time><button class="btn-paper" data-copy="${esc(i.code)}">复制</button>
      </article>`).join('') || poster('开门迎新队', '生成第一批邀请码，邀请对手进场！')}
    </div>
  </section>`;
}

async function copyCodes(codes) {
  const text = codes.join('\n');
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.append(input);
    try {
      input.select();
      if (!document.execCommand('copy')) throw new Error('无法自动复制，请手动复制邀请码');
    } finally {
      input.remove();
    }
  }
  triggerComicPop(`已复制 ${codes.length === 1 ? text : `${codes.length} 个邀请码`}`);
}

function timeLeft(expiresAt) {
  return expiresAt ? Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)) : '—';
}

function createRoomController(root, { solo, user, connected, launch, back, report }) {
  const scope = new AbortController();
  const { signal } = scope;
  const on = (name, handler) => root.addEventListener(name, handler, { signal });
  const find = (selector) => root.querySelector(selector);
  const players = new Map(starById);
  const team = (ids) => ids.map((id) => players.get(id));
  const opponent = () => team([...room.rival.starterIds, ...room.rival.benchIds]);
  const onlineAction = (action, data = {}) => api.onlineRoomAction(room.roomId, { action, ...data });
  const myTurn = () => room.currentSeat === room.mySeat;
  const remaining = (deadline = room.pickDeadlineAt) => Math.max(0, deadline - performance.now() - offset);
  const available = (id) => room.pool.some((p) => (p.id ?? p) === id) &&
    !room.picks.some((p) => p.playerId === id);
  let room, venue, plate, selected, swap, ids, lastTap, plan, offset, aiAt, lastPaint;
  let clock, digits, progress;
  let lastDraftSecond = Infinity;
  let revealTimer, frame, lastSync = 0, busy = false, syncing = false, locked = false;
  let awaitingRoster = false;

  function stop() {
    scope.abort();
    clearTimeout(revealTimer);
    cancelAnimationFrame(frame);
    clearInterval(backup);
    root.removeAttribute('aria-busy');
  }

  function refreshMatchup() {
    find('.matchup-panel').innerHTML = matchup(team(ids.slice(0, 5)), opponent().slice(0, 5), plan, room);
  }

  function preview() {
    if (!players.has(selected)) return;
    find('.is-inspected')?.classList.remove('is-inspected');
    find(`[data-pick="${selected}"]`)?.classList.add('is-inspected');
    find('.classic-scout').innerHTML = scout(players.get(selected), available(selected), !myTurn());
  }

  function paintDraft() {
    if (!find('.draft-pool')) {
      root.innerHTML = board(players, room);
      window.scrollTo(0, 0);
    }
    const strip = (seat) => rosterStrip(seat, players, room.picks.at(-1)?.playerId, room.currentSeat === seat.seat);
    find('.draft-top').innerHTML = `${strip(room.me)}
      <div class="pick-clock ${myTurn() ? '' : 'ai'}">
        <strong>${myTurn() ? '轮到你挑' : room.pvp ? '等待对手挑选...' : 'AI 挑选中...'}</strong>
        <div><b></b>s</div><i><i></i></i>
      </div>${strip(room.rival)}`;
    markChoice(find('[data-config-group="autoPickMode"]'), room.autoPickMode);
    for (const tile of root.querySelectorAll('[data-pick]')) {
      const pick = room.picks.find((item) => item.playerId === tile.dataset.pick);
      tile.classList.toggle('claimed', !!pick);
      tile.setAttribute('aria-disabled', String(!!pick || !myTurn()));
      if (pick) {
        const mine = pick.seat === room.mySeat;
        tile.classList.add(mine ? 'side-0' : 'side-1');
        tile.querySelector('em').textContent = mine ? '我方已选' : '对手已选';
      }
    }
    if (!available(selected)) selected = [...players.keys()].find(available);
    preview();
  }

  function tick() {
    if (signal.aborted) return;
    const setup = room.phase === 'lineup';
    const left = remaining(setup ? room.lineupDeadlineAt : room.pickDeadlineAt);
    const time = setup ? String(Math.ceil(left / 1000)) : (Math.ceil(left / 100) / 10).toFixed(1);
    if (digits && digits.textContent !== time) digits.textContent = time;
    if (room.phase === 'draft' && digits && left > 0) {
      const second = Math.ceil(left / 1000);
      if (second < lastDraftSecond) {
        lastDraftSecond = second;
        courtSfx.draftTick(left < 2500);
      }
    }
    if (clock) {
      clock.classList.toggle('urgent', left < 2500);
      progress.style.transform = `scaleX(${Math.min(1, left / 8000)})`;
      if (solo && !busy && !syncing && performance.now() >= lastSync) {
        if (room.aiPending && performance.now() >= aiAt) run(() => api.stepClassicAi(room.roomId));
        else if (!room.aiPending && !left) run(() => api.pickClassicPlayer(room.roomId, { resolveTimeout: true }));
      }
    }
    if (clock || digits) frame = requestAnimationFrame(tick);
  }

  function paint(reveal = false) {
    cancelAnimationFrame(frame);
    clearTimeout(revealTimer);
    revealTimer = null;
    if (room.phase === 'rps' || reveal) {
      root.innerHTML = duel(room, venue, plate, reveal || (room.rpsResult?.tie && !room.me.rpsSubmitted));
      if (reveal) revealTimer = setTimeout(() => paint(), 1300);
    } else if (room.phase === 'draft') {
      paintDraft();
    } else if (room.phase === 'lineup') {
      if (!find('.lineup-grid')) window.scrollTo(0, 0);
      root.innerHTML = awaitingRoster
        ? header(room, 3, '开赛排阵') + poster('阵容集结中', '正在同步双方的 10 人大名单…')
        : lineup(room, team(ids), opponent(), plan, venue, plate, locked, players.get(swap));
      if (locked && !awaitingRoster) {
        find('.lineup-sheet').inert = true;
        for (const control of root.querySelectorAll('.lineup-book button, .lineup-book input')) control.disabled = true;
      }
    }
    clock = find('.pick-clock');
    digits = find('.pick-clock b, .duel-reveal-bar b, [data-lineup-clock]');
    progress = clock?.querySelector('i i');
    tick();
  }

  function update(payload, sent = performance.now()) {
    if (signal.aborted || !payload) return;
    const envelope = fields(payload);
    const raw = payload.room ? fields(payload.room) : envelope;
    const previous = room;
    if (previous && roomIdOf(raw) && roomIdOf(raw) !== previous.roomId) return;
    if (raw.phase === 'closed' || raw.phase === 'final') {
      back(raw.phase === 'closed' ? '对战房已关闭' : '比赛已结束');
      return;
    }
    const matchId = envelope.matchId ?? raw.matchId;
    const initialSnapshot = envelope.initialSnapshot ?? raw.initialSnapshot;
    if (matchId && (initialSnapshot || raw.phase === 'match')) {
      // A reconnect can start directly in the match. Keep the server's home/away order
      // even when we are the away coach, and support pushes carrying only onlineMeta.
      const matchRoom = normalizeRoom({ ...envelope, ...raw }, previous, solo, user);
      const [home, away] = matchRoom.seats;
      return launch({
        ...(solo ? { ...payload, mode: 'classic', classicRoomId: matchRoom.roomId } :
          { mode: matchRoom.mode, roomId: matchRoom.roomId, mySeat: matchRoom.mySeat,
            venueId: initialSnapshot?.venueId ?? matchRoom.venueId, plateMode: initialSnapshot?.plateMode ?? matchRoom.plateMode }),
        matchId, initialSnapshot, isOnline: !solo, allowSpeedControl: solo, isClassic: true,
        homeClubName: home.clubName, homeCoachName: home.coachName,
        awayClubName: away.clubName, awayCoachName: away.coachName,
        onlineMeta: {
          ...initialSnapshot?.onlineMeta, ...envelope.onlineMeta,
          homeClub: home.clubName, homeCoach: home.coachName,
          awayClub: away.clubName, awayCoach: away.coachName,
        },
      });
    }
    if (!raw.phase) return;
    // REST replies and websocket broadcasts may arrive in either order.
    if (previous && ((raw.serverNow && epoch(raw.serverNow) < previous.serverNow) ||
        (raw.picks && raw.picks.length < previous.picks.length) ||
        (previous.phase === 'lineup' && raw.phase !== 'lineup') ||
        (previous.phase === 'draft' && raw.phase === 'rps'))) return;
    room = normalizeRoom(raw, previous, solo, user);
    offset = room.serverNow - (sent + performance.now()) / 2;
    if (!previous || room.picks.length > previous.picks.length) {
      lastDraftSecond = Infinity;
      if (previous) courtSfx.draftStamp();
    }
    if (!previous) {
      window.scrollTo(0, 0);
      venue = room.venueId;
      plate = room.plateMode;
      // The server removes picks from the pool. Seed all 24 for mid-draft re-entry.
      for (const p of room.pool) {
        if (starById.has(p.id)) players.set(p.id, normalizePlayer(fields(p)));
      }
    } else if (!solo) {
      venue = room.venueId;
      plate = room.plateMode;
    }
    if (room.phase === 'lineup') {
      awaitingRoster = room.seats.some((s) => s.playerIds.length < 10);
      if (!awaitingRoster && !ids) {
        ids = [...room.me.starterIds, ...room.me.benchIds];
        plan = { ...room.me.tactics };
        const lineup = { players: room.seats.flatMap(seat => team(seat.starterIds)) };
        import('../campus/matchRenderer3D.js').then(view => view.warmCourt(venue, signal, lineup)).catch(() => {});
      }
      locked ||= room.me.ready;
    }
    if (room.aiPending && (!previous?.aiPending || room.picks.length !== previous.picks.length)) {
      lastTap = null;
      aiAt = performance.now() + Math.max(0, 750 - (8000 - remaining()));
    }
    const picked = previous && room.picks.slice(previous.picks.length).find((p) => p.source === 'timeout');
    if (picked) triggerComicPop(`⏱ 8秒超时 · 自动补选 ${players.get(picked.playerId)?.nameCn || '球员'}！`);
    // A push, its HTTP acknowledgement and a backup sync often describe the same turn.
    // Keep the clock calibrated above, but preserve focus and the current reveal animation.
    const state = JSON.stringify([room.roomId, room.phase, room.seats, room.rpsResult, room.myRpsChoice,
      room.picks.length, room.currentSeat, room.autoPickMode, room.lineupDeadlineAt, venue, plate, locked]);
    if (state === lastPaint) return;
    lastPaint = state;
    if (revealTimer && room.phase === 'draft' && !room.picks.length) return;
    const result = room.rpsResult;
    const reveal = previous?.phase === 'rps' && room.phase === 'draft' && !!result && !room.picks.length;
    if (reveal) {
      if (result.winnerSeat === room.mySeat) courtSfx.rpsWin();
      else courtSfx.rpsLose();
    } else if (result?.tie && previous?.phase === 'rps' &&
        (!previous.rpsResult || result.round !== previous.rpsResult.round)) {
      courtSfx.rpsTie();
    }
    paint(reveal);
  }

  async function sync() {
    if (signal.aborted || syncing || !room) return;
    syncing = true;
    const sent = performance.now();
    try {
      const result = await (solo ? api.getClassicRoom(room.roomId) : api.onlineGetRoom(room.roomId));
      update(result, sent);
    } catch (error) {
      if (signal.aborted) return;
      if (error.status === 404) back('房间已结束');
      else if (error.status === 401 || error.status === 403) report(error);
      lastSync = performance.now() + 2500;
    } finally {
      syncing = false;
    }
  }

  const backup = solo ? null : setInterval(() => {
    if (!room || busy) return;
    const due = room.phase === 'draft' ? !remaining() :
      room.phase === 'lineup' ? awaitingRoster || locked || !remaining(room.lineupDeadlineAt) :
      room.me.rpsSubmitted || !remaining(epoch(room.rpsDeadlineAt));
    if (!connected() || due) sync();
  }, 2500);

  async function run(action) {
    if (busy || signal.aborted) return;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    const sent = performance.now();
    try {
      const res = await action();
      if (!signal.aborted) await update(res, sent);
    } catch (error) {
      if (signal.aborted) return;
      if (error.status !== 409 || room.phase === 'lineup') report(error);
      await sync();
    } finally {
      busy = false;
      if (!signal.aborted) root.removeAttribute('aria-busy');
    }
  }

  function pick(playerId) {
    if (!myTurn() || !available(playerId)) return;
    run(() => solo ? api.pickClassicPlayer(room.roomId, { seat: 0, playerId }) : onlineAction('pick', { playerId }));
  }

  function inspect(event) {
    const tile = event.target.closest('[data-pick]');
    if (!tile || tile.dataset.pick === selected) return;
    selected = tile.dataset.pick;
    preview();
  }
  on('pointerover', inspect);
  on('focusin', inspect);

  function configure({ configKey, configVal }) {
    if (configKey === 'venueId') {
      if (!solo) return;
      venue = configVal;
      plate = LNSY_VENUES[configVal].defaultPlate;
      paint();
      return;
    }
    const config = { [configKey]: configVal };
    run(() => solo ? api.updateClassicConfig(room.roomId, config) : onlineAction('config', config));
  }

  on('click', (event) => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    const data = button.dataset;
    if ('leave' in data) {
      if (solo) return back();
      return run(async () => {
        await onlineAction('leave');
        if (!signal.aborted) back();
      });
    }
    if (revealTimer && 'advance' in data) return paint();
    if (revealTimer || locked) return;
    if (data.configKey) return configure(data);
    if ('reset' in data && solo) {
      return run(async () => {
        const fresh = await api.createClassicRoom({ opponentMode: 'ai', venueId: venue, autoPickMode: room.autoPickMode });
        room = ids = selected = swap = lastTap = null;
        return fresh;
      });
    }
    if (data.hand) {
      courtSfx.rpsSlam();
      run(() => solo ? api.submitClassicRps(room.roomId, { choice: data.hand, seat: 0 }) :
        onlineAction('rps', { choice: data.hand }));
    }
    if ('fast' in data && !room.pvp) run(() => solo ? api.quickDraftClassic(room.roomId) : onlineAction('quickDraft'));
    if ('confirm' in data) pick(selected);
    if (data.pick) {
      inspect(event);
      if (button.getAttribute('aria-disabled') === 'true') return;
      const touch = event.pointerType === 'touch' || (!event.pointerType && event.detail && matchMedia('(pointer: coarse)').matches);
      const now = performance.now();
      if (!touch || (lastTap?.id === data.pick && now - lastTap.at < 550)) {
        lastTap = null;
        pick(data.pick);
      } else {
        lastTap = { id: data.pick, at: now };
      }
    }
    if (data.tacticKey) {
      const { tacticKey, tacticVal } = data;
      markChoice(button.parentElement, tacticVal);
      if (tacticKey === 'venueId') venue = tacticVal;
      else if (tacticKey === 'plateMode') plate = tacticVal;
      else {
        plan[tacticKey] = tacticVal;
        refreshMatchup();
      }
    }
    if (data.swap) {
      if (swap && swap !== data.swap) {
        const a = ids.indexOf(swap), b = ids.indexOf(data.swap);
        [ids[a], ids[b]] = [ids[b], ids[a]];
        courtSfx.cardFlip();
        refreshMatchup();
      }
      swap = swap ? null : data.swap;
      find('.lineup-sheet').outerHTML = lineupSheet(team(ids), room.me, players.get(swap));
      find(`[data-swap="${data.swap}"]`).focus({ preventScroll: true });
    }
  });
  on('change', ({ target }) => {
    if (target.name === 'intensity') plan.intensity = Number(target.value);
  });
  on('submit', (event) => {
    event.preventDefault();
    if (locked) return;
    const config = { ...plan, starterIds: ids.slice(0, 5) };
    run(async () => {
      if (solo) {
        await api.updateClassicLineup(room.roomId, { ...config, venueId: venue, plateMode: plate });
        if (!signal.aborted) return api.startClassicMatch(room.roomId);
      } else {
        const result = await onlineAction('ready', config);
        if (!signal.aborted && !locked && !result?.matchId && room.phase === 'lineup') {
          locked = true;
          paint();
        }
        return result;
      }
    });
  });
  return { stop, update, sync, get id() { return room?.roomId; } };
}

export function createClassicView(root, ctx) {
  let dispose;

  async function mount(options) {
    const scope = new AbortController();
    const { signal } = scope;
    const find = (selector) => root.querySelector(selector);
    const on = (name, handler) => root.addEventListener(name, handler, { signal });
    const me = ctx.getOnlineUser?.();
    if (!me || !api.getOnlineToken()) return ctx.logoutOnline?.();
    let viewMode = 'hub', tab = 'lobby';
    let user = club(me), room, preset, rankings, invites, history;
    let connected = false, launching = false, loading = false;
    let generated = [], revision = 0, tabRequest = 0;
    let cancelled, fuseStart;
    const pending = new Set();
    const hubData = { clubs: [], incoming: [], outgoing: null, notices: [], activeRoom: null };

    function clearScreen() {
      room?.stop();
      room = null;
      find('dialog')?.close();
      root.replaceChildren();
      window.scrollTo(0, 0);
    }

    dispose = () => {
      scope.abort();
      clearInterval(clock);
      unwatch();
      clearScreen();
    };

    function showError(message) {
      const banner = find('.online-error');
      if (banner) {
        banner.hidden = false;
        banner.textContent = message;
      } else triggerComicPop(message, null, 'red');
    }

    function report(error) {
      if (signal.aborted) return;
      if (error.status === 401 || error.status === 403) return ctx.logoutOnline?.('登录已失效，请重新登录。');
      showError(error.message || '连接失败，请重试');
    }

    async function task(key, action) {
      if (signal.aborted || pending.has(key)) return;
      pending.add(key);
      try {
        await action(() => !signal.aborted);
      } catch (error) {
        report(error);
      } finally {
        pending.delete(key);
      }
    }

    function setUser(raw) {
      user = club(raw);
      ctx.setOnlineUser(raw);
    }

    const rendered = new WeakMap();
    function renderIfChanged(node, html) {
      if (rendered.get(node) === html) return;
      node.innerHTML = html;
      rendered.set(node, html);
    }

    function draw(force = false) {
      if (signal.aborted || viewMode !== 'hub') return;
      if (!find('.online-hub')) {
        root.innerHTML = `<div class="online-hub">
          <div data-hub-head></div><nav class="para-tabs online-hub-tabs" aria-label="联机大厅导航"></nav>
          <p class="online-error" role="alert" hidden></p>
          <div class="online-content"></div>
          <dialog class="ink-dock online-h2h-modal" aria-label="交手记录"></dialog>
        </div>`;
      }
      const count = hubData.incoming.length + hubData.notices.filter((n) => !n.read).length;
      renderIfChanged(find('[data-hub-head]'), hubHeader(user, connected, hubData.activeRoom));
      renderIfChanged(find('.online-hub-tabs'), hubTabs(user, tab, count));
      const content = find('.online-content');
      // Preserve radio focus, the wish order and unsaved tactics across lobby pushes.
      if (!force && tab === 'preset' && find('.online-preset')) return;
      if (tab === 'lobby') renderIfChanged(content, lobbyPanel(user, hubData, loading));
      else if (tab === 'preset') renderIfChanged(content, presetPanel(preset));
      else if (tab === 'history' && history) renderIfChanged(content, historyPanel(user, history));
      else if (tab === 'rankings' && rankings) renderIfChanged(content, rankingsPanel(user, rankings));
      else if (tab === 'admin' && user.isAdmin && invites) renderIfChanged(content, adminPanel(invites, generated));
      else renderIfChanged(content, poster('接入球馆', '正在同步数据…'));
    }

    function mergeLobby(raw) {
      const data = fields(raw?.lobby ?? raw);
      revision++;
      const clubs = data.clubs ?? data.users;
      if (Array.isArray(clubs)) {
        hubData.clubs = clubs.map(club);
        const me = hubData.clubs.find((u) => u.id === user.id);
        if (data.user) setUser(me?.rank ? { ...data.user, rank: me.rank } : data.user);
        else if (me) setUser({ ...user, clubName: me.clubName, coachName: me.coachName || user.coachName,
          points: me.points, rank: me.rank, wins: me.wins, losses: me.losses, diff: me.diff });
        if (rankings && tab === 'rankings') {
          if (hubData.clubs.every((u) => u.rank)) rankings.rankings = [...hubData.clubs].sort((a, b) => a.rank - b.rank);
          else {
            const live = new Map(hubData.clubs.map((u) => [u.id, u.status]));
            for (const u of rankings.rankings) u.status = live.get(u.id) ?? u.status;
          }
        }
      } else if (data.user) setUser(data.user);
      if (data.notices) hubData.notices = list(data.notices).map(notice);
      if ('activeRoom' in data) hubData.activeRoom = data.activeRoom;
      const challenges = list(data.challenges).map(challenge);
      const incoming = data.incomingChallenges ?? data.incoming;
      if (incoming || data.challenges) {
        hubData.incoming = incoming ? list(incoming).map(challenge) : challenges.filter((c) => c.targetUserId === user.id);
      }
      if ('outgoingChallenge' in data || 'outgoingChallenges' in data || 'outgoing' in data || data.challenges) {
        const outgoing = data.outgoingChallenge ?? data.outgoingChallenges ?? data.outgoing;
        const next = Array.isArray(outgoing) ? outgoing[0] : outgoing;
        setOutgoing(next ? challenge(next) : challenges.find((c) => c.fromUserId === user.id));
      }
      loading = false;
      draw();
    }

    function setOutgoing(next) {
      if (next?.id !== hubData.outgoing?.id) fuseStart = Date.now();
      hubData.outgoing = next || null;
    }

    function refreshLobby() {
      return task('lobby', async (current) => {
        const before = revision;
        try {
          const data = await api.onlineLobby();
          if (current() && before === revision) mergeLobby(data);
        } finally {
          if (current() && loading) {
            loading = false;
            draw();
          }
        }
      });
    }

    async function openTab(next, page = 1) {
      if (next === 'admin' && !user.isAdmin) return;
      tab = next;
      const request = ++tabRequest;
      find('.online-error').hidden = true;
      if (tab === 'preset') preset ??= {
        coachName: user.coachName, tactics: { ...user.tactics }, wishIds: user.wishIds.slice(0, 10),
      };
      draw(true);
      if (next === 'history') {
        const result = await api.onlineHistory(page);
        if (signal.aborted || tabRequest !== request) return;
        history = result;
        draw();
        return;
      }
      if (next !== 'rankings' && next !== 'admin') return;
      const res = next === 'rankings' ? await api.onlineLeaderboard() : await api.onlineAdminInvites();
      if (signal.aborted || tabRequest !== request || !user) return;
      const data = fields(res);
      if (next === 'rankings') {
        rankings = {
          season: data.season?.name ?? data.season ?? '',
          rankings: list(data.rankings ?? data.leaderboard ?? data.clubs ?? res).map(club),
          matches: list(data.recentMatches ?? data.matches),
        };
      } else invites = list(data.invites ?? data.codes ?? res).map(invite);
      draw();
    }

    function hub() {
      clearScreen();
      viewMode = 'hub';
      tab = 'lobby';
      loading = !hubData.clubs.length;
      draw();
      // The first subscription supplies a fresh lobby, including any pending invites.
      if (!connected || hubData.clubs.length) return refreshLobby();
    }

    function back(message) {
      if (signal.aborted) return;
      if (viewMode === 'online_room') hubData.activeRoom = null;
      if (message) triggerComicPop(message);
      hub();
    }

    async function launch(options) {
      if (signal.aborted || launching) return;
      launching = true;
      try {
        await ctx.launchMatch(options);
      } finally {
        if (!signal.aborted) launching = false;
      }
    }

    function enterRoom(raw, solo = false) {
      if (signal.aborted || launching) return;
      const next = raw.room ?? raw;
      if (!solo && viewMode === 'solo_room') {
        hubData.activeRoom = next;
        return;
      }
      // Some challenge acknowledgements contain only a room reference.
      if (!solo && !next.phase && !fields(raw).matchId && roomIdOf(next)) {
        return task('roomDetails', async (current) => {
          const res = await api.onlineGetRoom(roomIdOf(next));
          if (current() && (res?.room ?? res)?.phase) enterRoom(res);
        });
      }
      if (room && room.id === roomIdOf(next)) return room.update(raw);
      clearScreen();
      viewMode = solo ? 'solo_room' : 'online_room';
      if (!solo) {
        hubData.activeRoom = next;
        setOutgoing(null);
      }
      room = createRoomController(root, { solo, user, connected: () => connected, launch, back, report });
      room.update(raw);
      if (next.phase === 'rps') {
        for (const player of stars) {
          const image = new Image();
          image.fetchPriority = 'low';
          image.src = cardThumbnail(player.art);
        }
      }
      ctx.prefetch('live');
    }

    function connect() {
      connected = ctx.presence.readyState === WebSocket.OPEN;
      return ctx.presence.watchLobby({
        onOpen() {
          connected = true;
          draw();
          if (viewMode === 'online_room') room.sync();
        },
        onClose() {
          connected = false;
          draw();
        },
        onLobbyUpdate: mergeLobby,
        onChallengeIncoming(data) {
          const c = challenge(data);
          if (!hubData.incoming.some((item) => item.id === c.id)) courtSfx.challengeIncoming();
          hubData.incoming = [c, ...hubData.incoming.filter((x) => x.id !== c.id)];
          triggerComicPop('⚡ 收到新约战挑战!!');
          draw();
        },
        onChallengeResolved(raw) {
          const data = fields(raw);
          const id = challenge(data).id;
          hubData.incoming = hubData.incoming.filter((c) => c.id !== id);
          const outgoing = !!hubData.outgoing && (!id || id === hubData.outgoing.id);
          if (outgoing) setOutgoing(null);
          if (data.room && (data.accepted !== false && !['expired', 'rejected', 'declined'].includes(data.status))) {
            return enterRoom(data);
          }
          if (outgoing && id !== cancelled) triggerComicPop('对手已拒绝或超时', null, 'red');
          draw();
          refreshLobby();
        },
        onRoomUpdate(data) {
          const next = data.room ?? data;
          if (viewMode === 'online_room') room.update(data);
          else if (roomIdOf(next) === roomIdOf(hubData.activeRoom)) {
            hubData.activeRoom = ['final', 'closed'].includes(next.phase) ? null : next;
            draw();
          }
        },
        onRoomMatchStart(raw) {
          if (viewMode === 'solo_room') return;
          const data = fields(raw);
          const active = fields(data.room ?? hubData.activeRoom);
          const match = { ...data, phase: 'match' };
          if (viewMode === 'online_room') return room.update(match);
          enterRoom({ ...active, ...match });
        },
        onNoticeNew(data) {
          const item = notice(data.notice ?? data);
          hubData.notices = [item, ...hubData.notices.filter((n) => n.id !== item.id)];
          triggerComicPop('📰 收到新离线友谊赛战报');
          draw();
        },
      });
    }

    const clock = setInterval(() => {
      if (viewMode !== 'hub') return;
      for (const node of root.querySelectorAll('[data-expiry]')) {
        node.textContent = timeLeft(num(node.dataset.expiry));
      }
      const outgoing = hubData.outgoing;
      const fuse = find('[data-fuse]');
      if (fuse && outgoing?.expiresAt) {
        const portion = (outgoing.expiresAt - Date.now()) / Math.max(1, outgoing.expiresAt - fuseStart);
        fuse.style.transform = `scaleX(${Math.min(1, Math.max(0, portion))})`;
      }
      const count = hubData.incoming.length;
      hubData.incoming = hubData.incoming.filter((c) => timeLeft(c.expiresAt) !== 0);
      const expired = outgoing && timeLeft(outgoing.expiresAt) === 0;
      if (expired) {
        setOutgoing(null);
        triggerComicPop('对手已拒绝或超时', null, 'red');
      }
      if (expired || count !== hubData.incoming.length) {
        draw();
        refreshLobby();
      }
    }, 500);

    async function sendChallenge(targetUserId, friendly, current) {
      find('dialog')?.close();
      if (friendly && hubData.outgoing) {
        cancelled = hubData.outgoing.id;
        try {
          await api.onlineRespondChallenge(cancelled, false);
        } catch (error) {
          if (![404, 409].includes(error.status)) throw error;
        }
        if (!current() || viewMode !== 'hub') return;
        setOutgoing(null);
      }
      const res = await api.onlineChallenge({ targetUserId, friendly });
      if (!current() || viewMode !== 'hub') return;
      if (res.room || res.phase || fields(res).roomId) return enterRoom(res);
      const sent = challenge(res);
      setOutgoing({ ...sent, targetUserId: sent.targetUserId || targetUserId });
      // Challenges started from rankings or H2H should also show the response timer.
      await openTab('lobby');
      window.scrollTo(0, 0);
    }

    async function showH2H(id, current) {
      const modal = find('dialog');
      const target = hubData.clubs.find((u) => u.id === id) ?? rankings?.rankings.find((u) => u.id === id);
      modal.innerHTML = `<div class="online-bar"><h2>交手记录同步中…</h2><button class="btn-paper" data-close>✕ 关闭</button></div>`;
      modal.showModal();
      try {
        const data = await api.onlineH2H(id);
        if (!current() || !modal.open) return;
        modal.innerHTML = h2hPanel(target, data);
        modal.querySelector('[data-close]').focus();
      } catch (error) {
        modal.close();
        throw error;
      }
    }

    on('click', (event) => {
      if (room) return;
      const button = event.target.closest('button');
      if (!button || button.type === 'submit' && button.form) return;
      const data = button.dataset;
      const error = find('.online-error');
      if (error) error.hidden = true;
      if (viewMode !== 'hub') return;
      if ('logout' in data) return ctx.logoutOnline?.();
      if ('practice' in data) return task('practice', async (current) => {
        const res = await api.createClassicRoom({ opponentMode: 'ai' });
        if (current() && !room) enterRoom(res, true);
      });
      if ('refresh' in data) {
        refreshLobby();
        if (tab === 'rankings' || tab === 'admin' || tab === 'history') task(tab, () => openTab(tab));
        return;
      }
      if ('rejoin' in data) return task('rejoin', async (current) => {
        const res = await api.onlineGetRoom(roomIdOf(hubData.activeRoom));
        if (current() && !room) enterRoom(res);
      });
      if (data.report) return ctx.navigate('analytics', { isClassic: true, matchId: data.report, historyPage: history.page });
      if (data.page) return task('history', () => openTab('history', Number(data.page)));
      if (data.tab) return openTab(data.tab).catch(report);
      if ('read' in data) return task('read', async (current) => {
        const ids = new Set(hubData.notices.map((n) => n.id));
        await api.onlineMarkNoticesRead();
        if (!current()) return;
        for (const n of hubData.notices) if (ids.has(n.id)) n.read = true;
        draw();
      });
      if ('close' in data) return find('dialog').close();
      if (data.h2h) return task('h2h', (current) => showH2H(data.h2h, current));
      if (data.challenge || data.friendly) return task('challenge', (current) =>
        sendChallenge(data.challenge || data.friendly, !!data.friendly, current));
      if (data.accept || data.reject) return task('respond', async (current) => {
        const id = data.accept || data.reject;
        const res = await api.onlineRespondChallenge(id, !!data.accept);
        if (!current()) return;
        hubData.incoming = hubData.incoming.filter((c) => c.id !== id);
        if (res.room || res.phase || fields(res).roomId) enterRoom(res);
        else draw();
      });
      if (data.tacticKey) {
        preset.tactics[data.tacticKey] = data.tacticVal;
        markChoice(button.parentElement, data.tacticVal);
      }
      if (data.wish || 'defaults' in data) {
        const ids = preset.wishIds;
        if (!data.wish) ids.length = 0;
        else if (ids.includes(data.wish)) ids.splice(ids.indexOf(data.wish), 1);
        else if (ids.length < 10) ids.push(data.wish);
        else return triggerComicPop('已选满 10 人，请先移除一人');
        find('.online-wish-grid').innerHTML = wishes(ids);
        if (data.wish) find(`[data-wish="${data.wish}"]`).focus({ preventScroll: true });
      }
      if (tab !== 'admin' || !user.isAdmin) return;
      if ('generate' in data) task('generate', async (current) => {
        const res = fields(await api.onlineAdminGenerateInvites());
        if (!current()) return;
        generated = list(res.generated ?? res.codes ?? res.newCodes).map((i) => invite(i).code);
        if (generated.length === 10) courtSfx.inviteGenerated();
        if (res.invites) invites = res.invites.map(invite);
        else {
          const result = await api.onlineAdminInvites();
          if (!current()) return;
          invites = list(result.invites ?? result.codes ?? result).map(invite);
        }
        draw();
      });
      if (data.copy) task('copy', () => copyCodes([data.copy]));
      if ('copyNew' in data) task('copy', () => copyCodes(generated));
      if ('copyUnused' in data) task('copy', () => copyCodes(invites.filter((i) => !i.used).map((i) => i.code)));
    });

    on('input', ({ target }) => {
      if (!room && target.name === 'coachName') preset.coachName = target.value;
    });
    on('change', ({ target }) => {
      if (!room && target.name === 'intensity') preset.tactics.intensity = Number(target.value);
    });
    on('submit', (event) => {
      if (room) return;
      event.preventDefault();
      const form = event.target;
      const submit = form.querySelector('[type="submit"]');
      find('.online-error').hidden = true;
      if (tab === 'preset') task('save', async (current) => {
        submit.disabled = true;
        const saved = {
          coachName: form.elements.coachName.value.trim(),
          tactics: { ...preset.tactics }, wishIds: [...preset.wishIds],
        };
        try {
          const res = await api.onlineSavePreset(saved);
          if (!current()) return;
          revision++;
          setUser(res.user);
          preset.coachName = user.coachName;
          form.elements.coachName.value = user.coachName;
          for (const rows of [hubData.clubs, rankings?.rankings]) {
            const mine = rows?.find((row) => row.id === user.id);
            if (mine) mine.coachName = user.coachName;
          }
          draw();
          triggerComicPop('离线防守预设已保存！');
        } finally {
          submit.disabled = false;
        }
      });
    });

    const unwatch = connect();
    if (options?.historyPage) {
      hub();
      return task('history', () => openTab('history', options.historyPage));
    }
    return hub();
  }

  return { mount, unmount: () => dispose?.() };
}
