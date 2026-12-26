import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync,rmSync,rmdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import WebSocket from 'ws';
import { COURT_SIM, CBA_RULES, MATCH_RULES } from '../../shared/basketball-constants.js';
import { WS_CLIENT_COMMANDS as cmd,WS_SERVER_EVENTS as evt } from '../../shared/protocol.js';
import { createCourtBossServer } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { team,roster } from '../src/db/store.js';
import { getLeagueState,resetLeague,getMatchHistory,getMatchReport,getRosterPayload,advanceDay }
  from '../src/engine/seasonEngine.js';
import { computeSpacingGravity,evaluateTacticalMatchup,getFatigueMultiplier,getFoulTroubleMultiplier,
  projectMatchupWinPct } from '../src/engine/tacticsMath.js';
import { getTradeMarket,evaluateTrade } from '../src/engine/tradeEngine.js';
import { MatchEngine } from '../src/engine/matchEngine.js';

// Scope the process temp directory to server/ even on Windows. Restore the
// environment as soon as the per-run temporary directory has been allocated.
function isolatedDir() {
  const vars=['TMPDIR','TMP','TEMP'];
  const old=vars.map(k=>process.env[k]);
  try {
    for (const k of vars) process.env[k]=path.resolve(import.meta.dirname,'..');
    return mkdtempSync(path.join(os.tmpdir(),'court-boss-test-'));
  } finally {
    vars.forEach((k,i)=>{ if (old[i]===undefined) delete process.env[k]; else process.env[k]=old[i]; });
  }
}
const dir=isolatedDir();
const dbPath=path.join(dir,'league.sqlite');
const user='crimson_flame', rival='lingnan_knights';
let api, db, base;
before(async()=>{
  api=createCourtBossServer({dbPath});
  db=api.db;
  api.server.listen(0,'127.0.0.1');
  await once(api.server,'listening');
  base=`http://127.0.0.1:${api.server.address().port}`;
});
beforeEach(()=>resetLeague(db,api.matchManager));
after(async()=>{
  await api?.close();
  for (const suffix of ['','-wal','-shm']) rmSync(dbPath+suffix,{force:true});
  rmdirSync(dir);
});

async function request(url,body,status=200) {
  const res=await fetch(base+'/api'+url,body===undefined?{}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  });
  const json=await res.json();
  assert.equal(res.status,status,url+' '+JSON.stringify(json.error));
  assert.equal(res.headers.get('access-control-allow-origin'),'*');
  return json;
}

function checkReport(report,count=20) {
  const {scoreboard:s,mvp,shots,timeline,tugStats,boxScore,boxScoreBySide,coachNotes}=report;
  assert.equal(tugStats.length,10);
  for (const m of tugStats) {
    assert.ok(m.label && m.a !== undefined && m.b !== undefined && m.fmt !== undefined);
  }
  assert.ok(mvp.id && mvp.pts>0 && mvp.banner==='/assets/mvp-banner.jpg' && mvp.rtg>=4.5 && mvp.rtg<=9.9 && coachNotes.length);
  assert.ok(shots.length>=48 && timeline.length>=26);
  assert.ok(Array.isArray(boxScore) && boxScore.length===count);
  assert.equal(boxScoreBySide.home.length+boxScoreBySide.away.length,count);
  assert.equal(boxScore.filter(p=>p.mvp).length,1);
  assert.ok(timeline.every(ev => typeof ev.clock==='string' && ev.clock.includes(':') && ev.tag && ev.type && ev.text));
  assert.ok(s.homeScore!==s.awayScore);
  for (const side of ['home','away']) {
    const rows=boxScore.filter(p=>p.side===side);
    assert.equal(rows.length,boxScoreBySide[side].length);
    assert.equal(s[side].score,rows.reduce((n,p)=>n+p.pts,0));
    assert.equal(s[side].score,s.quarterScores[side].reduce((a,b)=>a+b,0));
    for (const p of rows) {
      assert.equal(p.pts,p.fgm*2+p.tpm+p.ftm);
      assert.equal(p.reb,p.oreb+p.dreb);
      assert.ok(p.fgm<=p.fga && p.tpm<=p.tpa && p.ftm<=p.fta);
      assert.ok(p.rating>=4.5 && p.rating<=9.9 && p.rtg===p.rating && ['S','A','B','C'].includes(p.ratingTier));
      assert.ok(typeof p.fg==='string' && p.fg.includes('/'));
    }
    if (report.matchId!=='match_g48_seed') {
      const chart=shots.filter(shot=>shot.side===side && shot.countsAsAttempt);
      const stats=report[side+'Stats'];
      assert.equal(chart.length,stats.fga);
      assert.equal(chart.filter(shot=>shot.made).length,stats.fgm);
      assert.equal(chart.reduce((n,shot)=>n+shot.points,0)+stats.ftm,s[side].score);
    }
  }
  for (const shot of shots) {
    assert.ok(Math.abs(shot.x)<=COURT_SIM.halfLength && Math.abs(shot.z)<=COURT_SIM.halfWidth);
    assert.equal(shot.courtX,shot.x);
    assert.equal(shot.courtZ,shot.z);
    const dx=Math.abs(shot.x-(shot.side==='home'?1:-1)*COURT_SIM.hoopOffsetFromCenter);
    const three=Math.abs(shot.z)>=6.6?dx<=2.99:Math.hypot(dx,shot.z)>=6.75;
    assert.equal(three,['three','corner'].includes(shot.zone));
  }
}

