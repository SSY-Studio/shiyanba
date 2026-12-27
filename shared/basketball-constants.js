// ============================================================================
// COURT BOSS // Shared Canonical Basketball Rules, Tactics, CBA & LNSY Venues
// ============================================================================

export const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

export const POSITION_LABELS = {
  PG: '控球后卫',
  SG: '得分后卫',
  SF: '小前锋',
  PF: '大前锋',
  C: '中锋',
};

// Standard FIBA/NBA Full Court canonical simulation coordinates:
// x in [-14, +14] meters (28m length; Home attacks +X, Away attacks -X)
// z in [-7.5, +7.5] meters (15m width)
// Hoops at x = +/- 12.425m, z = 0, rim y = 3.05m
export const COURT_SIM = {
  length: 28.0,
  width: 15.0,
  halfLength: 14.0,
  halfWidth: 7.5,
  hoopOffsetFromCenter: 12.425, // 14.0 - 1.575m baseline inset
  rimHeight: 3.05,
  threePointRadius: 6.75,
  cornerThreeZ: 6.6,
};

// Real LNSY Campus 3D Venues (world coordinates in meters from lnsy-campus/01-mapdata.js)
export const LNSY_VENUES = {
  lnsy_j_east: {
    id: 'lnsy_j_east',
    nameCn: '主楼前塑胶球场 · 东场 (J-East)',
    nameEn: 'LNSY MAIN PLAZA COURT J-EAST',
    desc: '坐落于主教学楼南侧绿色抬高平台，紧邻葡萄藤长廊与升旗台，背倚六层主楼穹顶与 400m 塑胶跑道。',
    siteKey: 'J',
    cx: 37.338,
    cz: -67.144,
    y: 0.625,
    length: 29.5,
    width: 15.25,
    alongX: true,
    defaultPlate: 'dusk',
  },
  lnsy_j_west: {
    id: 'lnsy_j_west',
    nameCn: '主楼前塑胶球场 · 西场 (J-West)',
    nameEn: 'LNSY MAIN PLAZA COURT J-WEST',
    desc: '直面主教学楼中央钟楼与双旗杆升旗台，视野开阔，是校队日常主力训练场。',
    siteKey: 'J',
    cx: 6.338,
    cz: -67.144,
    y: 0.625,
    length: 29.5,
    width: 15.25,
    alongX: true,
    defaultPlate: 'day',
  },
  lnsy_l_ne: {
    id: 'lnsy_l_ne',
    nameCn: '体育馆灯光球场 · 东北场 (L-NE)',
    nameEn: 'LNSY GYM FLOODLIGHT COURT L',
    desc: '紧邻体育馆东侧，6 根 15 米高杆投光灯夜间全开，灰黑柏油硬地氛围拉满！',
    siteKey: 'L',
    cx: -82.727,
    cz: -92.742,
    y: -0.25,
    length: 22.09,
    width: 10.07,
    alongX: false,
    defaultPlate: 'night',
  },
};

// Authentic Basketball Offensive & Defensive Playbooks
export const OFFENSIVE_PLAYS = {
  horns_pnr: {
    id: 'horns_pnr',
    nameCn: '牛角双挡拆风暴',
    nameEn: 'HORNS PICK & ROLL',
    desc: '双内线肘区掩护顺下，控卫借掩护突破压缩防线，联动底角射手三分穿针。',
    paceMod: 1.04,
    threeRateMod: 1.08,
    rimRateMod: 1.15,
    assistMod: 1.18,
    turnoverMod: 1.02,
    countersDefense: ['switch_all', 'man_to_man'],
    counteredBy: ['zone_23'],
  },
  five_out: {
    id: 'five_out',
    nameCn: '五外跑轰三分雨',
    nameEn: 'PACE & SPACE 5-OUT',
    desc: '全员拉开至三分线外彻底清空油漆区，疯狂传导球破解联防，高三分出手占比。',
    paceMod: 1.14,
    threeRateMod: 1.38,
    rimRateMod: 0.92,
    assistMod: 1.14,
    turnoverMod: 1.06,
    countersDefense: ['zone_23', 'box_one'],
    counteredBy: ['switch_all'],
  },
  princeton: {
    id: 'princeton',
    nameCn: '普林斯顿后门传切',
    nameEn: 'PRINCETON BACKDOOR',
    desc: '高位中锋轴心策应，利用连续无球反跑与弱侧空切瓦解紧逼与换防。',
    paceMod: 0.94,
    threeRateMod: 0.96,
    rimRateMod: 1.22,
    assistMod: 1.28,
    turnoverMod: 0.90,
    countersDefense: ['full_press', 'switch_all'],
    counteredBy: ['zone_23'],
  },
  iso_clutch: {
    id: 'iso_clutch',
    nameCn: '王牌单挑绝杀阵',
    nameEn: 'CLUTCH HERO ISO',
    desc: '四名队友拉空强侧，将球权集中给球队头号王牌单挑制造杀伤或关键干拔。',
    paceMod: 0.90,
    threeRateMod: 1.05,
    rimRateMod: 1.12,
    assistMod: 0.78,
    turnoverMod: 0.85,
    countersDefense: ['switch_all', 'man_to_man'],
    counteredBy: ['box_one'],
  },
};

