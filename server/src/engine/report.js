import { teamInfo, insert, news, transaction } from '../db/store.js';
import { liveAnalytics } from './analytics.js';

export const statKeys = ['pts','reb','oreb','dreb','ast','stl','blk','tov','pf','fgm','fga','tpm','tpa',
  'ftm','fta','paintPts','fastbreakPts','min'];
export const blankStats = () => Object.fromEntries(statKeys.map(k => [k,0]));
export const sides = ['home','away'];
export const other = side => side === 'home' ? 'away' : 'home';

export function teamStats(players) {
  const totals = blankStats();
  for (const p of players) for (const key of statKeys) totals[key] += p[key] ?? 0;
  totals.min = Math.round(totals.min*10)/10;
  totals.possessions = Math.max(1, Math.round(totals.fga + 0.44 * totals.fta - totals.oreb + totals.tov));
  totals.fgPct = totals.fga ? Math.round((totals.fgm / totals.fga) * 100) : 0;
  return totals;
}

function formatQuarterClock(quarter, clock) {
  if (typeof clock === 'string' && clock.includes(':')) return clock;
  const total = Math.max(0, Math.round(Number(clock) || 0));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  const qLabel = quarter > 4 ? `OT${quarter - 4}` : `Q${quarter || 1}`;
  return `${qLabel} ${m}:${s}`;
}

export function computePlayerRating({ pts=0, reb=0, ast=0, stl=0, blk=0, fgm=0, fga=0,
  ftm=0, fta=0, tov=0, pf=0, xPts=0 }) {
  const impact = pts + 0.92*reb + 1.4*ast + 2.1*stl + 1.8*blk - 1.15*(fga-fgm)
    - 0.8*(fta-ftm) - 1.8*tov - 0.65*pf + 0.42*(pts-xPts);
  return Math.min(9.9, Math.max(4.5, Math.round((6.5 + impact * 0.079) * 10) / 10));
}

export const ratingTier = rating => rating>=8.5?'S':rating>=7.5?'A':rating>=6.5?'B':'C';

function boxRow(p, side) {
  const { id,nameCn,nameEn,teamId,jersey,pos,art,trait,ovr,isStarter } = p;
  const stats = Object.fromEntries(statKeys.map(k => [k,p[k] ?? 0]));
  stats.min = Math.round(stats.min*10)/10;
  const rating = computePlayerRating(p);
  return {
    id, playerId:id, side, name:`#${jersey} ${nameCn}`, nameCn, playerName:nameCn, nameEn, teamId,
    jersey, num:jersey, jerseyNum:jersey, pos, art, trait, ovr, isStarter,
    ...stats, fg:`${stats.fgm}/${stats.fga}`, rtg:rating, rating, mvp:false,
    ratingTier:ratingTier(rating), xPts:Math.round(p.xPts * 100) / 100,
  };
}

function metrics(home,away) {
  const pct = (a,b) => b ? Math.round(a*1000/b)/10 : 0;
  const fields = [
    ['fgPct','投篮命中率',t => pct(t.fgm,t.fga)],['tpPct','三分命中率',t => pct(t.tpm,t.tpa)],
    ['ftPct','罚球命中率',t => pct(t.ftm,t.fta)],['reb','篮板'],['oreb','进攻篮板'],
    ['ast','助攻'],['stl','抢断'],['blk','盖帽'],['tov','失误'],['paintPts','内线得分'],
  ];
  return fields.map(([key,label,calc]) => {
    const hVal = calc ? calc(home) : home[key];
    const aVal = calc ? calc(away) : away[key];
    const unit = calc ? '%' : '';
    return {
      key, label, labelCn:label, a:hVal, b:aVal, home:hVal, away:aVal,
      fmt:unit, unit, lowerIsBetter:key==='tov',
    };
  });
}

