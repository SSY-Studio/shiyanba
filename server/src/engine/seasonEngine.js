import { POSITIONS } from '../../../shared/basketball-constants.js';
import { seedLeague } from '../db/seed.js';
import { assignSlots,decode,fail,finances,meta,roster,tactics,team,teamInfo,transaction } from '../db/store.js';
import { analyze,projectMatchupWinPct,validateTactics } from './tacticsMath.js';
import { MatchEngine,seededRandom } from './matchEngine.js';

function seasonTeams(db) {
  const moraleByTeam = new Map(
    db.prepare('SELECT team_id, ROUND(AVG(morale)) AS morale FROM players WHERE team_id IS NOT NULL GROUP BY team_id')
      .all().map(r => [r.team_id, Number(r.morale)])
  );
  return db.prepare('SELECT * FROM teams').all().map(decode).map(t => {
    const gp = Math.max(1, t.wins + t.losses);
    const streakNum = Number(t.streak || 0);
    return {
      ...t,
      streakNum,
      streak: streakNum >= 0 ? `W${Math.max(1, streakNum)}` : `L${Math.abs(streakNum)}`,
      winPct: Math.round(t.wins * 1000 / gp) / 1000,
      pointDiff: Math.round((t.ptsFor - t.ptsAgainst) * 10) / 10,
      offRtg: Math.round((t.ptsFor / gp) * 10) / 10,
      defRtg: Math.round((t.ptsAgainst / gp) * 10) / 10,
      morale: moraleByTeam.get(t.id) ?? 90,
    };
  });
}

export function getMatchHistory(db) {
  return db.prepare(`SELECT id AS match_id,game_label,day,home_score,away_score,venue_id,plate_mode,created_at,
    json_extract(report_json,'$.scoreboard.homeTeam') AS home_team_json,
    json_extract(report_json,'$.scoreboard.awayTeam') AS away_team_json,
    json_extract(report_json,'$.mvp') AS mvp_json
    FROM matches WHERE status='completed' ORDER BY created_at DESC,rowid DESC`).all().map(row => {
    const m = decode(row);
    return {
      ...m,
      id: m.matchId,
      label: m.gameLabel,
      homeTeamName: m.homeTeam?.nameCn || '主队',
      awayTeamName: m.awayTeam?.nameCn || '客队',
    };
  });
}

export function getMatchReport(db,matchId) {
  const result=db.prepare('SELECT report_json FROM matches WHERE id=?').get(matchId);
  if (!result) fail('未找到该场比赛的赛后报告',404);
  return JSON.parse(result.report_json);
}

export function getLeagueState(db) {
  const details=meta(db);
  const teams=seasonTeams(db);
  const byId=new Map(teams.map(t=>[t.id,teamInfo(t)]));
  const standings=[...teams].sort((a,b)=>b.winPct-a.winPct || b.pointDiff-a.pointDiff)
    .map((t,index)=>({...t,rank:index+1}));
  const schedule=db.prepare('SELECT * FROM schedule ORDER BY day,id').all().map(decode).map(g=>({
    ...g,homeTeam:byId.get(g.homeTeamId),awayTeam:byId.get(g.awayTeamId),
  }));
  const userTeam=teams.find(t=>t.id===details.userTeamId);
  const next=schedule.find(g=>g.status==='scheduled' && g.day>=details.day &&
    [g.homeTeamId,g.awayTeamId].includes(userTeam.id));
  const nextGame=next?{...next,isHome:next.homeTeamId===userTeam.id,
    opponent:next.homeTeamId===userTeam.id?next.awayTeam:next.homeTeam}:null;
  const news=db.prepare('SELECT * FROM news ORDER BY id DESC LIMIT 24').all().map(decode);
  return { ...details,userTeam,teams,standings,schedule,nextGame,news,
    seasonCompleted:schedule.every(g=>g.status==='completed'),recentMatches:getMatchHistory(db).slice(0,8) };
}

export function getRosterPayload(db,teamId='crimson_flame') {
  const club=team(db,teamId), allPlayers=roster(db,teamId);
  const starters=allPlayers.slice(0,POSITIONS.length),bench=allPlayers.slice(POSITIONS.length);
  const next=db.prepare(`SELECT CASE WHEN home_team_id=? THEN away_team_id ELSE home_team_id END AS opponent
    FROM schedule WHERE status='scheduled' AND (home_team_id=? OR away_team_id=?) ORDER BY day LIMIT 1`)
    .get(teamId,teamId,teamId);
  const opposingTeam=next?team(db,next.opponent):club;
  const defense={team:opposingTeam,starters:roster(db,opposingTeam.id).slice(0,5)};
  return { team:club,starters,bench,allPlayers,tactics:tactics(club),salarySummary:finances(allPlayers),
    tacticsAnalysis:analyze({team:club,starters},defense) };
}