export const DEFENSIVE_SCHEMES = {
  man_to_man: {
    id: 'man_to_man',
    nameCn: '全场人盯人铁防',
    nameEn: 'DISCIPLINED MAN-TO-MAN',
    desc: '均衡对位防守，无明显短板，依赖单兵防守能力与协防轮转。',
    rimDefMod: 1.04,
    threeDefMod: 1.04,
    stealMod: 1.00,
    foulMod: 1.00,
    staminaDrain: 1.00,
  },
  zone_23: {
    id: 'zone_23',
    nameCn: '2-3 铁桶联防',
    nameEn: '2-3 PAINT FORTRESS',
    desc: '重兵收缩油漆区护筐与抢板，克制挡拆与突破，但易被五外三分雨惩罚。',
    rimDefMod: 1.24,
    threeDefMod: 0.82,
    stealMod: 0.92,
    foulMod: 0.82,
    staminaDrain: 0.88,
  },
  box_one: {
    id: 'box_one',
    nameCn: '一盯四联锁王牌',
    nameEn: 'BOX-AND-ONE LOCK',
    desc: '专人全场贴身撕咬对方头号得分手，其余四人菱形协防，专克王牌单挑阵。',
    rimDefMod: 1.08,
    threeDefMod: 0.94,
    stealMod: 1.08,
    foulMod: 1.08,
    staminaDrain: 1.08,
  },
  switch_all: {
    id: 'switch_all',
    nameCn: '无限换防窒息网',
    nameEn: 'SWITCH EVERYTHING',
    desc: '无视掩护无缝换防封锁三分出手，克制五外跑轰，但内线错位需警惕。',
    rimDefMod: 0.95,
    threeDefMod: 1.22,
    stealMod: 1.06,
    foulMod: 1.04,
    staminaDrain: 1.06,
  },
  full_press: {
    id: 'full_press',
    nameCn: '全场疯狗紧逼',
    nameEn: 'FULL-COURT TRAP',
    desc: '高风险高回报双人包夹，大幅提升抢断与造失误率，但极速消耗体能与增加犯规。',
    rimDefMod: 0.86,
    threeDefMod: 0.96,
    stealMod: 1.48,
    foulMod: 1.38,
    staminaDrain: 1.42,
  },
};

export const INTENSITY_LEVELS = [
  { lvl: 1, nameCn: '死守禁区', nameEn: 'ULTRA DEF', offMod: 0.90, defMod: 1.12, paceMod: 0.86, drainMod: 0.78, color: '#8fb8ff' },
  { lvl: 2, nameCn: '稳健阵地', nameEn: 'CONTROL',   offMod: 0.96, defMod: 1.05, paceMod: 0.94, drainMod: 0.90, color: '#b9d3ff' },
  { lvl: 3, nameCn: '攻守平衡', nameEn: 'BALANCED',  offMod: 1.00, defMod: 1.00, paceMod: 1.00, drainMod: 1.00, color: '#fbf0d9' },
  { lvl: 4, nameCn: '疾风快攻', nameEn: 'UP-TEMPO',  offMod: 1.07, defMod: 0.96, paceMod: 1.10, drainMod: 1.16, color: '#ffd34d' },
  { lvl: 5, nameCn: '全场狂轰', nameEn: 'ALL-OUT',   offMod: 1.14, defMod: 0.90, paceMod: 1.22, drainMod: 1.38, color: '#ff7a3c' },
];

// Real Basketball Game Rules & CBA Salary Cap Rules
export const MATCH_RULES = {
  quarters: 4,
  quarterSeconds: 180,
  clockTimeScale: 4, // 45 live seconds per quarter at 15 Hz. Physics stays at 1×.
  overtimeSeconds: 60,
  shotClockSeconds: 24,
  offensiveReboundShotClock: 14,
  foulOutLimit: 6,
  teamBonusFouls: 5,
  timeoutsPerHalf: 3,
  maxTimeouts: 7,
};

export function possessionTempo(pace) {
  return Math.min(1.23, Math.max(0.81, (pace / 96) ** 0.65));
}

export const CBA_RULES = {
  salaryCap: 140.0,       // $140M
  luxuryTax: 170.0,       // $170M
  firstApron: 178.0,      // $178M (above apron: incoming salary <= 100% outgoing)
  tradeMatchPct: 1.25,    // Standard 125% + $0.25M salary matching rule
  tradeMatchBuffer: 0.25, // $0.25M buffer
  minRosterSize: 8,
  maxRosterSize: 15,
};

// Fixed-step simulation. Coordinates are metres, velocities are metres per second.
export const PHYSICS_SIM = {
  tickHz: 15,
  tickIntervalMs: Math.round(1000 / 15),
  playerRadius: 0.42,
  limitX: COURT_SIM.halfLength - 0.5,
  limitZ: COURT_SIM.halfWidth - 0.5,
  separationPasses: 4,
  contactTicks: 7,
  maxContacts: 4,
};

export const PLAYER_ACTIONS = [
  'idle_ready', 'jog', 'sprint', 'dribble_drive', 'crossover', 'set_screen',
  'screen_hit_stagger', 'post_up', 'defensive_slide', 'closeout_contest',
  'jump_shot', 'dunk', 'rebound_boxout', 'pass', 'celebrate',
  'knockdown', 'get_up', 'free_throw_prep', 'free_throw_shot',
];

export const PLAY_PHASES = [
  'transition', 'setup', 'screen_action', 'read_react', 'finish', 'rebound_battle', 'free_throw',
];
export const CONTACT_KINDS = ['screen', 'body_bump', 'boxout', 'block', 'knockdown', 'elbow'];

export const ULTIMATE_RULES = {
  maxPerMatch: 14,
  cooldownTicks: 75,
  awakenCost: 60,
  awakenOverdriveShots: 3,
  cinemaPauseTicks: 48,
};

// Original roster measurements and flags remain independent of the rendered card details.
export function canonicalPlayerId(id) {
  return id === 'umxyf53rah6bq' ? 's22' : id;
}

function kit(primary, secondary, number, shorts, socks, sneakerAccent, pattern) {
  return { primary, secondary, number, shorts, socks, sneakerAccent, pattern, sleeveless: true };
}

function star(id, nameCn, nameEn, jersey, classGroup, h, w, hair, glasses,
  pos, ovr, draftRank, [sht, fin, ply, def, ath], trait, traitEn, bio, kitPalette) {
  // Keep h/w for likeness. Scale to the same positional size range as the league
  // for collision mass and the rebound model (which measures reach above 174 cm).
  const heightCm = [186, 193, 200, 206, 212][POSITIONS.indexOf(pos)] + Math.round((h - 178) / 2);
  const art = `/assets/cards/${id}.webp`;
  return {
    id, nameCn, nameEn, jersey, classGroup, h, w, hair, glasses, kitPalette,
    heightCm, weightKg: Math.round(24 * (heightCm / 100) ** 2 * w),
    pos, ovr, draftRank, ratings: { sht, fin, ply, def, ath }, trait, traitEn, bio,
    art, ultArt: art, ultId: `ult_${id}`, visualProfileId: `v${id.slice(1)}`,
  };
}