test('SQLite seed is durable and contains exact Flow art, benches, payrolls and G48',()=>{
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
  const market=getTradeMarket(db);
  assert.deepEqual([market.userTeam,...market.otherTeams].map(t=>t.payroll),[160,166,155,182,132,112,146,106]);
  for (const t of [market.userTeam,...market.otherTeams]) {
    assert.equal(t.roster.length,10);
    assert.equal(t.roster.filter(p=>p.isStarter).length,5);
    assert.equal(t.picks.length,4);
    assert.ok(t.picks.every(p=>p.ownerTeamId===p.originalTeamId));
    assert.ok(t.roster.every(p=>p.teamId===user || p.art===null));
  }
  assert.equal(market.freeAgents.length,12);
  assert.equal(market.draftPicks.length,32);
  assert.equal(new Set(market.freeAgents.filter(p=>p.salary<=6.5).map(p=>p.pos)).size,5);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM players WHERE team_id IS NOT NULL').get().n,80);
  const {starters,bench,team:t}=getRosterPayload(db);
  assert.deepEqual([t.nameCn,t.nameEn,t.shortCn,t.abbr,t.coachCn,t.coachEn,t.wins,t.losses,t.streak],
    ['赤焰飓风','CRIMSON FLAME','赤焰','FLM','林战','LIN ZHAN',33,15,3]);
  assert.deepEqual(starters.map(p=>[p.nameCn,p.jersey,p.pos,p.ovr,p.pot,p.age,p.salary,p.tier,p.trait,p.traitEn,p.shards]),[
    ['陆 燃',7,'PG',94,97,24,36,'prismatic','电光第一步','LIGHTNING FIRST STEP',['#9b1b22','#e2311f','#1b56e0','#ffd34d']],
    ['林 澈',11,'SG',91,94,25,31.5,'prismatic','冰血三分箭','ICE-VEIN 3PT ARROW',['#12327a','#1b56e0','#e2311f','#ffd34d']],
    ['陈 锋',3,'SF',88,91,26,22,'gold','战斧滑翔机','TOMAHAWK GLIDER',['#9e550e','#ef4a2a','#18936a','#ffd34d']],
    ['周 岳',15,'PF',84,86,27,14.5,'gold','铁血篮板王','IRON GLASS CRASHER',['#0c5240','#18936a','#e2311f','#ffd34d']],
    ['雷 震',24,'C',89,90,28,24,'gold','禁区禁飞区','NO-FLY ZONE RIM',['#8a1920','#101a4d','#f3ae2b','#ffd34d']],
  ]);
  for (const p of starters) assert.equal(p.art,`/assets/player-${p.pos.toLowerCase()}.png`);
  assert.deepEqual(bench.map(p=>[p.nameCn,p.ovr,p.salary,p.art]),[
    ['苏默',79,6.8,null],['季衡',81,8.4,null],['韩硕',78,5.6,null],['许阳',77,3.4,null],['沈拓',80,7.8,null],
  ]);
  assert.equal(getMatchHistory(db).length,1);
  const report=getMatchReport(db,'match_g48_seed');
  checkReport(report);
  assert.deepEqual([report.scoreboard.homeScore,report.scoreboard.awayScore,report.mvp.nameCn,
    report.mvp.art,report.mvp.bannerArt],[108,101,'陆 燃','/assets/player-pg.png','/assets/mvp-banner.jpg']);
  db.prepare("UPDATE teams SET chemistry=77 WHERE id=?").run(user);
  const reopened=openDatabase({dbPath});
  try {
    assert.equal(team(reopened,user).chemistry,77);
    assert.equal(getLeagueState(reopened).news.length,6);
  } finally { reopened.close(); }
});

