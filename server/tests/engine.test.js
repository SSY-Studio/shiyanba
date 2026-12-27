import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync,rmSync,rmdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import WebSocket from 'ws';
import { COURT_SIM, CBA_RULES, MATCH_RULES, PHYSICS_SIM, PLAYER_ACTIONS, PLAY_PHASES,
  CONTACT_KINDS, SHIYAN_24, POSITIONS, getShiyanPlayer, ULTIMATE_RULES, ULTIMATE_SKILLS, PLAYER_VISUAL_PROFILES,
  getUltimateForPlayer, getVisualProfileForPlayer } from '../../shared/basketball-constants.js';
import { computeUltimateOkRate, evaluateAutoUltimate } from '../src/engine/ultimates.js';
import { initPlayerBody, resolveCollisions, steerPlayer, triggerKnockdown } from '../src/engine/physics.js';
import { computePlayerRating } from '../src/engine/report.js';
import { deflateRawSync } from 'node:zlib';
import { API_ENDPOINTS, WS_CLIENT_COMMANDS as cmd,WS_SERVER_EVENTS as evt } from '../../shared/protocol.js';
import { applySnapshotDelta } from '../../shared/snapshotDelta.js';
import { createCourtBossServer } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { team,roster } from '../src/db/store.js';
import { getLeagueState,resetLeague,getMatchHistory,getMatchReport,getRosterPayload,advanceDay }
  from '../src/engine/seasonEngine.js';
import { computeSpacingGravity,evaluateTacticalMatchup,getFatigueMultiplier,getFoulTroubleMultiplier,
  projectMatchupWinPct } from '../src/engine/tacticsMath.js';
import { getTradeMarket,evaluateTrade } from '../src/engine/tradeEngine.js';
import { MatchEngine, MatchManager, seededRandom } from '../src/engine/matchEngine.js';
import { FT_PREP_TICKS, FT_FLIGHT_TICKS, FT_RESULT_TICKS, FT_REBOUND_TICKS, updateBall } from '../src/engine/court.js';
import { ClassicDraftEngine } from '../src/engine/classicDraftEngine.js';

// Scope the process temp directory to server/tests/ even on Windows. Restore the
// environment as soon as the per-run temporary directory has been allocated.
function isolatedDir() {
  const vars=['TMPDIR','TMP','TEMP'];
  const old=vars.map(k=>process.env[k]);
  try {
    for (const k of vars) process.env[k]=import.meta.dirname;
    return mkdtempSync(path.join(os.tmpdir(),'court-boss-test-'));
  } finally {
    vars.forEach((k,i)=>{ if (old[i]===undefined) delete process.env[k]; else process.env[k]=old[i]; });
  }
}
const dir=isolatedDir();
const dbPath=path.join(dir,'league.sqlite');
const user='crimson_flame', rival='lingnan_knights';
let api, db, base;
let now = 1000000, roll = 0;
const classicOptions = { now: () => now, random: () => roll };
before(async()=>{
  api=createCourtBossServer({dbPath, classicOptions});
  db=api.db;
  // Synchronous season simulations can outlast the default idle HTTP connection timeout.
  api.server.keepAliveTimeout=60000;
  api.server.listen(0,'127.0.0.1');
  await once(api.server,'listening');
  base=`http://127.0.0.1:${api.server.address().port}`;
});
beforeEach(() => {
  resetLeague(db, api.matchManager);
  roll = 0;
});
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
  assert.ok(mvp.id && mvp.pts>0 && mvp.banner==='/assets/mvp-banner.webp' && mvp.rtg>=4.5 && mvp.rtg<=9.9 && coachNotes.length);
  assert.ok(shots.length>=24 && timeline.length>=20);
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

