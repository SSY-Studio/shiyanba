import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get } from 'node:http';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { brotliCompressSync, brotliDecompressSync, gzipSync, gunzipSync } from 'node:zlib';
import WebSocket from 'ws';
import { SHIYAN_24 } from '../../shared/basketball-constants.js';
import { WATCH_LOBBY, WS_CLIENT_COMMANDS as cmd, WS_SERVER_EVENTS as evt } from '../../shared/protocol.js';
import { createCourtBossServer } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { authenticate, DEFAULT_ONLINE_TACTICS, generateInviteCodes, listInviteCodes, login, register }
  from '../src/engine/onlineAuth.js';

const dir = mkdtempSync(path.join(import.meta.dirname, 'court-boss-online-'));
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
const adminCredentials = { clubName: '福黑会', password: 'DevOnly20' };
const names = ['球霸战队', '三分雨俱乐部'];
const coaches = ['林教练', '陈教练'];
const password = '球场测试123';
const tactics = { offensePlay: 'five_out', defenseScheme: 'zone_23', intensity: 4 };
const wishIds = ['s01', 's02', 's03'];
const day = Date.parse('2026-12-27T15:59:50.000Z');
let sequence = 0;

async function fixture(t, onlineOptions = {}, staticDir = dir) {
  const dbPath = path.join(dir, `league-${++sequence}.sqlite`);
  const api = createCourtBossServer({ dbPath, staticDir, onlineOptions: {
    now: () => day, random: () => 0, pickMs: 3000, setupMs: 3000, rpsTimeoutMs: 3000,
    challengeTimeoutMs: 3000, aiDelayMs: 500, ...onlineOptions,
  } });
  t.after(() => api.close());
  api.server.listen(0, '127.0.0.1');
  await once(api.server, 'listening');
  const base = 'http://127.0.0.1:' + api.server.address().port;
  const wsBase = base.replace('http:', 'ws:');
  async function request(route, token, body, expected = 200) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'bEaReR ' + token;
    const res = await fetch(base + '/api' + route, {
      method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body),
    });
    const json = await res.json();
    assert.equal(res.status, expected, route + ' ' + (json.error ?? ''));
    assert.ok(!JSON.stringify(json).includes('"password":'));
    return json;
  }
  const online = (route, ...args) => request('/online' + route, ...args);
  const act = (room, token, action, data = {}, status) =>
    online('/rooms/' + room.roomId + '/action', token, { action, ...data }, status);
  return { ...api, hub: api.onlineHub, dbPath, base, wsBase, request, online, act };
}

function clubs({ db, hub }) {
  const admin = login(db, adminCredentials, hub);
  const { generated } = generateInviteCodes(db, admin.user, hub);
  const [a, b] = names.map((clubName, i) =>
    register(db, { clubName, coachName: coaches[i], password, inviteCode: generated[i] }, hub));
  return { a, b, admin };
}

async function connect(url, token, query = '') {
  const ws = new WebSocket(url + '?token=' + encodeURIComponent(token) + query, { perMessageDeflate: false });
  const queue = [];
  ws.on('message', raw => {
    const message = JSON.parse(raw.toString());
    if (queue.length >= 100) queue.shift();
    queue.push(message);
  });
  await once(ws, 'open');
  return {
    ws,
    async next(type, matches = () => true) {
      for (let i = 0; i < 500; i++) {
        const at = queue.findIndex(m => m.type === type && matches(m.payload));
        if (at >= 0) return queue.splice(at, 1)[0].payload;
        await delay(5);
      }
      assert.fail('未收到 ' + type + '，消息队列 ' + queue.map(m => m.type).join(', '));
    },
    send(type, payload = {}) { ws.send(JSON.stringify({ type, payload })); },
    async close() {
      const done = once(ws, 'close');
      ws.close();
      await done;
    },
  };
}

async function rejected(url, status) {
  const ws = new WebSocket(url);
  const [error] = await once(ws, 'error');
  assert.match(error.message, new RegExp('Unexpected server response: ' + status));
}

test('legacy online tables gain coach columns once, preserving accounts and match history', () => {
  const dbPath = path.join(dir, 'legacy.sqlite');
  const legacy = openDatabase({ dbPath });
  try {
    legacy.exec(`
      ALTER TABLE online_users DROP COLUMN coach_name;
      ALTER TABLE online_matches DROP COLUMN home_coach;
      ALTER TABLE online_matches DROP COLUMN away_coach;
      INSERT INTO online_users (id, club_name, password, created_at, last_seen_at)
        VALUES ('legacy', '老球队', 'oldpass', '2026-01-01', '2026-01-01');
      INSERT INTO online_matches (id, mode, home_user_id, away_user_id, home_club, away_club,
        home_score, away_score, report_json, created_at)
        VALUES ('old_match', 'pvp', 'legacy', 'usr_admin_fuheihui', '老球队', '福黑会', 80, 75, '{}', '2026-01-01');
    `);
  } finally {
    legacy.close();
  }

  const upgraded = openDatabase({ dbPath });
  try {
    assert.equal(login(upgraded, adminCredentials).user.coachName, '福黑会主帅');
    assert.equal(login(upgraded, { clubName: '老球队', password: 'oldpass' }).user.coachName, '');
    assert.throws(() => login(upgraded, { coachName: '  ', password: 'oldpass' }), { status: 401 });
    const match = upgraded.prepare("SELECT * FROM online_matches WHERE id='old_match'").get();
    assert.equal(match.home_coach, '');
    assert.equal(match.away_coach, '');
    assert.equal(match.home_score, 80);
    upgraded.exec("UPDATE online_users SET coach_name='新主帅' WHERE club_name='福黑会'");
  } finally {
    upgraded.close();
  }
  const reopened = openDatabase({ dbPath });
  try {
    assert.equal(login(reopened, adminCredentials).user.coachName, '新主帅');
    assert.equal(reopened.prepare('SELECT count(*) AS n FROM online_users').get().n, 2);
  } finally {
    reopened.close();
  }
});