test('each pair meets twice with reversed venues and every team plays all 14 days',()=>{
  const state=getLeagueState(db);
  assert.equal(state.schedule.length,56);
  assert.equal(state.teams.length,8);
  assert.deepEqual([state.nextGame.homeTeamId,state.nextGame.awayTeamId,state.nextGame.venueId],
    [user,rival,'lnsy_j_east']);
  const pairings=new Set();
  for (let day=1;day<=14;day++) {
    const games=state.schedule.filter(g=>g.day===day);
    assert.equal(games.length,4);
    assert.equal(new Set(games.flatMap(g=>[g.homeTeamId,g.awayTeamId])).size,8);
    for (const g of games) {
      assert.equal(g.gameLabel,'G'+(48+day));
      assert.notEqual(g.homeTeamId,g.awayTeamId);
      pairings.add(g.homeTeamId+'-'+g.awayTeamId);
    }
  }
  assert.equal(pairings.size,56);
});

test('REST health, state, ordered lineups, tactics, scouting, history, advance and reset',async()=>{
  const health=await request('/health');
  assert.ok(health.ok && Date.parse(health.timestamp));
  assert.equal(health.service,'court-boss-server');
  const state=await request('/league/state');
  assert.deepEqual([state.season,state.day,state.maxDays,state.userTeamId,state.nextGame.gameLabel],
    ['2026-27',1,14,user,'G49']);
  const roster=await request('/roster');
  const starterIds=roster.bench.map(p=>p.id);
  await request('/roster/lineup',{starterIds:Array(5).fill(starterIds[0])},400);
  await request('/roster/lineup',{starterIds:[...starterIds.slice(1),'fa_1']},400);
  const updated=await request('/roster/lineup',{starterIds});
  assert.deepEqual(updated.starters.map(p=>p.id),starterIds);
  assert.deepEqual(updated.allPlayers.map(p=>p.lineupSlot),Array.from({length:10},(_,i)=>i));
  const tactics={offensePlay:'five_out',defenseScheme:'box_one',intensity:4,venueId:'lnsy_l_ne',plateMode:'night'};
  assert.deepEqual((await request('/roster/tactics',tactics)).tactics,tactics);
  for (const input of [{intensity:6},{intensity:'3'},{offensePlay:'toString'},{defenseScheme:'invalid'},
    {plateMode:'noon'},{venueId:'invalid'}]) await request('/roster/tactics',input,400);
  assert.deepEqual((await request('/roster')).tactics,tactics);
  const scout=await request('/scout/'+rival);
  assert.deepEqual(scout,await request('/scout/'+rival));
  assert.ok(scout.roster.every(p=>['happy','normal','angry','gloomy'].includes(p.mood)));
  assert.ok(scout.projectedWinPct>=5 && scout.projectedWinPct<=95);
  assert.ok(scout.dailyModifiers.every(m=>m.text.includes(String(m.delta)) && m.tone));
  await request('/scout/nobody',undefined,404);
  assert.equal((await request('/match/history'))[0].matchId,'match_g48_seed');
  checkReport(await request('/match/match_g48_seed/report'));
  await request('/match/missing/report',undefined,404);
  const day2=await request('/league/advance',{});
  assert.equal(day2.day,2);
  assert.ok(day2.teams.every(t=>t.wins+t.losses===49));
  assert.equal(day2.schedule.filter(g=>g.status==='completed').length,4);
  const match=day2.schedule.find(g=>g.day===1 && g.homeTeamId===user);
  checkReport(await request('/match/'+match.matchId+'/report'));
  const reset=await request('/league/reset',{});
  assert.deepEqual([reset.day,reset.recentMatches.length,reset.news.length,reset.userTeam.wins],[1,1,6,33]);
});

