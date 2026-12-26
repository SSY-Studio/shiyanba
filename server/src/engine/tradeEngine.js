import { CBA_RULES, POSITIONS, canonicalPlayerId } from '../../../shared/basketball-constants.js';
import { decode,meta,news,roster,transaction,fail,assignSlots,finances,salary,money } from '../db/store.js';
import { getRosterPayload } from './seasonEngine.js';
import { clamp } from './tacticsMath.js';

const { salaryCap, luxuryTax, firstApron, minRosterSize, maxRosterSize, tradeMatchPct, tradeMatchBuffer } = CBA_RULES;
const keys = ['sendPlayerIds','receivePlayerIds','sendPickIds','receivePickIds'];

const NEED_LABELS = {
  shooting: '外线投射',
  bench_scoring: '替补火力',
  rim_protection: '内线护筐',
  playmaking: '组织控场',
  wing_defense: '侧翼铁闸',
  star_power: '王牌攻坚',
};

export function getTradeMarket(db) {
  const { userTeamId } = meta(db);
  const rawTeams = db.prepare('SELECT * FROM teams').all().map(decode);
  const teamNames = new Map(rawTeams.map(t => [t.id, t.nameCn]));
  const draftPicks = db.prepare('SELECT * FROM draft_picks ORDER BY year, round, id').all().map(row => {
    const pk = decode(row);
    return { ...pk, originTeamId: pk.originalTeamId, originTeamName: teamNames.get(pk.originalTeamId) || pk.originalTeamId };
  });
  const teams = rawTeams.map(t => {
    const players = roster(db,t.id);
    const teamNeed = (t.needs || []).map(n => NEED_LABELS[n] || n).join(' · ') || (t.strategy === 'rebuilding' ? '重建囤签' : '争冠补强');
    return { ...t,...finances(players),teamNeed,roster:players,players,picks:draftPicks.filter(p=>p.ownerTeamId===t.id) };
  });
  return { userTeam:teams.find(t=>t.id===userTeamId),otherTeams:teams.filter(t=>t.id!==userTeamId),
    freeAgents:roster(db,null),draftPicks,cbaRules:CBA_RULES };
}

function playerValue(p,club) {
  const { ovr,age,pot,ratings:r,pos } = p;
  const upside = Math.max(0,pot-ovr);
  const rebuild = club.strategy==='rebuilding', contend = club.strategy==='contending';
  const ageFactor = age<=23 ? 1.1+0.025*upside : age<=28 ? 1.05+0.012*upside
    : age<=31 ? 0.96-0.03*(age-28) : Math.max(contend?0.8:0.55,0.85-0.07*(age-31));
  const fair = 1.5+Math.max(0,ovr-68)**1.65*0.28;
  const surplus = clamp((fair-p.salary)*1.6,-45,45);
  const fit = { shooting:r.sht>=85,bench_scoring:!p.isStarter && Math.max(r.sht,r.fin)>=84,
    rim_protection:r.def>=84 && ['PF','C'].includes(pos),playmaking:r.ply>=84,
    wing_defense:r.def>=84 && ['SG','SF'].includes(pos),star_power:ovr>=89 };
  let factor = club.needs.some(n=>fit[n]) ? 1.14 : 1;
  if (rebuild && age<=24 && pot>=85) factor*=1.25;
  if (rebuild && age>=30) factor*=0.78;
  if (contend && ovr>=86) factor*=1.15;
  return Math.max(1,(0.12*Math.max(1,ovr-58)**2.15*ageFactor+surplus)*factor);
}

function checkTeam(t, sent, received, count, errors, warnings) {
  const after = money(t.payroll-sent+received);
  if (count<minRosterSize || count>maxRosterSize) errors.push(`${t.shortCn} ROSTER_BOUNDS 阵容 ${count} 人，须为 8–15 人`);
  if (after>salaryCap) {
    if (t.payroll>=firstApron || after>=firstApron) {
      if (received>sent) errors.push(`${t.shortCn} FIRST_APRON_100_PCT 第一土豪线仅允许 100% 匹配，最多换入 $${sent}M`);
    } else if (received>sent*tradeMatchPct+tradeMatchBuffer+1e-6) {
      errors.push(`${t.shortCn} SALARY_MATCH_125_PCT 超过 125% + $0.25M，最多换入 $${money(sent*tradeMatchPct+tradeMatchBuffer)}M`);
    }
  }
  if (after>=luxuryTax) warnings.push(`${t.shortCn}交易后薪资 $${after}M，达到奢侈税线`);
  return after;
}