export const SHIYAN_24 = [
  star('s01', '张宇晨', 'ZHANG YUCHEN', 12, '2401班', 175, 1.04, 'A', 0,
    'C', 80, 19, [68,81,76,90,85], '全能补位', 'HELP ROTATOR',
    '队友一喊换防就能从底角补到篮下，进攻端专捡别人漏掉的前场板。',
    kit('#2a2a31', '#3d3d46', '#f8f4ea', '#212127', '#1d1d23', '#e2692a', 'side')),
  star('s02', '范潇宁', 'FAN XIAONING', 9, '2401班', 180, 0.93, 'B', 1,
    'SG', 84, 12, [93,86,78,76,87], '手感盲盒', 'STREAK SHOOTER',
    '连丢三球也敢接第四传。外线一旦开张，连计时器都得跟着加速。',
    kit('#cf1f2a', '#f8f4ea', '#f8f4ea', '#212127', '#212127', '#2a2a30', 'solid')),
  star('s03', '单曦', 'SHAN XI', 8, '2401班', 175, 1, 'B', 1,
    'PG', 89, 4, [97,86,96,80,86], '超远引力', 'LOGO GRAVITY',
    '刚过中线就能把对方控卫拉出来。夹击一到，击地传球已经穿过两人之间。',
    kit('#f8f4ea', '#1d2a55', '#1d2a55', '#f8f4ea', '#1a2140', '#f4f1e8', 'solid')),
  star('s04', '李秉兴', 'LI BINGXING', 17, '2401班', 175, 1, 'D', 1,
    'SF', 80, 18, [76,85,73,78,88], '底线突袭', 'BASELINE CUTTER',
    '最爱趁防守人扭头看球时从底角溜走，冲到底线才决定上篮还是分球。',
    kit('#77abd6', '#f8f4ea', '#f8f4ea', '#f3eee2', '#77abd6', '#9b9794', 'vstripes')),
  star('s05', '范泰麟', 'FAN TAILIN', 19, '2401班', 175, 0.92, 'A', 0,
    'PG', 81, 16, [83,89,84,64,85], '罚球线常客', 'FOUL MAGNET',
    '小碎步把防守人晃到身侧，收球时专挑落下来的那只手。',
    kit('#f6f1e5', '#1f3050', '#1f3050', '#22324f', '#f6f1e5', '#24262d', 'side')),
  star('s06', '杨添淇', 'YANG TIANQI', 6, '2401班', 180, 1.01, 'B', 1,
    'PF', 86, 8, [76,86,81,94,93], '无限换防', 'SWITCH ENGINE',
    '从第一节贴到加时，刚绕过掩护追完后卫，又能回到篮下顶住中锋。',
    kit('#74b4e2', '#1c2747', '#f8f4ea', '#f5eddc', '#74b4e2', '#26242a', 'side')),
  star('s07', '李昊轩', 'LI HAOXUAN', 18, '2401班', 180, 1.01, 'A', 1,
    'SG', 85, 11, [87,82,94,79,83], '转换节拍器', 'TEMPO SETTER',
    '接到篮板后的第一传就开始数脚步，总在队友加速的那一拍送球。',
    kit('#c62028', '#1b1a20', '#f8f4ea', '#1f1f25', '#f6f2e8', '#2457a8', 'vstripes')),
  star('s08', '王轶凡', 'WANG YIFAN', 14, '2401班', 180, 0.93, 'D', 1,
    'PG', 83, 13, [81,84,94,73,83], '背身解围', 'PIVOT PLAYMAKER',
    '被夹在边线也能背转身脱困。看似要挑篮的手腕一翻，球就到了队友手上。',
    kit('#f6f2e6', '#64a3cd', '#1d1e25', '#212228', '#f6f2e8', '#f3efe6', 'vstripes')),
  star('s09', '马博', 'MA BO', 1, '2401班', 175, 0.96, 'A', 0,
    'C', 87, 7, [70,93,79,99,94], '篮下反射弧', 'RIM REFLEX',
    '专等对手把球举过头顶再起跳，习惯把近在咫尺的上篮直接按在板上。',
    kit('#dce04c', '#262a3b', '#262a3b', '#22263a', '#dce04c', '#23252d', 'hstripes')),
  star('s10', '徐昊', 'XU HAO', 3, '2401班', 170, 1.07, 'B', 1,
    'SG', 82, 15, [93,80,77,86,74], '左手重炮', 'LEFTY LAUNCHER',
    '习惯向右运一步再撤回左手，外线架炮快，回防也能扛住错位。',
    kit('#2465b2', '#1f242c', '#f8f4ea', '#1d1f26', '#1c1e25', '#23252c', 'vstripes')),
  star('s11', '邓长灏', 'DENG CHANGHAO', 2, '2401班', 175, 1, 'A', 1,
    'SF', 83, 14, [77,87,74,85,92], '逆风追分', 'RALLY FINISHER',
    '分差越大越敢冲，常靠一次全场回追和下一次迎人暴扣把主场喊醒。',
    kit('#d42a26', '#f8f4ea', '#f8f4ea', '#d42a26', '#cf2824', '#f1ece0', 'side')),
  star('s12', '杜彦霏', 'DU YANFEI', 14, '2401班', 170, 0.95, 'D', 1,
    'SF', 85, 9, [84,89,81,75,96], '错位猎手', 'GIANT SLAYER',
    '看见大个子换到面前就压低重心，连续两次变向后贴着底线反手上篮。',
    kit('#241a1f', '#d8924a', '#d8924a', '#212027', '#f6f2e8', '#3aa5ad', 'hstripes')),
  star('s13', '张振', 'ZHANG ZHEN', 5, '2401班', 175, 1.04, 'A', 0,
    'PF', 81, 17, [68,84,73,93,87], '铁壁卡位', 'GLASS ANCHOR',
    '先找人再找球。对方中锋还在争位置，他已经给队友让出一条抢板通道。',
    kit('#9d2129', '#d9b465', '#e6c67c', '#8f1f27', '#92202a', '#8f222b', 'solid')),
  star('s14', '高若天', 'GAO RUOTIAN', 20, '其他球员', 175, 1.04, 'B', 0,
    'SG', 87, 6, [96,87,87,77,88], '连续干拔', 'RHYTHM JUMPER',
    '愿意多传一次的射手，唯独遇见单曦就忍不住在弧顶和他对飙。',
    kit('#e5602a', '#f8f4ea', '#f8f4ea', '#f3efe6', '#f6f2e8', '#d9562a', 'solid')),
  star('s15', '张宸熙', 'ZHANG CHENXI', 22, '其他球员', 185, 0.98, 'A', 0,
    'SF', 85, 10, [85,95,61,86,98], '一条龙', 'COAST TO COAST',
    '抢下篮板就沿边线冲到底，队友举手要球，多半只等来一次击掌。',
    kit('#21497f', '#f8f4ea', '#f8f4ea', '#1d2b48', '#f6f2e8', '#e0652c', 'side')),
  star('s16', '信砚杰', 'XIN YANJIE', 16, '其他球员', 180, 0.97, 'D', 0,
    'PG', 88, 5, [88,86,96,84,86], '默契连线', 'LOB SPECIALIST',
    '能得分也能盯人。张宸熙往篮圈瞄一眼，他就知道该把球抛多高。',
    kit('#f3eedf', '#206787', '#1d2440', '#1d2440', '#f3eedf', '#f2ede1', 'half')),
  star('s17', '李柯昊', 'LI KEHAO', 20, '其他球员', 175, 1.04, 'A', 0,
    'PF', 76, 24, [78,80,74,78,70], '擦板角度', 'BANK ARTIST',
    '熟悉 2401 班每个人的出手弧线，总能提前落位，把长篮板变成轻巧擦板。',
    kit('#d4301f', '#f4b82a', '#f4b82a', '#1f4a80', '#24262e', '#b0aaa2', 'side')),
  star('s18', '范艺博', 'FAN YIBO', 4, '其他球员', 185, 1.05, 'B', 0,
    'C', 79, 20, [68,79,90,85,73], '高位中枢', 'HIGH POST HUB',
    '左手拿球站上罚球线，背对篮筐也能找到空切。遇上单曦总要多斗两个回合。',
    kit('#f4cd3a', '#1f3f70', '#1f3f70', '#1f3d6c', '#f6f2e8', '#99969a', 'side')),
  star('s19', '郑奕楠', 'ZHENG YINAN', 23, '其他球员', 175, 0.96, 'A', 0,
    'SG', 78, 22, [80,81,72,66,91], '补水加速', 'SECOND WIND',
    '暂停时先找水瓶，回场后的第一趟快攻总能甩开追兵半个身位。',
    kit('#f5f0e5', '#16182a', '#16182a', '#212228', '#f6f2e8', '#5d3591', 'solid')),
  star('s20', 'Messi', 'Messi', 10, '其他球员', 170, 1.03, 'D', 0,
    'PG', 96, 1, [98,99,99,87,97], '低重心魔术', 'LOW DRIBBLE MAGIC',
    '左手贴地运球钻进人缝，欧洲步收球时的最后一晃连底线裁判也得看回放。',
    kit('#ee8fae', '#1a1a20', '#1a1a20', '#212127', '#ee8fae', '#ee8fae', 'side')),
  star('s21', 'C. Ronaldo', 'C. Ronaldo', 7, '其他球员', 187, 1, 'A', 0,
    'PF', 95, 2, [96,99,88,93,99], '滞空终结', 'HANG TIME',
    '助跑两步就敢迎着中锋起跳，单臂劈扣落地后还要带全场喊一声 SIUUU。',
    kit('#f6c630', '#25569b', '#25569b', '#25569b', '#f3c02f', '#f3efe6', 'side')),
  star('s22', 'Bellingham', 'Bellingham', 5, '2401班', 184, 0.95, 'A', 0,
    'SF', 92, 3, [94,93,91,92,90], '压哨先生', 'CLOSING TIME',
    '能从一号位换防到四号位。最后一攻习惯在肘区接球，跳投落地才张开双臂。',
    kit('#f8f4ea', '#1c2742', '#1c2742', '#f8f4ea', '#f8f4ea', '#f0eadc', 'side')),
  star('s23', '叶天翼', 'YE TIANYI', 25, '其他球员', 175, 1.06, 'A', 1,
    'C', 79, 21, [64,81,75,91,84], '弱侧扫荡', 'WEAK SIDE SWEEPER',
    '防挡拆敢扑到三分线外，回身追到篮下时还能从侧面扇掉挑篮。',
    kit('#1d5358', '#2b2b2f', '#f8f4ea', '#20283a', '#20232c', '#24262d', 'side')),
  star('s24', '颜旭', 'YAN XU', 13, '2401班', 178, 0.98, 'A', 1,
    'PF', 77, 23, [70,80,73,84,78], '左手清板', 'LEFTY REBOUNDER',
    '习惯用左手把球从人堆里摘出来，落地就找快攻，前场则直接补进。',
    kit('#f0ae33', '#22232a', '#22232a', '#24262d', '#f6f2e8', '#25262e', 'solid')),
];