test('tactical counters, mismatch targeting, shooter gravity, fatigue and foul trouble',()=>{
  const home=getRosterPayload(db), away=getRosterPayload(db,rival);
  const matchup=(offensePlayId,defenseSchemeId)=>evaluateTacticalMatchup({
    offenseLineup:home.starters,defenseLineup:away.starters,offensePlayId,defenseSchemeId,
  });
  for (const [o,d,expected] of [['five_out','zone_23',1],['horns_pnr','zone_23',-1],
    ['iso_clutch','box_one',-1],['five_out','switch_all',-1],['princeton','full_press',1],['five_out','man_to_man',0]]) {
    const m=matchup(o,d);
    assert.equal(m.matchupAdvantage,['countered','neutral','counter'][expected+1]);
    assert.equal(m.matchupDelta,expected*0.075);
    assert.equal(m.efgDelta,expected*0.045);
    assert.ok(m.mismatchTargetId && m.mismatchDefenderId);
    assert.ok(Math.abs(m.rimRate+m.midRate+m.threeRate-1)<1e-9);
  }
  assert.equal(matchup('iso_clutch','box_one').lockedId,home.starters[0].id);
  assert.ok(matchup('five_out','zone_23').expectedORtg>matchup('five_out','switch_all').expectedORtg);
  const space=n=>computeSpacingGravity(Array.from({length:5},()=>({ratings:{sht:n}})));
  assert.ok(space(95)>space(80) && space(80)>space(79) && space(79)>space(60));
  for (let i=0;i<100;i++) assert.ok(getFatigueMultiplier(i)<=getFatigueMultiplier(i+1));
  assert.deepEqual([0,35,65,100].map(getFatigueMultiplier),[0.72,0.86,1,1]);
  assert.deepEqual(getFoulTroubleMultiplier(4,3,3),{defMod:0.92,foulMod:0.75});
  assert.equal(getFoulTroubleMultiplier(4,4,3).defMod,1);
  assert.equal(getFoulTroubleMultiplier(5,4,5).defMod,1);
  assert.ok(projectMatchupWinPct(home,home)>50);
});

const swap=(partner,a,b)=>({partnerTeamId:partner,sendPlayerIds:[user+'_'+a],receivePlayerIds:[partner+'_'+b]});

test('salary matching, apron, roster limits and ownership apply to both teams',async()=>{
  const market=await request('/trade/market');
  assert.deepEqual(market.cbaRules,CBA_RULES);
  const accepted=await request('/trade/evaluate',swap(rival,6,8));
  assert.ok(accepted.legal && accepted.aiAccepted && accepted.aiScore>=55);
  const illegal=evaluateTrade(db,swap(rival,9,10));
  assert.ok(!illegal.legal && illegal.capErrors.some(e=>e.includes('125%')));
  const apron=evaluateTrade(db,swap('iron_dukes',7,8));
  assert.equal(apron.partnerPayrollBefore,182);
  assert.ok(!apron.legal && apron.capErrors.some(e=>e.includes('FIRST_APRON')));
  assert.equal(evaluateTrade(db,swap('iron_dukes',7,7)).legal,true);
  for (const n of [3,6]) {
    const e=evaluateTrade(db,{partnerTeamId:rival,sendPlayerIds:market.userTeam.roster.slice(0,n).map(p=>p.id)});
    assert.equal(e.capErrors.filter(m=>m.includes('ROSTER_BOUNDS')).length,n===6?2:1);
  }
  for (const bad of [{sendPlayerIds:['fa_2']},{sendPlayerIds:[user+'_5',user+'_5']},
    {sendPickIds:[rival+'_2027_r1']},{receivePlayerIds:[user+'_1']},{receivePickIds:['missing']}]) {
    assert.equal(evaluateTrade(db,{partnerTeamId:rival,...bad}).legal,false);
  }
  await request('/trade/evaluate',{partnerTeamId:user},400);
  const low=swap(rival,9,1);
  const result=await request('/trade/evaluate',low);
  assert.equal(result.aiAccepted,false);
  assert.ok(result.counterOffer);
  const counter=await request('/trade/evaluate',result.counterOffer);
  assert.ok(counter.legal && counter.aiAccepted);
  const refused=await request('/trade/execute',low,400);
  assert.equal(refused.evaluation.aiAccepted,false);
  assert.equal(getLeagueState(db).news.length,6);
});

test('execute trade commits roster, picks and news together and rejects a replay',async()=>{
  const proposal={...swap(rival,6,8),sendPickIds:[user+'_2027_r1'],receivePickIds:[rival+'_2028_r2']};
  const result=await request('/trade/execute',proposal);
  assert.equal(result.success,true);
  assert.ok(result.updatedRoster.allPlayers.some(p=>p.id===rival+'_8'));
  for (const id of [user,rival]) {
    const ps=roster(db,id);
    assert.equal(ps.filter(p=>p.isStarter).length,5);
    assert.deepEqual(ps.map(p=>p.lineupSlot),[0,1,2,3,4,5,6,7,8,9]);
  }
  const read=db.prepare('SELECT owner_team_id t FROM draft_picks WHERE id=?');
  assert.equal(read.get(proposal.sendPickIds[0]).t,rival);
  assert.equal(read.get(proposal.receivePickIds[0]).t,user);
  assert.equal(roster(db,rival).find(p=>p.id===user+'_6').teamId,rival);
  assert.equal(getLeagueState(db).news[0].id,result.newsItem.id);
  await request('/trade/execute',proposal,400);
  assert.equal(getLeagueState(db).news.length,7);
});

