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

export const ULTIMATE_RULES = {
  maxPerMatch: 6,
  cooldownTicks: 150,
  awakenCost: 75,
  awakenOverdriveShots: 3,
  cinemaPauseTicks: 48,
};

const ULTIMATE_PALETTES = {
  lightning: ['#efbd42', '#cf4934', '#fbefd5', '#172447'],
  frost: ['#3863a0', '#81baba', '#f7eed5', '#16284b'],
  flame: ['#ce382b', '#e88b38', '#f9e2ad', '#311e38'],
  quake: ['#b45235', '#d99c49', '#f5e5c7', '#30263b'],
  fortress: ['#24665f', '#c54035', '#f2cd78', '#142441'],
  symphony: ['#434f92', '#ab4560', '#ebc96f', '#211f40'],
};

// Eye anchors are UV coordinates in each cut-out, including its transparent margin.
const ULTIMATE_ARCHETYPES = {
  ankle_break_drive: ['PG', 'lightning', 'pg', [0.48, 0.21]],
  deep_three_arrow: ['SG', 'frost', 'sg', [0.51, 0.28]],
  tomahawk_slam: ['SF', 'flame', 'sf', [0.45, 0.32]],
  putback_quake: ['PF', 'quake', 'pf', [0.53, 0.29]],
  chasedown_fortress: ['C', 'fortress', 'c', [0.50, 0.34]],
  symphony_dime: ['PG', 'symphony', 'rival', [0.46, 0.22]],
  stepback_dagger: ['PG', 'lightning', 'rival', [0.46, 0.22]],
  iso_bulldoze: ['PG', 'quake', 'rival', [0.46, 0.22]],
};

function ultimate(id, playerId, archetype, nameCn, nameEn, triggerSummary, omenLine, okHeadline, missHeadline, desc) {
  const [pos, theme, art, eyeAnchor] = ULTIMATE_ARCHETYPES[archetype];
  return [id, {
    id, ...(playerId && { playerId }), pos, nameCn, nameEn, kind: pos === 'C' ? 'guard' : 'attack',
    archetype, theme, soundId: theme, palette: ULTIMATE_PALETTES[theme], art: `/assets/ult/ult-${art}.webp`,
    eyeAnchor, triggerSummary, omenLine, okHeadline, missHeadline, desc,
  }];
}