function negotiation(market,partner) {
  const user = market.userTeam;
  const lottery = [user,...market.otherTeams].sort((a,b)=>a.wins/(a.wins+a.losses)-b.wins/(b.wins+b.losses));
  const values = new Map();
  const assets = [user.roster,partner.roster,user.picks,partner.picks].map(list=>new Map(list.map(p=>[p.id,p])));
  const core = partner.roster.reduce((a,b)=>a.ovr>=b.ovr?a:b);
  for (const p of [...user.roster,...partner.roster]) values.set(p.id,playerValue(p,partner));
  for (const p of market.draftPicks) {
    const tier = Math.floor(lottery.findIndex(t=>t.id===p.originalTeamId)/2);
    const value = (p.round===1?[165,120,82,56]:[32,24,17,12])[tier];
    values.set(p.id,value*(p.year===2028?0.92:1)*(p.round===1 && partner.strategy==='rebuilding'?1.22:1));
  }
  const total = items => items.reduce((n,p)=>n+values.get(p.id),0);

  function assess(proposal) {
    const capErrors = [], warnings = [];
    const [out,incoming,picksOut,picksIn] = keys.map((key,i) => {
      const ids = proposal[key];
      if (!Array.isArray(ids) || ids.length>assets[i].size || new Set(ids).size!==ids.length || ids.some(id=>!assets[i].has(id))) {
        capErrors.push(`OWNERSHIP ${key} 含重复或不属于该队的资产`);
        return [];
      }
      return ids.map(id=>assets[i].get(id));
    });
    if (!out.length && !incoming.length && !picksOut.length && !picksIn.length) capErrors.push('请选择交易资产');
    const userSalaryOut = salary(out), userSalaryIn = salary(incoming);
    const diff = out.length-incoming.length;
    const userPayrollAfter = checkTeam(user,userSalaryOut,userSalaryIn,user.roster.length-diff,capErrors,warnings);
    const partnerPayrollAfter = checkTeam(partner,userSalaryIn,userSalaryOut,partner.roster.length+diff,capErrors,warnings);
    const protect = incoming.includes(core) && core.ovr>=90 && core.age<=29;
    const userValueOut = money(total(out)+total(picksOut));
    const userValueIn = money(total(incoming)+total(picksIn)+(protect?values.get(core.id)*0.22:0));
    const penalty = partnerPayrollAfter>=luxuryTax && partner.payroll<luxuryTax ? 18:0;
    const fragments = protect && !out.some(p=>p.ovr>=87) && picksOut.filter(p=>p.round===1).length<2;
    const aiScore = clamp(Math.floor(55*(userValueOut-penalty)/Math.max(1,userValueIn)),0,fragments?49:100);
    const legal = !capErrors.length, aiAccepted = legal && aiScore>=55;
    const aiReason = `${partner.shortCn}总经理：` + (!legal ? capErrors.join('，') :
      fragments ? `${core.nameCn}是建队核心。没有明星球员或两枚首轮签，我们不会放人。` :
      aiAccepted ? (partner.strategy==='rebuilding'?'这笔筹码能帮我们搭好未来的阵容，成交！':'这笔交易能补上轮换缺口，握手吧！') :
      aiScore<35 ? '这点筹码连谈判桌都上不了。请拿出更有分量的回报。':'价码还差一点，再加一枚选秀权怎么样？');
    return { legal,capErrors,warnings,userPayrollBefore:user.payroll,userPayrollAfter,
      partnerPayrollBefore:partner.payroll,partnerPayrollAfter,userSalaryOut,userSalaryIn,
      userValueOut,userValueIn,aiScore,aiAccepted,aiReason,counterOffer:null };
  }
  return { assess, user, partner };
}

// Search nearby offers in increasing order of disruption. Reuse the same ownership,
// salary and GM checks as execution, including the franchise-player premium.
function counter({ assess,user,partner },p) {
  const spare = user.picks.filter(a=>!p.sendPickIds.includes(a.id));
  const extras = user.roster.filter(a=>!p.sendPlayerIds.includes(a.id)).sort((a,b)=>a.ovr-b.ovr);
  const picks = [[],...spare.map(a=>[a.id])];
  if (spare.length>1) picks.push(spare.map(a=>a.id));
  function best(candidates) {
    let offer = null, cost = Infinity;
    for (const variant of candidates) for (const add of picks) {
      const candidate = { ...p,...variant,sendPickIds:[...p.sendPickIds,...add] };
      const result = assess(candidate);
      if (!result.aiAccepted) continue;
      const premium = result.userValueOut-result.userValueIn;
      if (premium<cost) {
        cost=premium;
        offer={ ...candidate, description:`${partner.shortCn}愿意按这组筹码成交，双方薪资均合规。` };
      }
    }
    return offer;
  }
  const straight = best([{},...extras.map(a=>({ sendPlayerIds:[...p.sendPlayerIds,a.id] }))]);
  if (straight) return straight;
  const variants = [];
  for (const a of extras) {
    if (p.sendPlayerIds.length) variants.push({sendPlayerIds:[a.id,...p.sendPlayerIds.slice(1)]});
    for (const b of extras) if (a.id<b.id) variants.push({sendPlayerIds:[...p.sendPlayerIds,a.id,b.id]});
  }
  const revised = best(variants);
  if (revised) return revised;
  const alternatives = partner.roster.filter(b=>!p.receivePlayerIds.includes(b.id));
  return best(alternatives.map(b=>({ receivePlayerIds:[b.id,...p.receivePlayerIds.slice(1)] })));
}