test('FA exception allows $6.5M, rejects over-cap deals and preserves waived lineup on failure',async()=>{
  const high=await request('/trade/sign-fa',{playerId:'fa_1',waivePlayerId:user+'_9'},400);
  assert.match(high.error,/6\.5M/);
  assert.equal(roster(db,user).length,10);
  await request('/trade/sign-fa',{playerId:'fa_6',waivePlayerId:rival+'_9'},400);
  const success=await request('/trade/sign-fa',{playerId:'fa_6'});
  assert.equal(success.signedPlayer.teamId,user);
  assert.equal(success.signedPlayer.isStarter,false);
  assert.equal(success.updatedRoster.allPlayers.length,11);
  await request('/trade/sign-fa',{playerId:'fa_6'},400);
  const second=await request('/trade/sign-fa',{playerId:'fa_7',waivePlayerId:user+'_2'});
  assert.equal(second.waivedPlayer.teamId,null);
  assert.equal(second.waivedPlayer.lineupSlot,null);
  assert.equal(second.updatedRoster.starters.length,5);
  assert.equal(second.updatedRoster.allPlayers.length,11);
  for (const id of [8,9,10,11]) await request('/trade/sign-fa',{playerId:'fa_'+id});
  await request('/trade/sign-fa',{playerId:'fa_12'},400);
  assert.equal(roster(db,user).length,15);
});

function connect(matchId) {
  const ws=new WebSocket(base.replace('http:','ws:')+'/ws/match/'+matchId);
  const frames=[];
  const pending=new Set();
  ws.on('message',data=>{
    const event=JSON.parse(data);
    frames.push(event);
    for (const wake of pending) wake();
  });
  function wait(type,predicate=()=>true,from=0) {
    return new Promise((resolve,reject)=>{
      const alarm=setTimeout(()=>{
        pending.delete(wake);
        reject(new Error('等待 WebSocket 事件超时 '+type));
      },3500);
      function wake() {
        const event=frames.slice(from).find(f=>f.type===type && predicate(f.payload));
        if (event) {
          clearTimeout(alarm);
          pending.delete(wake);
          resolve(event.payload);
        }
      }
      pending.add(wake);
      wake();
    });
  }
  const send=message=>{
    const index=frames.length;
    ws.send(typeof message==='string'?message:JSON.stringify(message));
    return (type,predicate)=>wait(type,predicate,index);
  };
  return {ws,wait,send,frames};
}