export const ULTIMATE_SKILLS = Object.fromEntries([
  ultimate('ult_lightning_step', 'crimson_flame_1', 'ankle_break_drive', '电光第一步', 'LIGHTNING FIRST STEP',
    '贴防、掩护或快攻中突破', '左肩一沉，重心已经骗过！', '一步过人！', '补防封住了角度',
    '借掩护突然变向，从领防人脚边加速切入，抢在协防前出手。'),
  ultimate('ult_ice_arrow', 'crimson_flame_2', 'deep_three_arrow', '冰血三分箭', 'ICE-VEIN 3PT ARROW',
    '三分出手，空位或关键球优先', '接球，屈膝，指尖对准篮心。', '三分穿网！', '远投磕在后沿',
    '沿底线反跑接球，借起跳的惯性把球投过扑来的长臂。'),
  ultimate('ult_tomahawk', 'crimson_flame_3', 'tomahawk_slam', '战斧滑翔机', 'TOMAHAWK GLIDER',
    '快攻起速或直冲篮下终结', '弱侧起飞，篮下只剩最后一道防线！', '滑翔得手！', '空中失去平衡',
    '从弱侧斜切起跳，单手把球拉到脑后，迎着补防完成终结。'),
  ultimate('ult_iron_glass', 'crimson_flame_4', 'putback_quake', '铁血篮板王', 'IRON GLASS CRASHER',
    '抢前场板或胶着时冲击内线', '球还没落，他已卡住身位！', '内线强起得分！', '近筐出手弹出',
    '盯住篮圈反弹方向，挤进篮下，用第二次起跳争取补篮。'),
  ultimate('ult_no_fly_zone', 'crimson_flame_5', 'chasedown_fortress', '禁区禁飞区', 'NO-FLY ZONE RIM',
    '对手攻入油漆区时协防护筐', '等他先起跳，再封出手点！', '迎面钉板！', '慢了半拍',
    '从弱侧回收，在球离手后伸臂将它扇离篮圈。'),
  ultimate('ult_imperial_symphony', 'lingnan_knights_1', 'symphony_dime', '铁骑交响曲', 'IMPERIAL SYMPHONY',
    '连续传球后送出助攻或终结', '再传一次，空位就在那里！', '传切奏效！', '最后一投偏出',
    '连续转移调动防线，找到切入的队友，或接回传投篮。'),
  ultimate('ult_thunder_stepback', 'bay_thunder_1', 'stepback_dagger', '雷霆后撤步', 'THUNDER STEPBACK',
    '贴防或五外拉开时后撤跳投', '急停，防守还在往前冲！', '撤步命中！', '后撤跳投短了',
    '压低运球逼退对手，突然收球后撤，拉开跳投空间。'),
  ultimate('ult_iron_iso', 'iron_dukes_1', 'iso_bulldoze', '铁城孤胆破', 'IRON FORTRESS ISO',
    '单挑、贴防或下半场强攻', '清空强侧，留给我！', '顶开防守得分！', '强攻未果',
    '用肩背护球，顶住对抗后转身拔起，把握单打机会。'),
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
  return SIGNATURES.get(id) ?? ULTIMATE_SKILLS[`ult_role_${player?.pos?.toLowerCase()}`] ?? ULTIMATE_SKILLS.ult_role_pg;
}

// F (fringe), T (crown thickness) and S (sideburns) are specified in mm, returned in metres.
// Tufts use [azimuth, elevation, length, sweep, lift]. A part at 0 is a centre part.
function hair(style, c, sp, n, cu, part, F, T, S, pk = []) {
  const metres = mm => mm / 1000;
  return { style, c, sp, n, cu, part: part === null ? null : [part], F: F.map(metres), T: T.map(metres), S: metres(S), pk };
}

function profile(playerId, number, skin, skinShadow, w, j, l, ear, bodyW, glasses, hair,
  headband, sleeve, wristband, sneakerAccent) {
  return [playerId, {
    id: 'v' + String(number).padStart(2, '0'), playerId, seed: number * 31 + 5,
    skin, skinShadow, w, j, l, ear, bodyW, glasses, hair,
    accessories: { headband, sleeve, wristband, sneakerAccent },
  }];
}

export const PLAYER_VISUAL_PROFILES = Object.fromEntries([
  profile('crimson_flame_1', 1, '#edb381', '#bf754c', 0.98, 0.96, 1.03, 0.003, 0.94, null,
    hair('windswept', 'k', 1.9, 21, 0, -0.24, [1642,1652,1668,1677,1664,1669,1652,1640,1629],
      [11,18,30,47,56,54,42,25,13], 1591, [[0.3,1.27,0.05,0.032,0.012],[1.4,0.86,0.04,0.023,0.008]]),
    '#bf3430', 'right', 'left', '#e8b83f'),
  profile('crimson_flame_2', 2, '#f6cda6', '#d99570', 0.95, 0.92, 1.06, 0.002, 0.96,
    ['half', 0.026, 0.015, 0.003, '#263353'],
    hair('curtains', 'k', 0.8, 18, 0, 0.04, [1616,1632,1651,1674,1690,1666,1647,1628,1612],
      [24,32,39,37,27,38,42,34,25], 1584, [[-1.4,0.65,0.029,-0.015,0.004]]),
    null, 'left', 'right', '#43649b'),
  profile('crimson_flame_3', 3, '#cf8c5b', '#9d5739', 1.03, 1.06, 0.99, 0.004, 1.02, null,
    hair('high_top', 'b', 1.8, 26, 1, null, [1657,1670,1675,1670,1680,1673,1679,1665,1655],
      [8,14,42,58,60,59,45,16,9], 1603, [[-0.8,1.13,0.041,-0.02,0.012],[0.72,1.2,0.044,0.022,0.009]]),
    '#f6e5c3', null, 'right', '#cb4133'),
  profile('crimson_flame_4', 4, '#e0a16c', '#af6544', 1.1, 1.15, 0.97, 0.006, 1.09, null,
    hair('crew', 'k', 0.65, 34, 0, null, [1653,1669,1678,1680,1681,1680,1678,1669,1653],
      [7,11,17,22,24,22,17,11,7], 1599),
    null, 'right', 'left', '#253450'),
  profile('crimson_flame_5', 5, '#bc794c', '#874631', 1.13, 1.19, 1.04, 0.001, 1.14, null,
    hair('flat_top', 'k', 1.1, 32, 1, null, [1662,1675,1681,1684,1686,1684,1681,1675,1662],
      [9,13,34,39,36,39,34,13,9], 1594),
    '#222b44', 'left', null, '#e4a543'),
  profile('crimson_flame_6', 6, '#f2bf94', '#c6845e', 0.96, 0.91, 1.01, 0.005, 0.92,
    ['round', 0.023, 0.02, 0.0028, '#574942'],
    hair('soft_crop', 'b', 0.7, 20, 1, -0.13, [1628,1640,1648,1657,1654,1649,1645,1638,1624],
      [19,28,34,35,32,32,30,24,18], 1595),
    null, null, 'left', '#964132'),
  profile('crimson_flame_7', 7, '#eab086', '#c07954', 0.99, 0.95, 1.05, 0.001, 0.98, null,
    hair('side_sweep', 'b', 1.32, 17, 0, 0.33, [1612,1623,1635,1641,1650,1673,1687,1662,1643],
      [28,39,44,45,39,31,23,16,10], 1579, [[-1.45,0.96,0.04,-0.027,0.01],[-0.4,1.25,0.037,-0.025,0]]),
    '#f4dfb9', 'right', null, '#c45239'),
  profile('crimson_flame_8', 8, '#d3966e', '#9b5845', 1.04, 1.03, 1.02, 0.007, 1.04, null,
    hair('taper', 'k', 1.25, 28, 0, -0.31, [1645,1668,1683,1674,1676,1669,1661,1656,1640],
      [8,12,19,32,40,38,26,16,8], 1600),
    null, 'left', 'right', '#334562'),
  profile('crimson_flame_9', 9, '#e4a975', '#b56c46', 1.02, 1.08, 0.96, 0.003, 1.06, null,
    hair('loose_curls', 'b', 2.05, 16, 1, null, [1614,1631,1625,1645,1631,1640,1627,1636,1618],
      [33,46,50,54,49,56,48,42,32], 1576,
      [[-1.6,0.48,0.047,-0.018,0],[-0.9,1.08,0.045,-0.021,0.009],[1.3,0.83,0.051,0.03,0.01],[2.9,0.5,0.033,0.012,0]]),
    '#be392a', null, 'left', '#d09747'),
  profile('crimson_flame_10', 10, '#e8b98e', '#b9795c', 1.09, 1.12, 1.05, 0.004, 1.12,
    ['rect', 0.027, 0.016, 0.0042, '#1f273d'],
    hair('short_part', 'k', 0.45, 29, 0, 0.23, [1649,1658,1665,1667,1671,1681,1679,1665,1650],
      [12,19,26,28,26,19,21,16,9], 1590),
    null, null, 'right', '#8c302b'),
  profile('lingnan_knights_1', 11, '#efbb88', '#bd7857', 1.01, 0.98, 1.05, 0.002, 0.95, null,
    hair('quiff', 'k', 1.22, 23, 0, 0.29, [1637,1652,1664,1671,1680,1688,1674,1661,1648],
      [14,24,41,55,51,32,24,15,10], 1588, [[-0.6,1.22,0.045,-0.032,0.014]]),
    null, 'right', 'left', '#c4a04c'),
  profile('lingnan_knights_2', 12, '#f2c39e', '#ce8b6c', 0.97, 0.94, 1.02, 0.004, 0.97,
    ['rect', 0.0265, 0.0155, 0.0035, '#575f7b'],
    hair('straight_fringe', 'k', 0.88, 25, 0, null, [1616,1624,1633,1629,1635,1632,1639,1627,1619],
      [23,30,35,38,37,36,36,31,24], 1580),
    null, 'left', null, '#3c5290'),
  profile('lingnan_knights_3', 13, '#d59a63', '#9e5d3e', 1.04, 1.01, 0.98, 0.003, 1.01, null,
    hair('faux_hawk', 'b', 2.16, 19, 0, null, [1655,1661,1676,1666,1650,1664,1676,1662,1655],
      [7,12,23,43,61,44,21,11,7], 1602, [[0,1.3,0.057,0.007,0.02],[2.98,0.86,0.048,-0.006,0.02]]),
    '#273d72', null, 'right', '#d3a946'),
  profile('lingnan_knights_4', 14, '#c58660', '#91503b', 1.08, 1.13, 1.01, 0.005, 1.08, null,
    hair('buzz', 'k', 0.38, 36, 0, null, [1664,1674,1683,1685,1687,1685,1683,1674,1664],
      [7,8,10,12,13,12,10,8,7], 1606),
    '#f1dfbd', 'right', null, '#293c69'),
  profile('lingnan_knights_5', 15, '#e4aa7e', '#b27053', 1.16, 1.2, 0.98, 0.001, 1.15, null,
    hair('tight_curls', 'k', 1.56, 31, 1, null, [1646,1659,1672,1662,1676,1662,1670,1655,1648],
      [14,22,31,35,33,36,30,24,14], 1592),
    null, 'left', 'right', '#a75140'),
  profile('bay_thunder_1', 16, '#dfa278', '#ad6748', 0.96, 0.93, 1.07, 0.004, 0.93, null,
    hair('split_spikes', 'b', 1.96, 20, 0, -0.06, [1625,1635,1658,1679,1687,1672,1649,1631,1620],
      [19,26,44,52,33,48,47,30,18], 1582,
      [[-1.2,0.94,0.044,-0.024,0.01],[0.7,1.19,0.048,0.029,0.012],[1.6,0.62,0.03,0.017,0]]),
    '#26594e', 'left', 'right', '#e0b653'),
  profile('bay_thunder_2', 17, '#f3c49b', '#c68262', 0.98, 1, 1.03, 0.003, 0.99, null,
    hair('wave', 'k', 1.25, 22, 1, -0.28, [1632,1657,1671,1664,1647,1638,1644,1628,1619],
      [17,23,32,42,46,45,40,29,21], 1587, [[1.54,0.85,0.036,0.024,0.006]]),
    null, 'right', null, '#347364'),
  profile('bay_thunder_3', 18, '#b97c56', '#824631', 1.05, 1.08, 1, 0.006, 1.03, null,
    hair('curl_fade', 'k', 1.62, 27, 1, null, [1651,1664,1661,1673,1668,1678,1666,1668,1651],
      [8,13,29,42,46,44,30,14,8], 1604, [[-0.4,1.16,0.035,-0.012,0.007]]),
    '#e8d5ad', null, 'left', '#b56139'),
  profile('bay_thunder_4', 19, '#ebb384', '#ba7353', 1.07, 1.11, 1.02, 0.002, 1.07,
    ['half', 0.0275, 0.016, 0.0038, '#403334'],
    hair('brush', 'b', 1.35, 30, 0, null, [1648,1656,1665,1674,1671,1676,1669,1658,1648],
      [10,17,27,33,35,33,28,18,10], 1596),
    null, null, 'right', '#244a4b'),
  profile('bay_thunder_5', 20, '#d69d71', '#a25c40', 1.1, 1.14, 1.06, 0.005, 1.13, null,
    hair('slick_back', 'k', 0.52, 28, 0, -0.36, [1658,1676,1688,1686,1682,1680,1677,1668,1653],
      [10,15,20,32,34,32,27,19,12], 1586),
    '#255d55', 'right', 'left', '#d5a644'),
  profile('iron_dukes_1', 21, '#ca8659', '#945239', 1.05, 1.12, 0.97, 0.002, 1, null,
    hair('high_fade', 'k', 1.54, 24, 0, 0.37, [1649,1656,1666,1674,1677,1681,1685,1675,1653],
      [8,16,37,46,43,37,21,12,7], 1601, [[-1.07,1.05,0.039,-0.02,0.008]]),
    '#482e59', 'right', 'left', '#c8923b'),
  profile('iron_dukes_2', 22, '#f4c9a1', '#c98a68', 0.94, 0.91, 1.05, 0.003, 0.95,
    ['round', 0.0228, 0.0198, 0.0025, '#69677c'],
    hair('long_part', 'b', 1.08, 18, 0, 0.12, [1608,1620,1632,1654,1673,1681,1656,1626,1609],
      [30,37,42,40,35,30,39,36,29], 1574, [[-1.5,0.58,0.033,-0.016,0],[1.53,0.6,0.032,0.017,0]]),
    null, 'left', null, '#6a4267'),
  profile('iron_dukes_3', 23, '#dca172', '#ac6349', 1, 1.04, 1.04, 0.006, 1.02, null,
    hair('tousled', 'k', 2.12, 17, 0, null, [1616,1637,1628,1651,1632,1655,1637,1640,1623],
      [24,35,48,51,55,47,45,34,23], 1581,
      [[-1.62,0.74,0.044,-0.021,0.01],[0.45,1.2,0.05,0.03,0.015],[1.33,0.91,0.038,0.022,0.006]]),
    '#efe0bf', null, 'right', '#3c3051'),
  profile('iron_dukes_4', 24, '#b7764d', '#82422e', 1.14, 1.18, 0.99, 0.004, 1.1, null,
    hair('low_crop', 'k', 0.92, 33, 1, null, [1658,1670,1681,1678,1682,1678,1681,1670,1658],
      [8,12,18,20,19,20,18,12,8], 1597),
    null, 'left', 'right', '#ac6347'),
]);

const PROFILES = Object.values(PLAYER_VISUAL_PROFILES);
const PROFILES_BY_ID = new Map(PROFILES.map(profile => [profile.id, profile]));

export function getVisualProfileForPlayer(player) {
  const id = typeof player === 'string' ? player : player?.id ?? '';
  const exact = PROFILES_BY_ID.get(player?.visualProfileId) ?? PROFILES_BY_ID.get(id);
  if (exact) return exact;
  if (Object.hasOwn(PLAYER_VISUAL_PROFILES, id)) return PLAYER_VISUAL_PROFILES[id];
  let hash = 7;
  for (const c of String(id)) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return PROFILES[hash % PROFILES.length];
}
