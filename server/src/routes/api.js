import { Router } from 'express';
import { API_ENDPOINTS as api } from '../../../shared/protocol.js';
import { advanceDay,getLeagueState,getMatchHistory,getMatchReport,getRosterPayload,getScoutReport,
  resetLeague,updateLineup,updateTactics } from '../engine/seasonEngine.js';
import { evaluateTrade,executeTrade,getTradeMarket,signFreeAgent } from '../engine/tradeEngine.js';
import { fail, getCatalog24 } from '../db/store.js';
import { generateInviteCodes, listInviteCodes, login, logout, markNoticesRead, register,
  requireAdmin, requireAuth, updateClubPreset } from '../engine/onlineAuth.js';

export function apiRoutes(db,manager,classic,onlineHub) {
  const router=Router();
  const get=(url,handler)=>router.get(url,(req,res)=>res.json(handler(req.params,req.query,req)));
  const post=(url,handler)=>router.post(url,(req,res)=>{
    const data=req.body ?? {};
    if (Array.isArray(data) || typeof data!=='object') fail('请求体必须是 JSON 对象');
    res.json(handler(data,req.params,req));
  });
  get('/api/health',()=>({ok:true,service:'court-boss-server',timestamp:new Date().toISOString()}));
  get(api.LEAGUE_STATE,()=>getLeagueState(db));
  post(api.LEAGUE_ADVANCE_DAY,()=>{
    manager.finishActive();
    return advanceDay(db);
  });
  post(api.LEAGUE_RESET,()=>resetLeague(db,manager));
  get(api.CATALOG_24, () => getCatalog24(db));
  post(api.CLASSIC_ROOMS, data => classic.create(data));
  get(api.CLASSIC_ROOM, ({ roomId }) => classic.act(roomId));
  for (const [url, action] of [
    [api.CLASSIC_RPS, 'rps'], [api.CLASSIC_CONFIG, 'config'], [api.CLASSIC_PICK, 'pick'],
    [api.CLASSIC_AI_STEP, 'aiStep'], [api.CLASSIC_QUICK_DRAFT, 'quickDraft'],
    [api.CLASSIC_LINEUP, 'lineup'], [api.CLASSIC_START_MATCH, 'startMatch'],
  ]) post(url, (data, { roomId }) => classic.act(roomId, action, data));

  get(api.ROSTER_GET,(_,query)=>getRosterPayload(db,query.teamId));
  post(api.ROSTER_LINEUP,data=>updateLineup(db,data.starterIds));
  post(api.ROSTER_TACTICS,data=>updateTactics(db,data));
  get(api.SCOUT_OPPONENT,({teamId})=>getScoutReport(db,teamId));
  get(api.TRADE_MARKET,()=>getTradeMarket(db));
  post(api.TRADE_EVALUATE,data=>evaluateTrade(db,data));
  post(api.TRADE_EXECUTE,data=>executeTrade(db,data));
  post(api.FREE_AGENT_SIGN,data=>signFreeAgent(db,data));
  post([api.MATCH_START,api.MATCHES_START],data=>{
    const game=manager.start(data);
    return { matchId:game.matchId,initialSnapshot:game.snapshot() };
  });
  get(api.MATCH_LIST,()=>getMatchHistory(db));
  get(api.MATCH_REPORT, ({ matchId }) => {
    const game = manager.get(matchId);
    if ((game?.isClassic || game?.isOnline) && game.completed) return game.final.report;
    const online = db.prepare('SELECT report_json FROM online_matches WHERE id=?').get(matchId);
    return online ? JSON.parse(online.report_json) : getMatchReport(db, matchId);
  });

  const auth = req => requireAuth(db, req, onlineHub);
  const admin = req => requireAdmin(db, req, onlineHub);
  post(api.ONLINE_REGISTER ?? '/api/online/register', data => {
    const result = register(db, data, onlineHub);
    onlineHub.broadcastLobby();
    return result;
  });
  post(api.ONLINE_LOGIN ?? '/api/online/login', data => login(db, data, onlineHub));
  post(api.ONLINE_LOGOUT ?? '/api/online/logout', (data, params, req) => logout(db, req));
  get(api.ONLINE_ME ?? '/api/online/me', (params, query, req) => onlineHub.getMe(auth(req)));
  post(api.ONLINE_CLUB_PRESET ?? '/api/online/club/preset', (data, params, req) =>
    updateClubPreset(db, auth(req), data));
  get(api.ONLINE_ADMIN_INVITES ?? '/api/online/admin/invites', (params, query, req) =>
    listInviteCodes(db, admin(req)));
  post(api.ONLINE_ADMIN_INVITES_GEN ?? '/api/online/admin/invites/generate', (data, params, req) =>
    generateInviteCodes(db, admin(req), onlineHub));
  get(api.ONLINE_LOBBY ?? '/api/online/lobby', (params, query, req) => onlineHub.getLobby(auth(req)));
  post(api.ONLINE_CHALLENGE ?? '/api/online/challenge', (data, params, req) =>
    onlineHub.createChallenge(auth(req), data));
  post(api.ONLINE_CHALLENGE_RESPOND ?? '/api/online/challenge/:challengeId/respond', (data, { challengeId }, req) =>
    onlineHub.respondChallenge(auth(req), challengeId, data));
  get(api.ONLINE_ROOMS ?? '/api/online/rooms/:roomId', ({ roomId }, query, req) =>
    onlineHub.getRoom(auth(req), roomId));
  post(api.ONLINE_ROOM_ACTION ?? '/api/online/rooms/:roomId/action', (data, { roomId }, req) =>
    onlineHub.roomAction(auth(req), roomId, data));
  get(api.ONLINE_LEADERBOARD ?? '/api/online/leaderboard', (params, query, req) => {
    auth(req);
    return onlineHub.getLeaderboard();
  });
  get(api.ONLINE_HISTORY, (params, query, req) => onlineHub.getHistory(auth(req), query.page));
  get(api.ONLINE_H2H ?? '/api/online/h2h/:targetUserId', ({ targetUserId }, query, req) =>
    onlineHub.getH2H(auth(req), targetUserId));
  post(api.ONLINE_NOTICES_READ ?? '/api/online/notices/read', (data, params, req) =>
    markNoticesRead(db, auth(req).id));
  return router;
}