test('live REST + 10 Hz WebSocket, coach commands, reconnection, final event and durable stats',async t=>{
  await request('/match/start',{speed:3},400);
  await request('/match/start',{awayTeamId:user},400);
  const start=await request('/match/start',{speed:1});
  const {matchId,initialSnapshot}=start;
  assert.equal(initialSnapshot.clock,MATCH_RULES.quarterSeconds);
  const live=connect(matchId);
  t.after(()=>live.ws.terminate());
  const first=await live.wait(evt.SNAPSHOT);
  assert.equal(first.players.length,10);
  assert.deepEqual([first.homeBench.length,first.awayBench.length],[5,5]);
  assert.deepEqual(first.score,{home:0,away:0});
  assert.equal(first.homeTeam.id,user);
  assert.equal(first.awayTeam.id,rival);
  assert.ok(first.players.every(p=>Math.abs(p.x)<=13.5 && Math.abs(p.z)<=7 && p.y>=0 && Number.isFinite(p.facing)));
  for (const key of ['x','y','z','fromX','fromZ','targetX','targetZ','arcHeight','progress']) {
    assert.ok(Number.isFinite(first.ball[key]));
  }
  const next=await live.wait(evt.SNAPSHOT,s=>s.clock<first.clock-0.15 && s.players[0].stamina<100);
  assert.ok(next.players.some((p,i)=>p.x!==first.players[i].x));
  assert.notDeepEqual(next.ball,first.ball);
  assert.ok(next.shotClock<first.shotClock);
  const invalid=live.send('{');
  await invalid(evt.CALLOUT,c=>c.category==='error');
  const tactics=live.send({type:cmd.SET_TACTICS,payload:{offensePlay:'five_out',defenseScheme:'switch_all',intensity:4}});
  const adjusted=await tactics(evt.SNAPSHOT,s=>s.activeTactics.home.intensity===4);
  assert.equal(adjusted.activeTactics.home.offensePlay,'five_out');
  await live.send({type:cmd.SET_VENUE_PLATE,data:{plateMode:'night'}})(evt.SNAPSHOT,s=>s.plateMode==='night');
  const outgoing=first.players[4],incoming=first.homeBench[4];
  const sub=live.send({type:cmd.SUBSTITUTE,outPlayerId:outgoing.id,inPlayerId:incoming.id});
  const replaced=await sub(evt.SNAPSHOT,s=>s.players.some(p=>p.id===incoming.id));
  assert.ok(replaced.homeBench.some(p=>p.id===outgoing.id));
  const skill=live.send({type:cmd.TRIGGER_SKILL});
  const cutin=await skill(evt.CUTIN);
  assert.equal(cutin.skillName,'电光第一步');
  assert.equal(cutin.jerseyNum,7);
  const paused=live.send({type:cmd.CALL_TIMEOUT});
  const dare=await paused(evt.DARE_OFFER);
  const huddle=await paused(evt.SNAPSHOT,s=>s.status==='timeout');
  assert.equal(huddle.timeouts.home,first.timeouts.home-1);
  assert.ok(huddle.players[0].stamina>next.players[0].stamina);
  assert.equal(huddle.speed,0);
  const accepted=await live.send({type:cmd.RESOLVE_DARE,dareId:dare.dareId,accept:true})(
    evt.SNAPSHOT,s=>s.activeDare?.accepted);
  assert.equal(accepted.clock,huddle.clock);
  const close=once(live.ws,'close');
  live.ws.close();
  await close;
  const reconnected=connect(matchId);
  t.after(()=>reconnected.ws.terminate());
  const same=await reconnected.wait(evt.SNAPSHOT);
  assert.equal(same.clock,huddle.clock);
  assert.equal(same.plateMode,'night');
  const resume=reconnected.send({type:cmd.SET_SPEED,data:{speed:4}});
  await resume(evt.SNAPSHOT,s=>s.status==='live' && s.clock<huddle.clock);
  const final=await reconnected.send({type:cmd.SIM_TO_END})(evt.FINAL);
  assert.equal(final.matchId,matchId);
  assert.equal(final.reportId,matchId);
  assert.ok(final.mvp.nameCn && final.mvp.pts>0);
  assert.ok(reconnected.frames.some(f=>f.type===evt.SHOT_EVENT));
  for (const n of Object.values(final.finalScore)) assert.ok(n>=40 && n<=215);
  assert.equal(final.winnerSide,final.finalScore.home>final.finalScore.away?'home':'away');
  const report=await request('/match/'+matchId+'/report');
  checkReport(report);
  assert.deepEqual(report,final.report);
  assert.equal(report.plateMode,'night');
  const game=api.matchManager.get(matchId);
  assert.equal(game.timer,null);
  assert.equal(game.simToEnd(),game.final);
  game.finish();
  const state=await request('/league/state');
  assert.equal(state.userTeam.wins+state.userTeam.losses,49);
  assert.equal(state.userTeam.wins,33+Number(final.winnerSide==='home'));
  assert.equal(state.nextGame.day,2);
  assert.equal(state.schedule.find(g=>g.matchId===matchId).status,'completed');
  assert.equal(state.recentMatches[0].matchId,matchId);
  assert.equal(state.news.length,7);
  await request('/match/start',{awayTeamId:rival},409);
  assert.equal(roster(db,user)[0].seasonStats.gp,49);
  const advanced=await request('/league/advance',{});
  assert.equal(advanced.recentMatches.length,5);
  assert.equal(advanced.userTeam.wins+advanced.userTeam.losses,49);
});

function game(seed,speed=1) {
  return new MatchEngine({db,homeTeam:team(db,user),awayTeam:team(db,rival),seed,speed});
}

test('fast-forward completes under 100 ms with the same game as 1x and 4x, including overtime',()=>{
  // This seed reaches the end of regulation in a tie.
  const seed=72;
  const fast=game(seed);
  const start=performance.now();
  const final=fast.simToEnd();
  const duration=performance.now()-start;
  assert.ok(duration<100,'Fast-forward took '+duration+' ms');
  assert.ok(fast.quarter>4);
  checkReport(final.report);
  const states=new Set();
  for (const speed of [1,4]) {
    const live=game(seed,speed);
    live.on(evt.SNAPSHOT,s=>{
      states.add(s.ball.state);
      if (s.ball.state==='shot') {
        assert.equal(Math.abs(s.ball.targetX),COURT_SIM.hoopOffsetFromCenter);
        assert.equal(s.ball.targetZ,0);
        assert.ok(s.ball.arcHeight>0 && s.ball.y>0);
      }
      for (const p of s.players) {
        assert.ok(Math.abs(p.x)<=13.5 && Math.abs(p.z)<=7 && p.y>=0 && p.energy<=100);
      }
    });
    for (let ticks=0;!live.completed && ticks<11000;ticks++) live.tick();
    assert.equal(live.status,'final');
    assert.deepEqual(live.score,fast.score);
    assert.deepEqual(live.shots,fast.shots);
    assert.deepEqual(live.quarterScores,fast.quarterScores);
    live.dispose();
  }
  assert.deepEqual([...states].sort(),['dribble','inbound','pass','rebound','shot']);
  fast.dispose();
});