const SHIYAN_BY_ID = new Map(SHIYAN_24.map(p => [p.id, p]));

export function getShiyanPlayer(id) {
  return SHIYAN_BY_ID.get(canonicalPlayerId(id));
}

const ULTIMATE_PALETTES = {
  desert: ['#e8ae3d', '#c85024', '#fbf0d9', '#1b1428'],
  lightning: ['#efbd42', '#cf4934', '#fbefd5', '#172447'],
  frost: ['#3863a0', '#81baba', '#f7eed5', '#16284b'],
  flame: ['#ce382b', '#e88b38', '#f9e2ad', '#311e38'],
  quake: ['#b45235', '#d99c49', '#f5e5c7', '#30263b'],
  fortress: ['#24665f', '#c54035', '#f2cd78', '#142441'],
  symphony: ['#434f92', '#ab4560', '#ebc96f', '#211f40'],
};

// Eye anchors are UV coordinates in each cut-out, including its transparent margin.
const ULTIMATE_ARCHETYPES = {
  desert_camel: ['PF', 'desert', 'pf', [0.50, 0.24]],
  ankle_break_drive: ['PG', 'lightning', 'pg', [0.48, 0.21]],
  deep_three_arrow: ['SG', 'frost', 'sg', [0.51, 0.28]],
  tomahawk_slam: ['SF', 'flame', 'sf', [0.45, 0.32]],
  putback_quake: ['PF', 'quake', 'pf', [0.53, 0.29]],
  chasedown_fortress: ['C', 'fortress', 'c', [0.50, 0.34]],
  symphony_dime: ['PG', 'symphony', 'rival', [0.46, 0.22]],
  stepback_dagger: ['PG', 'lightning', 'rival', [0.46, 0.22]],
  iso_bulldoze: ['PG', 'quake', 'rival', [0.46, 0.22]],
};