test('SQLite seed is durable and contains canonical card art, benches, payrolls and G48',()=>{
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
  const market=getTradeMarket(db);
  assert.deepEqual([market.userTeam,...market.otherTeams].map(t=>t.payroll),[160,166,155,182,132,112,146,106]);
  for (const t of [market.userTeam,...market.otherTeams]) {
    assert.equal(t.roster.length,10);
    assert.equal(t.roster.filter(p=>p.isStarter).length,5);
    assert.equal(t.picks.length,4);
    assert.ok(t.picks.every(p=>p.ownerTeamId===p.originalTeamId));
    assert.ok(t.roster.every(p=>p.art===(getShiyanPlayer(p.id)?.art ?? null)));
  }
  assert.equal(market.freeAgents.length,12);
  assert.equal(market.draftPicks.length,32);
  assert.equal(new Set(market.freeAgents.filter(p=>p.salary<=6.5).map(p=>p.pos)).size,5);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM players WHERE team_id IS NOT NULL').get().n,80);
  const {starters,bench,team:t}=getRosterPayload(db);
  assert.deepEqual([t.nameCn,t.nameEn,t.shortCn,t.abbr,t.coachCn,t.coachEn,t.wins,t.losses,t.streak],
    ['实验赤焰飓风','CRIMSON FLAME','赤焰','FLM','林战','LIN ZHAN',33,15,3]);
  assert.deepEqual(starters.map(p => [p.id, p.nameCn, p.jersey, p.pos, p.ovr, p.lineupSlot]), [
    ['s03', '单曦', 8, 'PG', 89, 0], ['s02', '范潇宁', 9, 'SG', 84, 1],
    ['s12', '杜彦霏', 14, 'SF', 85, 2], ['s06', '杨添淇', 6, 'PF', 86, 3], ['s09', '马博', 1, 'C', 87, 4],
  ]);
  assert.ok(starters.every(p => p.isStarter && p.teamId === user && p.art === p.ultArt));
  assert.deepEqual(bench.map(p => [p.id, p.ovr, p.salary, p.art]), [
    [user+'_b1',74,3.6,null], [user+'_b2',76,4.8,null], [user+'_b3',73,3.2,null],
    [user+'_b4',72,2.4,null], [user+'_b5',75,4,null],
  ]);
  for (const p of bench) assert.equal(p.ultId, 'ult_role_' + p.pos.toLowerCase());
  assert.equal(db.prepare("SELECT value FROM league_meta WHERE key='seeded_version'").get().value, '2');
  assert.equal(getMatchHistory(db).length,1);
  const report=getMatchReport(db,'match_g48_seed');
  checkReport(report);
  assert.deepEqual([report.scoreboard.homeScore,report.scoreboard.awayScore,report.mvp.nameCn,
    report.mvp.art,report.mvp.bannerArt],[108,101,'单曦','/assets/cards/s03.webp','/assets/mvp-banner.webp']);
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

const swap = (partner, a, b) => ({
  partnerTeamId: partner, sendPlayerIds: [roster(db, user)[a-1].id], receivePlayerIds: [roster(db, partner)[b-1].id],
});

test('salary matching, apron, roster limits and ownership apply to both teams',async()=>{
  const market=await request('/trade/market');
  assert.deepEqual(market.cbaRules,CBA_RULES);
  const accepted=await request('/trade/evaluate',swap(rival,2,2));
  assert.ok(accepted.legal && accepted.aiAccepted && accepted.aiScore>=55);
  const illegal=evaluateTrade(db,swap(rival,9,10));
  assert.ok(!illegal.legal && illegal.capErrors.some(e=>e.includes('125%')));
  const apron=evaluateTrade(db,swap('iron_dukes',1,1));
  assert.equal(apron.partnerPayrollBefore,182);
  assert.ok(!apron.legal && apron.capErrors.some(e=>e.includes('FIRST_APRON')));
  assert.equal(evaluateTrade(db,swap('iron_dukes',1,3)).legal,true);
  for (const n of [3,6]) {
    const e=evaluateTrade(db,{partnerTeamId:rival,sendPlayerIds:market.userTeam.roster.slice(0,n).map(p=>p.id)});
    assert.equal(e.capErrors.filter(m=>m.includes('ROSTER_BOUNDS')).length,n===6?2:1);
  }
  for (const bad of [{sendPlayerIds:['fa_2']},{sendPlayerIds:['s09','s09']},
    {sendPickIds:[rival+'_2027_r1']},{receivePlayerIds:['s03']},{receivePickIds:['missing']}]) {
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
  const proposal={...swap(rival,2,2),sendPickIds:[user+'_2027_r1'],receivePickIds:[rival+'_2028_r2']};
  const result=await request('/trade/execute',proposal);
  assert.equal(result.success,true);
  assert.ok(result.updatedRoster.allPlayers.some(p=>p.id==='s07'));
  for (const id of [user,rival]) {
    const ps=roster(db,id);
    assert.equal(ps.filter(p=>p.isStarter).length,5);
    assert.deepEqual(ps.map(p=>p.lineupSlot),[0,1,2,3,4,5,6,7,8,9]);
  }
  const read=db.prepare('SELECT owner_team_id t FROM draft_picks WHERE id=?');
  assert.equal(read.get(proposal.sendPickIds[0]).t,rival);
  assert.equal(read.get(proposal.receivePickIds[0]).t,user);
  assert.equal(roster(db,rival).find(p=>p.id==='s02').teamId,rival);
  assert.equal(getLeagueState(db).news[0].id,result.newsItem.id);
  await request('/trade/execute',proposal,400);
  assert.equal(getLeagueState(db).news.length,7);
});

test('FA exception allows $6.5M, rejects over-cap deals and preserves waived lineup on failure',async()=>{
  const high=await request('/trade/sign-fa',{playerId:'fa_1',waivePlayerId:user+'_b4'},400);
  assert.match(high.error,/6\.5M/);
  assert.equal(roster(db,user).length,10);
  await request('/trade/sign-fa',{playerId:'fa_6',waivePlayerId:rival+'_9'},400);
  const success=await request('/trade/sign-fa',{playerId:'fa_6'});
  assert.equal(success.signedPlayer.teamId,user);
  assert.equal(success.signedPlayer.isStarter,false);
  assert.equal(success.updatedRoster.allPlayers.length,11);
  await request('/trade/sign-fa',{playerId:'fa_6'},400);
  const second=await request('/trade/sign-fa',{playerId:'fa_7',waivePlayerId:'s02'});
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

test('only the sender sees the control acknowledgement, including unchanged and rejected commands', async t => {
  const { matchId } = await request('/match/start', { speed: 1 });
  const game = api.matchManager.get(matchId);
  clearInterval(game.timer);
  const coach = connect(matchId + '?compact=1');
  const observer = connect(matchId + '?compact=1');
  t.after(() => {
    coach.ws.terminate();
    observer.ws.terminate();
  });
  await Promise.all([coach.wait(evt.SNAPSHOT), observer.wait(evt.SNAPSHOT)]);
  await coach.send({ type: cmd.SET_SPEED, speed: 1, controlId: 1 })(evt.DELTA);
  const rejected = coach.send({ type: cmd.SET_SPEED, speed: 3, controlId: 2 });
  await rejected(evt.CALLOUT, event => event.id === 'command_error');
  await rejected(evt.DELTA);
  assert.equal(game.speed, 1);
  await coach.send({ type: cmd.SET_TACTICS, intensity: 5, controlId: 3 })(evt.DELTA);
  await observer.wait(evt.DELTA);
  assert.deepEqual(coach.frames.filter(f => f.type === evt.DELTA).map(f => f.controlId), [1, 2, 3]);
  assert.ok(observer.frames.every(f => !Object.hasOwn(f, 'controlId')));
  assert.equal(game.activeTactics.home.intensity, 5);
});

test('compact sockets reconstruct the live state and rebase on substitution, reconnect and final', async t => {
  const { matchId } = await request('/match/start', { speed: 1 });
  const game = api.matchManager.get(matchId);
  clearInterval(game.timer);
  const live = connect(matchId + '?compact=1');
  t.after(() => live.ws.terminate());
  const snapshot = () => JSON.parse(JSON.stringify(game.snapshot()));
  const first = await live.wait(evt.SNAPSHOT);
  let state = first;
  for (let n = 0; n < 8; n++) {
    const start = live.frames.length;
    game.tick();
    const delta = await live.wait(evt.DELTA, () => true, start);
    const previous = state;
    const prior = JSON.stringify(previous);
    state = applySnapshotDelta(state, delta);
    assert.equal(state.physicsTick, previous.physicsTick + 1);
    assert.equal(JSON.stringify(previous), prior);
    assert.deepEqual(state, snapshot());
    assert.ok(JSON.stringify(delta).length < prior.length / 2);
  }
  assert.ok(first.clock > state.clock);
  const incoming = first.homeBench[0].id;
  const sub = live.send({ type: cmd.SUBSTITUTE, outPlayerId: first.players[0].id, inPlayerId: incoming });
  const afterSub = await sub(evt.SNAPSHOT);
  assert.equal(afterSub.physicsTick, state.physicsTick);
  assert.deepEqual(afterSub, snapshot());
  const rejoined = connect(matchId + '?compact=1');
  t.after(() => rejoined.ws.terminate());
  assert.deepEqual(await rejoined.wait(evt.SNAPSHOT), snapshot());
  game.simToEnd();
  for (const client of [live, rejoined]) {
    assert.deepEqual(await client.wait(evt.SNAPSHOT, s => s.status === 'final'), snapshot());
    assert.deepEqual((await client.wait(evt.FINAL)).score, game.score);
  }
});

test('live REST + 15 Hz WebSocket, coach commands, reconnection, final event and durable stats',async t=>{
  await request('/match/start',{speed:3},400);
  await request('/match/start',{awayTeamId:user},400);
  const start=await request('/match/start',{speed:1});
  const {matchId,initialSnapshot}=start;
  // Use repeatable rolls for score bounds in the short game while exercising the real socket and timer.
  const game=api.matchManager.get(matchId);
  game.rand=seededRandom(1);
  game.ultRand=seededRandom(1 ^ 0x9e3779b9);
  assert.equal(initialSnapshot.clock,MATCH_RULES.quarterSeconds);
  const live=connect(matchId);
  t.after(()=>live.ws.terminate());
  const first=await live.wait(evt.SNAPSHOT);
  assert.match(live.ws.extensions,/permessage-deflate/);
  assert.ok(first.playContext.stepLabel && Array.isArray(first.contacts));
  checkAnalytics(first.liveAnalytics);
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
  assert.equal(cutin.skillName,'引力黑洞三分');
  assert.equal(cutin.jerseyNum,8);
  const ultimate=await skill(evt.ULTIMATE);
  assert.equal(ultimate.source,'coach_awaken');
  assert.equal(ultimate.playerId,cutin.playerId);
  const cinema=await skill(evt.SNAPSHOT,s=>s.activeUltimate?.ultEventId===ultimate.ultEventId);
  assert.deepEqual(cinema.activeUltimate,ultimate);
  const paused=live.send({type:cmd.CALL_TIMEOUT});
  const dare=await paused(evt.DARE_OFFER);
  const huddle=await paused(evt.SNAPSHOT,s=>s.status==='timeout');
  assert.equal(huddle.activeUltimate,null);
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
  assert.ok(reconnected.frames.some(f=>f.type===evt.CONTACT_EVENT));
  for (const n of Object.values(final.finalScore)) assert.ok(n>=12 && n<=160);
  assert.equal(final.winnerSide,final.finalScore.home>final.finalScore.away?'home':'away');
  const report=await request('/match/'+matchId+'/report');
  checkReport(report);
  assert.deepEqual(report,final.report);
  assert.equal(report.plateMode,'night');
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

// Both playback and payload tests need a naturally tied fourth quarter.
const overtimeSeed=54;
const FT_RIM_TICK=FT_PREP_TICKS+FT_FLIGHT_TICKS;
const FT_ATTEMPT_TICKS=FT_RIM_TICK+FT_RESULT_TICKS;

test('four 45-second live periods preserve 15 Hz movement, stop for free throws and sample every ten game seconds', () => {
  assert.deepEqual([MATCH_RULES.clockTimeScale, PHYSICS_SIM.tickHz], [4, 15]);
  const g = game(1), live = [0, 0, 0, 0], starts = [], horns = [];
  let dead = 0;
  g.on(evt.CALLOUT, e => {
    if (e.category === 'period') horns.push(g.clock);
  });
  while (!g.completed) {
    const { quarter, elapsed, remaining, physicsTick, play } = g;
    const freeThrow = Boolean(play.freeThrow || play.pendingFreeThrow);
    if (!live[quarter - 1]) starts.push(g.clock);
    const runner = g.lineups.home[0], x = runner.x, z = runner.z;
    g.advance();
    assert.equal(g.physicsTick, physicsTick + 1);
    if (physicsTick === 0) {
      assert.ok(Math.hypot(runner.vx, runner.vz) > 0);
      assert.ok(Math.abs(runner.x - x - runner.vx / 15) < 1e-9);
      assert.ok(Math.abs(runner.z - z - runner.vz / 15) < 1e-9);
    }
    if (freeThrow) {
      dead++;
      assert.equal(g.remaining, remaining);
      assert.equal(g.elapsed, elapsed);
    } else if (remaining > 0) {
      live[quarter - 1]++;
      assert.equal(g.elapsed - elapsed, 4);
      if (g.quarter === quarter) assert.equal(g.remaining, remaining - 4);
    } else assert.equal(g.elapsed, elapsed);
  }
  assert.ok(dead >= FT_RIM_TICK);
  assert.deepEqual(starts, [180, 180, 180, 180]);
  assert.deepEqual(horns, [0, 0, 0, 0]);
  assert.deepEqual(live, [675, 675, 675, 675]);
  const ticks = live.reduce((a, b) => a + b, 0);
  assert.deepEqual([ticks, ticks / PHYSICS_SIM.tickHz, g.elapsed], [2700, 180, 10800]);
  assert.deepEqual(g.momentumSeries.map(p => p.tSec), Array.from({ length: 72 }, (_, i) => 10 * (i + 1)));
  for (const side of ['home', 'away']) {
    const minutes = g.players[side].reduce((total, p) => total + p.min, 0);
    assert.ok(Math.abs(minutes - 5 * 48) < 1e-8);
  }
  console.log('Regulation live ticks by quarter', live, 'total', ticks, 'seconds', ticks / PHYSICS_SIM.tickHz);
  g.dispose();
});

test('short possessions schedule valid passes and release before the horn, including a partial final step', () => {
  const g = game(5);
  for (const remaining of [96, 92, 44, 9, 5, 3]) {
    g.remaining = remaining;
    g.begin('home');
    const realRemaining = Math.max(2, Math.ceil(remaining / 4));
    assert.equal(g.play.quick, realRemaining < 24);
    assert.equal(g.play.releaseAt, realRemaining - 1);
    assert.ok(g.play.passes.every(p => p.start >= 0 && p.end <= g.play.releaseAt));
  }
  g.remaining = 9;
  g.begin('home');
  advanceTicks(g, 2);
  assert.ok(g.play.released);
  assert.deepEqual([g.remaining, g.elapsed], [1, 8]);
  g.advance();
  assert.deepEqual([g.remaining, g.elapsed, g.quarter], [0, 9, 1]);
  g.dispose();
});

test('fast-forward completes under 100 ms with the same game as 1x, 2x and 4x, including overtime',()=>{
  const seed=overtimeSeed;
  const fast=game(seed);
  const frames=[];
  fast.on(evt.SNAPSHOT,s=>frames.push(s));
  const start=performance.now();
  const final=fast.simToEnd();
  const duration=performance.now()-start;
  assert.ok(duration<100,'Fast-forward took '+duration+' ms');
  console.log('simToEnd including overtime took', duration.toFixed(2), 'ms');
  assert.equal(frames.length,1);
  assert.equal(frames[0].status,'final');
  assert.deepEqual(frames[0].liveAnalytics,final.report.liveAnalytics);
  assert.equal(fast.quarter,5);
  assert.equal(fast.elapsed,10800+900);
  assert.equal((fast.elapsed-10800)/MATCH_RULES.clockTimeScale,225);
  const throughFour=side=>fast.quarterScores[side].slice(0,4).reduce((sum,pts)=>sum+pts,0);
  assert.equal(throughFour('home'),throughFour('away'));
  checkReport(final.report);
  const states=new Set();
  for (const speed of [1,2,4]) {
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
    for (let ticks=0;!live.completed && ticks<16500;ticks++) live.tick();
    assert.equal(live.status,'final');
    assert.deepEqual(live.score,fast.score);
    assert.deepEqual(live.shots,fast.shots);
    assert.deepEqual(live.ultHistory,fast.ultHistory);
    assert.deepEqual(live.quarterScores,fast.quarterScores);
    assert.deepEqual(live.final.report.liveAnalytics,final.report.liveAnalytics);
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
  assert.equal(g.clock,Math.round((clock-2*MATCH_RULES.clockTimeScale/15)*10)/10);
  g.dispose();
});

test('coach resume restores the last live speed after a timeout or a speed-zero pause', () => {
  const g = game(8, 2);
  assert.deepEqual([g.matchMode, g.isOnline, g.allowSpeedControl, g.onlineMeta], ['career', false, true, null]);
  for (const speed of [2, 4, 1]) {
    g.handleCommand({ type: cmd.SET_SPEED, speed });
    g.handleCommand({ type: cmd.SET_SPEED, speed: 0 });
    assert.deepEqual([g.speed, g.lastLiveSpeed], [0, speed]);
    g.handleCommand({ type: cmd.RESUME_MATCH });
    assert.deepEqual([g.status, g.speed, g.pauseTicks], ['live', speed, 0]);
    g.handleCommand({ type: cmd.CALL_TIMEOUT });
    assert.deepEqual([g.status, g.speed, g.lastLiveSpeed], ['timeout', 0, speed]);
    g.handleCommand({ type: cmd.RESUME_MATCH });
    assert.deepEqual([g.status, g.speed, g.pauseTicks], ['live', speed, 0]);
  }
  g.dispose();
});

function draftedTeams() {
  return { homeTeam: team(db, user), awayTeam: team(db, rival), homePlayers: roster(db, user), awayPlayers: roster(db, rival) };
}

test('both PvP coaches control only their own lineup, tactics, awakening and timeout, and can dismiss cinema', () => {
  const g = new MatchEngine({ ...draftedTeams(), isOnline: true, speed: 4, seed: 7 });
  assert.deepEqual([g.day, g.gameLabel, g.speed, g.lastLiveSpeed], [0, 'ONLINE', 1, 1]);
  for (const side of ['home', 'away']) {
    const other = side === 'home' ? 'away' : 'home';
    const tactics = { ...g.activeTactics[other] };
    const plan = side === 'home' ? { offensePlay: 'five_out', defenseScheme: 'switch_all', intensity: 4 }
      : { offensePlay: 'iso_clutch', defenseScheme: 'box_one', intensity: 2 };
    g.handleCommand({ type: cmd.SET_TACTICS, ...plan }, side);
    assert.deepEqual(g.activeTactics[side], plan);
    assert.deepEqual(g.activeTactics[other], tactics);
    assert.equal(g.timeline.at(-1).side, side);
    const plateMode = side === 'home' ? 'night' : 'dusk';
    g.handleCommand({ type: cmd.SET_VENUE_PLATE, plateMode }, side);
    assert.equal(g.snapshot().plateMode, plateMode);
    const out = g.lineups[side][4], into = g.benches[side][4];
    const swap = { type: cmd.SUBSTITUTE, outPlayerId: out.id, inPlayerId: into.id };
    assert.throws(() => g.handleCommand(swap, other), /换人无效/);
    g.handleCommand(swap, side);
    assert.equal(g.lineups[side][4], into);
    assert.equal(g.benches[side][4], out);
    g.begin(side);
    const hero = g.lineups[side][0];
    const skill = { type: cmd.TRIGGER_SKILL, playerId: hero.id };
    assert.throws(() => g.handleCommand(skill, other), /至少 60 点能量/);
    g.ultRand = () => 0;
    g.handleCommand(skill, side);
    assert.equal(g.activeUltimate.side, side);
    assert.equal(g.activeUltimate.playerId, hero.id);
    assert.equal(g.ultPauseTicks, 48);
    g.handleCommand({ type: cmd.ULTIMATE_DONE, ultEventId: 'stale' }, other);
    assert.equal(g.ultPauseTicks, 48);
    g.handleCommand({ type: cmd.ULTIMATE_DONE, ultEventId: g.activeUltimate.ultEventId }, other);
    assert.deepEqual([g.ultPauseTicks, g.activeUltimate], [0, null]);
    const timeouts = { ...g.timeouts };
    g.handleCommand({ type: cmd.CALL_TIMEOUT }, side);
    assert.deepEqual(g.timeouts, { ...timeouts, [side]: timeouts[side] - 1 });
    assert.deepEqual([g.status, g.speed, g.activeDare], ['timeout', 0, null]);
    g.handleCommand({ type: cmd.RESUME_MATCH }, side);
    assert.deepEqual([g.status, g.speed, g.pauseTicks], ['live', 1, 0]);
  }
  const away = g.lineups.away[2];
  away.stamina = 50;
  away.pf = 4;
  g.run = 10;
  g.nextPossession('away');
  assert.equal(g.lineups.away[2], away);
  assert.deepEqual([g.status, g.timeouts.away], ['live', 2]);
  const calls = structuredClone(g.activeTactics);
  g.endPeriod();
  assert.deepEqual(g.activeTactics, calls);
  g.quarter = 4;
  g.checkDare();
  assert.equal(g.activeDare, null);
  g.dispose();
});

test('online speed lock, final callback and unrefed TTL cleanup leave career and live matches intact', async t => {
  const manager = new MatchManager(db, { completedTtlMs: 20 });
  t.after(() => manager.dispose());
  assert.equal(api.matchManager.completedTtlMs, 600000);
  const before = getMatchHistory(db);
  const room = {}, onlineMeta = { roomId: 'room_test', counted: true }, order = [];
  let completed;
  const g = manager.startOnlineMatch({ room, ...draftedTeams(), onlineMeta,
    onComplete: final => { order.push('callback'); completed = final; } });
  g.once(evt.FINAL, () => order.push('final'));
  assert.equal(room.matchId, g.matchId);
  assert.equal(manager.get(room.matchId), g);
  const s = g.snapshot();
  assert.deepEqual([s.isOnline, s.allowSpeedControl, s.matchMode, s.onlineMeta], [true, false, 'online_pvp', onlineMeta]);
  assert.notEqual(g.onlineMeta, onlineMeta);
  assert.notEqual(s.onlineMeta, g.onlineMeta);
  for (const side of ['home', 'away']) {
    for (const speed of [0, 2, 4]) {
      assert.throws(() => g.handleCommand({ type: cmd.SET_SPEED, speed }, side), /联机模式不支持倍速或跳过比赛/);
    }
    assert.throws(() => g.handleCommand({ type: cmd.SIM_TO_END }, side), /联机模式不支持倍速或跳过比赛/);
    g.handleCommand({ type: cmd.CALL_TIMEOUT }, side);
    assert.deepEqual([g.status, g.speed, g.activeDare], ['timeout', 0, null]);
    g.handleCommand(side === 'away' ? { type: cmd.SET_SPEED, speed: 1 } : { type: cmd.RESUME_MATCH }, side);
    assert.deepEqual([g.status, g.speed, g.pauseTicks], ['live', 1, 0]);
  }
  assert.equal(manager.cleanupTimers.size, 0);
  const final = g.simToEnd();
  assert.equal(g.finish(), final);
  assert.equal(completed, final);
  assert.deepEqual(order, ['final', 'callback']);
  const r = final.report;
  assert.deepEqual([r.isClassic, r.isOnline, r.matchMode, r.onlineMeta], [true, true, 'online_pvp', onlineMeta]);
  assert.notEqual(r.onlineMeta, g.onlineMeta);
  assert.deepEqual(r.ultimates, g.ultHistory);
  assert.notEqual(r.ultimates, g.ultHistory);
  assert.deepEqual(getMatchHistory(db), before);
  assert.equal(manager.get(g.matchId), g);
  assert.equal(manager.cleanupTimers.get(g.matchId).hasRef(), false);
  const live = manager.startClassicMatch({ room: {}, ...draftedTeams() });
  assert.deepEqual([live.isOnline, live.allowSpeedControl, live.matchMode], [false, true, 'ai_classic']);
  await new Promise(resolve => setTimeout(resolve, 45));
  assert.equal(manager.get(g.matchId), undefined);
  assert.equal(g.disposed, true);
  assert.equal(manager.cleanupTimers.size, 0);
  assert.equal(manager.get(live.matchId), live);
  live.simToEnd();
  assert.ok(manager.cleanupTimers.has(live.matchId));
  manager.remove(live.matchId);
  assert.equal(manager.cleanupTimers.size, 0);
  const friendly = manager.startClassic({ room: {}, ...draftedTeams(), isOnline: true, matchMode: 'online_friendly' });
  assert.deepEqual([friendly.gameLabel, friendly.allowSpeedControl], ['FRIENDLY', false]);
  friendly.run = 8;
  friendly.nextPossession('away');
  assert.deepEqual([friendly.status, friendly.timeouts.away, friendly.activeDare], ['timeout', 2, null]);
  const career = manager.start({ speed: 0 });
  career.simToEnd();
  assert.ok(manager.cleanupTimers.has(career.matchId));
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
  assert.equal(ballHandler.fta,0);
  assert.equal(g.snapshot().playContext.foulCall.kind,'bonus_foul');
  verifyFreeThrow(g,ballHandler,1,2);
  const random=g.rand;
  g.rand=()=>0;
  advanceTicks(g,2*FT_ATTEMPT_TICKS);
  g.rand=random;
  assert.deepEqual([ballHandler.fta,ballHandler.ftm],[2,2]);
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
  const signed=await request('/trade/sign-fa',{playerId:'fa_1',waivePlayerId:'s03'});
  assert.equal(signed.updatedRoster.salarySummary.payroll,138.5);
  assert.equal(signed.waivedPlayer.teamId,null);
  assert.equal(signed.signedPlayer.isStarter,false);
  assert.equal(signed.updatedRoster.starters.length,5);
});

test('late write failures roll back the entire transaction for a trade and a season game',async()=>{
  const {executeTrade}=await import('../src/engine/tradeEngine.js');
  const before=getTradeMarket(db);
  const proposal={...swap(rival,2,2),sendPickIds:[user+'_2027_r1']};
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
  assert.match(dare.rewardText, /能量 \+9$/);
  g.handleCommand({type:cmd.RESOLVE_DARE,payload:{dareId:dare.dareId,accept:true}});
  const star=g.lineups.home[0];
  star.energy=0;
  g.points(star,3);
  g.points(star,3);
  g.checkDare();
  assert.equal(star.energy,30.6);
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
  const declined=evaluateTrade(db,swap(rival,2,3));
  assert.equal(declined.legal,true);
  assert.ok(declined.aiScore<55 && !declined.aiAccepted && declined.counterOffer);
  assert.equal(evaluateTrade(db,declined.counterOffer).aiAccepted,true);
  const salary=db.prepare('UPDATE players SET salary=? WHERE id=?');
  const offer=swap(rival,6,7);
  // Isolate the boundary fixture from academy salaries while retaining the $160M payroll.
  salary.run(6.8,user+'_b1');
  salary.run(20.8,'s02');
  // Exactly 125% of $6.80M plus the $0.25M buffer is legal.
  salary.run(8.75,rival+'_7');
  assert.equal(evaluateTrade(db,offer).legal,true);
  salary.run(8.76,rival+'_7');
  assert.match(evaluateTrade(db,offer).capErrors[0],/125%/);
  // The standard formula would permit this salary, but $178.00M switches
  // the acquiring club to dollar-for-dollar matching at the boundary.
  salary.run(8,rival+'_7');
  salary.run(52.8,'s03');
  const apron=evaluateTrade(db,offer);
  assert.equal(apron.userPayrollBefore,176.8);
  assert.equal(apron.userPayrollAfter,178);
  assert.ok(apron.capErrors.some(e=>e.includes('FIRST_APRON')));
  salary.run(16.75,'s03');
  salary.run(10.05,rival+'_7');
  const cap=evaluateTrade(db,offer);
  assert.equal(cap.userPayrollAfter,144);
  salary.run(12.75,'s03');
  const within=evaluateTrade(db,offer);
  assert.equal(within.userPayrollAfter,140);
  assert.equal(within.legal,true);
});

function verifySeparation(players) {
  for (let i=0;i<players.length;i++) {
    const a=players[i];
    assert.ok(Math.abs(a.x)<=13.5 && Math.abs(a.z)<=7);
    for (let j=i+1;j<players.length;j++) {
      const b=players[j];
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=0.835,'Overlapping bodies '+a.id+' and '+b.id);
    }
  }
}

test('body profiles, arrival limits and ten coincident bodies pinned at each corner',()=>{
  // Materialize the same fast properties as gameRoster for the physics fixtures.
  const makeBody=fields=>({...initPlayerBody(fields)});
  const body=(pos,weightKg,stamina=100)=>makeBody({pos,weightKg,stamina,ratings:{def:82,ath:90}});
  const guard=body('PG',82), center=body('C',115), tired=body('PG',82,30);
  assert.equal(guard.radius,0.42);
  assert.ok(center.mass>guard.mass && center.strength>guard.strength && center.strength<=100);
  assert.equal(tired.maxSpeed,guard.maxSpeed*getFatigueMultiplier(30));
  for (let i=0;i<60;i++) {
    steerPlayer(guard,8,-5,'sprint');
    assert.ok(Math.hypot(guard.vx,guard.vz)<=guard.maxSpeed+1e-9);
    assert.ok(Math.hypot(guard.ax,guard.az)<=guard.maxAccel+1e-9);
  }
  assert.ok(Math.hypot(guard.x-8,guard.z+5)<0.01);
  for (const x of [-13.5,13.5]) for (const z of [-7,7]) {
    const pile=Array.from({length:10},(_,i)=>makeBody({id:i,x,z,pos:i%2?'PG':'C'}));
    resolveCollisions(pile);
    verifySeparation(pile);
  }
  const pair=[body('C',115),body('C',115)];
  pair[0].action='set_screen';
  pair[1].x=0.6;
  resolveCollisions(pair);
  verifySeparation(pair);
  assert.ok(Math.abs(pair[0].x)*2.5<pair[1].x-0.6);
  pair[1].z=9;
  resolveCollisions(pair);
  assert.equal(pair[1].z,7);
});

function advanceTicks(g, ticks) {
  for (let i = 0; i < ticks; i++) g.advance();
}

function verifyFreeThrow(g, shooter, attemptIndex, totalAttempts, results = [], stage = 'prep', resultTick = 0) {
  const s = g.snapshot(), c = s.playContext, ft = c.freeThrow;
  const { side } = shooter, dir = side === 'home' ? 1 : -1;
  const madeSoFar = results.filter(result => result === 'made').length;
  const attemptResults = results.concat(Array(totalAttempts - results.length).fill(null));
  const lastResult = stage === 'result' ? results.at(-1) : null;
  const resultProgress = Math.round(1000 * resultTick / (FT_RESULT_TICKS - 1)) / 1000;
  assert.deepEqual(ft, { shooterId: shooter.id, shooterName: shooter.nameCn, side, dir,
    attemptIndex, totalAttempts, madeSoFar, stage, lastResult, resultProgress, attemptResults });
  assert.notEqual(ft.attemptResults, g.play.freeThrow.attemptResults);
  assert.equal(g.play.freeThrow.resultTick, resultTick);
  const label = stage === 'result' ? (lastResult === 'made' ? '罚球命中' : '罚球偏出')
    : stage === 'prep' ? '罚球准备' : '罚球出手';
  assert.deepEqual([s.possession, c.phase, c.stepLabel, c.passLane, c.screenActive],
    [side, 'free_throw', label, null, null]);
  const call = c.foulCall;
  assert.match(call.id, /^foul_\d+$/);
  assert.deepEqual([call.victimId, call.victimName, call.ftsTotal, call.ftsCurrent, call.ftsMade, call.noCall],
    [shooter.id, shooter.nameCn, totalAttempts, attemptIndex, madeSoFar, false]);
  assert.ok(call.detailCn.includes(shooter.nameCn) && call.labelCn);
  verifySeparation(s.players);
  verifyDefensiveRoles(s);
  const byHeight = (a, b) => b.heightCm - a.heightCm || b.slot - a.slot;
  const attack = s.players.filter(a => a.side === side && a.id !== shooter.id).sort(byHeight);
  const defense = s.players.filter(a => a.side !== side).sort(byHeight);
  const pose = a => [a.x * dir, a.z, a.action, a.defRole];
  assert.deepEqual(defense.map(pose), [
    [11.15, -2.55, 'rebound_boxout', 'help_shell'], [11.15, 2.55, 'rebound_boxout', 'help_shell'],
    [9.05, 2.55, 'rebound_boxout', 'help_shell'], [5.2, -2.2, 'idle_ready', 'deny'], [5.2, 2.2, 'idle_ready', 'deny'],
  ]);
  assert.deepEqual(attack.map(pose), [
    [10.1, -2.55, 'rebound_boxout', null], [10.1, 2.55, 'rebound_boxout', null],
    [4.5, -0.8, 'idle_ready', null], [4.5, 0.8, 'idle_ready', null],
  ]);
  const rim = dir * COURT_SIM.hoopOffsetFromCenter;
  for (const a of g.bodies) {
    assert.deepEqual([a.vx, a.vz, a.ax, a.az, a.knockdownKind], [0, 0, 0, 0, null]);
    assert.equal(a.facing, Math.atan2(rim - a.x, -a.z));
    assert.equal(a.hasBall, a === shooter && stage === 'prep');
    if (a !== shooter) assert.equal(a.y, 0);
  }
  assert.deepEqual(pose(shooter), [8.2, 0, stage === 'prep' ? 'free_throw_prep' : 'free_throw_shot', null]);
  if (stage === 'prep') {
    assert.deepEqual([s.ball.state, s.ball.carrierId, s.ball.x, Math.abs(s.ball.z)], ['dribble', shooter.id, dir * 8.42, 0.37]);
  } else {
    if (stage === 'result') {
      assert.equal(shooter.y, 0);
      assert.equal(s.ball.progress, 1);
    } else assert.ok(shooter.y > 0);
    assert.deepEqual([s.ball.state, s.ball.carrierId, s.ball.fromX, s.ball.fromZ, s.ball.targetX, s.ball.targetZ, s.ball.arcHeight],
      ['shot', null, dir * 8.2, 0, rim, 0, 1.75]);
  }
  return s;
}

test('all four falls slide to rest, then play nine get-up ticks with independent snapshot progress', () => {
  for (const [kind, duration, expected] of [['charge', 20, 20], ['hard_foul', 16, 16], ['screen_hit', 5, 16], ['elbow', 30, 24]]) {
    const g = game(46), actor = g.play.defense[0], target = g.play.attack[0];
    Object.assign(actor, { x: 0, z: 0, facing: Math.PI / 2 });
    Object.assign(target, { x: 0, z: 0, staggerTicks: 5, celebrateTicks: 6, y: 0.5 });
    const events = [];
    g.on(evt.CONTACT_EVENT, event => events.push(event));
    triggerKnockdown(g, actor, target, kind, { duration });
    assert.deepEqual(events, g.snapshot().contacts);
    const impact = g.contacts.at(-1), elbow = kind === 'elbow';
    assert.deepEqual([impact.actorId, impact.targetId, impact.kind, impact.label, impact.y, impact.intensity],
      [actor.id, target.id, elbow ? 'elbow' : 'knockdown', elbow ? '铁肘!!' : '倒地!!', elbow ? 1.45 : 0.45, 1]);
    assert.deepEqual([target.hasBall, target.celebrateTicks, target.staggerTicks, target.knockdownTotalTicks, target.getUpTicks],
      [false, 0, 0, expected, 9]);
    assert.deepEqual(target.knockdownDir, { x: 1, z: 0 });
    verifySeparation(g.bodies);
    let speed = Math.hypot(target.vx, target.vz);
    assert.ok(speed > 0);
    for (let i = 0; i <= expected + 9; i++) {
      const a = g.snapshot().players.find(a => a.id === target.id);
      const down = i <= expected;
      assert.deepEqual([a.action, a.y, a.knockdownKind], [down ? 'knockdown' : 'get_up', 0, kind]);
      assert.equal(Math.hypot(a.knockdownDir.x, a.knockdownDir.z), 1);
      assert.ok(Math.abs(a.knockdownProgress - (down ? i / expected : (i - expected) / 9)) <= 0.00051);
      assert.ok(Math.hypot(target.vx, target.vz) <= speed);
      speed = Math.hypot(target.vx, target.vz);
      verifySeparation(g.bodies);
      steerPlayer(target, 8, 0, 'sprint');
      resolveCollisions(g.bodies);
    }
    assert.equal(speed, 0);
    assert.deepEqual([target.action, target.knockdownKind, target.knockdownDir, target.getUpTotalTicks], ['sprint', null, null, 0]);
    assert.equal(g.snapshot().players.find(a => a.id === target.id).knockdownProgress, 0);
    g.dispose();
  }
});

test('a heavy screen counts once and a fallen guard cannot receive the outlet or pass the fall to a substitute', () => {
  const g = game(9), a = g.play.attack[4], d = g.play.defense[0];
  Object.assign(a, { x: 1, z: 1, strength: 100, action: 'set_screen' });
  Object.assign(d, { x: 1.54, z: 1.72, ratings: { ...d.ratings, def: 65, ath: 65 } });
  g.play.screenTarget = d;
  g.rand = () => 0;
  a.energy = 20;
  resolveCollisions(g.bodies, g);
  assert.equal(a.energy, 24.8);
  assert.deepEqual(g.contacts.map(c => c.kind), ['screen', 'knockdown']);
  assert.deepEqual([g.advanced.home.screenContacts, a.screenBraceTicks, d.knockdownTicks, d.knockdownKind],
    [1, 6, 16, 'screen_hit']);
  assert.deepEqual(d.knockdownDir, { x: 0.6, z: 0.8 });
  g.begin('away', { outlet: d, fast: true });
  assert.equal(g.play.carrier, 1);
  assert.equal(d.action, 'knockdown');
  assert.equal(d.hasBall, false);
  const into = g.benches.away[0];
  g.swap(d, into);
  for (const p of [d, into]) {
    assert.deepEqual([p.knockdownKind, p.knockdownDir, p.knockdownTicks, p.getUpTicks], [null, null, 0, 0]);
    assert.notEqual(p.action, 'knockdown');
  }
  g.dispose();
});

test('a fast break waits for its recovering finisher before passing and releasing the ball', () => {
  const g = game(5), guard = g.lineups.away[0];
  triggerKnockdown(g, g.lineups.home[4], guard, 'charge');
  g.begin('away', { fast: true, outlet: guard });
  const p = g.play;
  assert.equal(p.carrier, 1);
  assert.equal(p.shooter, guard);
  while (!p.released && g.play === p) {
    g.advance();
    if (guard.knockdownKind) {
      assert.equal(guard.hasBall, false);
      assert.notEqual(g.ball.carrierId, guard.id);
    }
  }
  assert.equal(g.play, p);
  assert.equal(p.attack[p.carrier].id, guard.id);
  assert.equal(guard.knockdownKind, null);
  assert.equal(g.ball.state, 'shot');
  assert.equal(g.ball.fromX, Math.round(guard.x * 1000) / 1000);
  g.dispose();
});

test('a fallen player cannot interrupt the fall or get-up clip with a coach awakening', () => {
  const g = game(9), player = g.lineups.home[2];
  player.energy = 100;
  triggerKnockdown(g, g.lineups.away[1], player, 'screen_hit', { duration: 16 });
  g.begin('home');
  const ready = () => g.snapshot().players.find(a => a.id === player.id).ultReady;
  for (const action of ['knockdown', 'get_up']) {
    assert.equal(player.action, action);
    assert.equal(ready(), false);
    assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL, playerId: player.id }), /起身/);
    assert.deepEqual([player.energy, g.ultHistory.length], [100, 0]);
    advanceTicks(g, action === 'knockdown' ? 17 : 9);
  }
  assert.equal(player.knockdownKind, null);
  assert.equal(ready(), true);
  g.dispose();
});

test('both baskets show the whole free-throw arc, score at the rim and hold ten stopped-clock result frames', () => {
  assert.deepEqual([FT_PREP_TICKS, FT_FLIGHT_TICKS, FT_RESULT_TICKS, FT_REBOUND_TICKS], [15, 12, 10, 8]);
  // Snapshot heights at the ten rounded progress values from 0 through 1.
  const heights = {
    miss: [3.08, 3.338, 3.511, 3.543, 3.41, 3.107, 2.64, 2.007, 1.207, 0.24],
    made: [3.05, 2.784, 2.517, 2.375, 2.039, 1.428, 0.552, 0.502, 0.647, 0.426],
  };
  for (const side of ['home', 'away']) {
    const g = game(8), other = side === 'home' ? 'away' : 'home';
    const dir = side === 'home' ? 1 : -1, rim = dir * COURT_SIM.hoopOffsetFromCenter;
    const shooter = g.lineups[side][3], offender = g.lineups[other][0];
    const clock = () => [g.clock, g.remaining, g.shotTicks, g.elapsed, ...g.bodies.map(a => [a.stamina, a.min])];
    const initial = clock(), events = [];
    const pct = 0.56 + 0.0038 * shooter.ratings.sht;
    g.on(evt.SHOT_EVENT, shot => events.push(shot));
    // Offset one whistle by a tick to exercise both deterministic carom directions.
    const delayTicks = side === 'home' ? 0 : 1;
    g.queueFreeThrows({ shooter, count: 2, foulKind: 'shooting_foul', offender, delayTicks });
    advanceTicks(g, delayTicks);
    const { foulCall: first, freeThrow: before } = g.snapshot().playContext;
    assert.deepEqual([first.kind, first.labelCn, first.offenderName, first.offenderId],
      ['shooting_foul', '投篮犯规 · 两罚', offender.nameCn, offender.id]);
    const results = [];
    for (const attempt of [1, 2]) {
      let rolls = 0;
      g.rand = () => { rolls++; return attempt === 1 ? 0.999 : 0; };
      const start = delayTicks + FT_ATTEMPT_TICKS * (attempt - 1);
      for (let tick = 0; tick < FT_RIM_TICK; tick++) {
        const stage = tick < 15 ? 'prep' : tick === 15 ? 'release' : 'flight';
        const s = verifyFreeThrow(g, shooter, attempt, 2, results, stage);
        assert.equal(g.physicsTick, start + tick);
        assert.deepEqual([rolls, shooter.fta, shooter.ftm, s.score[side], shooter.xPts, g.advanced[side].xPts],
          [0, attempt - 1, 0, 0, (attempt - 1) * pct, (attempt - 1) * pct]);
        if (tick >= 15) {
          const t = (tick - 15) / 12;
          assert.equal(g.ball.progress, t);
          assert.equal(s.ball.progress, Math.round(t * 1000) / 1000);
          assert.ok(Math.abs(g.ball.x - dir * (8.2 + 4.225 * t)) < 1e-9);
          assert.ok(Math.abs(g.ball.y - (2.35 + 0.7 * t + 7 * t * (1 - t))) < 1e-9);
          assert.equal(s.ball.z, 0);
          if (tick === 21) assert.equal(s.ball.y, 4.45);
        }
        g.advance();
        assert.deepEqual(clock(), initial);
      }
      const result = attempt === 1 ? 'miss' : 'made', points = attempt - 1;
      results.push(result);
      for (let i = 0; i < FT_RESULT_TICKS; i++) {
        const s = verifyFreeThrow(g, shooter, attempt, 2, results, 'result', i);
        const { ball } = s, r = s.playContext.freeThrow.resultProgress;
        assert.equal(g.physicsTick, start + 27 + i);
        assert.deepEqual([rolls, shooter.fta, shooter.ftm, shooter.pts, s.score[side], shooter.xPts, g.advanced[side].xPts],
          [1, attempt, points, points, points, attempt * pct, attempt * pct]);
        assert.equal(ball.y, heights[result][i]);
        if (result === 'made') {
          assert.equal(ball.z, 0);
          if (r <= 0.7) assert.equal(ball.x, rim);
          else assert.ok(Math.abs(ball.x - (rim - dir * 0.12 * (r - 0.7) / 0.3)) < 0.00051);
        } else {
          const missSide = delayTicks ? -1 : 1;
          assert.ok(Math.abs(ball.x - (rim - dir * 1.625 * r)) < 0.00051);
          assert.ok(Math.abs(ball.z - missSide * 0.95 * r) < 0.00051);
          if (i === 9) assert.deepEqual([ball.x, ball.z], [dir * 10.8, missSide * 0.95]);
        }
        g.advance();
        assert.deepEqual(clock(), initial);
      }
    }
    assert.equal(g.physicsTick, delayTicks + 74);
    assert.deepEqual(before.attemptResults, [null, null]);
    assert.deepEqual([g.possession, g.ball.state, shooter.fta, shooter.ftm, g.score[side]], [other, 'inbound', 2, 1, 1]);
    assert.deepEqual([first.ftsCurrent, first.ftsMade, g.activeFoulCall.ftsCurrent, g.activeFoulCall.ftsMade], [1, 0, 2, 1]);
    assert.equal(g.snapshot().playContext.freeThrow, null);
    assert.equal(g.timeline.at(-1).detail, '2 罚 1 中');
    assert.equal(shooter.xPts, 2 * (0.56 + 0.0038 * shooter.ratings.sht));
    assert.equal(g.advanced[side].xPts, shooter.xPts);
    assert.deepEqual(events, []);
    advanceTicks(g, 15);
    assert.equal(g.snapshot().playContext.foulCall, null);
    g.dispose();
  }
});

test('free-throw paths cross the net, floor, bounce peak and rim-clank peak between sampled frames', () => {
  const g = game(8), p = g.play;
  g.queueFreeThrows({ shooter: p.shooter, count: 2, foulKind: 'shooting_foul', offender: p.defender });
  g.rand = () => 0;
  advanceTicks(g, FT_RIM_TICK);
  for (const [lastResult, resultProgress, height] of [
    ['made', 0.25, 2.45], ['made', 0.70, 0.24], ['made', 0.70 + 0.30 / 1.7, 0.65], ['miss', 0.30, 3.55],
  ]) {
    const frame = { play: { ...p, freeThrow: { ...p.freeThrow, lastResult, resultProgress } }, ball: {} };
    updateBall(frame);
    assert.ok(Math.abs(frame.ball.y - height) < 1e-9);
  }
  g.dispose();
});

test('a final missed three-shot free throw goes directly to eight live carom ticks and a 14-second reset', () => {
  const g = game(7), p = g.play, shooter = p.shooter;
  // A tall guard takes the first lane mark and must seal it instead of running out to the wing.
  const guard = p.defense[0];
  guard.heightCm = 230;
  Object.assign(shooter, { x: 4, z: 0 });
  g.measureRelease();
  g.settleShot({ made: false, blocked: false, foul: true });
  assert.equal(g.activeFoulCall.labelCn, '三分投篮犯规 · 三罚');
  verifyFreeThrow(g, shooter, 1, 3);
  assert.equal(g.shots[0].countsAsAttempt, false);
  g.rand = () => 0;
  advanceTicks(g, 2 * FT_ATTEMPT_TICKS);
  verifyFreeThrow(g, shooter, 3, 3, ['made', 'made']);
  const rolls = [0.999, 0.5, 0.5, 0];
  g.rand = () => rolls.shift() ?? 0;
  const remaining = g.remaining;
  advanceTicks(g, FT_RIM_TICK - 1);
  verifyFreeThrow(g, shooter, 3, 3, ['made', 'made'], 'flight');
  assert.equal(shooter.fta, 2);
  g.advance();
  assert.deepEqual([shooter.ftm, shooter.fta, shooter.fga, g.shots.length], [2, 3, 0, 1]);
  assert.deepEqual([p.freeThrow, p.phase, p.phaseIndex, g.ball.state, p.age - p.releaseAt, p.next - p.age],
    [null, 'rebound_battle', 5, 'rebound', 12, 8]);
  assert.equal(p.caromAt, p.age);
  assert.equal(g.timeline.at(-1).detail, '3 罚 2 中');
  assert.equal(g.foulCallUntilTick, g.physicsTick + 15);
  assert.deepEqual([g.ball.x, g.ball.y, g.ball.z, g.ball.arcHeight, g.ball.carrierId],
    [COURT_SIM.hoopOffsetFromCenter, 3.08, 0, 1.05, null]);
  assert.equal(p.carom.x, COURT_SIM.hoopOffsetFromCenter - 0.5 - 1.4);
  for (let i = 0; i < FT_REBOUND_TICKS; i++) {
    const t = i / 8;
    assert.equal(g.remaining, remaining - i * MATCH_RULES.clockTimeScale);
    assert.equal(g.play.phase, 'rebound_battle');
    assert.equal(g.ball.progress, t);
    assert.ok(Math.abs(g.ball.y - (3.08 - 1.43 * t + 4.2 * t * (1 - t))) < 1e-9);
    assert.ok(Math.abs(g.ball.x - (COURT_SIM.hoopOffsetFromCenter - 1.9 * t)) < 1e-9);
    assert.equal(g.ball.z, 0);
    assert.ok(Math.abs(p.rebounder.y - 0.76 * Math.sin(Math.PI * t)) < 1e-9);
    assert.equal(guard.action, 'rebound_boxout');
    if (i === 4) assert.ok(guard.x > 11.15 && guard.z > -2.55 && guard.z < 0);
    assert.notEqual(shooter.action, 'jump_shot');
    verifySeparation(g.bodies);
    g.advance();
  }
  assert.equal(g.remaining, remaining - 8 * MATCH_RULES.clockTimeScale);
  assert.deepEqual([g.possession, g.play.oreb, g.shotClock, g.lineups.home[0].oreb], ['home', true, 14, 1]);
  g.dispose();
});

test('ordinary field-goal misses keep their five-tick rebound and lower arc', () => {
  const g = game(7), p = g.play;
  g.measureRelease();
  p.released = true;
  g.settleShot({ made: false, blocked: false, foul: false });
  assert.deepEqual([p.phase, p.next - p.age, g.ball.y, g.ball.arcHeight], ['rebound_battle', 5, 3.05, 0.65]);
  for (let i = 0; i < 5; i++) {
    assert.equal(g.ball.progress, i / 5);
    g.advance();
  }
  assert.notEqual(g.play, p);
  assert.equal(g.bodies.reduce((sum, a) => sum + a.reb, 0), 1);
  g.dispose();
});

test('a queued attempt or a dead-ball restart keeps a final miss in result until the next whistle or inbound', () => {
  const g = game(8), home = g.lineups.home[0], away = g.lineups.away[0];
  const remaining = g.remaining;
  g.queueFreeThrows({ shooter: home, count: 1, foulKind: 'and_one', offender: away, andOne: true });
  g.queueFreeThrows({ shooter: away, count: 1, foulKind: 'and_one', offender: home, andOne: true,
    liveReboundOnFinalMiss: false, afterSide: 'away', afterOptions: { inbound: true } });
  g.rand = () => 0.999;
  for (const shooter of [home, away]) {
    verifyFreeThrow(g, shooter, 1, 1);
    advanceTicks(g, FT_RIM_TICK);
    verifyFreeThrow(g, shooter, 1, 1, ['miss'], 'result');
    assert.equal(g.play.carom, null);
    advanceTicks(g, FT_RESULT_TICKS);
    assert.equal(g.remaining, remaining);
  }
  assert.deepEqual([g.possession, g.ball.state, g.play.freeThrow], ['away', 'inbound', null]);
  assert.equal(g.timeline.filter(event => event.detail === '1 罚 0 中').length, 2);
  g.dispose();
});

test('a hard foul and mid-attempt substitutions keep the right shooter and reject awakening without spending energy', () => {
  const g = game(12), p = g.play, original = p.shooter, into = g.benches.home[1];
  Object.assign(original, { x: 11.2, z: 0 });
  g.measureRelease();
  g.settleShot({ made: false, blocked: false, foul: true });
  assert.equal(p.pendingFreeThrow.waitTicks, 25);
  const reject = () => {
    const hero = g.lineups.home[0];
    hero.energy = 100;
    assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL, playerId: hero.id }), /罚球期间无法发动王牌觉醒/);
    assert.equal(hero.energy, 100);
    assert.equal(g.ultHistory.length, 0);
    assert.equal(evaluateAutoUltimate(g), undefined);
  };
  reject();
  const t = g.remaining;
  advanceTicks(g, 25);
  verifyFreeThrow(g, original, 1, 2);
  reject();
  advanceTicks(g, 10);
  g.swap(original, into);
  g.swap(p.defense[4], g.benches.away[2]);
  verifyFreeThrow(g, into, 1, 2);
  assert.equal(p.shooter, into);
  assert.equal(p.freeThrow.tick, 10);
  g.rand = () => 0;
  advanceTicks(g, FT_RIM_TICK - 10);
  verifyFreeThrow(g, into, 1, 2, ['made'], 'result');
  reject();
  advanceTicks(g, FT_RESULT_TICKS + FT_ATTEMPT_TICKS);
  assert.deepEqual([original.fta, into.fta, into.ftm, g.remaining], [0, 2, 2, t]);
  g.dispose();
});

test('the horn waits for all awarded attempts and applies the fatigued clutch percentage', () => {
  const g = game(6), shooter = g.play.shooter;
  g.quarter = 4;
  g.quarterScores = { home: [0, 0, 0, 0], away: [0, 0, 0, 0] };
  g.remaining = 0;
  shooter.stamina = 33;
  const pct = 0.56 + 0.0038 * shooter.ratings.sht - (1 - getFatigueMultiplier(33)) * 0.08 - 0.035;
  g.queueFreeThrows({ shooter, count: 2, foulKind: 'shooting_foul', offender: g.play.defender, delayTicks: 25 });
  g.rand = () => pct - 1e-8;
  advanceTicks(g, 25 + FT_ATTEMPT_TICKS);
  assert.equal(g.completed, false);
  verifyFreeThrow(g, shooter, 2, 2, ['made']);
  g.rand = () => pct;
  advanceTicks(g, FT_RIM_TICK + FT_RESULT_TICKS - 1);
  assert.equal(g.completed, false);
  verifyFreeThrow(g, shooter, 2, 2, ['made', 'miss'], 'result', 9);
  g.advance();
  assert.deepEqual([g.completed, g.quarter, g.score.home, shooter.fta, shooter.ftm], [true, 4, 1, 2, 1]);
  assert.equal(shooter.xPts, 2 * pct);
  assert.ok(g.snapshot().playContext.stepLabel);
  assert.equal(g.play.carom, null);
  g.dispose();
});

test('a depleted-bench technical precedes bonus or shooting attempts, including a hard foul', () => {
  for (const source of ['bonus_foul', 'shooting_foul']) {
    const g = game(17), p = g.play;
    for (const sub of g.benches.away) sub.fouledOut = true;
    const shooter = p.attack[2], tech = p.attack[0];
    if (source === 'bonus_foul') {
      Object.assign(p, { reach: true, turnover: false, passer: shooter });
      g.teamFouls.away = 4;
      p.defender.pf = 5;
      g.release();
    } else {
      p.shooter = shooter;
      Object.assign(shooter, { x: 11, z: 0 });
      g.measureRelease();
      p.defender.pf = 5;
      g.settleShot({ made: false, blocked: false, foul: true });
      assert.equal(p.pendingFreeThrow.waitTicks, 25);
      advanceTicks(g, 25);
    }
    assert.equal(g.activeFoulCall.kind, 'technical');
    assert.equal(g.ftQueue.length, 1);
    verifyFreeThrow(g, tech, 1, 1);
    g.rand = () => 0.999;
    advanceTicks(g, FT_RIM_TICK);
    verifyFreeThrow(g, tech, 1, 1, ['miss'], 'result');
    assert.equal(g.ftQueue.length, 1);
    advanceTicks(g, FT_RESULT_TICKS);
    assert.deepEqual([tech.fta, tech.ftm, g.ftQueue.length, g.activeFoulCall.kind], [1, 0, 0, source]);
    verifyFreeThrow(g, shooter, 1, 2);
    g.rand = () => 0;
    advanceTicks(g, 2 * FT_ATTEMPT_TICKS);
    assert.deepEqual([g.possession, g.ball.state, shooter.ftm, g.score.home], ['away', 'inbound', 2, 2]);
    g.dispose();
  }
});

test('a technical on a charge or reach preserves the inbound, and an ordinary reach shows the whistle', () => {
  for (const kind of ['charge', 'reach_in', 'ordinary']) {
    const g = game(3), p = g.play, charge = kind === 'charge';
    const offender = charge ? p.shooter : p.defender, other = charge ? 'away' : 'home';
    if (kind !== 'ordinary') {
      for (const sub of g.benches[offender.side]) sub.fouledOut = true;
      offender.pf = 5;
    }
    Object.assign(p, { reach: !charge, turnover: false, steal: false });
    if (charge) p.driveContact = { attacker: offender, defender: p.defender, edge: 0, planted: true };
    g.shotTicks = 880;
    g.rand = () => 0;
    g.release();
    if (kind === 'ordinary') {
      assert.equal(g.activeFoulCall.kind, 'reach_in');
      assert.equal(g.activeFoulCall.labelCn, '防守犯规 · 边线发球');
      assert.equal(g.play.freeThrow, null);
    } else {
      assert.equal(g.activeFoulCall.labelCn, '技术犯规 · 一罚');
      verifyFreeThrow(g, g.lineups[other][0], 1, 1);
      g.rand = () => 0.999;
      advanceTicks(g, FT_ATTEMPT_TICKS);
      assert.equal(g.lineups[other][0].fta, 1);
    }
    assert.deepEqual([g.possession, g.ball.state, g.play.offTov, g.shotClock], [other, 'inbound', charge, charge ? 24 : 14]);
    g.dispose();
  }
});

test('15 Hz collision sweeps keep all pairs separated and emit bounded, expiring impacts',()=>{
  const g=game(41);
  assert.equal(PHYSICS_SIM.tickHz,15);
  assert.equal(PHYSICS_SIM.tickIntervalMs,67);
  assert.equal(g.remaining,2700);
  const seen=new Map(), kinds=new Set();
  let stagger=false, bumps=false, seals=false, screenCount=0;
  while (!g.completed) {
    // A turnover or the horn may replace the play on the same tick as contact.
    const currentPlay = g.play;
    g.advance();
    verifySeparation(g.bodies);
    assert.ok(g.contacts.length<=4);
    for (const a of g.bodies) {
      assert.ok(Math.hypot(a.vx,a.vz)<=a.maxSpeed+1e-8);
      if (a.action==='screen_hit_stagger') stagger=true;
      if (a.boxoutWins) seals=true;
      if (!a.contactBump) continue;
      const {dx,dz,kind,intensity}=a.contactBump;
      assert.ok([dx,dz,intensity].every(Number.isFinite) && CONTACT_KINDS.includes(kind));
      bumps=true;
    }
    for (const c of g.contacts) {
      if (!seen.has(c.id)) {
        seen.set(c.id,g.physicsTick);
        kinds.add(c.kind);
        assert.match(c.id,/^cnt_/);
        assert.ok(c.actorId && c.targetId && c.actorId!==c.targetId && c.label);
        assert.ok([c.x,c.y,c.z,c.intensity].every(Number.isFinite));
        assert.ok(c.intensity>=0 && c.intensity<=1);
        assert.equal(c.y,{screen:1.2,body_bump:1.15,boxout:1.1,block:2.8,knockdown:0.45,elbow:1.45}[c.kind]);
        if (c.kind==='screen') {
          screenCount++;
          const defender=g.bodies.find(a=>a.id===c.targetId);
          assert.ok((defender.staggerTicks>=7 && defender.staggerTicks<=13) || defender.knockdownTicks>=16);
          assert.ok(currentPlay.screenHit);
        }
      }
      assert.ok(g.physicsTick-seen.get(c.id)<7);
    }
  }
  assert.deepEqual(kinds,new Set(['screen','boxout','body_bump','block','knockdown']));
  assert.ok(stagger && seals && bumps);
  assert.equal(g.advanced.home.screenContacts+g.advanced.away.screenContacts,screenCount);
  g.dispose();
});

test('the same drive can draw a charge or an and-one, and seals improve rebound odds',()=>{
  for (const planted of [true,false]) {
    const g=game(9), p=g.play, a=p.attack[0], d=p.defense[0];
    Object.assign(p,{shooter:a,defender:d,dunk:false,turnover:false,reach:false});
    Object.assign(a,{x:11,z:0,hasBall:true,action:'dribble_drive'});
    Object.assign(d,{x:11.89,z:0,vx:planted?0:2.5});
    resolveCollisions(g.bodies,g);
    assert.equal(p.driveContact.planted,planted);
    assert.equal(p.driveContact.defender,d);
    assert.equal(g.contacts[0].kind,'body_bump');
    // Hold the random roll fixed to isolate the defender's footing.
    g.rand=()=>0;
    g.release();
    if (planted) {
      assert.deepEqual([a.pf,a.tov,g.shots.length],[1,1,0]);
      assert.ok(g.play.offTov);
      const call=g.snapshot().playContext.foulCall;
      assert.deepEqual([call.kind,call.offenderId,call.victimId,call.noCall],['charge',a.id,d.id,false]);
      assert.deepEqual([d.knockdownKind,d.knockdownTicks,d.hasBall],['charge',20,false]);
      assert.notEqual(g.play.attack[g.play.carrier],d);
    } else {
      assert.ok(p.released);
      g.resolveShot();
      const clock=g.remaining;
      assert.deepEqual([a.knockdownKind,a.knockdownTicks,a.pts,a.fta],['hard_foul',16,2,0]);
      for (let i=0;i<25;i++) {
        const c=g.snapshot().playContext;
        assert.deepEqual([c.phase,c.stepLabel,c.foulCall.kind,c.freeThrow,c.passLane,c.screenActive],
          ['finish','犯规吹罚','and_one',null,null,null]);
        assert.equal(a.action,i<=16?'knockdown':'get_up');
        g.advance();
      }
      verifyFreeThrow(g,a,1,1);
      advanceTicks(g,FT_ATTEMPT_TICKS);
      assert.equal(g.remaining,clock);
      assert.deepEqual([d.pf,a.pts,a.fga,a.ftm,a.fta],[1,3,1,1,1]);
      assert.ok(g.shots[0].made && g.shots[0].foul);
      assert.ok(Math.abs(g.advanced.home.xPts-(p.xPts+0.56+0.0038*a.ratings.sht))<1e-9);
    }
    assert.equal(g.possession,'away');
    g.dispose();
  }
  const g=game(9), big=g.play.defense[4];
  g.play.carom={x:11,z:1};
  function reboundShare(wins) {
    big.boxoutWins=wins;
    let caught=0;
    for (let i=0;i<100;i++) {
      g.play.reboundRoll=(i+0.5)/100;
      if (g.pickRebounder()===big) caught++;
    }
    return caught;
  }
  assert.ok(reboundShare(1)>reboundShare(0));
  g.dispose();
});

test('seven play phases, 19 poses, hand changes, real handoffs and measured release distances',()=>{
  const g=game(41), phases=new Set(), actions=new Set();
  const expected=['idle_ready','jog','sprint','dribble_drive','crossover','set_screen','screen_hit_stagger',
    'post_up','defensive_slide','closeout_contest','jump_shot','dunk','rebound_boxout','pass','celebrate',
    'knockdown','get_up','free_throw_prep','free_throw_shot'];
  assert.deepEqual(PLAYER_ACTIONS,expected);
  assert.deepEqual(PLAY_PHASES,['transition','setup','screen_action','read_react','finish','rebound_battle','free_throw']);
  assert.deepEqual(CONTACT_KINDS,['screen','body_bump','boxout','block','knockdown','elbow']);
  const releases=[], events=[];
  g.on(evt.SHOT_EVENT,s=>events.push(s));
  let switched=false, normal=0, flight=null, lastPhase=0;
  while (!g.completed) {
    const play=g.play;
    const oldHand=play.attack[play.carrier].ballHand;
    g.advance();
    const s=g.snapshot(), context=s.playContext;
    verifyDefensiveRoles(s);
    const index=PLAY_PHASES.indexOf(context.phase);
    assert.ok(index>=0 && context.stepLabel.length);
    if (play===g.play) assert.ok(index>=lastPhase || (lastPhase===6 && index===5));
    if (play!==g.play || context.freeThrow) flight=null;
    lastPhase=index;
    phases.add(context.phase);
    for (const a of s.players) {
      assert.ok(expected.includes(a.action));
      assert.ok(a.ballHand==='L' || a.ballHand==='R');
      actions.add(a.action);
      if (a.action==='crossover' && a.ballHand!==oldHand) switched=true;
    }
    if (s.ball.state==='pass') {
      const lane=context.passLane;
      assert.ok(lane?.active && lane.fromId!==lane.toId);
      assert.equal(s.ball.carrierId,null);
      assert.ok(!s.players.some(a=>a.hasBall));
      assert.equal(s.ball.fromX,lane.fromX);
      assert.equal(s.ball.targetZ,lane.toZ);
      assert.equal(s.players.find(a=>a.id===lane.fromId).action,'pass');
      flight=lane;
    } else if (s.ball.state==='dribble') {
      const carrier=s.players.find(a=>a.hasBall);
      assert.equal(carrier.id,s.ball.carrierId);
      assert.ok(Math.abs(carrier.z-s.ball.z)>0.3);
      if (flight) assert.equal(carrier.id,flight.toId);
      flight=null;
    }
    if (s.ball.state==='shot' && s.ball.progress===0 && !context.freeThrow) {
      const p=g.play;
      assert.equal(p.attack[p.carrier],p.shooter);
      if (!p.quick && !p.fast) {
        normal++;
        assert.ok(context.passCount>=2 && context.passCount<=4);
      } else assert.ok(context.passCount<=1);
      const nearest=Math.min(...p.defense.map(d=>Math.hypot(d.x-p.shooter.x,d.z-p.shooter.z)));
      releases.push(Math.round(nearest*100)/100);
      assert.equal(s.ball.fromX,s.players.find(a=>a.id===p.shooter.id).x);
    }
  }
  assert.ok(switched && normal>20);
  assert.deepEqual(phases,new Set(PLAY_PHASES));
  assert.deepEqual(actions,new Set(expected));
  assert.deepEqual(events,g.shots);
  assert.deepEqual(events.map(s=>s.contestDist),releases);
  g.dispose();
});

const defensiveRoles=new Set(['on_ball','deny','help_shell','drop','chaser','transition']);

function verifyDefensiveRoles(s) {
  for (const a of s.players) {
    if (a.side===s.possession) assert.equal(a.defRole,null);
    else if (s.playContext.phase==='transition') assert.equal(a.defRole,'transition');
    else assert.ok(defensiveRoles.has(a.defRole));
  }
  for (const bench of [s.homeBench,s.awayBench]) {
    for (const a of bench) assert.equal(a.defRole,null);
  }
}

test('defensive assignments follow possession and survive a substitution starting at tick zero',()=>{
  const g=game(41);
  verifyDefensiveRoles(g.snapshot());
  g.activeTactics.home.defenseScheme='box_one';
  g.begin('away');
  const p=g.play;
  while (p.age<p.setupAt) g.advance();
  const out=p.defense[p.lockSlot], into=g.benches.home[0], role=out.defRole;
  assert.ok(role==='on_ball' || role==='chaser');
  g.swap(out,into);
  const s=g.snapshot();
  verifyDefensiveRoles(s);
  assert.equal(s.players.find(a=>a.id===into.id).defRole,role);
  assert.equal(s.homeBench.find(a=>a.id===out.id).defRole,null);
  g.dispose();
});

// Count a frame once if any player has at least four other players (either
// team) within 2.5 m. Offense spacing is the mean of five nearest teammates.
function sampleHalfCourt(g,stats) {
  const p=g.play;
  if (p.fast || p.quick || p.phaseIndex<1 || p.phaseIndex>3) return;
  stats.frames++;
  for (const a of p.attack) {
    let nearest=Infinity;
    for (const b of p.attack) {
      if (b!==a) nearest=Math.min(nearest,(a.x-b.x)**2+(a.z-b.z)**2);
    }
    stats.distance+=Math.sqrt(nearest);
  }
  for (const a of g.bodies) {
    let count=0;
    for (const b of g.bodies) {
      if ((a.x-b.x)**2+(a.z-b.z)**2<=2.5**2 && ++count===5) {
        stats.clumps++;
        return;
      }
    }
  }
}

function verifySpacing(stats,label) {
  const mean=stats.distance/(5*stats.frames), rate=stats.clumps/stats.frames;
  assert.ok(stats.frames>250,label+' sample size');
  assert.ok(mean>=3.8,label+' nearest teammate '+mean+' m');
  assert.ok(rate<0.05,label+' crowded frames '+rate);
}

function verifyReboundCrowd(g) {
  const rimX=COURT_SIM.hoopOffsetFromCenter*g.play.dir;
  const crowd=g.bodies.filter(a=>(a.x-rimX)**2+a.z**2<=2.5**2);
  assert.ok(crowd.length<6);
}

test('full-game spacing, transition running, slide percentiles and rebound shape',()=>{
  const g=game(41), stats={frames:0,distance:0,clumps:0}, slides=[];
  let transition=0, running=0, finishes=0, safety=0, triangle=0;
  while (!g.completed) {
    g.advance();
    const p=g.play;
    sampleHalfCourt(g,stats);
    const count=p.defense.filter(d=>d.action==='defensive_slide').length;
    slides.push(count);
    if (!p.phaseIndex) {
      transition++;
      assert.equal(count,0);
      running+=p.defense.filter(d=>d.action==='sprint' || d.action==='jog').length;
      if (p.passes.length) assert.ok(p.passes[0].start<20);
    }
    if (p.phaseIndex!==4) continue;
    verifyReboundCrowd(g);
    // Check arrival on the last airborne tick. A shooting guard must finish
    // his jump before retreating and doesn't count as a safety.
    if (p.fast || p.quick || p.age!==p.releaseAt+p.flightTime-1 || p.shooter===p.attack[0]) continue;
    finishes++;
    if (p.attack[0].x*p.dir<=6.5) safety++;
    const [, ,sf,pf,c]=p.defense;
    if (sf.z>0 && pf.z<0 && Math.abs(c.z)<1.5 &&
        p.defense.slice(2).every(d=>d.action==='rebound_boxout')) triangle++;
  }
  verifySpacing(stats,'game(41)');
  slides.sort((a,b)=>a-b);
  assert.ok(slides[Math.ceil(slides.length*0.5)-1]<=1);
  assert.ok(slides[Math.ceil(slides.length*0.95)-1]<=2);
  assert.ok(transition>250 && running/(5*transition)>=0.8);
  assert.ok(finishes>7 && safety/finishes>=0.8);
  assert.ok(triangle>0);
  g.dispose();
});

const playbooks=['horns_pnr','five_out','princeton','iso_clutch'];
const defenses=['man_to_man','zone_23','box_one','switch_all','full_press'];

test('zone rebounders leave room under the basket and a recovering player never carries the ball', () => {
  // Both seeds still exercise guard contests at the rim with the longer live free-throw rebounds.
  for (const seed of [11, 16]) {
    const g = new MatchEngine({ db, homeTeam: team(db, user), awayTeam: team(db, 'bay_thunder'), seed });
    let contests = 0, falls = 0;
    while (!g.completed) {
      g.advance();
      const p = g.play;
      if (p.phase === 'finish') {
        verifyReboundCrowd(g);
        if (p.scheme === 'zone_23' && p.spot.zone === 'rim' && p.defender.slot < 2) contests++;
      }
      for (const a of g.bodies) {
        if (!a.knockdownKind) continue;
        falls++;
        assert.ok(a.action === 'knockdown' || a.action === 'get_up');
        assert.equal(a.hasBall, false);
        assert.notEqual(g.ball.carrierId, a.id);
      }
    }
    assert.ok(contests > 0 && falls > 0);
    g.dispose();
  }
});

test('each playbook maintains spacing across five defenses with both teams attacking',()=>{
  for (const book of playbooks) for (const scheme of defenses) {
    const stats={frames:0,distance:0,clumps:0};
    let paint=0, frames=0, skips=0;
    // Four shorter games keep the spacing sample comparable to a full-length v6 game.
    for (const seed of [41, 42, 43, 44]) {
      const g=game(seed);
      function setMatchup() {
        for (const side of ['home','away']) {
          g.activeTactics[side].offensePlay=book;
          g.activeTactics[side].defenseScheme=scheme;
        }
      }
      setMatchup();
      g.begin('home');
      while (!g.completed) {
        const quarter=g.quarter;
        g.advance();
        // Restore the tested matchup after the AI's adjustments at the break.
        if (g.quarter!==quarter) {
          setMatchup();
          g.refreshMatchup();
        }
        const p=g.play;
        for (const d of p.defense) {
          if (d.action==='defensive_slide') assert.equal(d.defRole,'on_ball');
        }
        if (p.phaseIndex===4) verifyReboundCrowd(g);
        if (p.fast || p.quick || p.phaseIndex<1 || p.phaseIndex>3) continue;
        assert.equal(p.offense,book);
        assert.equal(p.scheme,scheme);
        sampleHalfCourt(g,stats);
        if (book==='five_out' && p.phaseIndex<=2) {
          frames++;
          paint+=p.attack.filter(a=>a.x*p.dir>=8 && a.x*p.dir<=12.6 && Math.abs(a.z)<2.4).length;
        }
        if (book==='iso_clutch' && p.phaseIndex>=2) {
          for (const a of p.attack) if (a.slot!==p.ace) assert.ok(a.z*p.weak<=-2);
        }
        if (book==='horns_pnr' && p.kickout && p.age===p.releaseAt-1 &&
            p.shooter.slot===(p.weak<0?2:1) && p.spot.z*p.weak===-6.75) {
          assert.equal(p.carrier,p.shooter.slot);
          skips++;
        }
      }
      g.dispose();
    }
    verifySpacing(stats,book+' vs '+scheme);
    if (book==='horns_pnr' && scheme==='man_to_man') assert.ok(skips>0);
    if (book==='five_out') assert.ok(frames>250 && paint/frames<0.25);
  }
});

test('set plays show roll and pop, shell help, drop, switches, a Chin cut and four-man clear-out',()=>{
  for (const book of playbooks) for (const scheme of defenses) {
    const g=game(64);
    g.activeTactics.home.offensePlay=book;
    g.activeTactics.away.defenseScheme=scheme;
    g.begin('home');
    const p=g.play, {attack,defense,dir,weak}=p;
    p.turnover=p.reach=false;
    p.next=p.releaseAt;
    assert.equal(p.setupAt,Math.floor(p.releaseAt*0.42));
    assert.equal(p.screenAt,Math.floor(p.releaseAt*0.63));
    assert.equal(p.readAt,Math.floor(p.releaseAt*0.81));
    assert.equal(p.passes[0].start,Math.floor(p.releaseAt*0.16));
    if (scheme==='zone_23') assert.equal(p.passes[1].start,Math.floor(p.releaseAt*0.33));
    while (p.age<p.releaseAt-1) {
      g.advance();
      assert.equal(g.play,p);
      if (p.phaseIndex<2) continue;
      if (book==='iso_clutch') {
        for (const a of attack) if (a.slot!==p.ace) assert.ok(a.z*weak<=-2);
      }
      if (p.age!==p.readAt-1) continue;
      if (book==='horns_pnr' && (scheme==='man_to_man' || scheme==='box_one')) {
        const big=defense[p.screenSlot], pick=attack[p.screenSlot];
        assert.equal(big.defRole,'drop');
        assert.ok((big.x-pick.x)*dir>1.4 && Math.abs(big.z)<Math.abs(pick.z));
      }
      if (book==='iso_clutch' && scheme==='man_to_man') {
        const mark=attack[2], help=defense[2];
        assert.equal(help.defRole,'help_shell');
        assert.ok(Math.abs(help.z)<Math.abs(mark.z)*0.8 && (help.x-mark.x)*dir>0.4);
      }
      if (book==='princeton') {
        assert.equal(attack[4].action,'post_up');
        assert.ok(Math.abs(attack[4].x*dir-7.6)<0.3 && Math.abs(attack[4].z)<0.3);
        assert.ok(attack[2].x*dir>8.5 && attack[2].z>-2.5);
      }
      if (book==='five_out') {
        assert.equal(attack[p.handler].hasBall,true);
        if (scheme==='box_one') assert.equal(defense[p.lockSlot].defRole,'chaser');
        if (scheme==='zone_23') assert.equal(defense.filter(d=>d.defRole==='on_ball').length,1);
      }
      if (book!=='iso_clutch' && scheme==='switch_all') assert.ok(p.switched);
    }
    if (book==='horns_pnr') {
      const pop=attack[7-p.screenSlot];
      assert.ok(attack[p.screenSlot].x*dir>=9.5);
      assert.ok(pop.x*dir<=8.2 && pop.z*weak<-3.5);
    }
    g.dispose();
  }
});

test('playbooks use a high post, an ace isolation, weak-side screens and an extra zone reversal',()=>{
  for (const offense of playbooks) {
    for (const scheme of defenses) {
      const g=game(64);
      g.activeTactics.home.offensePlay=offense;
      g.activeTactics.away.defenseScheme=scheme;
      g.begin('home');
      const p=g.play;
      p.turnover=p.reach=false;
      p.next=p.releaseAt;
      assert.ok(p.passes.length>=(scheme==='zone_23'?3:2) && p.passes.length<=4);
      if (scheme==='box_one') assert.equal(p.attack[p.lockSlot].id,p.analysis.lockedId);
      if (offense==='iso_clutch') assert.equal(p.shooter,p.attack[p.ace]);
      if (offense==='princeton') assert.ok(p.passes.some(pass=>pass.to===4));
      if (offense==='five_out') assert.ok(p.screenSlot>=3 && p.cutSlot<3);
      if (offense==='horns_pnr') assert.ok(p.screenSlot>=3 && p.handler===0);
      let screen=false, post=false;
      while (!p.released && g.play===p) {
        g.advance();
        if (p.screenActive) screen=true;
        if (p.attack[4].action==='post_up') post=true;
      }
      if (offense==='princeton') assert.ok(post);
      if (screen && scheme==='switch_all') assert.ok(p.switched);
      g.dispose();
    }
  }
});

test('coach changes retarget the box-one chaser and preserve passes already in flight',()=>{
  const g=game(9);
  g.activeTactics.away.defenseScheme='box_one';
  const center=g.lineups.home[4];
  center.pts=20;
  g.begin('home');
  assert.equal(g.play.lockSlot,4);
  g.handleCommand({type:cmd.SUBSTITUTE,outPlayerId:center.id,inPlayerId:g.benches.home[4].id});
  assert.equal(g.play.lockSlot,0);
  assert.equal(g.play.analysis.lockedId,g.lineups.home[0].id);
  g.handleCommand({type:cmd.SET_TACTICS,offensePlay:'princeton'});
  assert.equal(g.snapshot().playContext.offensePlay,'princeton');
  while (!g.play.pass && g.play.age<20) g.advance();
  const lane=g.snapshot().playContext.passLane;
  assert.ok(lane?.active);
  g.handleCommand({type:cmd.SET_TACTICS,offensePlay:'iso_clutch'});
  assert.deepEqual(g.snapshot().playContext.passLane,lane);
  for (let i=0;i<4;i++) g.advance();
  assert.equal(g.ball.carrierId,lane.toId);
  g.begin('away');
  g.play.switched=true;
  g.handleCommand({type:cmd.SET_TACTICS,defenseScheme:'box_one'});
  assert.equal(g.play.switched,false);
  assert.equal(g.play.attack[g.play.lockSlot].id,g.play.analysis.lockedId);
  g.advance();
  g.dispose();
});

function checkRatings(players) {
  for (const p of players) {
    assert.ok(p.rating>=4.5 && p.rating<=9.9);
    assert.equal(p.rtg,p.rating);
    assert.equal(p.ratingTier,p.rating>=8.5?'S':p.rating>=7.5?'A':p.rating>=6.5?'B':'C');
  }
}

function checkAnalytics(a,finished=false) {
  assert.ok(Math.abs(a.winProb.home+a.winProb.away-100)<1e-8);
  for (const side of ['home','away']) {
    assert.ok(a.winProb[side]>=0 && a.winProb[side]<=100);
    const zones=Object.values(a.attackZones[side]);
    assert.ok(zones.every(n=>Number.isInteger(n) && n>=0));
    assert.equal(zones.reduce((x,y)=>x+y),100);
    const advanced=a.advanced[side];
    assert.equal(a.xPts[side],advanced.xPts);
    for (const key of ['xPts','efgPct','tsPct','paintPts','fastbreakPts','secondChancePts','ptsOffTov',
      'benchPts','screenContacts','contests','biggestLead']) {
      assert.ok(Number.isFinite(advanced[key]) && advanced[key]>=0,key);
    }
    if (finished) assert.ok(a.xPts[side]>0 && advanced.contests>0);
  }
  assert.ok(Number.isInteger(a.leadChanges) && Number.isInteger(a.ties));
  const edge=a.tacticalEdge;
  assert.ok(edge.label && edge.homePlay && edge.awayScheme && edge.homePlayCn && edge.awaySchemeCn && edge.summaryCn);
  assert.equal(edge.deltaPct,{counter:7.5,neutral:0,countered:-7.5}[edge.advantage]);
  if (finished) {
    assert.equal(a.recentShots.length,24);
    assert.ok(a.momentumSeries.length>=72 && a.momentumSeries.length<=90);
    assert.ok(a.momentumSeries.some(p=>p.icon));
  }
  for (const [i,p] of a.momentumSeries.entries()) {
    assert.ok(p.val>=-100 && p.val<=100 && p.quarter>=1);
    assert.equal(p.tSec%10,0);
    if (i) assert.equal(p.tSec-a.momentumSeries[i-1].tSec,10);
    if (p.icon) assert.ok(['3pt','dunk','run','timeout','foul'].includes(p.icon));
  }
}

test('live ratings, expected points, momentum and channels survive REST for new games and G48',async()=>{
  assert.equal(computePlayerRating({}),6.5);
  assert.equal(computePlayerRating({pts:80}),9.9);
  assert.equal(computePlayerRating({tov:18,pf:5}),4.5);
  assert.ok(computePlayerRating({pts:14,xPts:8})>computePlayerRating({pts:14,xPts:20}));
  const g=game(41);
  const tip=g.snapshot();
  checkAnalytics(tip.liveAnalytics);
  for (const group of [tip.players,tip.homeBench,tip.awayBench]) {
    checkRatings(group);
    assert.ok(group.every(p=>p.rating===6.5));
  }
  for (const side of ['home','away']) {
    assert.deepEqual(tip.liveAnalytics.attackZones[side],{left:33,middle:34,right:33});
  }
  for (let i=0;i<1800;i++) g.advance();
  const live=g.snapshot();
  checkAnalytics(live.liveAnalytics);
  for (const group of [live.players,live.homeBench,live.awayBench]) checkRatings(group);
  assert.ok(live.players.some(p=>p.rating!==6.5));
  const final=g.simToEnd();
  for (const id of [final.reportId,'match_g48_seed']) {
    const report=await request('/match/'+id+'/report');
    const a=report.liveAnalytics;
    checkAnalytics(a,true);
    assert.equal(a.winProb[report.scoreboard.winnerSide],100);
    for (const key of ['xPts','winProb','momentumSeries','attackZones','advanced','leadChanges','ties','tacticalEdge']) {
      assert.deepEqual(report[key],a[key]);
    }
    checkRatings(report.boxScore);
    for (const side of ['home','away']) {
      checkRatings(report.boxScoreBySide[side]);
      const stats=report[side+'Stats'], advanced=a.advanced[side];
      assert.equal(advanced.benchPts,report.boxScoreBySide[side].reduce((n,p)=>n+(p.isStarter?0:p.pts),0));
      assert.equal(advanced.efgPct,Math.round((stats.fgm+stats.tpm*0.5)*1000/stats.fga)/10);
      assert.equal(advanced.tsPct,Math.round(stats.pts*1000/(2*(stats.fga+0.44*stats.fta)))/10);
      if (id===final.reportId) {
        const fga=report.shots.filter(s=>s.side===side && s.countsAsAttempt).reduce((n,s)=>n+s.xPts,0);
        assert.ok(advanced.xPts>=fga+0.45*stats.fta-0.01 && advanced.xPts<=fga+0.96*stats.fta+0.01);
        assert.equal(advanced.contests,report.shots.filter(s=>s.side!==side && (s.blocked || s.contestDist<=1.8)).length);
      }
    }
    if (id==='match_g48_seed') {
      assert.equal(report.shots.length,48);
      assert.equal(a.momentumSeries.length,72);
      assert.deepEqual(new Set(a.momentumSeries.map(p=>p.quarter)),new Set([1,2,3,4]));
    } else assert.deepEqual(a,g.snapshot().liveAnalytics);
    for (const s of [...report.shots,...a.recentShots]) {
      assert.ok(s.xPts>0 && s.xPts<=2.82 && s.contestDist>=0.83);
      assert.ok(['left','middle','right'].includes(s.lane));
      assert.equal(typeof s.openCatch,'boolean');
      assert.ok(!s.openCatch || s.contestDist>=1.7);
      assert.equal(typeof s.isDunk,'boolean');
    }
    for (const [i,s] of a.recentShots.entries()) {
      const original=report.shots.at(i-24);
      for (const key of ['xPts','contestDist','lane','openCatch','zone','made','points','x','z','courtX','courtZ',
        'side','playerId','playerName','jersey','quarter','clock','isDunk']) assert.equal(s[key],original[key]);
    }
  }
  g.dispose();
});

test('starter energy follows OVR rank and the second-star threshold, while benches start at 45', () => {
  const g = game(4);
  for (const side of ['home', 'away']) {
    const ranked = [...g.lineups[side]].sort((a, b) => b.ovr - a.ovr);
    assert.deepEqual(ranked.map(p => p.energy), [100, 85, 60, 60, 60]);
    assert.ok(g.benches[side].every(p => p.energy === 45));
    for (const p of g.players[side]) {
      const u = getUltimateForPlayer(p);
      assert.deepEqual([p.ultTriggerMode, p.ultSideScope], [u.triggerMode, u.sideScope]);
    }
  }
  g.dispose();
  for (const ovr of [85, 86]) {
    const homePlayers = roster(db, user).map((p, i) => ({ ...p, ovr: i === 0 ? 95 : i === 1 ? ovr : 80 }));
    const custom = new MatchEngine({ db, homeTeam: team(db, user), awayTeam: team(db, rival), homePlayers });
    assert.equal(custom.lineups.home[1].energy, ovr === 86 ? 85 : 60);
    custom.dispose();
  }
});

test('fractional energy reaches the exact awakening threshold and caps at 100', () => {
  const g = game(12);
  const hero = g.lineups.home[0];
  hero.energy = 6;
  for (let i = 0; i < 5; i++) g.points(hero, 2);
  assert.equal(hero.energy, 60);
  assert.equal(g.snapshot().players.find(p => p.id === hero.id).skillEnergy, 60);
  for (let i = 0; i < 4; i++) g.points(hero, 2);
  assert.equal(hero.energy, 100);
  g.dispose();
});

test('possession rewards go to the ten players who earned them, with a stop bonus only on scoreless trips', () => {
  const g = game(12);
  const { home, away } = g.lineups;
  for (const a of g.bodies) a.energy = 10;
  g.nextPossession('home', { retained: true });
  assert.ok(g.bodies.every(a => a.energy === 10));
  g.nextPossession('away');
  assert.ok(home.every(a => a.energy === 13.6));
  assert.ok(away.every(a => a.energy === 16));
  g.points(away[0], 2);
  assert.equal(away[0].energy, 26.8);
  g.nextPossession('away', { retained: true });
  assert.equal(g.play.scored, true);
  const tired = home[1];
  tired.stamina = 20;
  g.nextPossession('home');
  assert.equal(tired.energy, 17.2);
  assert.ok(g.benches.home.includes(tired));
  assert.equal(home[1].energy, 45);
  assert.ok(home.every(a => a === home[1] || a.energy === 17.2));
  assert.deepEqual(away.map(a => a.energy), [30.4, 19.6, 19.6, 19.6, 19.6]);
  assert.equal(g.play.scored, false);
  g.dispose();
});

test('assists, steals, blocks and both kinds of rebound stack with only the applicable possession rewards', () => {
  const g = game(10);
  for (const a of g.bodies) a.energy = 0;
  const p = g.play, passer = p.attack.find(a => a !== p.shooter);
  p.passer = passer;
  p.passCount = 1;
  g.rand = () => 0;
  g.measureRelease();
  g.settleShot({ made: true, blocked: false, foul: false });
  assert.deepEqual([p.shooter.energy, passer.ast, passer.energy], [14.4, 1, 12]);
  const steal = g.play.defender, before = steal.energy;
  Object.assign(g.play, { turnover: true, steal: true, reach: false });
  g.release();
  assert.deepEqual([steal.stl, steal.energy], [1, before + 15.6]);
  g.measureRelease();
  const blocker = g.play.defender, initial = blocker.energy;
  g.settleShot({ made: false, blocked: true, foul: false });
  assert.deepEqual([blocker.blk, blocker.energy], [1, initial + 9.6]);
  const rebounder = g.play.attack[3], energy = rebounder.energy;
  g.play.rebounder = rebounder;
  g.rebound();
  assert.deepEqual([rebounder.oreb, rebounder.energy, blocker.energy], [1, energy + 7.2, initial + 9.6]);
  const defender = g.play.defense[2], prior = defender.energy;
  g.play.rebounder = defender;
  g.rebound();
  assert.deepEqual([defender.dreb, defender.energy], [1, prior + 12]);
  assert.equal(rebounder.energy, energy + 10.8);
  g.dispose();
});

test('scoring counts ties across changes of leader, bench, second chances and turnovers',()=>{
  const g=game(9);
  const home=g.lineups.home[0], away=g.lineups.away[0], reserve=g.benches.home[0];
  g.points(home,2);
  g.points(away,2);
  g.points(away,1);
  g.points(home,1);
  g.points(home,1);
  assert.equal(g.ties,2);
  assert.equal(g.leadChanges,2);
  assert.equal(g.advanced.home.biggestLead,2);
  assert.equal(g.advanced.away.biggestLead,1);
  g.swap(home,reserve);
  g.play.rebounder=reserve;
  g.rebound();
  g.points(reserve,2);
  assert.equal(g.advanced.home.secondChancePts,2);
  assert.equal(g.advanced.home.benchPts,2);
  g.play.turnover=true;
  g.play.steal=true;
  g.release();
  g.points(away,3);
  assert.equal(g.advanced.away.ptsOffTov,3);
  assert.equal(g.advanced.away.secondChancePts,0);
  g.dispose();
});

test('late regulation and OT snapshots stay compact in JSON and compressed WebSocket frames',()=>{
  const g=game(overtimeSeed);
  const fast=game(overtimeSeed);
  const start=performance.now();
  fast.simToEnd();
  const elapsed=performance.now()-start;
  assert.ok(elapsed<120,'Full game with overtime took '+elapsed+' ms');
  const periods=new Set();
  while (!g.completed) {
    g.advance();
    if (g.quarter<4 || g.clock>40 || g.physicsTick%13) continue;
    periods.add(g.quarter);
    const s=g.snapshot(), json=JSON.stringify(s);
    assert.ok(json.length<36000 && Buffer.byteLength(json)<36000);
    assert.ok(deflateRawSync(JSON.stringify({type:evt.SNAPSHOT,payload:s}),{level:1}).length<24*1024);
    for (const a of s.players) for (const key of ['x','y','z','vx','vz','facing']) {
      assert.equal(Math.round(a[key]*1000)/1000,a[key]);
    }
    for (const key of ['x','y','z','fromX','fromZ','targetX','targetZ','arcHeight','progress']) {
      assert.equal(Math.round(s.ball[key]*1000)/1000,s.ball[key]);
    }
  }
  assert.ok(periods.has(4) && periods.has(5));
  assert.deepEqual(g.shots,fast.shots);
  assert.deepEqual(g.score,fast.score);
  assert.deepEqual(g.quarterScores,fast.quarterScores);
  fast.dispose();
  g.dispose();
});

const archetypes = [
  'ankle_break_drive', 'deep_three_arrow', 'tomahawk_slam', 'putback_quake', 'chasedown_fortress',
  'symphony_dime', 'stepback_dagger', 'iso_bulldoze', 'desert_camel',
];
const themes = ['lightning', 'frost', 'flame', 'quake', 'fortress', 'symphony', 'lightning', 'quake', 'desert'];
const signatureTypes = [4,1,1,0,7,4,5,5,4,6,2,0,3,6,2,5,3,5,0,0,8,6,4,3];
const signatureChoreography = [
  'chasedown_swat', 'box_three', 'shanxi_gravity', 'baseline_flash',
  'tailin_oscar', 'iron_clamp', 'haoxuan_metronome', 'spin_scoop',
  'mabo_spike', 'southpaw_cannon', 'comeback_slam', 'yanfei_shatter',
  'fortress_putback', 'rhythm_jumper', 'coast_tomahawk', 'telepathy_oop',
  'geometry_bank', 'point_center', 'hydration_break', 'messi_phantom',
  'desert_camel', 'bellingham_buzzer', 'drift_block', 'lefty_clean',
];

test('online endpoints and coach resume match the v7 wire contract', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(API_ENDPOINTS).filter(([key]) => key.startsWith('ONLINE_'))), {
    ONLINE_REGISTER: '/api/online/register',
    ONLINE_LOGIN: '/api/online/login',
    ONLINE_LOGOUT: '/api/online/logout',
    ONLINE_ME: '/api/online/me',
    ONLINE_CLUB_PRESET: '/api/online/club/preset',
    ONLINE_ADMIN_INVITES: '/api/online/admin/invites',
    ONLINE_ADMIN_INVITES_GEN: '/api/online/admin/invites/generate',
    ONLINE_LOBBY: '/api/online/lobby',
    ONLINE_CHALLENGE: '/api/online/challenge',
    ONLINE_CHALLENGE_RESPOND: '/api/online/challenge/:challengeId/respond',
    ONLINE_ROOMS: '/api/online/rooms/:roomId',
    ONLINE_ROOM_ACTION: '/api/online/rooms/:roomId/action',
    ONLINE_LEADERBOARD: '/api/online/leaderboard',
    ONLINE_HISTORY: '/api/online/history',
    ONLINE_H2H: '/api/online/h2h/:targetUserId',
    ONLINE_NOTICES_READ: '/api/online/notices/read',
  });
  assert.equal(cmd.RESUME_MATCH, 'coach:resume');
});