export function updateLineup(db,starterIds) {
  return transaction(db,()=>{
    const { userTeamId }=meta(db);
    const ids=roster(db,userTeamId).map(p=>p.id);
    if (!Array.isArray(starterIds) || starterIds.length!==5 || new Set(starterIds).size!==5 ||
      !starterIds.every(id=>ids.includes(id))) fail('首发必须是五名不同的本队球员');
    assignSlots(db,[...starterIds,...ids.filter(id=>!starterIds.includes(id))]);
    return getRosterPayload(db,userTeamId);
  });
}

export function updateTactics(db,options={}) {
  validateTactics(options);
  const club=team(db,meta(db).userTeamId);
  const { offensePlay,defenseScheme,intensity,venueId,plateMode }={...tactics(club),...options};
  db.prepare(`UPDATE teams SET offense_play=?,defense_scheme=?,intensity=?,venue_id=?,plate_mode=? WHERE id=?`)
    .run(offensePlay,defenseScheme,intensity,venueId,plateMode,club.id);
  return getRosterPayload(db,club.id);
}

export function getScoutReport(db,teamId) {
  const { day,userTeamId }=meta(db);
  const club=team(db,teamId);
  let seed=day;
  for (const c of teamId) seed=Math.imul(seed,31)+c.charCodeAt(0);
  const random=seededRandom(seed);
  const moods=['happy','normal','normal','angry','gloomy'];
  const players=roster(db,teamId).map(p=>({...p,mood:moods[Math.floor(random()*moods.length)]}));
  const stats=[['ath','速度'],['sht','投篮'],['def','防守'],['fin','终结'],['ply','组织']];
  const dailyModifiers=Array.from({length:3},(_,i)=>{
    const [[stat,label]]=stats.splice(Math.floor(random()*stats.length),1);
    const delta=(i===2?-1:1)*(1+Math.floor(random()*4));
    return {label,stat,delta,text:`${label} ${delta>0?'+':''}${delta}`,tone:delta>0?'buff':'debuff'};
  });
  const home={team:team(db,userTeamId),starters:roster(db,userTeamId).slice(0,5)};
  const starters=players.slice(0,5),away={team:club,starters};
  const road=!!db.prepare('SELECT 1 FROM schedule WHERE day=? AND home_team_id=? AND away_team_id=?')
    .get(day,teamId,userTeamId);
  const projectedWinPct=road ? Math.round((100-projectMatchupWinPct(away,home))*10)/10
    : projectMatchupWinPct(home,away);
  const keyThreats=[...players].sort((a,b)=>b.ovr-a.ovr).slice(0,3).map(p=>({
    ...p,playerId:p.id,reason:`${p.trait} · ${p.traitDesc}`,
    text:`#${p.jersey} ${p.nameCn} (${p.pos} OVR ${p.ovr}) · ${p.trait}：${p.traitDesc}`,
  }));
  return { team:club,starters,bench:players.slice(5),roster:players,dailyModifiers,keyThreats,
    projectedWinPct,tacticalPreview:analyze(home,away) };
}

export function advanceDay(db) {
  return transaction(db,()=>{
    const { day,maxDays }=meta(db);
    const fixtures=db.prepare("SELECT * FROM schedule WHERE day=? AND status='scheduled' ORDER BY id").all(day).map(decode);
    for (const fixture of fixtures) {
      const homeTeam=team(db,fixture.homeTeamId),awayTeam=team(db,fixture.awayTeamId);
      const match=new MatchEngine({db,fixture,homeTeam,awayTeam,autoCoach:true,
        venueId:homeTeam.isUser?homeTeam.venueId:fixture.venueId});
      try { match.simToEnd(); } finally { match.dispose(); }
    }
    if (day<maxDays) db.prepare("UPDATE league_meta SET value=? WHERE key='day'").run(String(day+1));
    return getLeagueState(db);
  });
}

export function resetLeague(db,matchManager) {
  matchManager?.dispose();
  return transaction(db,()=>{
    db.exec(`DELETE FROM news; DELETE FROM schedule; DELETE FROM matches; DELETE FROM draft_picks;
      DELETE FROM players; DELETE FROM teams; DELETE FROM league_meta;
      DELETE FROM sqlite_sequence WHERE name='news';`);
    seedLeague(db);
    return getLeagueState(db);
  });
}