test('SQLite schema, low-memory settings, idempotent admin seed and session expiry', async t => {
  let now = day;
  const { db, dbPath, online, base, hub } = await fixture(t, { now: () => now });
  assert.equal(db.prepare('PRAGMA cache_size').get().cache_size, -4000);
  assert.equal(db.prepare('PRAGMA temp_store').get().temp_store, 2);
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name);
  for (const table of ['online_users', 'online_sessions', 'invite_codes', 'online_matches', 'online_notices']) {
    assert.ok(tables.includes(table));
  }
  const seed = db.prepare('SELECT * FROM online_users WHERE club_name=?').get(adminCredentials.clubName);
  assert.equal(seed.id, 'usr_admin_fuheihui');
  assert.equal(seed.coach_name, '福黑会主帅');
  assert.equal(seed.is_admin, 1);
  assert.equal(seed.password, adminCredentials.password);
  assert.deepEqual(JSON.parse(seed.default_tactics_json), DEFAULT_ONLINE_TACTICS);
  await online('/login', null, { ...adminCredentials, password: 'wrong' }, 401);
  const admin = await online('/login', null, adminCredentials);
  assert.equal(admin.user.isAdmin, true);
  assert.equal(admin.user.coachName, '福黑会主帅');
  assert.match(admin.token, /^[a-f0-9]{64}$/);
  assert.equal(admin.user.lastSeenAt, new Date(now).toISOString());
  const reopened = openDatabase({ dbPath });
  try {
    assert.equal(reopened.prepare('SELECT count(*) AS n FROM online_users').get().n, 1);
    assert.equal(reopened.prepare('SELECT last_seen_at FROM online_users').get().last_seen_at, admin.user.lastSeenAt);
  } finally {
    reopened.close();
  }
  const header = await fetch(base + '/api/online/me', { headers: { 'x-online-token': admin.token } });
  assert.equal((await header.json()).user.id, seed.id);
  assert.equal((await online('/me?token=' + admin.token)).user.id, seed.id);
  assert.equal(authenticate(db, { url: '/ws/online?token=' + admin.token }, hub).id, seed.id);
  const second = await online('/login', null, adminCredentials);
  assert.deepEqual(second.user, admin.user);
  now += 30 * 86400000;
  await online('/me', admin.token, undefined, 401);
  assert.equal(db.prepare('SELECT token FROM online_sessions WHERE token=?').get(admin.token), undefined);
  const fresh = await online('/login', null, adminCredentials);
  assert.equal(db.prepare('SELECT token FROM online_sessions WHERE token=?').get(second.token), undefined);
  for (let n = 0; n < 2; n++) assert.deepEqual(await online('/logout', fresh.token, {}), { ok: true });
  await online('/me', fresh.token, undefined, 401);
});

test('login accepts only a club name, even when a coach has a unique or matching name', async t => {
  const { online, db } = await fixture(t);
  const admin = login(db, adminCredentials);
  const { generated } = generateInviteCodes(db, admin.user);
  const coachName = '同名教练';
  const first = { clubName: names[0], password };
  const second = { clubName: names[1], password: '另一密码' };
  const a = await online('/register', null, { ...first, coachName, inviteCode: generated[0] });
  for (const payload of [{ clubName: coachName }, { coachName }, { identifier: coachName },
    { coachName: first.clubName }, { identifier: first.clubName }]) {
    const res = await online('/login', null, { ...payload, password }, 401);
    assert.equal(res.error, '球队名或密码错误');
  }
  const b = await online('/register', null, { ...second, coachName, inviteCode: generated[1] });
  await online('/login', null, { clubName: coachName, password }, 401);
  const trimmed = await online('/login', null, { clubName: '  ' + first.clubName + '  ', password });
  assert.equal(trimmed.user.id, a.user.id);
  assert.equal((await online('/login', null, second)).user.id, b.user.id);

  await online('/club/preset', b.token, { coachName: first.clubName });
  await online('/login', null, { clubName: first.clubName, password: second.password }, 401);
  assert.equal((await online('/login', null, first)).user.id, a.user.id);
  await online('/login', null, { clubName: coachName, password }, 401);
});

test('registration and preset changes validate trimmed coach names by Unicode code point', async t => {
  const { online, db } = await fixture(t);
  const admin = login(db, adminCredentials);
  const { generated } = generateInviteCodes(db, admin.user);
  const data = { clubName: names[0], password, inviteCode: generated[0] };
  const invalid = [null, 123, '   ', ' 🏀 ', '教'.repeat(17)];
  for (const coachName of [undefined, ...invalid]) {
    const result = await online('/register', null, { ...data, coachName }, 400);
    assert.equal(result.error, '教练名必须为 2 至 16 个字符');
  }
  const longest = '🏀'.repeat(16);
  const a = await online('/register', null, { ...data, coachName: ' ' + longest + ' ' });
  assert.equal(a.user.coachName, longest);
  const saved = await online('/club/preset', a.token, { coachName: '  林帅  ', wishIds, tactics });
  assert.equal(saved.user.coachName, '林帅');
  for (const coachName of invalid) {
    await online('/club/preset', a.token, { coachName, wishIds: [] }, 400);
  }
  const { user } = await online('/me', a.token);
  assert.equal(user.coachName, '林帅');
  assert.deepEqual(user.wishIds, wishIds);
  assert.deepEqual(user.tactics, tactics);
  await online('/login', null, { coachName: longest, password }, 401);
  await online('/login', null, { clubName: '林帅', password }, 401);
  assert.equal((await online('/login', null, { clubName: data.clubName, password })).user.coachName, '林帅');
});

