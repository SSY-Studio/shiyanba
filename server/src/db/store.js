import { CBA_RULES, SHIYAN_24, getShiyanPlayer, getUltimateForPlayer, getVisualProfileForPlayer } from '../../../shared/basketball-constants.js';

export function fail(message, status = 400, details = {}) {
  throw Object.assign(new Error(message), { status, ...details });
}

export function transaction(db, work) {
  if (db.isTransaction) return work();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

// All SQL identifiers passed here come from the schema or internal row literals.
export function insert(db, table, row) {
  const keys = Object.keys(row);
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`;
  return db.prepare(sql).run(...Object.values(row)).lastInsertRowid;
}

export function decode(row) {
  if (!row) return null;
  const result = {};
  for (const [column, value] of Object.entries(row)) {
    const key = column.replace(/_json$/, '').replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
    result[key] = column.endsWith('_json') ? JSON.parse(value)
      : column.startsWith('is_') ? Boolean(value) : value;
  }
  if (result.pot !== undefined && result.potential === undefined) result.potential = result.pot;
  if (result.jersey !== undefined) {
    if (result.num === undefined) result.num = result.jersey;
    if (result.jerseyNum === undefined) result.jerseyNum = result.jersey;
  }
  if (result.coachCn !== undefined && result.coachName === undefined) result.coachName = result.coachCn;
  if (result.coachEn !== undefined && result.coachNameEn === undefined) result.coachNameEn = result.coachEn;
  if (result.shortCn !== undefined && result.shortName === undefined) result.shortName = result.shortCn;
  return result;
}

export function meta(db) {
  const m = Object.fromEntries(db.prepare('SELECT * FROM league_meta').all().map(r => [r.key, r.value]));
  return { season: m.season, day: +m.day, maxDays: +m.max_days, userTeamId: m.user_team_id };
}

export function team(db, id) {
  const row = typeof id === 'string' && db.prepare('SELECT * FROM teams WHERE id=?').get(id);
  if (!row) fail('找不到这支球队', 404);
  return decode(row);
}

export function enrichPlayer(p) {
  const ult = getUltimateForPlayer(p);
  return {
    ...getShiyanPlayer(p.id), ...p, ultId: ult.id, ultName: ult.nameCn, ultEn: ult.nameEn, ultTrigger: ult.triggerSummary,
    ultKind: ult.kind, ultTheme: ult.theme, ultArt: ult.art, ultDesc: ult.desc,
    visualProfileId: getVisualProfileForPlayer(p).id,
  };
}

export function getCatalog24(db) {
  const rows = db.prepare(`SELECT p.id, p.team_id AS owner_team_id, t.name_cn AS owner_team_name,
    t.primary_color AS owner_team_color, COALESCE(t.is_user,0) AS is_user_owned,
    p.is_starter, p.salary, p.contract_years
    FROM players p LEFT JOIN teams t ON t.id=p.team_id WHERE p.id IN (${SHIYAN_24.map(() => '?').join(',')})`)
    .all(...SHIYAN_24.map(p => p.id));
  const ownership = new Map(rows.map(row => [row.id, decode(row)]));
  return { players: SHIYAN_24.map(player => ({
    ...enrichPlayer(player), ...ownership.get(player.id), ultimate: getUltimateForPlayer(player),
  })) };
}

export function roster(db, teamId) {
  return db.prepare('SELECT * FROM players WHERE team_id IS ? ORDER BY lineup_slot, ovr DESC, id')
    .all(teamId).map(row => enrichPlayer(decode(row)));
}

export function teamInfo(t) {
  const { id, nameCn, nameEn, shortCn, abbr, primaryColor, secondaryColor, accentColor, coachCn, coachEn } = t;
  return {
    id, nameCn, nameEn, shortCn, shortName: shortCn, abbr,
    primaryColor, color: primaryColor, secondaryColor, accentColor,
    coachName: coachCn, coachNameEn: coachEn,
  };
}

export function tactics(t) {
  const { offensePlay, defenseScheme, intensity, venueId, plateMode } = t;
  return { offensePlay, defenseScheme, intensity, venueId, plateMode };
}

export const money = n => Math.round(n * 100) / 100;
export const salary = players => money(players.reduce((total, p) => total + p.salary, 0));

export function finances(players) {
  const { salaryCap, luxuryTax, firstApron } = CBA_RULES;
  const payroll = salary(players);
  const taxStatus = payroll >= firstApron ? 'first_apron' : payroll >= luxuryTax ? 'luxury_tax'
    : payroll > salaryCap ? 'over_cap' : 'under_cap';
  return { payroll, taxStatus, salaryCap, luxuryTax, firstApron, rosterSize: players.length,
    capSpace: money(salaryCap - payroll), taxSpace: money(luxuryTax - payroll),
    apronSpace: money(firstApron - payroll) };
}

export function news(db, day, tag, headline, detail, teamId) {
  const id = insert(db, 'news', { day, tag, headline, detail, team_id: teamId, created_at: new Date().toISOString() });
  return decode(db.prepare('SELECT * FROM news WHERE id=?').get(id));
}

export function assignSlots(db, ids) {
  const write = db.prepare('UPDATE players SET is_starter=?, lineup_slot=? WHERE id=?');
  ids.forEach((id, i) => write.run(Number(i < 5), i, id));
}
