import { Router } from 'express';
import { API_ENDPOINTS as api } from '../../../shared/protocol.js';
import { advanceDay,getLeagueState,getMatchHistory,getMatchReport,getRosterPayload,getScoutReport,
  resetLeague,updateLineup,updateTactics } from '../engine/seasonEngine.js';
import { evaluateTrade,executeTrade,getTradeMarket,signFreeAgent } from '../engine/tradeEngine.js';
import { fail } from '../db/store.js';

export function apiRoutes(db,manager) {
  const router=Router();
  const get=(url,handler)=>router.get(url,(req,res)=>res.json(handler(req.params,req.query)));
  const post=(url,handler)=>router.post(url,(req,res)=>{
    const data=req.body ?? {};
    if (Array.isArray(data) || typeof data!=='object') fail('请求体必须是 JSON 对象');
    res.json(handler(data));
  });
  get('/api/health',()=>({ok:true,service:'court-boss-server',timestamp:new Date().toISOString()}));
  get(api.LEAGUE_STATE,()=>getLeagueState(db));
  post(api.LEAGUE_ADVANCE_DAY,()=>{
    manager.finishActive();
    return advanceDay(db);
  });
  post(api.LEAGUE_RESET,()=>resetLeague(db,manager));
  get(api.ROSTER_GET,(_,query)=>getRosterPayload(db,query.teamId));
  post(api.ROSTER_LINEUP,data=>updateLineup(db,data.starterIds));
  post(api.ROSTER_TACTICS,data=>updateTactics(db,data));
  get(api.SCOUT_OPPONENT,({teamId})=>getScoutReport(db,teamId));
  get(api.TRADE_MARKET,()=>getTradeMarket(db));
  post(api.TRADE_EVALUATE,data=>evaluateTrade(db,data));
  post(api.TRADE_EXECUTE,data=>executeTrade(db,data));
  post(api.FREE_AGENT_SIGN,data=>signFreeAgent(db,data));
  post(api.MATCH_START,data=>{
    const game=manager.start(data);
    return { matchId:game.matchId,initialSnapshot:game.snapshot() };
  });
  get(api.MATCH_LIST,()=>getMatchHistory(db));
  get(api.MATCH_REPORT,({matchId})=>getMatchReport(db,matchId));
  return router;
}