test('admin-only batches, one-time registration, auth boundaries and validated presets', async t => {
  const { online, db, wsBase } = await fixture(t);
  const admin = await online('/login', null, adminCredentials);
  const { generated, invites } = await online('/admin/invites/generate', admin.token, {});
  assert.equal(generated.length, 10);
  assert.equal(new Set(generated).size, 10);
  for (const code of generated) assert.match(code, /^CB-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  assert.deepEqual(invites.map(i => i.code), generated.toReversed());
  assert.ok(invites.every(i => !i.used && i.usedBy === null && i.usedAt === null &&
    i.usedByClub === null && i.usedByCoach === null));
  assert.deepEqual((await online('/admin/invites', admin.token)).invites, invites);
  const data = { clubName: names[0], coachName: coaches[0], password };
  for (const override of [{}, { inviteCode: 'invalid' }, { clubName: '球', inviteCode: generated[0] },
    { password: '123', inviteCode: generated[0] }, { clubName: 123, inviteCode: generated[0] }]) {
    await online('/register', null, { ...data, ...override }, 400);
  }
  const a = await online('/register', null, { ...data, clubName: ' ' + names[0], inviteCode: generated[0].toLowerCase() + ' ' });
  await online('/register', null, { ...data, inviteCode: generated[1] }, 409);
  const b = await online('/register', null, { clubName: names[1], coachName: coaches[1], password, inviteCode: generated[1] });
  await online('/register', null, { ...data, clubName: '第三队', inviteCode: generated[0] }, 409);
  assert.equal(db.prepare('SELECT count(*) AS n FROM online_users').get().n, 3);
  const codes = (await online('/admin/invites', admin.token)).invites;
  for (const [i, { user, token }] of [a, b].entries()) {
    const code = codes.find(c => c.code === generated[i]);
    assert.equal(user.clubName, names[i]);
    assert.equal(user.coachName, coaches[i]);
    assert.equal(user.isAdmin, false);
    assert.match(token, /^[a-f0-9]{64}$/);
    assert.equal(code.usedByClub, names[i]);
    assert.equal(code.usedByCoach, coaches[i]);
    assert.equal(code.usedBy, user.id);
    assert.ok(code.used && code.usedAt);
    await online('/admin/invites', token, undefined, 403);
    await online('/admin/invites/generate', token, {}, 403);
    for (const fn of [listInviteCodes, generateInviteCodes]) {
      assert.throws(() => fn(db, { ...user, isAdmin: true }), { status: 403 });
      assert.throws(() => fn(db, { ...admin.user, isAdmin: 1 }), { status: 403 });
    }
  }
  const more = await online('/admin/invites/generate', admin.token, {});
  assert.equal(more.invites.length, 20);
  assert.equal(new Set([...generated, ...more.generated]).size, 20);
  for (const route of ['/me', '/admin/invites', '/lobby', '/rooms/unknown', '/leaderboard', '/history', '/h2h/id']) {
    await online(route, null, undefined, 401);
  }
  for (const route of ['/club/preset', '/admin/invites/generate', '/challenge', '/challenge/id/respond',
    '/rooms/id/action', '/notices/read']) await online(route, null, {}, 401);
  await rejected(wsBase + '/ws/online?token=invalid', 401);
  const saved = await online('/club/preset', a.token, { wishIds, tactics });
  assert.equal(saved.user.coachName, coaches[0]);
  assert.deepEqual(saved.user.wishIds, wishIds);
  assert.deepEqual(saved.user.defaultTactics, tactics);
  for (const invalid of [{ wishIds: ['s01', 's01'] }, { wishIds: ['invalid'] }, { defaultLineup: null },
    { tactics: { intensity: 6 } }, { tactics: 'abc' }, { defaultTactics: { offensePlay: '__proto__' } }]) {
    await online('/club/preset', a.token, invalid, 400);
  }
  const me = (await online('/me', a.token)).user;
  assert.deepEqual(me.defaultLineup, wishIds);
  assert.deepEqual(me.tactics, tactics);
  const reset = await online('/club/preset', a.token, { defaultLineup: [], defaultTactics: DEFAULT_ONLINE_TACTICS });
  assert.deepEqual(reset.user.wishIds, []);
  assert.deepEqual(reset.user.tactics, DEFAULT_ONLINE_TACTICS);
});

function assertMatchCoaches({ homeCoach, awayCoach }) {
  assert.deepEqual([homeCoach, awayCoach], coaches);
}

test('PvP challenge, hidden RPS, alternating draft, dual-seat live commands and persisted final', async t => {
  const api = await fixture(t);
  const { a, b, admin } = clubs(api);
  const { online, act, hub, db, wsBase, matchManager } = api;
  const lobbyA = await connect(wsBase + '/ws/online', a.token);
  const lobbyB = await connect(wsBase + '/ws/online', b.token);
  const lobby = await online('/lobby', a.token);
  assert.equal(lobby.user.coachName, coaches[0]);
  for (const [i, { user }] of [a, b].entries()) {
    const club = lobby.clubs.find(c => c.id === user.id);
    assert.equal(club.status, 'online');
    assert.equal(club.coachName, coaches[i]);
    assert.equal(lobby.leaderboardTop.find(c => c.id === user.id).coachName, coaches[i]);
  }
  await lobbyA.next('lobby:update', l => l.clubs.some(c => c.id === b.user.id && c.status === 'online'));
  const data = { targetUserId: b.user.id, venueId: 'lnsy_j_west', plateMode: 'night' };
  await online('/challenge', a.token, { ...data, targetUserId: a.user.id }, 400);
  await online('/challenge', a.token, { ...data, targetUserId: 'missing' }, 404);
  await online('/challenge', a.token, { ...data, venueId: 'missing' }, 400);
  await online('/challenge', a.token, { ...data, plateMode: 'noon' }, 400);
  const { challenge } = await online('/challenge', a.token, data);
  assert.deepEqual([challenge.venueId, challenge.plateMode], ['lnsy_j_east', 'day']);
  assert.equal(challenge.challengerCoach, coaches[0]);
  assert.equal(challenge.targetCoach, coaches[1]);
  assert.deepEqual((await lobbyB.next('challenge:incoming')).challenge, challenge);
  await online('/challenge', a.token, data, 409);
  const respond = '/challenge/' + challenge.id + '/respond';
  await online(respond, admin.token, { accept: true }, 403);
  await online(respond, a.token, { accept: true }, 403);
  const accepted = await online(respond, b.token, { accept: true });
  assert.equal(accepted.status, 'accepted');
  let { room } = accepted;
  assert.equal(room.mySeat, 1);
  assert.equal(room.pool.length, SHIYAN_24.length);
  assert.deepEqual(room.pool.map(p => p.draftRank), room.pool.map(p => p.draftRank).toSorted((x, y) => x - y));
  assert.ok(room.pool.every(p => p.ultimate && p.ultTriggerMode === p.ultimate.triggerMode && p.ultSideScope === p.ultimate.sideScope));
  for (const [i, lobbySocket] of [lobbyA, lobbyB].entries()) {
    const resolved = await lobbySocket.next('challenge:resolved');
    assert.equal(resolved.status, 'accepted');
    assert.equal(resolved.room.mySeat, i);
    const update = await lobbySocket.next('room:update');
    assert.deepEqual(update.seats.map(s => s.coachName), coaches);
    assert.equal(update.mode, 'pvp');
    assert.deepEqual([update.venueId, update.plateMode], [challenge.venueId, challenge.plateMode]);
    assert.equal(update.mySeat, i);
    assert.equal(update.phase, 'rps');
  }
  await online('/challenge', a.token, data, 409);
  const roomPath = '/rooms/' + room.roomId;
  await online(roomPath, admin.token, undefined, 403);
  await act(room, admin.token, 'rps', { choice: 'rock' }, 403);
  await act(room, a.token, 'config', { autoPickMode: 'rank', presetOrder: wishIds });
  await act(room, a.token, 'rps', { choice: 'bad' }, 400);
  room = await act(room, a.token, 'rps', { choice: 'paper' });
  assert.equal(room.myRpsChoice, 'paper');
  await act(room, a.token, 'rps', { choice: 'rock' }, 409);
  const hidden = await online(roomPath, b.token);
  assert.deepEqual(hidden.seats.map(s => s.coachName), coaches);
  assert.ok(hidden.seats[0].rpsSubmitted);
  assert.equal(hidden.myRpsChoice, null);
  assert.equal(hidden.rpsResult, null);
  assert.ok(hidden.seats.every(s => !Object.hasOwn(s, 'rpsChoice')));
  room = await act(room, b.token, 'rps', { choice: 'rock' });
  assert.equal(room.phase, 'draft');
  assert.equal(room.firstPickSeat, 0);
  await act(room, b.token, 'pick', { playerId: room.pool[0].id, seat: 0 }, 409);
  await act(room, a.token, 'pick', { playerId: 'missing' }, 400);
  await act(room, a.token, 'pick', { resolveTimeout: true }, 409);
  await act(room, a.token, 'quickDraft', {}, 409);
  for (let n = 0; n < 20; n++) {
    assert.equal(room.currentSeat, n % 2);
    room = await act(room, [a, b][n % 2].token, 'pick', { playerId: room.pool[0].id });
    assert.equal(room.picks.length, n + 1);
  }
  assert.equal(room.phase, 'lineup');
  assert.equal(room.pool.length, 4);
  assert.equal(new Set(room.picks.map(p => p.playerId)).size, 20);
  assert.ok(room.setupDeadlineAt > room.serverNow);
  for (const seat of room.seats) {
    assert.equal(seat.playerIds.length, 10);
    assert.equal(seat.starterIds.length, 5);
    assert.equal(seat.benchIds.length, 5);
  }
  await act(room, b.token, 'ready', { starterIds: room.seats[0].starterIds }, 400);
  await act(room, a.token, 'lineup', { intensity: 8 }, 400);
  room = await act(room, a.token, 'lineup', { ...tactics, starterIds: room.seats[0].starterIds, venueId: 'lnsy_l_ne', plateMode: 'dusk' });
  room = await act(room, b.token, 'lineup', { offensePlay: 'princeton', plateMode: 'night', starterIds: room.seats[1].starterIds });
  assert.deepEqual([room.venueId, room.plateMode], [challenge.venueId, challenge.plateMode]);
  room = await act(room, a.token, 'ready');
  assert.equal(room.phase, 'lineup');
  room = await act(room, b.token, 'ready', { intensity: 2 });
  assert.equal(room.phase, 'match');
  assert.ok(room.matchId);
  const game = matchManager.get(room.matchId);
  assert.equal(game.isOnline, true);
  assert.equal(game.allowSpeedControl, false);
  assert.equal(game.matchMode, 'online_pvp');
  assert.deepEqual([game.venueId, game.plateMode], [challenge.venueId, challenge.plateMode]);
  assert.deepEqual([game.teams.home.coachCn, game.teams.away.coachCn], coaches);
  assertMatchCoaches(room.initialSnapshot.onlineMeta);
  assert.deepEqual(room.initialSnapshot.activeTactics.home, tactics);
  assert.equal(room.initialSnapshot.activeTactics.away.intensity, 2);
  for (const [i, socket] of [lobbyA, lobbyB].entries()) {
    const start = await socket.next('room:match_start');
    assert.equal(start.matchId, room.matchId);
    assert.equal(start.mySeat, i);
    assert.equal(start.initialSnapshot.allowSpeedControl, false);
    assert.equal(start.initialSnapshot.isOnline, true);
    assert.equal(start.onlineMeta.homeUserId, a.user.id);
    assertMatchCoaches(start.onlineMeta);
  }
  const url = wsBase + '/ws/match/' + room.matchId;
  await rejected(wsBase + '/ws/match/unknown', 404);
  await rejected(url, 401);
  await rejected(url + '?token=' + admin.token, 403);
  const home = await connect(url, a.token), away = await connect(url, b.token);
  for (const socket of [home, away]) {
    const snapshot = await socket.next(evt.SNAPSHOT);
    assert.equal(snapshot.matchId, room.matchId);
    assert.equal(snapshot.isOnline, true);
  }
  for (const [socket, side] of [[home, 'home'], [away, 'away']]) {
    for (const [type, payload] of [[cmd.SET_SPEED, { speed: 2 }], [cmd.SET_SPEED, { speed: 4 }], [cmd.SIM_TO_END, {}]]) {
      socket.send(type, payload);
      const error = await socket.next(evt.CALLOUT, m => m.category === 'error');
      assert.equal(error.side, side);
      assert.match(error.detail, /联机模式不支持倍速或跳过比赛/);
      assert.equal(game.speed, 1);
      assert.equal(game.completed, false);
    }
  }
  home.send(cmd.SET_TACTICS, { side: 'away', offensePlay: 'iso_clutch' });
  await away.next(evt.SNAPSHOT, s => s.activeTactics.home.offensePlay === 'iso_clutch');
  away.send(cmd.SET_TACTICS, { side: 'home', offensePlay: 'five_out', intensity: 5 });
  await home.next(evt.SNAPSHOT, s => s.activeTactics.away.intensity === 5);
  assert.equal(game.activeTactics.home.offensePlay, 'iso_clutch');
  assert.equal(game.activeTactics.away.offensePlay, 'five_out');
  assert.equal(game.activeTactics.home.intensity, 4);
  const final = game.simToEnd();
  assert.ok(final.homeScore + final.awayScore > 0);
  const { homeScore, awayScore } = final;
  const won = homeScore > awayScore;
  const row = db.prepare('SELECT * FROM online_matches WHERE id=?').get(room.matchId);
  assert.deepEqual([row.home_coach, row.away_coach], coaches);
  assert.equal(row.home_pts_delta, won ? 3 : 0);
  assert.equal(row.away_pts_delta, won ? 0 : 3);
  assert.equal(row.counted, 1);
  assert.equal(row.mode, 'pvp');
  for (const socket of [home, away]) {
    const end = await socket.next(evt.FINAL);
    assert.equal(end.report.onlineSettlement.matchId, room.matchId);
    assertMatchCoaches(end.report.onlineSettlement);
    assert.deepEqual(end.score, { home: homeScore, away: awayScore });
  }
  const endRoom = await lobbyA.next('room:update', r => r.phase === 'final');
  assertMatchCoaches(endRoom.settlement);
  assert.equal(endRoom.settlement.homePtsDelta, row.home_pts_delta);
  assert.equal(hub.userRoom.size, 0);
  hub.settleMatch(hub.getRoomByMatchId(room.matchId), game, final);
  // A later rename changes the profile but leaves match-time names intact.
  await online('/club/preset', b.token, { coachName: '陈指导' });
  const board = await online('/leaderboard', a.token);
  assert.equal(board.rankings.find(c => c.id === a.user.id).coachName, coaches[0]);
  assert.equal(board.rankings.find(c => c.id === b.user.id).coachName, '陈指导');
  assert.equal(board.rankings[0].id, won ? a.user.id : b.user.id);
  assert.equal(board.rankings[0].points, 3);
  assert.equal(board.rankings[0].streak, 1);
  assert.equal(board.recentMatches.length, 1);
  assert.equal(board.recentMatches[0].matchId, room.matchId);
  assertMatchCoaches(board.recentMatches[0]);
  for (const { token } of [a, b]) {
    const history = await online('/history', token);
    assert.deepEqual(history, { matches: board.recentMatches, page: 1, pages: 1, total: 1 });
    assert.equal('reportJson' in history.matches[0], false);
  }
  assert.equal((await online('/history', admin.token)).total, 0);
  await online('/history?page=0', a.token, undefined, 400);
  const h2h = await online('/h2h/' + b.user.id, a.token);
  assert.equal(h2h.target.coachName, '陈指导');
  assertMatchCoaches(h2h.matches[0]);
  assert.deepEqual(h2h.summary, { games: 1, wins: +won, losses: +!won, ptsFor: homeScore, ptsAgainst: awayScore,
    todayCount: 1, todayRemaining: 2 });
  assert.equal(h2h.matches[0].matchId, room.matchId);
  const reportPath = '/match/' + room.matchId + '/report';
  const report = await api.request(reportPath);
  assert.deepEqual(report, JSON.parse(row.report_json));
  assert.equal(report.scoreboard.homeTeam.nameCn, names[0]);
  assert.deepEqual([report.scoreboard.homeTeam.coachName, report.scoreboard.awayTeam.coachName], coaches);
  assertMatchCoaches(report.onlineMeta);
  assertMatchCoaches(report.onlineSettlement);
  assert.equal(report.onlineSettlement.counted, true);
  hub.sweep(day + 600000);
  assert.equal(matchManager.get(room.matchId), undefined);
  assert.equal(hub.rooms.size, 0);
  assert.deepEqual(await api.request(reportPath), report);
});

async function friendly(api, home, away) {
  const result = await api.online('/challenge', home.token, { targetUserId: away.user.id });
  assert.equal(result.mode, 'friendly_ai');
  let { room } = result;
  assert.equal(room.seats[1].controller, 'ai');
  assert.equal(room.seats[1].clubName, away.user.clubName);
  assert.equal(room.mySeat, 0);
  room = await api.act(room, home.token, 'rps', { choice: 'scissors' });
  assert.equal(room.firstPickSeat, 1);
  room = await api.act(room, home.token, 'quickDraft');
  assert.equal(room.phase, 'lineup');
  assert.equal(room.seats[1].ready, true);
  room = await api.act(room, home.token, 'ready');
  assert.equal(room.phase, 'match');
  assert.equal(room.initialSnapshot.matchMode, 'online_friendly');
  return room;
}

test('offline defender uses saved roster priorities and tactics, earns points and receives notices', async t => {
  const draws = [0.48, 0.98];
  const api = await fixture(t, { random: () => draws.shift() ?? 0 });
  const { a, b } = clubs(api);
  const { online, wsBase, hub, matchManager, db } = api;
  await online('/club/preset', b.token, { wishIds, tactics });
  const lobbyB = await connect(wsBase + '/ws/online', b.token);
  await lobbyB.next('lobby:update');
  const disconnected = once([...hub.sockets.get(b.user.id)][0], 'close');
  await lobbyB.close();
  await disconnected;
  assert.equal(hub.getUserStatus(b.user.id), 'offline');
  const room = await friendly(api, a, b);
  assert.equal(room.initialSnapshot.venueId, 'lnsy_j_west');
  assert.equal(room.initialSnapshot.plateMode, 'night');
  assert.deepEqual(room.seats.map(s => s.coachName), coaches);
  assert.equal(room.picks[0].playerId, wishIds[0]);
  assert.deepEqual(room.seats[1].presetOrder, wishIds);
  assert.deepEqual(room.initialSnapshot.activeTactics.away, tactics);
  assert.equal(hub.getUserStatus(a.user.id), 'in_match');
  assert.equal(hub.getUserStatus(b.user.id), 'offline');
  assert.equal(hub.resolveMatchSeatSide(room.matchId, b.user.id), null);
  await online('/rooms/' + room.roomId, b.token, undefined, 403);
  await rejected(wsBase + '/ws/match/' + room.matchId + '?token=' + b.token, 403);
  const game = matchManager.get(room.matchId);
  await api.act(room, a.token, 'leave');
  assert.equal(hub.getUserStatus(a.user.id), 'in_match');
  const { homeScore, awayScore, report } = game.simToEnd();
  assert.equal(report.scoreboard.awayTeam.coachName, coaches[1]);
  const won = homeScore > awayScore;
  const s = report.onlineSettlement;
  assert.equal(s.homePtsDelta, won ? 3 : 0);
  assert.equal(s.awayPtsDelta, won ? 0 : 1);
  assert.equal(s.counted, true);
  const home = await online('/me', a.token);
  const defender = await online('/me', b.token);
  assert.equal(home.user.points, s.homePtsDelta);
  assert.equal(defender.user.points, s.awayPtsDelta);
  assert.equal(defender.user.wins, +!won);
  assert.equal(defender.user.losses, +won);
  assert.equal(defender.user.ptsFor, awayScore);
  assert.equal(defender.user.ptsAgainst, homeScore);
  assert.equal(defender.activeRoom, null);
  assert.equal(home.activeRoom, null);
  assert.equal(defender.notices.length, 1);
  const [notice] = defender.notices;
  assert.equal(notice.kind, 'offline_friendly');
  assert.equal(notice.read, false);
  assert.equal(notice.payload.matchId, room.matchId);
  assert.equal(notice.payload.defenderWon, !won);
  assert.equal(notice.payload.ptsDelta, s.awayPtsDelta);
  assert.equal(notice.payload.challengerClub, names[0]);
  assert.equal(notice.payload.defenderClub, names[1]);
  assert.equal(notice.payload.challengerCoach, coaches[0]);
  assert.equal(notice.payload.defenderCoach, coaches[1]);
  assert.ok(notice.payload.summary && notice.payload.createdAt);
  assert.deepEqual(await online('/notices/read', b.token, {}), { ok: true });
  assert.equal((await online('/me', b.token)).notices[0].read, true);
  assert.equal(db.prepare('SELECT read FROM online_notices WHERE user_id=?').get(b.user.id).read, 1);
});

test('pair limit covers both orientations, concurrent rooms, both friendly outcomes and Beijing midnight', async t => {
  let now = day;
  const api = await fixture(t, { now: () => now });
  const { a, b } = clubs(api);
  const { online, db, matchManager, hub } = api;
  function finish(room, winner, counted) {
    const game = matchManager.get(room.matchId);
    game.points(game.lineups[winner][0], 2);
    const { report } = game.finish();
    const s = report.onlineSettlement;
    assert.equal(s.counted, counted);
    assert.equal(s.homePtsDelta, counted && winner === 'home' ? 3 : 0);
    assert.equal(s.awayPtsDelta, counted && winner === 'away' ? 1 : 0);
    assert.equal(report.onlineMeta.counted, counted);
    assert.equal(db.prepare('SELECT counted FROM online_matches WHERE id=?').get(room.matchId).counted, +counted);
  }
  finish(await friendly(api, a, b), 'home', true);
  finish(await friendly(api, b, a), 'away', true);
  const third = await friendly(api, a, b);
  const fourth = await friendly(api, b, a);
  assert.equal(third.dailyPairCount, 2);
  assert.equal(fourth.counted, true);
  finish(third, 'away', true);
  assert.equal(hub.getUserStatus(b.user.id), 'in_match');
  finish(fourth, 'home', false);
  assert.equal((await online('/me', a.token)).user.points, 4);
  assert.equal((await online('/me', b.token)).user.points, 1);
  const { summary, matches } = await online('/h2h/' + a.user.id, b.token);
  assert.equal(summary.todayCount, 4);
  assert.equal(summary.todayRemaining, 0);
  assert.equal(summary.wins, 2);
  assert.equal(summary.losses, 2);
  assert.equal(matches[0].counted, false);
  assert.equal(matches[0].matchId, fourth.matchId);
  assert.deepEqual((await online('/history', a.token)).matches, matches);
  assert.equal(matches.filter(m => m.counted).length, 3);
  const fifth = await friendly(api, a, b);
  assert.equal(fifth.counted, false);
  now += 10000;
  assert.equal((await online('/h2h/' + b.user.id, a.token)).summary.todayRemaining, 3);
  finish(fifth, 'home', true);
  assert.equal((await online('/me', a.token)).user.points, 7);
  assert.equal((await online('/h2h/' + b.user.id, a.token)).summary.todayCount, 1);
});

test('history pages keep simultaneous results in settlement order and clamp stale page numbers', async t => {
  const api = await fixture(t);
  const { a, b } = clubs(api);
  const add = api.db.prepare(`INSERT INTO online_matches
    (id, mode, home_user_id, away_user_id, home_club, away_club, home_score, away_score, report_json, created_at)
    VALUES (?, 'pvp', ?, ?, ?, ?, 30, 22, '{}', ?)`);
  for (let i = 1; i <= 11; i++) {
    add.run('game' + i, a.user.id, b.user.id, ...names, new Date(day).toISOString());
  }
  const first = await api.online('/history', a.token);
  const last = await api.online('/history?page=3', b.token);
  assert.deepEqual([first.total, first.pages, first.matches.length, last.page], [11, 2, 10, 2]);
  assert.deepEqual([...first.matches, ...last.matches].map(m => m.matchId),
    Array.from({ length: 11 }, (_, i) => 'game' + (11 - i)));
});

test('site presence survives leaving the lobby, other tabs and reconnecting during a challenge', async t => {
  const api = await fixture(t);
  const { a, b } = clubs(api);
  const { wsBase, online, hub } = api;
  const url = wsBase + '/ws/online';
  const observer = await connect(url, a.token);
  const status = value => observer.next('lobby:update', data =>
    data.clubs.some(c => c.id === b.user.id && c.status === value));
  await status('offline');
  const site = await connect(url, b.token, '&presence=1');
  await status('online');
  assert.equal(hub.watchingLobby(b.user.id), false);
  site.send(WATCH_LOBBY, { watching: true });
  await site.next('lobby:update');
  assert.equal(hub.watchingLobby(b.user.id), true);
  site.send(WATCH_LOBBY, { watching: false });
  const { challenge } = await online('/challenge', a.token, { targetUserId: b.user.id });
  assert.equal((await site.next('challenge:incoming')).challenge.id, challenge.id);
  assert.equal(hub.watchingLobby(b.user.id), false);
  const second = await connect(url, b.token, '&presence=1');
  assert.equal((await second.next('challenge:incoming')).challenge.id, challenge.id);
  await site.close();
  assert.equal(hub.getUserStatus(b.user.id), 'online');
  await online('/challenge/' + challenge.id + '/respond', b.token, { accept: false });
  assert.equal((await observer.next('challenge:resolved')).status, 'declined');
  await second.close();
  await status('offline');
  assert.equal(hub.getUserStatus(b.user.id), 'offline');
});

test('a background site tab keeps the user reachable but does not block draft assistance', async t => {
  const api = await fixture(t);
  const { a, b } = clubs(api);
  const url = api.wsBase + '/ws/online';
  const challenger = await connect(url, a.token);
  const site = await connect(url, b.token, '&presence=1');
  const { challenge } = await api.online('/challenge', a.token, { targetUserId: b.user.id });
  site.send(WATCH_LOBBY, { watching: true });
  await site.next('lobby:update');
  await api.online('/challenge/' + challenge.id + '/respond', b.token, { accept: true });
  await challenger.next('room:update', room => room.seats[1].present);
  site.send(WATCH_LOBBY, { watching: false });
  await challenger.next('room:update', room => !room.seats[1].present);
  assert.equal(api.hub.getUserStatus(b.user.id), 'in_match');
  site.send(WATCH_LOBBY, { watching: true });
  await challenger.next('room:update', room => room.seats[1].present);
});

test('a revoked session is removed on heartbeat while another session stays online', async t => {
  const api = await fixture(t);
  const { a } = clubs(api);
  const fresh = login(api.db, { clubName: names[0], password }, api.hub);
  const site = await connect(api.wsBase + '/ws/online', a.token, '&presence=1');
  const other = await connect(api.wsBase + '/ws/online', fresh.token, '&presence=1');
  await api.online('/logout', a.token, {});
  const closed = once(site.ws, 'close');
  const ping = once(other.ws, 'ping');
  api.hub.checkConnections();
  assert.equal((await closed)[0], 4401);
  await ping;
  assert.equal(api.hub.getUserStatus(a.user.id), 'online');
});

test('multiple sockets, challenge cancellation, expiry, pregame leave and RPS tie breaker', async t => {
  const api = await fixture(t, { challengeTimeoutMs: 200 });
  const { a, b } = clubs(api);
  const { online, act, hub, wsBase } = api;
  const socketA = await connect(wsBase + '/ws/online', a.token);
  const socketB = await connect(wsBase + '/ws/online', b.token);
  const another = await connect(wsBase + '/ws/online', b.token);
  await another.close();
  assert.equal(hub.getUserStatus(b.user.id), 'online');
  const challenge = async () => (await online('/challenge', a.token, { targetUserId: b.user.id })).challenge;
  for (const caller of [a, b]) {
    const { id } = await challenge();
    assert.deepEqual(await online('/challenge/' + id + '/respond', caller.token, { accept: false }),
      { status: 'declined', room: null });
    for (const socket of [socketA, socketB]) {
      assert.equal((await socket.next('challenge:resolved', r => r.challengeId === id)).status, 'declined');
    }
  }
  const pending = await challenge();
  for (const socket of [socketA, socketB]) {
    assert.equal((await socket.next('challenge:resolved', r => r.challengeId === pending.id)).status, 'expired');
  }
  assert.equal(hub.challenges.size, 0);
  const { id } = await challenge();
  const { room } = await online('/challenge/' + id + '/respond', b.token, { accept: true });
  assert.equal((await act(room, b.token, 'leave')).phase, 'closed');
  await socketA.next('room:update', view => view.phase === 'closed');
  assert.equal(hub.userRoom.size, 0);
  assert.equal(hub.rooms.size, 0);
  let friendlyRoom = (await online('/challenge', a.token, { targetUserId: b.user.id, friendly: true })).room;
  assert.equal(hub.getUserStatus(b.user.id), 'online');
  for (let n = 1; n <= 3; n++) {
    friendlyRoom = await act(friendlyRoom, a.token, 'rps', { choice: 'rock' });
    assert.equal(friendlyRoom.phase, n < 3 ? 'rps' : 'draft');
  }
  assert.equal(friendlyRoom.rpsResult.tieBreak, true);
  friendlyRoom = await act(friendlyRoom, a.token, 'quickDraft');
  const started = await act(friendlyRoom, a.token, 'ready');
  api.matchManager.get(started.matchId).simToEnd();
  const pushed = await socketB.next('notice:new');
  assert.equal(pushed.payload.matchId, started.matchId);
  assert.equal(pushed.payload.challengerCoach, coaches[0]);
  assert.equal(pushed.payload.defenderCoach, coaches[1]);
  assert.equal(hub.getUserStatus(b.user.id), 'online');
});

test('server timers handle disconnects, RPS, automatic picks, setup and shutdown', async t => {
  const api = await fixture(t, { rpsTimeoutMs: 100, aiDelayMs: 15, pickMs: 60, setupMs: 70 });
  const { a, b } = clubs(api);
  const { hub, wsBase, online } = api;
  const socketA = await connect(wsBase + '/ws/online', a.token);
  const socketB = await connect(wsBase + '/ws/online', b.token);
  await online('/club/preset', b.token, { wishIds });
  const { challenge } = await online('/challenge', a.token, { targetUserId: b.user.id });
  const { room } = await online('/challenge/' + challenge.id + '/respond', b.token, { accept: true });
  const liveRoom = hub.rooms.get(room.roomId);
  assert.equal(liveRoom.timer.hasRef(), false);
  await socketB.close();
  await socketA.next('room:update', r => r.phase === 'rps' && r.seats[1].rpsSubmitted && !r.seats[1].present);
  const back = await connect(wsBase + '/ws/online', b.token);
  await back.next('room:update', r => r.seats[1].present);
  await back.close();
  const draft = await socketA.next('room:update', r => r.phase === 'draft');
  assert.equal(draft.rpsRound, 3);
  const lineup = await socketA.next('room:update', r => r.phase === 'lineup');
  assert.ok(lineup.seats[1].ready && !lineup.seats[0].ready);
  assert.equal(lineup.seats[1].playerIds[0], wishIds[0]);
  assert.equal(lineup.picks.length, 20);
  const start = await socketA.next('room:match_start');
  const game = api.matchManager.get(start.matchId);
  assert.equal(game.isOnline, true);
  await api.close();
  assert.equal(game.disposed, true);
  for (const map of [hub.rooms, hub.userRoom, hub.matchRooms, hub.sockets, hub.challenges]) assert.equal(map.size, 0);
});

async function rawGet(base, route, encoding) {
  const req = get(base, { path: route, headers: { 'Accept-Encoding': encoding } });
  const [res] = await once(req, 'response');
  const chunks = [];
  for await (const chunk of res) chunks.push(chunk);
  return { status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks) };
}