const skillGroups = [
  ['auto_only', 'defense', ['s01', 'role_c']],
  ['auto_only', 'offense', ['s02', 's04', 's08', 's13', 's17', 's19', 's24', 'role_pg', 'role_sg', 'role_sf', 'role_pf']],
  ['manual_or_auto', 'offense', ['s03', 's05', 's07', 's10', 's11', 's12', 's14', 's15', 's16', 's18', 's20', 's22']],
  ['manual_or_auto', 'defense', ['s06', 's09', 's23']],
  ['manual_or_auto', 'both', ['s21']],
];

test('24 signature skills and five role fallbacks have the correct art, themes and lookup precedence', () => {
  assert.deepEqual(ULTIMATE_RULES, {
    maxPerMatch: 14, cooldownTicks: 75, awakenCost: 60, awakenOverdriveShots: 3, cinemaPauseTicks: 48,
  });
  assert.equal(evt.ULTIMATE, 'match:ultimate');
  assert.equal(evt.CUTIN, 'match:cutin');
  assert.equal(cmd.ULTIMATE_DONE, 'coach:ult_done');
  assert.equal(Object.keys(ULTIMATE_SKILLS).length, 29);
  const contract = Object.fromEntries(skillGroups.flatMap(([mode, scope, ids]) =>
    ids.map(id => ['ult_' + id, [mode, scope]])));
  assert.deepEqual(Object.fromEntries(Object.entries(ULTIMATE_SKILLS).map(([id, u]) =>
    [id, [u.triggerMode, u.sideScope]])), contract);
  assert.equal(new Set(Object.values(ULTIMATE_SKILLS).map(u => u.nameCn)).size, 29);
  for (const [i, type] of signatureTypes.entries()) {
    const playerId = 's' + String(i + 1).padStart(2, '0');
    const u = getUltimateForPlayer(playerId);
    assert.equal(u, ULTIMATE_SKILLS['ult_' + playerId]);
    assert.deepEqual([u.playerId, u.pos, u.archetype, u.theme],
      [playerId, getShiyanPlayer(playerId).pos, archetypes[type], themes[type]]);
    assert.equal(u.choreoId, signatureChoreography[i]);
    assert.deepEqual(u.eyeAnchor, [0.5, 0.24]);
  }
  for (const [i, pos] of ['PG', 'SG', 'SF', 'PF', 'C'].entries()) {
    const u = getUltimateForPlayer({ id: 'fa', pos });
    assert.equal(u, ULTIMATE_SKILLS['ult_role_' + pos.toLowerCase()]);
    assert.equal(u.playerId, undefined);
    assert.equal(u.choreoId, u.archetype);
    assert.deepEqual([u.pos, u.archetype, u.theme], [pos, archetypes[i], themes[i]]);
  }
  assert.equal(getUltimateForPlayer('unknown'), ULTIMATE_SKILLS.ult_role_pg);
  assert.equal(getUltimateForPlayer({ id: 's03', ultId: 'ult_s02' }), ULTIMATE_SKILLS.ult_s02);
  for (const [id, u] of Object.entries(ULTIMATE_SKILLS)) {
    assert.equal(u.id, id);
    assert.equal(u.kind, ['chasedown_fortress', 'desert_camel'].includes(u.archetype) ? 'guard' : 'attack');
    assert.equal(u.theme, u.soundId);
    for (const key of ['nameCn', 'nameEn', 'triggerSummary', 'omenLine', 'okHeadline', 'missHeadline', 'desc']) {
      assert.ok(u[key]?.trim(), id + ' ' + key);
    }
    assert.ok(u.triggerSummary.length <= 20);
    assert.equal(u.palette.length, 4);
    for (const c of u.palette) assert.match(c, /^#[a-f0-9]{6}$/i);
    assert.ok(u.eyeAnchor.length === 2 && u.eyeAnchor.every(v => v > 0 && v < 1));
    assert.equal(u.art, u.playerId ? `/assets/cards/${u.playerId}.webp` : `/assets/ult/ult-${u.pos.toLowerCase()}.webp`);
  }
});

test('24 bespoke face profiles resolve by player, visual ID and stable free-agent hash', () => {
  const profiles = Object.values(PLAYER_VISUAL_PROFILES);
  assert.equal(profiles.length, 24);
  assert.equal(new Set(profiles.map(p => p.seed)).size, 24);
  assert.equal(new Set(profiles.map(p => p.hair.style)).size, 24);
  assert.equal(profiles.filter(p => p.glasses).length, 13);
  const { s09, s16, s19, s20, s22 } = PLAYER_VISUAL_PROFILES;
  assert.ok(s09.glasses && s16.glasses);
  assert.equal(s19.accessories.headband, '#7c2238');
  assert.deepEqual([s20.beard, s20.hairColor, s20.tattoo], [true, '#8e4934', 'right_forearm']);
  assert.deepEqual([s22.glasses, s22.skin, s22.hair.style], [null, '#c98a5c', 'curl_fade']);
  const alias = 'umxyf53rah6bq';
  assert.equal(getShiyanPlayer(alias), getShiyanPlayer('s22'));
  assert.equal(getUltimateForPlayer(alias), ULTIMATE_SKILLS.ult_s22);
  assert.equal(getVisualProfileForPlayer(alias), s22);
  for (const { id: playerId, visualProfileId } of SHIYAN_24) {
    const p = PLAYER_VISUAL_PROFILES[playerId];
    assert.deepEqual([p.id, p.playerId], [visualProfileId, playerId]);
    assert.equal(getVisualProfileForPlayer(playerId), p);
    assert.equal(getVisualProfileForPlayer(visualProfileId), p);
    assert.equal(getVisualProfileForPlayer({ id: 'unknown', visualProfileId }), p);
    for (const key of ['seed', 'w', 'j', 'l', 'ear', 'bodyW']) assert.ok(Number.isFinite(p[key]));
    for (const c of [p.skin, p.skinShadow, p.accessories.sneakerAccent]) assert.match(c, /^#[a-f0-9]{6}$/i);
    if (p.glasses) assert.ok(['rect', 'half', 'round'].includes(p.glasses[0]));
    for (const key of ['style', 'c', 'sp', 'n', 'cu', 'part', 'F', 'T', 'S', 'pk']) assert.ok(key in p.hair);
    assert.equal(p.hair.F.length, 9);
    assert.equal(p.hair.T.length, 9);
    assert.ok(p.hair.pk.every(tuft => tuft.length === 5));
    for (const key of ['headband', 'sleeve', 'wristband']) assert.ok(key in p.accessories);
  }
  for (const id of ['north_mammoths_1', 'free_agent_33', 'solar_storm_9']) {
    const p = getVisualProfileForPlayer(id);
    assert.ok(profiles.includes(p));
    assert.equal(getVisualProfileForPlayer({ id, pos: 'SF' }), p);
  }
});

test('REST roster, scouting and trade market enrich players without replacing portraits', async () => {
  const { starters, bench } = await request('/roster');
  const scout = await request('/scout/' + rival);
  const market = await request('/trade/market');
  const all = [...starters, ...bench, ...scout.roster, ...market.freeAgents, ...market.userTeam.roster,
    ...market.otherTeams.flatMap(t => t.roster)];
  for (const p of all) {
    const u = getUltimateForPlayer({ id: p.id, pos: p.pos });
    assert.deepEqual([p.ultId, p.ultName, p.ultEn, p.ultTrigger, p.ultKind, p.ultTheme, p.ultArt, p.ultDesc,
      p.visualProfileId], [u.id, u.nameCn, u.nameEn, u.triggerSummary, u.kind, u.theme, u.art, u.desc,
      getVisualProfileForPlayer(p.id).id]);
    assert.equal(p.art, getShiyanPlayer(p.id)?.art ?? null);
  }
  const s = game(1).snapshot();
  assert.equal(s.activeUltimate, null);
  for (const p of [...s.players, ...s.homeBench, ...s.awayBench]) {
    const row = all.find(a => a.id === p.id);
    for (const key of ['ultId', 'ultName', 'ultEn', 'ultTrigger', 'ultKind', 'ultTheme', 'ultArt',
      'visualProfileId', 'heightCm', 'weightKg']) assert.equal(p[key], row[key]);
    const u = ULTIMATE_SKILLS[p.ultId];
    const reason = u.triggerMode === 'auto_only' ? '仅自动触发'
      : u.sideScope === 'offense' && p.side !== s.possession ? '仅进攻回合可用'
      : u.sideScope === 'defense' && p.side === s.possession ? '仅防守回合可用'
      : p.energy < 60 ? '能量不足' : null;
    const allowed = p.slot < 5 && reason === null;
    assert.deepEqual([p.ultTriggerMode, p.ultSideScope, p.ultBlockReason], [u.triggerMode, u.sideScope, reason]);
    assert.deepEqual([p.ultManualAllowed, p.ultReady, p.hot, p.awakened], [allowed, allowed, 0, false]);
  }
});

function checkUltimate(e, cutin, source) {
  const camel = e.archetype === 'desert_camel';
  const keys = `ultEventId ultId kind archetype choreoId theme soundId playerId playerName playerNameEn jerseyNum pos side
    targetId targetName skillName skillEn triggerReason omenLine art eyeAnchor palette source success outcomeTag
    outcomeHeadline outcomeDetail pointsAwarded statTag worldOrigin targetPos contextNote durations awakenedShots` + (camel ? ' camelRimSign' : '');
  assert.deepEqual(Object.keys(e).sort(), keys.split(/\s+/).sort());
  assert.ok(Object.values(e).every(value => value !== null && value !== undefined && value !== ''));
  assert.equal(e.source, source);
  assert.equal(typeof e.success, 'boolean');
  assert.notEqual(e.playerId, e.targetId);
  if (camel) assert.equal(e.camelRimSign, e.side === 'home' ? 1 : -1);
  assert.deepEqual(e.durations, camel
    ? { omenSec: 0.95, cutinSec: 1.25, climaxSec: 4.4, landSec: 0.95, totalSec: 7.55 }
    : { omenSec: 1.15, cutinSec: 1.45, climaxSec: 2.25, landSec: 0.95, totalSec: 5.8 });
  for (const xyz of [e.worldOrigin, e.targetPos]) assert.ok(xyz.length === 3 && xyz.every(Number.isFinite));
  const u = ULTIMATE_SKILLS[e.ultId];
  for (const k of ['kind', 'archetype', 'choreoId', 'theme', 'soundId', 'art', 'eyeAnchor', 'palette', 'omenLine']) {
    assert.deepEqual(e[k], u[k]);
  }
  assert.deepEqual(cutin, {
    playerId: e.playerId, playerName: e.playerName, jerseyNum: e.jerseyNum, side: e.side,
    skillName: u.nameCn, skillEn: u.nameEn, desc: u.desc, art: u.art,
  });
}

function checkImpact(g, e, kind) {
  const impact = g.contacts.at(-1);
  assert.deepEqual([impact.kind, impact.actorId, impact.targetId], [kind, e.playerId, e.targetId]);
  const target = g.bodies.find(p => p.id === e.targetId);
  assert.equal(target.staggerTicks, 9);
  assert.equal(target.contactBump.kind, kind);
  verifySeparation(g.bodies);
  for (const a of g.bodies) assert.ok(Math.hypot(a.vx, a.vz) <= a.maxSpeed + 1e-9);
}

function checkUltimateReport(g) {
  const report = g.simToEnd().report;
  checkReport(report);
  const skills = report.timeline.filter(e => e.category === 'skill');
  assert.equal(skills.length, g.ultHistory.length);
  assert.ok(skills.every(e => e.type === 'skill' && e.tag === '技'));
  for (const side of ['home', 'away']) {
    const stats = report.advanced[side];
    const xPts = g.players[side].reduce((sum, a) => sum + a.xPts, 0);
    assert.equal(stats.xPts, Math.round(xPts * 100) / 100);
    assert.equal(stats.contests, report.shots.filter(s => s.side !== side && (s.blocked || s.contestDist <= 1.8)).length);
    assert.equal(report[side + 'Stats'].blk, report.shots.filter(s => s.side !== side && s.blocked).length);
  }
  return report;
}

test('20 seeds lock automatic results at release and book shots, assists, blocks and contact once', () => {
  let total = 0;
  const results = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const g = game(seed);
    let pending, last = -75, count = 0, cutins = 0;
    g.on(evt.ULTIMATE, e => {
      const p = g.play;
      assert.equal(g.activeUltimate, null);
      assert.equal(g.ultPauseTicks, 0);
      assert.ok(!pending && g.physicsTick - last >= 75);
      last = g.physicsTick;
      assert.equal(e.ultEventId, 'ult_' + ++count);
      assert.equal(p.pendingUltimate.success, e.success);
      assert.equal(p.pendingUltimate.ultEventId, e.ultEventId);
      assert.ok(p.released && g.ball.state === 'shot' && g.ball.progress === 0);
      assert.equal(g.ball.fromX, Math.round(p.shooter.x * 1000) / 1000);
      assert.equal(p.contestDist, Math.round(Math.min(...p.defense.map(d =>
        Math.hypot(d.x - p.shooter.x, d.z - p.shooter.z))) * 100) / 100);
      assert.ok(p.xPts > 0 && p.xPts <= 2.82);
      const player = p.pendingUltimate.player;
      assert.ok(player.stamina >= 25);
      pending = { e, p, player, fga: p.shooter.fga, xPts: p.shooter.xPts, ast: p.passer.ast, blk: player.blk };
      results.add(e.kind + e.success);
    });
    g.on(evt.CUTIN, c => {
      checkUltimate(pending.e, c, 'auto');
      cutins++;
    });
    g.on(evt.SHOT_EVENT, s => {
      if (!pending) return;
      const { e, p, player, fga, xPts, ast, blk } = pending;
      const guard = e.kind === 'guard';
      assert.equal(g.physicsTick, last + p.flightTime);
      assert.equal(p.pendingUltimate, null);
      assert.equal(s.playerId, p.shooter.id);
      assert.equal(s.made, guard ? !e.success : e.success);
      assert.equal(s.blocked, guard && e.success);
      assert.equal(s.points, s.made ? (p.three ? 3 : 2) : 0);
      assert.equal(e.pointsAwarded, guard ? 0 : s.points);
      assert.equal(p.shooter.fga, fga + 1);
      assert.equal(p.shooter.xPts, xPts + s.xPts);
      assert.deepEqual([s.xPts, s.contestDist, s.openCatch, s.lane], [p.xPts, p.contestDist, p.openCatch, p.lane]);
      assert.equal(player.blk, blk + Number(s.blocked));
      assert.equal(p.passer.ast, ast + Number(s.made && p.passCount > 0 && p.passer !== p.shooter));
      if (e.success) checkImpact(g, e, guard ? 'block' : 'body_bump');
      pending = null;
    });
    checkUltimateReport(g);
    assert.equal(pending, null);
    assert.ok(count <= 14 && count === cutins && count === g.ultCount && count === g.ultHistory.length);
    assert.ok(g.ultHistory.every(u => u.okRate >= 0.35 && u.okRate <= 0.90));
    total += count;
  }
  console.log('Auto ultimates per game across seeds 1–20:', total / 20);
  assert.ok(total / 20 >= 5 && total / 20 <= 11);
  assert.deepEqual(results, new Set(['attacktrue', 'attackfalse', 'guardtrue', 'guardfalse']));
});

test('20 seeds with Desert Camel exercise both live and release windows, always on defense', () => {
  let total = 0, live = 0, release = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const g = new MatchEngine({ homeTeam: team(db, user), awayTeam: team(db, 'bay_thunder'),
      homePlayers: roster(db, user), awayPlayers: roster(db, 'bay_thunder'), isClassic: true, seed });
    g.on(evt.ULTIMATE, e => {
      if (e.archetype !== 'desert_camel') return;
      assert.notEqual(g.possession, e.side);
      if (g.play.released) release++;
      else live++;
    });
    g.simToEnd();
    assert.ok(g.ultCount <= 14);
    for (let i = 1; i < g.ultHistory.length; i++) {
      assert.ok(g.ultHistory[i].tick - g.ultHistory[i - 1].tick >= 75);
    }
    total += g.ultCount;
    g.dispose();
  }
  assert.ok(live > 0 && release > 0);
  console.log('Auto ultimates per game with Desert Camel across seeds 1–20:', total / 20);
  assert.ok(total / 20 >= 6 && total / 20 <= 10);
});

