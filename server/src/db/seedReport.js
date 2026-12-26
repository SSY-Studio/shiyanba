import { blankStats, buildReport, other } from '../engine/report.js';
import { initAnalytics, laneFor, samplePressure, shotQuality, trackLead, trackShot } from '../engine/analytics.js';
import { analyze, clamp } from '../engine/tacticsMath.js';
import { COURT_SIM, PHYSICS_SIM } from '../../../shared/basketball-constants.js';

// Historical G48 box lines. Only the 48 broadcast camera selections are archived.
const homeLines = [
  // FG, FGA, 3P, 3PA, FT, FTA, REB, ORB, AST, STL, BLK, TO, PF, MIN, paint, break
  [11,20,4,8,4,5,6,1,11,3,0,3,2,37,12,6],[8,16,5,10,1,1,4,0,3,2,0,2,1,35,4,3],
  [6,12,1,3,1,2,7,2,3,1,1,2,3,32,10,4],[3,6,0,1,2,2,11,4,2,0,1,1,4,30,6,0],
  [7,10,0,0,2,4,12,3,2,0,4,2,3,34,14,0],[2,5,0,2,0,0,1,0,4,1,0,1,1,14,2,2],
  [2,5,2,4,0,0,1,0,1,0,0,0,2,16,0,0],[1,4,0,2,0,0,2,0,0,1,0,0,1,14,2,0],
  [1,3,0,0,0,0,3,1,0,0,0,0,1,13,2,0],[2,3,0,0,0,0,3,1,2,0,1,1,2,15,4,0],
];
const awayLines = [
  [9,19,3,8,3,4,4,1,8,2,0,4,3,36,6,4],[7,17,4,10,2,2,4,0,4,1,0,2,2,34,4,3],
  [6,13,2,5,2,2,6,2,3,1,1,2,2,33,8,2],[5,11,0,2,2,3,9,3,1,0,2,1,4,30,10,0],
  [4,9,0,0,1,2,10,4,3,1,1,2,5,29,8,0],[2,5,1,3,1,2,2,0,3,0,0,1,2,16,2,0],
  [2,5,1,3,0,0,2,1,0,1,0,1,1,14,2,2],[2,4,0,2,0,0,1,0,1,0,0,1,2,16,4,0],
  [1,3,0,1,1,2,4,2,1,0,0,0,2,15,2,0],[1,3,0,0,0,0,4,1,1,0,1,1,1,17,2,0],
];

function box(players, lines) {
  return players.map((player,i) => {
    const [fgm,fga,tpm,tpa,ftm,fta,reb,oreb,ast,stl,blk,tov,pf,min,paintPts,fastbreakPts] = lines[i];
    return { ...player,...blankStats(),fgm,fga,tpm,tpa,ftm,fta,reb,oreb,dreb:reb-oreb,ast,stl,blk,
      tov,pf,min,paintPts,fastbreakPts,pts:2*fgm+tpm+ftm };
  });
}

// Ten-second scoring runs reconstructed to the archived quarter totals.
const runs = [
  [3,-2,2,2,-3,-2,3,-3,2,-2,3,-4,4,-3,3,-2,4,-3],
  [-4,2,-3,3,-3,4,-4,2,-2,3,-3,4,-4,3,-3,3,-3,3],
  [-3,-2,3,2,-4,3,-3,2,-3,3,-4,2,-2,3,-3,2,-2,4],
  [-2,3,-3,-2,4,2,-3,3,3,-4,2,-2,3,3,-3,4,-3,4],
];

function seedPressure(game) {
  const scores = [];
  for (let i=0; i<72; i++) {
    const delta = runs[Math.floor(i/18)][i%18];
    const side = delta>0?'home':'away';
    game.quarter = 1+Math.floor(i/18);
    game.elapsed = (i+1)*10*PHYSICS_SIM.tickHz;
    game.momentum = clamp(game.momentum*0.78 + delta*9,-100,100);
    game.score[side] += Math.abs(delta);
    trackLead(game);
    const icon = i===9 || i===66 ? 'timeout' : i===52 || i===63 ? 'run'
      : Math.abs(delta)===3 ? '3pt' : i%7===0 ? 'dunk' : i%5===0 ? 'foul' : undefined;
    samplePressure(game,icon,icon==='timeout'?other(side):side);
    scores.push({ ...game.score });
  }
  return scores;
}