function normalizeTimeline(timeline) {
  return (timeline || []).map(ev => {
    const cat = ev.category || 'clutch';
    const type = ev.type || (cat === 'skill' || cat === 'tactics' || cat === 'dare' ? 'skill'
      : cat === 'foul' || cat === 'turnover' ? 'foul' : 'clutch');
    const tag = ev.tag || (cat === 'skill' ? '技' : cat === 'foul' ? '犯' : cat === 'block' ? '帽'
      : cat === 'steal' ? '断' : cat === 'rebound' ? '板' : cat === 'timeout' ? '暂' : '攻');
    return {
      ...ev,
      clockSec: typeof ev.clock === 'number' ? ev.clock : ev.clockSec ?? 0,
      clock: formatQuarterClock(ev.quarter, ev.clock),
      type,
      tag,
      text: ev.text || ev.headline || ev.detail || '',
    };
  });
}

function mvpScore(p) {
  return Math.round(p.rating * 10) + Math.min(18, p.pts * 0.35 + p.ast * 0.4 + p.reb * 0.25);
}

export function buildReport(game) {
  const { matchId,gameLabel,day,venueId,plateMode,teams,players,quarterScores,shots,timeline } = game;
  const homeTeam = teamInfo(teams.home), awayTeam = teamInfo(teams.away);
  const homeStats = teamStats(players.home), awayStats = teamStats(players.away);
  const homeScore = homeStats.pts, awayScore = awayStats.pts;
  const winnerSide = homeScore>awayScore ? 'home':'away';
  const boxScoreBySide = Object.fromEntries(sides.map(side => [side,players[side].map(p => boxRow(p,side))]));
  const winners = boxScoreBySide[winnerSide];
  const scorers = winners.filter(p => p.pts > 0);
  const candidates = scorers.length ? scorers : winners;
  const regulars = candidates.filter(p => p.min >= 12);
  const [star] = (regulars.length ? regulars : candidates).toSorted((a,b) =>
    mvpScore(b)-mvpScore(a) || b.pts-a.pts || b.ast-a.ast);
  if (star) star.mvp = true;
  const boxScore = [...boxScoreBySide.home, ...boxScoreBySide.away];
  const mvp = {
    ...star,
    banner:'/assets/mvp-banner.webp',
    bannerArt:'/assets/mvp-banner.webp',
    headline:`${star.name} · 轰下 ${star.pts} 分 ${star.reb} 篮板 ${star.ast} 助攻`,
    subline:`${star.reb} REB · ${star.ast} AST · ${star.stl} STL · ${star.blk} BLK · RATING ${star.rtg.toFixed(1)}`,
  };
  const quarters = quarterScores.home.map((home,i) => ({
    label:i<4?`Q${i+1}`:`OT${i-3}`,home,away:quarterScores.away[i],
  }));
  const scoreboard = {
    matchId,gameLabel,day,venueId,plateMode,homeScore,awayScore,homeTeam,awayTeam,winnerSide,
    homeName:homeTeam.nameCn,homeEn:homeTeam.nameEn,awayName:awayTeam.nameCn,awayEn:awayTeam.nameEn,
    home:{ ...homeTeam,score:homeScore,quarters:quarterScores.home },
    away:{ ...awayTeam,score:awayScore,quarters:quarterScores.away },quarters,quarterScores,
  };
  const edge = homeStats.oreb-awayStats.oreb;
  const coachNotes = [
    `${teams[winnerSide].nameCn}赢了 ${Math.abs(homeScore-awayScore)} 分，${star.nameCn} 的 ${star.fgm} 次运动战进球撑起了进攻。`,
    `两队前场篮板 ${homeStats.oreb} 比 ${awayStats.oreb}，${edge===0?'卡位势均力敌':teams[edge>0?'home':'away'].shortCn+'多抢到 '+Math.abs(edge)+' 次二次进攻机会'}。`,
    `${homeTeam.shortCn}送出 ${homeStats.ast} 次助攻，出现 ${homeStats.tov} 次失误。${homeStats.tov>14?'下场减少横跨半场的长传，给持球人多留一个接应点。':'保持弱侧接应，继续用传切寻找空位。'}`,
  ];
  const analytics = liveAnalytics(game,homeStats,awayStats,game.matchup('home'),true);
  const { xPts,winProb,momentumSeries,attackZones,advanced,leadChanges,ties,tacticalEdge } = analytics;
  return { matchId,gameLabel,day,venueId,plateMode,scoreboard,mvp,homeStats,awayStats,
    liveAnalytics:analytics,xPts,winProb,momentumSeries,attackZones,advanced,leadChanges,ties,tacticalEdge,
    tugStats:metrics(homeStats,awayStats),shots,timeline:normalizeTimeline(timeline),boxScore,boxScoreBySide,coachNotes };
}

