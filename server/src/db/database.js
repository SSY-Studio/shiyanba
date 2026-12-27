import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { previousGame, reseedLeague, SEEDED_VERSION } from './seed.js';
import { transaction } from './store.js';

const defaultPath = path.resolve(import.meta.dirname, '../../data/court-boss.sqlite');

function initOnline(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS online_users (
      id TEXT PRIMARY KEY, club_name TEXT NOT NULL UNIQUE, coach_name TEXT NOT NULL DEFAULT '', password TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0 CHECK (is_admin IN (0,1)),
      points INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0,
      pts_for INTEGER NOT NULL DEFAULT 0, pts_against INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 0,
      default_lineup_json TEXT NOT NULL DEFAULT '[]', default_tactics_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS online_sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES online_users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL, expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS online_sessions_user ON online_sessions(user_id);
    CREATE TABLE IF NOT EXISTS invite_codes (
      code TEXT PRIMARY KEY, created_by TEXT NOT NULL REFERENCES online_users(id),
      used_by TEXT REFERENCES online_users(id), used_at TEXT, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS invite_codes_created ON invite_codes(created_at DESC);
    CREATE TABLE IF NOT EXISTS online_matches (
      id TEXT PRIMARY KEY, mode TEXT NOT NULL CHECK (mode IN ('pvp','friendly_ai')),
      home_user_id TEXT NOT NULL REFERENCES online_users(id), away_user_id TEXT NOT NULL REFERENCES online_users(id),
      home_club TEXT NOT NULL, away_club TEXT NOT NULL, home_coach TEXT NOT NULL DEFAULT '', away_coach TEXT NOT NULL DEFAULT '',
      home_score INTEGER NOT NULL, away_score INTEGER NOT NULL,
      home_pts_delta INTEGER NOT NULL DEFAULT 0, away_pts_delta INTEGER NOT NULL DEFAULT 0,
      counted INTEGER NOT NULL DEFAULT 1 CHECK (counted IN (0,1)),
      report_json TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS online_matches_created ON online_matches(created_at DESC);
    CREATE INDEX IF NOT EXISTS online_matches_pair ON online_matches(home_user_id, away_user_id, created_at);
    CREATE TABLE IF NOT EXISTS online_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES online_users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, payload_json TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0,1)),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS online_notices_user ON online_notices(user_id, read, id DESC);
  `);
  const userColumns = db.prepare('PRAGMA table_info(online_users)').all();
  if (!userColumns.some(column => column.name === 'coach_name')) {
    db.exec("ALTER TABLE online_users ADD COLUMN coach_name TEXT NOT NULL DEFAULT ''");
  }
  const matchColumns = db.prepare('PRAGMA table_info(online_matches)').all();
  if (!matchColumns.some(column => column.name === 'home_coach')) {
    db.exec("ALTER TABLE online_matches ADD COLUMN home_coach TEXT NOT NULL DEFAULT ''");
  }
  if (!matchColumns.some(column => column.name === 'away_coach')) {
    db.exec("ALTER TABLE online_matches ADD COLUMN away_coach TEXT NOT NULL DEFAULT ''");
  }
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO online_users
    (id, club_name, coach_name, password, is_admin, default_lineup_json, default_tactics_json, created_at, last_seen_at)
    VALUES ('usr_admin_fuheihui', '福黑会', '福黑会主帅', 'DevOnly20', 1, '[]', ?, ?, ?)
    ON CONFLICT(club_name) DO UPDATE SET coach_name=excluded.coach_name WHERE online_users.coach_name=''`)
    .run('{"offensePlay":"horns_pnr","defenseScheme":"man_to_man","intensity":3}', now, now);
}