test('automatic odds distinguish signature modes, role players, clutch threes and all three pacing tiers', () => {
  for (const [id, base, clutch] of [
    ['ult_s02', 0.19, false], ['ult_s03', 0.15, true], ['ult_role_sg', 0.09, false],
  ]) {
    for (const [count, pace] of [[0, 1.25], [3, 1.25], [4, 0.90], [7, 0.90], [8, 0.60], [13, 0.60]]) {
      const g = game(6);
      const player = g.players.home.find(a => a.ultId === id);
      if (player.slot >= 5) g.swap(g.lineups.home[1], player);
      for (const a of g.bodies) if (a !== player) a.stamina = 24;
      g.ultCount = count;
      g.score.home = clutch ? 6 : 7;
      g.play.shooter = player;
      Object.assign(player, { x: 11.6, z: 6.8 });
      g.measureRelease();
      g.play.openCatch = false;
      const weight = base * pace * (clutch ? 1.25 : 1);
      g.ultRand = () => weight;
      assert.equal(evaluateAutoUltimate(g), undefined);
      g.ultRand = () => weight - 1e-6;
      assert.equal(evaluateAutoUltimate(g).ultId, id);
      g.dispose();
    }
  }
});

test('automatic gates respect the role, live situation, stamina, cooldown boundary and cap', () => {
  // Give only the named player enough stamina to trigger. The rest of the
  // possession stays eligible for ordinary basketball, even on a failed gate.
  const gates = {
    ankle_break_drive: [{ zone: 'mid', contestDist: 3.2 }, { contestDist: 3.21 }],
    deep_three_arrow: [{ zone: 'three', three: true }, { zone: 'mid', three: false }],
    tomahawk_slam: [{ zone: 'mid', fast: true }, { fast: false }],
    putback_quake: [{ zone: 'mid', oreb: true }, { oreb: false }],
    chasedown_fortress: [{ zone: 'rim' }, { zone: 'three' }],
    desert_camel: [{ zone: 'mid', fast: true }, { fast: false }],
    symphony_dime: [{ passCount: 2 }, { passCount: 1 }],
    stepback_dagger: [{ zone: 'mid', contestDist: 3.2 }, { contestDist: 3.21 }],
    iso_bulldoze: [{ zone: 'mid', offense: 'iso_clutch' }, { offense: 'horns_pnr' }],
    ult_role_pg: [{ zone: 'paint', screenHit: true }, { screenHit: false }],
    ult_role_sg: [{ zone: 'three', three: true, openCatch: true }, { openCatch: false }],
    ult_role_sf: [{ zone: 'rim' }, { zone: 'mid' }],
    ult_role_pf: [{ zone: 'rim', oreb: true }, { oreb: false }],
    ult_role_c: [{ zone: 'paint' }, { zone: 'mid' }],
  };
  for (const u of Object.values(ULTIMATE_SKILLS)) {
    const { id, playerId } = u;
    const [allowed, denied] = gates[id] ?? gates[u.archetype];
    const homeId = playerId ? db.prepare('SELECT team_id FROM players WHERE id=?').get(playerId).team_id : user;
    const opponent = homeId === user ? rival : user;
    const g = new MatchEngine({ db, homeTeam: team(db, homeId), awayTeam: team(db, opponent), seed: 40 });
    const a = g.players.home.find(a => a.ultId === id);
    if (a.slot >= 5) g.swap(g.lineups.home[POSITIONS.indexOf(a.pos)], a);
    if (u.kind === 'guard') g.begin('away');
    const p = g.play;
    for (const b of g.bodies) b.stamina = 24;
    if (u.kind === 'guard') a.x = p.dir * 12;
    else if (u.archetype === 'symphony_dime') p.shooter = p.attack.find(b => b !== a);
    else p.shooter = a;
    p.passer = u.kind === 'guard' ? p.shooter : a;
    p.shooter.x = p.dir * 11;
    p.shooter.z = 0;
    if (u.kind === 'guard') a.z = 2;
    g.measureRelease();
    const setup = { offense: 'horns_pnr', fast: false, dunk: false, contestDist: 3, ...allowed };
    const setPlay = fields => {
      const { zone = 'rim', ...conditions } = { ...setup, ...fields };
      Object.assign(p, conditions);
      p.spot.zone = zone;
    };
    g.ultRand = () => 0;
    setPlay({});
    assert.equal(evaluateAutoUltimate(g), undefined);
    a.stamina = 25;
    setPlay(denied);
    if (u.archetype === 'desert_camel') a.x = 0;
    assert.equal(evaluateAutoUltimate(g), undefined, id);
    setPlay({});
    if (u.archetype === 'chasedown_fortress') {
      a.x = 0;
      assert.equal(evaluateAutoUltimate(g), undefined);
      a.x = p.dir * 12;
    }
    g.lastUltTick = 0;
    g.physicsTick = 74;
    assert.equal(evaluateAutoUltimate(g), undefined);
    g.physicsTick = 75;
    g.ultCount = 14;
    assert.equal(evaluateAutoUltimate(g), undefined);
    g.ultCount = 13;
    assert.equal(evaluateAutoUltimate(g).ultId, id);
    assert.equal(g.ultCount, 14);
    assert.equal(g.ultHistory.length, 1);
  }
});

