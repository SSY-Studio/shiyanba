import { POSITIONS } from '../../../shared/basketball-constants.js';
import { decode, insert, news, team, transaction } from './store.js';
import { buildPreviousGame } from './seedReport.js';
import { insertReport } from '../engine/report.js';

const clubs = [
  ['crimson_flame','赤焰飓风','CRIMSON FLAME','赤焰','FLM','沈阳','林战','LIN ZHAN',
    '#c92a2a','#ffd34d','#1b56e0',33,3,'contending',['wing_defense','bench_scoring'],
    'horns_pnr','man_to_man','lnsy_j_east','dusk',91,'心有烈火，终场前绝不熄灭。'],
  ['lingnan_knights','陵南铁骑','LINGNAN KNIGHTS','陵南','LNK','陵南','高远','GAO YUAN',
    '#1b56e0','#ffd34d','#132867',34,5,'contending',['shooting','bench_scoring'],
    'princeton','zone_23','lnsy_j_west','day',94,'铁骑踏阵，五人一心。'],
  ['bay_thunder','海湾雷霆','BAY THUNDER','海湾','BAY','海湾','吴岳峰','WU YUEFENG',
    '#18936a','#ffd34d','#19303f',31,-1,'contending',['rim_protection','playmaking'],
    'five_out','switch_all','lnsy_l_ne','night',88,'潮起雷鸣，快一步破局。'],
  ['iron_dukes','铁城公爵','IRON DUKES','铁城','IRN','铁城','罗斌','LUO BIN',
    '#6b3fa0','#f3ae2b','#2b1946',32,2,'contending',['wing_defense','shooting'],
    'iso_clutch','box_one','lnsy_j_east','night',83,'守住铁城的每一寸地板。'],
  ['silver_hunters','银翼猎手','SILVER HUNTERS','银翼','SLV','银川','徐策','XU CE',
    '#33415f','#e2311f','#b4ccdb',25,1,'balanced',['star_power','playmaking'],
    'horns_pnr','full_press','lnsy_j_west','dusk',79,'盯住空隙，一击制胜。'],
  ['north_mammoths','北境猛犸','NORTH MAMMOTHS','北境','NTH','哈尔滨','韩川','HAN CHUAN',
    '#0f6b53','#fbf0d9','#74b998',18,-3,'rebuilding',['playmaking','shooting'],
    'princeton','man_to_man','lnsy_l_ne','night',74,'踏过冰原，篮板必争。'],
  ['solar_storm','炽阳风暴','SOLAR STORM','炽阳','SOL','南宁','丁海','DING HAI',
    '#c97a12','#101a4d','#ffce64',24,-2,'balanced',['rim_protection','wing_defense'],
    'five_out','full_press','lnsy_j_east','day',81,'让每次反击都追上阳光。'],
  ['qinglan_academy','青岚学院','QINGLAN ACADEMY','青岚','QLA','青岚','叶青山','YE QINGSHAN',
    '#27378a','#ff7a3c','#8da3f2',15,-4,'rebuilding',['rim_protection','star_power'],
    'horns_pnr','zone_23','lnsy_j_west','day',76,'敢投第一球，敢守最后一攻。'],
];

// Starters and reserves are each ordered PG through C.
const flame = [
  ['陆 燃','LU RAN',7,94,97,24,36,'prismatic','电光第一步','LIGHTNING FIRST STEP',
    ['#9b1b22','#e2311f','#1b56e0','#ffd34d'],[91,96,97,86,98]],
  ['林 澈','LIN CHE',11,91,94,25,31.5,'prismatic','冰血三分箭','ICE-VEIN 3PT ARROW',
    ['#12327a','#1b56e0','#e2311f','#ffd34d'],[98,85,88,85,90]],
  ['陈 锋','CHEN FENG',3,88,91,26,22,'gold','战斧滑翔机','TOMAHAWK GLIDER',
    ['#9e550e','#ef4a2a','#18936a','#ffd34d'],[83,94,81,87,96]],
  ['周 岳','ZHOU YUE',15,84,86,27,14.5,'gold','铁血篮板王','IRON GLASS CRASHER',
    ['#0c5240','#18936a','#e2311f','#ffd34d'],[75,86,76,90,88]],
  ['雷 震','LEI ZHEN',24,89,90,28,24,'gold','禁区禁飞区','NO-FLY ZONE RIM',
    ['#8a1920','#101a4d','#f3ae2b','#ffd34d'],[68,93,79,97,86]],
  ['苏默','SU MO',9,79,83,26,6.8,'silver','节奏节拍器','TEMPO MASTER'],
  ['季衡','JI HENG',21,81,86,23,8.4,'silver','底角冷枪手','CORNER SNIPER'],
  ['韩硕','HAN SHUO',33,78,80,29,5.6,'silver','侧翼铁闸','WING STOPPER'],
  ['许阳','XU YANG',5,77,85,21,3.4,'bronze','拼抢永动机','HUSTLE ENGINE'],
  ['沈拓','SHEN TUO',18,80,82,28,7.8,'silver','高位策应塔','HIGH POST HUB'],
];

