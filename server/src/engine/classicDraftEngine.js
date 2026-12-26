import { randomUUID } from 'node:crypto';
import { LNSY_VENUES, POSITIONS, SHIYAN_24, canonicalPlayerId, getShiyanPlayer, getUltimateForPlayer }
  from '../../../shared/basketball-constants.js';
import { WS_SERVER_EVENTS } from '../../../shared/protocol.js';
import { enrichPlayer, fail } from '../db/store.js';
import { validateTactics } from './tacticsMath.js';

const PICK_MS = 8000;
const AI_DELAY_MS = 900;
const ROOM_TTL_MS = 60 * 60 * 1000;
const TEAM_SIZE = 10;
const RPS = ['rock', 'paper', 'scissors'];
const ranked = SHIYAN_24.toSorted((a, b) => a.draftRank - b.draftRank);
const cards = new Map(ranked.map(p => [p.id, { ...enrichPlayer(p), ultimate: getUltimateForPlayer(p) }]));

function makeSeat(seat, side, controller) {
  return {
    seat, side, controller, playerIds: [], starterIds: [], benchIds: [],
    tactics: { offensePlay: 'horns_pnr', defenseScheme: 'man_to_man', intensity: 3 },
  };
}

function playerIds(input) {
  if (!Array.isArray(input) || input.length > cards.size) fail('球员名单无效');
  const ids = input.map(canonicalPlayerId);
  if (ids.some(id => !cards.has(id)) || new Set(ids).size !== ids.length) fail('球员不存在或重复');
  return ids;
}

function configure(room, { autoPickMode = room.autoPickMode, presetOrder = room.presetOrder }) {
  if (!['rank', 'random'].includes(autoPickMode)) fail('自动选人模式无效');
  const order = playerIds(presetOrder);
  room.autoPickMode = autoPickMode;
  room.presetOrder = order;
}

function setStarters(seat, ids) {
  if (ids.length !== 5 || !ids.every(id => seat.playerIds.includes(id))) fail('请从本队选出五名首发');
  seat.starterIds = ids;
  seat.benchIds = seat.playerIds.filter(id => !ids.includes(id));
}

function bestFive(seat) {
  const players = ranked.filter(p => seat.playerIds.includes(p.id));
  const balanced = POSITIONS.map(pos => players.find(p => p.pos === pos));
  return (balanced.every(Boolean) ? balanced : players.slice(0, 5)).map(p => p.id);
}

function aiPick(seat, pool, random) {
  const counts = Object.fromEntries(POSITIONS.map(pos => [pos, 0]));
  for (const id of seat.playerIds) counts[getShiyanPlayer(id).pos]++;
  let best, high = -Infinity;
  for (const player of pool) {
    const depth = counts[player.pos];
    const scarcity = pool.filter(p => p.pos === player.pos).length;
    const coverage = depth === 0 ? 12 : depth === 1 ? 0 : -24;
    // Protect the last available backup before chasing another high-OVR wing.
    const urgency = depth < 2 && scarcity <= 2 - depth ? 24 : 0;
    const score = player.ovr + coverage + urgency + random() * 3;
    if (score > high) {
      best = player.id;
      high = score;
    }
  }
  return best;
}

function autoPick(room, random) {
  const seat = room.seats[room.currentSeat];
  const pool = room.pool;
  if (seat.controller === 'ai') return aiPick(seat, pool, random);
  if (room.autoPickMode === 'random') return pool[Math.floor(random() * pool.length)].id;
  return room.presetOrder.find(id => pool.some(p => p.id === id)) ?? pool[0].id;
}

function aiPending(room) {
  return room.seats[room.currentSeat]?.controller === 'ai';
}

function pick(room, id, source, now) {
  const index = room.pool.findIndex(p => p.id === id);
  if (index < 0) fail('球员不存在或已被选走');
  const seat = room.seats[room.currentSeat];
  room.pool.splice(index, 1);
  seat.playerIds.push(id);
  room.picks.push({ seat: seat.seat, playerId: id, source, pickedAt: now });
  if (room.picks.length === TEAM_SIZE * room.seats.length) {
    room.phase = 'lineup';
    room.currentSeat = room.pickDeadlineAt = null;
    for (const side of room.seats) setStarters(side, bestFive(side));
  } else {
    room.currentSeat = 1 - seat.seat;
    room.pickDeadlineAt = now + PICK_MS;
  }
}

function playRps(room, choice, random, now) {
  if (!RPS.includes(choice)) fail('请出石头、剪刀或布');
  const aiChoice = RPS[Math.floor(random() * RPS.length)];
  const diff = (RPS.indexOf(choice) - RPS.indexOf(aiChoice) + 3) % 3;
  const winnerSeat = diff === 0 ? null : diff === 1 ? 0 : 1;
  room.rpsResult = { round: room.rpsRound, choice, aiChoice, tie: diff === 0, winnerSeat };
  if (diff === 0) {
    room.rpsRound++;
    return;
  }
  room.phase = 'draft';
  room.firstPickSeat = room.currentSeat = winnerSeat;
  room.pickDeadlineAt = now + PICK_MS;
}

function lineup(room, data) {
  validateTactics(data);
  const seat = room.seats[0];
  setStarters(seat, playerIds(data.starterIds));
  for (const key of Object.keys(seat.tactics)) {
    if (data[key] !== undefined) seat.tactics[key] = data[key];
  }
  room.venueId = data.venueId ?? room.venueId;
  room.plateMode = data.plateMode ?? room.plateMode;
}