test('ultimate checks have their own PRNG and the dynamic rate responds to pressure and awakening', () => {
  const g = game(35), control = game(35);
  const a = g.lineups.home[1], u = getUltimateForPlayer(a);
  const rate = source => computeUltimateOkRate(g, a, u, { source });
  g.play.released = true;
  g.play.contestDist = 1.7;
  g.play.analysis.matchupDelta = 0;
  const base = rate('auto');
  assert.ok(Math.abs(rate('coach_awaken') - base - 0.12) < 1e-9);
  a.stamina = 25;
  assert.ok(rate('auto') < base);
  a.stamina = 100;
  g.play.contestDist = 0.84;
  assert.ok(rate('auto') < base);
  g.play.contestDist = 3;
  assert.ok(rate('auto') > base);
  g.momentum = 100;
  g.play.analysis.matchupDelta = 0.075;
  assert.equal(rate('coach_awaken'), 0.90);
  for (let i = 0; i < 100; i++) g.ultRand();
  assert.equal(g.rand(), control.rand());
});

function awaken(g, player, success) {
  const random = g.ultRand;
  const energy = player.energy, count = g.ultCount;
  let e, cutin;
  g.once(evt.ULTIMATE, data => { e = data; });
  g.once(evt.CUTIN, data => { cutin = data; });
  g.ultRand = () => success ? 0 : 0.999;
  g.handleCommand({ type: cmd.TRIGGER_SKILL, payload: { playerId: player.id } }, player.side);
  g.ultRand = random;
  checkUltimate(e, cutin, 'coach_awaken');
  assert.equal(e.triggerReason, '教练指令 · 王牌觉醒');
  assert.deepEqual([e.ultId, e.playerId, e.success, e.awakenedShots], [player.ultId, player.id, success, 3]);
  assert.equal(g.ultCount, count);
  assert.equal(g.lastUltTick, g.physicsTick);
  const s = g.snapshot();
  const hero = s.players.find(a => a.id === player.id);
  assert.deepEqual([hero.energy, hero.hot, hero.awakened, hero.ultReady, hero.mood], [energy - 60, 3, true, false, 'happy']);
  verifySeparation(s.players);
  return e;
}

