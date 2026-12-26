import { POSITIONS, getShiyanPlayer } from '../../../shared/basketball-constants.js';
import { decode, insert, news, roster, team, transaction } from './store.js';
import { buildPreviousGame } from './seedReport.js';
import { insertReport } from '../engine/report.js';

const clubs = [
  ['crimson_flame','实验赤焰飓风','CRIMSON FLAME','赤焰','FLM','沈阳','林战','LIN ZHAN',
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

export const SEEDED_VERSION = '2';

// Each row is in PG–C order. A star keeps the same identity through every trade.
function contract(id, salary, age, pot) {
  const player = getShiyanPlayer(id);
  return { ...player, salary, age, pot };
}

function local(nameCn, nameEn, jersey, ovr, salary, age, pot) {
  return { nameCn, nameEn, jersey, ovr, salary, age, pot };
}

const squads = {
  crimson_flame: [
    contract('s03', 36, 22, 96), contract('s02', 24, 21, 91), contract('s12', 25, 22, 92),
    contract('s06', 27, 23, 92), contract('s09', 30, 23, 93),
    local('苏默', 'SU MO', 11, 74, 3.6, 20, 85), local('季衡', 'JI HENG', 21, 76, 4.8, 21, 86),
    local('韩硕', 'HAN SHUO', 33, 73, 3.2, 20, 83), local('许阳', 'XU YANG', 5, 72, 2.4, 19, 85),
    local('沈拓', 'SHEN TUO', 18, 75, 4, 21, 84),
  ],
  lingnan_knights: [
    contract('s20', 44, 28, 97), contract('s07', 26, 22, 87),
    local('宋恺', 'SONG KAI', 12, 88, 24, 22, 95), local('杜威', 'DU WEI', 16, 86, 20, 29, 86),
    contract('s18', 16, 21, 86), local('郑朗', 'ZHENG LANG', 5, 82, 10, 28, 83),
    local('刘宁', 'LIU NING', 11, 80, 8, 20, 89), local('沙俊', 'SHA JUN', 22, 79, 7, 27, 81),
    local('郭平', 'GUO PING', 32, 77, 6, 34, 77), local('胡岩', 'HU YAN', 44, 76, 5, 26, 79),
  ],
  bay_thunder: [
    local('贺洋', 'HE YANG', 1, 91, 21, 25, 95), contract('s14', 26, 23, 93),
    contract('s15', 22, 22, 92), contract('s21', 41, 28, 96),
    local('冯奕', 'FENG YI', 25, 84, 9, 24, 89), local('姚迪', 'YAO DI', 4, 81, 9, 31, 81),
    local('王源清', 'WANG YUANQING', 10, 80, 8, 23, 86), local('金飞', 'JIN FEI', 23, 78, 7, 30, 78),
    local('林沛', 'LIN PEI', 32, 77, 6, 22, 84), local('童山', 'TONG SHAN', 44, 77, 6, 29, 77),
  ],
  iron_dukes: [
    contract('s16', 33, 22, 95), local('邱振', 'QIU ZHEN', 8, 91, 32, 21, 98),
    contract('s22', 40, 23, 97), contract('s13', 17, 24, 89),
    local('薛磊', 'XUE LEI', 25, 86, 20, 27, 88), local('黄嘉', 'HUANG JIA', 4, 82, 11, 34, 82),
    local('冷旭', 'LENG XU', 10, 81, 9, 26, 84), local('岳骏', 'YUE JUN', 22, 79, 8, 33, 79),
    local('傅松', 'FU SONG', 32, 78, 7, 25, 82), local('江岚', 'JIANG LAN', 44, 76, 5, 32, 76),
  ],
  silver_hunters: [
    local('徐星', 'XU XING', 1, 88, 26, 27, 90), contract('s10', 20, 22, 87),
    contract('s11', 23, 23, 88), local('邵鹏', 'SHAO PENG', 16, 83, 16, 23, 89),
    contract('s23', 13, 21, 86), local('马俊', 'MA JUN', 4, 80, 9, 22, 87),
    local('张彦', 'ZHANG YAN', 10, 79, 8, 29, 79), local('陈迅', 'CHEN XUN', 22, 78, 7, 21, 86),
    local('白铮', 'BAI ZHENG', 32, 77, 6, 28, 78), local('莫尧', 'MO YAO', 44, 75, 4, 20, 84),
  ],
  north_mammoths: [
    contract('s08', 22, 21, 86), contract('s19', 14, 22, 87),
    local('孟铎', 'MENG DUO', 12, 83, 16, 34, 83), contract('s24', 11, 24, 89),
    local('周嵩', 'ZHOU SONG', 25, 82, 18, 33, 82), local('沈丘', 'SHEN QIU', 4, 79, 9, 25, 83),
    local('姜帆', 'JIANG FAN', 10, 78, 7, 32, 78), local('鲁刚', 'LU GANG', 22, 77, 6, 24, 82),
    local('卢远', 'LU YUAN', 32, 75, 5, 31, 75), local('闫冬', 'YAN DONG', 44, 74, 4, 23, 80),
  ],
  solar_storm: [
    contract('s05', 25, 21, 86), local('朱灿', 'ZHU CAN', 8, 87, 28, 30, 87),
    contract('s04', 21, 23, 88), local('马超群', 'MA CHAOQUN', 16, 84, 18, 29, 84),
    local('董鸣', 'DONG MING', 25, 83, 16, 21, 91), local('丁烁', 'DING SHUO', 4, 81, 10, 28, 82),
    local('梁爽', 'LIANG SHUANG', 10, 80, 9, 20, 89), local('沈曦', 'SHEN XI', 22, 79, 8, 27, 81),
    local('苏烨', 'SU YE', 32, 77, 6, 34, 77), local('吴刚', 'WU GANG', 44, 75, 5, 26, 78),
  ],
  qinglan_academy: [
    local('乔云', 'QIAO YUN', 1, 85, 19, 25, 89), local('程航', 'CHENG HANG', 8, 84, 17, 33, 84),
    local('卫嘉', 'WEI JIA', 13, 83, 16, 25, 87), contract('s17', 10, 24, 89),
    contract('s01', 15, 21, 86), local('樊羽', 'FAN YU', 4, 78, 8, 31, 78),
    local('汤圆', 'TANG YUAN', 10, 77, 7, 23, 83), local('萧然', 'XIAO RAN', 22, 76, 6, 30, 76),
    local('杨霖', 'YANG LIN', 32, 75, 5, 22, 82), local('潘健', 'PAN JIAN', 44, 73, 3, 29, 73),
  ],
};

function playerId(teamId, i, player) {
  if (player.id) return player.id;
  if (teamId === 'crimson_flame') return `crimson_flame_b${i - 4}`;
  return `${teamId ?? 'fa'}_${i + 1}`;
}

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
const json = JSON.stringify;
const tenth = n => Math.round(n * 10) / 10;

function addPlayer(db, club, i, data) {
  const { nameCn, nameEn, jersey, ovr, pot, age, salary, trait, traitEn, bio, art, ratings } = data;
  const [id,,,,,,,,primary,secondary,accent] = clubs[club] ?? [];
  const j = i % 5, pos = POSITIONS[j], starter = id && i < 5;
  if (data.pos && pos !== data.pos) throw new Error('首发位置不匹配 ' + data.id);
  const [sht, fin, ply, def, ath] = ratings ? [ratings.sht, ratings.fin, ratings.ply, ratings.def, ratings.ath] : [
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
    id: playerId(id, i, data), team_id: id ?? null, name_cn: nameCn, name_en: nameEn,
    jersey, pos, is_starter: Number(Boolean(starter)), lineup_slot: id ? i : null, ovr, pot, age,
    height_cm: data.heightCm ?? [186,193,200,206,212][j] + (club+i)%5-2,
    weight_kg: data.weightKg ?? [83,90,98,107,115][j]+(club+i)%7-3,
    salary, contract_years: 1+(i+club)%4,
    tier: (ovr>=91?'prismatic':ovr>=84?'gold':ovr>=78?'silver':'bronze'),
    trait: trait ?? defaultTrait, trait_en: traitEn ?? defaultEn, trait_desc: bio ?? description,
    art: art ?? null,
    shards_json: json([data.kitPalette?.primary ?? primary ?? '#33415f', secondary ?? '#ffd34d',
      data.kitPalette?.secondary ?? accent ?? '#18936a', '#fbf0d9']),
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

// During a repair, recover the original G48 participants even after trades or waivers.
export function previousGame(db, { repair = false } = {}) {
  function context(club) {
    const id = club[0];
    let players = roster(db, id).slice(0, 10);
    if (repair) {
      const read = db.prepare('SELECT * FROM players WHERE id=?');
      players = squads[id].map((p, i) => ({
        ...decode(read.get(playerId(id, i, p))), teamId: id, isStarter: i < 5,
      }));
    }
    return { team:{ ...team(db,id), offensePlay:club[15], defenseScheme:club[16], intensity:3, chemistry:club[19] }, players };
  }
  return buildPreviousGame(context(clubs[0]),context(clubs[2]));
}

export function reseedLeague(db) {
  transaction(db, () => {
    db.exec(`DELETE FROM news; DELETE FROM schedule; DELETE FROM matches; DELETE FROM draft_picks;
      DELETE FROM players; DELETE FROM teams; DELETE FROM league_meta;
      DELETE FROM sqlite_sequence WHERE name='news';`);
    seedLeague(db);
  });
}

export function seedLeague(db) {
  transaction(db, () => {
    const metadata = { season:'2026-27',day:'1',max_days:'14',user_team_id:clubs[0][0],seeded_version:SEEDED_VERSION };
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
      squads[id].forEach((data, i) => addPlayer(db, c, i, data));
      for (const year of [2027,2028]) for (const round of [1,2]) {
        insert(db,'draft_picks',{ id:`${id}_${year}_r${round}`,year,round,original_team_id:id,
          owner_team_id:id,protection:'unprotected',label:`${short_cn} ${year} ${round===1?'首':'次'}轮签（无保护）` });
      }
    });
    agents.forEach(([cn,en,ovr,salary],i) => addPlayer(db,8,i,local(cn,en,i+35,ovr,salary,23+i,ovr+i%4)));
    schedule(db);
    insertReport(db,previousGame(db));
    const feed = [
      ['试训','俞舟完成试训，第二阵容有了新选择','俞舟在半场对抗里连续三次找到底角空位，他的报价正好落在 650 万美元特例范围内。',0],
      ['流言','北境开始听取后场报价','猛犸希望用到期合同换来一名年轻控卫，能拉开空间的射手也在考察名单上。',5],
      ['交易','Bellingham 领衔的铁城公爵触及第一土豪线','公爵盯上了能防守的侧翼。总薪资已达 1.82 亿美元，交易里每多接一美元都得先送出去。',3],
      ['更衣室','马博和杨添淇加练双人卡位','海湾末节连续拼下前场篮板。两名内线留在东场，反复演练弱侧补位后的保护篮板。',0],
      ['赛前','G49 榜首之战，Messi 率陵南铁骑来访','赤焰只落后陵南一场。林战在白板上圈出两个底角，提醒队员用快速转移破解二三联防。',1],
      ['战报','G48 实验赤焰飓风 108 比 101 击退海湾雷霆','单曦拿下 30 分 11 助攻，挡住 C. Ronaldo 的末节反扑。赤焰拿下三连胜，战绩来到 33 胜 15 负。',0],
    ];
    for (const [tag,headline,detail,c] of feed) news(db,1,tag,headline,detail,clubs[c][0]);
  });
}
