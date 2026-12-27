// ============================================================================
// COURT BOSS // Frozen REST & WebSocket Protocol Contract (Client <-> Server)
// ============================================================================

// GET /api/roster, /api/scout/:teamId and /api/trade/market enrich every roster player with
// ultId, ultName, ultEn, ultTrigger, ultKind, ultTheme, ultArt, ultDesc and visualProfileId.
// The 24 signature players share card artwork across art and ultArt.
export const API_ENDPOINTS = {
  // League & Season
  LEAGUE_STATE: '/api/league/state',              // GET -> { season, day, userTeamId, teams, standings, nextGame, news, recentMatches }
  LEAGUE_ADVANCE_DAY: '/api/league/advance',      // POST -> simulates AI games for the day, returns updated league state
  LEAGUE_RESET: '/api/league/reset',              // POST -> resets database to fresh season

  CATALOG_24: '/api/catalog/24',                 // GET -> { players } with current Career ownership and ultimate

  // Classic room snapshots: phase, seats, remaining pool, picks, currentSeat, aiPending,
  // serverNow and pickDeadlineAt (Unix milliseconds). See docs/architecture.md.
  CLASSIC_ROOMS: '/api/classic/rooms',                         // POST { opponentMode, autoPickMode, venueId?, plateMode? }
  CLASSIC_ROOM: '/api/classic/rooms/:roomId',                   // GET
  CLASSIC_RPS: '/api/classic/rooms/:roomId/rps',                // POST { choice, seat: 0 }
  CLASSIC_CONFIG: '/api/classic/rooms/:roomId/config',          // POST { autoPickMode?, presetOrder? }
  CLASSIC_PICK: '/api/classic/rooms/:roomId/pick',              // POST { playerId, seat: 0 } or { resolveTimeout: true }
  CLASSIC_AI_STEP: '/api/classic/rooms/:roomId/ai-step',        // POST {}
  CLASSIC_QUICK_DRAFT: '/api/classic/rooms/:roomId/quick-draft',// POST {}
  CLASSIC_LINEUP: '/api/classic/rooms/:roomId/lineup',          // POST { starterIds, offensePlay?, defenseScheme?, intensity?, venueId?, plateMode? }
  CLASSIC_START_MATCH: '/api/classic/rooms/:roomId/start-match',// POST {} -> { matchId, initialSnapshot }

  // Roster & Tactics
  ROSTER_GET: '/api/roster',                      // GET -> { team, starters, bench, tactics, salarySummary }
  ROSTER_LINEUP: '/api/roster/lineup',            // POST { starterIds: [pg,sg,sf,pf,c] } -> updated roster
  ROSTER_TACTICS: '/api/roster/tactics',          // POST { offensePlay, defenseScheme, intensity, venueId, plateMode } -> updated tactics
  SCOUT_OPPONENT: '/api/scout/:teamId',           // GET -> { team, roster, dailyModifiers, keyThreats, projectedWinPct }

  // Trade Machine & Free Agency
  TRADE_MARKET: '/api/trade/market',              // GET -> { userTeam, otherTeams, freeAgents, draftPicks, cbaRules }
  TRADE_EVALUATE: '/api/trade/evaluate',          // POST { partnerTeamId, sendPlayerIds, receivePlayerIds, sendPickIds, receivePickIds } -> { legal, capErrors, aiAccepted, aiScore, aiReason, counterOffer? }
  TRADE_EXECUTE: '/api/trade/execute',            // POST { partnerTeamId, sendPlayerIds, receivePlayerIds, sendPickIds, receivePickIds } -> { success, newsItem, updatedRoster }
  FREE_AGENT_SIGN: '/api/trade/sign-fa',          // POST { playerId, waivePlayerId? } -> { success, updatedRoster }

  // Live Match & Post-Game Broadcast Report
  MATCHES_START: '/api/matches/start',           // POST alias for MATCH_START
  MATCH_START: '/api/match/start',                // POST { awayTeamId?, venueId?, plateMode?, speed? } -> { matchId, initialSnapshot }
  // GET includes scoreboard, mvp, tugStats, shots, timeline, rated boxScore and boxScoreBySide.
  // Also mirrors liveAnalytics fields at the root (except recentShots). Final winProb is 100/0.
  MATCH_REPORT: '/api/match/:matchId/report',
  MATCH_LIST: '/api/match/history',               // GET -> recent completed matches
};