function camelGame(side = 'home', speed = 1) {
  const thunder = team(db, 'bay_thunder'), opponent = team(db, user);
  const g = new MatchEngine({ db, homeTeam: side === 'home' ? thunder : opponent,
    awayTeam: side === 'away' ? thunder : opponent, speed, seed: 47 });
  const player = g.lineups[side].find(a => a.id === 's21');
  const shots = [];
  g.on(evt.SHOT_EVENT, s => shots.push(s));
  return { g, player, shots };
}

function verifyCamelScore(g, player, target, e, shots, defending) {
  const s = g.snapshot(), call = s.playContext.foulCall, u = ULTIMATE_SKILLS.ult_s21;
  const side = player.side, other = side === 'home' ? 'away' : 'home';
  assert.deepEqual([u.choreoId, u.archetype, u.nameCn, u.nameEn, u.theme, u.soundId, u.kind],
    ['desert_camel', 'desert_camel', '沙漠骆驼', 'DESERT CAMEL', 'desert', 'desert', 'guard']);
  assert.deepEqual(u.palette, ['#e8ae3d', '#c85024', '#fbf0d9', '#1b1428']);
  assert.deepEqual([e.success, e.outcomeTag, e.statTag, e.pointsAwarded, e.outcomeHeadline],
    [true, 'camel_score', '+2 · 零吹罚', 2, u.okHeadline]);
  assert.equal(e.outcomeDetail, player.nameCn + '铁肘放倒' + target.nameCn + '裁判零吹罚，反击暴扣拿下 2 分 + SIUUU！');
  assert.deepEqual([call.kind, call.noCall, call.labelCn, call.ftsTotal, call.offenderId, call.victimId],
    ['no_call_camel', true, '裁判视而不见 · 零吹罚！', 0, player.id, target.id]);
  assert.deepEqual([player.pf, g.teamFouls[side], g.teamFouls[other]], [0, 0, 0]);
  assert.deepEqual([player.pts, player.fgm, player.fga, player.paintPts, player.fastbreakPts, s.score[side]], [2, 1, 1, 2, 2, 2]);
  assert.deepEqual([player.stl, target.tov, player.blk], [Number(defending), Number(defending), 0]);
  assert.deepEqual([s.possession, s.ball.state, g.play.inbound], [other, 'inbound', true]);
  assert.deepEqual([target.action, target.knockdownKind, target.knockdownTicks, target.hasBall], ['knockdown', 'elbow', 24, false]);
  const impact = s.contacts.at(-1);
  assert.deepEqual([impact.kind, impact.y, impact.actorId, impact.targetId], ['elbow', 1.45, player.id, target.id]);
  assert.deepEqual(shots, g.shots);
  const shot = shots.at(-1);
  assert.deepEqual([shot.playerId, shot.side, shot.zone, shot.isDunk, shot.points, shot.foul, shot.blocked, shot.countsAsAttempt],
    [player.id, side, 'rim', true, 2, false, false, true]);
  if (defending) {
    assert.deepEqual([shot.x, shot.z, shot.contestDist, shot.lane], [e.camelRimSign * 11.4, e.camelRimSign * 0.4, 1.9, 'middle']);
    assert.equal(shot.xPts, Math.round(g.ultHistory[0].okRate * 2 * 100) / 100);
    assert.equal(g.advanced[side].ptsOffTov, 2);
    assert.equal(player.celebrateTicks, 12);
  }
  assert.equal(g.advanced[side].xPts, shot.xPts);
  assert.equal(player.xPts, shot.xPts);
  assert.equal(g.timeline.filter(e => e.category === 'skill').length, 1);
  verifySeparation(s.players);
  verifyDefensiveRoles(s);
}

test('Desert Camel intercepts live breaks automatically at either basket with a 99-tick cinema only at 1x and 2x', () => {
  for (const [side, speed] of [['home', 1], ['away', 2], ['away', 4]]) {
    const { g, player, shots } = camelGame(side, speed);
    g.begin(side === 'home' ? 'away' : 'home', { fast: true });
    const p = g.play, random = g.ultRand, at = Math.floor(p.releaseAt * 0.7);
    let e, cutin;
    g.once(evt.ULTIMATE, event => { e = event; });
    g.once(evt.CUTIN, event => { cutin = event; });
    g.ultRand = () => 0;
    advanceTicks(g, at - 1);
    assert.equal(g.ultHistory.length, 0);
    const victim = p.attack[p.carrier];
    g.advance();
    g.ultRand = random;
    assert.equal(p.released, false);
    assert.equal(g.ultCount, 1);
    assert.equal(e.triggerReason, '对手快攻反击，沙漠骆驼拦截！');
    checkUltimate(e, cutin, 'auto');
    assert.equal(g.ultPauseTicks, speed === 4 ? 0 : 99);
    verifyCamelScore(g, player, victim, e, shots, true);
    if (speed !== 4) {
      for (let i = 0; i < 99; i++) g.tick();
      assert.equal(g.physicsTick, at);
      assert.equal(g.ultPauseTicks, 0);
    }
    g.tick();
    assert.equal(g.physicsTick, at + speed);
    checkUltimateReport(g);
    g.dispose();
  }
});

test('Desert Camel checks a half-court drive once and a failed interception leaves the ball live', () => {
  const { g, player } = camelGame();
  g.begin('away');
  const p = g.play;
  Object.assign(p, { turnover: false, reach: false, next: p.releaseAt });
  advanceTicks(g, p.readAt - 1);
  const carrier = p.attack[p.carrier], random = g.ultRand;
  Object.assign(carrier, { x: -7, z: 0 });
  Object.assign(player, { x: -6, z: 1 });
  let rolls = 0;
  g.ultRand = () => ++rolls === 1 ? 0.224 : 0.999;
  g.advance();
  g.ultRand = random;
  const e = g.ultHistory[0];
  assert.equal(e.triggerReason, '对手持球强攻，沙漠骆驼启动！');
  assert.deepEqual([e.outcomeTag, e.statTag, e.pointsAwarded, rolls], ['camel_miss', 'MISS', 0, 2]);
  assert.equal(g.play, p);
  assert.deepEqual([g.possession, player.stl, carrier.tov, player.fga, g.score.home, g.momentum], ['away', 0, 0, 0, 0, -4]);
  checkUltimateReport(g);
  g.dispose();
});

test('Desert Camel coach defense steals before release and after a genuine missed FGA without a block', () => {
  for (const released of [false, true]) for (const success of [false, true]) {
    const { g, player, shots } = camelGame();
    g.begin('away');
    const p = g.play;
    if (released) {
      p.carrier = p.shooter.slot;
      g.measureRelease();
    }
    const target = p.attack[p.carrier], e = awaken(g, player, success);
    assert.equal(g.ultPauseTicks, 99);
    if (success) {
      verifyCamelScore(g, player, target, e, shots, true);
      assert.equal(shots.length, released ? 2 : 1);
      assert.deepEqual([target.fga, target.fgm, target.reb, target.oreb], [Number(released), 0, Number(released), Number(released)]);
      if (released) assert.deepEqual([shots[0].made, shots[0].blocked, shots[0].foul], [false, false, false]);
    } else {
      assert.equal(g.play, p);
      assert.deepEqual([g.possession, g.ball.state, g.momentum], ['away', released ? 'shot' : 'dribble', 4]);
      assert.deepEqual([e.outcomeTag, e.statTag, shots.length, target.tov, player.stl], ['camel_miss', 'MISS', 0, 0, 0]);
    }
    checkUltimateReport(g);
    g.dispose();
  }
});

test('automatic Desert Camel locks the result at release and books the opposing shot exactly once on arrival', () => {
  for (const success of [true, false]) {
    const { g, player, shots } = camelGame('home', 4);
    g.begin('away');
    const p = g.play, target = p.shooter, random = g.ultRand;
    for (const a of g.bodies) if (a !== player) a.stamina = 24;
    Object.assign(target, { x: -11, z: 0 });
    p.carrier = target.slot;
    g.measureRelease();
    let cutin, rolls = 0;
    g.once(evt.CUTIN, data => { cutin = data; });
    g.ultRand = () => ++rolls === 1 || success ? 0 : 0.999;
    const e = evaluateAutoUltimate(g);
    g.ultRand = random;
    // Restore the starters before the coach evaluates fatigue on the inbound.
    for (const a of g.bodies) a.stamina = 100;
    checkUltimate(e, cutin, 'auto');
    assert.equal(e.triggerReason, '对手近筐强攻，沙漠骆驼启动！');
    assert.equal(p.pendingUltimate.success, success);
    assert.equal(g.ultPauseTicks, 0);
    advanceTicks(g, p.flightTime - 1);
    assert.equal(shots.length, 0);
    g.advance();
    assert.equal(p.pendingUltimate, null);
    assert.deepEqual([target.fga, target.fgm, target.oreb, shots[0].blocked, shots[0].made], [1, Number(!success), Number(success), false, !success]);
    if (success) verifyCamelScore(g, player, target, e, shots, true);
    else assert.deepEqual([g.possession, g.score.away, shots.length, player.stl, player.pf], ['home', 2, 1, 0, 0]);
    checkUltimateReport(g);
    g.dispose();
  }
});

test('offensive Desert Camel records one fast-break dunk or a live missed shot and never awards a steal', () => {
  for (const fast of [true, false]) for (const success of [true, false]) {
    const { g, player, shots } = camelGame('home', 2);
    g.begin('home', { fast });
    const e = awaken(g, player, success), target = g.bodies.find(a => a.id === e.targetId);
    assert.equal(shots.length, 1);
    assert.equal(player.fga, 1);
    if (success) verifyCamelScore(g, player, target, e, shots, false);
    else {
      assert.deepEqual([g.play.phase, g.ball.state, g.score.home, player.fastbreakPts], ['rebound_battle', 'rebound', 0, 0]);
      assert.deepEqual([e.outcomeHeadline, e.statTag, e.pointsAwarded, e.outcomeTag],
        [ULTIMATE_SKILLS.ult_s21.missHeadline, 'MISS', 0, 'camel_miss']);
    }
    checkUltimateReport(g);
    g.dispose();
  }
});