test('static sidecars, SPA caching, safe paths, encoding negotiation and large JSON gzip', async t => {
  const staticDir = path.join(dir, 'dist');
  mkdirSync(path.join(staticDir, 'assets'), { recursive: true });
  mkdirSync(path.join(staticDir, 'models'));
  const index = '<!DOCTYPE html><title>联机大厅</title>';
  const script = 'console.log("COURT BOSS");';
  for (const [name, value] of [['index.html', index], ['assets/app-abc123.js', script]]) {
    const file = path.join(staticDir, name);
    writeFileSync(file, value, 'utf8');
    writeFileSync(file + '.br', brotliCompressSync(value));
    writeFileSync(file + '.gz', gzipSync(value));
  }
  writeFileSync(path.join(staticDir, 'models', 'abc.glb'), 'model', 'utf8');
  writeFileSync(path.join(dir, 'outside.js.br'), brotliCompressSync('outside'));
  const { base } = await fixture(t, {}, staticDir);
  const cache = 'public, max-age=31536000, immutable';
  for (const [accepted, encoding, decompress] of [
    ['br, gzip', 'br', brotliDecompressSync], ['gzip', 'gzip', gunzipSync],
    ['br;q=0, gzip', 'gzip', gunzipSync], ['identity', undefined, b => b],
  ]) {
    for (const route of ['/assets/app-abc123.js?rev=7', '/', '/index.html', '/online/lobby']) {
      const asset = route.startsWith('/assets');
      const { status, headers, bytes } = await rawGet(base, route, accepted);
      assert.equal(status, 200);
      assert.equal(headers['content-encoding'], encoding, route);
      assert.match(headers.vary, /Accept-Encoding/i);
      assert.equal(headers['cache-control'], asset ? cache : 'no-cache');
      assert.match(headers['content-type'], asset ? /javascript/ : /text\/html/);
      assert.equal(decompress(bytes).toString(), asset ? script : index);
    }
  }
  const model = await rawGet(base, '/models/abc.glb', 'br, gzip');
  assert.equal(model.headers['cache-control'], cache);
  assert.equal(model.headers['content-encoding'], undefined);
  assert.equal(model.bytes.toString(), 'model');
  for (const route of ['/../outside.js', '/%2e%2e%2foutside.js', '/..%5Coutside.js', '/%00app.js']) {
    assert.equal((await rawGet(base, route, 'br')).status, 403);
  }
  const catalog = await rawGet(base, '/api/catalog/24', 'gzip');
  assert.equal(catalog.headers['content-encoding'], 'gzip');
  assert.match(catalog.headers.vary, /Accept-Encoding/i);
  assert.match(catalog.headers['content-type'], /application\/json/);
  const json = gunzipSync(catalog.bytes);
  assert.ok(json.length > 1024);
  assert.equal(JSON.parse(json).players.length, 24);
  const identity = await rawGet(base, '/api/catalog/24', 'gzip;q=0');
  assert.equal(identity.headers['content-encoding'], undefined);
  assert.deepEqual(identity.bytes, json);
  assert.equal((await rawGet(base, '/api/health', 'gzip')).headers['content-encoding'], undefined);
  assert.equal((await rawGet(base, '/api/missing', 'br, gzip')).status, 404);
});

