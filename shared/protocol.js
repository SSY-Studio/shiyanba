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

  // Online clubs, matchmaking and live rooms
  ONLINE_REGISTER: '/api/online/register',
  ONLINE_LOGIN: '/api/online/login',
  ONLINE_LOGOUT: '/api/online/logout',
  ONLINE_ME: '/api/online/me',
  ONLINE_CLUB_PRESET: '/api/online/club/preset',
  ONLINE_ADMIN_INVITES: '/api/online/admin/invites',
  ONLINE_ADMIN_INVITES_GEN: '/api/online/admin/invites/generate',
  ONLINE_LOBBY: '/api/online/lobby',
  ONLINE_CHALLENGE: '/api/online/challenge', // Server draws venueId and plateMode for both sides.
  ONLINE_CHALLENGE_RESPOND: '/api/online/challenge/:challengeId/respond',
  ONLINE_ROOMS: '/api/online/rooms/:roomId',
  ONLINE_ROOM_ACTION: '/api/online/rooms/:roomId/action',
  ONLINE_LEADERBOARD: '/api/online/leaderboard',
  ONLINE_HISTORY: '/api/online/history', // GET ?page=1 -> { matches, page, pages, total } for this club
  ONLINE_H2H: '/api/online/h2h/:targetUserId',
  ONLINE_NOTICES_READ: '/api/online/notices/read',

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

// /ws/online?presence=1 keeps a signed-in tab reachable for invitations.
// Full lobby/room updates are opt-in on this socket, default-on for older clients.
export const WATCH_LOBBY = 'lobby:watch'; // { watching: boolean }

// WebSocket URL: ws://<host>/ws/match/:matchId
// match:snapshot runs at 15 Hz. Positions and velocities use metres and seconds.
// physicsTick counts completed simulation steps. Commands and pauses can repeat a tick.
// Optional positive integer controlId on a coach command is echoed in the next
// snapshot/delta envelope on that socket, even for a no-op or rejected command.
// The game clock runs at 4× during live play. Physics and free throws use real 15 Hz ticks.
// Snapshots include isOnline, allowSpeedControl, matchMode (career, ai_classic, online_pvp
// or online_friendly) and onlineMeta (object or null). RESUME_MATCH restores the last live
// speed, or 1× when speed control is locked. Commands act on the sending coach's side.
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
// ultTriggerMode is auto_only or manual_or_auto. ultSideScope is offense, defense or both.
// ultReady mirrors ultManualAllowed. ultBlockReason is a localized reason or null.
// Manual commands require an eligible player on court with at least awakenCost (60) energy.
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
  SNAPSHOT: 'match:snapshot',       // 15Hz real-time state: { matchId, physicsTick, status, clock, quarter, shotClock, score, possession, ball, players[10], homeStats, awayStats, teamFouls, timeouts, momentum, activeTactics, venueId, plateMode, playContext, contacts, liveAnalytics }
  DELTA: 'match:delta',             // Opt-in compact=1, relative to the last snapshot on this ordered socket.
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
  RESUME_MATCH: 'coach:resume',     // {} -> resume after a timeout or speed 0
  SET_TACTICS: 'coach:tactics',     // { offensePlay?, defenseScheme?, intensity? }
  CALL_TIMEOUT: 'coach:timeout',    // {} -> pauses clock, restores stamina + triggers coach huddle / dare
  SUBSTITUTE: 'coach:sub',          // { outPlayerId, inPlayerId }
  TRIGGER_SKILL: 'coach:skill',     // { playerId? } -> 60 energy, immediate ultimate and three awakened shots
  ULTIMATE_DONE: 'coach:ult_done',  // { ultEventId? } -> release matching cinema pause, ignore stale IDs
  RESOLVE_DARE: 'coach:dare',       // { dareId, accept: boolean }
  SIM_TO_END: 'coach:sim_end',      // {} -> fast-forwards remaining possessions immediately and emits FINAL
  SET_VENUE_PLATE: 'coach:plate',   // { plateMode: 'day' | 'dusk' | 'night' }
};