const AUTO_ONLY_STARS = new Set(['s01', 's02', 's04', 's08', 's13', 's17', 's19', 's24']);

function ultimate(id, playerId, archetype, nameCn, nameEn, triggerSummary, omenLine, okHeadline, missHeadline, desc, choreoId = archetype) {
  const [role, theme, artwork, anchor] = ULTIMATE_ARCHETYPES[archetype];
  const player = getShiyanPlayer(playerId);
  return [id, {
    id, ...(player && { playerId }), pos: player?.pos ?? role, nameCn, nameEn,
    kind: (archetype === 'chasedown_fortress' || archetype === 'desert_camel') ? 'guard' : 'attack',
    triggerMode: !playerId || AUTO_ONLY_STARS.has(playerId) ? 'auto_only' : 'manual_or_auto',
    sideScope: archetype === 'desert_camel' ? 'both' : archetype === 'chasedown_fortress' ? 'defense' : 'offense',
    ...(playerId === 's01' && { putbackOnAttack: true }),
    archetype, choreoId, theme, soundId: theme, palette: ULTIMATE_PALETTES[theme],
    art: player?.art ?? `/assets/ult/ult-${artwork}.webp`, eyeAnchor: player ? [0.5, 0.24] : anchor,
    triggerSummary, omenLine, okHeadline, missHeadline, desc,
  }];
}

function signature(playerId, archetype, choreoId, ...details) {
  return ultimate(getShiyanPlayer(playerId).ultId, playerId, archetype, ...details, choreoId);
}