const rivals = [
  ['江驰/Jiang Chi|易辰/Yi Chen|宋恺/Song Kai|杜威/Du Wei|方牧/Fang Mu|郑朗/Zheng Lang|刘宁/Liu Ning|沙俊/Sha Jun|郭平/Guo Ping|胡岩/Hu Yan',
    [93,90,88,86,87,82,80,79,77,76],[36,31,24,20,19,10,8,7,6,5]],
  ['贺洋/He Yang|许骁/Xu Xiao|齐昊/Qi Hao|龙凯/Long Kai|冯奕/Feng Yi|姚迪/Yao Di|王源清/Wang Yuanqing|金飞/Jin Fei|林沛/Lin Pei|童山/Tong Shan',
    [91,89,87,86,84,81,80,78,77,77],[32,28,22,21,16,9,8,7,6,6]],
  ['秦烈/Qin Lie|邱振/Qiu Zhen|魏征/Wei Zheng|高鸿/Gao Hong|薛磊/Xue Lei|黄嘉/Huang Jia|冷旭/Leng Xu|岳骏/Yue Jun|傅松/Fu Song|江岚/Jiang Lan',
    [93,91,89,87,86,82,81,79,78,76],[40,32,28,22,20,11,9,8,7,5]],
  ['徐星/Xu Xing|柳长风/Liu Changfeng|何野/He Ye|邵鹏/Shao Peng|陆海/Lu Hai|马俊/Ma Jun|张彦/Zhang Yan|陈迅/Chen Xun|白铮/Bai Zheng|莫尧/Mo Yao',
    [88,87,85,83,82,80,79,78,77,75],[26,24,18,16,14,9,8,7,6,4]],
  ['武晨/Wu Chen|方逸/Fang Yi|孟铎/Meng Duo|谢昆/Xie Kun|周嵩/Zhou Song|沈丘/Shen Qiu|姜帆/Jiang Fan|鲁刚/Lu Gang|卢远/Lu Yuan|闫冬/Yan Dong',
    [85,84,83,82,82,79,78,77,75,74],[20,18,16,14,13,9,7,6,5,4]],
  ['顾炎/Gu Yan|朱灿/Zhu Can|常乐/Chang Le|马超群/Ma Chaoqun|董鸣/Dong Ming|丁烁/Ding Shuo|梁爽/Liang Shuang|沈曦/Shen Xi|苏烨/Su Ye|吴刚/Wu Gang',
    [90,87,85,84,83,81,80,79,77,75],[31,24,19,18,16,10,9,8,6,5]],
  ['乔云/Qiao Yun|程航/Cheng Hang|卫嘉/Wei Jia|翟鑫/Zhai Xin|赵坤/Zhao Kun|樊羽/Fan Yu|汤圆/Tang Yuan|萧然/Xiao Ran|杨霖/Yang Lin|潘健/Pan Jian',
    [85,84,83,81,80,78,77,76,75,73],[19,17,16,13,12,8,7,6,5,3]],
];

const agents = [
  ['李遥','LI YAO',83,14.5],['温良','WEN LIANG',82,11],['周澜','ZHOU LAN',81,9.2],
  ['韩东','HAN DONG',80,8],['钱峰','QIAN FENG',79,7],['俞舟','YU ZHOU',78,6.5],
  ['范杰','FAN JIE',78,5.8],['吴桐','WU TONG',77,4.9],['罗晋','LUO JIN',76,4.2],
  ['唐毅','TANG YI',75,3.2],['邹锐','ZOU RUI',74,2.8],['蒋松','JIANG SONG',73,2.2],
];

const specialties = [
  ['穿针引线','THREAD THE NEEDLE','借掩护加速，吸引夹击后把球送到空位。'],
  ['接球快射','QUICK RELEASE','绕过掩护，接球即投，缩短防守扑出的时间。'],
  ['侧翼突袭','WING STRIKE','从弱侧启动，冲击篮筐并回追对手箭头。'],
  ['强力卡位','BOX OUT','抢占内线身位，保护后场篮板并寻找二次进攻。'],
  ['篮下屏障','RIM WALL','占住禁区中轴，干扰近筐终结后发动反击。'],
];
const flameDescriptions = [
  '第一步甩开领防人，逼出补防后可以自己攻筐，也能把球分到底角。',
  '借双掩护抢出半步空间，接球直接拔起，末节仍敢迎着封盖出手。',
  '沿弱侧底线加速起跳，用单手战斧扣篮终结反击。',
  '出手瞬间卡住对手下盘，连续起跳保护篮板并寻找补篮。',
  '守住篮筐正面，等突破手起跳再伸展长臂，封死上篮角度。',
  '急停后观察第二道防线，用变速为队友争取落位时间。',
  '游走于底角与侧翼之间，接到突分后快速出手。',
  '贴住对手惯用手，逼迫侧翼持球人往边线移动。',
  '追抢地板球，二次起跳争夺前场篮板。',
  '在罚球线接应，转身送出手递手或击地传球。',
];
const json = JSON.stringify;
const tenth = n => Math.round(n * 10) / 10;

