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
  quarterSeconds: 180, // 3 real minutes per quarter (scaled pace = realistic ~95-115 scorelines!)
  overtimeSeconds: 60,
  shotClockSeconds: 24,
  offensiveReboundShotClock: 14,
  foulOutLimit: 6,
  teamBonusFouls: 5,
  timeoutsPerHalf: 3,
  maxTimeouts: 7,
};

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
];

export const PLAY_PHASES = ['transition', 'setup', 'screen_action', 'read_react', 'finish', 'rebound_battle'];
export const CONTACT_KINDS = ['screen', 'body_bump', 'boxout', 'block'];