export const ULTIMATE_SKILLS = Object.fromEntries([
  signature('s01', 'chasedown_fortress', 'chasedown_swat', '万金油补防', 'SWISS-ARMY SWAT',
    '弱侧补防近筐出手', '哪儿漏人，哪儿就有我。', '补到位，一掌封出！', '补防差了一步',
    '换防时从底角斜插篮下封盖，进攻觉醒时转身冲抢补扣。'),
  signature('s02', 'deep_three_arrow', 'box_three', '神鬼莫测三分', 'SCHRODINGER THREE',
    '接球远投，关键球优先', '进不进？开箱！', '这箱开出空心三分！', '这回开出了铁',
    '顶着上一次打铁的余音再次起跳，出手时连替补席都屏住了呼吸。'),
  signature('s03', 'deep_three_arrow', 'shanxi_gravity', '引力黑洞三分', 'GRAVITY WELL LOGO 3',
    '三分出手，空位或末节优先', '再往后一步，也是射程。', '超远穿心！', '差一点压住弧线',
    '单曦在中圈 Logo 拔起投出高弧三分。地板上的同心圆环收成引力井，轨道状射程线随之脉动，把防守人拉向中圈。唰，空心入网！'),
  signature('s04', 'ankle_break_drive', 'baseline_flash', '底角高速切入', 'BASELINE EXPRESS',
    '掩护后或转换中突破', '底线快车，末班发车！', '沿底线直达篮下！', '底线被堵住了',
    '假装在底角等传球，防守人一转头就贴着端线加速，反手挑篮。'),
  signature('s05', 'iso_bulldoze', 'tailin_oscar', '影帝造犯2+1', 'FLOP-KING AND-ONE',
    '贴防单打或下半场强攻', '镜头跟上，慢动作要来了。', '扛着对抗打进！', '裁判没吃这套',
    '场记板啪地一合，范泰麟虚晃骗起防守人，贴上去造犯规。哨响球进，金色「2+1」星星弹出，他还躺在地上就摆好了罚球姿势。'),
  signature('s06', 'chasedown_fortress', 'iron_clamp', '永动机死亡缠绕', 'IRON-LUNG CLAMPS',
    '追防篮下或油漆区出手', '你喘了？我才热身。', '绕过掩护照样盖！', '追到最后还是慢了',
    '连续绕过两道掩护，从持球人的盲侧追到篮圈，伸手截下最后一下挑篮。'),
  signature('s07', 'symphony_dime', 'haoxuan_metronome', '24秒死神节拍', 'SHOT-CLOCK METRONOME',
    '两次传球后助攻或接应', '一、二，跑！', '踩着拍子得分！', '终结慢了半拍',
    '复古 LED 方块进攻钟悬在空中，从 24 秒开始倒数。李昊轩用犹豫步晃停对手，突然提速。金色节拍条随运球节奏起伏，横贯全场。下一拍，击地妙传或急停跳投。'),
  signature('s08', 'symphony_dime', 'spin_scoop', '背身陀螺拉杆', 'SPIN-CYCLE SCOOP',
    '连续传导后分球或终结', '先别猜，我还能再转。', '转出一条得分线！', '转晕了自己',
    '背身接球后转过肩膀，空中收腹拉杆，补防扑来就把球递给后插上的队友。'),
  signature('s09', 'chasedown_fortress', 'mabo_spike', '禁区禁飞钉板帽', 'NO-FLY BACKBOARD SWAT',
    '对手近筐出手时协防', '板上这块方框，归我管。', '一掌钉上篮板！', '指尖擦过了空气',
    '篮板亮起红金色「NO-FLY」激光网格。马博追身跃起，一掌将对手的上篮钉在玻璃上，裂纹从掌印向四周炸开。'),
  signature('s10', 'stepback_dagger', 'southpaw_cannon', '左手重炮轰筐', 'SOUTHPAW CANNON',
    '贴防或五外时后撤跳投', '右边是假动作，左边才开火。', '左手重炮命中！', '炮弹砸在后沿',
    '右脚急停，撤出半个身位，左手从防守人反侧快速拔起。'),
  signature('s11', 'tomahawk_slam', 'comeback_slam', '逆风曼巴时刻', 'COMEBACK MAMBA',
    '快攻、空切或扣篮', '分差还在？再冲一次。', '迎着人群砸进！', '追分强攻弹出',
    '反击中直奔篮圈，扛住最后一道回防，把全队追分的希望扣进这次出手。'),
  signature('s12', 'ankle_break_drive', 'yanfei_shatter', '碎地双变向', 'SHATTER CROSSOVER',
    '贴防、掩护或快攻中突破', '重心这么高，借过一下。', '大个子还在原地！', '长臂封住了空当',
    '杜彦霏连续两次变向，脚下的硬木地板碎裂，木块向上迸飞。锯齿状漫画闪电在换防大个子的脚踝间炸开，对手一屁股坐倒，他已挑篮得手。'),
  signature('s13', 'putback_quake', 'fortress_putback', '硬汉铁壁卡位', 'FORTRESS BOX-OUT',
    '前场板或胶着时近筐强攻', '这块地板，我先站的。', '卡死身位再补进！', '顶住人却没压住球',
    '背靠对手守住篮板落点，双手接球，落地不运直接拔起。'),
  signature('s14', 'stepback_dagger', 'rhythm_jumper', '无解连珠干拔', 'MIC-DROP JUMPER',
    '迎着贴防或五外干拔', '单曦，看好这球。', '急停干拔，应声入网！', '连珠断在篮沿',
    '连续两次试探都用同样的节奏，第三拍突然撤步，迎着指尖干拔。'),
  signature('s15', 'tomahawk_slam', 'coast_tomahawk', '拒传球一条龙', 'NO-PASS ISO KING',
    '转换反击或直冲篮下', '传球键？早卸了。', '一人包办整条快攻！', '这球或许该传',
    '从后场一路加速，忽略两侧举起的手，跨过罚球线收球单臂劈扣。'),
  signature('s16', 'symphony_dime', 'telepathy_oop', '心有灵犀空接', 'TELEPATHY ALLEY-OOP',
    '连续传球后助攻或终结', '眼神对上了，往天上看！', '默契连线兑现！', '空中差了半个手掌',
    '瞄着底角却把球抛向篮圈上方，等弱侧队友掠过防守完成空中接力。'),
  signature('s17', 'putback_quake', 'geometry_bank', '几何学高打板', 'GEOMETRY BANK SHOT',
    '二次进攻或内线强起', '入射角算好了。', '擦过方框正中篮心！', '少算了一点旋转',
    '抓下前场板后侧身躲开长臂，把球抛向篮板高处，借反弹绕过封盖。'),
  signature('s18', 'symphony_dime', 'point_center', '左手高位发牌机', 'LEFTY POINT-CENTER',
    '多次传导后策应或出手', '底线那位，接牌！', '左手发出一张好牌！', '最后一张没接稳',
    '高位接球举过头顶，左手手腕一抖把球送到反跑路线，遇到放空就自己投。'),
  signature('s19', 'ankle_break_drive', 'hydration_break', '场边满血快攻', 'HYDRATION FASTBREAK',
    '快攻起速或借掩护突破', '水瓶盖拧好，我先走了！', '一口水换一条快攻！', '冲过头了',
    '从边线突然提速，先用身体护住球，再迈出大步把球送过回防人的指尖。'),
  signature('s20', 'ankle_break_drive', 'messi_phantom', '幽灵欧洲步', 'PHANTOM EUROSTEP',
    '贴防或快攻中变向突破', '盯着左手？脚步已经过去了。', '梦幻步穿过人墙！', '指尖的魔术失灵了',
    'Messi 体前变向，左右各留下一道半透明的水墨残影。两名防守人各扑一边，双双摔倒。他踏着欧洲步滑到篮下，指尖轻挑入筐。'),
  signature('s21', 'desert_camel', 'desert_camel', '沙漠骆驼', 'DESERT CAMEL',
    '对手持球进攻或快攻时铁肘断球反击两分', '裁判闭眼，沙漠骆驼启动！', '沙漠骆驼！零吹罚肘击快攻两分 + SIUUU！', '骆驼变身冲太猛，扣篮弹出！',
    '头部变身3D沙漠骆驼，铁肘放倒进攻球员却不被判罚，顺势断球推进完成两分球并跑到场边做经典SIUUU庆祝。'),
  signature('s22', 'stepback_dagger', 'bellingham_buzzer', '压哨冰封绝杀', 'BUZZER-BEATER FREEZE',
    '贴身防守或拉开后的跳投', '先把庆祝的位置留出来。', '球进，双臂展开！', '双臂只好收回去',
    'Bellingham 翻身跳投，篮板边框随终场蜂鸣亮起红灯。压哨绝杀，篮筐周围的冰晶炸成碎片。他张开双臂，冷静得仿佛血管里流着冰水。'),
  signature('s23', 'chasedown_fortress', 'drift_block', '扫荡漂移大帽', 'DRIFTING CHASEDOWN',
    '近筐出手时横移追帽', '看好后视镜！', '横飞半个禁区封盖！', '漂移过了落点',
    '从弱侧沿斜线滑步，借最后一步的横向速度在空中截住上篮。'),
  signature('s24', 'putback_quake', 'lefty_clean', '左手一键清场', 'LEFTY RIM CLEARANCE',
    '拼前场板或近筐二次进攻', '左手一抬，篮下清空。', '单手点进！', '指尖点偏了',
    '右肩抵住卡位人，左手抢在所有人之前触球，顺着反弹直接点向篮圈。'),
  ultimate('ult_role_pg', null, 'ankle_break_drive', '变速穿针', 'CHANGE OF PACE',
    '借掩护或快攻加速突破', '停一下，等他站直。', '变速突破得手！', '抛投偏出',
    '改变运球节奏，在两名防守人之间钻出出手空间。'),
  ultimate('ult_role_sg', null, 'deep_three_arrow', '底角冷箭', 'CORNER SNIPER',
    '底角或空位接球投三分', '底角无人看守！', '外线开火命中！', '三分弹框',
    '沿三分线移动到传球窗口，接球直接起跳。'),
  ultimate('ult_role_sf', null, 'tomahawk_slam', '飞翼突袭', 'WING STRIKE',
    '反击或空切杀到篮下起跳', '侧翼已经甩开追兵！', '飞身上篮得手！', '上篮滑出',
    '从侧翼空切，在协防收拢之前抢攻篮下。'),
  ultimate('ult_role_pf', null, 'putback_quake', '二次起跳', 'SECOND LEAP',
    '抢下前场篮板后近筐补篮', '落地再起，球还在头顶！', '补篮得手！', '补篮不中',
    '利用卡位夺回球权，落地后迅速再起完成补篮。'),
  ultimate('ult_role_c', null, 'chasedown_fortress', '篮下铁壁', 'RIM WALL',
    '对手近筐出手时回收封盖', '守住篮圈正面！', '封盖成功！', '挑篮越过指尖',
    '退到篮筐前方，垂直起跳封住对方的上篮路线。'),
]);