function addPlayer(db, club, i, data) {
  const [name, english, jersey, ovr, pot, age, salary, tier, trait, skill, shards, ratings] = data;
  const [id,,,,,,,,primary,secondary,accent] = clubs[club] ?? [];
  const j = i % 5, pos = POSITIONS[j], starter = id && i < 5;
  const [sht, fin, ply, def, ath] = ratings ?? [
    ovr + [2,7,0,-6,-12][j], ovr + [-2,-4,2,4,5][j], ovr + [6,-2,-5,-9,-8][j],
    ovr + [-5,-3,3,4,5][j], ovr + [4,1,4,0,-6][j],
  ].map(n => Math.min(99, n));
  const gp = id ? 48 : 0;
  const attempts = starter ? (ovr-65)*0.59 : (ovr-66)*0.4;
  const fga = Math.round(gp * attempts), tpa = Math.round(fga * [0.38,0.54,0.35,0.23,0.08][j]);
  const fgm = Math.round(fga * (0.44+j*0.022)), tpm = Math.round(tpa * (0.17+sht*0.0024));
  const fta = Math.round(fga*0.24), ftm = Math.round(fta*(0.46+sht*0.004));
  const scale = (starter ? 1 : 0.48) * ovr / 90;
  const rpg = tenth(scale*(3+j*1.9)), apg = tenth(scale*[8.7,4,3.3,2.1,1.9][j]);
  const spg = tenth(scale*(1.7-j*0.2)), bpg = tenth(scale*(0.3+j*j*0.12));
  const total = n => Math.round(n*gp);
  const [defaultTrait,defaultEn,description] = specialties[j];
  insert(db,'players',{
    id: `${id ?? 'fa'}_${i+1}`, team_id: id ?? null, name_cn: name, name_en: english.toUpperCase(),
    jersey, pos, is_starter: Number(Boolean(starter)), lineup_slot: id ? i : null, ovr, pot, age,
    height_cm: [186,193,200,206,212][j] + (club+i)%5-2, weight_kg: [83,90,98,107,115][j]+(club+i)%7-3,
    salary, contract_years: 1+(i+club)%4,
    tier: tier ?? (ovr>=91?'prismatic':ovr>=84?'gold':ovr>=78?'silver':'bronze'),
    trait: trait ?? defaultTrait, trait_en: skill ?? defaultEn, trait_desc: club===0?flameDescriptions[i]:description,
    art: club===0 && starter ? `/assets/player-${pos.toLowerCase()}.webp` : null,
    shards_json: json(shards ?? [primary ?? '#33415f',secondary ?? '#ffd34d',accent ?? '#18936a','#fbf0d9']),
    ratings_json: json({ sht,fin,ply,def,ath }),
    tendencies_json: json({ driveVsShoot: (fin-sht)*4, passVsIso: (ply-80)*4, gambleVsStay: (ath-def)*3,
      labels: { driveVsShoot: ['外线投射','持球突破'], passVsIso: ['单挑','传球'], gambleVsStay: ['稳守','抢断'] } }),
    career_stats_json: json({ gp: (age-19)*52, ppg: tenth(attempts*1.14),rpg,apg,spg,bpg,
      fgPct: 44+j*2.2,tpPct:tenth(17+sht*0.24),ftPct:tenth(46+sht*0.4),per:tenth(10+(ovr-73)*0.85) }),
    season_stats_json: json({ gp,pts:2*fgm+tpm+ftm,reb:total(rpg),ast:total(apg),stl:total(spg),
      blk:total(bpg),tov:total(apg*0.31),pf:total(scale*2.5),fgm,fga,tpm,tpa,ftm,fta,min:total(starter?33:15) }),
    morale: 70+(club*7+i*3)%25, fatigue: 0,
  });
}