function migrateAssets(db) {
  db.exec(`UPDATE players SET art=substr(art,1,length(art)-4)||'.webp'
    WHERE lower(substr(art,-4)) IN ('.png','.jpg')`);
  const write = db.prepare('UPDATE matches SET report_json=? WHERE id=?');
  const seed = db.prepare("SELECT json_type(report_json,'$.liveAnalytics') AS type FROM matches WHERE id='match_g48_seed'").get();
  if (seed && seed.type !== 'object') write.run(JSON.stringify(previousGame(db, { repair: true })), 'match_g48_seed');
  // Leave non-asset text, remote URLs and unrelated JSON fields byte-for-byte intact.
  const legacy = db.prepare(`SELECT id,report_json FROM matches
    WHERE report_json LIKE '%/assets/%.png%' OR report_json LIKE '%/assets/%.jpg%'`);
  for (const { id, report_json } of legacy.all()) {
    const updated = report_json.replace(/("\/assets\/[^"]*?)\.(?:png|jpg)(?=["?#])/gi, '$1.webp');
    if (updated !== report_json) write.run(updated, id);
  }
}

export function openDatabase({ dbPath = process.env.COURT_BOSS_DB_PATH || defaultPath } = {}) {
  if (dbPath !== ':memory:') mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    db.exec('PRAGMA cache_size = -4000; PRAGMA temp_store = MEMORY;');
    transaction(db, () => {
      initOnline(db);
      db.exec(`
        CREATE TABLE IF NOT EXISTS league_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS teams (
          id TEXT PRIMARY KEY, name_cn TEXT NOT NULL, name_en TEXT NOT NULL, short_cn TEXT NOT NULL,
          abbr TEXT NOT NULL, city_cn TEXT, coach_cn TEXT, coach_en TEXT,
          primary_color TEXT, secondary_color TEXT, accent_color TEXT,
          wins INTEGER NOT NULL, losses INTEGER NOT NULL, home_wins INTEGER, home_losses INTEGER,
          away_wins INTEGER, away_losses INTEGER, pts_for INTEGER, pts_against INTEGER, streak INTEGER,
          is_user INTEGER NOT NULL CHECK (is_user IN (0,1)),
          strategy TEXT CHECK (strategy IN ('contending','balanced','rebuilding')), needs_json TEXT,
          offense_play TEXT, defense_scheme TEXT, intensity INTEGER CHECK (intensity BETWEEN 1 AND 5),
          venue_id TEXT, plate_mode TEXT, chemistry INTEGER, motto_cn TEXT
        );
        CREATE TABLE IF NOT EXISTS players (
          id TEXT PRIMARY KEY, team_id TEXT REFERENCES teams(id), name_cn TEXT NOT NULL, name_en TEXT NOT NULL,
          jersey INTEGER, pos TEXT CHECK (pos IN ('PG','SG','SF','PF','C')), is_starter INTEGER NOT NULL,
          lineup_slot INTEGER, ovr INTEGER, pot INTEGER, age INTEGER, height_cm INTEGER, weight_kg INTEGER,
          salary REAL NOT NULL, contract_years INTEGER, tier TEXT CHECK (tier IN ('prismatic','gold','silver','bronze')),
          trait TEXT, trait_en TEXT, trait_desc TEXT, art TEXT, shards_json TEXT, ratings_json TEXT,
          tendencies_json TEXT, career_stats_json TEXT, season_stats_json TEXT, morale INTEGER, fatigue REAL,
          CHECK ((team_id IS NULL AND lineup_slot IS NULL AND is_starter=0)
             OR (team_id IS NOT NULL AND lineup_slot IS NOT NULL AND lineup_slot>=0 AND is_starter=(lineup_slot<5)))
        );
        CREATE INDEX IF NOT EXISTS team_lineup ON players(team_id,lineup_slot);
        CREATE TABLE IF NOT EXISTS draft_picks (
          id TEXT PRIMARY KEY, year INTEGER CHECK (year IN (2027,2028)), round INTEGER CHECK (round IN (1,2)),
          original_team_id TEXT NOT NULL REFERENCES teams(id), owner_team_id TEXT NOT NULL REFERENCES teams(id),
          protection TEXT, label TEXT, UNIQUE (original_team_id,year,round)
        );
        CREATE TABLE IF NOT EXISTS matches (
          id TEXT PRIMARY KEY, game_label TEXT, day INTEGER, home_team_id TEXT REFERENCES teams(id),
          away_team_id TEXT REFERENCES teams(id), home_score INTEGER, away_score INTEGER, quarters_json TEXT,
          venue_id TEXT, plate_mode TEXT, status TEXT, mvp_player_id TEXT REFERENCES players(id),
          report_json TEXT NOT NULL, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS schedule (
          id TEXT PRIMARY KEY, day INTEGER CHECK (day BETWEEN 1 AND 14), game_label TEXT NOT NULL,
          home_team_id TEXT NOT NULL REFERENCES teams(id), away_team_id TEXT NOT NULL REFERENCES teams(id),
          venue_id TEXT, status TEXT CHECK (status IN ('scheduled','completed')), home_score INTEGER,
          away_score INTEGER, match_id TEXT UNIQUE REFERENCES matches(id), UNIQUE (home_team_id,away_team_id)
        );
        CREATE TABLE IF NOT EXISTS news (
          id INTEGER PRIMARY KEY AUTOINCREMENT, day INTEGER, tag TEXT, headline TEXT NOT NULL, detail TEXT,
          team_id TEXT REFERENCES teams(id), created_at TEXT NOT NULL
        );
      `);
      const version = db.prepare("SELECT value FROM league_meta WHERE key='seeded_version'").get()?.value;
      if (version !== SEEDED_VERSION) reseedLeague(db);
      else migrateAssets(db);
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export const createDatabase = openDatabase;