test('timeout adds 16 stamina, holds the clock and can resume without another timeout',()=>{
  const g=game(9);
  const ace=g.lineups.home[0];
  ace.stamina=60;
  g.handleCommand({type:cmd.CALL_TIMEOUT});
  assert.equal(ace.stamina,76);
  const clock=g.clock;
  for (let i=0;i<20;i++) g.tick();
  assert.equal(g.clock,clock);
  assert.equal(g.timeouts.home,2);
  g.handleCommand({type:cmd.SET_SPEED,speed:2});
  g.tick();
  assert.equal(g.clock,clock-0.2);
  g.dispose();
});

test('sixth foul removes a defender, bonus free throws and shot-clock violations change possession',()=>{
  const g=game(2);
  const defender=g.play.defender;
  const ballHandler=g.play.passer;
  defender.pf=5;
  g.teamFouls.away=4;
  g.play.turnover=false;
  g.play.reach=true;
  g.release();
  assert.equal(defender.fouledOut,true);
  assert.ok(g.benches.away.includes(defender));
  assert.equal(g.lineups.away.length,5);
  assert.equal(ballHandler.fta,2);
  assert.equal(g.possession,'away');
  g.shotTicks=20;
  const handler=g.play.passer;
  g.advance();
  assert.equal(handler.tov,1);
  assert.equal(g.possession,'home');
  assert.equal(g.shotClock,24);
  g.play.rebounder=g.lineups.home[4];
  g.rebound();
  assert.equal(g.shotClock,14);
  assert.ok(g.timeline.some(p=>p.headline.includes('六犯')));
  g.dispose();
});

test('reset disposes an active match and invalidates the old socket',async()=>{
  const start=await request('/match/start',{speed:0});
  const g=api.matchManager.get(start.matchId);
  const spectator=connect(start.matchId);
  await spectator.wait(evt.SNAPSHOT);
  const closed=once(spectator.ws,'close');
  const fresh=await request('/league/reset',{});
  await closed;
  assert.equal(fresh.day,1);
  assert.equal(g.disposed,true);
  assert.equal(g.timer,null);
  assert.equal(api.matchManager.get(start.matchId),undefined);
});

test('the full season settles once, with consistent standings, report IDs and stat totals',()=>{
  let state;
  for (let i=1;i<=14;i++) {
    state=advanceDay(db);
    assert.equal(state.day,Math.min(i+1,14));
    assert.ok(state.teams.every(t=>t.wins+t.losses===48+i));
  }
  assert.equal(state.seasonCompleted,true);
  assert.equal(state.nextGame,null);
  assert.equal(state.schedule.filter(g=>g.status==='completed').length,56);
  assert.equal(new Set(state.schedule.map(g=>g.matchId)).size,56);
  for (const t of state.teams) {
    assert.equal(t.homeWins+t.awayWins,t.wins);
    assert.equal(t.homeLosses+t.awayLosses,t.losses);
  }
  for (const g of state.schedule) {
    const report=getMatchReport(db,g.matchId);
    assert.deepEqual([report.scoreboard.homeScore,report.scoreboard.awayScore],[g.homeScore,g.awayScore]);
    if ([g.homeTeamId,g.awayTeamId].includes(user)) checkReport(report);
  }
  assert.deepEqual(advanceDay(db).standings,state.standings);
  assert.equal(getMatchHistory(db).length,57);
});

test('day advance settles an active road game once and credits the correct home and away records',async()=>{
  const day2=await request('/league/advance',{});
  const road=day2.nextGame;
  assert.equal(road.awayTeamId,user);
  const initial=await request('/match/start',{speed:0});
  assert.equal(initial.initialSnapshot.homeTeam.id,user);
  assert.equal(initial.initialSnapshot.awayTeam.id,road.homeTeamId);
  const day3=await request('/league/advance',{});
  const played=day3.schedule.find(g=>g.id===road.id);
  assert.equal(played.matchId,initial.matchId);
  assert.equal(day3.userTeam.wins+day3.userTeam.losses,50);
  assert.equal(day3.userTeam.homeWins,day2.userTeam.homeWins);
  assert.equal(day3.userTeam.homeLosses,day2.userTeam.homeLosses);
  assert.equal(day3.userTeam.awayWins-day2.userTeam.awayWins,Number(played.awayScore>played.homeScore));
  const report=getMatchReport(db,initial.matchId);
  assert.equal(played.awayScore,report.scoreboard.homeScore);
  assert.equal(played.homeScore,report.scoreboard.awayScore);
  assert.equal(getMatchHistory(db).length,9);
});