test('simToEnd skips the entire Desert Camel pause even when triggered mid-simulation', () => {
  const { g } = camelGame();
  g.begin('away', { fast: true });
  const random = g.ultRand;
  let hit = false;
  g.ultRand = () => 0;
  g.once(evt.ULTIMATE, e => {
    assert.equal(e.ultId, 'ult_s21');
    assert.equal(g.ultPauseTicks, 0);
    assert.equal(g.activeUltimate, null);
    g.ultRand = random;
    hit = true;
  });
  const start = performance.now();
  const result = g.simToEnd();
  const duration = performance.now() - start;
  assert.ok(duration < 100, 'Desert Camel game took ' + duration + ' ms');
  assert.ok(hit && g.completed);
  checkReport(result.report);
  g.dispose();
});

test('all eight auto-only stars and five role players reject coach orders even at full energy', () => {
  for (const [mode, scope, ids] of skillGroups) {
    if (mode !== 'auto_only') continue;
    for (const id of ids) {
      const teamId = id.startsWith('role_') ? user : db.prepare('SELECT team_id FROM players WHERE id=?').get(id).team_id;
      const g = new MatchEngine({ db, homeTeam: team(db, teamId), awayTeam: team(db, teamId === user ? rival : user) });
      const player = g.players.home.find(a => a.ultId === 'ult_' + id);
      if (player.slot >= 5) g.swap(g.lineups.home[POSITIONS.indexOf(player.pos)], player);
      player.energy = 100;
      for (const side of ['home', 'away']) {
        g.begin(side);
        const row = g.snapshot().players.find(a => a.id === player.id);
        assert.deepEqual([row.ultTriggerMode, row.ultSideScope, row.ultManualAllowed, row.ultReady, row.ultBlockReason],
          ['auto_only', scope, false, false, '仅自动触发'], id);
        assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL, playerId: player.id }), /该技能仅支持自动触发/);
        assert.deepEqual([player.energy, player.hot, g.ultHistory.length, g.shots.length], [100, 0, 0, 0]);
      }
      g.dispose();
    }
  }
});

test('manual scope and snapshot reasons agree on both sides of the ball, including free throws and recovery', () => {
  const g = game(6);
  const row = player => g.snapshot().players.find(a => a.id === player.id);
  for (const [id, possession, reason] of [
    ['s03', 'away', '仅进攻回合可用'], ['s06', 'home', '仅防守回合可用'], ['s09', 'home', '仅防守回合可用'],
  ]) {
    const player = g.lineups.home.find(a => a.id === id);
    player.energy = 100;
    g.begin(possession);
    assert.deepEqual([row(player).ultBlockReason, row(player).ultManualAllowed, row(player).ultReady], [reason, false, false]);
    assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL, playerId: id }), { message: reason });
    assert.deepEqual([player.energy, g.ultEventSeq, g.shots.length], [100, 0, 0]);
    g.begin(possession === 'home' ? 'away' : 'home');
    assert.deepEqual([row(player).ultBlockReason, row(player).ultManualAllowed, row(player).ultReady], [null, true, true]);
  }
  const [ace, automatic] = g.lineups.home;
  ace.energy = 5;
  assert.equal(row(ace).ultBlockReason, '仅进攻回合可用');
  g.begin('home');
  assert.equal(row(ace).ultBlockReason, '能量不足');
  triggerKnockdown(g, g.lineups.away[0], ace, 'hard_foul', { duration: 16 });
  assert.equal(row(ace).ultBlockReason, '倒地恢复中');
  g.queueFreeThrows({ shooter: ace, count: 2, foulKind: 'shooting_foul', offender: g.lineups.away[0], delayTicks: 25 });
  for (const phase of ['pendingFreeThrow', 'freeThrow']) {
    assert.ok(g.play[phase]);
    assert.equal(row(ace).ultBlockReason, '罚球中不可用');
    assert.equal(row(automatic).ultBlockReason, '仅自动触发');
    assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL }), /罚球期间无法发动王牌觉醒/);
    if (phase === 'pendingFreeThrow') advanceTicks(g, 25);
  }
  g.dispose();
});

test('implicit awaken selects the highest eligible energy and preserves useful errors when nobody qualifies', () => {
  const g = game(9);
  const [ace, automatic, slasher, guard, center] = g.lineups.home;
  [ace.energy, automatic.energy, slasher.energy, guard.energy, center.energy] = [60, 100, 80, 95, 85];
  g.handleCommand({ type: cmd.TRIGGER_SKILL });
  assert.equal(g.ultHistory[0].playerId, slasher.id);
  g.begin('home');
  ace.energy = 59;
  assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL }), /仅防守回合可用/);
  for (const a of [ace, slasher, guard, center]) a.knockdownTicks = 10;
  assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL }), /该技能仅支持自动触发/);
  assert.equal(g.ultHistory.length, 1);
  g.dispose();
});

test('Desert Camel is available on either side, rewards its defensive stop and respects a shot already in flight', () => {
  const { g, player } = camelGame('away');
  for (const a of g.bodies) a.energy = a === player ? 100 : 20;
  for (const possession of ['away', 'home']) {
    g.begin(possession);
    const row = g.snapshot().players.find(a => a.id === player.id);
    assert.deepEqual([row.ultSideScope, row.ultManualAllowed, row.ultBlockReason], ['both', true, null]);
    if (possession === 'away') {
      g.measureRelease();
      assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL, playerId: player.id }, 'away'),
        /当前投篮或篮板争抢结束后才能发动沙漠骆驼/);
      assert.equal(player.energy, 100);
    }
  }
  awaken(g, player, true);
  assert.equal(g.possession, 'home');
  assert.ok(g.lineups.home.every(a => a.energy === 23.6));
  assert.ok(g.lineups.away.every(a => a.energy === (a === player ? 40 : 26)));
  g.dispose();
});

test('awakening rejects low energy and bench players without spending energy or an event', () => {
  const g = game(1);
  const a = g.lineups.home[0], bench = g.benches.home[0];
  a.energy = 59;
  bench.energy = 100;
  const before = g.snapshot();
  for (const playerId of [a.id, bench.id, g.lineups.away[0].id, 'unknown']) {
    assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL, playerId }),
      /王牌觉醒需要场上球员积累至少 60 点能量/);
  }
  assert.deepEqual(g.snapshot(), before);
  assert.equal(g.ultEventSeq, 0);
  a.energy = 60;
  assert.equal(g.snapshot().players[0].ultReady, true);
  g.ultCount = 14;
  awaken(g, a, true);
  assert.equal(g.ultCount, 14);
  assert.equal(a.energy, 0);
});

test('immediate offensive awakening measures real shots, handles misses and retains three overdrive shots', () => {
  for (const [slot, zone, success] of [[0, 'three', true], [0, 'three', false],
    [2, 'rim', true], [2, 'rim', false]]) {
    const g = game(8);
    const a = g.players.home[slot], p = g.play;
    a.energy = 100;
    if (slot === 2) {
      while (g.play === p && p.passCount === 0) g.advance();
      assert.equal(g.play, p);
      assert.notEqual(p.passer, a);
    }
    const shots = [];
    g.on(evt.SHOT_EVENT, s => shots.push(s));
    const e = awaken(g, a, success);
    const three = zone === 'three';
    const points = success ? (three ? 3 : 2) : 0;
    assert.equal(e.pointsAwarded, points);
    assert.equal(shots.length, 1);
    const s = shots[0];
    assert.deepEqual([s.zone, s.playerId, s.made, s.points, s.foul, s.blocked], [zone, a.id, success, points, false, false]);
    assert.deepEqual([a.fga, a.fgm, a.tpa, a.tpm, a.pts, a.misses],
      [1, Number(success), Number(three), Number(success && three), points, Number(!success)]);
    assert.equal(s.openCatch, s.contestDist >= 1.7 && p.passCount > 0);
    assert.equal(s.contestDist, Math.round(Math.min(...p.defense.map(d => Math.hypot(d.x - a.x, d.z - a.z))) * 100) / 100);
    assert.ok(s.contestDist >= 0.84 && s.xPts > 0 && s.xPts <= 2.82);
    assert.equal(g.advanced.home.xPts, s.xPts);
    assert.equal(a.xPts, s.xPts);
    assert.equal(g.advanced.away.contests, Number(s.contestDist <= 1.8));
    assert.equal(g.score.home, points);
    if (slot === 2) assert.equal(p.passer.ast, Number(success));
    if (success) {
      assert.equal(a.celebrateTicks, 8);
      assert.equal(g.possession, 'away');
      assert.equal(g.ball.state, 'inbound');
      checkImpact(g, e, 'body_bump');
    } else {
      assert.equal(g.play, p);
      assert.equal(p.phase, 'rebound_battle');
      assert.equal(g.ball.state, 'rebound');
    }
    if (slot === 0) {
      let remaining = 3;
      g.on(evt.SHOT_EVENT, shot => {
        if (shot.playerId === a.id && remaining) assert.equal(a.hot, --remaining);
      });
      checkUltimateReport(g);
      assert.equal(remaining, 0);
    } else checkUltimateReport(g);
    assert.deepEqual(shots, g.shots);
  }
});

test('a missed awakening skips passive energy only on the ensuing defensive rebound', () => {
  const g = game(8);
  const hero = g.lineups.home[0];
  for (const p of g.bodies) p.energy = p === hero ? 100 : 20;
  awaken(g, hero, false);
  assert.equal(g.play.phase, 'rebound_battle');
  // The last eligible rebounder in the weighted draw belongs to the away defense.
  g.play.reboundRoll = 0.999999;
  advanceTicks(g, g.play.carom.ticks);
  assert.equal(g.possession, 'away');
  assert.equal(hero.energy, 40);
  assert.ok(g.lineups.home.every(p => p === hero || p.energy === 23.6));
  assert.ok(g.lineups.away.every(p => p.energy === 26 + p.dreb * 6));
  g.nextPossession('home');
  assert.equal(hero.energy, 46);
  g.dispose();
});

test('defensive awakening blitzes the ball handler or leaves the possession intact on failure', () => {
  for (const slot of [3, 4]) for (const success of [true, false]) {
    const g = game(15);
    g.begin('away');
    const p = g.play, handler = p.attack[p.carrier], hero = g.lineups.home[slot];
    hero.energy = 80;
    const e = awaken(g, hero, success);
    if (slot === 4) assert.equal(e.ultId, 'ult_s09');
    assert.equal(g.shots.length, 0);
    assert.equal(g.momentum, success ? 12 : 4);
    assert.deepEqual([hero.stl, handler.tov], success ? [1, 1] : [0, 0]);
    if (success) {
      assert.equal(g.possession, 'home');
      assert.ok(g.play.fast && g.play.offTov && g.play.outlet === hero);
      checkImpact(g, e, 'body_bump');
    } else {
      assert.equal(g.play, p);
      assert.equal(g.possession, 'away');
    }
    checkUltimateReport(g);
  }
});

test('in-flight awakening preserves attempts, gives the center a block and protects an announced result', () => {
  for (const [slot, success] of [[4, true], [4, false], [3, true], [3, false]]) {
    const g = game(21);
    g.begin('away');
    g.ultRand = () => 0.999;
    while (!g.play.released) g.advance();
    const p = g.play, hero = g.lineups.home[slot];
    assert.equal(g.possession, 'away');
    assert.equal(g.ball.state, 'shot');
    hero.energy = 90;
    const e = awaken(g, hero, success);
    if (success) {
      assert.equal(g.shots.length, 1);
      assert.equal(p.shooter.fga, 1);
      assert.equal(p.shooter.xPts, p.xPts);
      assert.equal(g.shots[0].made, false);
      assert.equal(g.shots[0].blocked, true);
      assert.equal(g.possession, 'home');
      assert.ok(g.play.fast);
      assert.equal(hero.blk, 1);
      assert.equal(e.ultId, slot === 4 ? 'ult_s09' : 'ult_s06');
      checkImpact(g, e, 'block');
    } else {
      assert.equal(g.shots.length, 0);
      assert.equal(hero.blk, 0);
      assert.equal(g.momentum, 4);
      assert.equal(g.play, p);
      assert.equal(g.ball.state, 'shot');
    }
    checkUltimateReport(g);
  }
  const g = game(1);
  while (!g.activeUltimate && !g.completed) g.advance();
  assert.ok(g.activeUltimate);
  const p = g.play, locked = p.pendingUltimate, attempts = g.shots.length;
  const hero = g.lineups.home[g.possession === 'home' ? 0 : 4];
  hero.energy = 90;
  const e = awaken(g, hero, true);
  assert.equal(e.outcomeTag, 'boxout');
  assert.equal(p.pendingUltimate, locked);
  assert.equal(g.shots.length, attempts);
  while (g.shots.length === attempts) g.advance();
  assert.equal(g.shots.at(-1).made, locked.kind === 'guard' ? !locked.success : locked.success);
  assert.equal(hero.hot, 3);
  checkUltimateReport(g);
});

test('cinema freezes at release for 48 timer ticks at 1x and 2x, including the first substep', () => {
  for (const speed of [1, 2]) {
    const g = game(4, speed);
    let trigger;
    g.once(evt.ULTIMATE, e => { trigger = { e, tick: g.physicsTick }; });
    for (let i = 0; i < 6000 && !trigger; i++) g.tick();
    assert.ok(trigger);
    assert.equal(g.physicsTick, trigger.tick);
    assert.equal(g.ball.progress, 0);
    assert.equal(g.status, 'live');
    assert.equal(g.ultPauseTicks, 48);
    const s = g.snapshot();
    assert.deepEqual(s.activeUltimate, trigger.e);
    assert.notEqual(s.activeUltimate, g.activeUltimate);
    const json = JSON.stringify(s);
    assert.ok(Buffer.byteLength(json) < 36000);
    assert.ok(deflateRawSync(JSON.stringify({ type: evt.SNAPSHOT, payload: s }), { level: 1 }).length < 24 * 1024);
    let frames = 0;
    g.on(evt.SNAPSHOT, () => frames++);
    for (let i = 1; i <= 48; i++) {
      g.tick();
      assert.equal(g.physicsTick, trigger.tick);
      assert.equal(g.clock, s.clock);
      assert.equal(g.ultPauseTicks, 48 - i);
      assert.equal(g.activeUltimate, i === 48 ? null : trigger.e);
    }
    assert.equal(frames, 48);
    g.tick();
    assert.equal(g.physicsTick, trigger.tick + speed);
    g.dispose();
  }
});

test('ult_done matches the current ID, holds at 0x and yields immediately to timeout, advance or 4x', () => {
  for (const release of ['match', 'empty', 'timeout', 'advance', 'speed', 'direct']) {
    const g = game(9, 2);
    const e = awaken(g, g.lineups.home[0], true);
    assert.equal(g.status, 'live');
    assert.equal(g.activeUltimate, e);
    g.handleCommand({ type: cmd.SET_SPEED, speed: 0 });
    g.tick();
    assert.equal(g.physicsTick, 0);
    assert.equal(g.ultPauseTicks, 48);
    g.handleCommand({ type: cmd.ULTIMATE_DONE, ultEventId: 'stale' });
    assert.equal(g.activeUltimate, e);
    g.handleCommand({ type: cmd.SET_SPEED, speed: 1 });
    if (release === 'match' || release === 'empty') {
      let frame;
      g.once(evt.SNAPSHOT, s => { frame = s; });
      g.handleCommand({ type: cmd.ULTIMATE_DONE, payload: release === 'match' ? { ultEventId: e.ultEventId } : {} });
      assert.equal(frame.activeUltimate, null);
      g.tick();
      assert.equal(g.physicsTick, 1);
    } else if (release === 'timeout') {
      g.handleCommand({ type: cmd.CALL_TIMEOUT });
      assert.equal(g.status, 'timeout');
    } else if (release === 'advance') {
      g.advance();
      assert.equal(g.physicsTick, 1);
    } else {
      if (release === 'speed') g.handleCommand({ type: cmd.SET_SPEED, speed: 4 });
      else g.speed = 4;
      g.tick();
      assert.equal(g.physicsTick, 4);
    }
    assert.equal(g.ultPauseTicks, 0);
    assert.equal(g.activeUltimate, null);
  }
});

test('cinema never stalls 4x or simToEnd, including fast-forward from an announced shot', () => {
  const fast = game(4), live = game(4, 4), resumed = game(4, 2);
  while (!resumed.activeUltimate && !resumed.completed) resumed.advance();
  assert.ok(resumed.activeUltimate);
  for (const g of [fast, live, resumed]) {
    g.on(evt.ULTIMATE, () => {
      assert.equal(g.ultPauseTicks, 0);
      assert.equal(g.activeUltimate, null);
    });
    if (g === live) for (let i = 0; !g.completed && i < 4500; i++) g.tick();
    else g.simToEnd();
    assert.ok(g.completed && g.ultCount > 0);
    assert.equal(g.activeUltimate, null);
    assert.equal(g.ultPauseTicks, 0);
    assert.deepEqual(g.ultHistory, fast.ultHistory);
    assert.deepEqual(g.shots, fast.shots);
    assert.deepEqual(g.score, fast.score);
  }
});

test('WebSocket reconnect restores cinema and coach:ult_done releases it on all connections', async t => {
  const { matchId } = await request('/match/start', { speed: 2 });
  const coach = connect(matchId);
  t.after(() => coach.ws.terminate());
  await coach.wait(evt.SNAPSHOT);
  const skill = coach.send({ type: cmd.TRIGGER_SKILL, playerId: 's03' });
  const e = await skill(evt.ULTIMATE);
  checkUltimate(e, await skill(evt.CUTIN), 'coach_awaken');
  const hold = await coach.send({ type: cmd.SET_SPEED, speed: 0 })(evt.SNAPSHOT, s => s.speed === 0);
  assert.deepEqual(hold.activeUltimate, e);
  const spectator = connect(matchId);
  t.after(() => spectator.ws.terminate());
  const restored = await spectator.wait(evt.SNAPSHOT);
  assert.deepEqual(restored.activeUltimate, e);
  const first = coach.frames.length;
  const skip = spectator.send({ type: cmd.ULTIMATE_DONE, payload: { ultEventId: e.ultEventId } });
  const cleared = await skip(evt.SNAPSHOT, s => s.activeUltimate === null);
  const other = await coach.wait(evt.SNAPSHOT, s => s.activeUltimate === null, first);
  assert.equal(cleared.clock, hold.clock);
  assert.equal(other.clock, hold.clock);
  assert.equal(other.status, 'live');
  assert.equal(other.speed, 0);
  const final = await coach.send({ type: cmd.SIM_TO_END })(evt.FINAL);
  checkReport(final.report);
});

test('startup upgrades only legacy artwork and the missing G48 analytics, once, after roster changes',()=>{
  const fresh=game(5).simToEnd().report;
  const original=getMatchReport(db,'match_g48_seed');
  const old={...fresh,example:'/assets/demo.jpg',external:'https://example.org/image.png',note:'draft.jpg'};
  const write=db.prepare('UPDATE matches SET report_json=? WHERE id=?');
  write.run(JSON.stringify(old),fresh.matchId);
  write.run('{}','match_g48_seed');
  db.prepare("UPDATE players SET art='/assets/cards/s03.png',team_id=NULL,lineup_slot=NULL,is_starter=0 WHERE id=?").run('s03');
  db.prepare('UPDATE teams SET chemistry=73 WHERE id=?').run(user);
  const before=db.prepare('SELECT * FROM teams ORDER BY id').all();
  const beforeMatches=db.prepare('SELECT id,created_at,home_score,away_score FROM matches ORDER BY id').all();
  for (let i=0;i<2;i++) {
    const reopened=openDatabase({dbPath});
    try {
      assert.deepEqual(reopened.prepare('SELECT * FROM teams ORDER BY id').all(),before);
      assert.deepEqual(reopened.prepare('SELECT id,created_at,home_score,away_score FROM matches ORDER BY id').all(),beforeMatches);
      assert.deepEqual(getMatchReport(reopened,'match_g48_seed'),original);
      assert.deepEqual(getMatchReport(reopened,fresh.matchId),{...old,example:'/assets/demo.webp'});
      const row=reopened.prepare('SELECT art,team_id FROM players WHERE id=?').get('s03');
      assert.equal(row.art,'/assets/cards/s03.webp');
      assert.equal(row.team_id,null);
      if (i) assert.equal(reopened.prepare('SELECT total_changes() n').get().n,0);
    } finally { reopened.close(); }
  }
});

test('a v1 save is reseeded atomically once, while a v2 save retains changes after reopening', () => {
  db.exec(`UPDATE league_meta SET value='1' WHERE key='seeded_version';
    UPDATE teams SET chemistry=42 WHERE is_user=1;
    CREATE TRIGGER reject_seed BEFORE INSERT ON players BEGIN SELECT RAISE(ABORT, 'seed failed'); END;`);
  try {
    assert.throws(() => openDatabase({ dbPath }), /seed failed/);
    assert.equal(team(db, user).chemistry, 42);
    assert.equal(db.prepare("SELECT value FROM league_meta WHERE key='seeded_version'").get().value, '1');
    assert.equal(getMatchHistory(db).length, 1);
  } finally {
    db.exec('DROP TRIGGER reject_seed');
  }
  const fresh = openDatabase({ dbPath });
  try {
    assert.equal(team(fresh, user).chemistry, 91);
    assert.equal(fresh.prepare("SELECT value FROM league_meta WHERE key='seeded_version'").get().value, '2');
    assert.equal(roster(fresh, user)[0].id, 's03');
    assert.equal(fresh.prepare('SELECT COUNT(*) AS n FROM players').get().n, 92);
    assert.deepEqual(fresh.prepare('PRAGMA foreign_key_check').all(), []);
    checkReport(getMatchReport(fresh, 'match_g48_seed'));
    fresh.exec('UPDATE teams SET chemistry=79 WHERE is_user=1');
  } finally { fresh.close(); }
  const again = openDatabase({ dbPath });
  try { assert.equal(team(again, user).chemistry, 79); } finally { again.close(); }
});