export function evaluateTrade(db, proposal={}) {
  const market = getTradeMarket(db);
  const partner = market.otherTeams.find(t=>t.id===proposal.partnerTeamId);
  if (!partner) fail('请选择有效的交易对手');
  const p = { partnerTeamId:partner.id };
  for (const key of keys) {
    const ids = proposal[key] === undefined ? [] : proposal[key];
    p[key] = key.endsWith('PlayerIds') && Array.isArray(ids) ? ids.map(canonicalPlayerId) : ids;
  }
  const session = negotiation(market,partner);
  const result = session.assess(p);
  if (!result.aiAccepted && !result.capErrors.some(e=>e.startsWith('OWNERSHIP') || e.includes('请选择'))) {
    result.counterOffer = counter(session,p);
  }
  return result;
}

function normalize(db,teamId,benchId) {
  const pool = roster(db,teamId).filter(p=>p.id!==benchId);
  const starters = POSITIONS.map((pos,slot) => {
    const quality = p => p.ovr+(p.pos===pos?30:0)+(p.lineupSlot===slot?2:0);
    pool.sort((a,b)=>quality(b)-quality(a));
    return pool.shift().id;
  });
  assignSlots(db,[...starters,...pool.map(p=>p.id),...(benchId?[benchId]:[])]);
}

export function executeTrade(db,proposal) {
  return transaction(db, () => {
    const evaluation = evaluateTrade(db,proposal);
    if (!evaluation.aiAccepted) fail(evaluation.aiReason,400,{evaluation});
    const { day,userTeamId } = meta(db);
    const { partnerTeamId,sendPlayerIds=[],receivePlayerIds=[],sendPickIds=[],receivePickIds=[] } = proposal;
    const player = db.prepare('UPDATE players SET team_id=? WHERE id=? RETURNING name_cn');
    const pick = db.prepare('UPDATE draft_picks SET owner_team_id=? WHERE id=? RETURNING label');
    const transfer = (to,ps,ds) => [...ps.map(id=>player.get(to,canonicalPlayerId(id)).name_cn),...ds.map(id=>pick.get(to,id).label)].join('、');
    const sent = transfer(partnerTeamId,sendPlayerIds,sendPickIds);
    const received = transfer(userTeamId,receivePlayerIds,receivePickIds);
    if (sendPlayerIds.length || receivePlayerIds.length) {
      normalize(db,userTeamId);
      normalize(db,partnerTeamId);
    }
    const partner = db.prepare('SELECT name_cn FROM teams WHERE id=?').get(partnerTeamId);
    const newsItem = news(db,day,'交易',`重磅！实验赤焰飓风与${partner.name_cn}完成交易`,
      [sent && `赤焰送出${sent}`,received && `得到${received}`].filter(Boolean).join('，')+'。',userTeamId);
    return { success:true,evaluation,newsItem,updatedRoster:getRosterPayload(db,userTeamId) };
  });
}

export function signFreeAgent(db,{playerId,waivePlayerId}={}) {
  return transaction(db, () => {
    const { day,userTeamId } = meta(db);
    const fa = roster(db,null).find(p=>p.id===canonicalPlayerId(playerId));
    if (!fa) fail('该球员不在自由市场');
    const players = roster(db,userTeamId);
    const waive = players.find(p=>p.id===canonicalPlayerId(waivePlayerId));
    if (waivePlayerId!=null && !waive) fail('只能裁掉本队现役球员');
    const remaining=players.length-Number(!!waive);
    if (remaining<minRosterSize || remaining+1>maxRosterSize) fail('ROSTER_BOUNDS 裁员及签约时须保持 8–15 人阵容');
    const after = money(salary(players)+fa.salary-(waive?.salary??0));
    if (after>salaryCap && fa.salary>6.5) fail('CBA 工资帽为 $140M，超帽时只能用中产或底薪特例签约不超过 $6.5M 的球员');
    if (waive) db.prepare('UPDATE players SET team_id=NULL,is_starter=0,lineup_slot=NULL WHERE id=?').run(waive.id);
    db.prepare('UPDATE players SET team_id=?,is_starter=0,lineup_slot=? WHERE id=?').run(userTeamId,players.length,fa.id);
    if (waive?.isStarter) normalize(db,userTeamId,fa.id);
    else if (waive) assignSlots(db,[...players.filter(p=>p!==waive).map(p=>p.id),fa.id]);
    const updatedRoster = getRosterPayload(db,userTeamId);
    const newsItem = news(db,day,'签约',`${updatedRoster.team.nameCn}签下${fa.nameCn}`,
      `${fa.pos} ${fa.nameCn}以 $${fa.salary}M 加入第二阵容。${waive?'球队同时裁掉了'+waive.nameCn+'。':''}`,userTeamId);
    return { success:true,signedPlayer:updatedRoster.bench.find(p=>p.id===fa.id),
      waivedPlayer:waive?roster(db,null).find(p=>p.id===waive.id):null,newsItem,updatedRoster };
  });
}