export function insertReport(db,report) {
  const { matchId,gameLabel,day,venueId,plateMode,scoreboard:s,mvp } = report;
  insert(db,'matches',{ id:matchId,game_label:gameLabel,day,venue_id:venueId,plate_mode:plateMode,
    home_team_id:s.homeTeam.id,away_team_id:s.awayTeam.id,home_score:s.homeScore,away_score:s.awayScore,
    quarters_json:JSON.stringify(s.quarterScores),status:'completed',mvp_player_id:mvp.id,
    report_json:JSON.stringify(report),created_at:new Date().toISOString() });
}

export function saveResult(db, report, fixture) {
  return transaction(db, () => {
    if (db.prepare('SELECT 1 FROM matches WHERE id=?').get(report.matchId)) return;
    const { scoreboard:s, mvp, gameLabel, day } = report;
    if (fixture) {
      const reversed = fixture.homeTeamId !== s.homeTeam.id;
      const row = db.prepare('SELECT status FROM schedule WHERE id=?').get(fixture.id);
      if (row?.status !== 'scheduled') throw new Error('本场赛程已结算');
      insertReport(db,report);
      // Live controls use the home side for the user's five even on road trips.
      // The fixture and home/away records always retain the schedule's orientation.
      db.prepare("UPDATE schedule SET status='completed',home_score=?,away_score=?,match_id=?,venue_id=? WHERE id=?")
        .run(reversed?s.awayScore:s.homeScore,reversed?s.homeScore:s.awayScore,report.matchId,report.venueId,fixture.id);
    } else insertReport(db,report);

    const read = db.prepare('SELECT season_stats_json FROM players WHERE id=?');
    const write = db.prepare('UPDATE players SET season_stats_json=? WHERE id=?');
    for (const side of sides) {
      const club = s[side], opponent = s[other(side)];
      const won = Number(side===s.winnerSide);
      const home = fixture ? fixture.homeTeamId===club.id : side==='home';
      db.prepare(`UPDATE teams SET wins=wins+?,losses=losses+?,pts_for=pts_for+?,pts_against=pts_against+?,
        home_wins=home_wins+?,home_losses=home_losses+?,away_wins=away_wins+?,away_losses=away_losses+?,
        streak=CASE WHEN ? THEN max(streak,0)+1 ELSE min(streak,0)-1 END WHERE id=?`)
        .run(won,1-won,club.score,opponent.score,home?won:0,home?1-won:0,home?0:won,home?0:1-won,won,club.id);
      const sideRows = report.boxScoreBySide?.[side] ?? report.boxScore.filter(p => p.side === side);
      for (const p of sideRows) {
        if (!p.min && !p.pts && !p.fga && !p.pf && !p.reb) continue;
        const season = JSON.parse(read.get(p.id).season_stats_json);
        season.gp++;
        for (const k of Object.keys(season)) if (k!=='gp') season[k] = Math.round((season[k]+p[k])*10)/10;
        write.run(JSON.stringify(season),p.id);
      }
    }
    const winner = s[s.winnerSide], loser = s[other(s.winnerSide)];
    news(db,day,'战报',`${gameLabel} ${winner.nameCn} ${winner.score} 比 ${loser.score} 力克${loser.nameCn}`,
      `${mvp.headline}，当选全场最佳。${report.coachNotes[1]}`,winner.id);
  });
}
