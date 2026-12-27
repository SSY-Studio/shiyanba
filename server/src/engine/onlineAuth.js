import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { SHIYAN_24, canonicalPlayerId } from '../../../shared/basketball-constants.js';
import { decode, fail, transaction } from '../db/store.js';
import { validateTactics } from './tacticsMath.js';

export const DEFAULT_ONLINE_TACTICS = Object.freeze({
  offensePlay: 'horns_pnr', defenseScheme: 'man_to_man', intensity: 3,
});
const SESSION_MS = 30 * 86400 * 1000;
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const playerIds = new Set(SHIYAN_24.map(p => p.id));

function validateCoachName(coachName) {
  const name = typeof coachName === 'string' ? coachName.trim() : '';
  const length = [...name].length;
  if (length < 2 || length > 16) fail('教练名必须为 2 至 16 个字符');
  return name;
}

export function publicUser(row) {
  if (!row) return null;
  const wishIds = JSON.parse(row.default_lineup_json);
  const tactics = { ...DEFAULT_ONLINE_TACTICS, ...JSON.parse(row.default_tactics_json) };
  return {
    id: row.id, clubName: row.club_name, coachName: row.coach_name ?? '', isAdmin: row.is_admin === 1,
    points: row.points, wins: row.wins, losses: row.losses, ptsFor: row.pts_for, ptsAgainst: row.pts_against,
    pointDiff: row.pts_for - row.pts_against, streak: row.streak,
    wishIds, defaultLineup: wishIds, tactics, defaultTactics: tactics,
    createdAt: row.created_at, lastSeenAt: row.last_seen_at,
  };
}

export function getUserById(db, userId) {
  if (typeof userId !== 'string') return null;
  return publicUser(db.prepare('SELECT * FROM online_users WHERE id=?').get(userId));
}

export function extractToken(req) {
  const headers = req.headers ?? {};
  const bearer = /^Bearer\s+(\S+)\s*$/i.exec(headers.authorization ?? headers.Authorization);
  if (bearer) return bearer[1];
  const token = headers['x-online-token'] ?? req.query?.token;
  if (typeof token === 'string') return token.trim();
  const query = req.url?.indexOf('?') ?? -1;
  return query < 0 ? null : new URLSearchParams(req.url.slice(query + 1)).get('token');
}

export function authenticate(db, req, { now = Date.now } = {}) {
  const token = extractToken(req);
  if (!token) return null;
  const session = db.prepare('SELECT user_id, expires_at FROM online_sessions WHERE token=?').get(token);
  if (!session) return null;
  if (!(Date.parse(session.expires_at) > now())) {
    db.prepare('DELETE FROM online_sessions WHERE token=?').run(token);
    return null;
  }
  return getUserById(db, session.user_id);
}

export function requireAuth(db, req, opts) {
  return authenticate(db, req, opts) ?? fail('请先登录联机账号', 401);
}

function checkAdmin(db, user) {
  if (user?.isAdmin !== true || typeof user.id !== 'string' ||
      db.prepare('SELECT is_admin FROM online_users WHERE id=?').get(user.id)?.is_admin !== 1) {
    fail('仅管理员福黑会可执行此操作', 403);
  }
  return user;
}

export function requireAdmin(db, req, opts) {
  return checkAdmin(db, requireAuth(db, req, opts));
}

function issueSession(db, userId, timestamp) {
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO online_sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(token, userId, new Date(timestamp).toISOString(), new Date(timestamp + SESSION_MS).toISOString());
  return { token, user: getUserById(db, userId) };
}

export function register(db, { clubName, coachName, password, inviteCode } = {}, { now = Date.now } = {}) {
  const name = typeof clubName === 'string' ? clubName.trim() : '';
  const code = typeof inviteCode === 'string' ? inviteCode.trim().toUpperCase() : '';
  if ([...name].length < 2 || [...name].length > 16) fail('球队名必须为 2 至 16 个字符');
  const coach = validateCoachName(coachName);
  if (typeof password !== 'string' || [...password].length < 4 || [...password].length > 40) {
    fail('密码必须为 4 至 40 个字符');
  }
  if (!code) fail('邀请码无效');
  return transaction(db, () => {
    if (db.prepare('SELECT id FROM online_users WHERE club_name=?').get(name)) fail('该球队名已被注册', 409);
    const invite = db.prepare('SELECT used_by FROM invite_codes WHERE code=?').get(code);
    if (!invite) fail('邀请码无效');
    if (invite.used_by !== null) fail('该邀请码已被使用', 409);

    const id = 'usr_' + randomUUID();
    const timestamp = now();
    const createdAt = new Date(timestamp).toISOString();
    db.prepare(`INSERT INTO online_users
      (id, club_name, coach_name, password, is_admin, default_lineup_json, default_tactics_json, created_at, last_seen_at)
      VALUES (?, ?, ?, ?, 0, '[]', ?, ?, ?)`)
      .run(id, name, coach, password, JSON.stringify(DEFAULT_ONLINE_TACTICS), createdAt, createdAt);
    const used = db.prepare('UPDATE invite_codes SET used_by=?, used_at=? WHERE code=? AND used_by IS NULL')
      .run(id, createdAt, code);
    if (used.changes !== 1) fail('该邀请码已被使用', 409);
    return issueSession(db, id, timestamp);
  });
}