test('the cap-space route allows larger FA contracts after waiving a high salary',async()=>{
  const signed=await request('/trade/sign-fa',{playerId:'fa_1',waivePlayerId:user+'_1'});
  assert.equal(signed.updatedRoster.salarySummary.payroll,138.5);
  assert.equal(signed.waivedPlayer.teamId,null);
  assert.equal(signed.signedPlayer.isStarter,false);
  assert.equal(signed.updatedRoster.starters.length,5);
});

test('late write failures roll back the entire transaction for a trade and a season game',async()=>{
  const {executeTrade}=await import('../src/engine/tradeEngine.js');
  const before=getTradeMarket(db);
  const proposal={...swap(rival,6,8),sendPickIds:[user+'_2027_r1']};
  assert.equal(evaluateTrade(db,proposal).aiAccepted,true);
  db.exec("CREATE TEMP TRIGGER refuse_news BEFORE INSERT ON news BEGIN SELECT RAISE(ABORT, 'test rollback'); END");
  try {
    assert.throws(()=>executeTrade(db,proposal),/test rollback/);
    assert.deepEqual(getTradeMarket(db),before);
    assert.throws(()=>advanceDay(db),/test rollback/);
    assert.deepEqual(getTradeMarket(db),before);
    assert.equal(getMatchHistory(db).length,1);
    assert.ok(getLeagueState(db).schedule.every(g=>g.status==='scheduled'));
    assert.equal(db.isTransaction,false);
  } finally { db.exec('DROP TRIGGER refuse_news'); }
});

test('the fourth quarter offers a challenge, resolves a scoring run, and AI calls timeout',()=>{
  const g=game(11);
  g.quarter=4;
  g.quarterScores={home:[0,0,0,0],away:[0,0,0,0]};
  g.checkDare();
  const dare=g.activeDare;
  assert.equal(dare.durationSec,25);
  g.handleCommand({type:cmd.RESOLVE_DARE,payload:{dareId:dare.dareId,accept:true}});
  const star=g.lineups.home[0];
  g.points(star,3);
  g.points(star,3);
  g.checkDare();
  assert.equal(g.activeDare,null);
  assert.ok(g.timeline.some(e=>e.category==='dare'));
  g.points(star,2);
  g.nextPossession('away',{inbound:true});
  assert.equal(g.status,'timeout');
  assert.equal(g.timeouts.away,2);
  for (let i=0;i<20;i++) g.tick();
  assert.equal(g.status,'live');
  g.dispose();
});

test('inclusive salary limits, legal lowball rejection and directly executable GM counters',()=>{
  const offer=swap(rival,6,7);
  const declined=evaluateTrade(db,offer);
  assert.equal(declined.legal,true);
  assert.ok(declined.aiScore<55 && !declined.aiAccepted && declined.counterOffer);
  assert.equal(evaluateTrade(db,declined.counterOffer).aiAccepted,true);
  const salary=db.prepare('UPDATE players SET salary=? WHERE id=?');
  // Exactly 125% of $6.80M plus the $0.25M buffer is legal.
  salary.run(8.75,rival+'_7');
  assert.equal(evaluateTrade(db,offer).legal,true);
  salary.run(8.76,rival+'_7');
  assert.match(evaluateTrade(db,offer).capErrors[0],/125%/);
  // The standard formula would permit this salary, but $178.00M switches
  // the acquiring club to dollar-for-dollar matching at the boundary.
  salary.run(8,rival+'_7');
  salary.run(52.8,user+'_1');
  const apron=evaluateTrade(db,offer);
  assert.equal(apron.userPayrollBefore,176.8);
  assert.equal(apron.userPayrollAfter,178);
  assert.ok(apron.capErrors.some(e=>e.includes('FIRST_APRON')));
  salary.run(16.75,user+'_1');
  salary.run(10.05,rival+'_7');
  const cap=evaluateTrade(db,offer);
  assert.equal(cap.userPayrollAfter,144);
  salary.run(12.75,user+'_1');
  const within=evaluateTrade(db,offer);
  assert.equal(within.userPayrollAfter,140);
  assert.equal(within.legal,true);
});