export function buildPreviousGame(home,away) {
  const players = { home:box(home.players,homeLines),away:box(away.players,awayLines) };
  const shots = [], timeline = [];
  const quarterScores = { home:[26,27,24,31],away:[24,29,26,22] };
  const teams = { home:home.team,away:away.team };
  const game = { teams,players,quarterScores,shots,timeline,score:{home:0,away:0},remaining:0,momentum:0,
    activeTactics:teams,matchup:()=>analyze({team:home.team,lineup:players.home.slice(0,5)},
      {team:away.team,lineup:players.away.slice(0,5)},4) };
  initAnalytics(game);
  Object.assign(game.advanced.home,{ secondChancePts:15,ptsOffTov:18,screenContacts:17 });
  Object.assign(game.advanced.away,{ secondChancePts:13,ptsOffTov:14,screenContacts:14 });
  const scores = seedPressure(game);
  // Select attempts from each player's makes and misses, preserving their shot mix.
  const film = {};
  for (const side of ['home','away']) {
    const attempts = [];
    // Preserve the original broadcast's selection, zones and court coordinates.
    // Estimate the remaining attempts as well, so team xPts covers the full box.
    const count = players[side].reduce((total,p)=>total+p.fga,0);
    const frames = new Map();
    for (let i=0; i<24; i++) frames.set((i*37+5)%count,2*i+(side==='home'?1:0));
    for (const p of players[side]) {
      p.xPts = p.fta * (0.56 + 0.0038*p.ratings.sht);
      if (!p.isStarter) game.advanced[side].benchPts += p.pts;
      for (let j=0; j<p.fga; j++) {
        const three = j<p.tpa;
        const made = three ? j<p.tpm : j-p.tpa<p.fgm-p.tpm;
        const n = attempts.length;
        const index = frames.get(n) ?? n;
        const zone = three ? (index%3?'three':'corner') : (index%4===1?'mid':index%4===2?'paint':'rim');
        const contestDist = (85 + (n*61+p.jersey*7)%212) / 100;
        const openCatch = contestDist>=1.7 && n%3!==0;
        const isDunk = zone==='rim' && n%5===0;
        const skill = three || zone==='mid' ? p.ratings.sht : p.ratings.fin;
        const prob = shotQuality(zone,contestDist,skill,openCatch,n%7===0,n%9===0,isDunk);
        const xPts = Math.round(prob * (three?3:2) * 100)/100;
        p.xPts += xPts;
        if (contestDist<=1.8) game.advanced[other(side)].contests++;
        attempts.push({ p,made,three,zone,contestDist,openCatch,isDunk,xPts });
      }
      game.advanced[side].xPts += p.xPts;
    }
    film[side] = Array.from(frames.keys(),n=>attempts[n]);
  }
  for (let i=0; i<48; i++) {
    const side = i%2?'home':'away', dir = i%2?1:-1;
    const { p,made,three,zone,contestDist,openCatch,isDunk,xPts } = film[side][i>>1];
    const quarter = 1+Math.floor(i/12), clock = 171-i%12*15;
    const radius = { three:7.25,corner:6.85,mid:5.3,paint:3.3,rim:1.6 }[zone];
    const angle = zone==='corner' ? (i%2?1.5:-1.5) : Math.sin(i*3.8)*1.03;
    const x = dir*(COURT_SIM.hoopOffsetFromCenter-radius*Math.cos(angle)), z = radius*Math.sin(angle);
    const lane = laneFor(z,dir);
    game.lanes[side][lane]++;
    const points = made ? (three?3:2):0;
    shots.push({ id:`g48_${i}`,playerId:p.id,playerName:p.nameCn,jersey:p.jersey,side,made,
      points,zone,x,z,courtX:x,courtZ:z,quarter,clock,contestDist,openCatch,isDunk,xPts,lane,countsAsAttempt:true });
    trackShot(game,shots.at(-1));
    if (i%2===1) {
      const score = scores[Math.floor((i+1)*1.5)-1];
      const play = made ? (three?'接球命中三分':'切入打板得手') : '出手偏出，双方争抢篮板';
      const highlight = i%4===1 ? shots[i-1] : shots[i];
      const detail = highlight.side==='home' ? play : !highlight.made?'跳投不中，赤焰收下篮板'
        : highlight.points===3?'外线三分命中':'突破得分';
      timeline.push({ id:`play_${i}`,quarter,clock:highlight.clock,side:highlight.side,playerId:highlight.playerId,
        headline:highlight.playerName+detail,detail:`赤焰 ${score.home} 比 ${score.away} 海湾`,score:{ ...score } });
    }
  }
  timeline.unshift({ id:'tip',quarter:1,clock:180,side:'home',headline:'东场开球',detail:`${players.home[4].nameCn}跳球拨给${players.home[0].nameCn}。`,score:{home:0,away:0} });
  timeline.push({ id:'end',quarter:4,clock:0,side:'home',headline:'赤焰守住主场',detail:`${players.home[0].nameCn}全场 30 分 11 助攻，赤焰迎来三连胜。`,score:game.score });
  return buildReport({ ...game,matchId:'match_g48_seed',gameLabel:'G48',day:0,venueId:'lnsy_j_east',plateMode:'dusk' });
}
