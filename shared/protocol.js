// ============================================================================
// COURT BOSS // Frozen REST & WebSocket Protocol Contract (Client <-> Server)
// ============================================================================

export const API_ENDPOINTS = {
  // League & Season
  LEAGUE_STATE: '/api/league/state',              // GET -> { season, day, userTeamId, teams, standings, nextGame, news, recentMatches }
  LEAGUE_ADVANCE_DAY: '/api/league/advance',      // POST -> simulates AI games for the day, returns updated league state
  LEAGUE_RESET: '/api/league/reset',              // POST -> resets database to fresh season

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
// contacts holds up to four recent impacts. Deduplicate by id for 7 ticks. Each has kind,
// x, y, z, intensity, label, actorId, targetId and side. Players have ballHand (L/R),
// nullable contactBump (dx, dz, kind, intensity), rating/rtg (4.5–9.9) and ratingTier (S/A/B/C).
// The 15 on-court actions are idle_ready, jog, sprint, dribble_drive, crossover, set_screen,
// screen_hit_stagger, post_up, defensive_slide, closeout_contest, jump_shot, dunk,
// rebound_boxout, pass and celebrate. Both benches also include ratings.
// liveAnalytics includes xPts, winProb, momentumSeries (10 s buckets), attackZones,
// advanced, leadChanges, ties, recentShots (last 24) and tacticalEdge.
// Server -> Client frame types:
export const WS_SERVER_EVENTS = {
  SNAPSHOT: 'match:snapshot',       // 15Hz real-time state: { matchId, status, clock, quarter, shotClock, score, possession, ball, players[10], homeStats, awayStats, teamFouls, timeouts, momentum, activeTactics, venueId, plateMode, playContext, contacts, liveAnalytics }
  CALLOUT: 'match:callout',         // 3-tier narrative callout + world-space pop/speech: { id, category, headline, detail, side, popText?, popColor?, worldPos?: [x,y,z], speech?: { playerId, text } }
  CUTIN: 'match:cutin',             // Dramatic skill/tactic cut-in banner: { playerId, playerName, jerseyNum, side, skillName, skillEn, desc, art? }
  DARE_OFFER: 'match:dare_offer',   // Clutch timeout dare challenge with burning fuse: { dareId, clock, title, description, durationSec, rewardText, riskText }
  SHOT_EVENT: 'match:shot_event',   // Shot + rim VFX: { playerId, side, made, points, zone, courtX, courtZ, swish, buzzerBeater, xPts, contestDist, openCatch, lane }
  FINAL: 'match:final',             // Match finished + full Broadcast Analytics reportId
};

// Client -> Server coach command types:
export const WS_CLIENT_COMMANDS = {
  SET_SPEED: 'coach:speed',         // { speed: 0 | 1 | 2 | 4 } (0 = paused)
  SET_TACTICS: 'coach:tactics',     // { offensePlay?, defenseScheme?, intensity? }
  CALL_TIMEOUT: 'coach:timeout',    // {} -> pauses clock, restores stamina + triggers coach huddle / dare
  SUBSTITUTE: 'coach:sub',          // { outPlayerId, inPlayerId }
  TRIGGER_SKILL: 'coach:skill',     // { playerId } -> activates star player clutch skill if energy ready
  RESOLVE_DARE: 'coach:dare',       // { dareId, accept: boolean }
  SIM_TO_END: 'coach:sim_end',      // {} -> fast-forwards remaining possessions immediately and emits FINAL
  SET_VENUE_PLATE: 'coach:plate',   // { plateMode: 'day' | 'dusk' | 'night' }
};