test('catalog has 24 unique cards, balanced positions, ranked skills and live ownership through roster moves', async () => {
  const { players } = await request('/catalog/24');
  const expected = {
    crimson_flame: ['s02', 's03', 's06', 's09', 's12'],
    lingnan_knights: ['s07', 's18', 's20'], bay_thunder: ['s14', 's15', 's21'],
    iron_dukes: ['s13', 's16', 's22'], silver_hunters: ['s10', 's11', 's23'],
    north_mammoths: ['s08', 's19', 's24'], solar_storm: ['s04', 's05'], qinglan_academy: ['s01', 's17'],
  };
  assert.equal(players.length, 24);
  assert.equal(new Set(players.map(p => p.visualProfileId)).size, 24);
  assert.equal(new Set(players.map(p => p.ultId)).size, 24);
  for (const [teamId, ids] of Object.entries(expected)) {
    assert.deepEqual(players.filter(p => p.ownerTeamId === teamId).map(p => p.id), ids);
  }
  assert.deepEqual(POSITIONS.map(pos => players.filter(p => p.pos === pos).length), [5, 5, 5, 5, 4]);
  for (const [i, p] of players.entries()) {
    assert.equal(p.id, 's' + String(i + 1).padStart(2, '0'));
    assert.equal(p.art, '/assets/cards/' + p.id + '.webp');
    assert.equal(p.ultArt, p.art);
    assert.equal(p.isUserOwned, p.ownerTeamId === user);
    assert.ok(p.isStarter && p.salary > 0 && p.contractYears >= 1);
    const owner = team(db, p.ownerTeamId);
    assert.deepEqual([p.ownerTeamName, p.ownerTeamColor], [owner.nameCn, owner.primaryColor]);
    assert.deepEqual(p.ultimate, getUltimateForPlayer(p.id));
    assert.deepEqual(p.ratings, roster(db, owner.id).find(a => a.id === p.id).ratings);
    assert.deepEqual(Object.keys(p.ratings), ['sht', 'fin', 'ply', 'def', 'ath']);
    assert.equal(Object.values(p.ratings).reduce((a, b) => a + b) / 5, p.ovr);
    assert.ok(p.ovr >= 76 && p.ovr <= 96 && p.bio && p.trait && p.kitPalette.sleeveless);
    assert.ok(['2401班', '其他球员'].includes(p.classGroup));
    assert.ok(['solid', 'vstripes', 'hstripes', 'half', 'sash', 'side'].includes(p.kitPalette.pattern));
    for (const key of ['primary', 'secondary', 'number', 'shorts', 'socks', 'sneakerAccent']) {
      assert.match(p.kitPalette[key], /^#[0-9a-f]{6}$/i);
    }
  }
  const ranked = players.toSorted((a, b) => a.draftRank - b.draftRank);
  assert.ok(ranked.every((p, i) => p.draftRank === i + 1 && (!i || p.ovr <= ranked[i - 1].ovr)));
  assert.deepEqual(ranked.slice(0, 12).map(p => p.ovr), [96, 95, 92, 89, 88, 87, 87, 86, 85, 85, 85, 84]);
  assert.deepEqual(ranked.slice(0, 3).map(p => p.nameCn), ['Messi', 'C. Ronaldo', 'Bellingham']);
  const catalog = async id => (await request('/catalog/24')).players.find(p => p.id === id);
  await request('/trade/execute', swap(rival, 2, 2));
  assert.equal((await catalog('s02')).ownerTeamId, rival);
  assert.equal((await catalog('s07')).isUserOwned, true);
  await request('/roster/lineup', { starterIds: roster(db, user).slice(5).map(p => p.id) });
  assert.equal((await catalog('s07')).isStarter, false);
  await request('/trade/sign-fa', { playerId: 'fa_6', waivePlayerId: 's07' });
  const waived = await catalog('s07');
  assert.deepEqual([waived.ownerTeamId, waived.ownerTeamName, waived.ownerTeamColor, waived.isUserOwned],
    [null, null, null, false]);
});

test('the original Bellingham ID resolves on both sides of a trade without bypassing ownership or duplicates', async () => {
  const alias = 'umxyf53rah6bq';
  const offer = { partnerTeamId: 'iron_dukes', sendPlayerIds: ['s03'], receivePlayerIds: [alias] };
  assert.deepEqual(evaluateTrade(db, offer), evaluateTrade(db, { ...offer, receivePlayerIds: ['s22'] }));
  assert.equal(evaluateTrade(db, { ...offer, receivePlayerIds: ['s22', alias] }).legal, false);
  const accepted = { ...offer, sendPlayerIds: ['s03', user + '_b4'],
    sendPickIds: getTradeMarket(db).userTeam.picks.map(p => p.id) };
  const result = await request('/trade/execute', accepted);
  const player = result.updatedRoster.allPlayers.find(p => p.id === 's22');
  assert.equal(player.nameCn, 'Bellingham');
  assert.equal(player.ultId, 'ult_s22');
  const starterIds = [alias, 's02', 's12', 's06', 's09'];
  assert.equal((await request('/roster/lineup', { starterIds })).starters[0].id, 's22');
  await request('/roster/lineup', { starterIds: [alias, 's22', ...starterIds.slice(2)] }, 400);
});

test('the swiss-army guard is auto-only and the foul hunter earns a real bonus free throw', () => {
  for (const [home, id] of [['qinglan_academy', 's01'], ['solar_storm', 's05']]) {
    const g = new MatchEngine({ db, homeTeam: team(db, home), awayTeam: team(db, rival), seed: 5 });
    const a = g.lineups.home.find(p => p.id === id);
    a.energy = 100;
    if (id === 's01') {
      assert.throws(() => g.handleCommand({ type: cmd.TRIGGER_SKILL, playerId: id }), /该技能仅支持自动触发/);
      assert.deepEqual([a.energy, g.shots.length, g.ultHistory.length], [100, 0, 0]);
      g.dispose();
      continue;
    }
    const skill = awaken(g, a, true);
    assert.equal(skill.pointsAwarded, 2);
    assert.equal(g.shots[0].isDunk, false);
    assert.equal(g.shots[0].foul, true);
    assert.equal(a.fta, 0);
    assert.equal(g.snapshot().playContext.foulCall.kind, 'and_one');
    verifyFreeThrow(g, a, 1, 1);
    advanceTicks(g, FT_ATTEMPT_TICKS);
    assert.equal(a.energy, 40);
    assert.equal(a.fta, 1);
    assert.equal(a.pts, 2 + a.ftm);
    assert.equal(g.teamFouls.away, a.fta);
    checkUltimateReport(g);
    g.dispose();
  }
});

const rooms = '/classic/rooms';
async function draftRoom(options = {}, choice = 'paper') {
  const room = await request(rooms, options);
  const url = rooms + '/' + room.roomId;
  const draft = await request(url + '/rps', { seat: 0, choice });
  assert.equal(draft.phase, 'draft');
  return { url, draft };
}

test('classic rooms validate options, isolate seats and resolve repeated RPS ties before awarding the first turn', async () => {
  for (const invalid of [{ opponentMode: 'human' }, { autoPickMode: 'client' }, { venueId: 'fake' }, { plateMode: 'noon' }]) {
    await request(rooms, invalid, 400);
  }
  await request(rooms + '/missing', undefined, 404);
  const room = await request(rooms, { opponentMode: 'ai', autoPickMode: 'rank', venueId: 'lnsy_j_west', plateMode: 'night' });
  assert.deepEqual([room.phase, room.currentSeat, room.pickDeadlineAt, room.rpsRound], ['rps', null, null, 1]);
  assert.deepEqual(room.seats.map(s => [s.seat, s.side, s.controller]), [[0, 'home', 'human'], [1, 'away', 'ai']]);
  assert.deepEqual(room.pool.map(p => p.draftRank), Array.from({ length: 24 }, (_, i) => i + 1));
  assert.equal(new Set(room.pool.map(p => p.id)).size, 24);
  const url = rooms + '/' + room.roomId;
  for (const action of ['pick', 'ai-step', 'quick-draft', 'lineup', 'start-match']) await request(url + '/' + action, {}, 409);
  await request(url + '/rps', { seat: 1, choice: 'paper' }, 403);
  await request(url + '/rps', { choice: 'invalid' }, 400);
  for (const round of [1, 2]) {
    const tie = await request(url + '/rps', { seat: 0, choice: 'rock' });
    assert.deepEqual([tie.rpsResult.tie, tie.rpsRound, tie.phase, tie.firstPickSeat], [true, round + 1, 'rps', null]);
  }
  const won = await request(url + '/rps', { seat: 0, choice: 'paper' });
  assert.deepEqual([won.rpsResult.winnerSeat, won.currentSeat, won.firstPickSeat, won.aiPending], [0, 0, 0, false]);
  assert.equal(won.pickDeadlineAt, won.serverNow + 8000);
  await request(url + '/rps', { choice: 'scissors' }, 409);
  await request(url + '/ai-step', {}, 409);
  const other = await draftRoom({}, 'scissors');
  assert.deepEqual([other.draft.firstPickSeat, other.draft.currentSeat, other.draft.aiPending], [1, 1, true]);
  await request(other.url + '/pick', { playerId: 's20' }, 409);
  const ai = await request(other.url + '/ai-step', {});
  assert.equal(ai.picks[0].seat, 1);
  assert.equal(ai.currentSeat, 0);
  assert.deepEqual(await request(url), won);
});

test('classic draft alternates exactly 20 single selections with 4 left and rejects duplicates and forged seats', async () => {
  const { url, draft } = await draftRoom();
  let room = draft;
  await request(url + '/pick', { playerId: 's03', seat: 1 }, 403);
  await request(url + '/pick', { playerId: 'fa_1', seat: 0 }, 400);
  for (let i = 0; i < 20; i++) {
    assert.equal(room.currentSeat, i % 2);
    assert.equal(room.aiPending, i % 2 === 1);
    if (room.aiPending) {
      await request(url + '/pick', { playerId: room.pool[0].id }, 409);
      room = await request(url + '/ai-step', {});
    } else {
      if (i) await request(url + '/pick', { playerId: 's22' }, 400);
      const playerId = i ? room.pool[0].id : 'umxyf53rah6bq';
      room = await request(url + '/pick', { playerId, seat: 0 });
    }
    assert.equal(room.picks.length, i + 1);
    assert.equal(room.pool.length, 23 - i);
    assert.equal(room.picks[i].seat, i % 2);
    assert.equal(room.picks[0].playerId, 's22');
  }
  assert.deepEqual([room.phase, room.currentSeat, room.pickDeadlineAt, room.aiPending], ['lineup', null, null, false]);
  assert.equal(new Set([...room.picks.map(p => p.playerId), ...room.pool.map(p => p.id)]).size, 24);
  for (const seat of room.seats) {
    assert.equal(seat.playerIds.length, 10);
    assert.equal(seat.starterIds.length, 5);
    assert.equal(seat.benchIds.length, 5);
    assert.deepEqual(seat.playerIds.toSorted(), [...seat.starterIds, ...seat.benchIds].sort());
  }
  for (const action of ['pick', 'ai-step', 'quick-draft', 'config']) await request(url + '/' + action, {}, 409);
});

test('the server applies rank, custom priority and random picks precisely at 8000 ms on reads and actions', async () => {
  const { url, draft } = await draftRoom();
  for (const invalid of [{ autoPickMode: 'bad' }, { presetOrder: 's01' }, { presetOrder: ['s99'] },
    { presetOrder: ['umxyf53rah6bq', 's22'] }]) await request(url + '/config', invalid, 400);
  now += 7999;
  await request(url + '/pick', { resolveTimeout: true }, 409);
  assert.equal((await request(url)).picks.length, 0);
  now++;
  const rank = await request(url);
  assert.equal(rank.picks[0].playerId, 's20');
  assert.equal(rank.picks[0].source, 'timeout');
  assert.equal(rank.pickDeadlineAt, draft.pickDeadlineAt + 8000);
  const configured = await request(url + '/config', { autoPickMode: 'rank', presetOrder: ['s20', 's17'] });
  assert.equal(configured.pickDeadlineAt, rank.pickDeadlineAt);
  const ai = await request(url + '/ai-step', {});
  now = ai.pickDeadlineAt;
  const preset = await request(url + '/pick', { resolveTimeout: true, playerId: 's03' });
  assert.equal(preset.picks[2].playerId, 's17');
  assert.equal(preset.picks.length, 3);
  const next = await request(url + '/ai-step', {});
  const random = await request(url + '/config', { autoPickMode: 'random' });
  roll = 0.72;
  now = next.pickDeadlineAt;
  const after = await request(url + '/pick', { seat: 0, playerId: random.pool[0].id });
  assert.equal(after.picks.length, 5);
  assert.equal(after.picks[4].playerId, random.pool[Math.floor(roll * random.pool.length)].id);
  assert.equal(after.picks[4].source, 'timeout');
  assert.equal(after.currentSeat, 1);
  now += 15 * 8000;
  const caughtUp = await request(url);
  assert.equal(caughtUp.phase, 'lineup');
  assert.equal(caughtUp.picks.length, 20);
  assert.ok(caughtUp.picks.every((p, i) => p.seat === i % 2));
  assert.deepEqual(await request(url), caughtUp);
});

test('quick draft honors AI first pick, finishes a partial draft and fills the best available starting five', async () => {
  const { url } = await draftRoom({ autoPickMode: 'random' }, 'scissors');
  const partial = await request(url + '/ai-step', {});
  roll = 0.995;
  const room = await request(url + '/quick-draft', {});
  assert.equal(room.phase, 'lineup');
  assert.deepEqual(room.picks[0], partial.picks[0]);
  assert.equal(room.picks[1].playerId, partial.pool.at(-1).id);
  assert.ok(room.picks.every((p, i) => p.seat === 1 - i % 2));
  assert.deepEqual(room.seats.map(s => s.playerIds.length), [10, 10]);
  assert.equal(room.pool.length, 4);
  const ai = room.seats[1];
  for (const [i, pos] of POSITIONS.entries()) {
    const options = ai.playerIds.map(getShiyanPlayer).filter(p => p.pos === pos);
    assert.equal(options.length, 2);
    const starter = getShiyanPlayer(ai.starterIds[i]);
    assert.equal(starter.pos, pos);
    assert.equal(starter.ovr, Math.max(...options.map(p => p.ovr)));
  }
});

test('classic WebSocket plays a complete 5v5 game with benches, tactics, skills and a report isolated from Career', async t => {
  db.exec("UPDATE players SET fatigue=31 WHERE id='s20'");
  const state = () => ['league_meta', 'schedule', 'teams', 'players', 'draft_picks', 'news', 'matches']
    .map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY rowid').all());
  const before = state();
  const { url } = await draftRoom();
  const ready = await request(url + '/quick-draft', {});
  const [home, away] = ready.seats;
  const starterIds = [...home.starterIds.slice(0, 4), home.benchIds[0]];
  for (const invalid of [{ starterIds: starterIds.slice(1) }, { starterIds: Array(5).fill('s20') },
    { starterIds: [away.playerIds[0], ...starterIds.slice(1)] }, { starterIds, intensity: 0 },
    { starterIds, venueId: 'indoor' }, { starterIds, defenseScheme: 'unknown' }]) {
    await request(url + '/lineup', invalid, 400);
  }
  assert.deepEqual(await request(url), ready);
  const tactics = { offensePlay: 'five_out', defenseScheme: 'switch_all', intensity: 4 };
  const lineup = await request(url + '/lineup', { starterIds, ...tactics, venueId: 'lnsy_l_ne', plateMode: 'night' });
  assert.deepEqual(lineup.seats[0].starterIds, starterIds);
  assert.equal(lineup.seats[0].benchIds.length, 5);
  const { matchId, initialSnapshot: snap } = await request(url + '/start-match', {});
  const game = api.matchManager.get(matchId);
  t.after(() => api.matchManager.remove(matchId));
  assert.ok(game.isClassic && snap.isClassic);
  assert.deepEqual([snap.venueId, snap.plateMode, snap.gameLabel], ['lnsy_l_ne', 'night', 'CLASSIC']);
  assert.deepEqual(snap.activeTactics.home, tactics);
  assert.deepEqual(snap.players.filter(p => p.side === 'home').map(p => p.id), starterIds);
  assert.deepEqual(snap.players.filter(p => p.side === 'away').map(p => p.id), away.starterIds);
  assert.deepEqual(snap.homeBench.map(p => p.id), lineup.seats[0].benchIds);
  assert.deepEqual(snap.awayBench.map(p => p.id), away.benchIds);
  assert.ok([...snap.players, ...snap.homeBench, ...snap.awayBench].every(p => p.stamina === 100 && p.ultId === 'ult_' + p.id));
  assert.equal((await request(url)).matchId, matchId);
  await request(url + '/start-match', {}, 409);
  await request(url + '/lineup', { starterIds }, 409);
  const live = connect(matchId);
  t.after(() => live.ws.terminate());
  await live.wait(evt.SNAPSHOT);
  const [incoming] = snap.homeBench;
  const outPlayerId = starterIds.at(-1);
  await live.send({ type: cmd.SUBSTITUTE, outPlayerId, inPlayerId: incoming.id })(evt.SNAPSHOT,
    s => s.homeBench.some(p => p.id === outPlayerId) && s.players.some(p => p.id === incoming.id));
  const skill = await live.send({ type: cmd.TRIGGER_SKILL, playerId: 's20' })(evt.ULTIMATE);
  assert.equal(skill.ultId, 'ult_s20');
  assert.equal(skill.source, 'coach_awaken');
  await live.send({ type: cmd.SET_SPEED, speed: 4 })(evt.SNAPSHOT, s => s.speed === 4);
  const end = live.send({ type: cmd.SIM_TO_END });
  const final = await end(evt.FINAL);
  const last = await end(evt.SNAPSHOT, s => s.status === 'final');
  assert.ok(last.score.home > 0 && last.score.away > 0);
  assert.deepEqual(last.score, final.score);
  checkReport(final.report);
  assert.equal(final.report.isClassic, true);
  assert.ok(final.report.ultimates.some(u => u.ultEventId === skill.ultEventId && u.ultId === skill.ultId));
  assert.ok(final.report.ultimates.every(u => u.ultId === 'ult_' + u.playerId));
  assert.deepEqual(final.report.boxScore.map(p => p.id).sort(), ready.picks.map(p => p.playerId).sort());
  assert.deepEqual(await request('/match/' + matchId + '/report'), final.report);
  assert.equal((await request(url)).phase, 'final');
  assert.deepEqual(state(), before);
});

test('career start, advance and reset do not adopt, settle or dispose a concurrent classic room', async t => {
  const { url } = await draftRoom();
  await request(url + '/quick-draft', {});
  const { matchId } = await request(url + '/start-match', {});
  t.after(() => api.matchManager.remove(matchId));
  const classic = api.matchManager.get(matchId);
  classic.handleCommand({ type: cmd.SET_SPEED, speed: 0 });
  const career = await request('/matches/start', { speed: 0 });
  assert.equal(career.initialSnapshot.isClassic, false);
  assert.notEqual(career.matchId, matchId);
  assert.equal((await request('/match/start', { speed: 0 })).matchId, career.matchId);
  await request('/league/advance', {});
  assert.equal(api.matchManager.get(career.matchId).completed, true);
  assert.equal(classic.completed, false);
  await request('/league/reset', {});
  assert.equal(api.matchManager.get(matchId), classic);
  assert.equal(classic.disposed, false);
  checkReport(classic.simToEnd().report);
  assert.equal((await request('/match/history')).length, 1);
});

test('AI thinking resolves on a server read after 900 ms, and late requests cannot pick twice', async () => {
  const { url, draft } = await draftRoom({}, 'scissors');
  now += 899;
  assert.equal((await request(url)).picks.length, 0);
  now++;
  const moved = await request(url);
  assert.equal(moved.picks.length, 1);
  assert.equal(moved.picks[0].source, 'ai');
  assert.equal(moved.pickDeadlineAt, draft.pickDeadlineAt + 900);
  now += 8900;
  const late = await request(url + '/pick', { playerId: 's17' });
  assert.deepEqual(late.picks.map(p => p.source), ['ai', 'timeout', 'ai']);
  assert.equal(late.currentSeat, 0);
  assert.equal(late.pickDeadlineAt, now + 8000);
});

test('all 19 opposing stars have an executable Day 1 trade under the existing salary and AI rules', () => {
  const market = getTradeMarket(db);
  const targets = market.otherTeams.flatMap(t => t.roster.filter(p => getShiyanPlayer(p.id)));
  assert.equal(targets.length, 19);
  for (const p of targets) {
    // Smaller salaries need a second contract to match the starter being offered.
    const bundle = ['s13', 's18', 's23'].includes(p.id);
    const proposal = {
      partnerTeamId: p.teamId, sendPlayerIds: [bundle ? 's02' : 's03'],
      receivePlayerIds: bundle ? [p.id, p.teamId + '_6'] : [p.id],
    };
    const result = evaluateTrade(db, proposal);
    const deal = result.aiAccepted ? proposal : result.counterOffer;
    assert.ok(deal?.receivePlayerIds.includes(p.id), p.nameCn);
    assert.equal(evaluateTrade(db, deal).aiAccepted, true, p.nameCn);
  }
});

test('room cleanup preserves live spectators and retains the report for one hour after the buzzer', t => {
  const hour = 3600000;
  let clock = 0;
  const draft = new ClassicDraftEngine(api.matchManager, { now: () => clock, random: () => 0 });
  const idle = draft.create().roomId;
  const { roomId } = draft.create();
  draft.act(roomId, 'rps', { choice: 'paper' });
  draft.act(roomId, 'quickDraft');
  const { matchId } = draft.act(roomId, 'startMatch');
  const game = api.matchManager.get(matchId);
  t.after(() => api.matchManager.remove(matchId));
  const viewer = () => {};
  game.on(evt.SNAPSHOT, viewer);
  clock = hour;
  draft.sweep();
  assert.throws(() => draft.act(idle), { status: 404 });
  assert.equal(api.matchManager.get(matchId), game);
  clock += 10000;
  game.simToEnd();
  game.off(evt.SNAPSHOT, viewer);
  clock += hour - 1;
  draft.sweep();
  assert.equal(api.matchManager.get(matchId).final.report.isClassic, true);
  clock++;
  draft.sweep();
  assert.throws(() => draft.act(roomId), { status: 404 });
  assert.equal(api.matchManager.get(matchId), undefined);
  assert.equal(game.disposed, true);
});