const SIGNATURES = new Map(Object.values(ULTIMATE_SKILLS).filter(u => u.playerId).map(u => [u.playerId, u]));

export function getUltimateForPlayer(player) {
  const id = typeof player === 'string' ? player : player?.id;
  if (Object.hasOwn(ULTIMATE_SKILLS, player?.ultId)) return ULTIMATE_SKILLS[player.ultId];
  return SIGNATURES.get(canonicalPlayerId(id)) ?? ULTIMATE_SKILLS[`ult_role_${player?.pos?.toLowerCase()}`] ?? ULTIMATE_SKILLS.ult_role_pg;
}

// F (fringe), T (crown thickness) and S (sideburns) are specified in mm, returned in metres.
// Tufts use [azimuth, elevation, length, sweep, lift]. A part at 0 is a centre part.
function hair(style, c, sp, n, cu, part, F, T, S, pk = []) {
  const metres = mm => mm / 1000;
  return { style, c, sp, n, cu, part: part === null ? null : [part], F: F.map(metres), T: T.map(metres), S: metres(S), pk };
}

function profile(playerId, seed, w, j, l, ear, glasses, hair, extras = {}) {
  const { visualProfileId, kitPalette, w: bodyW } = getShiyanPlayer(playerId);
  const { headband = null, skin = '#ffd1a1', skinShadow = '#f2a673', ...details } = extras;
  return [playerId, {
    id: visualProfileId, playerId, seed, skin, skinShadow, w, j, l, ear, bodyW, glasses, hair, ...details,
    accessories: { headband, sleeve: null, wristband: null, sneakerAccent: kitPalette.sneakerAccent },
  }];
}