export function login(db, { clubName, coachName, identifier, password } = {}, { now = Date.now } = {}) {
  const name = [clubName, coachName, identifier]
    .map(value => typeof value === 'string' ? value.trim() : '').find(Boolean);
  if (!name || typeof password !== 'string') fail('球队名或密码错误', 401);
  return transaction(db, () => {
    let row = db.prepare('SELECT id, password FROM online_users WHERE club_name=?').get(name);
    if (!row) {
      const coaches = db.prepare('SELECT id, password FROM online_users WHERE coach_name=? LIMIT 2').all(name);
      if (coaches.length > 1) fail('存在同名教练，请使用球队名登录', 409);
      row = coaches[0];
    }
    if (!row || row.password !== password) fail('球队名或密码错误', 401);
    const timestamp = now();
    const seenAt = new Date(timestamp).toISOString();
    db.prepare('UPDATE online_users SET last_seen_at=? WHERE id=?').run(seenAt, row.id);
    db.prepare('DELETE FROM online_sessions WHERE user_id=? AND expires_at<=?').run(row.id, seenAt);
    return issueSession(db, row.id, timestamp);
  });
}

export function logout(db, req) {
  const token = extractToken(req);
  if (token) db.prepare('DELETE FROM online_sessions WHERE token=?').run(token);
  return { ok: true };
}

export function generateInviteCodes(db, adminUser, { now = Date.now } = {}) {
  checkAdmin(db, adminUser);
  return transaction(db, () => {
    const generated = [];
    const createdAt = new Date(now()).toISOString();
    const group = () => Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    const create = db.prepare(`INSERT INTO invite_codes (code, created_by, created_at)
      VALUES (?, ?, ?) ON CONFLICT(code) DO NOTHING`);
    while (generated.length < 10) {
      const code = `CB-${group()}-${group()}`;
      if (create.run(code, adminUser.id, createdAt).changes === 1) generated.push(code);
    }
    return { generated, ...listInviteCodes(db, adminUser) };
  });
}

export function listInviteCodes(db, adminUser) {
  checkAdmin(db, adminUser);
  const invites = db.prepare(`SELECT i.code, i.used_by, u.club_name AS used_by_club, u.coach_name AS used_by_coach,
    i.created_at, i.used_at
    FROM invite_codes i LEFT JOIN online_users u ON i.used_by=u.id
    ORDER BY i.created_at DESC, i.rowid DESC`).all().map(row => ({
    code: row.code, used: Boolean(row.used_by), usedBy: row.used_by, usedByClub: row.used_by_club,
    usedByCoach: row.used_by_coach ?? null, createdAt: row.created_at, usedAt: row.used_at,
  }));
  return { invites };
}

export function validatePlayerIds(input) {
  if (!Array.isArray(input) || input.length > playerIds.size) fail('球员名单无效');
  const ids = input.map(canonicalPlayerId);
  if (ids.some(id => !playerIds.has(id)) || new Set(ids).size !== ids.length) fail('球员不存在或重复');
  return ids;
}

export function mergeTactics(current, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('战术设置无效');
  validateTactics(data);
  const tactics = { ...current };
  for (const key of Object.keys(DEFAULT_ONLINE_TACTICS)) {
    if (data[key] !== undefined) tactics[key] = data[key];
  }
  return tactics;
}

export function updateClubPreset(db, user, { coachName, defaultLineup, defaultTactics, wishIds = defaultLineup,
  tactics = defaultTactics } = {}) {
  const current = getUserById(db, user.id);
  if (!current) fail('找不到这支球队', 404);
  const coach = coachName === undefined ? current.coachName : validateCoachName(coachName);
  const order = wishIds === undefined ? current.wishIds : validatePlayerIds(wishIds);
  const updated = tactics === undefined ? current.tactics : mergeTactics(current.tactics, tactics);
  db.prepare('UPDATE online_users SET coach_name=?, default_lineup_json=?, default_tactics_json=? WHERE id=?')
    .run(coach, JSON.stringify(order), JSON.stringify(updated), user.id);
  return { user: getUserById(db, user.id) };
}

export function getNotices(db, userId, { limit = 30 } = {}) {
  return db.prepare('SELECT * FROM online_notices WHERE user_id=? ORDER BY read, id DESC LIMIT ?')
    .all(userId, limit).map(row => ({ ...decode(row), read: Boolean(row.read) }));
}

export function markNoticesRead(db, userId) {
  db.prepare('UPDATE online_notices SET read=1 WHERE user_id=? AND read=0').run(userId);
  return { ok: true };
}