function schedule(db) {
  const ring = [clubs[0], ...clubs.slice(1).reverse()];
  for (let round=0; round<7; round++) {
    for (let k=0; k<4; k++) {
      let a = ring[k], b = ring[7-k];
      if ((round+k)%2) [a,b] = [b,a];
      for (const leg of [0,1]) {
        const day = round+1+leg*7;
        const [home,away] = leg ? [b,a] : [a,b];
        insert(db,'schedule',{ id:`day_${day}_${k}`, day, game_label:`G${48+day}`,
          home_team_id:home[0],away_team_id:away[0],venue_id:home[17],status:'scheduled' });
      }
    }
    ring.splice(1,0,ring.pop());
  }
}

// Read the original G48 participants by immutable ID even if they were traded,
// waived or moved to a different lineup slot after the season began.
export function previousGame(db) {
  const read = db.prepare('SELECT * FROM players WHERE id=?');
  function context(club) {
    const id = club[0];
    const players = Array.from({length:10}, (_, i) => ({
      ...decode(read.get(`${id}_${i+1}`)), teamId:id, isStarter:i<5,
    }));
    return { team:{ ...team(db,id), offensePlay:club[15], defenseScheme:club[16], intensity:3, chemistry:club[19] }, players };
  }
  return buildPreviousGame(context(clubs[0]),context(clubs[2]));
}

export function seedLeague(db) {
  transaction(db, () => {
    const metadata = { season:'2026-27',day:'1',max_days:'14',user_team_id:clubs[0][0],seeded_version:'1' };
    for (const [key,value] of Object.entries(metadata)) insert(db,'league_meta',{ key,value });
    clubs.forEach((club,c) => {
      const [id,name_cn,name_en,short_cn,abbr,city_cn,coach_cn,coach_en,primary_color,secondary_color,
        accent_color,wins,streak,strategy,needs,offense_play,defense_scheme,venue_id,plate_mode,chemistry,motto_cn] = club;
      const home_wins = Math.ceil(wins/2)+1, away_wins = wins-home_wins;
      insert(db,'teams',{ id,name_cn,name_en,short_cn,abbr,city_cn,coach_cn,coach_en,primary_color,
        secondary_color,accent_color,wins,losses:48-wins,home_wins,home_losses:24-home_wins,
        away_wins,away_losses:24-away_wins,pts_for:4800+wins*16,pts_against:5568-wins*16,streak,
        is_user:Number(c===0),strategy,needs_json:json(needs),offense_play,defense_scheme,intensity:3,
        venue_id,plate_mode,chemistry,motto_cn });
      if (!c) flame.forEach((data,i) => addPlayer(db,c,i,data));
      else {
        const [names,ratings,salaries] = rivals[c-1];
        names.split('|').forEach((pair,i) => {
          const ovr = ratings[i];
          const age = i===0 ? 23+c%5 : 20+(c*3+i*7)%15;
          addPlayer(db,c,i,[...pair.split('/'),[1,8,12,16,25,4,10,22,32,44][i],
            ovr,Math.min(98,ovr+Math.max(0,29-age)),age,salaries[i]]);
        });
      }
      for (const year of [2027,2028]) for (const round of [1,2]) {
        insert(db,'draft_picks',{ id:`${id}_${year}_r${round}`,year,round,original_team_id:id,
          owner_team_id:id,protection:'unprotected',label:`${short_cn} ${year} ${round===1?'首':'次'}轮签（无保护）` });
      }
    });
    agents.forEach(([cn,en,ovr,salary],i) => addPlayer(db,8,i,[cn,en,i+35,ovr,ovr+i%4,23+i,salary]));
    schedule(db);
    insertReport(db,previousGame(db));
    const feed = [
      ['试训','俞舟完成试训，第二阵容有了新选择','俞舟在半场对抗里连续三次找到底角空位，他的报价正好落在 650 万美元特例范围内。',0],
      ['流言','北境开始听取后场报价','猛犸希望用到期合同换来一名年轻控卫，能拉开空间的射手也在考察名单上。',5],
      ['交易','铁城公爵触及第一土豪线','公爵盯上了能防守的侧翼。总薪资已达 1.82 亿美元，交易里每多接一美元都得先送出去。',3],
      ['更衣室','雷震和周岳加练双人卡位','海湾末节连续拼下前场篮板。两名内线留在东场，反复演练弱侧补位后的保护篮板。',0],
      ['赛前','G49 榜首之战，陵南铁骑来访','赤焰只落后陵南一场。林战在白板上圈出两个底角，提醒队员用快速转移破解二三联防。',1],
      ['战报','G48 赤焰飓风 108 比 101 击退海湾雷霆','陆 燃末节接管进攻，带队守住主楼东场。赤焰拿下三连胜，战绩来到 33 胜 15 负。',0],
    ];
    for (const [tag,headline,detail,c] of feed) news(db,1,tag,headline,detail,clubs[c][0]);
  });
}