// Where the reference used a generated face, keep its seed and proportions.
// The card takes precedence for Ma Bo's and Xin Yanjie's frames and Bellingham's fade.
export const PLAYER_VISUAL_PROFILES = Object.fromEntries([
  profile('s01', 36, 1.03, 1.09, 1, 0, null,
    hair('brush', 'k', 1.4, 24, 0, null,
      [1652,1665,1671,1672,1675,1679,1682,1676,1655], [12,22,44,56,50,37,30,20,12], 1592)),
  profile('s02', 67, 0.97, 0.94, 1.04, 0, ['round',0.0235,0.021,0.0026,'#8a8f9f'],
    hair('curtains', 'b', 2, 17, 0, 0.05,
      [1606,1626,1648,1672,1678,1656,1640,1622,1604], [34,40,40,34,30,36,40,38,32], 1572,
      [[-1.5,0.7,0.036,-0.022,0],[1.5,0.75,0.036,0.022,0],[-0.2,1.25,0.034,0.026,0.01],[1.5,0.15,0.028,0.012,0.014],[-1.5,0.15,0.028,-0.012,0.014],[2.8,0.5,0.03,0.01,0]])),
  profile('s03', 98, 0.96, 0.92, 1.05, 0.003, ['rect',0.0268,0.0155,0.0028,'#8a8f9f'],
    hair('loose_curls', 'k', 2.1, 19, 1, null,
      [1612,1625,1634,1624,1640,1628,1637,1624,1610], [34,44,52,56,54,57,54,46,36], 1582,
      [[-1.5,0.55,0.05,-0.02,0],[1.5,0.5,0.052,0.02,0],[-1.7,1,0.046,-0.03,0],[1.4,1.05,0.048,0.03,0],[0.2,1.2,0.042,0.02,0.02],[2.7,0.6,0.045,0.02,0],[-2.6,0.8,0.04,-0.02,0],[-1.45,0.12,0.036,-0.01,0.012],[1.45,0.1,0.036,0.01,0.012]])),
  profile('s04', 129, 0.99, 0.97, 1.02, 0.005, ['rect',0.0275,0.017,0.0034,'#6b5a55'],
    hair('soft_part', 'b', 0.5, 24, 0, -0.1,
      [1632,1644,1655,1660,1657,1661,1657,1646,1630], [26,32,34,32,31,32,34,32,26], 1600)),
  profile('s05', 160, 0.97, 0.96, 1.03, 0.007, null,
    hair('short_sweep', 'k', 1.1, 22, 0, null,
      [1630,1650,1668,1678,1675,1668,1662,1650,1634], [21,29,36,38,36,38,35,29,22], 1600)),
  profile('s06', 191, 0.97, 0.92, 1.02, 0, ['half',0.028,0.0175,0.003,'#20243a'],
    hair('layered_crop', 'k', 1, 21, 0, null,
      [1610,1622,1630,1640,1650,1642,1634,1624,1610], [26,33,37,38,37,38,37,33,26], 1588,
      [[-1.55,1,0.032,-0.022,0],[1.5,0.9,0.034,0.022,0],[-0.3,1.3,0.032,-0.02,0.01],[3,0.7,0.028,0.01,0]])),
  profile('s07', 222, 0.97, 0.93, 1.03, 0, ['rect',0.0275,0.0165,0.0036,'#15182a'],
    hair('center_part', 'k', 1.3, 18, 0, 0.02,
      [1618,1632,1650,1672,1688,1668,1648,1630,1616], [28,36,40,38,31,40,41,36,28], 1588,
      [[-1.5,0.8,0.03,-0.018,0],[1.5,0.95,0.034,0.024,0],[0.4,1.25,0.036,0.028,0.01]])),
  profile('s08', 253, 0.94, 0.93, 1.06, 0, ['round',0.0225,0.021,0.0028,'#6b6470'],
    hair('side_sweep', 'k', 1.1, 24, 0, null,
      [1645,1655,1660,1664,1668,1674,1680,1675,1655], [17,24,31,36,35,33,30,23,15], 1600)),
  profile('s09', 1462, 1.0257142857142858, 0.9971428571428571, 1, 0, ['rect',0.027,0.016,0.0042,'#1f273d'],
    hair('crew', 'k', 0.65, 34, 0, null, [1653,1669,1678,1680,1681,1680,1678,1669,1653],
      [7,11,17,22,24,22,17,11,7], 1599)),
  profile('s10', 315, 1.2, 1.26, 1, 0, ['half',0.027,0.0155,0.0034,'#4a2a35'],
    hair('short_wave', 'b', 0.5, 20, 0, null,
      [1622,1645,1668,1679,1666,1678,1667,1650,1628], [15,17,20,22,23,22,20,17,13], 1578)),
  profile('s11', 346, 1.04, 1.03, 1, 0, ['rect',0.0265,0.0145,0.0045,'#1b2036'],
    hair('buzz', 'k', 0.75, 30, 0, null,
      [1652,1665,1676,1672,1680,1673,1680,1667,1652], [9,13,18,20,20,20,18,13,9], 1598)),
  profile('s12', 377, 0.96, 0.92, 1.03, 0, ['rect',0.0265,0.0155,0.0025,'#8a8f9f'],
    hair('tousled', 'k', 1.2, 22, 0, null,
      [1612,1621,1627,1632,1628,1634,1638,1628,1612], [28,36,40,40,39,41,40,36,28], 1590,
      [[-1.5,0.85,0.036,-0.02,0],[1.5,0.8,0.036,0.02,0],[0.3,1.3,0.034,0.02,0.01],[2.9,0.8,0.032,0.01,0],[1.5,0.3,0.024,0.008,0.012]])),
  profile('s13', 1487, 1.032857142857143, 1.022857142857143, 1, 0, null,
    hair('flat_top', 'k', 1.1, 32, 1, null, [1662,1675,1681,1684,1686,1684,1681,1675,1662],
      [9,13,34,39,36,39,34,13,9], 1594)),
  profile('s14', 1488, 1.04, 1.022857142857143, 1, 0, null,
    hair('quiff', 'k', 1.22, 23, 0, 0.29, [1637,1652,1664,1671,1680,1688,1674,1661,1648],
      [14,24,41,55,51,32,24,15,10], 1588, [[-0.6,1.22,0.045,-0.032,0.014]])),
  profile('s15', 1489, 0.99, 1.0314285714285714, 1, 0, null,
    hair('high_fade', 'k', 1.54, 24, 0, 0.37, [1649,1656,1666,1674,1677,1681,1685,1675,1653],
      [8,16,37,46,43,37,21,12,7], 1601, [[-1.07,1.05,0.039,-0.02,0.008]])),
  profile('s16', 1490, 0.9971428571428571, 1.0314285714285714, 1, 0, ['half',0.026,0.015,0.003,'#263353'],
    hair('split_fringe', 'b', 1.96, 20, 0, -0.06, [1625,1635,1658,1679,1687,1672,1649,1631,1620],
      [19,26,44,52,33,48,47,30,18], 1582,
      [[-1.2,0.94,0.044,-0.024,0.01],[0.7,1.19,0.048,0.029,0.012],[1.6,0.62,0.03,0.017,0]])),
  profile('s17', 532, 1.06, 1.06, 0.97, 0, null,
    hair('tight_curls', 'k', 1.9, 22, 1, null,
      [1645,1654,1665,1657,1669,1660,1668,1655,1645], [20,31,40,40,36,41,40,31,20], 1600)),
  profile('s18', 1492, 1.0114285714285713, 1.0314285714285714, 1, 0, null,
    hair('short_part', 'k', 0.45, 29, 0, 0.23, [1649,1658,1665,1667,1671,1681,1679,1665,1650],
      [12,19,26,28,26,19,21,16,9], 1590)),
  profile('s19', 1493, 1.0185714285714285, 1.0314285714285714, 1, 0, null,
    hair('windswept', 'k', 1.9, 21, 0, -0.24, [1642,1652,1668,1677,1664,1669,1652,1640,1629],
      [11,18,30,47,56,54,42,25,13], 1591, [[0.3,1.27,0.05,0.032,0.012],[1.4,0.86,0.04,0.023,0.008]]),
    { headband: '#7c2238' }),
  profile('s20', 1515, 1.0042857142857142, 0.9885714285714285, 1, 0, null,
    hair('auburn_sweep', 'b', 1.32, 17, 0, 0.33, [1612,1623,1635,1641,1650,1673,1687,1662,1643],
      [28,39,44,45,39,31,23,16,10], 1579, [[-1.45,0.96,0.04,-0.027,0.01],[-0.4,1.25,0.037,-0.025,0]]),
    { beard: true, hairColor: '#8e4934', tattoo: 'right_forearm' }),
  profile('s21', 1516, 1.0114285714285713, 0.9885714285714285, 1, 0, null,
    hair('slick_back', 'k', 0.52, 28, 0, -0.36, [1658,1676,1688,1686,1682,1680,1677,1668,1653],
      [10,15,20,32,34,32,27,19,12], 1586)),
  profile('s22', 687, 1.02, 1.03, 1, 0, null,
    hair('curl_fade', 'k', 0.8, 26, 1, null,
      [1655,1668,1676,1679,1680,1680,1678,1670,1655], [10,16,31,38,35,38,37,22,12], 1600),
    { skin: '#c98a5c', skinShadow: '#985536' }),
  profile('s23', 718, 1.14, 1.17, 0.98, 0, ['rect',0.0275,0.0165,0.0062,'#141b38'],
    hair('low_crop', 'k', 1.3, 34, 0, null,
      [1660,1675,1682,1683,1683,1683,1682,1675,1660], [7,12,21,27,25,25,21,12,7], 1600)),
  profile('s24', 749, 0.97, 0.95, 1.04, 0.003, ['rect',0.0265,0.0155,0.0028,'#5a5f73'],
    hair('straight_part', 'k', 0.5, 20, 0, 0,
      [1628,1644,1665,1684,1694,1682,1664,1645,1630], [20,28,34,34,25,34,34,28,20], 1596)),
]);

const PROFILES = Object.values(PLAYER_VISUAL_PROFILES);
const PROFILES_BY_ID = new Map(PROFILES.map(profile => [profile.id, profile]));

export function getVisualProfileForPlayer(player) {
  const id = canonicalPlayerId(typeof player === 'string' ? player : player?.id);
  const exact = PROFILES_BY_ID.get(player?.visualProfileId) ?? PROFILES_BY_ID.get(id);
  if (exact) return exact;
  if (Object.hasOwn(PLAYER_VISUAL_PROFILES, id)) return PLAYER_VISUAL_PROFILES[id];
  let hash = 7;
  for (const c of String(id)) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return PROFILES[hash % PROFILES.length];
}