test('late SQLite failures roll back registration and settlement, including the fallback match starter', async t => {
  const api = await fixture(t);
  const { a, b, admin } = clubs(api);
  const { db, hub, matchManager } = api;
  const { code } = listInviteCodes(db, admin.user).invites.find(i => !i.used);
  db.exec(`CREATE TEMP TRIGGER reject_session BEFORE INSERT ON online_sessions
    BEGIN SELECT RAISE(ABORT, 'session failed'); END`);
  assert.throws(() => register(db, { clubName: '新秀队', coachName: '新教练', password, inviteCode: code }, hub),
    /session failed/);
  assert.equal(db.prepare('SELECT used_by FROM invite_codes WHERE code=?').get(code).used_by, null);
  assert.equal(db.prepare('SELECT count(*) AS n FROM online_users').get().n, 3);
  db.exec('DROP TRIGGER reject_session');

  matchManager.startOnlineMatch = undefined;
  matchManager.startOnline = undefined;
  const view = await friendly(api, a, b);
  const room = hub.getRoomByMatchId(view.matchId);
  const game = matchManager.get(view.matchId);
  assert.ok(game.isOnline && !game.allowSpeedControl && game.timer);
  assert.equal(game.timer.hasRef(), false);
  db.exec(`CREATE TEMP TRIGGER reject_notice BEFORE INSERT ON online_notices
    BEGIN SELECT RAISE(ABORT, 'notice failed'); END`);
  game.points(game.lineups.home[0], 2);
  assert.throws(() => game.finish(), /notice failed/);
  assert.equal(room.settled, false);
  assert.equal(db.prepare('SELECT count(*) AS n FROM online_matches').get().n, 0);
  assert.equal(db.prepare('SELECT sum(points+wins+losses+pts_for+pts_against) AS n FROM online_users').get().n, 0);
  db.exec('DROP TRIGGER reject_notice');
  hub.settleMatch(room, game, game.final);
  assert.equal(hub.getMe(a.user).user.points, 3);
  assert.equal(hub.getMe(b.user).notices.length, 1);
  assert.equal(room.timer.hasRef(), false);
  hub.sweep(day + 600000);
  assert.equal(matchManager.get(view.matchId), undefined);
  assert.equal(hub.getRoomByMatchId(view.matchId), null);
});

test('leaderboard breaks ties by differential, scoring, wins and creation time', async t => {
  const api = await fixture(t);
  const { db, hub } = api;
  const { admin } = clubs(api);
  const { generated } = generateInviteCodes(db, admin.user, hub);
  const records = [
    [10, 40, 20, 3], [9, 80, 20, 4], [9, 90, 50, 5],
    [9, 80, 40, 5], [9, 80, 40, 4], [9, 80, 40, 4],
  ];
  const expected = records.map(([points, scored, allowed, wins], i) => {
    const { user } = register(db, { clubName: '积分队' + i, coachName: '教练' + i, password, inviteCode: generated[i] },
      { now: () => day + i });
    db.prepare('UPDATE online_users SET points=?, pts_for=?, pts_against=?, wins=? WHERE id=?')
      .run(points, scored, allowed, wins, user.id);
    return user.id;
  });
  const { rankings } = await api.online('/leaderboard', admin.token);
  assert.deepEqual(rankings.slice(0, expected.length).map(row => row.id), expected);
  assert.ok(rankings.every((row, i) => row.rank === i + 1 && row.pointDiff === row.ptsFor - row.ptsAgainst));
});