// WebSocket URL: ws://<host>/ws/match/:matchId
// match:snapshot runs at 15 Hz. Positions and velocities use metres and seconds.
// playContext includes phase (PLAY_PHASES), stepLabel, offensePlay, defenseScheme, passCount,
// screenActive (screenerId, screenerName, x, z, targetId, hit) and passLane (fromId, toId,
// fromX, fromZ, toX, toZ, active). Both overlays are nullable.
// Phases are transition, setup, screen_action, read_react, finish, rebound_battle and free_throw.
// During a whistle or free throws both overlays are null. playContext also contains
// foulCall: null | { id, kind, offenderId, offenderName, victimId, victimName, ftsTotal,
//   ftsCurrent, ftsMade, labelCn, detailCn, noCall }. Kinds are shooting_foul, bonus_foul,
//   and_one, charge, reach_in, technical and no_call_camel (only the latter has noCall=true).
// freeThrow: null | { shooterId, shooterName, side, dir, attemptIndex, totalAttempts,
//   madeSoFar, stage: 'prep' | 'release' | 'flight' | 'result', lastResult: 'made' | 'miss' | null,
//   resultProgress: 0..1, attemptResults: ('made' | 'miss' | null)[] }. Attempts are 1-based.
// Game and shot clocks stop for the whistle and all free_throw stages. Ticks 0–14 are 罚球准备,
// tick 15 releases the shot and ticks 16–26 continue 罚球出手. At rim contact on tick 27
// the score and attemptResults[attemptIndex - 1] update together. Each snapshot copies the array.
// For 10 result ticks (罚球命中 or 罚球偏出), ball.state stays 'shot' with progress=1.
// Use ball.x/y/z for the net drop or deflection. The next prep clears lastResult and resultProgress.
// A live final miss skips result, clears freeThrow and starts an 8-tick rebound_battle immediately.
// contacts holds up to four recent impacts. Deduplicate by id for 7 ticks. Each has kind
// (screen, body_bump, boxout, block, knockdown or elbow),
// x, y, z, intensity, label, actorId, targetId and side. Players have ballHand (L/R),
// nullable contactBump (dx, dz, kind, intensity), rating/rtg (4.5–9.9) and ratingTier (S/A/B/C).
// publicPlayer.defRole is null on offense and on both benches. Active defenders report
// 'on_ball' | 'deny' | 'help_shell' | 'drop' | 'chaser' | 'transition', independent of action.
// The 19 on-court actions are idle_ready, jog, sprint, dribble_drive, crossover, set_screen,
// screen_hit_stagger, post_up, defensive_slide, closeout_contest, jump_shot, dunk,
// rebound_boxout, pass, celebrate, knockdown, get_up, free_throw_prep and free_throw_shot.
// knockdownKind is null | 'charge' | 'hard_foul' | 'screen_hit' | 'elbow'. knockdownDir
// is a horizontal unit vector { x, z } or null. knockdownProgress runs from 0 to 1 for
// each fall and rise separately and is zero otherwise. Both benches also include ratings.
// liveAnalytics includes xPts, winProb, momentumSeries (10 s buckets), attackZones,
// advanced, leadChanges, ties, recentShots (last 24) and tacticalEdge.
// publicPlayer (including both benches) adds ultId, ultName, ultEn, ultTrigger, ultKind,
// ultTheme, ultArt, ultReady, awakened (hot > 0), hot, visualProfileId, heightCm, weightKg.
// A player recovering from a fall has ultReady=false. Free throws also block the coach command.
// snapshot().activeUltimate is a copy of the current match:ultimate payload or null.
// match:ultimate is paired with match:cutin. Automatic results lock at release and settle
// at the rim, except a live desert_camel interception which settles immediately.
// { ultEventId, ultId, kind, archetype, choreoId, theme, soundId, camelRimSign?,
//   playerId, playerName, playerNameEn, jerseyNum, pos, side, targetId, targetName,
//   skillName, skillEn, triggerReason, omenLine, art, eyeAnchor, palette,
//   source: 'auto' | 'coach_awaken', success: boolean, outcomeTag, outcomeHeadline,
//   outcomeDetail, pointsAwarded, statTag, worldOrigin: [x,y,z], targetPos: [tx,ty,tz],
//   contextNote, durations: { omenSec, cutinSec, climaxSec, landSec, totalSec }, awakenedShots }
// choreoId selects the signature or role choreography. Durations in seconds default to
// 1.15/1.45/2.25/0.95/5.8. Only desert_camel sends camelRimSign (+1 home, -1 away)
// and uses 0.95/1.25/4.4/0.95/7.55 with camel_score or camel_miss.
// Server -> Client frame types:
export const WS_SERVER_EVENTS = {
  SNAPSHOT: 'match:snapshot',       // 15Hz real-time state: { matchId, status, clock, quarter, shotClock, score, possession, ball, players[10], homeStats, awayStats, teamFouls, timeouts, momentum, activeTactics, venueId, plateMode, playContext, contacts, liveAnalytics }
  CALLOUT: 'match:callout',         // 3-tier narrative callout + world-space pop/speech: { id, category, headline, detail, side, popText?, popColor?, worldPos?: [x,y,z], speech?: { playerId, text } }
  CUTIN: 'match:cutin',             // Dramatic skill/tactic cut-in banner: { playerId, playerName, jerseyNum, side, skillName, skillEn, desc, art? }
  ULTIMATE: 'match:ultimate',       // Full result and four-stage cinema cues, as above.
  DARE_OFFER: 'match:dare_offer',   // Clutch timeout dare challenge with burning fuse: { dareId, clock, title, description, durationSec, rewardText, riskText }
  CONTACT_EVENT: 'match:contact_event', // One impact, with the same id and fields as snapshot.contacts.
  SHOT_EVENT: 'match:shot_event',   // Shot + rim VFX: { playerId, side, made, points, zone, courtX, courtZ, swish, buzzerBeater, xPts, contestDist, openCatch, lane }
  FINAL: 'match:final',             // Match finished + full Broadcast Analytics reportId
};

// Client -> Server coach command types:
export const WS_CLIENT_COMMANDS = {
  SET_SPEED: 'coach:speed',         // { speed: 0 | 1 | 2 | 4 } (0 = paused)
  SET_TACTICS: 'coach:tactics',     // { offensePlay?, defenseScheme?, intensity? }
  CALL_TIMEOUT: 'coach:timeout',    // {} -> pauses clock, restores stamina + triggers coach huddle / dare
  SUBSTITUTE: 'coach:sub',          // { outPlayerId, inPlayerId }
  TRIGGER_SKILL: 'coach:skill',     // { playerId? } -> 75 energy, immediate ultimate and three awakened shots
  ULTIMATE_DONE: 'coach:ult_done',  // { ultEventId? } -> release matching cinema pause, ignore stale IDs
  RESOLVE_DARE: 'coach:dare',       // { dareId, accept: boolean }
  SIM_TO_END: 'coach:sim_end',      // {} -> fast-forwards remaining possessions immediately and emits FINAL
  SET_VENUE_PLATE: 'coach:plate',   // { plateMode: 'day' | 'dusk' | 'night' }
};
