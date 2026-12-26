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
  MATCH_REPORT: '/api/match/:matchId/report',     // GET -> full Broadcast Analytics payload (scoreboard, mvp, tugStats, shots, timeline, boxScore)
  MATCH_LIST: '/api/match/history',               // GET -> recent completed matches
};

// WebSocket URL: ws://<host>/ws/match/:matchId
// Server -> Client frame types:
export const WS_SERVER_EVENTS = {
  SNAPSHOT: 'match:snapshot',       // 10Hz real-time state: { matchId, status, clock, quarter, shotClock, score, possession, ball, players[10], homeStats, awayStats, teamFouls, timeouts, momentum, activeTactics, venueId, plateMode }
  CALLOUT: 'match:callout',         // 3-tier narrative callout + world-space pop/speech: { id, category, headline, detail, side, popText?, popColor?, worldPos?: [x,y,z], speech?: { playerId, text } }
  CUTIN: 'match:cutin',             // Dramatic skill/tactic cut-in banner: { playerId, playerName, jerseyNum, side, skillName, skillEn, desc, art? }
  DARE_OFFER: 'match:dare_offer',   // Clutch timeout dare challenge with burning fuse: { dareId, clock, title, description, durationSec, rewardText, riskText }
  SHOT_EVENT: 'match:shot_event',   // Shot made/missed + rim VFX trigger: { playerId, side, made, points, zone, courtX, courtZ, swish, buzzerBeater }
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
