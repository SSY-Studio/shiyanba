import { Router } from 'express';
import { API_ENDPOINTS as api } from '../../../shared/protocol.js';
import { advanceDay,getLeagueState,getMatchHistory,getMatchReport,getRosterPayload,getScoutReport,
  resetLeague,updateLineup,updateTactics } from '../engine/seasonEngine.js';
import { evaluateTrade,executeTrade,getTradeMarket,signFreeAgent } from '../engine/tradeEngine.js';
import { fail, getCatalog24 } from '../db/store.js';

export function apiRoutes(db,manager,classic) {
  const router=Router();
  const get=(url,handler)=>router.get(url,(req,res)=>res.json(handler(req.params,req.query)));
  const post=(url,handler)=>router.post(url,(req,res)=>{
    const data=req.body ?? {};
    if (Array.isArray(data) || typeof data!=='object') fail('请求体必须是 JSON 对象');
    res.json(handler(data,req.params));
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
    return game?.isClassic && game.completed ? game.final.report : getMatchReport(db, matchId);
  });
  return router;
}