const teams = [
  { id: 'classic_home', nameCn: '赤焰精选队', nameEn: 'CRIMSON FIVE', shortCn: '赤焰', abbr: 'RED',
    primaryColor: '#c92a2a', secondaryColor: '#ffd34d', accentColor: '#670c16', coachCn: '主帅', coachEn: 'COACH' },
  { id: 'classic_away', nameCn: '蓝霆精选队', nameEn: 'BLUE FIVE', shortCn: '蓝霆', abbr: 'BLU',
    primaryColor: '#1b56e0', secondaryColor: '#f8f4ea', accentColor: '#132867', coachCn: '电脑', coachEn: 'AI' },
];

function matchOptions(room) {
  const { venueId, plateMode } = room;
  const options = { room, venueId, plateMode };
  for (const seat of room.seats) {
    const team = { ...teams[seat.seat], ...seat.tactics, venueId, plateMode, chemistry: 90 };
    options[seat.side + 'Team'] = team;
    options[seat.side + 'Players'] = [...seat.starterIds, ...seat.benchIds].map((id, i) => ({
      ...cards.get(id), teamId: team.id, isStarter: i < 5, lineupSlot: i, fatigue: 0,
    }));
  }
  return options;
}

const phases = {
  rps: ['rps'], config: ['rps', 'draft'], pick: ['draft'], aiStep: ['draft'],
  quickDraft: ['draft'], lineup: ['lineup'], startMatch: ['lineup'],
};

export class ClassicDraftEngine {
  constructor(manager, { now = Date.now, random = Math.random } = {}) {
    this.manager = manager;
    this.now = now;
    this.random = random;
    this.rooms = new Map();
  }

  create({ opponentMode = 'ai', venueId = 'lnsy_j_east', plateMode, autoPickMode = 'rank', presetOrder = [] } = {}) {
    if (opponentMode !== 'ai') fail('当前仅支持电脑对手');
    validateTactics({ venueId, plateMode });
    const now = this.now();
    const room = {
      roomId: randomUUID(), opponentMode, venueId, plateMode: plateMode ?? LNSY_VENUES[venueId].defaultPlate,
      phase: 'rps', rpsRound: 1, rpsResult: null, firstPickSeat: null, currentSeat: null,
      pickDeadlineAt: null, pool: [...cards.values()], picks: [], matchId: null,
      seats: [makeSeat(0, 'home', 'human'), makeSeat(1, 'away', opponentMode)],
    };
    configure(room, { autoPickMode, presetOrder });
    this.rooms.set(room.roomId, { room, touched: now });
    return this.snapshot(room, now);
  }

  sweep(now = this.now()) {
    for (const [id, entry] of this.rooms) {
      const { room, touched } = entry;
      if (now - touched < ROOM_TTL_MS) continue;
      const game = this.manager.get(room.matchId);
      if (game && !game.completed && game.listenerCount(WS_SERVER_EVENTS.SNAPSHOT)) {
        entry.touched = now;
        continue;
      }
      if (game) this.manager.remove(room.matchId);
      this.rooms.delete(id);
    }
  }

  snapshot(room, now) {
    return structuredClone({ ...room, aiPending: aiPending(room), serverNow: now });
  }

  // The deadline advances from the previous deadline, so reconnecting after a
  // long absence cannot extend a turn. A late click never buys a second pick.
  act(id, action = 'read', data = {}) {
    const now = this.now();
    const entry = this.rooms.get(id);
    if (!entry) fail('找不到选秀房间', 404);
    entry.touched = now;
    const { room } = entry;
    let expired = false;
    while (room.phase === 'draft') {
      const ai = aiPending(room);
      const dueAt = ai ? room.pickDeadlineAt - PICK_MS + AI_DELAY_MS : room.pickDeadlineAt;
      if (now < dueAt) break;
      pick(room, autoPick(room, this.random), ai ? 'ai' : 'timeout', dueAt);
      expired = true;
    }
    if (data.seat !== undefined && data.seat !== 0) fail('只能操作主队席位', 403);
    if (action === 'read' || (expired && ['pick', 'aiStep'].includes(action))) return this.snapshot(room, now);
    if (!phases[action]?.includes(room.phase)) fail('当前阶段无法执行该操作', 409);
    switch (action) {
      case 'rps':
        playRps(room, data.choice, this.random, now);
        break;
      case 'config':
        configure(room, data);
        break;
      case 'pick':
        if (data.resolveTimeout === true) fail('本轮倒计时尚未结束', 409);
        if (room.currentSeat !== 0) fail('尚未轮到主队', 409);
        pick(room, canonicalPlayerId(data.playerId), 'human', now);
        break;
      case 'aiStep':
        if (!aiPending(room)) fail('尚未轮到电脑', 409);
        pick(room, autoPick(room, this.random), 'ai', now);
        break;
      case 'quickDraft':
        while (room.phase === 'draft') {
          pick(room, autoPick(room, this.random), aiPending(room) ? 'ai' : 'auto', now);
        }
        break;
      case 'lineup':
        lineup(room, data);
        break;
      case 'startMatch': {
        const game = this.manager.startClassic(matchOptions(room));
        room.phase = 'match';
        game.once(WS_SERVER_EVENTS.FINAL, () => {
          room.phase = 'final';
          entry.touched = this.now();
        });
        return { matchId: game.matchId, initialSnapshot: game.snapshot() };
      }
    }
    return this.snapshot(room, now);
  }
}
