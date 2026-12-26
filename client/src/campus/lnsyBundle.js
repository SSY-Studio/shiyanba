// AUTO-ASSEMBLED ES MODULE WRAPPER FOR VENDORED LNSY CAMPUS 3D GEOMETRY
// Source: ./lnsy-vendor/*.js (excluding standalone 02-core.js viewport bootstrap)
// All scene state is scoped cleanly inside assembleLnsyCampus() for safe SPA mount/dispose.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export function assembleLnsyCampus({
  renderer,
  scene,
  camera,
  shadowQuality = 'medium',
  includeCity = true,
  includeSection = false,
} = {}) {
  const MAX_ANISO = Math.min(
    8,
    Math.max(
      1,
      renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function'
        ? renderer.capabilities.getMaxAnisotropy()
        : 1
    )
  );

  const modelRoot = new THREE.Group();
  modelRoot.name = 'modelRoot';
  scene.add(modelRoot);

  function markShadowDirty() {
    if (renderer && renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
  }

  const QUALITY = { level: shadowQuality || 'medium', composer: null, gtao: null };

  let _seed = 20241110;
  function rand() {
    _seed |= 0; _seed = (_seed + 0x6D2B79F5) | 0;
    let t = Math.imul(_seed ^ (_seed >>> 15), 1 | _seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rr = (a, b) => a + (b - a) * rand();
  const lerp = (a, b, t) => a + (b - a) * t;

// ===== VENDOR: 00-config.js =====

/* =====================================================================
 * CONFIG —— 关键尺寸、楼层数、待确认对象集中于此，便于一处修改
 * 坐标：1 单位 = 1 米；+X = 东，+Z = 南（−Z = 北），+Y = 上；原点 = 跑道中心
 * 建筑轮廓全部来自 src/js/01-mapdata.js（tools/convert-map.mjs 由 ref/map_raw.txt 生成）
 * ===================================================================== */
const CONFIG = {
  // 真北相对 −Z 轴的偏转角（度，俯视顺时针为正）。由 tools/convert-map.mjs 以跑道北直道边
  // (426,983)→(769,962) 求得 3.5035°：地图整体绕跑道中心旋转此角，使跑道长轴 ∥ 世界 X 轴。
  northAngle: 3.5035,
  floorHeight: 3.6,          // 默认层高（m）

  track: {
    innerRadius: 36.5, straight: 84.39, lanes: 8, laneWidth: 1.22, lineWidth: 0.05,
    extFromMap: true,         // 北直道东西延长段长度按地图 pitch0 北侧带端点自动取值
    extEast: 38.4, extWest: 43.4,   // extFromMap=false 时使用
    drainWidth: 0.3, kerbWidth: 0.05, kerbHeight: 0.05,
  },
  field: {
    length: 105, width: 68, lineWidth: 0.12,
    centerCircle: 9.15, penaltyArea: [40.32, 16.5], goalArea: [18.32, 5.5],
    penaltySpot: 11, cornerArc: 1, stripeWidth: 3.5,
  },
  // 八人制场地（用户确认）：以 11 人制大场中线为界横向均分为东、西两片；无专用标线，仅以球门体现——
  // 每片在南、北边线附近（该片东西向中点）各一座 5 × 2 m 球门，门口朝场内；地面只保留 11 人制白色标线
  eightPitches: {
    count: 2,                 // 片数（沿东西向均分）
    goalInset: 0.0,           // 球门门线距大场边线的内收距离（m）
    // v7（用户照片 field_north_stand.jpg + 用户确认）：与 11 人制门同样式——白色圆钢管门框 + 落地后撑框架 + 白色大网眼球网
    goal: { width: 5.0, height: 2.0, depth: 1.2, base: 1.5, tube: 0.08 },
  },
  // v7：11 人制标准球门（用户照片 + 用户确认）：大场东、西端线中点各 1 座；顶部后撑横杆向后伸 top m，侧面斜撑落地到 base m，底部方框
  bigGoal: { width: 7.32, height: 2.44, top: 2.0, base: 2.4, tube: 0.12 },
  // v7：中圈校徽（网络航拍 + 用户确认）：红色菱形（对角线 dx 沿场地长轴、dz 沿短轴）+ 白色 S/燕子造型 + 星 + “1949”
  // faceNorth = false：按航拍（自南向北拍，图案正向），从南侧看台看去为正
  emblem: { dx: 10.0, dz: 5.0, faceNorth: false },
  // v7：操场南侧看台 + 看台下室内乒乓球室（用户照片 field_north_stand.jpg + 用户确认南侧）
  // side：'south' 跑道南直道外、南围墙内（默认，用户确认）| 'north'（仅镜像摆放；北侧为主楼前抬高平台，几何上放不下，见信息卡）
  stand: {
    // v8（用户确认）：座椅区沿南直道占满全长，覆盖足球场东西全长（105 m）以上；v7 按照片测得的约 54 m 与西段附楼作废
    side: 'south', length: 108, cx: 0, gap: 1.5,          // v9：东端 = cx + length/2；westToWall 时西端由圆角墙决定        // 座椅区长度（m）、中心 x；跑道外缘到看台前墙的距离
    // v9（用户确认）：阶梯更宽更矮、整体更缓——每级踏深 tread m、级高 riser m；排数按看台前墙到南围墙的进深取 rows（不压围墙）
    wallH: 3.5, walkway: 1.0, rows: 5, tread: 0.88, riser: 0.38, backParapet: 1.1,
    // 座椅色块（自东向西 = 从场内北望看台时从左到右）：蓝 | 橙 | 绿 | 蓝，数值为长度占比
    colors: [['blue', 0.2], ['orange', 0.3], ['green', 0.28], ['blue', 0.22]],
    tables: 12, windowEvery: 4.0, win: [1.6, 0.8, 1.6],
    // v9（用户确认）：两组楼梯，分别在东、西八人制球门背后、向看台中部偏 shift m；每组 = 中间一樘进入乒乓球室的双开栅栏玻璃门 + 左右各一部贴前墙对称斜上的楼梯
    stairGroups: { shift: 2.0, door: { w: 2.4, h: 2.5 }, width: 1.25, gapFromDoor: 0.35 },
    westToWall: true,                                     // v9（用户确认）：看台最西端直抵西南角圆角围墙（座椅区西端按圆弧裁切），length 仅定东端位置
    annexWest: 0,                                         // v8：座椅区占满全长后西段附楼并入（取 0）
  },
  // v7：主楼前绿色塑胶场地抬高平台（用户确认）：比跑道/操场高 h m；南缘下 southSteps 级、西缘下 westSteps 级仿大理石台阶（踏面 tread m）
  // 西侧三级台阶的总高仍取 h（每级约 h/3 ≈ 0.18 m），与“每级 25–30 cm”不能同时满足，见汇报
  // v8（用户确认）：篮球场 L / 排球场 O / 西侧柏油路一带整体比操场跑道面低 d m，统一为连续柏油面；跑道（北直道西端外）与柏油路交界处一段 slope m 长缓坡；
  // path1 在 rampZ[0]→rampZ[1] 间由 0 渐降到 −d，与北侧道路衔接
  westLow: { d: 0.27, slope: 0.5, rampZ: [-112, -105.6] },
  // v8：东缘无台阶（用户确认）；西缘三级台阶落到低 d 的柏油路，每级 (h + d)/3 ≈ 0.27 m
  frontPlatform: { h: 0.55, southSteps: 2, westSteps: 3, eastSteps: 0, tread: 0.35, xWest: -71.2, xEast: 57.2, zSouth: -47.0 },
  // v7：平台南缘、西缘梧桐（悬铃木）树池（用户确认）：方形木条凳树池 + 四角仿大理石柱 + 树下连翘
  planeRow: { south: 10, west: 2, pool: 3.0, seatH: 0.45, seatW: 0.4, post: 0.3, skipFlag: 12 },   // v8：南缘间距约 13.9 m、西缘 3 棵（含西南角共用 1 棵）；升旗台中心 ±12 m 内不放树池
  events: {
    // v7：网络航拍显示东半圆区为绿色扇形投掷落地区（扇尖在南、向北张开），两端半圆区为红色塑胶面；跳远/跳高相应移至西半圆区（推定）
    turfHalfLen: 55,          // 草坪东西半长（m）：|x| > 此值的半圆区为红色塑胶（航拍）
    longJump: { x: -62, zStart: -22, board: 16, tripleBoard: 5, pit: [18, 27], pitWidth: 2.75 },
    shotPut: { center: [62.5, 12], dir: -Math.PI / 2, radius: 20, turf: true },
    highJump: { bar: [-73, -10], fanRadius: 9 },
  },

  /* —— 有名建筑：floors = 地上层数；fh = 层高；basis 为外观依据 —— */
  buildings: {
    main:    { poly: '主教学楼', name: '主教学楼', floors: 6, towerFloors: 8, fh: 3.6,   // 东段 6 层（L013 O001 数窗行）；中央塔楼约 8 层到拱券（L014 L021）
               // 西端退台：自西向东的分段（地图 x 单位）与层数（L014 左侧 4–5 层跌落）
               westSteps: [{ mx0: 0, mx1: 479, floors: 4 }, { mx0: 479, mx1: 500, floors: 5 }],
               tower: { mx0: 517, mx1: 570 },            // 中央塔楼（南立面凸出段）
               goldTextMx: [585, 700],                   // 金色大字所在东段（地图 x），单字分立（L013）
               flag: [543, 958],                         // 升旗台（地图坐标）
               eastStep: { x0: 46.35, floors: 4 } },     // v10 实景核对（航拍 vjshi_40s、bili_3s，置信度高）：东端南凸附楼 4 层（世界 x ≥ x0）
    // v10 实景核对（航拍 vjshi_40s/48s、bili_53s，置信度高）：外墙为米黄色小块面砖 + 南立面中段竖向通高绿色玻璃窗带 + 东段规则方窗，不是通体玻璃幕墙
    // v10b（卫星图量取，高）：屋顶筒形采光顶约 23 × 33 m（原 18 × 30），玻璃为浅绿色调（航拍 vjshi_40s/48s）
    tech:    { poly: '科技楼', name: '科技楼', floors: 5, fh: 3.9, atrium: { w: 23, d: 33 }, vaultGlass: 0x5f9a86, facade: 'tile', stripZone: [0.2, 0.62], strips: 8 },
    // v10 实景核对（卫星图 + 航拍 vjshi_16s/48s，置信度高）：屋面为蓝色彩钢板（原为青灰瓦）
    hall:    { poly: '礼堂', name: '礼堂', floors: 1, hallHeight: 13, roofColor: 0x2f6fc4 },
    // v10 实景核对（卫星图 + 航拍 bili_53s / vjshi_12s / vjshi_48s，置信度高）：艺术楼、国际部均为红砖墙 + 粉白色彩钢坡屋面（原为平屋顶）；
    // pitch = 坡度（°），color = 屋面色；层数仍为原推定值（实景看似 2–3 层，置信度低，待用户确认）
    art:     { poly: '艺术楼', name: '艺术楼', floors: 3, fh: 3.6, pitched: { pitch: 20, color: 0xe7cdc8,
               rects: [{ x0: 9.4, x1: 50.85, z0: -299.1, z1: -280.5, hip: true }, { x0: 4.3, x1: 15.4, z0: -317.1, z1: -283.0, hip: false }] } },
    // v10b：主体四坡屋面西端按 vjshi_12s 正俯视量取（x≈−56.7）；东端小凸出部为南北向双坡小屋面；西南角附房为低坡蓝色彩钢屋面
    intl:    { poly: '国际部', name: '国际部', floors: 4, fh: 3.6, pitched: { pitch: 20, color: 0xe7cdc8,
               rects: [{ x0: -56.7, x1: -17.7, z0: -297.9, z1: -281.6, hip: true }, { x0: -17.9, x1: -13.9, z0: -290.6, z1: -281.6, hip: false }, { x0: -64.1, x1: -52.6, z0: -304.4, z1: -289.75, hip: false, end: 'n' },
               { x0: -64.1, x1: -54.5, z0: -290.2, z1: -285.1, hip: false, pitch: 8, color: 0x5f8fae, note: 'v10b 实景核对（2022 正俯视航拍 vjshi_12s、卫星图）：主体四坡屋面西端止于 x≈−57 m，西南角为一块低坡蓝色彩钢附房屋面（有锈迹）' }, { x0: -29.3, x1: -17.75, z0: -304.6, z1: -289.75, hip: false, end: 'n' }] } },
    senior3: { poly: '高三楼', name: '高三楼', floors: 4, fh: 3.6, wall: 'marble', wallConfirmed: true },   // 外墙：用户确认为大块仿大理石板
    // v10 实景核对（卫星图，置信度高）：食堂西段主体为东西向白色筒形拱屋面（vault 世界坐标范围 + 拱高 rise）；东段为平屋面（采光/光伏板）
    // v11（用户确认）：3 层（原 2 层）；东段平屋面加成排采光/光伏板（panels：世界坐标范围 x0–x1 / z0–z1、倾角 tilt°、板深 d、排距 pitch、支架离屋面 lift；排布为推定）
    canteen: { poly: '食堂', name: '食堂', floors: 3, fh: 4.8, vault: { x0: -54.9, x1: -25.0, z0: -373.0, z1: -344.2, rise: 4.5, color: 0xeef0ef },
               panels: { x0: -23.6, x1: -1.6, z0: -386.0, z1: -345.6, tilt: 15, d: 2.0, pitch: 3.4, lift: 0.35, module: 1.0 } },
    old1:    { poly: '1号楼', name: '1号楼（老教学楼）', floors: 3, fh: 3.6, roofPitch: 32 },
    // v11（用户确认）：外墙为灰色大块石材、带常规横排矩形窗（原“深灰石材 + 窄高竖窗”作废）；圆塔保留
    library: { poly: '逸夫图书馆', name: '逸夫图书馆', floors: 4, towerFloors: 6, fh: 3.9, tower: [410.7, 821, 9.2] }, // 圆塔：地图圆心 x,y 与半径（单位）
    // v11（用户确认比 16 m 更矮，未给数）：大厅高 12 m 为推定
    gym:     { poly: '体育馆', name: '体育馆', hallHeight: 12, annexFloors: 4, annexDepth: 8.5, fh: 3.6 },
    staff:   { poly: '教工活动中心', name: '教工活动中心', floors: 2, fh: 3.6 },
  },

  /* —— 待确认对象（默认值；收到用户答复后在此修改）—— */
  unknowns: {
    // style: dorm 学生宿舍 | shop 小卖部 | paint 普通附属建筑；confirmed=true → 依据“用户确认”
    // v10 实景核对（航拍 vjshi_48s、bili_53s 数窗行均为 6 行；卫星图两楼北立面可见高度相同，置信度高）：6 层；南立面为规则方窗、无阳台；屋顶满铺太阳能板（卫星图 + vjshi_10.5s/12s）
    A: { poly: '未命名b2',  name: '学生宿舍 A', floors: 6, fh: 3.3, style: 'dorm', confirmed: true, solar: true, balcony: false },
    B: { poly: '未命名b3',  name: '学生宿舍 B', floors: 6, fh: 3.3, style: 'dorm', confirmed: true, solar: true, balcony: false },
    D: { poly: '未命名b13', name: '小卖部 D', floors: 1, fh: 4.2, style: 'shop', confirmed: true },
    E: { poly: '未命名b16', name: '小卖部售卖亭 E', floors: 1, fh: 3.6, style: 'kiosk', confirmed: true },
    // v11（用户确认）：F 为小卖部、1 层（原“附属建筑 F”待确认）；南、东两面与食堂相接、北面紧贴围墙，门与招牌朝西（face）
    F: { poly: '未命名b17', name: '小卖部 F', floors: 1, fh: 4.2, style: 'shop', confirmed: true, face: [-1, 0], canopyD: 1.6, doorCanopy: false,
         note: 'v11 用户确认：F 是小卖部、1 层（原为“附属建筑 F（待确认）”2 层）。F 南、东两面与食堂相接，北面距北围墙仅约 2 m，故门、窗、招牌与雨棚设在西立面（朝小卖部 D／售卖亭 E 一侧）。' },
    // v10 实景核对（卫星图：此处为带女儿墙的平屋面实体建筑，约 45 × 15 m，南侧一条蓝色顶棚；航拍 vjshi_16s 可见带窗外墙，置信度高）：原按 3.5 m 轻钢连廊/车棚建模，改为平屋顶楼房；层数 2 层为推定（待确认）
    // v11（用户确认用途）：杂物/印刷用房；层数 2 层仍为推定（待确认）
    H: { poly: 'clutter1', name: '杂物/印刷用房 H（礼堂北侧）', floors: 2, fh: 3.6, style: 'paint', blueCanopy: true, use: '杂物/印刷用房', basis: '用户确认用途；层数待确认' },
    C: { poly: '未命名b12', name: '彩钢板器材房 C', confirmed: true },   // 已核实：白色彩钢板器材房（蓝色包边）
  },
  canopies: {                // G/H/I：细长构筑物
    // v10 实景核对（2022 航拍 vjshi_2s–10s 正门街景：正门北侧沿街亦为一长排蓝色彩钢拱形顶车棚；卫星图此处为沿西围墙的停车位，置信度中高）：改为与 I 相同的蓝色拱形车棚
    // v11（用户确认 G 离正门没那么远）：整体向南平移，使 G 南端与门卫室北墙的南北向净距为 gateGap m（推定）；地图 path17 末端随之截到 G 新南端
    G: { poly: 'clutter0', name: '停车场车棚 G（正门北侧）', height: 3.6, carport: true, arch: { color: 0x2f7fd6 }, basis: '用户确认应更近；具体距离推定', gateGap: 7.0,
         note: '正门北侧沿街一长排蓝色彩钢拱形顶车棚（自西隔黄河南大街看正门，门左侧）' },
    // v10 实景核对（2022 航拍 vjshi_2s–10s 正门街景，置信度高）：正门南侧沿街为蓝色彩钢拱形顶车棚（原为灰白单坡波纹板）
    I: { poly: 'clutter2', name: '停车场车棚 I', height: 3.6, carport: true, arch: { color: 0x2f7fd6 } },
  },
  // v10 实景核对：地图（lnsylight）未画、卫星图清楚可见的对象，按卫星图（ref/sat/esri_z19_north.png）量取轮廓（世界坐标 m，误差约 ±2 m）
  extraPolys: {
    '补_网球场': [[-1.6, -379.2], [24.4, -379.2], [24.4, -348.7], [-1.6, -348.7]],          // 食堂以东青绿色单片网球场（长轴南北）
    '补_东北楼': [[27.0, -388.0], [41.0, -388.0], [41.0, -338.0], [27.0, -338.0]],          // 网球场以东、沿东围墙的南北向长条坡顶楼
  },
  extraBuildings: {
    NE: { poly: '补_东北楼', name: '东北角坡顶楼（地图未画，按卫星图补建）', floors: 2, fh: 3.6, pitched: { pitch: 22, color: 0xe7cdc8, rects: [{ x0: 27.0, x1: 41.0, z0: -388.0, z1: -338.0, hip: true }] } },
  },
  // 场地类型：badminton 羽毛球场 | hardcourt 硬质活动场地 | tennis 网球场 | basketball 篮球场 | volleyball 排球场 | pingpong 乒乓球台区 | flowerbed 花坛 | smallcourt 小型球场
  sites: {
    J: { polys: ['pitch2'], type: 'basketball', surface: 'rubberGreen', keys: false, name: '塑胶篮球场 J', confirmed: true },   // 用户确认：绿色塑胶面层、白线
    // v8（用户确认）：2 块网球场，长轴东西、南北并列；临操场/平台的南、西两边约 6.5 m 高绿色钢丝网围网，其余两边 3.6 m
    // v9（用户确认）：两块标准网球场（23.77 × 10.97 m）+ 缓冲区；地块向东、向北、向西扩到 box（地图 pitch4 放不下）；地坪与主楼前平台等高 raise m，
    // 朝操场一侧仿大理石侧壁收口；6.5 m 高围网去掉内侧斜撑；doors：西侧（朝主楼前平台）、北侧（朝主楼东端—东围墙通道，方位按几何推断）各一扇网门
    K: { polys: ['pitch4'], type: 'tennis', name: '网球场 K', confirmed: true, courts: 2, fenceH: { s: 6.5, w: 6.5, n: 3.6, e: 3.6 },
         box: { x0: 56.75, x1: 91.8, z0: -78.2, z1: -46.75 }, raise: 0.55, fenceInset: 0.15, noBrace: true,
         doors: [{ side: 'w', at: -71.5, w: 1.8, h: 2.3 }, { side: 'n', at: 61.5, w: 1.8, h: 2.3 }] },
    // L（用户确认）：pitch6+pitch7 合并区域内 cols×rows 块全场；axis 'NS' = 每块长轴南北、篮架在南北两端
    // margin = [东西向场间/场边留空, 南北向留空]（m）；区域放不下 28×15 m 时按比例缩小（信息卡注明）
    L: { polys: ['pitch6', 'pitch7'], type: 'basketball', surface: 'courtAsphalt', keys: false, name: '篮球场 L', confirmed: true,
         layout: { cols: 2, rows: 2, axis: 'NS', margin: [1.0, 1.4] } },
    M: { polys: ['pitch3', 'pitch5', 'pitch12', 'pitch13'], type: 'badminton', surface: 'rubberGreen', name: '羽毛球场 M', confirmed: true },   // 用户确认：主楼前整片绿色塑胶
    N: { polys: ['pitch8', 'pitch9'], type: 'basketball', surface: 'concrete', name: '篮球场 N', confirmed: true },
    Q: { polys: ['补_网球场'], type: 'tennis', name: '网球场 Q（地图未画，按卫星图补建）', confirmed: false },
    O: { polys: ['pitch10', 'pitch11'], type: 'volleyball', surface: 'courtAsphalt', surfNote: 'v7 用户确认：面层改为与篮球场 L 相同的灰黑色沥青（去掉原红色塑胶），白线保留', name: '排球场 O', confirmed: true, axis: 'NS' },   // 用户确认：2 块，长轴南北、球网东西向横跨中线；v7 用户确认面层与 L 相同为灰黑色沥青
  },
  // 体育馆前灯杆：沿篮球场 L 西边线外 offset m 一排（site 为空时退回地图坐标 mx/my0/my1），灯头朝东照向 L
  // 主楼南门口 → 跑道北缘整片绿色塑胶场地（用户确认；地图约 x 458–720、y 904–962，含升旗台周边、羽毛球场 M、篮球场 J）
  frontRubber: { mx: [458, 720], my: [904, 962] },
  // 葡萄藤长廊（用户确认）：篮球场 J 北侧、与主楼南立面平行的东西向花架，下设通长水泥长凳
  pergola: { site: 'J', width: 2.6, gap: 0.15, height: 2.7, bay: 3.0, bench: { h: 0.45, d: 0.4 } },
  floodPoles: { count: 6, height: 15, site: 'L', offset: 1.2, mx: 381, my0: 868, my1: 958 },
  // 正门（用户确认照片 + O002）：path0 西端（黄河南大街东侧路缘，地图 244,696）沿 path0 向东进校；门洞位于围墙线上。
  // width 门洞净宽；wallLen/wallH 沿街题字墙长/总高（含压顶）；guard = 门卫室旁站点（地图，±10 单位）
  mainGate: { mx: 244, my: 696, width: 9, wallLen: 20, wallH: 3.2, guard: [290, 658] },
  // v7（用户确认）：南侧边界实体围墙——boundary 中各段中点 z > zMin 的段落（西侧黄河南大街正门段除外）
  southWall: { zMin: -40, height: 2.7, thick: 0.3, pier: 4.0 },
  pathWidth: 5,                            // 校内道路宽（m）
  streetWidth: 18,                         // 城市道路（沥青）宽
  // v9（用户确认）：操场东、西两端（跑道半圆区以外到围墙）及看台一带满铺红色塑胶到墙根；y = 面层高度（略低于跑道面）
  endRubber: { y: -0.004 },
  // v9（用户确认）：操场西南角圆角围墙——自看台西端沿圆角拐过西南角、沿西边界北上到器材房 C；更高、墙面平整无壁柱
  // r 圆角半径（推定）；endZ 墙北端（与器材房东南角留 1–2 m 空隙，用 fenceH 高钢丝网封住）
  cornerWall: { r: 12, height: 3.75, thick: 0.3, endZ: -35.6, fenceH: 2.0 },
  // v9（用户口述 + 推定分值）：圆角墙靠器材房一段墙面上画 11 人制球门（7.32 × 2.44 m）+ 3×3 九宫格射门目标区；z = 球门中心
  goalWall: { z: -22, width: 7.32, height: 2.44, scores: [[10, 5, 10], [3, 1, 3], [8, 2, 8]] },
  // v9（用户确认）：器材房 C 向篮球场一侧伸出的大理石贴砖矮墙（柏油低区 / 塑胶区分界），开口 opening = [中心 x, 宽]
  lowWall: { h: 0.5, thick: 0.25, opening: [-73.7, 3.6] },   // 用户更正：开口紧贴主楼前绿色平台西缘台阶（x≈−71.9），矮墙只在开口以西
  // v9（用户确认）：操场南面（z > zMin）不种任何植物——树木/小品自动布置排除区
  noPlantSouth: { zMin: 36.5 },
  // v9（用户确认）：主教学楼三楼 → 科技楼的悬空连廊（取代地图中两楼之间的连接体）；x = 中心，w = 宽，h = 净高
  bridge: { x: 44.3, w: 5.0, h: 3.1, mainFloor: 3, techFloor: 3 },
  // v9（用户确认）：网球场北门 → 主楼东端 → 科技楼东侧的柏油路 + 沿东围墙的自行车棚
  eastLane: { w: 4.5, wNarrow: 2.1, shed: { z0: -114.8, z1: -99.8, depth: 3.5, h: [2.4, 2.9], bikes: 26 } },
  // v11（用户确认存在）：艺术楼与 H 之间通向东侧小区的柏油路 + 东围墙上的双开铁艺门（位置、尺寸推定）。
  // 路线 = 地图 path7 东段（已是 5 m 柏油路，端点正落在东边界 boundary 顶点 x≈59.7, z≈−272.7）；门洞中心取 path7 端点；
  // leafW 每扇门宽、h 门高、post 门柱截面、outside 墙外柏油路延伸长度、roadW 墙外路宽
  eastGate: { leafW: 2.2, h: 2.0, post: 0.5, postH: 2.5, outside: 9, roadW: 4.5 },
  section: { position: [128, 0, -8] },     // 构造剖切样块（校园东侧围墙外的展示台，非实景）
  shadowMapSize: { high: 4096, medium: 2048 },
  // v13 树木照片实证点位（世界坐标；由 lnsylight 逐图 map_point_xy 仿射换算）
  treeEvidence: {
    crab: [{ c: [-64.9, -277.1], r: 13, min: 5, max: 8 }],                                   // L065 北美海棠（国际部旁）
    peach: [[-16.3, -118.7], [-20.3, -119.2], [-22.1, -123.2], [-24.2, -106.2],               // L088 L089 L102 L110（主楼北侧，L110 背景为主楼蓝色穹顶）
            [2.0, -240.9], [-2.6, -262.7], [3.1, -275.3], [-75.7, -262.8], [-66.7, -133.8],   // L111 L019 L103 L087 L109
            [-85.6, -219.1], [-83.0, -230.8]],                                                // L112 L115（明心亭旁）
    pine: [{ c: [-75.523, -191.574], r: 8, n: 3, a0: -0.9, side: [1, 0] },                    // L076 车向忱像身后（东侧）松柏
           { c: [-50.9, -248.724], r: 7, n: 4, a0: 0.5 }],                                    // L069 青春时代周围松
  },
};

// 依据取值
const BASIS = { PHOTO: '实拍照片', MAP: '校园地图', STD: '推定', USER: '用户确认', TBD: '待确认', SAT: '卫星图/航拍核对' };


// ===== VENDOR: 01-mapdata.js =====
/* ======================================================================
 * 地图数据（自动生成，勿手改）—— tools/convert-map.mjs 由 ref/map_raw.txt 生成
 * 来源：lnsylight.cn 校园地图 SVG 矢量；比例尺 0.4803 m/单位；
 * 旋转 3.5035°（以跑道北直道边求得，使跑道长轴 ∥ 世界 X）；原点 = 跑道中心（地图约 (608.72, 1068.31)）
 * 世界坐标：+X 东，+Z 南（−Z 北），单位 m。校核：跑道外缘东西长 175.31 m，地图南北宽 87.2 m（标准 92.52 m，北边对齐，南边差 5.32 m）
 * ====================================================================== */
const MAP = {"info":{"scale":0.4803,"angleDeg":3.5035,"pivotMap":[608,1071],"centerRotOffset":[0.886,-2.643],"trackLenEW_m":175.31,"trackWidthNS_map_m":87.2,"southEdgeZ_map_m":40.94,"northEdgeZ_m":-46.26,"originMap":[608.72,1068.31]},"polys":{"boundary":[[-148.17,-29.911],[-93.85,-28.992],[-93.743,-15.03],[-93.273,0.878],[-93.195,15.319],[-92.667,30.268],[-92.667,53.847],[94.467,54.718],[92.021,-78.243],[89.624,-78.39],[64.636,-78.957],[59.656,-272.704],[56.271,-390.324],[-148.776,-389.404],[-148.17,-29.911]],"主教学楼":[[-65.673,-111.958],[-65.996,-83.105],[-57.337,-83.057],[-57.465,-88.839],[-38.709,-88.653],[-39.062,-82.9],[-13.565,-82.783],[-13.213,-88.535],[46.409,-87.772],[46.331,-78.634],[55.948,-78.527],[58.345,-78.38],[58.59,-98.094],[50.89,-98.084],[50.518,-107.731],[49.08,-107.819],[39.463,-107.927],[27.928,-108.152],[27.517,-101.44],[-13.379,-101.538],[-13.115,-105.853],[-19.347,-106.234],[-21.148,-108.269],[-25.912,-109.042],[-29.835,-107.839],[-31.87,-106.039],[-56.408,-106.097],[-56.056,-111.85],[-65.673,-111.958]],"逸夫图书馆":[[-128.964,-123.532],[-121.264,-123.542],[-118.691,-126.271],[-112.85,-127.357],[-93.283,-124.716],[-92.177,-127.054],[-88.704,-128.766],[-85.016,-126.134],[-85.192,-123.258],[-86.297,-120.92],[-88.753,-120.108],[-88.469,-109.023],[-124.092,-108.798],[-123.916,-111.674],[-129.669,-112.026],[-128.964,-123.532]],"未命名b2":[[-94.623,-330.751],[-74.909,-330.506],[-74.772,-317.024],[-94.516,-316.79],[-94.623,-330.751]],"未命名b3":[[-94.819,-296.117],[-75.075,-296.351],[-74.938,-282.87],[-94.682,-282.635],[-94.819,-296.117]],"高三楼":[[-66.906,-327.61],[-66.652,-316.046],[-13.203,-316.623],[-13.007,-327.679],[-24.092,-327.395],[-24.249,-332.698],[-55.077,-332.179],[-54.862,-327.835],[-66.906,-327.61]],"食堂":[[-54.98,-373.075],[-44.374,-373.388],[-44.482,-387.35],[-0.201,-387.526],[0.005,-343.724],[-4.789,-344.018],[-10.092,-343.861],[-54.823,-344.194],[-54.98,-373.075]],"国际部":[[-64,-304.335],[-52.436,-304.589],[-52.847,-297.878],[-29.297,-297.398],[-29.336,-304.619],[-17.801,-304.394],[-17.694,-290.432],[-13.829,-290.677],[-13.908,-281.539],[-56.721,-281.754],[-56.516,-285.11],[-64.215,-285.1],[-64,-304.335]],"艺术楼":[[50.694,-299.238],[50.988,-280.453],[9.613,-280.58],[9.28,-283.006],[4.486,-283.3],[4.143,-317.005],[15.228,-317.289],[15.551,-298.983],[50.694,-299.238]],"礼堂":[[12.107,-203.435],[58.815,-203.944],[59.03,-176.021],[12.323,-175.513],[12.107,-203.435]],"科技楼":[[11.432,-168.83],[60.087,-169.701],[60.811,-118.65],[48.767,-118.425],[49.08,-107.819],[39.463,-107.927],[39.12,-118.053],[12.186,-118.258],[11.432,-168.83]],"体育馆":[[-144.52,-105.236],[-120.941,-105.236],[-121.127,-39.323],[-144.706,-39.323],[-144.52,-105.236]],"outside_b11":[[-266.602,-146.876],[-265.144,-13.494],[-252.65,-13.211],[-251.544,55.187],[-356.406,54.542],[-355.898,-16.645],[-335.645,-17.33],[-334.755,-118.327],[-352.101,-117.945],[-353.217,-146.886],[-266.602,-146.876]],"未命名b12":[[-116.441,-52.991],[-95.289,-52.659],[-94.819,-36.75],[-116.451,-37.112],[-116.441,-52.991]],"未命名b13":[[-95.68,-384.229],[-64.401,-384.239],[-64.362,-377.018],[-64.264,-370.757],[-95.993,-371.256],[-95.68,-384.229]],"1号楼":[[-138.102,-382.977],[-120.276,-383.329],[-119.67,-283.202],[-137.975,-282.879],[-138.102,-382.977]],"教工活动中心":[[12.9,-239.958],[28.779,-239.948],[29.023,-212.505],[13.115,-212.035],[12.9,-239.958]],"未命名b16":[[-64.362,-377.018],[-57.621,-377.087],[-57.523,-370.825],[-64.264,-370.757],[-64.362,-377.018]],"未命名b17":[[-55.058,-387.516],[-54.98,-373.075],[-44.374,-373.388],[-44.482,-387.35],[-55.058,-387.516]],"pitch0_track":[[-85.094,-46.26],[79.957,-46.26],[80.388,-37.572],[69.753,-36.78],[74.792,-32.621],[82.354,-22.534],[86.023,-11.723],[87.657,0.888],[85.603,10.867],[80.584,22.109],[71.397,30.689],[62.239,38.79],[53.404,41.617],[-55.263,40.257],[-65.546,35.297],[-74.214,27.548],[-81.415,19.408],[-85.652,10.006],[-87.374,-1.167],[-87.657,-12.252],[-85.182,-21.243],[-79.322,-30.508],[-70.252,-37.171],[-85.202,-36.643],[-85.094,-46.26]],"pitch1_field":[[-56.437,-34.882],[56.662,-35.175],[56.437,-0.061],[57.259,33.673],[-2.363,32.91],[-56.144,31.061],[-56.437,-34.882]],"pitch2":[[-8.732,-75.269],[52.837,-74.868],[52.348,-59.018],[-9.162,-60.378],[-8.732,-75.269]],"pitch3":[[-64.773,-63.783],[-47.006,-63.176],[-47.025,-54.997],[-64.822,-55.124],[-64.773,-63.783]],"pitch4":[[57.748,-52.913],[88.46,-51.514],[88.009,-75.601],[58.198,-75.983],[57.748,-52.913]],"pitch5":[[-64.577,-74.838],[-46.781,-74.711],[-46.8,-66.532],[-65.076,-66.688],[-64.577,-74.838]],"pitch6":[[-88.704,-105.187],[-89.78,-56.171],[-100.836,-56.367],[-99.789,-104.904],[-88.704,-105.187]],"pitch7":[[-76.69,-104.933],[-77.316,-55.408],[-89.78,-56.171],[-88.704,-105.187],[-76.69,-104.933]],"pitch8":[[-76.944,-352.285],[-77.14,-341.229],[-96.375,-341.445],[-96.179,-352.5],[-76.944,-352.285]],"pitch9":[[-76.66,-364.779],[-76.856,-353.723],[-96.091,-353.938],[-95.924,-364.515],[-76.66,-364.779]],"pitch10":[[-105.571,-104.776],[-105.698,-86.98],[-114.357,-87.029],[-113.721,-105.275],[-105.571,-104.776]],"pitch11":[[-105.865,-76.404],[-106.021,-58.128],[-114.68,-58.177],[-114.044,-76.423],[-105.865,-76.404]],"pitch12":[[-41.537,-73.909],[-29.522,-73.654],[-29.454,-66.913],[-41.468,-67.168],[-41.537,-73.909]],"pitch13":[[-41.106,-65.221],[-29.092,-64.966],[-29.023,-58.225],[-41.517,-58.509],[-41.106,-65.221]],"clutter0":[[-133.983,-253.763],[-123.886,-253.626],[-124.376,-214.198],[-129.678,-214.041],[-134.472,-214.335],[-133.983,-253.763]],"clutter1":[[11.794,-261.199],[55.117,-261.433],[56.095,-245.975],[11.364,-246.308],[11.794,-261.199]],"clutter2":[[-144.97,-176.481],[-139.668,-176.638],[-133.885,-176.765],[-133.308,-123.317],[-144.364,-123.512],[-144.97,-176.481]],"green1":[[19.509,-325.111],[49.185,-324.882],[48.947,-302.136],[19.25,-302.029]],"path0":[[-163.921,-189.19],[-139.863,-189.161],[-135.999,-189.406],[-130.216,-189.533],[-107.088,-190.042],[-86.385,-190.218],[-85.329,-183.897],[-79.331,-179.681],[-73.187,-177.861],[-34.718,-177.43],[-27.497,-177.469],[-20.071,-180.864],[-14.446,-186.294],[-12.42,-195.794],[-15.336,-203.191],[-24.601,-209.051],[-27.957,-209.257],[-64.538,-209.09],[-70.32,-208.963],[-78.02,-208.953],[-84.096,-204.032],[-85.857,-198.847],[-86.209,-193.094],[-86.385,-190.218]],"path1":[[-73.187,-177.861],[-73.295,-168.243],[-73.686,-146.132],[-74.156,-114.883],[-75.34,-56.249]],"path2":[[-27.497,-177.469],[-27.507,-114.433]],"path3":[[-12.42,-195.794],[3.488,-196.264]],"path4":[[-27.957,-209.257],[-28.72,-220.371],[-29.346,-265.161],[-29.473,-270.943]],"path5":[[-70.32,-208.963],[-70.741,-233.53],[-71.035,-252.315],[-71.416,-269.661],[-71.553,-306.722],[-71.563,-338.001],[-71.289,-358.194]],"path6":[[-101.902,-306.174],[-71.553,-306.722],[-6.54,-307.554]],"path7":[[59.656,-272.704],[3.273,-271.344],[-6.824,-271.481],[-29.473,-270.943],[-67.552,-269.906],[-71.416,-269.661],[-94.995,-269.661],[-102.215,-269.622],[-101.902,-306.174],[-101.912,-337.453],[-101.531,-367.264]],"path8":[[-6.824,-271.481],[-6.54,-307.554],[-6.041,-339.282]],"path9":[[-6.041,-339.282],[-71.563,-338.001],[-101.912,-337.453]],"path10":[[3.488,-196.264],[4.73,-114.384]],"path11":[[4.73,-114.384],[-27.507,-114.433],[-41.918,-114.834],[-74.156,-114.883]],"path12":[[3.488,-196.264],[3.273,-271.344]],"path13":[[-94.995,-269.661],[-104.26,-251.943],[-107.577,-244.928],[-107.391,-216.526],[-107.088,-190.042]],"path14":[[-101.531,-367.264],[-71.661,-367.841],[-71.289,-358.194]],"path15":[[4.73,-114.384],[55.214,-113.699]],"path16":[[-139.863,-189.161],[-139.668,-176.638]],"path17":[[-130.216,-189.533],[-129.678,-214.041]],"path18":[[-34.718,-177.43],[-64.538,-209.09]],"path19":[[-28.72,-220.371],[-67.552,-269.906]],"path20":[[-29.346,-265.161],[-70.741,-233.53]],"path21":[[-73.686,-146.132],[-135.999,-189.406]],"path22":[[-41.918,-114.834],[-73.295,-168.243]],"path23":[[-71.035,-252.315],[-104.26,-251.943]],"street_west_a":[[-174.556,70.969],[-162.601,25.024],[-163.921,-189.19],[-165.927,-447.236],[-163.98,-659.807]],"street_west_b":[[-173.529,101.347],[-182.794,24.75],[-181.923,-445.328],[-182.647,-661.431]],"street_south_a":[[217.614,86.799],[84.145,89.695],[-149.304,90.8]],"street_south_b":[[218.143,78.169],[179.869,66.683],[-174.556,70.969]]},"markers":{"明心亭":[-85.968,-224.55],"爱因斯坦门":[-53.896,-135.345],"雷锋雕像":[-18.744,-194.69],"青春时代":[-50.9,-248.724],"车向忱雕像":[-75.523,-191.574],"学子广场":[-99.607,-155.033],"老校门":[-69.626,-110.275]}};
/* 地图坐标 → 世界坐标（供 CONFIG 中以地图单位给出的值换算） */
function mapToWorld(mx, my) {
  const c = Math.cos(0.06114816264930121), s = Math.sin(0.06114816264930121), dx = mx - 608, dy = my - 1071;
  return [((dx * c - dy * s) - 0.8860959175527938) * 0.4803, ((dx * s + dy * c) - -2.642759222638972) * 0.4803];
}


  for (const [k, p] of Object.entries(CONFIG.extraPolys || {})) MAP.polys[k] = p;
  const WP = (k) => MAP.polys[k];
  const MW = (mx, my) => mapToWorld(mx, my);

// ===== VENDOR: 03-textures.js =====
/* ======================= 程序化纹理（CanvasTexture） ======================= */
function cnv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { srgb = true, tile = 1, tileV } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MAX_ANISO;
  t.repeat.set(1 / tile, 1 / (tileV || tile));
  return t;
}
function retile(t, tile, tileV) { const c = t.clone(); c.repeat.set(1 / tile, 1 / (tileV || tile)); c.needsUpdate = true; return c; }

function drawWrapped(ctx, S, x, y, r, fn) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const px = x + dx, py = y + dy;
    if (px + r < 0 || py + r < 0 || px - r > S || py - r > S) continue;
    fn(px, py);
  }
}
function noiseFill(c, base, amp, seedMul = 1) {
  const ctx = c.getContext('2d'), w = c.width, h = c.height;
  const img = ctx.createImageData(w, h), d = img.data;
  const [r, g, b] = base;
  for (let i = 0; i < w * h; i++) {
    const n = (rand() - 0.5) * amp * seedMul;
    d[i * 4] = r + n; d[i * 4 + 1] = g + n; d[i * 4 + 2] = b + n; d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
function heightToNormal(hc, strength = 2) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = cnv(w, h), ctx = out.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
  const H = (x, y) => src[((((y + h) % h) * w) + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * w + x) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return out;
}
function granules(S, base, palette, count, rMin, rMax, heightBase = 110) {
  const c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
  ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
  hx.fillStyle = `rgb(${heightBase},${heightBase},${heightBase})`; hx.fillRect(0, 0, S, S);
  for (let i = 0; i < count; i++) {
    const x = rand() * S, y = rand() * S, r = rr(rMin, rMax);
    const col = palette[(rand() * palette.length) | 0];
    const hv = 120 + rand() * 135 | 0;
    drawWrapped(ctx, S, x, y, r, (px, py) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
      hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.beginPath(); hx.arc(px, py, r, 0, 7); hx.fill();
    });
  }
  return { c, h };
}

const TEX = {};
function buildTextures() {
  // EPDM 塑胶颗粒：512px = 0.5 m
  {
    const { c, h } = granules(512, '#a33a2c', ['#b4442f', '#963226', '#c04d38', '#8a2c22', '#cf5a42', '#a83e2e', '#3a2a28'], 16000, 0.9, 2.3);
    TEX.epdm = tex(c, { tile: 0.5 }); TEX.epdmN = tex(heightToNormal(h, 3), { srgb: false, tile: 0.5 });
  }
  // 人造草坪：条纹 + 纤维噪点；1024px = 7 m（两条纹）
  {
    const S = 1024, c = cnv(S), ctx = c.getContext('2d');
    const half = S / 2;
    ctx.fillStyle = '#3d7a30'; ctx.fillRect(0, 0, half, S);
    ctx.fillStyle = '#4f9140'; ctx.fillRect(half, 0, half, S);
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < S * S; i++) { const n = (rand() - 0.5) * 34; d[i * 4] += n * 0.6; d[i * 4 + 1] += n; d[i * 4 + 2] += n * 0.5; }
    ctx.putImageData(img, 0, 0);
    for (let i = 0; i < 26000; i++) {
      const x = rand() * S, y = rand() * S, l = rr(2, 6), a = rr(0, Math.PI * 2);
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(120,180,90,0.35)' : 'rgba(25,60,20,0.35)';
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    TEX.turf = tex(c, { tile: CONFIG.field.stripeWidth * 2 });
    const hc = cnv(256); noiseFill(hc, [128, 128, 128], 200);
    TEX.turfN = tex(heightToNormal(hc, 1.6), { srgb: false, tile: 0.4 });
  }
  // 混凝土（清水）：512px = 2.4 m，含模板缝与螺栓孔
  {
    const S = 512, c = cnv(S); noiseFill(c, [160, 157, 150], 22);
    const ctx = c.getContext('2d');
    for (let i = 0; i < 40; i++) {
      const x = rand() * S, y = rand() * S, r = rr(20, 90);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const k = rand() < 0.5 ? '90,88,84' : '200,198,190';
      g.addColorStop(0, `rgba(${k},0.10)`); g.addColorStop(1, `rgba(${k},0)`);
      drawWrapped(ctx, S, x, y, r, (px, py) => { ctx.fillStyle = g; ctx.save(); ctx.translate(px - x, py - y); ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.restore(); });
    }
    for (let i = 0; i < 900; i++) { ctx.fillStyle = 'rgba(70,68,64,0.5)'; ctx.fillRect(rand() * S, rand() * S, 1.2, 1.2); }
    ctx.strokeStyle = 'rgba(95,92,88,0.5)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(0.5, 0.5, S - 1, S - 1); ctx.beginPath(); ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2); ctx.stroke();
    TEX.concrete = tex(c, { tile: 2.4 });
  }
  // 拉丝/镀锌金属
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#9ea4aa'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) { const y = rand() * S; ctx.strokeStyle = `rgba(${rand() < .5 ? '255,255,255' : '40,45,50'},${rr(0.03, 0.12)})`; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + rr(-1, 1)); ctx.stroke(); }
    TEX.metal = tex(c, { tile: 0.6 });
  }
  // 球网（透明网格）：256px = 0.24 m（2 个 12 cm 网孔）
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d'); ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(250,250,250,1)'; ctx.lineWidth = 7;
    for (let i = 0; i <= 2; i++) { const p = i * S / 2; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke(); }
    TEX.net = tex(c, { tile: 0.24 });
  }
  // 围栏浸塑网（菱形）
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d'); ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(0, S / 2); ctx.lineTo(S / 2, 0); ctx.lineTo(S, S / 2); ctx.lineTo(S / 2, S); ctx.closePath(); ctx.stroke();
    for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
    TEX.fence = tex(c, { tile: 0.12 });
  }
  // 沥青、碎石、素土、沙、填充、垫层
  {
    { const gg = granules(256, '#3f8650', ['#4b9a5d', '#357745', '#5aa96b', '#2e6b3d', '#62b072'], 3200, 0.8, 2.2); TEX.epdmGreen = tex(gg.c, { tile: 0.5 }); }   // 绿色塑胶颗粒（主楼前场地，用户确认）
    { // 校内道路沥青（v6）：512 px ≙ 8 m；深灰黑底 + 细骨料颗粒 + 大尺度修补/磨损色差（低频斑块）
      const S = 512, gg = granules(S, '#2e2f31', ['#3b3c3d', '#252628', '#4a4a49', '#5a5955', '#1e1f21'], 26000, 0.5, 1.5, 100), cx = gg.c.getContext('2d');
      for (let i = 0; i < 26; i++) { const x = rand() * S, y = rand() * S, r = rr(30, 120), lt = rand() < 0.6;
        drawWrapped(cx, S, x, y, r, (px, py) => { const gr = cx.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, lt ? 'rgba(120,118,112,0.16)' : 'rgba(10,10,12,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.beginPath(); cx.arc(px, py, r, 0, 7); cx.fill(); }); }
      // 修补块（矩形，略深）与细裂缝
      for (let i = 0; i < 3; i++) { const x = rand() * S, y = rand() * S, w = rr(40, 110), h = rr(30, 80); cx.fillStyle = 'rgba(12,12,14,0.28)'; cx.fillRect(x, y, w, h); }
      cx.strokeStyle = 'rgba(15,15,16,0.55)'; cx.lineWidth = 1;
      for (let i = 0; i < 5; i++) { let x = rand() * S, y = rand() * S; cx.beginPath(); cx.moveTo(x, y); for (let k = 0; k < 8; k++) { x += rr(-14, 14); y += rr(4, 16); cx.lineTo(x, y); } cx.stroke(); }
      TEX.roadAsphalt = tex(gg.c, { tile: 8 }); TEX.roadAsphaltN = tex(heightToNormal(gg.h, 1.2), { srgb: false, tile: 8 });
    }
    let g = granules(256, '#3a3a3a', ['#4a4a48', '#2a2a2a', '#5b5a56', '#6d6a64'], 1500, 0.8, 3); TEX.asphalt = tex(g.c, { tile: 0.4 });
    g = granules(256, '#7d786f', ['#9b968c', '#6a655d', '#b0aa9e', '#585450', '#8c8478'], 260, 4, 12, 90); TEX.gravel = tex(g.c, { tile: 0.5 }); TEX.gravelN = tex(heightToNormal(g.h, 4), { srgb: false, tile: 0.5 });
    const s = cnv(256); noiseFill(s, [118, 88, 60], 40); TEX.soil = tex(s, { tile: 0.8 });
    g = granules(256, '#d6c49a', ['#e2d2a8', '#c9b688', '#bfa979', '#efe0b8'], 5000, 0.5, 1.4); TEX.sand = tex(g.c, { tile: 0.5 });
    g = granules(256, '#b9a27a', ['#c8b48c', '#a8916a', '#1e1e1e', '#2a2a2a', '#d6c49a'], 4000, 0.8, 2.2); TEX.infill = tex(g.c, { tile: 0.25 });
    const p = cnv(256); noiseFill(p, [52, 56, 60], 18); const px = p.getContext('2d');
    px.strokeStyle = 'rgba(20,22,24,0.8)'; px.lineWidth = 3; for (let i = 0; i < 8; i++) { px.beginPath(); px.moveTo(0, i * 32 + 16); px.lineTo(256, i * 32 + 16); px.stroke(); }
    TEX.shockpad = tex(p, { tile: 0.5 });
  }
  // 天然草地
  {
    const S = 512, c = cnv(S); noiseFill(c, [86, 114, 60], 30); const ctx = c.getContext('2d');
    const _sv = _seed; for (let i = 0; i < 70; i++) { const px = rand() * S, py = rand() * S, r = rr(18, 60); ctx.fillStyle = rand() < .5 ? 'rgba(118,132,70,0.10)' : 'rgba(58,92,48,0.12)'; drawWrapped(ctx, S, px, py, r, (X, Y) => { ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fill(); }); } _seed = _sv;
    for (let i = 0; i < 9000; i++) { const x = rand() * S, y = rand() * S; ctx.strokeStyle = rand() < .5 ? 'rgba(140,170,90,0.4)' : 'rgba(50,80,35,0.4)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rr(-2, 2), y + rr(-5, 5)); ctx.stroke(); }
    TEX.grass = tex(c, { tile: 4 });
  }
  // 红褐色面砖（按米平铺）：512px = 1.2 m
  {
    const S = 512, c = cnv(S); brickTile(c.getContext('2d'), 0, 0, S, S, 0.24 * S / 1.2, 0.06 * S / 1.2);
    TEX.brick = tex(c, { tile: 1.2 });
  }
  // 白色竖向波纹彩钢板：256px = 0.9 m（波距 0.15）
  {
    const S = 256, c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
    for (let x = 0; x < S; x++) {
      const v = Math.sin((x / S) * Math.PI * 2 * 6);
      const l = 228 + v * 14; ctx.fillStyle = `rgb(${l},${l},${l + 2})`; ctx.fillRect(x, 0, 1, S);
      const hv = 128 + v * 110; hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(x, 0, 1, S);
    }
    TEX.corr = tex(c, { tile: 0.9 }); TEX.corrN = tex(heightToNormal(h, 3), { srgb: false, tile: 0.9 });
  }
  // 灰色石材干挂（1.2 × 0.6 m 板缝）：512px = 2.4 m
  {
    const S = 512, c = cnv(S); noiseFill(c, [150, 150, 146], 16); const ctx = c.getContext('2d');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const v = rr(-10, 10); ctx.fillStyle = `rgba(${140 + v},${140 + v},${136 + v},0.5)`; ctx.fillRect(j * 256 + 2, i * 128 + 2, 252, 124);
    }
    for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(${rand() < .5 ? '60,60,60' : '220,220,215'},0.35)`; ctx.fillRect(rand() * S, rand() * S, 1.5, 1.5); }
    ctx.strokeStyle = 'rgba(70,70,70,0.9)'; ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(0, i * 128); ctx.lineTo(S, i * 128); ctx.stroke(); }
    for (let j = 0; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(j * 256, 0); ctx.lineTo(j * 256, S); ctx.stroke(); }
    TEX.stone = tex(c, { tile: 2.4 });
  }
  // 排水沟篦子：256px = 0.3 m，槽缝垂直于跑道方向
  {
    const S = 256, c = cnv(S), ctx = c.getContext('2d'); ctx.fillStyle = '#8f959b'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#1d1f22'; for (let i = 0; i < 12; i++) ctx.fillRect(i * S / 12 + 4, 26, S / 12 - 9, S - 52);
    TEX.grate = tex(c, { tile: 0.3 });
  }
  // 篮球场丙烯酸面层
  {
    const c = cnv(256); noiseFill(c, [60, 118, 92], 12); TEX.acrylic = tex(c, { tile: 1 });
    const r = cnv(256); noiseFill(r, [168, 70, 58], 12); TEX.acrylicRed = tex(r, { tile: 1 });
  }
  // 岩棉/EPS 芯材
  {
    const c = cnv(256); noiseFill(c, [226, 214, 170], 40); const ctx = c.getContext('2d');
    for (let i = 0; i < 600; i++) { ctx.strokeStyle = 'rgba(160,140,90,0.4)'; const x = rand() * 256, y = rand() * 256; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rr(-8, 8), y + rr(-2, 2)); ctx.stroke(); }
    TEX.core = tex(c, { tile: 0.3 });
  }
  // 木纹
  {
    const c = cnv(256), ctx = c.getContext('2d'); ctx.fillStyle = '#9a6b3f'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i++) { const y = rand() * 256; ctx.strokeStyle = `rgba(${rand() < .5 ? '70,45,25' : '180,130,85'},0.35)`; ctx.lineWidth = rr(0.5, 2); ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(80, y + rr(-4, 4), 170, y + rr(-4, 4), 256, y); ctx.stroke(); }
    TEX.wood = tex(c, { tile: 0.8 });
  }
  buildTextures2();
}

function brickTile(ctx, x0, y0, w, h, bw, bh) {
  ctx.fillStyle = '#7d5a4c'; ctx.fillRect(x0, y0, w, h); // 灰缝
  let row = 0;
  for (let y = y0; y < y0 + h; y += bh, row++) {
    const off = (row % 2) * bw / 2;
    for (let x = x0 - off; x < x0 + w; x += bw) {
      const v = (rand() - 0.5) * 26;
      ctx.fillStyle = `rgb(${150 + v},${78 + v * 0.6},${58 + v * 0.5})`;
      ctx.fillRect(Math.max(x0, x + 1.2), y + 1.2, Math.min(bw - 2.4, x0 + w - x - 1.2), bh - 2.4);
    }
  }
}

/* 文字贴图 */
const FONT = `"Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei","Source Han Sans SC",sans-serif`;
/* —— 书法/手写字体（v5）：页面运行时从 Google Fonts 加载（test 版从本地 node_modules/@fontsource 加载，同一套 @font-face），
 *    字体就绪前先用回退字体（系统楷体/行楷或衬线体）生成 CanvasTexture，就绪后在原画布上重绘并 needsUpdate；
 *    加载失败或超时（10 s）则保持回退字体，不抛错、不阻塞首屏。 —— */
const BRUSH = `"Zhi Mang Xing","STXingkai","STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC",serif`;      // 行草手写（郭沫若题字、雷锋题词、红字校名、主楼金字、老校门）
const KAI = `"Ma Shan Zheng","STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC",serif`;                   // 毛笔楷/行楷（兰亭序碑刻、刻石）
const FONT_CSS = { mode: 'google' };   // build.mjs 注入：index.html → {mode:'google'}（按实际用字 &text= 子集化，只下载用到的字形）；test → 本地 @fontsource CSS
const FONT_JOBS = [], FONT_TEXT = { 'Zhi Mang Xing': new Set(), 'Ma Shan Zheng': new Set() };
const FONTSTATE = { state: 'idle', faces: 0 };
const famOf = fam => fam.includes('Ma Shan Zheng') ? 'Ma Shan Zheng' : 'Zhi Mang Xing';
function onBrushFont(text, fn, fam = BRUSH) { const S = FONT_TEXT[famOf(fam)]; for (const ch of String(text)) if (ch.trim()) S.add(ch); if (FONTSTATE.state === 'ready') { try { fn(); } catch (e) { console.warn(e); } } else FONT_JOBS.push(fn); }
function loadBrushFonts() {
  if (FONTSTATE.state !== 'idle') return; FONTSTATE.state = 'loading';
  const fams = Object.keys(FONT_TEXT).filter(f => FONT_TEXT[f].size);
  if (!fams.length) { FONTSTATE.state = 'fallback'; return; }
  const sheet = url => new Promise(res => { try { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url; l.crossOrigin = 'anonymous';
    l.addEventListener('load', () => res(true)); l.addEventListener('error', () => res(false)); document.head.appendChild(l); } catch (e) { res(false); } });
  const url = f => FONT_CSS.mode === 'google' ? `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, '+')}&text=${encodeURIComponent([...FONT_TEXT[f]].join(''))}&display=swap` : FONT_CSS[f];
  (async () => {
    const ok = await Promise.all(fams.map(f => sheet(url(f)))); if (!ok.some(Boolean)) return 0;
    let n = 0;
    for (const f of fams) { try { n += (await document.fonts.load(`64px "${f}"`, [...FONT_TEXT[f]].join(''))).length; } catch (e) { /* 回退 */ } }
    return n;
  })().then(n => {
    if (!n) { FONTSTATE.state = 'fallback'; console.info('书法字体不可用，沿用回退字体'); return; }
    FONTSTATE.state = 'ready'; FONTSTATE.faces = n;
    for (const fn of FONT_JOBS.splice(0)) { try { fn(); } catch (e) { console.warn('书法字重绘失败', e); } }
    if (typeof markShadowDirty === 'function') markShadowDirty();
    console.info('书法字体就绪，已重绘书法字贴图');
  }).catch(() => { FONTSTATE.state = 'fallback'; });
  setTimeout(() => { if (FONTSTATE.state === 'loading') { FONTSTATE.slow = true; console.info('书法字体加载较慢，暂用回退字体（就绪后自动替换）'); } }, 10000);
}
function textCanvas(text, { size = 48, color = '#fff', bg = 'rgba(16,20,26,0.78)', pad = 14, weight = 500, border = 'rgba(255,255,255,0.25)', font = FONT, stroke = 0 } = {}) {
  const c = cnv(8), ctx = c.getContext('2d'); ctx.font = `${weight} ${size}px ${font}`;
  const lines = String(text).split('\n');
  const w = Math.ceil(Math.max(...lines.map(l => ctx.measureText(l).width))) + pad * 2;
  const lh = size * 1.25, hgt = Math.ceil(lh * lines.length) + pad * 2 - (lh - size);
  c.width = w; c.height = hgt;
  const draw = (fam) => {
    const x = c.getContext('2d'); x.clearRect(0, 0, w, hgt);
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, hgt); if (border) { x.strokeStyle = border; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, hgt - 2); } }
    x.font = `${weight} ${size}px ${fam}`; x.fillStyle = color; x.strokeStyle = color; x.lineJoin = 'round'; x.lineWidth = stroke * size; x.textBaseline = 'middle'; x.textAlign = 'center';
    lines.forEach((l, i) => { const mw = x.measureText(l).width, s = Math.min(1, (w - pad * 2) / Math.max(1, mw));   // 新字体按原画布宽度适配
      x.save(); x.translate(w / 2, pad + i * lh + size / 2); x.scale(s, 1); x.fillText(l, 0, 0); if (stroke) x.strokeText(l, 0, 0); x.restore(); });
  };
  draw(font);
  c.redraw = draw;
  return c;
}
/* 书法字画布：先用回退字体绘制，书法字体就绪后在原画布重绘（tex 为已建好的 CanvasTexture 列表） */
function brushCanvasJob(c, text, fam, texs) { onBrushFont(text, () => { c.redraw(fam.split(',')[0]); for (const t of texs) t.needsUpdate = true; }, fam); }
function makeLabel(text, height = 1.2, opts = {}) {
  const c = textCanvas(text, opts);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO;
  const m = new THREE.SpriteMaterial({ map: t, depthTest: opts.depthTest !== false, transparent: true, fog: false, sizeAttenuation: !opts.screen });
  const s = new THREE.Sprite(m); s.scale.set(height * c.width / c.height, height, 1);
  s.userData.fx = true; s.renderOrder = 5;
  if (opts.left) s.center.set(0, 0.5);
  return s;
}

/* —— 石材干挂板：w×h m 板块，板缝深色；返回 {map, normal} —— */
function stonePanels({ S = 512, base, vary = 10, speck = 0.35, joint = 'rgba(80,72,60,0.85)', pw = 1.2, ph = 0.6, tileM = 2.4, jw = 3, veins = false }) {
  const c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
  noiseFill(c, base, 10);
  hx.fillStyle = 'rgb(200,200,200)'; hx.fillRect(0, 0, S, S);
  const nx = Math.round(tileM / pw), ny = Math.round(tileM / ph), cw = S / nx, ch = S / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = rr(-vary, vary);
    ctx.fillStyle = `rgba(${base[0] + v},${base[1] + v},${base[2] + v * 0.8},0.55)`; ctx.fillRect(i * cw, j * ch, cw, ch);
    const g = ctx.createLinearGradient(i * cw, j * ch, (i + 1) * cw, (j + 1) * ch);
    g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.05)'); ctx.fillStyle = g; ctx.fillRect(i * cw, j * ch, cw, ch);
  }
  for (let i = 0; i < S * S * 0.012; i++) { ctx.fillStyle = `rgba(${rand() < .5 ? '70,64,56' : '250,246,236'},${speck})`; ctx.fillRect(rand() * S, rand() * S, 1.3, 1.3); }
  if (veins) for (let i = 0; i < 18; i++) { ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = rr(0.5, 1.5); ctx.beginPath(); let x = rand() * S, y = rand() * S; ctx.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rr(-30, 30); y += rr(-14, 14); ctx.lineTo(x, y); } ctx.stroke(); }
  ctx.strokeStyle = joint; ctx.lineWidth = jw; hx.strokeStyle = 'rgb(40,40,40)'; hx.lineWidth = jw + 1;
  for (let j = 0; j <= ny; j++) for (const k of [ctx, hx]) { k.beginPath(); k.moveTo(0, j * ch); k.lineTo(S, j * ch); k.stroke(); }
  for (let i = 0; i <= nx; i++) for (const k of [ctx, hx]) { k.beginPath(); k.moveTo(i * cw, 0); k.lineTo(i * cw, S); k.stroke(); }
  return { map: tex(c, { tile: tileM }), normal: tex(heightToNormal(h, 2.5), { srgb: false, tile: tileM }) };
}
function brickTex({ S = 512, tileM = 1.2, red = [150, 78, 58], mortar = '#a89a8c', bw = 0.24, bh = 0.06, v = 26 }) {
  const c = cnv(S), h = cnv(S), ctx = c.getContext('2d'), hx = h.getContext('2d');
  ctx.fillStyle = mortar; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#303030'; hx.fillRect(0, 0, S, S);
  const pw = bw * S / tileM, ph = bh * S / tileM; let row = 0;
  for (let y = 0; y < S - 0.5; y += ph, row++) {
    const off = (row % 2) * pw / 2;
    for (let x = -off; x < S; x += pw) {
      const d = (rand() - 0.5) * v, burnt = rand() < 0.08 ? -30 : 0;
      ctx.fillStyle = `rgb(${red[0] + d + burnt},${red[1] + d * 0.6 + burnt * 0.6},${red[2] + d * 0.5 + burnt * 0.4})`;
      ctx.fillRect(x + 1.2, y + 1.2, pw - 2.4, ph - 2.4);
      const hv = 170 + rand() * 60 | 0; hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(x + 1.5, y + 1.5, pw - 3, ph - 3);
    }
  }
  const img = ctx.getImageData(0, 0, S, S), dd = img.data; for (let i = 0; i < S * S; i++) { const n = (rand() - 0.5) * 14; dd[i * 4] += n; dd[i * 4 + 1] += n; dd[i * 4 + 2] += n; } ctx.putImageData(img, 0, 0);
  return { map: tex(c, { tile: tileM }), normal: tex(heightToNormal(h, 2), { srgb: false, tile: tileM }) };
}
function buildTextures2() {
  // 米黄色石材干挂板（主教学楼、科技楼框架、图书馆圆塔水平带）
  // v5：板缝对比度降低（实拍 L014 远看板缝细而浅），板块间色差略增；大尺度色差由 M.beige 的世界坐标噪声叠加（04-materials）
  let t = stonePanels({ base: [216, 199, 167], vary: 10, pw: 1.2, ph: 0.6, tileM: 2.4, veins: true, joint: 'rgba(150,134,110,0.55)', jw: 2 });
  TEX.beige = t.map; TEX.beigeN = t.normal;
  // 仿大理石大板（高三楼，用户确认）：1.2 × 1.2 m，浅色石纹
  t = stonePanels({ base: [228, 223, 214], vary: 9, pw: 1.2, ph: 1.2, tileM: 2.4, veins: true, joint: 'rgba(110,104,96,0.95)', jw: 4, speck: 0.12 });
  TEX.marble = t.map; TEX.marbleN = t.normal;
  // 深灰石材（图书馆）
  t = stonePanels({ base: [92, 94, 98], vary: 7, pw: 1.2, ph: 0.8, tileM: 2.4, joint: 'rgba(40,42,46,0.9)', speck: 0.25 });
  TEX.darkStone = t.map; TEX.darkStoneN = t.normal;
  // 灰色石材（体育馆）
  t = stonePanels({ base: [158, 158, 154], vary: 8, pw: 1.2, ph: 0.6, tileM: 2.4, joint: 'rgba(84,84,82,0.9)' });
  TEX.grayStone = t.map; TEX.grayStoneN = t.normal;
  // 米黄色面砖（礼堂）
  t = stonePanels({ base: [222, 204, 168], vary: 9, pw: 0.24, ph: 0.06, tileM: 1.2, joint: 'rgba(170,154,128,0.9)', jw: 2, speck: 0.15 });
  TEX.beigeTile = t.map; TEX.beigeTileN = t.normal;
  // 红砖（艺术楼、国际部）
  t = brickTex({ red: [156, 72, 52], mortar: '#b8aa98' }); TEX.redBrick = t.map; TEX.redBrickN = t.normal;
  // 老教学楼砖墙（略灰暗）
  t = brickTex({ red: [138, 84, 66], mortar: '#9f958a', v: 34 }); TEX.oldBrick = t.map; TEX.oldBrickN = t.normal;
  // 浅色涂料/面砖
  { const c = cnv(256); noiseFill(c, [228, 224, 214], 8); const x = c.getContext('2d');
    for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(rand() * 256, rand() * 256, 0, rand() * 256, rand() * 256, 60); g.addColorStop(0, 'rgba(150,140,120,0.05)'); g.addColorStop(1, 'rgba(150,140,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
    TEX.paint = tex(c, { tile: 3 }); }
  // 木瓦/旧瓦屋面（深色）：行距 0.2 m
  { const S = 512, c = cnv(S), h = cnv(S), x = c.getContext('2d'), hx = h.getContext('2d');
    x.fillStyle = '#3a3330'; x.fillRect(0, 0, S, S); hx.fillStyle = '#000'; hx.fillRect(0, 0, S, S);
    const rows = 10, rh = S / rows;
    for (let r = 0; r < rows; r++) { let px = -(r % 2) * 20; while (px < S) { const w = rr(26, 52), v = rr(-14, 14);
      x.fillStyle = `rgb(${58 + v},${52 + v},${48 + v})`; x.fillRect(px + 1, r * rh + 1, w - 2, rh - 1);
      const g = hx.createLinearGradient(0, r * rh, 0, (r + 1) * rh); g.addColorStop(0, '#202020'); g.addColorStop(1, '#e0e0e0'); hx.fillStyle = g; hx.fillRect(px + 1, r * rh, w - 2, rh);
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px + 1, (r + 1) * rh - 3, w - 2, 3);
      if (rand() < 0.15) { x.fillStyle = 'rgba(90,100,70,0.25)'; x.fillRect(px + rr(0, w / 2), r * rh + rr(0, rh / 2), rr(6, 18), rr(4, 10)); }
      px += w; } }
    TEX.shingle = tex(c, { tile: 2.0 }); TEX.shingleN = tex(heightToNormal(h, 3), { srgb: false, tile: 2.0 }); }
  // 青灰筒瓦（亭/廊）：垄距 0.25 m
  { const S = 256, c = cnv(S), h = cnv(S), x = c.getContext('2d'), hx = h.getContext('2d');
    for (let i = 0; i < S; i++) { const v = Math.cos((i / S) * Math.PI * 2 * 4); const l = 92 + v * 18; x.fillStyle = `rgb(${l},${l + 3},${l + 6})`; x.fillRect(i, 0, 1, S); const hv = 128 + v * 120; hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(i, 0, 1, S); }
    x.fillStyle = 'rgba(40,44,48,0.5)'; for (let j = 0; j < 8; j++) x.fillRect(0, j * 32, S, 2);
    TEX.tileRoof = tex(c, { tile: 1.0 }); TEX.tileRoofN = tex(heightToNormal(h, 3), { srgb: false, tile: 1.0 }); }
  // 混凝土砖铺装（浅灰，0.2×0.1 人字/错缝）
  { const S = 512, c = cnv(S), h = cnv(S), x = c.getContext('2d'), hx = h.getContext('2d');
    x.fillStyle = '#8f8c86'; x.fillRect(0, 0, S, S); hx.fillStyle = '#404040'; hx.fillRect(0, 0, S, S);
    const bw = S / 10, bh = S / 20; let row = 0;
    for (let y = 0; y < S; y += bh, row++) { const off = (row % 2) * bw / 2; for (let px = -off; px < S; px += bw) {
      const v = rr(-12, 12), tint = rand() < 0.12 ? 18 : 0; x.fillStyle = `rgb(${178 + v - tint},${174 + v - tint},${166 + v})`; x.fillRect(px + 1.5, y + 1.5, bw - 3, bh - 3);
      hx.fillStyle = '#d0d0d0'; hx.fillRect(px + 1.5, y + 1.5, bw - 3, bh - 3); } }
    const img = x.getImageData(0, 0, S, S), dd = img.data; for (let i = 0; i < S * S; i++) { const n = (rand() - 0.5) * 18; dd[i * 4] += n; dd[i * 4 + 1] += n; dd[i * 4 + 2] += n; } x.putImageData(img, 0, 0);
    TEX.paver = tex(c, { tile: 2.0 }); TEX.paverN = tex(heightToNormal(h, 1.5), { srgb: false, tile: 2.0 }); }
  // 广场花岗岩大板（0.6×0.6）
  t = stonePanels({ base: [176, 172, 164], vary: 10, pw: 0.6, ph: 0.6, tileM: 2.4, joint: 'rgba(96,92,86,0.9)', jw: 2 });
  TEX.granite = t.map; TEX.graniteN = t.normal;
  // 平屋面（浅灰卷材/细石）
  { const c = cnv(256); noiseFill(c, [150, 150, 146], 26); const x = c.getContext('2d'); x.strokeStyle = 'rgba(90,90,88,0.5)'; x.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke(); } TEX.roof = tex(c, { tile: 4 }); }
  // 玻璃幕墙（竖向/横向框格）：1 块 = 1.5 × 1.8 m
  { const S = 256, c = cnv(S), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#6f9fae'); g.addColorStop(0.5, '#4f7f92'); g.addColorStop(1, '#3d6a7c'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(255,255,255,${rr(0.02, 0.07)})`; x.fillRect(rr(0, S), 0, rr(4, 30), S); }
    x.fillStyle = '#d8d9d6'; x.fillRect(0, 0, S, 6); x.fillRect(0, 0, 6, S);
    TEX.curtain = tex(c, { tile: 1.5, tileV: 1.8 }); }
  // 水面
  { const S = 256, c = cnv(S), h = cnv(S); noiseFill(c, [60, 110, 120], 10); noiseFill(h, [128, 128, 128], 60);
    const hx = h.getContext('2d'); hx.filter = 'blur(3px)'; hx.drawImage(h, 0, 0);
    TEX.water = tex(c, { tile: 4 }); TEX.waterN = tex(heightToNormal(h, 1.2), { srgb: false, tile: 3 }); }
  // 碑刻（墨色字迹）
  { const c = cnv(512, 256), x = c.getContext('2d'); x.fillStyle = '#1d1d1f'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = 'rgba(214,190,130,0.85)';
    for (let col = 0; col < 18; col++) for (let k = 0; k < 9; k++) { const cx = 490 - col * 27, cy = 18 + k * 26; for (let s = 0; s < 4; s++) x.fillRect(cx + rr(-8, 4), cy + rr(-8, 6), rr(2, 11), rr(1.5, 3)); }
    TEX.stele = new THREE.CanvasTexture(c); TEX.stele.colorSpace = THREE.SRGBColorSpace; }
  // 白墙字帖（艺术楼后花园）
  { const c = cnv(512, 256), x = c.getContext('2d'); x.fillStyle = '#efece4'; x.fillRect(0, 0, 512, 256);
    for (let p = 0; p < 4; p++) { const px = 16 + p * 124; x.fillStyle = '#f7f2e2'; x.fillRect(px, 20, 108, 216); x.strokeStyle = '#7a5a3a'; x.lineWidth = 3; x.strokeRect(px, 20, 108, 216);
      x.fillStyle = '#222'; for (let col = 0; col < 4; col++) for (let k = 0; k < 7; k++) { const cx = px + 86 - col * 22, cy = 36 + k * 28; for (let s = 0; s < 3; s++) x.fillRect(cx + rr(-6, 4), cy + rr(-6, 6), rr(2, 10), rr(1.5, 3)); } }
    TEX.callig = new THREE.CanvasTexture(c); TEX.callig.colorSpace = THREE.SRGBColorSpace; }
  // 校外住宅窗格（重绘：浅色涂料 + 窗 + 空调位）
  { const c = cnv(256, 232), x = c.getContext('2d'); x.fillStyle = '#c4c1b9'; x.fillRect(0, 0, 256, 232);
    const _sv = _seed; for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${rand() < .5 ? '90,86,78' : '235,232,224'},0.06)`; x.fillRect(rand() * 256, rand() * 232, rr(4, 30), rr(2, 8)); } _seed = _sv;
    { const g = x.createLinearGradient(0, 50, 0, 170); g.addColorStop(0, '#6b7c8a'); g.addColorStop(1, '#3f4a55'); x.fillStyle = g; } x.fillRect(30, 50, 90, 120); x.fillRect(150, 70, 70, 100);
    x.fillStyle = 'rgba(40,40,40,0.25)'; x.fillRect(30, 46, 90, 4); x.fillRect(150, 66, 70, 4); x.fillStyle = 'rgba(230,226,214,0.55)'; x.fillRect(74, 50, 3, 120); x.fillRect(184, 70, 3, 100);
    x.strokeStyle = '#eeeeea'; x.lineWidth = 5; x.strokeRect(30, 50, 90, 120); x.strokeRect(150, 70, 70, 100);
    x.fillStyle = '#c1beb6'; x.fillRect(0, 220, 256, 12); x.fillStyle = '#e9e8e2'; x.fillRect(150, 172, 70, 26);
    TEX.resi = tex(c, { tile: 3.3, tileV: 3.0 }); }
  // 校外住宅（暖色）
  { const c = cnv(256, 232), x = c.getContext('2d'); x.fillStyle = '#bfb09c'; x.fillRect(0, 0, 256, 232);
    const _sv = _seed; for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${rand() < .5 ? '90,80,66' : '236,226,208'},0.06)`; x.fillRect(rand() * 256, rand() * 232, rr(4, 30), rr(2, 8)); } _seed = _sv;
    { const g = x.createLinearGradient(0, 56, 0, 172); g.addColorStop(0, '#657480'); g.addColorStop(1, '#3b4650'); x.fillStyle = g; } x.fillRect(36, 56, 76, 116); x.fillRect(146, 56, 76, 116);
    x.fillStyle = 'rgba(40,36,30,0.25)'; x.fillRect(36, 52, 76, 4); x.fillRect(146, 52, 76, 4); x.fillStyle = 'rgba(236,228,214,0.55)'; x.fillRect(73, 56, 3, 116); x.fillRect(183, 56, 3, 116);
    x.strokeStyle = '#f0ebe2'; x.lineWidth = 5; x.strokeRect(36, 56, 76, 116); x.strokeRect(146, 56, 76, 116);
    x.fillStyle = '#b29b82'; x.fillRect(0, 220, 256, 12);
    TEX.resi2 = tex(c, { tile: 3.3, tileV: 3.0 }); }
  const _svV12 = _seed;
  // v12 校外街区地面（示意）：灰色硬地 + 小路网格 + 零星绿地/屋面色块；512px = 160 m
  { const S = 512, c = cnv(S), x = c.getContext('2d'); noiseFill(c, [122, 123, 118], 14);
    for (let i = 0; i < 46; i++) { const w = rr(26, 80), h = rr(22, 70), px = rand() * S, py = rand() * S, k = rand();
      x.fillStyle = k < 0.42 ? `rgba(${92 + rand() * 20 | 0},${116 + rand() * 18 | 0},${84 + rand() * 14 | 0},0.55)` : k < 0.75 ? 'rgba(160,158,150,0.5)' : 'rgba(112,112,108,0.45)';
      drawWrapped(x, S, px, py, Math.max(w, h), (X, Y) => x.fillRect(X - w / 2, Y - h / 2, w, h)); }
    x.strokeStyle = 'rgba(84,86,88,0.5)'; x.lineWidth = 6; for (const p of [64, 320]) { x.beginPath(); x.moveTo(0, p); x.lineTo(S, p); x.stroke(); x.beginPath(); x.moveTo(p + 60, 0); x.lineTo(p + 60, S); x.stroke(); }
    x.strokeStyle = 'rgba(96,98,98,0.28)'; x.lineWidth = 3; for (const p of [190, 450]) { x.beginPath(); x.moveTo(0, p); x.lineTo(S, p); x.stroke(); x.beginPath(); x.moveTo(p - 40, 0); x.lineTo(p - 40, S); x.stroke(); }
    TEX.cityGround = tex(c); TEX.cityGround.repeat.set(2600 / 160, 2600 / 160); TEX.cityGround.center.set(0.5, 0.5); TEX.cityGround.rotation = 0.31; }   // 校外大地面 UV 为 0–1
  // v12 住宅夜间亮窗：8×8 个立面单元（与 TEX.resi 的窗位对齐），约 30% 的窗亮灯
  { const c = cnv(512, 464), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 464); const u = 64, v = 58, k = 0.25;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) for (const [wx, wy, ww, wh] of [[33, 53, 80, 116], [148, 60, 72, 110]]) { if (rand() > 0.3) continue;
      x.fillStyle = rand() < 0.75 ? `rgba(255,${196 + rand() * 30 | 0},${120 + rand() * 40 | 0},${rr(0.55, 1)})` : `rgba(200,225,255,${rr(0.5, 0.9)})`; x.fillRect(i * u + wx * k, j * v + wy * k, ww * k, wh * k); }
    TEX.resiLit = tex(c, { tile: 3.3 * 8, tileV: 3.0 * 8 }); }
  _seed = _svV12;
  // 铁艺栏杆（竖杆间距 0.15 m）：256px = 0.6 m 宽 × 1.55 m 高
  { const c = cnv(128, 256), x = c.getContext('2d'); x.clearRect(0, 0, 128, 256); x.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 14, 0, 4, 256);
    TEX.bars = tex(c, { srgb: true }); TEX.bars.repeat.set(1 / 0.6, 1); }
  // 常春藤/秋藤（叶片噪点，带透明）
  { const S = 256, c = cnv(S), x = c.getContext('2d'); x.clearRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { const px = rand() * S, py = rand() * S, r = rr(2, 5); const autumn = rand();
      x.fillStyle = autumn < 0.45 ? `rgb(${150 + rr(0, 60)},${40 + rr(0, 30)},${30})` : autumn < 0.75 ? `rgb(${190 + rr(0, 40)},${110 + rr(0, 50)},${40})` : `rgb(${60 + rr(0, 30)},${100 + rr(0, 40)},${40})`;
      drawWrapped(x, S, px, py, r, (a, b) => { x.beginPath(); x.ellipse(a, b, r, r * 0.7, rr(0, 3), 0, 7); x.fill(); }); }
    TEX.ivy = tex(c, { tile: 2.5 }); }
  // 窗玻璃图集（2×2 四种变体，单元 = 一樘窗）：浅青蓝玻璃 + 天空反光渐变 + 斜向高光 + 室内窗帘暗示（实拍 L013 L014 L017）
  // 实例化窗玻璃在着色器里按实例位置哈希选单元（04-materials glassAtlas）
  { const S = 512, H = S / 2, c = cnv(S), x = c.getContext('2d');
    for (let cell = 0; cell < 4; cell++) {
      const ox = (cell % 2) * H, oy = Math.floor(cell / 2) * H;
      x.save(); x.beginPath(); x.rect(ox, oy, H, H); x.clip();
      const g = x.createLinearGradient(0, oy, 0, oy + H);   // canvas 上方 = 窗上部（flipY）
      g.addColorStop(0, '#a6ccd6'); g.addColorStop(0.3, '#6f9cab'); g.addColorStop(0.65, '#4b7584'); g.addColorStop(1, '#3a5f6d');
      x.fillStyle = g; x.fillRect(ox, oy, H, H);
      // 室内暗部（下半部分透出室内）
      const gi = x.createLinearGradient(0, oy + H * 0.45, 0, oy + H); gi.addColorStop(0, 'rgba(40,52,58,0)'); gi.addColorStop(1, 'rgba(40,52,58,0.35)'); x.fillStyle = gi; x.fillRect(ox, oy, H, H);
      // 窗帘：每格（按三联分 3 段）随机拉开程度；白/米色竖褶
      for (let k = 0; k < 3; k++) {
        const sx = ox + H * k / 3, sw = H / 3, mode = (cell * 3 + k * 5) % 4;
        const cw = mode === 0 ? sw * 0.95 : mode === 1 ? sw * 0.45 : mode === 2 ? sw * 0.25 : 0;
        if (!cw) continue;
        const left = (k + cell) % 2 === 0, cx0 = left ? sx + 3 : sx + sw - cw - 3;
        const tint = cell === 3 && k === 1 ? [200, 214, 222] : [232, 234, 228];
        for (let f = 0; f < cw; f += 3) { const a = 0.5 + 0.25 * Math.sin(f * 0.9 + k); x.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},${a.toFixed(2)})`; x.fillRect(cx0 + f, oy + H * 0.06, 2.2, H * 0.9); }
      }
      // 天空/对面楼的斜向反光
      for (let i = 0; i < 3; i++) { x.fillStyle = `rgba(255,255,255,${rr(0.06, 0.16).toFixed(2)})`; x.beginPath(); const bx = ox + rr(-40, H); x.moveTo(bx, oy); x.lineTo(bx + rr(20, 50), oy); x.lineTo(bx + rr(60, 110), oy + H); x.lineTo(bx + rr(30, 60), oy + H); x.fill(); }
      const gt = x.createLinearGradient(0, oy, 0, oy + H * 0.3); gt.addColorStop(0, 'rgba(235,248,252,0.35)'); gt.addColorStop(1, 'rgba(235,248,252,0)'); x.fillStyle = gt; x.fillRect(ox, oy, H, H * 0.3);
      x.restore();
    }
    TEX.winGlass = new THREE.CanvasTexture(c); TEX.winGlass.colorSpace = THREE.SRGBColorSpace; TEX.winGlass.anisotropy = MAX_ANISO; TEX.winGlass.wrapS = TEX.winGlass.wrapT = THREE.RepeatWrapping; }
  // 塔楼弧形幕墙层间栏板（浅青灰铝板，竖缝 1.2 m；实拍 L014）
  { const c = cnv(256, 64), x = c.getContext('2d'); noiseFill(c, [196, 214, 210], 5);
    const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.08)'); x.fillStyle = g; x.fillRect(0, 0, 256, 64);
    x.fillStyle = 'rgba(90,110,110,0.55)'; x.fillRect(0, 0, 2, 64); x.fillRect(128, 0, 2, 64); x.fillRect(0, 0, 256, 2); x.fillRect(0, 62, 256, 2);
    TEX.spandrel = tex(c, { tile: 2.4, tileV: 1 }); }
}


// ===== VENDOR: 04-materials.js =====
/* ============================ 材质图鉴 ============================ */
const MATLIB = {};      // key -> {key,name,swatch,props,craft,mats:[]}
const NIGHT_EMISSIVE = [];   // {mat, day, night}
function defMat(key, name, swatch, props, craft) { MATLIB[key] = { key, name, swatch, props, craft, mats: [], swatchTex: null }; }

defMat('epdm', 'EPDM 塑胶面层', '#a33a2c', '混合型/透气型塑胶，厚 13 mm；邵氏硬度 45–60 A；冲击吸收 35–50 %；抗滑值 ≥ 47 BPN；耐候抗紫外线。', '基层验收合格（平整度 3 m 直尺 ≤ 3 mm）后刷底涂；摊铺 SBR 黑颗粒 + 聚氨酯胶底层，再刮涂/喷涂 EPDM 彩色颗粒面层；常温养护 48–72 h 后放线划线。');
defMat('paint', '跑道标线涂料', '#f2f2ee', '聚氨酯专用划线漆，耐磨耐候；跑道线宽 50 mm，接力区等按规范颜色区分。', '全站仪放样 → 弹线 → 贴美纹纸 → 两遍喷涂；起跑线、接力区按竞赛规则复核。');
defMat('turf', '人造草丝', '#4a8a3b', 'PE 单丝/网丝，草高约 50 mm，Dtex 约 10000–12000，针距 5/8"～3/4"，背衬带透水孔；深浅两色草丝形成条纹。', '草卷按条纹方向展开，接缝用接缝带 + 双组份胶粘接；白/黄色标线草丝按放线切割嵌入；分层撒布填充料并梳草。');
defMat('turfLine', '标线草丝', '#f4f4f0', '白色/黄色 PE 草丝，规格与场地草丝相同，线宽 100–120 mm。', '在草坪上放线开槽，嵌入标线草丝后背面粘接，与草坪同步填充。');
defMat('infill', '石英砂 + 橡胶颗粒', '#b39d76', '石英砂粒径 0.3–0.6 mm，约 20–25 kg/m²；SBR/EPDM 颗粒 1–3 mm，约 5–8 kg/m²。', '先撒石英砂稳定草毯，再撒橡胶颗粒；分 3–4 遍撒布，梳草机刷匀，露草约 15–20 mm。');
defMat('shockpad', '弹性垫层', '#34383c', '交联 PE 发泡/PU 颗粒板，厚 10–20 mm，带导水槽，提高冲击吸收。', '在基层上满铺，拼缝严密并用胶带固定，防止铺草时移位。');
defMat('asphalt', '沥青混凝土', '#3a3a3a', '细粒式 AC-10 / 中粒式 AC-13，总厚约 50–70 mm；透水型跑道可用透水沥青。', '摊铺机分层摊铺，钢轮压路机初压-复压-终压，控制温度与平整度；养护后再做面层。');
defMat('gravel', '级配碎石', '#8a857c', '粒径 5–40 mm 连续级配，厚 150–250 mm，压实度 ≥ 95 %。', '分层摊铺、洒水，振动压路机碾压至设计压实度，石屑嵌缝找平。');
defMat('soil', '压实素土', '#7a5b3e', '清除腐殖土后回填，压实度 ≥ 93 %，按设计找坡。', '分层回填（每层 ≤ 300 mm）碾压，环刀法检测压实度。');
defMat('hdpePipe', 'HDPE 打孔波纹管', '#2b2f33', '双壁波纹管 DN100–150，管壁开孔，外包土工布，纵坡 ≥ 0.3 %。', '盲沟开挖 → 铺土工布 → 铺碎石垫层 → 放管 → 回填碎石包裹，接入环形排水沟。');
defMat('alu', '铝合金', '#c9ccd0', '6063-T5/T6 挤压型材，阳极氧化，耐腐蚀、质轻。', '型材定尺加工，现场锚栓固定于混凝土基座，接缝顺直、高差 ≤ 2 mm。');
defMat('galv', '镀锌钢', '#9aa0a6', 'Q235 热浸镀锌钢管/型钢，锌层 ≥ 85 μm。', '工厂下料、焊接后整体热镀锌；现场螺栓连接，损伤处冷喷锌修补。');
defMat('steelWhite', '白色钢管（喷塑）', '#eef0f2', 'Q235 钢管 φ60–80 mm，静电喷塑白色面层。', '焊接成框后酸洗磷化、静电喷涂、高温固化；底部配重或地锚固定。');
defMat('steelGreen', '绿色钢管（喷塑）', '#2f7a4c', 'Q235 方管/圆管，喷塑绿色，用于篮球架支架。', '焊接成型后喷塑；地脚螺栓与混凝土基础连接，校正垂直度。');
defMat('net', '尼龙/PE 球网', '#f1f1f1', 'PE/PA 编织网，网孔约 10–12 cm，线径 3–4 mm，抗紫外线。', '用挂钩或扎带固定于门框与后撑，底边压实。');
defMat('fencemesh', '浸塑钢丝围网', '#2f5d3a', '低碳钢丝浸塑（绿色），菱形网孔约 50 mm，丝径 3–4 mm。', '立柱定位埋设 → 安装横管 → 张拉网片并绑扎 → 安装压条。');
defMat('pc', 'PC 透明板', '#dbe7ef', '聚碳酸酯实心板，透光、抗冲击，用于篮板。', '与钢框螺栓连接，边缘加护边。');
defMat('rimRed', '篮筐（喷塑钢）', '#c4302b', 'φ16–20 mm 实心钢筋圈，内径 450 mm，红色喷塑，弹簧缓冲。', '螺栓固定于篮板背后钢架，筐沿离地 3.05 m。');
defMat('acrylic', '丙烯酸球场面层', '#3c765c', '弹性丙烯酸涂层（基层为沥青/混凝土），厚约 3–4 mm，防滑耐磨。', '基层打磨清洁 → 底涂 → 弹性层 2–3 遍 → 面层 2 遍 → 划线。');
defMat('brick', '红褐色外墙面砖', '#965040', '45 × 95 mm 外墙劈开砖/面砖，吸水率低，抗冻。', '基层找平 + 防水砂浆 → 专用黏结剂薄贴 → 勾缝；伸缩缝按规范留设。');
defMat('windowFrame', '白色窗框/门窗', '#f2f2f2', '塑钢/断桥铝合金窗框 + 中空玻璃。', '洞口成型后安装附框，发泡胶填缝，打耐候密封胶。');
defMat('glass', '玻璃', '#8fb0c8', '中空玻璃 6+12A+6，可见光透射比约 0.6–0.75。', '与窗框一同安装，四周打结构/耐候胶。');
defMat('led', 'LED 投光灯/灯具', '#fff4d6', '大功率 LED 投光灯，色温约 5000–5700 K，IP65 以上；室内 LED 灯管。', '灯具安装于支架，按照度要求调整投射角，接入配电回路与时控。');
defMat('corrSteel', '彩钢板（波纹压型）', '#e6e7e9', '镀铝锌彩涂钢板，厚 0.4–0.6 mm，竖向波纹，白色面漆。', '檩条/墙梁就位后自攻钉固定，板缝搭接一个波峰，钉帽加防水垫圈。');
defMat('trimBlue', '蓝色包边/屋脊', '#1f5fa8', '彩涂钢板折弯件，用于转角、檐口、屋脊收边。', '现场按尺寸折弯，拉铆钉固定，搭接处打密封胶。');
defMat('core', 'EPS/岩棉芯材', '#e2d6aa', 'EPS 或岩棉，厚 50–100 mm；岩棉 A 级不燃，导热系数约 0.04 W/(m·K)。', '工厂连续生产线：上下钢板与芯材胶黏复合成夹芯板。');
defMat('steel', '型钢（C 型钢檩条/钢构）', '#7f8890', 'C 型冷弯薄壁型钢 C160–C200，热镀锌；或 Q355 钢柱钢梁。', '主钢构吊装校正后安装檩条/墙梁，螺栓连接，拉条加强。');
defMat('concrete', '混凝土', '#a3a09a', 'C25–C30 现浇混凝土（基础、地坪、勒脚、墙基）。', '支模 → 绑筋 → 浇筑振捣 → 收面 → 覆盖洒水养护 ≥ 7 d。');
defMat('stone', '灰色石材干挂', '#969692', '灰色花岗岩板，厚 25–30 mm，板块约 1200 × 600 mm，留缝 6–8 mm。', '钢龙骨 + 不锈钢挂件干挂，板缝打石材专用胶。');
defMat('beigeStone', '米黄石材干挂板', '#d6c5a4', '米黄色砂岩/石灰石板，厚 25–30 mm，板块约 1200 × 600 mm，板缝 6–8 mm 形成清晰网格；腰线、压顶、窗套同材。', '结构墙 → 保温层 → 镀锌角钢龙骨 → 不锈钢 T 形/背栓挂件 → 石材板 → 板缝打石材专用耐候胶（见“石材干挂幕墙构造”剖面）。');
defMat('marble', '仿大理石板', '#e6e1d8', '大块仿大理石外墙板（约 1200 × 1200 mm，浅色带石纹），板缝明显（用户确认：高三楼外墙）。', '龙骨/背栓干挂或专用胶粘挂件固定，板缝 8–10 mm 打耐候胶。');
defMat('libStone', '灰色大块石材', '#a9abad', '灰色大块石材外墙板（约 1200 × 1200 mm，浅灰带细石纹），板缝明显（v11 用户确认：逸夫图书馆外墙）。', '钢龙骨 + 不锈钢挂件/背栓干挂，板缝 8–10 mm 打石材专用耐候胶。');
defMat('darkStone', '深灰石材', '#5d5f63', '深灰色花岗岩（芝麻黑类）板材，烧毛/荔枝面，厚 30 mm。', '干挂工艺同米黄石材；阳角做海棠角或 45° 拼角。');
defMat('beigeTile', '米黄色外墙面砖', '#dccaa6', '45 × 95 / 60 × 240 mm 米黄色釉面/通体面砖，吸水率 ≤ 6 %。', '基层找平 → 防水砂浆 → 专用黏结剂薄贴 → 勾缝；每层设分格缝。');
defMat('redBrick', '红砖（清水砖墙）', '#9c4834', '240 × 115 × 53 mm 烧结黏土砖/页岩砖，一顺一丁或梅花丁砌法，凹缝。', '双面挂线砌筑，灰缝 10 mm 左右，勾凹缝；墙顶做混凝土/石材压顶。');
defMat('oldBrick', '老砖墙（旧教学楼）', '#8a5442', '旧式红砖墙，表面风化、色差明显（外墙材质为推定）。', '保护性修缮：剔除酥碱砖、局部掏换、重新勾缝、表面憎水处理。');
defMat('coating', '外墙涂料/浅色面砖', '#e4e0d6', '弹性外墙涂料或浅色面砖饰面（推定）。', '基层腻子找平 → 封闭底漆 → 两遍面漆；分格缝处理。');
defMat('curtainGlass', '玻璃幕墙', '#4f7f92', '隐框/明框玻璃幕墙，6+12A+6 Low-E 中空钢化玻璃，铝合金竖横框；青绿/蓝绿色反射。', '埋件 → 竖框（立柱）→ 横框 → 玻璃单元安装 → 打结构胶与耐候胶 → 淋水试验。');
defMat('blueGlass', '蓝色玻璃（穹顶）', '#3d6fb2', '蓝色镀膜夹胶钢化玻璃，钢网壳支承。', '钢网壳吊装校正 → 驳接爪件 → 玻璃安装 → 注胶。');
defMat('aluDark', '深青灰铝合金窗框', '#3f4b50', '断桥铝合金型材，氟碳喷涂深青灰色；中空玻璃。', '附框安装 → 窗框固定 → 发泡填缝 → 内外打胶。');
defMat('shingle', '深色木瓦/旧瓦屋面', '#3c3532', '老教学楼坡屋面深色木瓦/旧瓦（照片），局部苔痕。', '屋面板 → 防水卷材 → 挂瓦条 → 自下而上搭接铺瓦，屋脊扣脊瓦。');
defMat('redLacquer', '红漆木构', '#a8281f', '亭、廊、桥的木柱与梁枋，表面朱红色油饰（一麻五灰地仗 + 朱红油）。', '榫卯大木安装 → 地仗处理 → 刷油饰 → 彩画（局部）。');
defMat('grayTile', '青灰瓦屋面', '#5c6166', '青灰色黏土筒瓦/板瓦，翘角屋檐。', '望板 → 苫背 → 宽瓦（底瓦、盖瓦）→ 调脊、安装吻兽。');
defMat('bronze', '铜（雕像）', '#7b5a3a', '锡青铜铸造，表面做旧氧化着色。', '泥塑 → 翻模 → 铸造 → 焊接修整 → 着色封蜡。');
defMat('blackGranite', '黑色花岗岩碑座', '#1e1f22', '山西黑/蒙古黑花岗岩，镜面抛光，刻字贴金。', '石材加工 → 刻字 → 贴金箔 → 安装于混凝土基础上。');
defMat('orangeSteel', '橙色钢板（雕塑）', '#e07a1f', '耐候/镀锌钢板激光切割，氟碳漆橙色面层。', '数控切割 → 焊接 → 打磨 → 喷涂 → 吊装。');
defMat('redSign', '红色立体字/牌匾', '#c42a22', '不锈钢/亚克力立体字，红色烤漆。', '工厂加工，现场定位，背部螺杆锚固。');
defMat('roadAsphalt', '沥青混凝土路面', '#34343a', '校内道路：细粒式沥青混凝土 AC-10 面层约 40 mm + 中粒式 AC-16 下面层约 50 mm，深灰黑色，细颗粒纹理；局部修补/磨损形成轻微色差；两侧花岗岩路缘石。', '基层（水泥稳定碎石）验收 → 透层油 → 摊铺机摊铺下面层、面层 → 钢轮/胶轮压路机初压-复压-终压 → 自然冷却后开放交通。');
defMat('paver', '混凝土砖铺装', '#b3aea5', '人行道、建筑散水与园林小径：200 × 100 mm 浅灰混凝土砖，厚 60 mm，错缝铺贴。', '素土夯实 → 级配碎石 → 混凝土找平 → 中砂垫层 → 铺砖 → 扫缝。');
defMat('granite', '花岗岩铺装', '#b0aca4', '600 × 600 mm 芝麻灰花岗岩，火烧面防滑。', '混凝土垫层 → 1:3 干硬性水泥砂浆 → 铺贴 → 勾缝。');
defMat('kerb', '花岗岩路缘石', '#b8b5ad', '花岗岩/混凝土路缘石，100–150 mm 宽，高出路面 120 mm。', '挂线安砌于混凝土基础上，后背混凝土护肩。');
defMat('roofMembrane', '平屋面（防水 + 保护层）', '#96968f', '找坡 → 保温 → SBS 改性沥青防水卷材 → 细石混凝土/浅色涂层保护层。', '基层处理 → 附加层 → 卷材热熔铺贴 → 闭水试验 → 保护层。');
defMat('water', '水体', '#3d6e78', '景观水池/溪流，水深 0.3–0.6 m，循环过滤。', '防水混凝土池体 + 卵石池底，水泵循环。');
defMat('rock', '假山石', '#8d8a82', '太湖石/英石类景石，叠石成山。', '基础 → 叠石 → 勾缝 → 种植。');
defMat('ivy', '攀援植物（爬山虎）', '#a0482a', '爬山虎/五叶地锦，秋季转红橙色（照片）。', '墙根种植，牵引上墙。');
defMat('pine', '常绿针叶树（松）', '#2f4f33', '油松/黑松，树高 6–12 m（示意）。', '带土球移栽，支撑固定。');
defMat('blossom', '观花乔木（海棠/桃）', '#e7a3b8', '西府海棠/碧桃，春季粉色花（示意）。', '带土球移栽，修剪整形。');
defMat('shrub', '灌木绿篱', '#3f6b2e', '大叶黄杨/小叶女贞绿篱，高 0.6–1.2 m。', '沟植，定期修剪成形。');
defMat('stainless', '不锈钢', '#c8ccd0', 'SUS304 不锈钢，拉丝面。', '工厂加工，现场焊接/螺栓连接。');
defMat('steelPaint', '涂装钢构', '#e8e8e6', 'Q355 钢管/型钢，氟碳漆面层（中庭穹顶、雨棚、灯杆等）。', '工厂加工 → 除锈 → 底漆 → 吊装焊接 → 面漆。');
defMat('gold', '金色金属字', '#c9a24a', '不锈钢钛金/铜字，背部支架固定。', '立体字工厂制作，现场定位，背部螺杆锚固。');
defMat('grass', '天然草地/绿化', '#5c8040', '草坪与绿篱（示意）。', '整地施肥 → 铺草/栽植 → 浇水养护。');
defMat('tree', '乔木（杨/槐/榆/柳/松/海棠等）', '#6f8a4c', '程序化树木：递归分枝枝干（树皮纹理、下部刷白）+ 叶簇卡片（alpha 叶片纹理），树高约 4–16 m（示意）。', '带土球移栽，支撑固定，树干涂白防虫防冻，定期修剪。');
defMat('pvc', '运动器材（PVC/PE）', '#f07a22', '标志桶、跨栏横板、球类等塑料/橡胶器材。', '成品采购，分类上架存放。');
defMat('foam', '海绵垫（PVC 包面）', '#2a5db0', '高回弹聚氨酯海绵，PVC 防滑包面。', '成品；跳高垫配防钉罩，体操垫叠放存放。');
defMat('sand', '沙坑细沙', '#d6c49a', '洁净河沙/石英砂，粒径 ≤ 2 mm，厚 ≥ 300 mm，沙面与起跳板平齐。', '沙坑底部碎石滤水层 + 土工布，填沙后耙平。');
defMat('shelf', '钢制货架（喷塑）', '#5a6672', '冷轧钢板喷塑，层板承重约 150–300 kg。', '成品组装，靠墙固定防倾倒。');
defMat('residential', '校外住宅（背景）', '#d9d8d2', '简化体块 + 窗格贴图，仅作背景。', '—');
defMat('masonry', '砖砌勒脚', '#8c4a3a', '实心砖砌筑，外刷/贴红褐色饰面，高约 0.5 m，防潮防撞。', '基础圈梁上砌筑，M7.5 砂浆，顶面压彩钢包边。');
defMat('ironRail', '铁艺栏杆', '#2c3136', '方钢/圆钢栏杆，热镀锌后喷黑色/深灰氟碳漆。', '工厂分段焊接，现场与砖柱预埋件焊接或螺栓连接。');
defMat('wood', '木材', '#9a6b3f', '实木/塑木，表面清漆。', '成品安装。');

function mat(key, params = {}, type = 'standard') {
  const C = type === 'physical' ? THREE.MeshPhysicalMaterial : type === 'basic' ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial;
  const m = new C(params);
  m.userData.key = key;
  m.userData.orig = { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite };
  if (!MATLIB[key]) throw new Error('未知材质 ' + key);
  MATLIB[key].mats.push(m);
  if (!MATLIB[key].swatchTex && params.map) MATLIB[key].swatchTex = params.map;
  return m;
}
/* 窗玻璃图集：实例化窗玻璃按实例位置哈希选 2×2 图集中的一格（同一张贴图、同一 draw call 内出现 4 种窗帘/反光变体） */
function glassAtlas(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      { vec2 cellA = vec2(0.0);
      #ifdef USE_INSTANCING
        float hA = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        cellA = vec2(step(0.5, hA), step(0.5, fract(hA * 7.31)));
      #endif
      #ifdef USE_MAP
        vMapUv = vMapUv * 0.5 + cellA * 0.5;
      #endif
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv = vEmissiveMapUv * 0.5 + cellA * 0.5;
      #endif
      }`);
  };
  m.customProgramCacheKey = () => 'glassAtlas';
  return m;
}
/* 墙面大尺度色差：按世界坐标的平滑值噪声（约 5–9 m 尺度）微调明度/色相，打破 2.4 m 贴图重复 */
function wallTint(m, amp = 0.05) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPt;').replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      { vec4 wpT = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wpT = instanceMatrix * wpT;
      #endif
      vWPt = (modelMatrix * wpT).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWPt;
      float hWt(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float nWt(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hWt(i), hWt(i + vec3(1, 0, 0)), f.x), mix(hWt(i + vec3(0, 1, 0)), hWt(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(hWt(i + vec3(0, 0, 1)), hWt(i + vec3(1, 0, 1)), f.x), mix(hWt(i + vec3(0, 1, 1)), hWt(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { float n1 = nWt(vWPt * vec3(0.16, 0.22, 0.16)), n2 = nWt(vWPt * vec3(0.45, 0.6, 0.45) + 17.0);
        float v = (n1 - 0.5) * 2.0 * ${amp.toFixed(3)} + (n2 - 0.5) * ${(amp * 0.6).toFixed(3)};
        diffuseColor.rgb *= vec3(1.0 + v, 1.0 + v * 0.9, 1.0 + v * 0.7);
        diffuseColor.rgb *= 1.0 - 0.06 * (1.0 - smoothstep(0.0, 1.6, vWPt.y)); }`);   // 勒脚以上 1.6 m 轻微返潮变暗
  };
  m.customProgramCacheKey = () => 'wallTint' + amp;
  return m;
}
function nightEmissive(m, day, night) { NIGHT_EMISSIVE.push({ mat: m, day, night }); m.emissiveIntensity = day; return m; }

/* v12 世界坐标低频色差：草地等大面积材质按 XZ 做两级柔和明暗/冷暖变化，消除“纯色塑料感”（不增 draw call） */
function worldVar(m, amt = 0.16, extra = null) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vWXZ;
      float hW(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hW(i), hW(i + vec2(1, 0)), f.x), mix(hW(i + vec2(0, 1)), hW(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float a = nW(vWXZ * 0.045), b = nW(vWXZ * 0.19 + 7.3), k = a * 0.65 + b * 0.35;
        diffuseColor.rgb *= 1.0 + (k - 0.5) * ${(amt * 2).toFixed(3)};
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, 1.03, 0.80), smoothstep(0.55, 0.9, b) * 0.35); }`);
    if (extra) extra(sh);
  };
  m.customProgramCacheKey = () => 'worldVar' + amt + (extra ? extra.key : '');
  return m;
}
const M = {};
function buildMaterials() {
  M.epdm = mat('epdm', { map: TEX.epdm, normalMap: TEX.epdmN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.88, color: 0xffffff });
  M.epdmOverlay = mat('epdm', { map: TEX.epdm, normalMap: TEX.epdmN, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  M.paint = mat('paint', { color: 0xf4f4ef, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  M.paintYellow = mat('paint', { color: 0xf2c230, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -5, side: THREE.DoubleSide });
  M.paintBlue = mat('paint', { color: 0x2b6fd6, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -5, side: THREE.DoubleSide });
  M.turf = mat('turf', { map: TEX.turf, normalMap: TEX.turfN, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.95 });
  M.turfBlade = mat('turf', { color: 0xffffff, vertexColors: true, roughness: 0.9 });
  M.turfLine = mat('turfLine', { color: 0xf4f4f0, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  M.turfLineY = mat('turfLine', { color: 0xf0c23a, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6, side: THREE.DoubleSide });
  M.infill = mat('infill', { map: TEX.infill, roughness: 1 });
  M.shockpad = mat('shockpad', { map: TEX.shockpad, roughness: 0.9 });
  M.asphalt = mat('asphalt', { map: TEX.asphalt, roughness: 0.92 });
  M.gravel = mat('gravel', { map: TEX.gravel, normalMap: TEX.gravelN, roughness: 1 });
  M.soil = mat('soil', { map: TEX.soil, roughness: 1 });
  M.pipe = mat('hdpePipe', { color: 0x2b2f33, roughness: 0.6 });
  M.alu = mat('alu', { map: TEX.metal, color: 0xe4e7ea, metalness: 0.75, roughness: 0.35 });
  M.galv = mat('galv', { map: TEX.metal, color: 0xc7ccd1, metalness: 0.6, roughness: 0.45 });
  M.grate = mat('galv', { map: TEX.grate, metalness: 0.5, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  M.steelWhite = mat('steelWhite', { color: 0xf3f4f5, roughness: 0.35, metalness: 0.1 });
  M.steelGreen = mat('steelGreen', { color: 0x2f7a4c, roughness: 0.45, metalness: 0.2 });
  M.net = mat('net', { map: TEX.net, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8, color: 0xffffff });
  M.fence = mat('fencemesh', { map: TEX.fence, color: 0x2f5d3a, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.2 });
  M.fencePost = mat('fencemesh', { color: 0x2b5236, roughness: 0.5, metalness: 0.3 });
  M.pc = mat('pc', { color: 0xdbe9f2, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  M.rim = mat('rimRed', { color: 0xc4302b, roughness: 0.4, metalness: 0.3 });
  M.acrylic = mat('acrylic', { map: TEX.acrylic, roughness: 0.75 });
  M.acrylicRed = mat('acrylic', { map: TEX.acrylicRed, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  M.brick = mat('brick', { map: TEX.brick, roughness: 0.85 });
  M.frame = mat('windowFrame', { color: 0xf2f2f0, roughness: 0.4 });
  M.glass = mat('glass', { color: 0x8fb0c8, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  M.glassDark = mat('glass', { color: 0x3a4b5a, roughness: 0.08, metalness: 0.4 });
  M.ledLens = nightEmissive(mat('led', { color: 0xf5f3ea, emissive: 0xfff1d0, roughness: 0.2 }), 0.0, 3.2);
  M.ledTube = nightEmissive(mat('led', { color: 0xf5f5f5, emissive: 0xf4f8ff, roughness: 0.3 }), 0.25, 2.6);
  M.lampHousing = mat('led', { color: 0x3b3f44, roughness: 0.5, metalness: 0.6 });
  M.corr = mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, roughness: 0.45, metalness: 0.25 });
  M.corrIn = mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: 0xdfe3e6, roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide });
  M.trim = mat('trimBlue', { color: 0x1f5fa8, roughness: 0.45, metalness: 0.3 });
  M.core = mat('core', { map: TEX.core, roughness: 1 });
  M.steel = mat('steel', { map: TEX.metal, color: 0xa9b1b8, roughness: 0.45, metalness: 0.6 });
  M.concrete = mat('concrete', { map: TEX.concrete, roughness: 0.9 });
  M.stone = mat('stone', { map: TEX.stone, roughness: 0.75 });
  M.gold = nightEmissive(mat('gold', { color: 0xd7ad52, emissive: 0x7a5a1a, metalness: 0.9, roughness: 0.3 }), 0.0, 0.8);
  M.grass = worldVar(mat('grass', { map: TEX.grass, color: 0xdcdccc, roughness: 1, vertexColors: true }), 0.26);
  M.hedge = mat('grass', { color: 0x3f6b2e, roughness: 0.95, map: TEX.grass });
  M.trunk = mat('tree', { color: 0x8a8378, roughness: 0.95 });
  M.crown = mat('tree', { color: 0xffffff, roughness: 0.92, vertexColors: true });
  M.pvc = mat('pvc', { color: 0xffffff, roughness: 0.55 });
  M.foam = mat('foam', { color: 0x2a5db0, roughness: 0.75 });
  M.sand = mat('sand', { map: TEX.sand, roughness: 1 });
  M.shelf = mat('shelf', { color: 0x5a6672, roughness: 0.5, metalness: 0.4 });
  // v12：背景住宅压低明度/饱和度（视觉重心留在校园），夜间随机亮窗
  M.resi = nightEmissive(mat('residential', { map: TEX.resi, color: 0xcfcdc8, roughness: 0.9, emissive: 0xffffff, emissiveMap: TEX.resiLit }), 0.0, 0.9);
  M.resi2 = nightEmissive(mat('residential', { map: TEX.resi2, color: 0xd2ccc2, roughness: 0.9, emissive: 0xffffff, emissiveMap: TEX.resiLit }), 0.0, 0.9);
  M.resi3 = nightEmissive(mat('residential', { map: TEX.resi, color: 0xb9937e, roughness: 0.9, emissive: 0xffffff, emissiveMap: TEX.resiLit }), 0.0, 0.9);
  M.resiPlain = mat('residential', { color: 0xcfcdc6, roughness: 0.85 });
  M.masonry = mat('masonry', { map: retile(TEX.brick, 0.9), color: 0xd9b0a5, roughness: 0.9 });
  M.ironRail = mat('ironRail', { color: 0x2c3136, roughness: 0.4, metalness: 0.5 });
  M.ironBars = mat('ironRail', { color: 0x2c3136, map: TEX.bars, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.5 });
  M.wood = mat('wood', { map: TEX.wood, roughness: 0.7 });
  buildMaterials2();
}
function buildMaterials2() {
  const N = (t, k = 1) => ({ normalMap: t, normalScale: new THREE.Vector2(k, k) });
  M.beige = wallTint(mat('beigeStone', { map: TEX.beige, ...N(TEX.beigeN, 0.6), roughness: 0.78 }), 0.055);
  M.beigeTrim = wallTint(mat('beigeStone', { map: retile(TEX.beige, 1.2), color: 0xf4ece0, roughness: 0.7 }), 0.04);
  M.marble = mat('marble', { map: TEX.marble, ...N(TEX.marbleN, 0.6), roughness: 0.35 });
  M.libStone = mat('libStone', { map: TEX.marble, ...N(TEX.marbleN, 0.6), color: 0xb6babd, roughness: 0.45 });   // v11：图书馆灰色大块石材（沿用高三楼大板贴图，调灰）
  M.darkStone = mat('darkStone', { map: TEX.darkStone, ...N(TEX.darkStoneN, 0.7), roughness: 0.62 });
  M.grayStone = mat('stone', { map: TEX.grayStone, ...N(TEX.grayStoneN, 0.7), roughness: 0.72 });
  M.beigeTile = mat('beigeTile', { map: TEX.beigeTile, ...N(TEX.beigeTileN, 0.6), roughness: 0.6 });
  M.redBrick = mat('redBrick', { map: TEX.redBrick, ...N(TEX.redBrickN, 0.9), roughness: 0.88 });
  M.oldBrick = mat('oldBrick', { map: TEX.oldBrick, ...N(TEX.oldBrickN, 1.0), roughness: 0.92 });
  M.coating = mat('coating', { map: TEX.paint, roughness: 0.85 });
  M.coatingWarm = mat('coating', { map: TEX.paint, color: 0xf0e6d4, roughness: 0.85 });
  M.curtain = mat('curtainGlass', { map: TEX.curtain, color: 0xd6eef2, roughness: 0.08, metalness: 0.55, envMapIntensity: 1.2 });
  M.curtainTeal = mat('curtainGlass', { color: 0x4fa3a8, roughness: 0.06, metalness: 0.6, envMapIntensity: 1.3 });
  M.curtainClear = mat('curtainGlass', { color: 0xbcd6de, transparent: true, opacity: 0.32, roughness: 0.04, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide });
  M.blueGlass = mat('blueGlass', { color: 0x2ab8c4, roughness: 0.1, metalness: 0.35, envMapIntensity: 1.1, emissive: 0x0b4a52, emissiveIntensity: 0.35 });   // 青蓝（L014 偏青绿）
  // 窗玻璃：浅青蓝 + 天空反光 + 窗帘暗示（图集贴图，见 03-textures TEX.winGlass）；夜间亮灯窗以同一贴图为自发光图，窗帘处透出暖光
  M.winGlass = glassAtlas(mat('glass', { map: TEX.winGlass, color: 0xffffff, roughness: 0.1, metalness: 0.25, envMapIntensity: 0.8 }));
  M.winLit = glassAtlas(nightEmissive(mat('glass', { map: TEX.winGlass, color: 0xffffff, roughness: 0.1, metalness: 0.25, envMapIntensity: 0.8, emissive: 0xffc982, emissiveMap: TEX.winGlass }), 0.0, 1.9));
  M.bayGlass = mat('curtainGlass', { map: retile(TEX.winGlass, 2.4, 2), color: 0xa9b8b6, roughness: 0.08, metalness: 0.3, envMapIntensity: 0.9, emissive: 0xffc982, emissiveMap: retile(TEX.winGlass, 2.4, 2) });
  nightEmissive(M.bayGlass, 0.0, 1.2);
  M.spandrel = mat('curtainGlass', { map: TEX.spandrel, color: 0xb7cbc3, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.35 });   // v14：灰绿色铝板栏板（L014），不再像玻璃
  M.winFrame = mat('windowFrame', { color: 0xffffff, roughness: 0.45, metalness: 0.3 });
  M.aluDark = mat('aluDark', { color: 0x3f4b50, roughness: 0.4, metalness: 0.5 });
  M.shingle = mat('shingle', { map: TEX.shingle, ...N(TEX.shingleN, 1.0), roughness: 0.9, side: THREE.DoubleSide });
  M.redLacquer = mat('redLacquer', { color: 0xa8281f, roughness: 0.45 });
  M.grayTile = mat('grayTile', { map: TEX.tileRoof, ...N(TEX.tileRoofN, 1.0), roughness: 0.75 });
  M.bronze = mat('bronze', { color: 0x7b5a3a, roughness: 0.42, metalness: 0.85 });
  M.blackGranite = mat('blackGranite', { color: 0x1e1f22, roughness: 0.18, metalness: 0.1 });
  M.orange = mat('orangeSteel', { color: 0xe07a1f, roughness: 0.45, metalness: 0.4 });
  M.redSign = mat('redSign', { color: 0xc42a22, roughness: 0.4, metalness: 0.15 });
  M.roadAsphalt = mat('roadAsphalt', { map: TEX.roadAsphalt, ...N(TEX.roadAsphaltN, 0.35), roughness: 0.9 });
  M.paver = mat('paver', { map: TEX.paver, ...N(TEX.paverN, 0.5), roughness: 0.92 });
  M.granite = mat('granite', { map: TEX.granite, ...N(TEX.graniteN, 0.5), roughness: 0.85 });
  M.kerb = mat('kerb', { color: 0xc9c5bc, roughness: 0.8 });
  M.roof = mat('roofMembrane', { map: TEX.roof, roughness: 0.95 });
  M.water = mat('water', { color: 0x4b7d86, map: TEX.water, normalMap: TEX.waterN, roughness: 0.08, metalness: 0.3, envMapIntensity: 1.2 });
  M.rock = mat('rock', { color: 0x9a968c, roughness: 0.95, flatShading: true });
  M.ivy = mat('ivy', { map: TEX.ivy, alphaTest: 0.35, roughness: 0.9, side: THREE.DoubleSide });
  M.pine = mat('pine', { color: 0xffffff, roughness: 0.92, vertexColors: true });
  M.blossom = mat('blossom', { color: 0xffffff, roughness: 0.85, vertexColors: true });
  M.lawn = worldVar(mat('grass', { map: TEX.grass, color: 0xdcdccc, roughness: 1 }), 0.26);
  M.shrub = mat('shrub', { color: 0x4a7436, map: TEX.grass, roughness: 0.95 });
  M.stainless = mat('stainless', { map: TEX.metal, color: 0xdfe3e6, metalness: 0.85, roughness: 0.3 });
  M.steelPaint = mat('steelPaint', { color: 0xecebe7, roughness: 0.4, metalness: 0.35 });
  M.steelDark = mat('steelPaint', { color: 0x4a4f55, roughness: 0.45, metalness: 0.5 });
  M.white = mat('coating', { color: 0xf3f1ea, roughness: 0.8 });
  M.stele = mat('blackGranite', { map: TEX.stele, roughness: 0.25 });
  M.callig = mat('coating', { map: TEX.callig, roughness: 0.85 });
  M.lampGlow = nightEmissive(mat('led', { color: 0xf6f1e4, emissive: 0xffd28a, roughness: 0.3 }), 0.0, 3.0);
  M.lampPole = mat('steelPaint', { color: 0x3b4046, roughness: 0.5, metalness: 0.6 });
  M.bench = mat('wood', { map: TEX.wood, color: 0xc8a27a, roughness: 0.7 });
}


// ===== VENDOR: 05-registry.js =====
/* ======================= 部件注册表（场区 → 分组 → 部件） ======================= */
const PARTS = new Map();
const ROOT_IDS = [];
const STATE = { globalOpacity: 1, selectedId: null, focusMatKey: null, night: 0 };
const BASE_MATS = new Set();
const OV_MESHES = new Set();

/**
 * registerPart({id, name, category, parent, material, craft, desc, basis, object, view})
 *  - object 缺省时自动创建 Group；对象会挂到父部件对象下（场景层级 = 部件树），隐藏父即隐藏子
 *  - material 可为材质 key 数组；缺省时由网格材质自动汇总
 */
function registerPart(def) {
  if (PARTS.has(def.id)) throw new Error('重复部件 id: ' + def.id);
  const parent = def.parent ? PARTS.get(def.parent) : null;
  if (def.parent && !parent) throw new Error('父部件不存在: ' + def.parent);
  const object = def.object || new THREE.Group();
  object.userData.isPartRoot = true;
  object.userData.partId = def.id;
  if (!object.parent) (parent ? parent.object : modelRoot).add(object);
  const part = {
    id: def.id, name: def.name, category: def.category || (parent ? '部件' : '场区'),
    parent: def.parent || null, materialKeys: def.material || null, craft: def.craft || '', desc: def.desc || '',
    basis: def.basis || (parent ? null : BASIS.STD), object, children: [], visible: true, opacity: 1, view: def.view || null,
  };
  PARTS.set(def.id, part);
  if (parent) parent.children.push(def.id); else ROOT_IDS.push(def.id);
  object.traverse(o => {
    if (o.userData.fx) return;
    if (o.isMesh) {
      o.userData.partId = def.id;
      if (!o.userData.baseMat) {
        if (Array.isArray(o.material)) throw new Error('不支持多材质网格');
        o.userData.baseMat = o.material; BASE_MATS.add(o.material);
      }
    }
  });
  return part;
}
function partBasis(p) { while (p && !p.basis) p = PARTS.get(p.parent); return p ? p.basis : BASIS.STD; }
function partMaterialKeys(p) {
  if (p.materialKeys) return p.materialKeys;
  const s = new Set(); p.object.traverse(o => { if (o.isMesh && o.userData.baseMat) s.add(o.userData.baseMat.userData.key); });
  return [...s];
}
function ancestors(id) { const a = []; let p = PARTS.get(id); while (p && p.parent) { p = PARTS.get(p.parent); a.push(p); } return a; }
function isUnder(partId, ancestorId) { let p = PARTS.get(partId); while (p) { if (p.id === ancestorId) return true; p = PARTS.get(p.parent); } return false; }
function descendants(id, out = []) { const p = PARTS.get(id); for (const c of p.children) { out.push(c); descendants(c, out); } return out; }
function partPath(id) { return [...ancestors(id).reverse(), PARTS.get(id)].map(p => p.name).join(' › '); }
function chainOpacity(part) { let o = 1; for (let p = part; p; p = PARTS.get(p.parent)) o *= p.opacity; return o; }

/* —— 材质状态：共享基材质只承担“全局透明度”；高亮/单部件透明度/材质聚焦用逐网格克隆覆盖 —— */
function applyGlobalOpacity() {
  const g = STATE.globalOpacity;
  for (const m of BASE_MATS) {
    const o = m.userData.orig;
    m.opacity = o.opacity * g;
    const tr = o.transparent || g < 0.999;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
    m.depthWrite = g < 0.999 ? false : o.depthWrite;
  }
  refreshAllMeshes();
}
function refreshAllMeshes() { modelRoot.traverse(o => { if (o.isMesh && o.userData.baseMat) refreshMesh(o); }); }
function refreshPartMeshes(id) { PARTS.get(id).object.traverse(o => { if (o.isMesh && o.userData.baseMat) refreshMesh(o); }); }
function refreshMesh(mesh) {
  const part = PARTS.get(mesh.userData.partId), base = mesh.userData.baseMat;
  const sel = !!(STATE.selectedId && isUnder(part.id, STATE.selectedId));
  const po = chainOpacity(part);
  let dim = false, fhl = false;
  if (STATE.focusMatKey) { if (base.userData.key === STATE.focusMatKey) fhl = true; else dim = true; }
  const need = sel || po < 0.999 || dim || fhl;
  if (!need) {
    if (mesh.material !== base) { mesh.userData.ovMat.dispose(); mesh.userData.ovMat = null; mesh.material = base; }
    OV_MESHES.delete(mesh); return;
  }
  let ov = mesh.userData.ovMat;
  if (!ov) { ov = base.clone(); ov.onBeforeCompile = base.onBeforeCompile; ov.customProgramCacheKey = base.customProgramCacheKey; mesh.userData.ovMat = ov; }
  mesh.userData.ovState = { sel, po, dim, fhl };
  syncOv(mesh);
  mesh.material = ov; OV_MESHES.add(mesh);
}
const HL_SEL = new THREE.Color(0x2f7dff), HL_MAT = new THREE.Color(0xff9a1f);
function syncOv(mesh) {
  const base = mesh.userData.baseMat, ov = mesh.userData.ovMat, s = mesh.userData.ovState, o = base.userData.orig;
  const op = o.opacity * STATE.globalOpacity * s.po * (s.dim ? 0.12 : 1);
  ov.opacity = op;
  const tr = o.transparent || op < 0.999;
  if (ov.transparent !== tr) { ov.transparent = tr; ov.needsUpdate = true; }
  ov.depthWrite = op < 0.999 ? false : o.depthWrite;
  if (ov.emissive) {
    if (s.sel || s.fhl) { ov.emissive.copy(s.sel ? HL_SEL : HL_MAT); ov.emissiveIntensity = Math.max(0.55, base.emissiveIntensity || 0); }
    else { ov.emissive.copy(base.emissive); ov.emissiveIntensity = base.emissiveIntensity; }
  }
  if (ov.color && s.sel && !ov.emissive) ov.color.copy(HL_SEL);
}
function syncAllOv() { for (const m of OV_MESHES) syncOv(m); }

/* —— 显示/隐藏/隔离 —— */
const isolationHidden = [];
function setPartVisible(id, v) { const p = PARTS.get(id); p.visible = v; p.object.visible = v; markShadowDirty(); }
function showAll() {
  for (const p of PARTS.values()) { p.visible = true; p.object.visible = true; }
  while (isolationHidden.length) isolationHidden.pop().visible = true;
  markShadowDirty();
}
function isolatePart(id) {
  showAll();
  const keep = new Set([id, ...descendants(id), ...ancestors(id).map(p => p.id)]);
  for (const p of PARTS.values()) if (!keep.has(p.id)) { p.visible = false; p.object.visible = false; }
  for (const a of ancestors(id)) for (const ch of a.object.children) {
    if (!ch.userData.isPartRoot && ch.visible) { ch.visible = false; isolationHidden.push(ch); }
  }
  markShadowDirty();
}
function effectivelyVisible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }


// ===== VENDOR: 06-geom.js =====
/* ============================ 几何辅助（UV 统一按米） ============================ */
function normGeo(g) {
  if (!g.index) { const n = g.attributes.position.count, idx = []; for (let i = 0; i < n; i++) idx.push(i); g.setIndex(idx); }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {};
  return g;
}
function merge(list) {
  const arr = list.filter(Boolean).map(normGeo);
  if (!arr.length) return new THREE.BufferGeometry();
  const g = mergeGeometries(arr, false);
  arr.forEach(a => a.dispose());
  return g;
}
function mesh(geo, material, { cast = true, receive = true, name } = {}) {
  const m = new THREE.Mesh(geo, material); m.castShadow = cast; m.receiveShadow = receive; if (name) m.name = name; return m;
}
/* 按米缩放 Box UV */
function boxGeo(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const sc = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * sc[f][0], uv.getY(k) * sc[f][1]); }
  return g;
}
/* 由范围构造盒体 */
function B(x0, x1, y0, y1, z0, z1) {
  const g = boxGeo(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g;
}
const _up = new THREE.Vector3(0, 1, 0);
function tube(a, b, r, seg = 8) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), dir = Bv.clone().sub(A), len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r, uv.getY(i) * len);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, dir.normalize()));
  g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
  return g;
}
function cyl(rTop, rBot, h, x, y, z, seg = 16) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * Math.max(rTop, rBot), uv.getY(i) * h);
  g.translate(x, y + h / 2, z); return g;
}
/* 水平四边形（XZ 平面，法线向上），pts: [[x,z]*4]，逆时针（俯视）或任意（材质用 DoubleSide 时） */
function quadXZ(pts, y) {
  const g = new THREE.BufferGeometry();
  const pos = [], uv = [];
  for (const [x, z] of pts) { pos.push(x, y, z); uv.push(x, -z); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // 保证俯视逆时针 => 正面朝上
  const [a, b, c] = pts; const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  g.setIndex(cross < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  return g;
}
function rectXZ(x0, z0, x1, z1, y) { return quadXZ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y); }
function segXZ(ax, az, bx, bz, w, y) {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, px = -dz / l * w / 2, pz = dx / l * w / 2;
  return quadXZ([[ax + px, az + pz], [bx + px, bz + pz], [bx - px, bz - pz], [ax - px, az - pz]], y);
}
/* 圆弧带：点 = (cx + r cos a, cz + r sin a) */
function arcBand(cx, cz, r0, r1, a0, a1, y, seg) {
  seg = seg || Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(r1, 1) * 2));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), s = Math.sin(a);
    pos.push(cx + c * r0, y, cz + s * r0, cx + c * r1, y, cz + s * r1);
    uv.push(cx + c * r0, -(cz + s * r0), cx + c * r1, -(cz + s * r1));
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const n = []; for (let i = 0; i < pos.length / 3; i++) n.push(0, 1, 0);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  // 统一为正面朝上
  const P = i => [pos[i * 3], pos[i * 3 + 2]];
  const [a, b, c] = [P(idx[3]), P(idx[4]), P(idx[5])];
  const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (cr > 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  g.setIndex(idx); return g;
}
function disc(cx, cz, r, y) { return arcBand(cx, cz, 0, r, 0, Math.PI * 2, y, 40); }
/* 实体圆弧（扇环柱），用于抵趾板、扇面等 */
function arcSolid(cx, cz, r0, r1, a0, a1, y0, y1, seg = 24) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; const p = [cx + Math.cos(a) * r1, cz + Math.sin(a) * r1]; i ? shape.lineTo(p[0], -p[1]) : shape.moveTo(p[0], -p[1]); }
  for (let i = seg; i >= 0; i--) { const a = a0 + (a1 - a0) * i / seg; shape.lineTo(cx + Math.cos(a) * r0, -(cz + Math.sin(a) * r0)); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g;
}
/* 竖直墙面带洞口（沿 u 轴），axis='z' 表示墙沿 Z 延伸、厚度方向 X */
function wallWithOpenings(axis, t0, t1, u0, u1, y0, y1, openings) {
  const parts = [], ops = [...openings].sort((a, b) => a.u0 - b.u0);
  let cur = u0;
  const mk = (a, b, ya, yb) => { if (b - a < 1e-4 || yb - ya < 1e-4) return; parts.push(axis === 'z' ? B(t0, t1, ya, yb, a, b) : B(a, b, ya, yb, t0, t1)); };
  for (const o of ops) { mk(cur, o.u0, y0, y1); mk(o.u0, o.u1, y0, o.y0); mk(o.u0, o.u1, o.y1, y1); cur = o.u1; }
  mk(cur, u1, y0, y1);
  return merge(parts);
}
/* 实例化 */
function instanced(geo, material, matrices, { cast = true, receive = true, colors } = {}) {
  const im = new THREE.InstancedMesh(geo, material, matrices.length);
  matrices.forEach((m, i) => im.setMatrixAt(i, m));
  if (colors) { colors.forEach((c, i) => im.setColorAt(i, c)); im.instanceColor.needsUpdate = true; }
  im.instanceMatrix.needsUpdate = true; im.castShadow = cast; im.receiveShadow = receive;
  im.computeBoundingSphere(); im.computeBoundingBox();
  return im;
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
function TRS(x, y, z, ry = 0, s = 1, rx = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, sc);
}

/* ============================ 多边形工具（XZ 平面，世界坐标 [x,z]） ============================ */
function cleanPoly(pts, eps = 0.05) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > eps) out.push([p[0], p[1]]); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= eps) out.pop();
  // 去掉共线点
  for (let i = 0; i < out.length && out.length > 3; i++) {
    const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-3 * Math.hypot(c[0] - a[0], c[1] - a[1])) { out.splice(i, 1); i--; }
  }
  return out;
}
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; a += x0 * z1 - x1 * z0; } return a / 2; }
function polyCentroid(p) { let cx = 0, cz = 0, a = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], f = x0 * z1 - x1 * z0; a += f; cx += (x0 + x1) * f; cz += (z0 + z1) * f; } a /= 2; return [cx / (6 * a), cz / (6 * a)]; }
function polyBBox(p) { const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; }
/* 边的外法线（与多边形绕向无关） */
function edgeNormal(p, i) {
  const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  return polyArea(p) > 0 ? [dz / l, -dx / l] : [-dz / l, dx / l];
}
/* 斜接偏移：d > 0 向外 */
function offsetPoly(p, d) {
  const n = p.length, out = [], ccw = polyArea(p) > 0;
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const n1 = nrm2(a, b, ccw), n2 = nrm2(b, c, ccw);
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const dot = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    let k = d / Math.max(dot, 0.25); mx *= k; mz *= k;
    out.push([b[0] + mx, b[1] + mz]);
  }
  return out;
}
function nrm2(a, b, ccw) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return ccw ? [dz / l, -dx / l] : [-dz / l, dx / l]; }
/* Sutherland–Hodgman：按 x 区间裁剪 */
function clipPolyX(p, x0, x1) {
  const clip = (pts, inside, isect) => { const out = []; for (let i = 0; i < pts.length; i++) { const cur = pts[i], prv = pts[(i - 1 + pts.length) % pts.length], ci = inside(cur), pi = inside(prv); if (ci) { if (!pi) out.push(isect(prv, cur)); out.push(cur); } else if (pi) out.push(isect(prv, cur)); } return out; };
  const ix = X => (a, b) => { const t = (X - a[0]) / (b[0] - a[0]); return [X, a[1] + (b[1] - a[1]) * t]; };
  let r = clip(p, q => q[0] >= x0 - 1e-9, ix(x0)); if (r.length < 3) return [];
  r = clip(r, q => q[0] <= x1 + 1e-9, ix(x1)); return r.length < 3 ? [] : cleanPoly(r, 0.02);
}
function clipPolyZ(p, z0, z1) { return clipPolyX(p.map(([x, z]) => [z, x]), z0, z1).map(([z, x]) => [x, z]); }
function pointInPoly(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; } return c; }
function distToSeg(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / l2; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
function distToPolyline(x, z, pl) { let d = 1e9; for (let i = 0; i < pl.length - 1; i++) d = Math.min(d, distToSeg(x, z, pl[i], pl[i + 1])); return d; }
function distToPolyEdge(x, z, p) { let d = 1e9; for (let i = 0; i < p.length; i++) d = Math.min(d, distToSeg(x, z, p[i], p[(i + 1) % p.length])); return d; }
function toShape(p, holes = []) {
  const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  return s;
}
/* 多边形挤出（y0→y1），UV 以米计 */
function extrudePoly(p, y0, y1, { holes = [], bevel = 0, curve = 6 } = {}) {
  const g = new THREE.ExtrudeGeometry(toShape(p, holes), { depth: y1 - y0 - (bevel ? 2 * bevel : 0), bevelEnabled: !!bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bevel ? 2 : 0, curveSegments: curve });
  g.rotateX(-Math.PI / 2); g.translate(0, y0 + (bevel || 0), 0); return g;
}
/* 水平多边形面（朝上） */
function polyFlat(p, y, holes = []) { const g = new THREE.ShapeGeometry(toShape(p, holes)); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; }
/* 竖直墙带：沿多边形各边生成外向四边形（UV：u 沿周长米，v 为高度米）；inward=true 时朝内 */
function wallQuad(a, b, y0, y1, n, u0 = 0) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([n[0], 0, n[1], n[0], 0, n[1], n[0], 0, n[1], n[0], 0, n[1]], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, y0, u0 + len, y0, u0 + len, y1, u0, y1], 2));
  // 正面朝 n
  const ex = b[0] - a[0], ez = b[1] - a[1]; const cr = ex * n[1] - ez * n[0]; // (e × up)·n 判定
  g.setIndex(cr > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  return g;
}
/* 沿边的长方体（腰线、女儿墙、压顶）：从边线向外 o0→o1，两端各延伸 ext */
function edgeBox(a, b, n, o0, o1, y0, y1, ext = 0) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
  const g = boxGeo(len + 2 * ext, y1 - y0, o1 - o0);
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1]));
  g.applyMatrix4(m);
  const om = (o0 + o1) / 2; g.translate((a[0] + b[0]) / 2 + n[0] * om, (y0 + y1) / 2, (a[1] + b[1]) / 2 + n[1] * om);
  return g;
}
/* 倒角盒（RoundedBoxGeometry，UV 按米近似） */
function RB(x0, x1, y0, y1, z0, z1, r = 0.04, seg = 2) {
  const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
  const g = new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const uv = g.attributes.uv, pos = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)); const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ay > 0.6) uv.setXY(i, x, z); else if (ax > 0.6) uv.setXY(i, z, y); else uv.setXY(i, x, y); }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g;
}
/* 点集沿折线重采样 */
function samplePolyline(pl, step) {
  const out = [];
  for (let i = 0; i < pl.length - 1; i++) {
    const a = pl[i], b = pl[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) { const t = k / n; out.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L }); }
  }
  return out;
}
/* 折线带（道路）：每段四边形 + 节点圆片 */
function ribbon(pl, w, y, { joints = true } = {}) {
  const gs = [];
  for (let i = 0; i < pl.length - 1; i++) gs.push(segXZ(pl[i][0], pl[i][1], pl[i + 1][0], pl[i + 1][1], w, y));
  if (joints) for (const p of pl) gs.push(arcBand(p[0], p[1], 0, w / 2, 0, Math.PI * 2, y, 20));
  return merge(gs);
}


// ===== VENDOR: 10-track.js =====
const TRACK_OUTLINE = [];
/* ============================ 400 m 田径跑道 ============================ */
const TK = (() => {
  const T = CONFIG.track, hs = T.straight / 2, R0 = T.innerRadius, W = T.laneWidth, N = T.lanes, R8 = R0 + N * W;
  let extE = T.extEast, extW = T.extWest;
  if (T.extFromMap) {   // 地图 pitch0：北侧带东端 = 点 1、2，西端 = 点 0、24（世界坐标）
    const p = MAP.polys.pitch0_track;
    extE = (p[1][0] + p[2][0]) / 2 - hs; extW = -hs - (p[0][0] + p[p.length - 1][0]) / 2;
  }
  return { hs, R0, W, N, R8, extE, extW, xE: hs + extE, xW: -hs - extW, lw: T.lineWidth };
})();

/* 跑道路径采样：从北直道西端（终点）出发，逆时针（俯视）：西弯道 → 南直道 → 东弯道 → 北直道 */
function stadiumSamples(seg = 72) {
  const s = [];
  for (let i = 0; i <= seg; i++) { const t = Math.PI * i / seg; s.push({ cx: -TK.hs, cz: 0, nx: -Math.sin(t), nz: -Math.cos(t) }); }
  for (let i = 0; i <= seg; i++) { const t = Math.PI * i / seg; s.push({ cx: TK.hs, cz: 0, nx: Math.sin(t), nz: Math.cos(t) }); }
  return s;
}
function stadiumPts(r, seg = 72) { return stadiumSamples(seg).map(p => [p.cx + p.nx * r, p.cz + p.nz * r]); }
function stadiumBand(r0, r1, y, seg = 72) {
  const S = stadiumSamples(seg), pos = [], uv = [], idx = [], nrm = [];
  let u = 0, prev = null; const rm = (r0 + r1) / 2;
  S.forEach((p, i) => {
    const mx = p.cx + p.nx * rm, mz = p.cz + p.nz * rm;
    if (prev) u += Math.hypot(mx - prev[0], mz - prev[1]); prev = [mx, mz];
    pos.push(p.cx + p.nx * r0, y, p.cz + p.nz * r0, p.cx + p.nx * r1, y, p.cz + p.nz * r1);
    uv.push(u, 0, u, r1 - r0); nrm.push(0, 1, 0, 0, 1, 0);
  });
  // 闭合：复制首个采样
  const p0 = S[0]; u += Math.hypot(S[S.length - 1].cx + S[S.length - 1].nx * rm - (p0.cx + p0.nx * rm), S[S.length - 1].cz + S[S.length - 1].nz * rm - (p0.cz + p0.nz * rm));
  pos.push(p0.cx + p0.nx * r0, y, p0.cz + p0.nz * r0, p0.cx + p0.nx * r1, y, p0.cz + p0.nz * r1); uv.push(u, 0, u, r1 - r0); nrm.push(0, 1, 0, 0, 1, 0);
  const n = pos.length / 6;
  for (let i = 0; i < n - 1; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fixWindingUp(pos, idx); g.setIndex(idx); return g;
}
function fixWindingUp(pos, idx) {
  // 找一个非退化三角形判定朝向
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const cr = (pos[b * 3] - pos[a * 3]) * (pos[c * 3 + 2] - pos[a * 3 + 2]) - (pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[c * 3] - pos[a * 3]);
    if (Math.abs(cr) < 1e-9) continue;
    if (cr > 0) for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; }
    return;
  }
}
function stadiumWall(r, y0, y1, outward, seg = 72) {
  const S = stadiumSamples(seg); S.push(S[0]);
  const pos = [], uv = [], idx = []; let u = 0, prev = null;
  S.forEach(p => {
    const x = p.cx + p.nx * r, z = p.cz + p.nz * r; if (prev) u += Math.hypot(x - prev[0], z - prev[1]); prev = [x, z];
    pos.push(x, y0, z, x, y1, z); uv.push(u, 0, u, y1 - y0);
  });
  for (let i = 0; i < S.length - 1; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const nx = g.attributes.normal.getX(0), nz = g.attributes.normal.getZ(0);
  const want = outward ? 1 : -1; // 与采样外法线同向/反向
  if ((nx * S[0].nx + nz * S[0].nz) * want < 0) { for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
/* 分道测量线半径 */
function laneMeasureR(n) { return n === 1 ? TK.R0 + 0.3 : TK.R0 + (n - 1) * TK.W + 0.2; }
function laneLength(rm) { return 2 * Math.PI * rm + 2 * CONFIG.track.straight; }
function lanePos(rm, s) {
  const S = CONFIG.track.straight, hs = TK.hs, C = Math.PI * rm, L = laneLength(rm);
  s = ((s % L) + L) % L;
  if (s < C) { const t = s / rm; return { cx: -hs, cz: 0, nx: -Math.sin(t), nz: -Math.cos(t), x: -hs - rm * Math.sin(t), z: -rm * Math.cos(t) }; }
  s -= C; if (s < S) return { cx: -hs + s, cz: 0, nx: 0, nz: 1, x: -hs + s, z: rm };
  s -= S; if (s < C) { const t = s / rm; return { cx: hs, cz: 0, nx: Math.sin(t), nz: Math.cos(t), x: hs + rm * Math.sin(t), z: rm * Math.cos(t) }; }
  s -= C; return { cx: hs - s, cz: 0, nx: 0, nz: -1, x: hs - s, z: -rm };
}
function acrossLane(n, s, w = 0.05, y = 0.004) {
  const rm = laneMeasureR(n), p = lanePos(rm, s);
  const rin = TK.R0 + (n - 1) * TK.W, rout = rin + TK.W;
  const a = [p.x + p.nx * (rin - rm + 0.03), p.z + p.nz * (rin - rm + 0.03)], b = [p.x + p.nx * (rout - rm - 0.03), p.z + p.nz * (rout - rm - 0.03)];
  return segXZ(a[0], a[1], b[0], b[1], w, y);
}

function buildTrack() {
  const { hs, R0, W, N, R8, xE, xW, lw } = TK; TRACK_OUTLINE.length = 0;
  registerPart({ id: 'track', parent: 'zone.sport', name: '田径跑道', category: '场地', basis: BASIS.MAP,
    desc: `400 m 标准半圆式田径跑道，${N} 条分道，长轴东西向（用户确认），位置与朝向按地图 pitch0 轮廓（外缘东西长 ${(2 * (hs + R8)).toFixed(1)} m，与地图 176.3 m 相符）。北直道为主直道，向东延长 ${TK.extE.toFixed(1)} m、向西延长 ${TK.extW.toFixed(1)} m（地图北侧带 x 426–771）。分道尺寸按《田径场地设施标准》。`,
    craft: '素土压实 → 级配碎石 → 沥青混凝土基层 → 塑胶面层 → 划线。' });

  // —— 面层（含两端延长段的并集外轮廓）——
  // 外轮廓 = 标准跑道外缘 ∪ 北直道延长带（延长量大于 √(R8²−R0²) 时延长带伸出弯道外缘，地图可见此“台阶”）
  const c = Math.sqrt(R8 * R8 - R0 * R0), outer = [];
  outer.push([xE, -R8], [xW, -R8]);
  let aW0;
  if (xW < -hs - c) { outer.push([xW, -R0], [-hs - c, -R0]); aW0 = Math.atan2(-R0, -c); }
  else { const zw = -Math.sqrt(R8 * R8 - (xW + hs) ** 2); outer.push([xW, zw]); aW0 = Math.atan2(zw, xW + hs); }
  if (aW0 > 0) aW0 -= 2 * Math.PI;
  const aW1 = -1.5 * Math.PI;
  for (let i = 1; i <= 60; i++) { const a = aW0 + (aW1 - aW0) * i / 60; outer.push([-hs + R8 * Math.cos(a), R8 * Math.sin(a)]); }
  let aE1, tailE;
  if (xE > hs + c) { aE1 = Math.atan2(-R0, c); tailE = [[xE, -R0]]; }
  else { const zeE = -Math.sqrt(R8 * R8 - (xE - hs) ** 2); aE1 = Math.atan2(zeE, xE - hs); tailE = []; }
  for (let i = 0; i <= 60; i++) { const a = Math.PI / 2 + (aE1 - Math.PI / 2) * i / 60; outer.push([hs + R8 * Math.cos(a), R8 * Math.sin(a)]); }
  outer.push(...tailE);
  TRACK_OUTLINE.push(...outer);
  const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)));
  const holePts = stadiumPts(R0, 48);
  shape.holes.push(new THREE.Path(holePts.map(([x, z]) => new THREE.Vector2(x, -z))));
  const sg = new THREE.ShapeGeometry(shape); sg.rotateX(-Math.PI / 2);
  registerPart({ id: 'track.surface', parent: 'track', name: '塑胶面层（含直道延长段）', category: '部件', basis: BASIS.PHOTO,
    desc: '红色塑胶跑道面层（实拍照片可见）；外轮廓按地图 pitch0（含北直道东西延长带）。', craft: MATLIB.epdm.craft,
    object: mesh(sg, M.epdm, { cast: false }) });

  // —— 标线 ——
  registerPart({ id: 'track.lines', parent: 'track', name: '跑道标线', category: '分组', basis: BASIS.STD, desc: '分道线、终点线、起跑线、接力区与道次数字，线宽 5 cm。' });
  const laneG = [];
  for (let k = 1; k <= N; k++) { const rc = k === N ? R8 - lw / 2 : R0 + k * W; laneG.push(stadiumBand(rc - lw / 2, rc + lw / 2, 0.004)); }
  for (let k = 0; k <= N; k++) {
    const z = -(k === 0 ? R0 + lw / 2 : k === N ? R8 - lw / 2 : R0 + k * W);
    laneG.push(segXZ(hs, z, xE, z, lw, 0.004), segXZ(xW, z, -hs, z, lw, 0.004));
  }
  laneG.push(segXZ(xE - lw / 2, -R0, xE - lw / 2, -R8, lw, 0.004), segXZ(xW + lw / 2, -R0, xW + lw / 2, -R8, lw, 0.004));
  registerPart({ id: 'track.lines.lane', parent: 'track.lines', name: '分道线', desc: `${N} 条分道，道宽 ${W} m（含右侧分道线），线宽 5 cm，白色。`, craft: MATLIB.paint.craft, object: mesh(merge(laneG), M.paint, { cast: false }) });

  registerPart({ id: 'track.lines.finish', parent: 'track.lines', name: '终点线', desc: '位于北直道西端，与所有径赛项目共用。', craft: MATLIB.paint.craft,
    object: mesh(merge([segXZ(-hs, -R0, -hs, -R8, 0.05, 0.005)]), M.paint, { cast: false }) });

  const starts = [];
  for (const d of [100, 110]) starts.push(segXZ(-hs + d, -R0, -hs + d, -R8, 0.05, 0.005));
  const rm1 = laneMeasureR(1);
  for (let n = 1; n <= N; n++) {
    const rm = laneMeasureR(n);
    if (n > 1) starts.push(acrossLane(n, 2 * Math.PI * (rm - rm1), 0.05, 0.005));                        // 400 m 梯形起跑线
    starts.push(acrossLane(n, Math.PI * rm + CONFIG.track.straight + Math.PI * (rm - rm1), 0.05, 0.005)); // 200 m
  }
  registerPart({ id: 'track.lines.starts', parent: 'track.lines', name: '起跑线（100/110/200/400 m）', desc: '100 m、110 m 栏起跑线位于北直道东延长段；200 m 与 400 m 为分道前伸（梯形）起跑线，前伸量按各道测量线半径计算。', craft: '按各分道计算线（第 1 道距内沿 0.30 m，其余距分道线 0.20 m）放样。', object: mesh(merge(starts), M.paint, { cast: false }) });

  const relay = [];
  for (let n = 1; n <= N; n++) {
    const rm = laneMeasureR(n), s0 = 2 * Math.PI * (rm - rm1);
    for (const leg of [100, 200, 300]) for (const d of [-20, 10]) relay.push(acrossLane(n, s0 + leg + d, 0.05, 0.006));
    for (const leg of [100, 200, 300]) { // 交接区中线小三角标记（简化为短横）
      const p = lanePos(rm, s0 + leg), rin = TK.R0 + (n - 1) * W;
      const a = [p.x + p.nx * (rin - rm + 0.05), p.z + p.nz * (rin - rm + 0.05)], b = [p.x + p.nx * (rin - rm + 0.35), p.z + p.nz * (rin - rm + 0.35)];
      relay.push(segXZ(a[0], a[1], b[0], b[1], 0.05, 0.006));
    }
  }
  registerPart({ id: 'track.lines.relay', parent: 'track.lines', name: '4×100 m 接力区', desc: '每棒 30 m 接力区（自 80 m 至 110 m），黄色标线。', craft: MATLIB.paint.craft, object: mesh(merge(relay), M.paintYellow, { cast: false }) });

  // 道次数字（贴图图集）
  const dc = cnv(1024, 128), dx = dc.getContext('2d'); dx.clearRect(0, 0, 1024, 128);
  dx.fillStyle = '#fff'; dx.font = `bold 112px ${FONT}`; dx.textAlign = 'center'; dx.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) dx.fillText(String(i + 1), i * 128 + 64, 68);
  const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = MAX_ANISO;
  const numMat = mat('paint', { map: dt, transparent: false, alphaTest: 0.5, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -5, side: THREE.DoubleSide });
  const numG = [];
  const numQuad = (cx, cz, s, d, ux, uz) => {
    const rx = -uz, rz = ux, h = s / 2, u0 = ((d - 1) % 8) / 8, u1 = u0 + 1 / 8;
    const P = [[cx - rx * h - ux * h, cz - rz * h - uz * h, u0, 0], [cx + rx * h - ux * h, cz + rz * h - uz * h, u1, 0], [cx + rx * h + ux * h, cz + rz * h + uz * h, u1, 1], [cx - rx * h + ux * h, cz - rz * h + uz * h, u0, 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(p => [p[0], 0.006, p[1]]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap(p => [p[2], p[3]]), 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]); return g;
  };
  for (let n = 1; n <= N; n++) {
    const zc = -(R0 + (n - 0.5) * W);
    numG.push(numQuad(-hs + 1.6, zc, 0.9, n, -1, 0), numQuad(-hs + 100 + 1.5, zc, 0.9, n, -1, 0));
  }
  registerPart({ id: 'track.lines.numbers', parent: 'track.lines', name: '道次数字', desc: '终点线前与 100 m 起跑线后的道次编号，面向跑进方向。', craft: '镂空模板定位喷涂。', object: mesh(merge(numG), numMat, { cast: false }) });

  // 道牙 + 排水沟盖板
  const kw = CONFIG.track.kerbWidth, kh = CONFIG.track.kerbHeight;
  const kerb = merge([stadiumBand(R0 - kw, R0, kh), stadiumWall(R0, -0.02, kh, true), stadiumWall(R0 - kw, -0.02, kh, false)]);
  registerPart({ id: 'track.kerb', parent: 'track', name: '内侧铝合金道牙', basis: BASIS.STD, desc: '沿跑道内沿设置，高 5 cm、宽 5 cm，界定第 1 道内沿并兼作计量基准。', craft: MATLIB.alu.craft, object: mesh(kerb, M.alu, { cast: false }) });
  const dw = CONFIG.track.drainWidth;
  registerPart({ id: 'track.drain', parent: 'track', name: '环形排水沟盖板（篦子）', basis: BASIS.STD, desc: '道牙内侧环形明沟，盖板开横向槽缝，收集跑道与草坪表面径流。', craft: '沟体为现浇混凝土 U 形槽（或成品树脂沟），盖板为镀锌钢格栅，搁置于角钢预埋边框。', material: ['galv', 'concrete'],
    object: mesh(stadiumBand(R0 - kw - dw, R0 - kw, 0.004), M.grate, { cast: false }) });
}


// ===== VENDOR: 11-field.js =====
let BLADE_GEO = null;
/* ============================ 足球场（人造草坪） ============================ */
function planeGeoM(w, h) { // 竖直平面（XY），UV 按米
  const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); return g;
}
function bandRect(x0, z0, x1, z1, y = 0.006) { return rectXZ(x0, z0, x1, z1, y); }

/* 竖直/倾斜四边形面片（四点按顺序），UV 按米：u 沿 p0→p1，v 沿 p0→p3 */
function quad4(p0, p1, p2, p3) {
  const V = THREE.Vector3, a = new V(...p0), b = new V(...p1), c = new V(...p2), d = new V(...p3);
  const g = new THREE.BufferGeometry(), L1 = a.distanceTo(b), L2 = a.distanceTo(d), L3 = b.distanceTo(c);
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p3], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, L1, 0, L1, L3, 0, L2], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
}
/* v7 球门（用户照片 field_north_stand.jpg + 用户确认）：白色圆钢管门框 + 落地后撑框架 + 白色大网眼球网。
 * 本地坐标：门线在 z = 0，球门向 +z 后伸；立柱在 x = ±W/2。后撑：门柱顶 → 顶部后撑横杆（水平后伸 top）→ 斜撑落地（base）→ 底部方框。 */
function buildGoalGeo({ width, height, top, base, tube: tb }) {
  const hw = width / 2, H = height, r = tb / 2, r2 = r * 0.7, y0 = 0.03;
  const fr = [tube([-hw, 0, 0], [-hw, H, 0], r, 12), tube([hw, 0, 0], [hw, H, 0], r, 12), tube([-hw - r, H, 0], [hw + r, H, 0], r, 12)];
  for (const s of [-1, 1]) {
    const x = s * hw;
    fr.push(tube([x, H, 0], [x, H, top], r2, 8),              // 顶部后撑横杆
      tube([x, H, top], [x, y0, base], r2, 8),                   // 侧面斜撑落地
      tube([x, y0, 0], [x, y0, base], r2, 8),                    // 底框侧杆
      tube([x, H * 0.45, 0], [x, y0, base * 0.55], r2 * 0.8, 6)); // 门柱—底框加劲斜撑
  }
  fr.push(tube([-hw, y0, base], [hw, y0, base], r2, 8), tube([-hw, H, top], [hw, H, top], r2 * 0.55, 6));   // 底框后杆、后部挂网横杆
  const net = [quad4([-hw, H, 0], [hw, H, 0], [hw, H, top], [-hw, H, top]),           // 顶网
    quad4([-hw, H, top], [hw, H, top], [hw, y0, base], [-hw, y0, base])];               // 后网（挂在后框上）
  for (const s of [-1, 1]) net.push(quad4([s * hw, y0, 0], [s * hw, H, 0], [s * hw, H, top], [s * hw, y0, base]));   // 侧网
  return { frame: merge(fr), net: merge(net) };
}
function buildSmallGoal() { const G = CONFIG.eightPitches.goal; return buildGoalGeo({ width: G.width, height: G.height, top: G.depth, base: G.base || G.depth * 1.25, tube: G.tube }); }

/* v7 中圈校徽（网络航拍 + 用户确认 + 用户提供校徽原图）：程序化 CanvasTexture——红色菱形底（四角略圆）托白色飞燕/书页形（内含镂空红色“S”）+ 左上四角星 + 底部“1949”。
 * 白色图形轮廓：按用户提供的校徽原图中心图形逐点描出（描形一次性离线完成，此处只存折线坐标，页面不嵌入任何图片）；不含圆形版外圈文字与云纹底。
 * 坐标为 1024 × 512 画布像素（菱形四角 = 上中、右中、下中、左中）；各环以 evenodd 填充，内环即镂空的红色 S。 */
const EMBLEM_RINGS = '804,254 683,292 630,305 626,291 618,276 607,269 589,264 588,259 617,240 687,176 689,173 645,142 608,120 569,106 544,103 540,121 530,140 516,162 488,193 461,215 438,230 417,241 381,250 333,250 290,241 238,220 238,222 281,269 322,306 348,326 382,348 426,372 426,376 399,376 355,373 316,368 287,360 272,355 252,343 248,325 245,321 238,318 231,318 225,321 221,328 220,334 236,347 269,364 311,381 346,392 391,403 424,408 448,410 494,410 514,408 514,406 483,397 437,379 436,374 476,368 511,356 527,348 540,338 549,327 550,318 584,314 631,305 631,315 626,329 620,343 602,368 591,380 576,390 549,402 532,406 532,408 553,412 581,415 609,415 706,402 705,391 708,374 716,350 723,336 744,310 777,279 803,257;647,176 647,183 641,189 631,189 620,181 584,187 564,193 544,202 527,216 524,223 522,231 525,238 532,245 549,254 580,260 579,265 562,272 528,281 507,285 507,287 527,296 542,307 549,314 549,319 524,320 475,315 441,308 395,294 395,290 448,290 497,285 497,283 480,272 471,263 466,250 469,234 477,221 491,208 508,196 532,183 565,172 603,165 635,165 642,169;475,97 473,97 469,105 461,111 461,114 469,122 471,133 473,133 478,122 485,115';
function emblemTexture() {
  const W = 1024, H = 512, c = cnv(W, H), x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  const P = [[W / 2, 16], [W - 16, H / 2], [W / 2, H - 16], [16, H / 2]];
  x.fillStyle = '#d0202a'; x.strokeStyle = '#d0202a'; x.lineJoin = 'round'; x.lineWidth = 30;
  x.beginPath(); P.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); x.stroke();
  const path = new Path2D();
  for (const ring of EMBLEM_RINGS.split(';')) { const pts = ring.split(' ').map(q => q.split(',').map(Number)); pts.forEach(([a, b], i) => i ? path.lineTo(a, b) : path.moveTo(a, b)); path.closePath(); }
  x.fillStyle = '#fbf3f1'; x.fill(path, 'evenodd');
  x.font = 'bold 34px "Noto Sans", "Arial", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('1949', 517, 455);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t;
}

function buildField() {
  const F = CONFIG.field, hl = F.length / 2, hw = F.width / 2, lw = F.lineWidth, R0 = TK.R0;
  registerPart({ id: 'field', name: '足球场（人造草坪）', parent: 'zone.sport', category: '场地', basis: BASIS.PHOTO,
    desc: `跑道内场为绿色人造草坪，深浅相间割草条纹与白色标线（实拍照片 L044）。依据（场地划分）：用户确认——以 11 人制大场中线为界横向均分为东、西 ${CONFIG.eightPitches.count} 片八人制场地，无专用标线，仅以球门体现：每片在南、北边线附近各一座 5 × 2 m 八人制球门（共 ${CONFIG.eightPitches.count * 2} 座）。地面只保留 11 人制白色标线。`,
    craft: '基层：素土 → 级配碎石 → 沥青/水稳层（含盲沟）；面层：弹性垫层 → 草毯 → 填充。' });

  // v7（网络航拍）：草坪只铺到 |x| ≤ turfHalfLen（端线外约 2.5 m），两端半圆区为红色塑胶面层
  const HL = CONFIG.events.turfHalfLen, rIn = R0 - CONFIG.track.kerbWidth - CONFIG.track.drainWidth, inner = stadiumPts(rIn, 64);
  const shapeOf = P => { const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)))); g.rotateX(-Math.PI / 2); return g; };
  const tg = shapeOf(clipPolyX(inner, -HL, HL));
  registerPart({ id: 'field.turf', parent: 'field', name: '人造草坪面层', basis: BASIS.PHOTO + ' + 网络航拍',
    desc: `深浅相间条纹（条宽约 ${F.stripeWidth} m，照片估计 3–4 m）；条纹与场地长轴垂直（网络航拍）。v7：按网络航拍，草坪铺到端线外约 ${(HL - hl).toFixed(1)} m（|x| ≤ ${HL} m），两端半圆区改为红色塑胶面层。`, craft: MATLIB.turf.craft, material: ['turf', 'infill'],
    object: mesh(tg, M.turf, { cast: false }) });
  const dG = [shapeOf(clipPolyX(inner, HL, 1e3)), shapeOf(clipPolyX(inner, -1e3, -HL))]; dG.forEach(g => g.translate(0, 0.002, 0));
  registerPart({ id: 'field.dzones', parent: 'field', name: '两端半圆区红色塑胶面层', basis: '网络航拍照片', desc: `网络航拍（aerial_field_emblem）可见跑道两端半圆区（草坪端线外侧）为与跑道同色的红色塑胶面层，东半圆区内有一块绿色扇形投掷落地区。`, craft: MATLIB.epdm.craft, material: ['epdm'],
    object: mesh(merge(dG), M.epdm, { cast: false }) });

  // 近景草丝（InstancedMesh）
  {
    const blades = 56, pos = [], col = [], idx = [];
    for (let i = 0; i < blades; i++) {
      const x = rr(-0.25, 0.25), z = rr(-0.25, 0.25), h = rr(0.035, 0.06), a = rr(0, Math.PI), w = 0.006, lean = rr(-0.015, 0.015), lz = rr(-0.015, 0.015);
      const cx = Math.cos(a) * w, cz = Math.sin(a) * w, b = i * 3;
      pos.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + lean, h, z + lz);
      const g0 = rr(0.55, 0.75); col.push(g0 * 0.55, g0 * 0.75, g0 * 0.4, g0 * 0.55, g0 * 0.75, g0 * 0.4, 1, 1, 1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 1); // 双面（两面法线都朝上，避免背面发黑）
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // 朝上法线，避免背光发黑
    const mats = [], cols = [];
    const EP = CONFIG.eightPitches, pw8 = F.length / EP.count, areas = [];
    for (let i = 0; i < EP.count; i++) { const c = -F.length / 2 + pw8 * (i + 0.5); areas.push([c - 7, -7, c + 7, 7], [c - 6, 28, c + 6, 33.3], [c - 6, -33.3, c + 6, -28]); }
    const c1 = new THREE.Color(0x4d8d3c), c2 = new THREE.Color(0x63a24c);
    for (const [x0, z0, x1, z1] of areas) for (let x = x0 + 0.25; x < x1; x += 0.5) for (let z = z0 + 0.25; z < z1; z += 0.5) {
      mats.push(TRS(x, 0, z, Math.floor(rand() * 4) * Math.PI / 2, [1, rr(0.85, 1.2), 1]));
      cols.push(Math.floor((x + hl) / F.stripeWidth) % 2 ? c2 : c1);
    }
    BLADE_GEO = g;
    const im = instanced(g, M.turfBlade, mats, { cast: false, colors: cols });
    im.name = 'grassBlades';
    registerPart({ id: 'field.blades', parent: 'field', name: '近景草丝（中圈/球门区）', basis: BASIS.STD,
      desc: '在两片八人制场地的中圈及两端球门区以实例化草叶表现草丝绒感；相机远离时自动隐藏以保证性能。', craft: MATLIB.turf.craft, object: im });
  }

  // 11 人制白色标线（唯一一套地面标线；八人制场地无专用标线，用户确认）
  const EP = CONFIG.eightPitches, L = [];
  L.push(bandRect(-hl, -hw, hl, -hw + lw), bandRect(-hl, hw - lw, hl, hw), bandRect(-hl, -hw, -hl + lw, hw), bandRect(hl - lw, -hw, hl, hw));
  {
    L.push(bandRect(-lw / 2, -hw, lw / 2, hw));
    L.push(arcBand(0, 0, F.centerCircle - lw, F.centerCircle, 0, Math.PI * 2, 0.006, 120), disc(0, 0, 0.11, 0.0065));
    const [pw, pd] = F.penaltyArea, [gw, gd] = F.goalArea;
    for (const s of [-1, 1]) {
      const gl = s * hl, X = v => s * v, xa = hl - pd, xg = hl - gd;
      L.push(bandRect(Math.min(X(xa), X(xa + lw)), -pw / 2, Math.max(X(xa), X(xa + lw)), pw / 2));
      L.push(bandRect(Math.min(X(xa), gl), -pw / 2, Math.max(X(xa), gl), -pw / 2 + lw), bandRect(Math.min(X(xa), gl), pw / 2 - lw, Math.max(X(xa), gl), pw / 2));
      L.push(bandRect(Math.min(X(xg), X(xg + lw)), -gw / 2, Math.max(X(xg), X(xg + lw)), gw / 2));
      L.push(bandRect(Math.min(X(xg), gl), -gw / 2, Math.max(X(xg), gl), -gw / 2 + lw), bandRect(Math.min(X(xg), gl), gw / 2 - lw, Math.max(X(xg), gl), gw / 2));
      L.push(disc(X(hl - F.penaltySpot), 0, 0.11, 0.0065));
      const ha = Math.acos((pd - F.penaltySpot) / F.centerCircle), ac = s > 0 ? Math.PI : 0;
      L.push(arcBand(X(hl - F.penaltySpot), 0, F.centerCircle - lw, F.centerCircle, ac - ha, ac + ha, 0.006, 40));
    }
    for (const [cx, cz, a0] of [[-hl, -hw, 0], [hl, -hw, Math.PI / 2], [hl, hw, Math.PI], [-hl, hw, Math.PI * 1.5]])
      L.push(arcBand(cx, cz, F.cornerArc - lw, F.cornerArc, a0, a0 + Math.PI / 2, 0.006, 12));
  }
  registerPart({ id: 'field.lines', parent: 'field', name: '11 人制标线（白）', basis: BASIS.STD,
    desc: `105 × 68 m；中圈半径 9.15 m，罚球区 16.5 m，球门区 5.5 m，罚球点 11 m，角球弧 1 m，线宽 ${lw * 100} cm。照片（L044）可见白色标线，具体尺寸按规范推定。场上唯一一套地面标线：八人制场地无专用标线（用户确认），原黄色小场标线已删除。`, craft: MATLIB.turfLine.craft,
    object: mesh(merge(L), M.turfLine, { cast: false }) });

  const centers = [], pW = F.length / EP.count;
  for (let i = 0; i < EP.count; i++) centers.push(-hl + pW * (i + 0.5));
  if (!M.netBig) M.netBig = mat('net', { map: retile(TEX.net, 0.42), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8, color: 0xffffff });
  const goalStyle = '白色圆钢管门框（喷塑）+ 落地后撑框架（门柱顶向后水平伸出的顶部后撑横杆、两侧斜撑落地、底部方框）+ 白色大网眼球网，网挂在后框上（用户照片 field_north_stand.jpg + 用户确认）';
  // v7：11 人制标准球门（东、西端线中点各 1 座）
  const BG = CONFIG.bigGoal, bg = buildGoalGeo(BG);
  registerPart({ id: 'field.goals11', parent: 'field', name: '11 人制标准球门（2 座）', category: '分组', basis: '用户照片 + 用户确认',
    desc: `依据：用户照片（field_north_stand.jpg）+ 用户确认。大场东、西端线中点各一座 ${BG.width} × ${BG.height} m 标准球门，门口朝场内；${goalStyle}。顶部后撑横杆向后伸约 ${BG.top} m，侧面斜撑落地点距门线约 ${BG.base} m；管径约 ${BG.tube * 1000} mm（推定）。`, craft: MATLIB.steelWhite.craft });
  for (const [s, nm] of [[-1, '西'], [1, '东']]) {
    const g = new THREE.Group(); g.position.set(s * hl, 0, 0); g.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    const gid = `field.goals11.${s > 0 ? 'e' : 'w'}`;
    registerPart({ id: gid, parent: 'field.goals11', name: `${nm}端球门`, category: '分组', object: g });
    registerPart({ id: gid + '.frame', parent: gid, name: '门框与落地后撑框', desc: '前立柱 + 横梁 + 顶部后撑横杆 + 侧面斜撑 + 底部方框，白色圆钢管。', craft: MATLIB.steelWhite.craft, object: mesh(bg.frame, M.steelWhite) });
    registerPart({ id: gid + '.net', parent: gid, name: '球网', desc: '白色 PE 大网眼球网，覆盖顶、后、两侧，挂在后框上。', craft: MATLIB.net.craft, object: mesh(bg.net, M.netBig, { cast: true, receive: false }) });
  }
  // 八人制球门：每片在南、北边线附近（该片东西向中点）各 1 座，门口朝场内
  registerPart({ id: 'field.goals', parent: 'field', name: `八人制球门（${EP.count * 2} 座）`, category: '分组', basis: '用户确认 + 用户照片',
    desc: `依据：用户确认。以 11 人制大场中线为界分为东、西 ${EP.count} 片八人制场地（无专用标线，仅以球门体现）；每片在南、北边线附近（该片东西向中点）各一座 ${EP.goal.width} × ${EP.goal.height} m 八人制球门，南北相对、门口朝场内，共 ${EP.count * 2} 座。v7：样式改为与 11 人制门相同——${goalStyle}；尺寸不变。`, craft: MATLIB.steelWhite.craft });
  const sg = buildSmallGoal();
  const names = EP.count === 2 ? ['西片', '东片'] : centers.map((_, i) => `第 ${i + 1} 片`);
  centers.forEach((c, i) => {
    const pid = `field.goals.p${i}`;
    registerPart({ id: pid, parent: 'field.goals', name: `${names[i]}球门`, category: '分组' });
    for (const [s, nm] of [[-1, '北'], [1, '南']]) {
      const g = new THREE.Group(); g.position.set(c, 0, s * (hw - EP.goalInset)); g.rotation.y = s > 0 ? 0 : Math.PI;
      const gid = `${pid}.${s > 0 ? 's' : 'n'}`;
      registerPart({ id: gid, parent: pid, name: `${names[i]}${nm}球门`, category: '分组', object: g });
      registerPart({ id: gid + '.frame', parent: gid, name: '门框与落地后撑框', desc: '前立柱 + 横梁 + 顶部后撑横杆 + 侧面斜撑 + 底部方框，白色圆钢管。', craft: MATLIB.steelWhite.craft, object: mesh(sg.frame, M.steelWhite) });
      registerPart({ id: gid + '.net', parent: gid, name: '球网', desc: '白色 PE 大网眼球网，覆盖顶、后、两侧。', craft: MATLIB.net.craft, object: mesh(sg.net, M.netBig, { cast: true, receive: false }) });
    }
  });

  // v7：中圈校徽（彩色人造草拼图，贴地略高于草坪 1 cm）
  const EM = CONFIG.emblem, eg = new THREE.PlaneGeometry(EM.dx, EM.dz); eg.rotateX(-Math.PI / 2); if (EM.faceNorth) eg.rotateY(Math.PI); eg.translate(0, 0.01, 0);
  const emMat = mat('turf', { map: emblemTexture(), alphaTest: 0.5, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  registerPart({ id: 'field.emblem', parent: 'field', name: '中圈校徽', basis: '网络航拍照片 + 用户确认 + 用户提供校徽原图',
    desc: `依据：网络航拍照片（aerial_field_emblem）+ 用户确认 + 用户提供校徽原图（中心图形）。中圈正中一块彩色人造草拼图校徽：红色菱形底（东西向对角线约 ${EM.dx} m、南北向约 ${EM.dz} m，约占中圈直径的 55 %，一角指向场地长轴），托白色飞燕/书页形，内含红色“S”，左上一颗四角星，底部白色“1949”；不带圆形版外圈文字与云纹底。图案朝向：从北侧主楼看去为正（${EM.faceNorth ? '当前设置' : '当前设置为从南侧看为正'}，CONFIG.emblem.faceNorth 可切换）。中线、中点在校徽处被覆盖（与航拍一致）。图形为程序化绘制（按原图描形的折线），页面不嵌入图片。`,
    craft: '与草坪同规格的红、白色人造草按图案裁切拼接，背面接缝带 + 胶粘，再统一填充石英砂与橡胶颗粒。', material: ['turf'], object: mesh(eg, emMat, { cast: false }) });
}


// ===== VENDOR: 12-events.js =====
/* ============================ 半圆区田赛设施（按规范推定） ============================ */
function buildEvents() {
  const E = CONFIG.events;
  registerPart({ id: 'events', name: '田赛设施（半圆区）', parent: 'zone.sport', category: '场地', basis: BASIS.STD,
    desc: '位于跑道两端半圆区（红色塑胶面层）。v7：网络航拍（aerial_field_emblem）可见东半圆区有一块绿色扇形投掷落地区（扇尖在南、向北张开），据此把铅球投掷区移到东半圆区；跳远/三级跳与跳高相应移到西半圆区（航拍未拍到西半圆区，位置推定）。其余形式按《田径场地设施标准》常规推定。', craft: '在草坪基层施工时预留沙坑、投掷圈基础，面层分区施工。' });

  // —— 跳远/三级跳 ——
  const lj = E.longJump, hw = 0.61;
  registerPart({ id: 'events.lj', parent: 'events', name: '跳远/三级跳', category: '分组', desc: '西半圆区：助跑道 + 起跳板 + 沙坑（v7 由东半圆区移来，让出航拍所见的东侧投掷区；位置推定）。' });
  registerPart({ id: 'events.lj.runway', parent: 'events.lj', name: '助跑道', desc: `宽 1.22 m，长约 ${lj.pit[0] - lj.zStart} m，红色塑胶。`, craft: MATLIB.epdm.craft,
    object: mesh(B(lj.x - hw, lj.x + hw, 0, 0.015, lj.zStart, lj.pit[0]), M.epdmOverlay, { cast: false }) });
  registerPart({ id: 'events.lj.board', parent: 'events.lj', name: '起跳板', desc: `跳远起跳板距沙坑 ${lj.pit[0] - lj.board} m，三级跳起跳板距沙坑 ${lj.pit[0] - lj.tripleBoard} m；板宽 1.22 m、长 0.20 m，白色。`, craft: '预埋起跳板槽盒，板面与助跑道齐平。',
    material: ['paint'], object: mesh(merge([B(lj.x - hw, lj.x + hw, 0, 0.018, lj.board - 0.2, lj.board), B(lj.x - hw, lj.x + hw, 0, 0.018, lj.tripleBoard - 0.2, lj.tripleBoard)]), M.paint, { cast: false }) });
  const pw = lj.pitWidth / 2, [p0, p1] = lj.pit;
  registerPart({ id: 'events.lj.pit', parent: 'events.lj', name: '沙坑', desc: `长 ${p1 - p0} m × 宽 ${lj.pitWidth} m，沙面与助跑道平齐，四周混凝土护边。`, craft: MATLIB.sand.craft, material: ['sand', 'concrete'],
    object: (() => { const g = new THREE.Group();
      g.add(mesh(B(lj.x - pw, lj.x + pw, -0.3, 0.012, p0, p1), M.sand, { cast: false }));
      g.add(mesh(merge([B(lj.x - pw - 0.12, lj.x - pw, -0.3, 0.03, p0 - 0.12, p1 + 0.12), B(lj.x + pw, lj.x + pw + 0.12, -0.3, 0.03, p0 - 0.12, p1 + 0.12),
        B(lj.x - pw, lj.x + pw, -0.3, 0.03, p0 - 0.12, p0), B(lj.x - pw, lj.x + pw, -0.3, 0.03, p1, p1 + 0.12)]), M.concrete)); return g; })() });

  // —— 铅球 ——
  const sp = E.shotPut, [sx, sz] = sp.center, R = 1.0675, half = 34.92 / 2 * Math.PI / 180;
  registerPart({ id: 'events.shot', parent: 'events', name: '铅球投掷区', category: '分组', basis: '网络航拍照片', desc: '东半圆区（网络航拍）：投掷圈 + 抵趾板 + 34.92° 绿色人造草扇形落地区，扇尖在南、向北张开；圈与扇面尺寸按规范推定。' });
  registerPart({ id: 'events.shot.circle', parent: 'events.shot', name: '投掷圈', desc: '内径 2.135 m 混凝土圈面，比周边低约 2 cm，圈沿为白色钢圈。', craft: '现浇 C25 混凝土圈面，表面拉毛防滑；钢圈预埋并喷白漆。', material: ['concrete', 'steelWhite', 'epdm'],
    object: (() => { const g = new THREE.Group();
      g.add(mesh(B(sx - 2, sx + 2, 0, 0.012, sz - 2, sz + 2), M.epdmOverlay, { cast: false }));
      g.add(mesh(cyl(R, R, 0.016, sx, 0, sz, 48), M.concrete, { cast: false }));
      g.add(mesh(arcSolid(sx, sz, R, R + 0.02, 0, Math.PI * 2, 0, 0.025, 64), M.steelWhite, { cast: false })); return g; })() });
  const ha = Math.asin(0.605 / R);
  registerPart({ id: 'events.shot.toe', parent: 'events.shot', name: '抵趾板', desc: '弧形抵趾板，内沿与圈内沿重合，长 1.21 m（弦长）、宽 0.112 m、高 0.10 m，白色。', craft: '螺栓固定于投掷圈前沿，可拆卸。', material: ['steelWhite'],
    object: mesh(arcSolid(sx, sz, R, R + 0.112, sp.dir - ha, sp.dir + ha, 0, 0.1, 16), M.steelWhite) });
  const SL = [];
  for (const a of [sp.dir - half, sp.dir + half]) SL.push(segXZ(sx + Math.cos(a) * (R + 0.03), sz + Math.sin(a) * (R + 0.03), sx + Math.cos(a) * sp.radius, sz + Math.sin(a) * sp.radius, 0.05, 0.008));
  for (let d = 6; d <= sp.radius - 1; d += 2) SL.push(arcBand(sx, sz, d - 0.02, d + 0.02, sp.dir - half, sp.dir + half, 0.008, 24));
  if (sp.turf) registerPart({ id: 'events.shot.turf', parent: 'events.shot', name: '扇形落地区（绿色人造草）', basis: '网络航拍照片', desc: `网络航拍可见东半圆区红色塑胶面上一块绿色扇形落地区（扇尖在南）；夹角 34.92°，半径约 ${sp.radius} m（照航拍比例估计）。`, craft: MATLIB.turf.craft, material: ['turf'],
    object: mesh(arcSolid(sx, sz, R + 0.4, sp.radius, sp.dir - half, sp.dir + half, 0, 0.006, 24), M.turf, { cast: false }) });
  registerPart({ id: 'events.shot.sector', parent: 'events.shot', name: '扇形落地区标线', desc: `落地区夹角 34.92°，扇形线宽 5 cm，示意半径 ${sp.radius} m，每 2 m 设距离弧线。`, craft: MATLIB.turfLine.craft, material: ['turfLine'],
    object: mesh(merge(SL), M.turfLine, { cast: false }) });

  // —— 跳高 ——
  const hj = E.highJump, [bx, bz] = hj.bar;
  registerPart({ id: 'events.hj', parent: 'events', name: '跳高', category: '分组', desc: '西半圆区西北部：半圆形助跑扇面 + 海绵垫 + 跳高架（v7 为避让跳远助跑道略向西移；按规范推定）。' });
  registerPart({ id: 'events.hj.fan', parent: 'events.hj', name: '助跑扇面', desc: `半径 ${hj.fanRadius} m 红色塑胶扇面。`, craft: MATLIB.epdm.craft,
    object: mesh(arcSolid(bx, bz, 0, hj.fanRadius, -Math.PI / 2, Math.PI / 2, 0, 0.015, 48), M.epdmOverlay, { cast: false }) });
  registerPart({ id: 'events.hj.mat', parent: 'events.hj', name: '跳高海绵垫', desc: '约 5 × 3 × 0.7 m，PVC 防滑包面。', craft: MATLIB.foam.craft,
    object: mesh(B(bx - 3.1, bx - 0.1, 0, 0.7, bz - 2.5, bz + 2.5), M.foam) });
  const st = [];
  for (const s of [-1, 1]) { st.push(cyl(0.025, 0.025, 2.5, bx, 0, bz + s * 2.1, 10), B(bx - 0.3, bx + 0.3, 0, 0.03, bz + s * 2.1 - 0.3, bz + s * 2.1 + 0.3)); }
  registerPart({ id: 'events.hj.stand', parent: 'events.hj', name: '跳高架与横杆', desc: '铝合金立柱，横杆长 4.0 m（示意高度 1.4 m）。', craft: '可移动底座，赛时摆放。', material: ['alu', 'pvc'],
    object: (() => { const g = new THREE.Group(); g.add(mesh(merge(st), M.alu)); const bar = mesh(tube([bx, 1.4, bz - 2.0], [bx, 1.4, bz + 2.0], 0.015), M.pvc); g.add(bar); return g; })() });
}


// ===== VENDOR: 13-ground.js =====
/* ============================ 地面、道路、广场、围墙、主校门 ============================ */
const PATHS = [];        // 世界坐标折线（校内道路）
const PLAZAS = [];       // {poly} 或 {c,r}
const NO_TREE = [];      // 额外禁植区 {c:[x,z], r}
function offsetPolyline(pl, d) {
  return pl.map((p, i) => {
    const a = pl[Math.max(0, i - 1)], b = pl[Math.min(pl.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [p[0] - dz / l * d, p[1] + dx / l * d];
  });
}
function resamplePolyline(pl, n) {
  const seg = [], tot = []; let L = 0;
  for (let i = 0; i < pl.length - 1; i++) { const l = Math.hypot(pl[i + 1][0] - pl[i][0], pl[i + 1][1] - pl[i][1]); seg.push(l); L += l; }
  const out = [];
  for (let k = 0; k <= n; k++) { let s = L * k / n, i = 0; while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; } const t = Math.min(1, s / seg[i]); out.push([pl[i][0] + (pl[i + 1][0] - pl[i][0]) * t, pl[i][1] + (pl[i + 1][1] - pl[i][1]) * t]); }
  return out;
}
function buildGround() {
  const BND = cleanPoly(WP('boundary'));
  // —— 外部地面 ——
  const gg = new THREE.PlaneGeometry(2600, 2600, 60, 60); gg.rotateX(-Math.PI / 2); gg.translate(-30, -0.08, -170);
  const cols = [], p = gg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const n = 0.84 + 0.07 * Math.sin(x * 0.013 + 1.3) * Math.cos(z * 0.011) + 0.04 * Math.sin(x * 0.05 + z * 0.03); cols.push(n, n, n); }
  gg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  let outerMat = mat('residential', { map: TEX.cityGround, roughness: 1, vertexColors: true });   // v12：校外改为街区硬地色调（示意），不再是纯绿地
  if (CONFIG.westLow) {   // v8：校外大地面在西侧低区范围内丢弃片元，露出下沉的柏油面（该平面整体在 −0.08 m，会遮住 −0.27 m 的低区）
    const Z = westZone();
    outerMat.onBeforeCompile = sh => {
      sh.uniforms.zonePts = { value: Z.map(([x, z]) => new THREE.Vector2(x, z)) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(position, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vWXZ; uniform vec2 zonePts[${Z.length}];
        bool inZone(vec2 p) { bool c = false; for (int i = 0, j = ${Z.length - 1}; i < ${Z.length}; j = i++) { vec2 a = zonePts[i], b = zonePts[j];
          if (((a.y > p.y) != (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) c = !c; } return c; }`)
        .replace('void main() {', 'void main() {\n  if (inZone(vWXZ)) discard;');
    };
    outerMat.customProgramCacheKey = () => 'outerGroundZone';
  }
  const outer = mesh(gg, outerMat, { cast: false });
  reg('ground.outer', 'zone.city', '校外地面', outer, { basis: BASIS.STD, desc: '校园外部地面（示意：简化为街区硬地与零星绿地色块）。', craft: '—', material: ['residential'] });

  // —— 校园草坪（围墙内）——
  const lawnG = polyFlat(BND, -0.03, CONFIG.westLow ? [westZone()] : []), lc = [], lp = lawnG.attributes.position;   // v8：西侧低区挖洞
  for (let i = 0; i < lp.count; i++) lc.push(1, 1, 1);
  lawnG.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  reg('ground.lawn', 'zone.ground', '校园草坪', mesh(lawnG, M.grass, { cast: false }), { basis: BASIS.STD, desc: '围墙内未铺装区域为草坪（推定）。', craft: MATLIB.grass.craft, material: ['grass'] });

  // —— 道路 path*（5 m 沥青混凝土路面，v6 用户确认：路基本都是黑色柏油）——
  const w = CONFIG.pathWidth, roadG = [], kerbG = [];
  for (const k of Object.keys(MAP.polys).filter(k => /^path\d+$/.test(k))) {
    let pl = MAP.polys[k];
    // v11：车棚 G 南移后，通往 G 的 path17 末端截到 G 新南端（原本即止于 G 南缘），避免道路伸进车棚
    if (k === 'path17' && G_SHIFT.dz > 0) { const zG = polyBBox(WP(CONFIG.canopies.G.poly)).z1; pl = pl.map(([x, z]) => [x, Math.max(z, zG)]); }
    PATHS.push(pl);
    if (CONFIG.westLow && k === 'path1') continue;   // v8：path1 进入西侧低区，单独按高程生成（buildWestLow）
    roadG.push(ribbon(pl, w, 0.02));
    for (const s of [-1, 1]) { const op = offsetPolyline(pl, s * (w / 2 + 0.06)); for (let i = 0; i < op.length - 1; i++) { const a = op[i], b = op[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2) continue; const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; kerbG.push(edgeBox(a, b, n, -0.07, 0.07, -0.05, 0.13, -0.6)); } }
  }
  // 建筑四周散水/铺装、跑道外环、各场地外沿
  const apron = [];
  const inLow = P => CONFIG.westLow && (() => { const [cx, cz] = polyCentroid(P), Z = westZone(); return pointInPoly(cx, cz, Z) || WEST_LOW_BLD.some(k => { const [bx, bz] = polyCentroid(WP(CONFIG.buildings[k].poly)); return Math.hypot(cx - bx, cz - bz) < 3; }); })();
  for (const f of FOOTPRINTS) if (!inLow(f.poly) && !f.noApron) apron.push(polyFlat(offsetPoly(f.poly, 2.4), 0.0));
  apron.push(polyFlat(offsetPoly(TRACK_OUTLINE, 3.0), -0.012));
  for (const r of SITE_RECTS) if (!inLow(r.P) && !r.raised) apron.push(polyFlat(offsetPoly(r.P, 1.5), 0.0));
  reg('ground.paths', 'zone.ground', '校内道路（地图 path0–23）', grp(mesh(merge(roadG), M.roadAsphalt, { cast: false }), mesh(merge(kerbG), M.kerb, { cast: false })),
    { basis: BASIS.MAP + ' + 用户确认', desc: `走向：校园地图 path0–path23 共 ${PATHS.length} 条道路折线；面层：用户确认“路的部分基本都是黑色柏油”——统一做成 ${w} m 宽深灰黑色沥青混凝土路面（细颗粒纹理、局部修补/磨损色差，不加标线），两侧浅灰花岗岩路缘石。园林小径（明心亭青砖/碎石路、红门长廊步道、爱因斯坦门小路）与主楼前绿色塑胶场地不在此列。`, craft: MATLIB.roadAsphalt.craft, material: ['roadAsphalt', 'kerb'] });
  reg('ground.apron', 'zone.ground', '建筑散水与周边铺装', mesh(merge(apron), M.paver, { cast: false }), { basis: BASIS.STD, desc: '建筑四周 2.4 m、跑道外 3 m、场地外 1.5 m 铺装（推定）。', craft: MATLIB.paver.craft, material: ['paver'] });

  // —— 广场（花岗岩）——
  const pz = [];
  const mainP = WP('主教学楼'), mb = polyBBox(mainP);
  // 主楼前（南门口 → 跑道北缘）整片绿色塑胶场地（用户确认）：东西取主楼外包 + 地图 x 458–720，南北从楼前到跑道北缘外铺装
  const FR = CONFIG.frontRubber, frA = MW(FR.mx[0], FR.my[1]), frB = MW(FR.mx[1], FR.my[1]);
  const front = [[Math.min(mb.x0, frA[0]), mb.z1 - 6], [Math.max(mb.x1, frB[0]), mb.z1 - 6], [Math.max(mb.x1, frB[0]), -48.5], [Math.min(mb.x0, frA[0]), -48.5]];
  PLAZAS.push({ poly: front });
  if (!M.rubberGreen) M.rubberGreen = mat('epdm', { map: TEX.epdmGreen, normalMap: TEX.epdmN, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.88 });
  reg('ground.frontRubber', 'zone.ground', '主楼前绿色塑胶场地', mesh(polyFlat(front, 0.012), M.rubberGreen, { cast: false }), { basis: BASIS.USER,
    desc: `用户确认：主教学楼南侧门口到操场跑道北缘之间整片地面为绿色塑胶场地（地图约 x ${FR.mx[0]}–${FR.mx[1]}、y ${FR.my[0]}–${FR.my[1]}；世界范围约 x ${front[0][0].toFixed(0)}…${front[1][0].toFixed(0)} m、z ${front[0][1].toFixed(0)}…${front[2][1].toFixed(0)} m），含升旗台周边、羽毛球场 M、篮球场 J 所在区域（两场地自身亦为绿色塑胶 + 白线）。`, craft: MATLIB.epdm.craft, material: ['epdm'] });
  const xz = MAP.markers['学子广场'];
  pz.push(disc(xz[0], xz[1], 15, 0.03)); PLAZAS.push({ c: xz, r: 15 });
  // 雕塑轴线（车向忱 → 雷锋）与环路内广场
  const c1 = MAP.markers['车向忱雕像'], c2 = MAP.markers['雷锋雕像'];
  pz.push(segXZ(c1[0], c1[1], c2[0], c2[1], 7, 0.03), disc(c1[0], c1[1], 9, 0.032), disc(c2[0], c2[1], 9, 0.032));
  PLAZAS.push({ seg: [c1, c2], w: 9 }, { c: c1, r: 10 }, { c: c2, r: 10 });
  for (const k of ['青春时代', '爱因斯坦门', '老校门']) { const m = MAP.markers[k], r = k === '老校门' && CONFIG.westLow ? 4.5 : 7; pz.push(disc(m[0], m[1], r, 0.03)); PLAZAS.push({ c: m, r: r + 1 }); }   // v8：老校门铺装缩小，避开西侧低区
  // 正门入口铺装（门内沥青入口段 + 门外沿街前场花岗岩铺地）在 buildMainGate 中生成
  reg('ground.plaza', 'zone.ground', '广场铺装', mesh(merge(pz), M.granite, { cast: false }), { basis: BASIS.MAP, desc: '学子广场、雕塑轴线与各雕塑周边：花岗岩大板铺装（位置据地图标注，范围推定）。', craft: MATLIB.granite.craft, material: ['granite'] });

  // —— 围墙（boundary）——
  const GF = gateFrame(BND);
  const pts = [...BND, BND[0]], wallG = [], pierM = [], barM = [], railG = [], solidG = [], capG = [], ventG = [], solidPierM = [];
  const SW = CONFIG.southWall; let solidLen = 0;
  const CWS = cornerWallSkips();   // v9：西南角圆角墙替代的 boundary 段（单独在 buildCornerWall 中生成）
  for (let i = 0; i < pts.length - 1; i++) {
    if (CWS && CWS.skip.has(i)) continue;
    const A = pts[i], Bp = pts[i + 1], len = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]);
    // 正门临街段开口：门卫室北缘 → 题字墙南端之间由正门构筑物替代
    const segs = [];
    if (i === GF.seg) { const ta = (GF.gz + GF.open[0] - A[1]) / (Bp[1] - A[1]), tb = (GF.gz + GF.open[1] - A[1]) / (Bp[1] - A[1]); const t0 = Math.min(ta, tb), t1 = Math.max(ta, tb); segs.push([0, t0], [t1, 1]); } else if (CWS && i === CWS.trim.i) segs.push([CWS.trim.t0, CWS.trim.t1]); else segs.push([0, 1]);
    for (const [t0, t1] of cutWallOpenings(segs, A, Bp)) {
      const ax = A[0] + (Bp[0] - A[0]) * t0, az = A[1] + (Bp[1] - A[1]) * t0, bx = A[0] + (Bp[0] - A[0]) * t1, bz = A[1] + (Bp[1] - A[1]) * t1, L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
      if (L < 0.5) continue;
      // v7（用户确认）：校园南侧与校外建筑、道路接壤的边界（含看台背后、临崇山中路段）为实体围墙：米黄抹灰墙身 + 浅灰压顶 + 勒脚 + 少量通风孔
      if (SW && (A[1] + Bp[1]) / 2 > SW.zMin && i !== GF.seg) {
        const H = SW.height, T = SW.thick / 2, place = g => { g.rotateY(-ang); g.translate((ax + bx) / 2, 0, (az + bz) / 2); return g; };
        solidG.push(place(B(-L / 2, L / 2, 0.45, H, -T, T)));
        wallG.push(place(RB(-L / 2 - 0.05, L / 2 + 0.05, 0, 0.45, -T - 0.04, T + 0.04, 0.02, 1)));
        capG.push(place(RB(-L / 2 - 0.08, L / 2 + 0.08, H, H + 0.12, -T - 0.06, T + 0.06, 0.02, 1)), place(B(-L / 2, L / 2, H - 0.62, H - 0.56, -T - 0.025, T + 0.025)));
        const np = Math.max(1, Math.round(L / SW.pier));
        for (let k = 0; k <= np; k++) { const t = -L / 2 + L * k / np, px = ax + (bx - ax) * k / np, pz = az + (bz - az) * k / np; if (!(CWS && Math.hypot(px - CWS.pt[0], pz - CWS.pt[1]) < 1.0)) solidPierM.push(TRS(px, 0, pz, -ang));
          if (k < np && k % 3 === 1) ventG.push(place(B(t + L / np / 2 - 0.3, t + L / np / 2 + 0.3, 1.0, 1.25, -T - 0.012, T + 0.012))); }
        solidLen += L; continue;
      }
      const g = RB(-L / 2 - 0.15, L / 2 + 0.15, 0, 0.6, -0.15, 0.15, 0.03, 1); g.rotateY(-ang); g.translate((ax + bx) / 2, 0, (az + bz) / 2); wallG.push(g);
      const np = Math.max(1, Math.ceil(L / 3.6));
      for (let k = 0; k <= np; k++) { const s = k / np; pierM.push(TRS(ax + (bx - ax) * s, 0, az + (bz - az) * s, -ang)); }
      barM.push(wallQuad([ax, az], [bx, bz], 0.6, 2.15, [-(bz - az) / L, (bx - ax) / L], 0));
      for (const y of [0.7, 2.05]) railG.push(tube([ax, y, az], [bx, y, bz], 0.025, 6));
    }
  }
  const pierG = merge([RB(-0.23, 0.23, 0, 2.3, -0.23, 0.23, 0.03, 1), RB(-0.28, 0.28, 2.3, 2.42, -0.28, 0.28, 0.03, 1)]);
  const bars = mesh(merge(barM), M.ironBars, { cast: false }); bars.userData.noAO = true;
  reg('ground.wall', 'zone.ground', '校园围墙（地图 boundary）', grp(mesh(merge(wallG), M.masonry), instanced(pierG, M.masonry, pierM), bars, mesh(merge(railG), M.ironRail, { cast: false })),
    { basis: BASIS.MAP, desc: '严格沿地图 boundary 多边形：0.6 m 砖砌矮墙 + 砖柱（间距 3.6 m）+ 铁艺栏杆，总高约 2.4 m（形式推定）；西侧黄河南大街正门段（门卫室—入口—题字墙，约 41 m）由正门构筑物替代；v11：东边界艺术楼与 H 之间（path7 东端）开约 5.9 m 门洞，装双开铁艺门（见“东侧小区出入口”）。v7：南侧与校外建筑、道路接壤的各段改为实体围墙（见“南侧实体围墙”，用户确认），此处只剩西侧临黄河南大街段与北部各段为铁艺栏杆。', craft: MATLIB.ironRail.craft, material: ['masonry', 'ironRail'] });
  if (solidG.length) {
    const sp = merge([RB(-0.3, 0.3, 0, SW.height + 0.05, -0.3, 0.3, 0.03, 1), RB(-0.35, 0.35, SW.height + 0.05, SW.height + 0.2, -0.35, 0.35, 0.03, 1)]);
    reg('ground.wallSouth', 'zone.ground', '南侧实体围墙', grp(mesh(merge(solidG), M.coatingWarm), mesh(merge(capG), M.grayStone), instanced(sp, M.coatingWarm, solidPierM), mesh(merge(ventG), M.aluDark, { cast: false })),
      { basis: BASIS.USER, desc: `用户确认：校园南侧与校外建筑、道路接壤的边界（地图 boundary 中点 z > ${SW.zMin} m 的各段：临崇山中路的南边界、看台背后段、操场西侧与东侧和校外建筑相邻段，共约 ${solidLen.toFixed(0)} m）大部分为实体墙，而非通透铁艺栏杆。做法：0.45 m 砖砌勒脚 + 米黄色抹灰墙身，总高约 ${SW.height} m，浅灰石材压顶与腰线，约 ${SW.pier} m 一个壁柱，每隔几跨一处小通风孔（形式推定）。西侧黄河南大街段（正门两侧）保持铁艺栏杆现状。`, craft: '条形基础 → 砖砌勒脚 → 加气块/砖砌墙身（设构造柱、壁柱）→ 水泥砂浆抹灰 → 外墙涂料；石材压顶。', material: ['coating', 'stone', 'masonry'] });
  }
  buildMainGate(GF);
}
/* v11：东边界门洞（艺术楼与 H 之间，地图 path7 东端 = boundary 顶点）几何：c 门洞中心、t 沿墙单位向量、o 朝校外单位向量、half 围墙开口半宽 */
let _eg = null;
function eastGateGeom() {
  if (_eg !== null) return _eg;
  const E = CONFIG.eastGate; if (!E) return (_eg = false);
  const BND = cleanPoly(WP('boundary')), p7 = MAP.polys.path7, c = p7[0], n = BND.length;
  let iv = 0; for (let i = 1; i < n; i++) if (Math.hypot(BND[i][0] - c[0], BND[i][1] - c[1]) < Math.hypot(BND[iv][0] - c[0], BND[iv][1] - c[1])) iv = i;
  const a = BND[(iv - 1 + n) % n], b = BND[(iv + 1) % n], tl = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let t = [(b[0] - a[0]) / tl, (b[1] - a[1]) / tl], o = [t[1], -t[0]];
  const inw = [p7[1][0] - c[0], p7[1][1] - c[1]]; if (o[0] * inw[0] + o[1] * inw[1] > 0) o = [-o[0], -o[1]];
  if (t[0] * o[1] - t[1] * o[0] < 0) t = [-t[0], -t[1]];   // 保证 (t, up, o) 为右手系
  const half = E.leafW + E.post + 0.23;                     // 两扇门 + 门柱 + 围墙砖柱半宽
  return (_eg = { c, t, o, half, dist: Math.hypot(BND[iv][0] - c[0], BND[iv][1] - c[1]) });
}
/* 围墙分段 [t0,t1] 扣除门洞（目前仅 v11 东侧小区出入口） */
function cutWallOpenings(segs, A, Bp) {
  const G = eastGateGeom(); if (!G) return segs;
  const dx = Bp[0] - A[0], dz = Bp[1] - A[1], L2 = dx * dx + dz * dz, L = Math.sqrt(L2);
  const tc = ((G.c[0] - A[0]) * dx + (G.c[1] - A[1]) * dz) / L2, perp = Math.abs((G.c[0] - A[0]) * dz - (G.c[1] - A[1]) * dx) / L;
  if (perp > 1.0 || tc < -G.half / L || tc > 1 + G.half / L) return segs;
  const c0 = tc - G.half / L, c1 = tc + G.half / L, out = [];
  for (const [t0, t1] of segs) { if (c1 <= t0 || c0 >= t1) { out.push([t0, t1]); continue; } if (c0 > t0) out.push([t0, c0]); if (c1 < t1) out.push([c1, t1]); }
  return out;
}
/* 正门局部坐标：原点 = path0 与围墙 boundary 西段交点；X 向东（进校方向）、Z 向南（沿街）。西段与世界 Z 轴夹角 < 0.1°，直接按世界轴布置 */
function gateFrame(BND) {
  const p0 = MAP.polys.path0, gz = (p0[0][1] + p0[1][1]) / 2;
  let best = null;
  for (let i = 0; i < BND.length; i++) { const A = BND[i], Bp = BND[(i + 1) % BND.length]; if ((gz - A[1]) * (gz - Bp[1]) > 0 || Math.abs(Bp[1] - A[1]) < 1) continue;
    const x = A[0] + (Bp[0] - A[0]) * (gz - A[1]) / (Bp[1] - A[1]); if (x < p0[0][0] || x > p0[1][0] + 30) continue; if (!best || x < best.gx) best = { gx: x, seg: i }; }
  const C = CONFIG.mainGate, W = C.width / 2;
  return { gx: best.gx, gz, seg: best.seg, street: p0[0][0], W, pil: [W, W + 1.4], wall: [W + 1.4, W + 1.4 + C.wallLen], house: [-W - 9.6, -W - 1.1], open: [-W - 10.4, W + 1.4 + C.wallLen] };
}
const GATEVIEW = {};

/* —— 正门（西门，黄河南大街）：依据 用户确认照片 + 实拍照片 O002 + 网络检索照片（七十周年纪念）；尺寸推定 ——
 * 自北向南沿街：门卫室（一层，浅灰金属板平顶挑檐，下部红褐色面砖）| 入口（约 9 m，不锈钢电动伸缩门收拢在南侧方柱旁 + 黄色道闸箱）
 * | 红褐色花岗岩方柱（比墙高约 1 m，柱顶四分之一圆弧向墙一侧落下）| 白色题字墙（约 20 m，墙面朝西对街，浅灰金属板压顶）；墙前沿街阶梯盆花。 */
function buildMainGate(GF) {
  const id = 'ground.gate', { gx, gz, W } = GF, C = CONFIG.mainGate, X = v => gx + v, Z = v => gz + v;
  const basis = '用户确认照片 + 实拍照片 O002 + 网络检索照片（七十周年纪念）；尺寸推定';
  r2Materials();
  const redStone = nightEmissive(mat('granite', { map: TEX.granite, color: 0x9a5444, roughness: 0.45, emissive: 0x3a1a12, emissiveMap: TEX.granite }), 0.0, 0.6);
  const copper = mat('granite', { map: TEX.granite, color: 0xb5755c, roughness: 0.4, metalness: 0.15 });
  const aluM = mat('alu', { color: 0xc3c6c6, roughness: 0.42, metalness: 0.5 });
  registerPart({ id, parent: 'zone.ground', name: '正门（西门，黄河南大街）', category: '构筑物', basis,
    desc: `依据：用户确认的正门现状照片（与官网 O002 同一场景）+ 实拍照片 O002（官网“校门入口与花坛”）+ 网络检索照片（建校七十周年纪念照，压顶材质以 O002 为准）；位置：地图 path0 西端（黄河南大街东侧，地图 244,696）沿 path0 向东进校，门洞在围墙线上；门卫室在入口北侧（“雪后器物”拍摄站点旁，地图约 290,658，±10 单位）。自北向南沿街依次为：门卫室 | 入口（净宽约 ${C.width} m，电动伸缩门 + 道闸）| 红褐色花岗岩方柱 | 白色题字墙（长约 ${C.wallLen} m、高约 ${C.wallH} m，墙面朝西对街）；墙前沿街阶梯式盆花。各部尺寸为推定。`,
    craft: MATLIB.granite.craft });

  // —— 方柱（红褐色花岗岩）+ 柱顶四分之一圆弧（向墙一侧落下）——
  const [p0, p1] = GF.pil, wallTop = C.wallH, pH = wallTop + 1.2, arcR = 1.0;
  const pil = [RB(X(-0.7), X(0.7), 0, pH, Z(p0), Z(p1), 0.025)];
  { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(arcR, 0); sh.absarc(0, 0, arcR, 0, Math.PI / 2, false); sh.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: false, curveSegments: 20 });
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
    g.translate(X(0.55), wallTop - 0.05, Z(p1)); pil.push(g); }
  // 柱面石材分缝（深色细线）
  const pj = []; for (let y = 0.9; y < pH; y += 0.9) pj.push(B(X(-0.715), X(-0.705), y - 0.01, y + 0.01, Z(p0), Z(p1)));
  reg(id + '.pillar', id, '红褐色花岗岩方柱（柱顶四分之一圆弧）', grp(mesh(merge(pil.slice(0, 1)), redStone), mesh(merge(pil.slice(1)), copper), mesh(merge(pj), M.aluDark, { cast: false })),
    { basis, desc: `入口南侧、题字墙北端的红褐色花岗岩方柱：截面约 1.4 × 1.4 m，高约 ${pH.toFixed(1)} m（比墙顶高约 1.2 m）；柱顶靠墙一侧为四分之一圆弧（半径约 ${arcR} m），弧面朝墙一侧落到墙顶压顶（用户确认照片 / O002）。`, craft: '钢筋混凝土柱芯 + 花岗岩干挂；圆弧段为铜色金属板/石材弧板。', material: ['granite'] });

  // —— 题字墙（墙面朝西对街）——
  const [w0, w1] = GF.wall, body = 2.35, wt = 0.3;
  const wall = [RB(X(-wt), X(wt), 0, body, Z(w0), Z(w1), 0.02)], cope = [], copeJ = [];
  const nSeg = Math.round((w1 - w0) / 3.3);
  for (let k = 0; k < nSeg; k++) { const za = w0 + (w1 - w0) * k / nSeg, zb = w0 + (w1 - w0) * (k + 1) / nSeg;
    cope.push(RB(X(-wt - 0.16), X(wt + 0.16), body, wallTop, Z(za) + 0.012, Z(zb) - 0.012, 0.015, 1)); }
  copeJ.push(B(X(-wt - 0.14), X(wt + 0.14), body + 0.005, wallTop - 0.005, Z(w0) + 0.01, Z(w1) - 0.01));   // 分段缝底衬（深色）
  copeJ.push(B(X(-wt - 0.17), X(wt + 0.17), body - 0.04, body, Z(w0), Z(w1)));                           // 压顶下沿阴影条
  const wallMat = nightEmissive(mat('coating', { map: TEX.paint, color: 0xf6f3ec, roughness: 0.82, emissive: 0x6a5c44 }), 0.0, 0.55);
  const tz = (w0 + w1) / 2 - 2.2;   // 题字正中偏左（面对墙时左 = 北）
  const name = textPlane('辽 宁 省 实 验 中 学', X(-wt - 0.03), 1.5, Z(tz), [-1, 0], 1.45, { weight: 700, color: '#d3a64c', brush: 'BRUSH', stroke: 0.015 });
  const sig = textPlane('郭 沫 若', X(-wt - 0.03), 0.92, Z(tz + 6.6), [-1, 0], 0.52, { weight: 500, color: '#d3a64c', brush: 'BRUSH', stroke: 0.01 });
  reg(id + '.wall', id, '沿街白色题字墙（“辽宁省实验中学”，郭沫若题）', grp(mesh(merge(wall), wallMat), mesh(merge(cope), aluM), mesh(merge(copeJ), M.aluDark, { cast: false }), name, sig),
    { basis, desc: `沿黄河南大街布置、作为临街界面的白色题字墙：长约 ${C.wallLen} m、总高约 ${C.wallH} m（墙身约 ${body} m + 顶部约 ${(wallTop - body).toFixed(2)} m 浅灰金属板通长压顶，约 3.3 m 一段、略向两侧挑出）；墙面朝西对街，正中偏左一行金色书法“辽宁省实验中学”，右下落款“郭沫若”（书法字体，就绪前用回退字体）。压顶材质按 O002 / 用户确认照片（七十周年纪念照中为红褐色石材带，未采用）。`,
      craft: '砖砌/混凝土墙体，米白色石材/涂料饰面；铝板压顶；钛金/铜字背栓固定。', material: ['coating', 'alu', 'gold'] });

  // —— 墙前沿街阶梯式盆花（街一侧人行道上）——
  const blocks = (z, t) => { const u = (z - Z(w0)) / (w1 - w0);   // 0 = 方柱端（北）→ 1 = 南端
    if (t === 0) return 0xf08a1c;                                    // 最高一级靠墙：橙色万寿菊
    if (t === 3) return u < 0.12 ? 0xd8202a : 0xe2307f;              // 最外一级：北段红色一串红、其余粉
    if (u < 0.2) return 0xe2307f; if (u < 0.5) return 0xf6f4f2; return 0xdb3a8a; };   // 中间：粉 | 白 | 粉 成片
  const bedG = potTerrace({ x0: X(-wt - 0.05), x1: X(-wt - 3.7), z0: Z(w0 + 0.2), z1: Z(w1 - 0.2), tiers: 4, rise: 0.2, blocks });
  reg(id + '.bed', id, `墙前沿街阶梯式盆花花坛（约 ${bedG.userData.potCount} 盆）`, bedG, { basis, desc: '题字墙西侧（街一侧人行道上）沿墙通长一大片 4 级阶梯式盆花，前低后高：最上一级靠墙为橙色万寿菊，中部粉、白矮牵牛成片色块，外缘北段红色一串红（O002 / 用户确认照片，季节性摆花）。', craft: '花岗岩砌筑阶梯花台，盆花摆放。', material: ['granite', 'flowers'] });

  // —— 门卫室（入口北侧，一层）——
  const [h0, h1] = GF.house, hx0 = 0.3, hx1 = 7.8, hh = 3.0, ov = 0.75;
  const gh = [RB(X(hx0), X(hx1), 0, hh, Z(h0), Z(h1), 0.03)];
  const tiles = [RB(X(hx0 - 0.03), X(hx1 + 0.03), 0, 0.95, Z(h0) - 0.03, Z(h1) + 0.03, 0.02, 1)];
  for (const [x, z] of [[hx0, h1], [hx1, h1], [hx0, h0], [hx1, h0]]) tiles.push(RB(X(x - 0.35), X(x + 0.35), 0, hh, Z(z - 0.35), Z(z + 0.35), 0.02, 1));
  tiles.push(RB(X(hx0 - 0.05), X(hx0 + 0.6), 0, hh, Z(h1 - 3.4), Z(h1 - 2.7), 0.02, 1));   // 西立面中部壁柱
  const roof = [RB(X(hx0 - ov), X(hx1 + ov), hh, hh + 0.25, Z(h0 - ov), Z(h1 + ov), 0.02, 1)], fas = [], fasJ = [];
  { const y0 = hh, y1 = hh + 0.85, x0 = X(hx0 - ov), x1 = X(hx1 + ov), z0 = Z(h0 - ov), z1 = Z(h1 + ov), t = 0.12;
    fas.push(RB(x0, x1, y0, y1, z1 - t, z1, 0.03, 1), RB(x0, x1, y0, y1, z0, z0 + t, 0.03, 1), RB(x0, x0 + t, y0, y1, z0, z1, 0.03, 1), RB(x1 - t, x1, y0, y1, z0, z1, 0.03, 1));
    for (let z = z0 + 2.4; z < z1 - 0.5; z += 2.4) fasJ.push(B(x0 - 0.012, x0, y0 + 0.02, y1 - 0.02, z - 0.012, z + 0.012));
    for (let x = x0 + 2.4; x < x1 - 0.5; x += 2.4) fasJ.push(B(x - 0.012, x + 0.012, y0 + 0.02, y1 - 0.02, z1, z1 + 0.012)); }
  const ghWin = [];
  { const g = new THREE.PlaneGeometry(4.6, 1.5); g.translate(X(4.3), 1.85, Z(h1) + 0.035); ghWin.push(g);   // 南立面（朝入口）大窗
    const g2 = new THREE.PlaneGeometry(2.4, 1.5); g2.rotateY(-Math.PI / 2); g2.translate(X(hx0) - 0.035, 1.85, Z(h1 - 1.6)); ghWin.push(g2);   // 西立面（朝街）窗
    const g3 = new THREE.PlaneGeometry(2.6, 1.5); g3.rotateY(-Math.PI / 2); g3.translate(X(hx0) - 0.035, 1.85, Z(h0 + 2.2)); ghWin.push(g3); }
  const door = [B(X(1.0), X(2.1), 0, 2.3, Z(h1) + 0.01, Z(h1) + 0.06)];
  reg(id + '.house', id, '门卫室', grp(mesh(merge(gh), M.coating), mesh(merge(tiles), M.brick), mesh(merge(roof), M.concrete), mesh(merge(fas), aluM), mesh(merge(fasJ), M.aluDark, { cast: false }), mesh(merge(ghWin), M.winGlass, { cast: false }), mesh(merge(door), M.aluDark)),
    { basis, desc: `入口北侧一层门卫室（约 ${(hx1 - hx0).toFixed(1)} × ${(h1 - h0).toFixed(1)} m、高约 ${(hh + 0.85).toFixed(1)} m）：平屋顶四周挑出约 ${ov} m，挑檐为浅灰金属板饰面（与题字墙压顶同材质，用户确认照片）；转角方柱与墙裙为红褐色面砖，其余为浅色墙面，朝入口与朝街大玻璃窗。位置依“雪后器物”拍摄站点（门卫室旁，地图约 290,658）推定。`,
      craft: '砖混结构；面砖薄贴；铝板挑檐。', material: ['coating', 'brick', 'alu', 'glass'] });

  // —— 电动伸缩门（收拢于方柱旁）+ 导轨 + 黄色道闸 ——
  const rails = [], N = 16, za = W - 0.1, step = 0.115, H = 1.6;
  for (let k = 0; k < N; k++) { const z = za - k * step; rails.push(B(X(-0.04), X(0.04), 0.12, H, Z(z) - 0.012, Z(z) + 0.012)); }
  for (let k = 0; k < N - 1; k++) { const z = za - k * step; for (const [ya, yb] of [[0.15, H - 0.05], [H - 0.05, 0.15]]) rails.push(tube([X(0), ya, Z(z)], [X(0), yb, Z(z - step)], 0.01, 4)); }
  const zh = za - (N - 1) * step;
  rails.push(RB(X(-0.16), X(0.16), 0.05, H + 0.15, Z(zh - 0.3), Z(zh), 0.03, 1));   // 机头
  rails.push(tube([X(0), H + 0.02, Z(za)], [X(0), H + 0.02, Z(zh)], 0.025, 6));
  for (const z of [za, zh - 0.15]) rails.push(cyl(0.07, 0.07, 0.06, X(0), 0.06, Z(z), 8).rotateZ(0));
  const track = [B(X(-0.06), X(0.06), 0, 0.03, Z(-W), Z(W))];
  const gateY = mat('paint', { color: 0xf2c31b, roughness: 0.5 }), gateK = mat('paint', { color: 0x222222, roughness: 0.6 });
  const box = [RB(X(1.0), X(1.35), 0, 1.0, Z(-W - 0.55), Z(-W - 0.2), 0.03, 1)], armY = [], armK = [];
  for (let k = 0; k < 8; k++) (k % 2 ? armK : armY).push(B(X(1.35 + k * 0.45), X(1.35 + (k + 1) * 0.45), 0.86, 0.94, Z(-W - 0.41), Z(-W - 0.34)));
  reg(id + '.rail', id, '不锈钢电动伸缩门与道闸', grp(mesh(merge(rails), M.stainless), mesh(merge(track), M.stainless, { cast: false }), mesh(merge(box), gateY), mesh(merge(armY), gateY, { cast: false }), mesh(merge(armK), gateK, { cast: false })),
    { basis, desc: `入口（净宽约 ${C.width} m）设不锈钢电动伸缩门：折叠剪刀格栅，现状收拢在南侧方柱旁（长约 ${(N * step).toFixed(1)} m），地面导轨横跨入口；门卫室前黄色道闸控制箱 + 黄黑相间闸杆（用户确认照片 / O002）。`, craft: MATLIB.stainless.craft, material: ['stainless', 'paint'] });

  // —— 入口铺装：门外沿街前场（人行道外缘 → 围墙线）花岗岩；车行入口沥青（跨人行道）与门内入口段 ——
  const fx0 = GF.street + 5.2, fz0 = Z(GF.house[0] - 4), fz1 = Z(GF.wall[1] + 4);
  const fore = [polyFlat([[fx0, fz0], [X(0), fz0], [X(0), fz1], [fx0, fz1]], 0.1)];
  const drive = [polyFlat([[GF.street, Z(-W)], [X(0.4), Z(-W)], [X(0.4), Z(W)], [GF.street, Z(W)]], 0.115),
    polyFlat([[X(0.4), Z(-W)], [X(14), Z(-3.2)], [X(14), Z(3.2)], [X(0.4), Z(W)]], 0.04)];
  reg(id + '.pave', id, '门前沿街前场与车行入口', grp(mesh(merge(fore), M.granite, { cast: false }), mesh(merge(drive), M.roadAsphalt, { cast: false })),
    { basis, desc: '人行道外缘至围墙线之间的沿街前场为花岗岩铺地（盆花花坛即摆在此处）；车行入口跨人行道为沥青路面，与校内 path0 沥青路相接（范围推定）。', craft: MATLIB.granite.craft, material: ['granite', 'roadAsphalt'] });

  NO_TREE.push({ c: [X(-6), Z(10)], r: 22 }, { c: [X(6), Z(-6)], r: 12 });
  GATE_CLEAR.push({ x0: fx0 - 12, x1: X(20), z0: fz0 - 2, z1: fz1 + 2 });
  // O002 / 用户确认照片机位：黄河南大街东侧前场上、题字墙西南约 8 m，视线朝东北略偏东（墙在右侧斜向展开、方柱居中偏左、门卫室与伸缩门在左后）。
  // 注：门卫室在入口北侧，若机位在入口西北向东南看则门卫室出画，故按照片构图取此机位。
  Object.assign(GATEVIEW, { pos: [X(-7.6), 1.5, Z(13.8)], target: [X(0.6), 2.9, Z(8.6)], fov: 56, wall: [X(0), Z(w0), Z(w1)] });
}
const GATE_CLEAR = [];   // 正门前场不种行道树

/* —— 城市道路 street*（沥青 + 人行道 + 中线）—— */
function buildStreets() {
  const id = 'city.streets';
  registerPart({ id, parent: 'zone.city', name: '城市道路（黄河南大街 / 崇山中路）', category: '道路', basis: '校园地图 + 官方示意图', desc: '地图 street_west_a/b（西侧黄河南大街）与 street_south_a/b（南侧道路，官方 2025 开放日示意图标注为“崇山中路”）两条边线之间做成沥青路面，外侧人行道与行道树；两条路口设蓝底白字路名牌。', craft: MATLIB.asphalt.craft });
  const road = [], walk = [], marks = [], kerb = [];
  const pairs = [['street_west_a', 'street_west_b'], ['street_south_a', 'street_south_b']];
  for (const [ka, kb] of pairs) {
    const A = resamplePolyline(MAP.polys[ka], 120), Bp = resamplePolyline(MAP.polys[kb], 120);
    for (let i = 0; i < A.length - 1; i++) road.push(quadXZ([A[i], A[i + 1], Bp[i + 1], Bp[i]], -0.02));
    const mid = A.map((p, i) => [(p[0] + Bp[i][0]) / 2, (p[1] + Bp[i][1]) / 2]);
    for (let i = 0; i < mid.length - 1; i += 2) marks.push(segXZ(mid[i][0], mid[i][1], lerp(mid[i][0], mid[i + 1][0], 0.6), lerp(mid[i][1], mid[i + 1][1], 0.6), 0.15, -0.01));
    for (const q of [A, Bp]) {
      const other = q === A ? Bp : A, side = Math.sign(((q[60][0] - other[60][0]) * 1) + ((q[60][1] - other[60][1]) * 1) || 1);
      const dir = [q[60][0] - other[60][0], q[60][1] - other[60][1]], dl = Math.hypot(...dir);
      const off = q.map(p => [p[0] + dir[0] / dl * 2.6, p[1] + dir[1] / dl * 2.6]);
      walk.push(ribbon(off, 5.2, 0.1, { joints: false }));
      const ko = q.map(p => [p[0] + dir[0] / dl * 0.05, p[1] + dir[1] / dl * 0.05]);
      for (let i = 0; i < ko.length - 1; i++) kerb.push(segXZ(ko[i][0], ko[i][1], ko[i + 1][0], ko[i + 1][1], 0.15, 0.12));
      for (let i = 0; i < off.length; i += 3) STREET_TREES.push([off[i][0] + dir[0] / dl * 1.2, off[i][1] + dir[1] / dl * 1.2]);
    }
  }
  const wm = mesh(merge(walk), M.paver, { cast: false });
  // 路名牌（蓝底白字）
  const signs = new THREE.Group(), poles = [];
  const sgn = (name, x, z, n) => { const t = textPlane(name, x + n[0] * 0.06, 3.1, z + n[1] * 0.06, n, 0.62, { color: '#ffffff', key: 'paintBlue' in MATLIB ? 'paint' : 'paint', weight: 700, emissive: 0, night: [0, 0.2], metal: 0 });
    const bd = edgeBox([x - n[1] * 1.0, z + n[0] * 1.0], [x + n[1] * 1.0, z - n[0] * 1.0], n, -0.03, 0.03, 2.75, 3.45, 0); poles.push(cyl(0.05, 0.05, 3.5, x - n[0] * 0.1, 0, z - n[1] * 0.1, 8)); signs.add(mesh(bd, mat('paint', { color: 0x1d4f9a, roughness: 0.5 })), t); };
  { const q = MAP.polys.street_south_b, i = Math.floor(q.length / 2), p0 = resamplePolyline(q, 40)[18]; sgn('崇山中路', p0[0], p0[1] - 4, [0, -1]); }
  { const p0 = resamplePolyline(MAP.polys.street_west_a, 40)[16]; sgn('黄河南大街', p0[0] + 4, p0[1], [1, 0]); }
  signs.add(mesh(merge(poles), M.lampPole));
  reg(id + '.road', id, '沥青路面与标线', grp(mesh(merge(road), M.asphalt, { cast: false }), mesh(merge(marks), M.paint, { cast: false })), { desc: '沥青混凝土路面，道路中心虚线。', craft: MATLIB.asphalt.craft, material: ['asphalt', 'paint'] });
  reg(id + '.walk', id, '人行道', grp(wm, mesh(merge(kerb), M.kerb, { cast: false })), { desc: '道路两侧 5 m 人行道（混凝土砖）与路缘石。', craft: MATLIB.paver.craft, material: ['paver', 'kerb'] });
  reg(id + '.signs', id, '路名牌“崇山中路”“黄河南大街”', signs, { basis: '官方示意图', desc: '蓝底白字路名牌：南侧“崇山中路”（官方 2025 开放日示意图标注）、西侧“黄河南大街”（学校地址）；位置与样式推定。', craft: '镀锌钢管立杆 + 铝板反光路名牌。', material: ['paint', 'steelPaint'] });
}
const STREET_TREES = [];


// ===== VENDOR: 14-facade.js =====
/* ============================ 建筑生成器：多边形轮廓 → 分段挤出 + 立面细部 ============================ */
const FOOTPRINTS = [];     // {poly, pad}：供树木/小品避让
const BUILT = {};          // id -> {slabs, h}
const WIN_LIT_P = 0.42;    // 夜间亮灯比例

function reg(id, parent, name, object, extra = {}) { return registerPart({ id, parent, name, object, ...extra }); }
function grp(...objs) { const g = new THREE.Group(); for (const o of objs) if (o) g.add(o); return g; }
function hexColor(h) { return new THREE.Color(h); }

/* 窗户构件几何（本地：x 沿墙，y 向上，z 朝外；原点 = 窗洞底边中点、墙面上） */
const _winGeoCache = new Map();
function windowGeo(w, h, { frame = 0x3f4b50, trim = 0xe9e1d2, surround = true, mullion = true, transom = 0.7, sill = true, fw = 0.07, panes = 2, grid = 0, hood = 0, cols = 0, rowsAt = null, hoodBox = 0 } = {}) {
  const key = [w, h, frame, trim, surround, mullion, transom, sill, fw, panes, grid, hood, cols, rowsAt, hoodBox].join('|');
  if (_winGeoCache.has(key)) return _winGeoCache.get(key);
  const fr = [], tr = [], hw = w / 2;
  fr.push(B(-hw, hw, 0, fw, 0, 0.09), B(-hw, hw, h - fw, h, 0, 0.09), B(-hw, -hw + fw, 0, h, 0, 0.09), B(hw - fw, hw, 0, h, 0, 0.09));
  // v14 分格窗（主教学楼实拍 L013 L014 O004）：cols 列等分竖梃 + rowsAt 处横档（下亮 / 开启扇 / 上亮），框料同色
  if (cols) { for (let k = 1; k < cols; k++) { const u = -hw + w * k / cols; fr.push(B(u - 0.03, u + 0.03, fw, h - fw, 0, 0.085)); } for (const t of rowsAt || []) fr.push(B(-hw, hw, h * t - 0.03, h * t + 0.03, 0, 0.09)); }
  else if (mullion && w > 0.9) for (let k = 1; k < panes; k++) { const u = -hw + w * k / panes; fr.push(B(u - (panes > 2 ? 0.04 : 0.025), u + (panes > 2 ? 0.04 : 0.025), fw, h - fw, 0, 0.08)); }
  if (grid) { for (let k = 1; k < grid; k++) { const y = h * k / grid; fr.push(B(-hw, hw, y - 0.015, y + 0.015, 0, 0.05)); } for (let j = 1; j < panes * 2; j += 2) { const u = -hw + w * j / (panes * 2); fr.push(B(u - 0.015, u + 0.015, fw, h - fw, 0, 0.05)); } }
  if (transom && !cols) fr.push(B(-hw, hw, h * transom - 0.025, h * transom + 0.025, 0, 0.07));
  // v5：窗台石与窗套略凸出墙面（窗台 0.2 m、窗套 0.08 m），窗框内收形成阴影
  if (sill) tr.push(B(-hw - 0.12, hw + 0.12, -0.1, 0.0, -0.02, 0.2));
  if (surround) tr.push(B(-hw - 0.14, -hw, 0, h + 0.14, 0, 0.08), B(hw, hw + 0.14, 0, h + 0.14, 0, 0.08), B(-hw - 0.14, hw + 0.14, h, h + 0.14, 0, 0.08));
  const hd = [];
  if (hoodBox) hd.push(B(-hw - 0.06, hw + 0.06, h + 0.02, h + 0.02 + hoodBox, 0, 0.16), B(-hw - 0.06, hw + 0.06, h + 0.02, h + 0.06, 0.16, 0.2));   // v14 窗上方灰绿色金属窗楣盒（L014 O004）
  else if (hood) hd.push(B(-hw - 0.2, hw + 0.2, h + 0.14, h + 0.3, 0, 0.34), B(-hw - 0.2, hw + 0.2, h + 0.08, h + 0.14, 0.26, 0.34));   // 深灰金属窗楣（L014）
  const paint = (gs, c) => gs.map(g => { normGeo(g); const n = g.attributes.position.count, a = new Float32Array(n * 3), col = hexColor(c); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; });
  const all = [...paint(fr, frame), ...paint(tr, trim), ...(hd.length ? paint(hd, hood) : [])];
  const geo = mergeGeometries(all, false);
  const glass = new THREE.PlaneGeometry(w - 0.04, h - 0.04); glass.translate(0, h / 2, 0.035);
  const r = { frame: geo, glass };
  _winGeoCache.set(key, r); return r;
}
const M_WINFRAME = () => { if (!M.winFrameVC) M.winFrameVC = mat('windowFrame', { color: 0xffffff, vertexColors: true, roughness: 0.5, metalness: 0.25 }); return M.winFrameVC; };

/* 窗位：沿一段墙均布；返回 u 值数组 */
function windowSlots(L, spec) {
  const m = spec.margin ?? 0.9, bay = spec.bay;
  if (L < spec.w + 2 * 0.5) return [];
  let n = Math.floor((L - 2 * m) / bay); if (n < 1) n = 1;
  const s = (L - 2 * m) / n, out = [];
  for (let k = 0; k < n; k++) {
    const u = m + s * (k + 0.5);
    if (spec.pair && s >= 2 * spec.w + 0.6) { const g = (spec.gap ?? spec.w + 0.5) / 2; out.push(u - g, u + g); } else out.push(u);
  }
  return out;
}

/**
 * buildMass(opt)：
 *  id/parent/name/basis/desc/craft —— 注册信息（建筑根部件由调用方注册时可传 rootRegistered:true）
 *  poly          世界坐标轮廓
 *  splits        [{x0,x1,floors|h}] 沿 X 分段（世界坐标），未覆盖部分用默认 floors
 *  floors, fh    默认层数与层高
 *  wall, trim, roof  材质；parapet 女儿墙高
 *  win           窗规格 {w,h,sill,bay,pair,gap,frame,trimColor,surround,transom,litP}
 *  doors         [{dir:[nx,nz], t, w, h, canopy}]
 *  holes         内庭洞口（仅单段建筑）
 */
function buildMass(o) {
  const fh = o.fh || CONFIG.floorHeight, P = o.snap === false ? cleanPoly(o.poly) : orthoSnap(cleanPoly(o.poly));
  const par = o.parapet ?? 1.1, belt = o.belts !== false;
  const bb = polyBBox(P);
  // —— 分段 ——
  const brk = new Set([bb.x0 - 1, bb.x1 + 1]);
  for (const s of o.splits || []) { if (s.x0 > bb.x0 && s.x0 < bb.x1) brk.add(s.x0); if (s.x1 > bb.x0 && s.x1 < bb.x1) brk.add(s.x1); }
  const xs = [...brk].sort((a, b) => a - b);
  const slabs = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], xm = (a + b) / 2;
    const sp = (o.splits || []).find(s => xm > s.x0 && xm < s.x1);
    const floors = sp ? (sp.floors ?? o.floors) : o.floors, h = sp && sp.h ? sp.h : floors * fh;
    const poly = xs.length === 2 ? P : clipPolyX(P, a, b);
    if (poly.length >= 3 && Math.abs(polyArea(poly)) > 1) slabs.push({ poly, x0: a, x1: b, floors, h, fh: sp && sp.fh ? sp.fh : fh, noWin: sp && sp.noWin });
  }
  const walls = [], trims = [], roofs = [], equip = [], doorGlass = [], cornice = [];
  const wins = (o.wins || (o.win ? [o.win] : [])).map(w => {
    const sp = { margin: 0.9, sill: 0.9, litP: WIN_LIT_P, ...w };
    sp.geo = windowGeo(sp.w, sp.h, { frame: sp.frame ?? 0x3f4b50, trim: sp.trimColor ?? 0xe9e1d2, surround: sp.surround !== false, transom: sp.transom ?? 0.7, mullion: sp.mullion !== false, sill: sp.sillBox !== false, panes: sp.panes || 2, grid: sp.grid || 0, hood: sp.hood || 0, cols: sp.cols || 0, rowsAt: sp.rowsAt || null, hoodBox: sp.hoodBox || 0 });
    sp.M = []; sp.D = []; sp.L = []; return sp; });
  const faces = [];   // {a,b,n,y0,y1,f0,f1,len,slab}
  let uAcc = 0;
  // 竖直切分线上的边按所有切点再细分，逐段探测另一侧是否为相邻分段（内部台阶墙）
  const cutXs = xs.slice(1, -1);
  for (const s of slabs) {
    const p = s.poly;
    for (let i = 0; i < p.length; i++) {
      const a0 = p[i], b0 = p[(i + 1) % p.length], n = edgeNormal(p, i), len0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]);
      if (len0 < 0.05) continue;
      if (o.skipEdge && o.skipEdge(a0, b0, n, s)) continue;
      let pieces = [[a0, b0]];
      const X = cutXs.find(X => Math.abs(a0[0] - X) < 0.02 && Math.abs(b0[0] - X) < 0.02);
      if (X !== undefined) {
        const zs = new Set(); for (const t of slabs) for (const q of t.poly) if (Math.abs(q[0] - X) < 0.02) zs.add(q[1]);
        const lo = Math.min(a0[1], b0[1]), hi = Math.max(a0[1], b0[1]), dir = Math.sign(b0[1] - a0[1]);
        const cuts = [...zs].filter(z => z > lo + 0.05 && z < hi - 0.05).sort((u, v) => (u - v) * dir);
        const pts = [a0, ...cuts.map(z => [X, z]), b0]; pieces = [];
        for (let k = 0; k < pts.length - 1; k++) pieces.push([pts[k], pts[k + 1]]);
      }
      for (const [a, b] of pieces) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
        let y0 = 0, f0 = 0;
        if (X !== undefined) {
          const qx = (a[0] + b[0]) / 2 + n[0] * 0.08, qz = (a[1] + b[1]) / 2 + n[1] * 0.08;
          const nb = slabs.find(t => t !== s && pointInPoly(qx, qz, t.poly));
          if (nb) { if (nb.h >= s.h - 0.01) continue; y0 = nb.h; f0 = nb.floors; }
        }
        faces.push({ a, b, n, y0, y1: s.h, f0, f1: s.floors, len, slab: s, cut: y0 > 0 });
      }
    }
  }
  if (o.holes) for (const hp of o.holes) { const s = slabs[0], p = cleanPoly(hp); for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n0 = edgeNormal(p, i), n = [-n0[0], -n0[1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]); faces.push({ a, b, n, y0: 0, y1: s.h, f0: 0, f1: s.floors, len, slab: s, hole: true }); } }

  // —— 门 ——
  const doorsAt = [];
  for (const d of o.doors || []) {
    let best = null, bs = -1;
    for (const f of faces) { if (f.y0 > 0 || f.hole) continue; const dot = f.n[0] * d.dir[0] + f.n[1] * d.dir[1]; if (dot < 0.85) continue; const sc = f.len * (d.pick === 'near' ? 1 : 1) + (d.near ? -Math.hypot((f.a[0] + f.b[0]) / 2 - d.near[0], (f.a[1] + f.b[1]) / 2 - d.near[1]) * 50 : 0); if (sc > bs) { bs = sc; best = f; } }
    if (!best) continue;
    const u = (d.t ?? 0.5) * best.len, w = d.w || 3, h = d.h || 3;
    doorsAt.push({ f: best, u0: u - w / 2 - 0.4, u1: u + w / 2 + 0.4 });
    const tx = (best.b[0] - best.a[0]) / best.len, tz = (best.b[1] - best.a[1]) / best.len, n = best.n;
    const cx = best.a[0] + tx * u, cz = best.a[1] + tz * u;
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1])).setPosition(cx, 0, cz);
    const parts = [B(-w / 2 - 0.25, w / 2 + 0.25, 0, h + 0.3, 0, 0.12)];   // 门套（后续挖成框）
    const fr = [B(-w / 2 - 0.25, -w / 2, 0, h + 0.3, 0, 0.14), B(w / 2, w / 2 + 0.25, 0, h + 0.3, 0, 0.14), B(-w / 2 - 0.25, w / 2 + 0.25, h, h + 0.3, 0, 0.14), B(-0.04, 0.04, 0, h, 0, 0.1)];
    parts.length = 0; parts.push(...fr);
    if (d.canopy !== false) parts.push(RB(-w / 2 - 1.2, w / 2 + 1.2, h + 0.35, h + 0.65, 0, d.canopyDepth || 2.6, 0.05));
    parts.push(RB(-w / 2 - 1.0, w / 2 + 1.0, 0, 0.15, 0, 1.6, 0.03), RB(-w / 2 - 0.7, w / 2 + 0.7, 0.15, 0.3, 0, 0.9, 0.03));
    for (const g of parts) { g.applyMatrix4(basis); trims.push(g); }
    const gl = new THREE.PlaneGeometry(w, h); gl.translate(0, h / 2, 0.05); gl.applyMatrix4(basis); doorGlass.push(gl);
  }

  for (const f of faces) {
    const { a, b, n, y0, y1, len } = f;
    walls.push(wallQuad(a, b, y0, y1, n, 0));
    // 女儿墙 + 压顶
    if (!f.hole && par > 0) {
      trims.push(edgeBox(a, b, n, -0.25, 0, y1, y1 + par, 0));
      if (!o.cornice) trims.push(edgeBox(a, b, n, -0.32, 0.07, y1 + par, y1 + par + 0.12, 0.07));
    }
    if (o.cornice && !f.hole) cornice.push(edgeBox(a, b, n, 0, 0.2, y1 - 0.45, y1 + 0.05, 0.2), edgeBox(a, b, n, -0.32, 0.12, y1 + par, y1 + par + 0.14, 0.12));
    if (f.hole) trims.push(edgeBox(a, b, n, -0.06, 0.08, y1, y1 + 0.5, 0.08));
    // 腰线 / 勒脚
    const sfh = f.slab.fh;
    if (belt && !f.hole) {
      const bh = (o.beltH ?? 0.24) / 2, bd = o.beltD ?? 0.07;
      for (let k = Math.max(1, f.f0); k < f.f1; k++) trims.push(edgeBox(a, b, n, 0, bd, k * sfh - bh, k * sfh + bh, bd));
      if (y0 === 0) trims.push(edgeBox(a, b, n, 0, 0.05, 0, 0.55, 0.05));
    }
    // 窗
    for (const sp of wins) {
      if (f.slab.noWin || (o.skipWin && o.skipWin(f, sp))) continue;
      const slots = sp.slotsFn ? sp.slotsFn(len, f) : windowSlots(len, sp);
      const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
      const rot = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1]));
      for (let fl = f.f0; fl < f.f1; fl++) {
        if (sp.floors && !sp.floors.includes(fl)) continue;
        for (const u of slots) {
          if (fl === 0 && doorsAt.some(d => d.f === f && u > d.u0 && u < d.u1)) continue;
          if (o.winFilter && !o.winFilter(f, fl, u, sp)) continue;
          const y = fl * sfh + sp.sill;
          if (y + sp.h > y1 - 0.1) continue;
          const m = rot.clone().setPosition(a[0] + tx * u, y, a[1] + tz * u);
          sp.M.push(m); (rand() < sp.litP ? sp.L : sp.D).push(m);
          if (o.onWindow) o.onWindow(m, f, fl, u, sp);
        }
      }
    }
  }
  // 屋面
  for (const s of slabs) roofs.push(polyFlat(s.poly, s.h + 0.03, s === slabs[0] && o.holes ? o.holes.map(cleanPoly) : []));
  // 屋顶设备 + 雨水管
  if (o.equipment !== false) for (const s of slabs) {
    const A = Math.abs(polyArea(s.poly)); if (A < 150 || s.h < 5) continue;
    const inner = offsetPoly(s.poly, -2.5), bbx = polyBBox(inner); let cnt = Math.min(10, Math.floor(A / 180)), tries = 0;
    while (cnt > 0 && tries++ < 200) {
      const x = rr(bbx.x0, bbx.x1), z = rr(bbx.z0, bbx.z1); if (!pointInPoly(x, z, inner) || (o.holes && o.holes.some(hp => pointInPoly(x, z, offsetPoly(hp, 2))))) continue;
      const k = rand();
      if (k < 0.6) { equip.push(RB(x - 0.55, x + 0.55, s.h, s.h + 1.0, z - 0.45, z + 0.45, 0.04, 1), RB(x - 0.6, x + 0.6, s.h, s.h + 0.12, z - 0.5, z + 0.5, 0.02, 1)); }
      else if (k < 0.8) equip.push(cyl(0.9, 0.9, 1.8, x, s.h + 0.4, z, 14), RB(x - 1, x + 1, s.h, s.h + 0.4, z - 1, z + 1, 0.03, 1));
      else equip.push(RB(x - 1.4, x + 1.4, s.h, s.h + 2.2, z - 0.9, z + 0.9, 0.06, 1));
      cnt--;
    }
  }
  if (o.pipes !== false) {
    const outer = P;
    for (let i = 0; i < outer.length; i += 2) {
      const pr = outer[(i - 1 + outer.length) % outer.length], c = outer[i], nx = outer[(i + 1) % outer.length];
      const cr = (c[0] - pr[0]) * (nx[1] - c[1]) - (c[1] - pr[1]) * (nx[0] - c[0]);
      if ((cr > 0) !== (polyArea(outer) > 0)) continue;   // 仅凸角
      const n1 = edgeNormal(outer, (i - 1 + outer.length) % outer.length), n2 = edgeNormal(outer, i);
      const h = slabs.reduce((m, s) => pointInPoly(c[0] - (n1[0] + n2[0]) * 0.5, c[1] - (n1[1] + n2[1]) * 0.5, s.poly) ? s.h : m, slabs[0].h);
      const along = [(nx[0] - c[0]), (nx[1] - c[1])], al = Math.hypot(...along);
      const qx = c[0] + n2[0] * 0.13 + along[0] / al * 0.35, qz = c[1] + n2[1] * 0.13 + along[1] / al * 0.35;
      equip.push(cyl(0.065, 0.065, h + par - 0.2, qx, 0, qz, 8), RB(qx - 0.15, qx + 0.15, h + par - 0.5, h + par - 0.2, qz - 0.15, qz + 0.15, 0.02, 1));
    }
  }

  const res = { slabs, faces, meshes: {} };
  const castW = o.cast !== false;
  res.meshes.walls = mesh(merge(walls), o.wall, { cast: castW });
  res.meshes.trim = trims.length ? mesh(merge(trims), o.trim || o.wall) : null;
  res.meshes.roof = mesh(merge(roofs), o.roof || M.roof, { cast: false });
  res.meshes.equip = equip.length ? mesh(merge(equip), M.galv) : null;
  const wTotal = wins.reduce((t, sp) => t + sp.M.length, 0);
  if (wTotal || doorGlass.length) {
    const g = new THREE.Group();
    for (const sp of wins) {
      if (!sp.M.length) continue;
      g.add(instanced(sp.geo.frame, M_WINFRAME(), sp.M, { cast: false }));
      const tk = sp.tint || [1, 1, 1];
      const tint = ms => ms.map(m => { const v = 0.86 + 0.2 * rand(); return new THREE.Color(v * tk[0], v * (0.98 + 0.03 * rand()) * tk[1], v * (0.97 + 0.05 * rand()) * tk[2]); });   // 每樘玻璃明度/色相微差
      if (sp.D.length) g.add(instanced(sp.geo.glass, sp.glassMat || o.glassMat || M.winGlass, sp.D, { cast: false, colors: tint(sp.D) }));
      if (sp.L.length) g.add(instanced(sp.geo.glass, sp.glassLitMat || o.glassLitMat || M.winLit, sp.L, { cast: false, colors: tint(sp.L) }));
    }
    if (doorGlass.length) g.add(mesh(merge(doorGlass), o.doorMat || M.winGlass, { cast: false }));
    g.children.forEach(c => { c.userData.noAO = true; }); res.meshes.windows = g; res.winCount = wTotal;
  }
  if (cornice.length) res.meshes.cornice = mesh(merge(cornice), o.cornice);
  FOOTPRINTS.push({ poly: P, pad: o.pad ?? 3 });
  BUILT[o.id] = res;
  if (o.register !== false) registerMass(o, res);
  return res;
}
function registerMass(o, res) {
  const id = o.id, wallKey = o.wall.userData.key, basis = o.compBasis || null;
  reg(id + '.walls', id, '外墙（' + MATLIB[wallKey].name + '）', res.meshes.walls, { desc: o.wallDesc || '按地图轮廓逐边挤出的外墙面。', craft: MATLIB[wallKey].craft, basis });
  if (res.meshes.windows) reg(id + '.windows', id, `门窗（${res.winCount} 樘窗）`, res.meshes.windows, { desc: o.winDesc || '窗框、玻璃（夜间随机约 40 % 亮灯）、窗台与入口门。', craft: MATLIB.windowFrame.craft, material: ['windowFrame', 'glass'], basis });
  if (res.meshes.cornice) reg(id + '.cornice', id, '檐口线脚', res.meshes.cornice, { desc: o.corniceDesc || '女儿墙顶部檐口线脚与压顶。', craft: MATLIB[o.cornice.userData.key].craft, basis });
  if (res.meshes.trim) reg(id + '.trim', id, '腰线 / 女儿墙 / 压顶 / 入口', res.meshes.trim, { desc: o.trimDesc || '每层水平腰线、勒脚、女儿墙与压顶（小倒角），入口雨棚与台阶。', craft: MATLIB[(o.trim || o.wall).userData.key].craft, basis });
  reg(id + '.roof', id, '屋面', res.meshes.equip ? grp(res.meshes.roof, res.meshes.equip) : res.meshes.roof, { desc: '平屋面（防水 + 保护层），屋顶空调外机、水箱、风机等设备与雨水管（示意）。', craft: MATLIB.roofMembrane.craft, material: ['roofMembrane', 'galv'], basis: BASIS.STD });
}
/* 世界 x（沿建筑长轴）由地图 x + 参考 y 换算 */
function mxToX(mx, my) { return MW(mx, my)[0]; }
/* 攀援植物面片（沿某些墙面） */
function ivyOnFaces(faces, filter, maxH, cover = 0.6) {
  const gs = [];
  for (const f of faces) {
    if (!filter(f)) continue;
    const tx = (f.b[0] - f.a[0]) / f.len, tz = (f.b[1] - f.a[1]) / f.len;
    let u = rr(0.5, 3);
    while (u < f.len - 1) {
      const w = rr(2, 6), h = Math.min(maxH, f.y1) * rr(0.45, 1.0);
      if (rand() < cover) {
        const a = [f.a[0] + tx * u, f.a[1] + tz * u], b = [f.a[0] + tx * Math.min(f.len - 0.3, u + w), f.a[1] + tz * Math.min(f.len - 0.3, u + w)];
        const g = wallQuad([a[0] + f.n[0] * 0.12, a[1] + f.n[1] * 0.12], [b[0] + f.n[0] * 0.12, b[1] + f.n[1] * 0.12], 0, h, f.n, rand() * 5);
        gs.push(g);
      }
      u += w + rr(0.5, 3);
    }
  }
  return gs.length ? mesh(merge(gs), M.ivy, { cast: false }) : null;
}

/* 近轴边吸附：与坐标轴夹角 < tol 的边拉直（地图描边误差为厘米级） */
function orthoSnap(p, tolDeg = 3) {
  const q = p.map(v => [v[0], v[1]]), t = Math.tan(tolDeg * Math.PI / 180);
  for (let it = 0; it < 4; it++) for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], dx = Math.abs(b[0] - a[0]), dz = Math.abs(b[1] - a[1]);
    if (dx > 0.5 && dz / dx < t) { const z = (a[1] + b[1]) / 2; a[1] = z; b[1] = z; }
    else if (dz > 0.5 && dx / dz < t) { const x = (a[0] + b[0]) / 2; a[0] = x; b[0] = x; }
  }
  return cleanPoly(q, 0.03);
}


// ===== VENDOR: 15-buildings.js =====
/* ============================ 各栋建筑（轮廓来自地图，外观依据照片/推定） ============================ */
const NIGHT_SPOTS = [];   // 夜间射灯/补光 {pos, target, color, intensity, angle, dist}
function textMat(text, { color = '#d9b45a', key = 'gold', weight = 800, size = 160, vertical = false, emissive = 0x8a6420, night = [0.1, 1.0], metal = 0.85, brush = null, stroke = 0 } = {}) {
  // brush: 'BRUSH' | 'KAI' → 书法字（字体就绪后重绘，见 03-textures loadBrushFonts）
  const t = vertical ? text.split('').join('\n') : text, fam = brush === 'KAI' ? KAI : brush ? BRUSH : FONT;
  const c = textCanvas(t, { size, color, bg: null, pad: brush ? 24 : 12, weight: brush ? 400 : weight, border: null, font: brush ? fam.split(',').slice(1).join(',') : FONT, stroke });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = MAX_ANISO;
  if (brush) brushCanvasJob(c, text, fam, [tx]);
  const m = mat(key, { map: tx, alphaTest: 0.45, metalness: metal, roughness: 0.3, emissive, emissiveMap: tx, side: THREE.DoubleSide });
  nightEmissive(m, night[0], night[1]);
  return { mat: m, aspect: c.width / c.height };
}
/* 竖直文字面板：中心 (x,y,z)，朝向法线 n，高 h */
function textPlane(text, x, y, z, n, h, opts = {}) {
  const { mat: m, aspect } = textMat(text, opts);
  const g = new THREE.PlaneGeometry(h * aspect, h);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1])));
  g.translate(x, y, z);
  const ms = mesh(g, m, { cast: true, receive: false }); ms.userData.noAO = true; return ms;
}
function faceDir(faces, dir, pick = 'longest', near) {
  let best = null, bs = -1e9;
  for (const f of faces) { if (f.y0 > 0 || f.hole) continue; const d = f.n[0] * dir[0] + f.n[1] * dir[1]; if (d < 0.85) continue;
    const sc = near ? -Math.hypot((f.a[0] + f.b[0]) / 2 - near[0], (f.a[1] + f.b[1]) / 2 - near[1]) : f.len; if (sc > bs) { bs = sc; best = f; } }
  return best;
}
function facePoint(f, t, out = 0) { return [f.a[0] + (f.b[0] - f.a[0]) * t + f.n[0] * out, f.a[1] + (f.b[1] - f.a[1]) * t + f.n[1] * out]; }
function zoneOf(id) { return { main: 'zone.teach', tech: 'zone.teach', hall: 'zone.teach', art: 'zone.teach', intl: 'zone.teach', senior3: 'zone.teach', old1: 'zone.teach', library: 'zone.teach', staff: 'zone.teach', gym: 'zone.sport', canteen: 'zone.life' }[id] || 'zone.life'; }
function bRoot(key, extra) { const c = CONFIG.buildings[key]; registerPart({ id: 'b.' + key, parent: zoneOf(key), name: c.name, category: '建筑', ...extra }); return 'b.' + key; }

function buildZones() {
  registerPart({ id: 'zone.teach', name: '教学区', category: '区域', basis: BASIS.MAP, desc: '主教学楼、科技楼、礼堂、图书馆、艺术楼、国际部、高三楼、1 号楼、教工活动中心（地图轮廓）。' });
  registerPart({ id: 'zone.sport', name: '运动区', category: '区域', basis: BASIS.MAP, desc: '操场（400 m 跑道 + 足球场）、体育馆、篮球/排球/网球/羽毛球场、器材房、灯杆。' });
  registerPart({ id: 'zone.life', name: '生活区', category: '区域', basis: BASIS.MAP, desc: '食堂、学生宿舍、小卖部及附属建筑。' });
  registerPart({ id: 'zone.garden', name: '园林与雕塑', category: '区域', basis: BASIS.MAP, desc: '明心亭园林、雷锋雕像、车向忱雕像、青春时代、爱因斯坦门、老校门、学子广场、升旗台。' });
  registerPart({ id: 'zone.ground', name: '道路、绿化与围墙', category: '区域', basis: BASIS.MAP, desc: '校内道路（地图 path*）、城市道路（street*）、草坪与树木、围墙（boundary）、主校门。' });
  registerPart({ id: 'zone.city', name: '校外环境（背景）', category: '区域', basis: BASIS.PHOTO, desc: '西侧黄河南大街、南侧城市道路，校外 7–25 层住宅（背景，可隐藏）。' });
}

/* —————————————— 主教学楼 —————————————— */
function buildMainBuilding() {
  const C = CONFIG.buildings.main, P = WP(C.poly), my = 870, fh = C.fh;
  const id = bRoot('main', { basis: BASIS.PHOTO,
    desc: `依据：实拍照片 O001 L013 L014 L017 L021（外观）、L018 L016 L015 L012 L020（室内）；尺寸推定。位于操场正北，南立面朝操场（地图轮廓挤出）。v10 实景核对（航拍 vjshi_40s 东南俯视、bili_3s 自主楼屋顶向东）：东端向南凸出的附楼为 ${C.eastStep ? C.eastStep.floors : C.floors} 层，比主体低 2 层（原模型与主体同高，已修正）。米黄色石材干挂外墙、板缝网格清晰；东段主体 ${C.floors} 层（L013 O001 数窗行），中央塔楼约 ${C.towerFloors} 层到拱券顶（L014 L021：顶部半圆拱券框住蓝色玻璃穹顶，中部外凸弧形青色玻璃幕墙 + 每层白色栏板，底层玻璃门主入口 + 雨棚）；西段 4–5 层退台跌落（L014 左侧）；深青灰框三联窗成组、竖向窗间墙较宽，每层石材腰线；东段女儿墙上立金色单字“辽宁省实验中学”（L013 L017）；屋顶卫星锅与天线架（L017）。主入口内为两层通高大厅（可进入，见“主楼大厅”）。`,
    craft: '钢筋混凝土框架结构；外墙石材干挂（见构造剖面“石材干挂幕墙构造”）；断桥铝合金窗。' });
  const xs = s => mxToX(s, my);
  const tx0 = xs(C.tower.mx0), tx1 = xs(C.tower.mx1);
  const splits = C.westSteps.map(s => ({ x0: s.mx0 ? xs(s.mx0) : -1e4, x1: xs(s.mx1), floors: s.floors }));
  const cwM = Math.min(11, (tx1 - tx0) * 0.42) / 2 + 1.0, xcM = (tx0 + tx1) / 2;
  splits.unshift({ x0: xcM - cwM, x1: xcM + cwM, floors: C.towerFloors - 1 });   // 塔楼中段顶层后退一层（券洞内露出穹顶，L014 L021）
  splits.push({ x0: tx0, x1: tx1, floors: C.towerFloors });
  if (C.eastStep) splits.push({ x0: C.eastStep.x0, x1: 1e4, floors: C.eastStep.floors });   // v10 实景核对：东端向南凸出的附楼 4 层（航拍 vjshi_40s、bili_3s）
  const H = C.floors * fh, HT = C.towerFloors * fh;
  const towerS = (f) => f.slab.x0 >= tx0 - 0.1 && f.slab.x1 <= tx1 + 0.1 && f.n[1] > 0.8 && !f.cut;
  // v14 门窗分区（实拍 L013 L014 O004）：E = 南立面塔楼以东主体；W = 南立面塔楼以西；T = 塔楼正面两翼；N = 其余立面（无清晰照片，沿用原窗位）
  const wTower = tx1 - tx0, eX = C.eastStep ? C.eastStep.x0 : 1e4;
  const regionOf = (f) => { if (towerS(f)) return 'T'; const fx = (f.a[0] + f.b[0]) / 2; if (f.n[1] > 0.8 && !f.cut && f.len > 5) { if (fx > tx1 && fx < eX) return 'E'; if (fx < tx0) return 'W'; } return 'N'; };
  const FR = 0x2c4a45, HD = 0x6f8382;   // 墨绿窗框 / 灰绿金属窗楣
  const WB = { h: 2.05, sill: 0.95, frame: FR, hood: HD, trimColor: 0xd9ccb3, surround: false, tint: [0.56, 0.64, 0.62] };
  const res = buildMass({ id, poly: P, floors: C.floors, fh, splits, wall: M.beige, trim: M.beigeTrim, parapet: 1.2,
    wins: [
      { ...WB, region: 'E', hoodOn: true, w: 2.7, bay: 7.8, pair: true, gap: 3.35, cols: 4, rowsAt: [0.3, 0.74], hoodBox: 0.34 },
      { ...WB, region: 'E', hoodOn: false, w: 2.7, bay: 7.8, pair: true, gap: 3.35, cols: 4, rowsAt: [0.3, 0.74] },
      { ...WB, region: 'W', hoodOn: true, w: 1.6, bay: 6.1, pair: true, gap: 2.4, cols: 2, rowsAt: [0.74], hoodBox: 0.34 },
      { ...WB, region: 'W', hoodOn: false, w: 1.6, bay: 6.1, pair: true, gap: 2.4, cols: 2, rowsAt: [0.74] },
      { ...WB, region: 'T', hoodOn: true, w: 1.7, cols: 2, rowsAt: [0.74], hoodBox: 0.34, slotsFn: (len) => [len * 0.27, len * 0.73] },
      { ...WB, region: 'N', hoodOn: true, w: 2.35, bay: 3.9, cols: 3, rowsAt: [0.74], hoodBox: 0.34 }],
    winDesc: 'v14（对照实拍 L013 L014 O004 重做）：墨绿色窗框，窗上方为灰绿色金属窗楣盒，窗洞无浅色窗套、只有一道薄窗台石；玻璃偏深、可见室内白色窗帘，夜间随机约 40 % 亮灯。南立面东段：每开间两樘宽窗并排（每樘约 2.7 × 2.05 m，4 列 × 3 排分格，两窗间为窄窗间墙、开间之间为宽墙垛，L013 O004）；次顶层窗上方为一道通长石材挑檐线、顶层窗上方为通长深色金属带（L013）。塔楼以西：每开间两樘窄窗（约 1.6 m 宽，L014）。塔楼弧形窗带两侧各两列单窗（L014）。北、东、西立面没有清晰照片，沿用原窗位（约 2.35 m 宽三扇窗），只换成同一套框色与窗楣。开间、窗宽由照片按层高 3.6 m 折算，属推定。',
    doorMat: mat('glass', { color: 0x1c2627, roughness: 0.15, metalness: 0.6 }),
    doors: [{ dir: [0, 1], near: [(tx0 + tx1) / 2, -80], w: 9.6, h: 3.4, canopy: false }, { dir: [0, -1], near: [xs(545), -112], w: 3, h: 3 }, { dir: [-1, 0], w: 2.4, h: 2.9 }],
    skipWin: (f) => false,
    winFilter: (f, fl, u, sp) => { const r = regionOf(f); if (r !== sp.region) return false;
      if (r === 'T') return !(f.slab.x0 < xcM && f.slab.x1 > xcM) && fl <= C.towerFloors - 2;   // 只在弧形窗带两侧的翼墙上开窗，中段（幕墙）不开
      const plain = r === 'E' ? fl >= f.f1 - 2 : r === 'W' ? fl >= f.f1 - 1 : false;   // 次顶层/顶层不设窗楣盒（改为通长挑檐线 + 深色带）
      return sp.hoodOn === !plain; },
    wallDesc: '米黄色石材干挂板，1200 × 600 mm 板块，板缝深色网格（实拍照片）。', register: true, compBasis: BASIS.PHOTO });
  // 南立面塔楼段（最南面）
  const tf = res.faces.filter(towerS).sort((a, b) => b.len - a.len)[0];
  const extra = [], glassG = [], tealG = [], rails = [], bandG = [], doorFr = [];
  // v14：东段/西段南立面——次顶层窗上通长石材挑檐线、顶层窗上通长深色金属带（L013 L014）
  for (const f of res.faces) { const r = regionOf(f); if (r !== 'E' && r !== 'W') continue; if (f.y0 > 0 || f.f1 < 3) continue;
    const yT = (f.f1 - 1) * fh;
    extra.push(edgeBox(f.a, f.b, f.n, 0, 0.2, yT - 0.5, yT - 0.06, 0), edgeBox(f.a, f.b, f.n, 0, 0.26, yT - 0.06, yT + 0.06, 0));
    bandG.push(edgeBox(f.a, f.b, f.n, 0, 0.05, yT + WB.sill + WB.h + 0.02, yT + WB.sill + WB.h + 0.36, 0)); }
  let spG = [], frG = [];
  if (tf) {
    const zf = (tf.a[1] + tf.b[1]) / 2, xc = (tx0 + tx1) / 2, wT = tx1 - tx0;
    buildMainHall(id, xc, zf);   // 主楼大厅（可进入，15b-mainhall.js）
    // v5（对照 L014 L021）：塔楼正面中部一段浅弧形外凸玻璃幕墙（弦长约 0.42 塔宽、凸出约 1.3 m，弦两端落在墙面上，不是独立圆柱）。
    // 1–(TB-2) 层每层 = 下部浅青灰铝栏板（层间水平带）+ 上部窗带（深青灰竖梃 + 横档，玻璃带窗帘/反光）；第 TB-1 层为弧形石材实墙带；两侧石材竖向墙垛
    const chord = Math.min(11, wT * 0.42), sag = 1.3, R = (chord * chord / 4 + sag * sag) / (2 * sag), zc = zf + sag - R, ha = Math.asin(chord / 2 / R);
    const TB = C.towerFloors - 1, kTop = TB - 1, arcLen = 2 * ha * R, a0 = Math.PI / 2 - ha, a1 = Math.PI / 2 + ha;
    const arcCyl = (r, y0, y1) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 48, 1, true, -ha, 2 * ha); g.translate(xc, (y0 + y1) / 2, zc); return g; };   // θ 从 +Z 起算
    for (let k = 1; k < kTop; k++) {
      const yk = k * fh, ys0 = yk + 1.3;
      spG.push(arcCyl(R + 0.06, yk - 0.05, ys0));                      // 层间栏板（浅青灰铝板）
      tealG.push(arcCyl(R - 0.06, ys0, yk + fh - 0.05));                // 窗带玻璃
      frG.push(arcSolid(xc, zc, R - 0.08, R + 0.1, a0, a1, ys0 - 0.02, ys0 + 0.06, 48),            // 窗带下框
               arcSolid(xc, zc, R - 0.08, R + 0.1, a0, a1, yk + fh - 0.12, yk + fh - 0.04, 48),    // 窗带上框
               arcSolid(xc, zc, R - 0.08, R + 0.04, a0, a1, yk + fh - 0.62, yk + fh - 0.58, 48));  // 上悬窗横档
      rails.push(arcSolid(xc, zc, R + 0.04, R + 0.14, a0, a1, yk - 0.06, yk + 0.02, 48));           // 栏板底部白色收边
    }
    // 竖梃：约 1.2 m 一根，贯通 1–(TB-2) 层
    const nM = Math.max(6, Math.round(arcLen / 1.2));
    for (let i = 0; i <= nM; i++) { const a = a0 + (a1 - a0) * i / nM, ca = Math.cos(a), sa = Math.sin(a), px = xc + ca * R, pz = zc + sa * R;
      const g = B(-0.045, 0.045, fh, kTop * fh, -0.07, 0.11); g.rotateY(Math.atan2(ca, sa)); g.translate(px, 0, pz); frG.push(g); }
    // 顶部弧形石材实墙带（第 TB-1 层，L014 穹顶拱券下方）+ 底层入口上方弧形楼板
    extra.push(arcSolid(xc, zc, R - 0.4, R + 0.08, a0, a1, kTop * fh - 0.05, TB * fh, 48), arcSolid(xc, zc, R - 0.4, R + 0.2, a0, a1, fh - 0.2, fh + 0.05, 48));
    M.bayGlass.map.repeat.set(arcLen / 2.4, 0.5); M.bayGlass.emissiveMap.repeat.set(arcLen / 2.4, 0.5);
    // 两侧实墙石材竖向墙垛（与弧形幕墙同深，框住幕墙）
    for (const s of [-1, 1]) extra.push(RB(xc + s * (chord / 2 + 0.3) - 0.75, xc + s * (chord / 2 + 0.3) + 0.75, 0, HT + 2.6, zf - 0.2, zf + 1.45, 0.05));
    // 主入口雨棚 + 柱
    // v14（L014）：雨棚改为前缘外凸的弧形石材檐板（弦长约 14 m、外凸约 2.4 m，檐口高约 0.9 m），由 4 根方柱支承；底层为退入的深色玻璃门，墨绿门框分格
    { const cwC = 7.0, dC = 4.2, sagC = 2.4, Rc = (cwC * cwC + sagC * sagC) / (2 * sagC), haC = Math.asin(cwC / Rc), shp = new THREE.Shape();
      shp.moveTo(-cwC - 1.2, 0); shp.lineTo(-cwC - 1.2, -dC); shp.lineTo(-cwC, -dC);
      for (let i = 0; i <= 32; i++) { const a = -haC + 2 * haC * i / 32; shp.lineTo(Math.sin(a) * Rc, -(dC + Math.cos(a) * Rc - (Rc - sagC))); }
      shp.lineTo(cwC + 1.2, -dC); shp.lineTo(cwC + 1.2, 0); shp.lineTo(-cwC - 1.2, 0);
      const cg = new THREE.ExtrudeGeometry(shp, { depth: 0.9, bevelEnabled: false }); cg.rotateX(-Math.PI / 2); cg.translate(xc, 3.75, zf); extra.push(cg);
      const lip = new THREE.ExtrudeGeometry(shp, { depth: 0.12, bevelEnabled: false }); lip.rotateX(-Math.PI / 2); lip.scale(1.012, 1, 1.03); lip.translate(xc * (1 - 1.012), 0, zf * (1 - 1.03)); lip.translate(xc, 4.65, zf); extra.push(lip);
      for (const fx of [-0.78, -0.3, 0.3, 0.78]) { const a = fx * haC, px = xc + Math.sin(a) * (Rc - 0.6), pz = zf + dC + Math.cos(a) * (Rc - 0.6) - (Rc - sagC); extra.push(RB(px - 0.36, px + 0.36, 0, 3.75, pz - 0.36, pz + 0.36, 0.04)); }
      // 入口玻璃门的墨绿门框：竖梃约 1.6 m 一根 + 2.45 m 处横档 + 上下框
      const dw = 9.6, dh = 3.4, zD = zf + 0.07; for (let i = 0; i <= 6; i++) { const u = xc - dw / 2 + dw * i / 6; doorFr.push(B(u - 0.04, u + 0.04, 0, dh, zD, zD + 0.08)); }
      doorFr.push(B(xc - dw / 2, xc + dw / 2, 2.42, 2.5, zD, zD + 0.08), B(xc - dw / 2, xc + dw / 2, dh - 0.07, dh, zD, zD + 0.08), B(xc - dw / 2, xc + dw / 2, 0, 0.06, zD, zD + 0.08));
      for (const i of [1, 3, 5]) { const u = xc - dw / 2 + dw * i / 6; doorFr.push(B(u - 0.5, u - 0.44, 0.95, 1.25, zD + 0.08, zD + 0.13), B(u + 0.44, u + 0.5, 0.95, 1.25, zD + 0.08, zD + 0.13)); } }
    extra.push(RB(xc - 10, xc + 10, 0, 0.16, zf, zf + 8, 0.03), RB(xc - 8.5, xc + 8.5, 0.16, 0.32, zf, zf + 6.8, 0.03), RB(xc - 7, xc + 7, 0.32, 0.48, zf, zf + 5.6, 0.03));
    // 顶部（L014 L017 L021）：塔楼整体顶部女儿墙升至 HT+2.6，中段为带半圆券洞的石材顶框，券洞内露出后退的蓝色玻璃穹顶
    const cw = chord / 2 + 1.0, Ra = Math.min(cw - 0.7, 5.6), ys = HT - 3.6, hwT = wT / 2 - 0.2;
    const sh = new THREE.Shape([new THREE.Vector2(-hwT, HT), new THREE.Vector2(-cw, HT), new THREE.Vector2(-cw, ys - 0.6), new THREE.Vector2(cw, ys - 0.6), new THREE.Vector2(cw, HT), new THREE.Vector2(hwT, HT), new THREE.Vector2(hwT, HT + 2.6), new THREE.Vector2(-hwT, HT + 2.6)]);
    const hole = new THREE.Path(); hole.moveTo(Ra, ys); hole.absarc(0, ys, Ra, 0, Math.PI, false); hole.lineTo(Ra, ys); sh.holes.push(hole);
    const arch = new THREE.ExtrudeGeometry(sh, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1, curveSegments: 40 });
    arch.translate(xc, 0, zf - 0.5); extra.push(arch);
    { const ring = new THREE.TorusGeometry(Ra + 0.12, 0.16, 8, 48, Math.PI); ring.translate(xc, ys, zf + 0.95); frG.push(ring); }   // 券口深灰金属收边（L014）
    // v5：穹顶加大（底半径约 1.3 倍券洞半径，顶点高出塔顶女儿墙约 1.8 m，L014），颜色青蓝；坐落在后退一层的中段屋面鼓座上，从券洞露出
    const Rd = Ra * 1.3, Hd = HT + 4.4 - (ys + 0.6), zd = zf - 0.6 - Rd - 0.3, yt = ys + 0.6;
    extra.push(cyl(Rd + 0.25, Rd + 0.35, 1.2, xc, yt - 1.2, zd, 48));                               // 石材鼓座
    const dome = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(Rd, Hd, Rd); dome.translate(xc, yt, zd); glassG.push(dome);
    const ribs = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10 * Math.PI / 2; pts.push(new THREE.Vector3(xc + Math.cos(a) * Math.cos(t) * (Rd + 0.04), yt + Math.sin(t) * (Hd + 0.04), zd + Math.sin(a) * Math.cos(t) * (Rd + 0.04))); }
      ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.05, 4)); }
    for (const t of [0.35, 0.7]) { const r = Rd * Math.cos(t * Math.PI / 2) + 0.04, y = yt + Hd * Math.sin(t * Math.PI / 2); const ring = new THREE.TorusGeometry(r, 0.04, 4, 48); ring.rotateX(Math.PI / 2); ring.translate(xc, y, zd); ribs.push(ring); }
    frG.push(...ribs);
    frG.push(cyl(0.35, 0.5, 0.5, xc, yt + Hd - 0.12, zd, 12));
    NIGHT_SPOTS.push({ pos: [xc, 0.5, zf + 22], target: [xc, 18, zf], color: 0xffe2b8, intensity: 120, angle: 0.45, dist: 70 });
  }
  // 金色单字（东段女儿墙上，L013：七个字分立、间距大，各有背架）
  const gx0 = xs(C.goldTextMx[0]), gx1 = xs(C.goldTextMx[1]);
  const southFaces = res.faces.filter(f => f.n[1] > 0.8 && f.y0 === 0 && (f.a[0] + f.b[0]) / 2 > gx0 && (f.a[0] + f.b[0]) / 2 < gx1);
  let goldMesh = null;
  if (southFaces.length) {
    const f = southFaces.sort((a, b) => b.len - a.len)[0], z = (f.a[1] + f.b[1]) / 2;
    const txt = '辽宁省实验中学', hC = 3.2, g = new THREE.Group(), sup = [];
    for (let i = 0; i < txt.length; i++) {
      const cx = lerp(gx0 + 2, gx1 - 2, i / (txt.length - 1));
      g.add(textPlane(txt[i], cx, H + 1.25 + hC / 2, z - 0.15, [0, 1], hC * 1.2, { color: '#e2bb5c', weight: 900, brush: 'BRUSH', stroke: 0.03 }));
      sup.push(B(cx - 1.4, cx + 1.4, H + 1.2, H + 1.32, z - 0.6, z - 0.3), B(cx - 1.1, cx - 1.02, H + 1.2, H + 1.2 + hC, z - 0.45, z - 0.37), B(cx + 1.02, cx + 1.1, H + 1.2, H + 1.2 + hC, z - 0.45, z - 0.37), tube([cx, H + 1.2 + hC * 0.8, z - 0.4], [cx, H + 1.2, z - 2.2], 0.04, 5));
    }
    g.add(mesh(merge(sup), M.steelDark)); goldMesh = g;
    NIGHT_SPOTS.push({ pos: [(gx0 + gx1) / 2, H - 2, z + 16], target: [(gx0 + gx1) / 2, H + 3, z], color: 0xffe0a8, intensity: 60, angle: 0.6, dist: 70 });
  }
  // 卫星接收锅（屋顶西侧）
  const wx = xs(495), wz = MW(495, 870)[1] - 4, yr = 5 * fh;
  const dishG = []; { const d = new THREE.SphereGeometry(1.6, 24, 8, 0, Math.PI * 2, 0, 0.6); d.rotateX(-Math.PI / 2 - 0.7); d.translate(wx, yr + 2.6, wz); dishG.push(d);
    dishG.push(tube([wx, yr, wz], [wx, yr + 2.0, wz], 0.1), tube([wx, yr + 2.6, wz], [wx, yr + 3.8, wz + 1.5], 0.03), RB(wx - 0.8, wx + 0.8, yr, yr + 0.3, wz - 0.8, wz + 0.8, 0.03)); }
  // 天线架（L017：屋顶格构天线塔架）
  const ant = [];
  for (const [ax, ay, az, hh] of [[xs(505) + 2, H, -100, 5.5], [xs(640), H, -100, 4.2]]) {
    for (const [ox, oz] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) ant.push(tube([ax + ox, ay, az + oz], [ax + ox * 0.5, ay + hh, az + oz * 0.5], 0.04, 5));
    for (let k = 1; k <= 4; k++) { const y = ay + hh * k / 4.2, sc = 0.6 * (1 - 0.5 * k / 4.2); ant.push(B(ax - sc, ax + sc, y - 0.03, y + 0.03, az - sc, az + sc)); }
    ant.push(tube([ax, ay + hh, az], [ax, ay + hh + 2, az], 0.03, 5), tube([ax - 0.8, ay + hh + 1.2, az], [ax + 0.8, ay + hh + 1.2, az], 0.02, 4));
  }
  dishG.push(...ant);
  reg(id + '.tower', id, '中央塔楼：拱券 / 弧形幕墙 / 层间栏板 / 主入口', grp(mesh(merge(extra), M.beigeTrim), mesh(merge(tealG), M.bayGlass, { cast: false }), spG.length ? mesh(merge(spG), M.spandrel) : null, frG.length ? mesh(merge(frG), M.aluDark) : null, bandG.length ? mesh(merge(bandG), mat('windowFrame', { color: HD, roughness: 0.5, metalness: 0.3 }), { cast: false }) : null, doorFr.length ? mesh(merge(doorFr), mat('windowFrame', { color: FR, roughness: 0.45, metalness: 0.3 }), { cast: false }) : null, rails.length ? mesh(merge(rails), M.white) : null),
    { basis: '实拍照片 L014 L017 L021', desc: `南立面中部偏西的中央塔楼（约 ${C.towerFloors} 层到拱券顶，比东段高 2 层）：顶部半圆形石材拱券（深灰金属券口）框住青蓝色玻璃穹顶；塔楼正面中部为一段浅弧形外凸玻璃幕墙（凸出约 1.3 m，弦两端落在墙面，2–${C.towerFloors - 2} 层），每层下部为浅青灰铝栏板、白色收边，上部为深青灰竖梃分格的窗带；幕墙顶部一层为弧形石材实墙带；左右两侧为实墙石材竖向墙垛，墙垛外侧各一列单窗；底层一排玻璃门主入口 + 雨棚、台阶（L014 L017 L021）。尺寸推定。`, craft: MATLIB.curtainGlass.craft, material: ['beigeStone', 'curtainGlass', 'aluDark', 'coating'] });
  reg(id + '.dome', id, '蓝色玻璃穹顶', mesh(merge(glassG), M.blueGlass, { cast: false }), { basis: BASIS.PHOTO, desc: '塔楼顶部被半圆拱券框住的青蓝色玻璃穹顶（L014 偏青绿），底半径约为券洞的 1.3 倍、顶点高出塔顶女儿墙约 1 m，16 道钢肋 + 2 道环肋网壳，坐落在石材鼓座上（实拍照片 L014 L021）。', craft: MATLIB.blueGlass.craft, material: ['blueGlass', 'beigeStone'] });
  if (goldMesh) reg(id + '.gold', id, '金色大字“辽宁省实验中学”', goldMesh, { basis: '实拍照片 L013 L017 O004', desc: '东段屋顶女儿墙上 7 个分立的金色立体单字（字高约 3.2 m），各有钢背架，夜间受射灯照亮（L013 L017 O004）；尺寸推定。', craft: MATLIB.gold.craft, material: ['gold', 'steelPaint'] });
  reg(id + '.dish', id, '卫星接收锅与天线架', mesh(merge(dishG), M.white), { basis: '实拍照片 L017 L014', desc: '屋顶西侧卫星接收锅（L014 L017）与两座格构天线架（L017）；尺寸推定。', craft: '支架锚固于屋面结构，做防水台。', material: ['coating'] });
  return res;
}

/* —————————————— 科技楼（玻璃幕墙 + 筒形穹顶中庭） —————————————— */
const ATRIUM = {};
function buildTech() {
  const C = CONFIG.buildings.tech, P = WP(C.poly), fh = C.fh, H = C.floors * fh;
  const id = bRoot('tech', { basis: BASIS.PHOTO,
    desc: `v10 实景核对（2022 航拍 vjshi_40s/48s、2019 航拍 bili_53s）：外墙为米黄色小块面砖，南立面西端竖排金色大字 + 一道通高绿色玻璃窗缝，中段 ${C.strips} 道竖向通高绿色玻璃窗带（2 层至顶层下）、窗带之间为面砖墙垛，东段与东/西/北立面为规则方窗，顶层一圈横向窗带；屋顶中部为南北向筒形玻璃采光顶（卫星图：拱形端面朝南），周边设空调外机（原 v9 模型为通体玻璃幕墙，已按实景修正）。层数暂按 ${C.floors} 层（实景看似 6–7 层，待确认）。内部为大型钢框架玻璃筒形穹顶中庭，层层半圆形挑台环绕（仰拍照片），可进入查看。v9（用户确认）：与主教学楼之间为三楼悬空连廊（见“主教学楼—科技楼悬空连廊”），连廊下为道路。`,
    craft: '框架结构；单元式玻璃幕墙 + 石材装饰框；中庭钢拱 + 夹胶玻璃屋面。' });
  // 中庭：主体方块中心
  const box = clipPolyZ(orthoSnap(cleanPoly(P)), -1e4, MW(612, 815)[1]);
  const bb = polyBBox(box), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2, aw = C.atrium.w / 2, ad = C.atrium.d / 2;
  const hole = [[cx - aw, cz - ad], [cx + aw, cz - ad], [cx + aw, cz + ad], [cx - aw, cz + ad]];
  Object.assign(ATRIUM, { cx, cz, aw, ad, H });
  // v10：南立面（法线朝南的最长边）中段 stripZone（自西向东的比例）为竖向通高玻璃窗带区，区内 2 层—顶层下不开普通方窗
  const PB = polyBBox(P), SX = (() => { const v = P.filter(q => q[1] > PB.z1 - 2.5).map(q => q[0]); return [Math.min(...v), Math.max(...v)]; })();   // 南立面东西范围（可能由数段共线边组成）
  const southF = (f) => f.n[1] > 0.9 && !f.hole && Math.max(f.a[1], f.b[1]) > PB.z1 - 2.5;
  const tAlongWE = (f, u) => { const x = f.a[0] + (f.b[0] - f.a[0]) * u / f.len; return (x - SX[0]) / (SX[1] - SX[0]); };
  const inStrip = (f, u) => southF(f) && (() => { const t = tAlongWE(f, u); return t > C.stripZone[0] - 0.02 && t < C.stripZone[1] + 0.02; })();
  const res = buildMass({ id, poly: P, floors: C.floors, fh, wall: M.beigeTile, trim: M.beigeTrim, parapet: 1.2, holes: [hole], beltH: 0.3, beltD: 0.1,
    win: { w: 1.8, h: 2.0, sill: 0.95, bay: 4.2, frame: 0x2d4b47, trimColor: 0xd8cbad, surround: false, transom: 0.6 },
    winFilter: (f, fl, u) => !f.hole && !(inStrip(f, u) && fl >= 1 && fl < C.floors - 1) && !(southF(f) && tAlongWE(f, u) < 0.1),
    doors: [{ dir: [-1, 0], w: 4.5, h: 3.6 }, { dir: [0, -1], w: 4, h: 3.6 }], compBasis: '航拍 vjshi_40s/48s、bili_53s',
    wallDesc: '米黄色小块外墙面砖（约 100 × 100 mm 方格），每层设米黄石材腰线（v10 实景核对：航拍 vjshi_40s/48s、bili_53s）。',
    winDesc: '深绿灰色铝框方窗（每开间一樘），顶层一圈；南立面中段 2 层—顶层下改为竖向通高绿色玻璃窗带（见“南立面竖向玻璃窗带”）。' });
  // 南立面竖向通高绿色玻璃窗带 + 墙垛（v10）
  const fins = [], stripG = [];
  for (const f of res.faces) {
    if (!southF(f)) continue;
    const fx0 = Math.min(f.a[0], f.b[0]), fx1 = Math.max(f.a[0], f.b[0]), xw = SX[0], L = SX[1] - SX[0], zAt = (x) => f.a[1] + (f.b[1] - f.a[1]) * (x - f.a[0]) / (f.b[0] - f.a[0]), z = (f.a[1] + f.b[1]) / 2 + f.n[1] * 0.06;
    const xa = xw + L * C.stripZone[0], xb = xw + L * C.stripZone[1], pitch = (xb - xa) / C.strips, sw = pitch * 0.5, y0 = fh + 0.4, y1 = (C.floors - 1) * fh - 0.4;
    const inF = (x) => x > fx0 + 0.3 && x < fx1 - 0.3;
    for (let k = 0; k < C.strips; k++) { const xc = xa + pitch * (k + 0.5); if (!inF(xc)) continue;
      stripG.push(wallQuad([xc - sw / 2, z], [xc + sw / 2, z], y0, y1, [0, 1]));
      for (let j = 1; j < 6; j++) stripG.push(B(xc - sw / 2, xc + sw / 2, y0 + (y1 - y0) * j / 6 - 0.04, y0 + (y1 - y0) * j / 6 + 0.04, z, z + 0.08)); }
    for (let k = 0; k <= C.strips; k++) { const xc = xa + pitch * k; if (inF(xc)) fins.push(B(xc - 0.35, xc + 0.35, 0, f.y1 + 1.2, zAt(xc) - 0.02, zAt(xc) + 0.4)); }
    // 西端：竖向通高窗缝（大字右侧）
    const xs2 = xw + L * 0.12; if (inF(xs2)) stripG.push(wallQuad([xs2 - 0.9, z], [xs2 + 0.9, z], fh * 0.3, (C.floors - 0.3) * fh, [0, 1]));
  }
  const stripM = mat('curtainGlass', { color: 0x2f6a58, roughness: 0.08, metalness: 0.55, envMapIntensity: 1.1 });
  reg(id + '.frame', id, '南立面竖向玻璃窗带与墙垛', grp(mesh(merge(fins), M.beigeTrim), mesh(merge(stripG), stripM, { cast: false })), { basis: '航拍 vjshi_40s/48s、bili_53s', desc: `v10 实景核对：南立面中段 ${C.strips} 道竖向通高深绿色玻璃窗带（2 层至顶层下，带横向分格），窗带之间为凸出的米黄石材墙垛；西端金色竖排大字右侧一道通高窗缝。`, craft: MATLIB.beigeStone.craft, material: ['beigeStone', 'curtainGlass'] });
  // —— 中庭内部 ——
  registerPart({ id: id + '.atrium', parent: id, name: '中庭（可进入）', category: '分组', basis: BASIS.PHOTO,
    view: { pos: [cx + 3.2, 1.7, cz + 9], target: [cx - 1.5, 14, cz - 9] },
    desc: '仰拍照片：钢框架玻璃筒形穹顶覆盖中庭，各层半圆形挑台/阳台层层环绕。此处中庭平面尺寸为推定。', craft: '钢拱吊装 → 檩条 → 玻璃安装；挑台为悬挑混凝土板 + 玻璃栏板。' });
  // 地面
  const floorG = [polyFlat(hole, 0.05)];
  for (let i = 0; i < 6; i++) floorG.push(RB(cx - 5 + (i % 3) * 5 - 0.9, cx - 5 + (i % 3) * 5 + 0.9, 0.05, 0.5, cz - 6 + Math.floor(i / 3) * 12 - 0.9, cz - 6 + Math.floor(i / 3) * 12 + 0.9, 0.06));   // 树池/坐凳
  reg(id + '.atrium.floor', id + '.atrium', '中庭地面与坐凳', mesh(merge(floorG), M.granite), { desc: '花岗岩地面，散布石材树池/坐凳。', craft: MATLIB.granite.craft });
  // 挑台：内轮廓为南北两端半圆的“跑道形”
  const slabs = [], rails = [], glassR = [];
  const iw = aw - 2.6, r = iw, straight = Math.max(0, ad - 2.6 - r);
  const stad = []; for (let i = 0; i <= 24; i++) { const a = Math.PI + Math.PI * i / 24; stad.push([cx + Math.cos(a) * r, cz - straight + Math.sin(a) * r]); }
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; stad.push([cx + Math.cos(a) * r, cz + straight + Math.sin(a) * r]); }
  for (let k = 1; k < C.floors; k++) {
    const y = k * fh;
    slabs.push(extrudePoly(hole, y - 0.35, y, { holes: [stad.slice().reverse()] }));
    const pl = [...stad, stad[0]];
    for (let i = 0; i < pl.length - 1; i++) {
      const a = pl[i], b = pl[i + 1];
      rails.push(tube([a[0], y + 1.1, a[1]], [b[0], y + 1.1, b[1]], 0.035, 6));
      if (i % 2 === 0) rails.push(tube([a[0], y, a[1]], [a[0], y + 1.1, a[1]], 0.025, 5));
      const g = wallQuad(a, b, y, y + 1.05, [0, 1]); glassR.push(g);
    }
  }
  reg(id + '.atrium.balcony', id + '.atrium', '环绕挑台与栏杆', grp(mesh(merge(slabs), M.white), mesh(merge(rails), M.stainless), mesh(merge(glassR), M.curtainClear, { cast: false })),
    { desc: `${C.floors - 1} 层环形挑台，平面为南北两端半圆的跑道形，玻璃栏板 + 不锈钢扶手（照片：层层半圆形挑台）。`, craft: '悬挑混凝土板；夹胶玻璃栏板 + 不锈钢扶手，高 1.1 m。', material: ['coating', 'stainless', 'curtainGlass'] });
  // 筒形穹顶（轴线南北）
  const vault = [], skin = [];
  const R = aw + 0.2, y0 = H + 0.4, len = 2 * ad + 0.4;
  for (let z = cz - ad; z <= cz + ad + 0.01; z += 3) { const pts = []; for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push(new THREE.Vector3(cx + Math.cos(a) * R, y0 + Math.sin(a) * R, z)); } vault.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.12, 6)); }
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; vault.push(tube([cx + Math.cos(a) * R, y0 + Math.sin(a) * R, cz - ad], [cx + Math.cos(a) * R, y0 + Math.sin(a) * R, cz + ad], 0.07, 5)); }
  vault.push(B(cx - aw - 0.5, cx - aw + 0.3, H, y0 + 0.2, cz - ad, cz + ad), B(cx + aw - 0.3, cx + aw + 0.5, H, y0 + 0.2, cz - ad, cz + ad));
  const sk = new THREE.CylinderGeometry(R - 0.05, R - 0.05, len, 32, 1, true, -Math.PI / 2, Math.PI); sk.rotateX(-Math.PI / 2); sk.translate(cx, y0, cz);
  // CylinderGeometry 以 +Z 为 θ=0：转到 XY 平面后半圆朝上
  skin.push(sk);
  for (const s of [-1, 1]) { const d = new THREE.CircleGeometry(R - 0.05, 24, 0, Math.PI); d.translate(cx, y0, cz + s * ad); skin.push(d); }
  const vgM = C.vaultGlass ? mat('curtainGlass', { color: C.vaultGlass, transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false }) : M.curtainClear;
  reg(id + '.atrium.vault', id + '.atrium', '钢框架玻璃筒形穹顶', grp(mesh(merge(vault), M.steelPaint), mesh(merge(skin), vgM, { cast: false })),
    { desc: `跨度约 ${(2 * R).toFixed(0)} m、长约 ${(2 * ad).toFixed(0)} m 的半圆筒形钢拱玻璃屋面（轴线南北，v10b 按卫星图量取尺寸，浅绿色玻璃），主拱间距 3 m，纵向檩条连接（照片：大型钢框架玻璃筒形穹顶）。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint', 'curtainGlass'] });
  INTERIOR_LIGHTS.push(new THREE.Vector3(cx, H - 2, cz));
  return res;
}

/* —————————————— 礼堂 —————————————— */
function buildHall() {
  const C = CONFIG.buildings.hall, P = WP(C.poly), H = C.hallHeight;
  const id = bRoot('hall', { basis: '实拍照片 L055–L057 + 官方示意图', desc: `依据：实拍照片 L055（红星与“1952”）、L056 L057（外墙修缮，可见米黄划格面砖）+ 官方 2025 开放日示意图（黄色古典山墙立面 + 坡屋顶 + 入口门廊）；尺寸推定。始建于 1952 年，学校中轴线上的核心建筑。米黄色划格面砖外墙；西侧主立面为三角形山墙，山墙中央大红五角星，其下“1952”；双坡屋顶（屋脊东西向）；主入口为四柱门廊 + 小山花。高大单层厅堂（檐口约 ${H} m）。主立面朝西为推断（入口道路在西侧，示意图亦为正立面朝道路）。`, craft: '框架/排架结构，大跨钢屋架；外墙面砖（划格）。' });
  const res = buildMass({ id, poly: P, floors: 1, fh: H, wall: M.beigeTile, trim: M.beigeTrim, parapet: 0.35, belts: false, equipment: false,
    win: { w: 1.6, h: 6.5, sill: 3.4, bay: 5.2, frame: 0x6a6f6e, trimColor: 0xe9dcc2, transom: 0.8 },
    winFilter: (f, fl, u) => !(f.n[0] < -0.85),
    doors: [{ dir: [-1, 0], w: 5, h: 4.2, canopy: false }], compBasis: '实拍照片 L055–L057' });
  res.meshes.roof.visible = false;
  const bb = polyBBox(orthoSnap(cleanPoly(P))), zc = (bb.z0 + bb.z1) / 2, hz = (bb.z1 - bb.z0) / 2, rise = 5.2, ov = 0.7, top = H + 0.35;
  // 双坡屋顶（屋脊沿 X）
  const roofG = []; for (const s2 of [-1, 1]) { const g = new THREE.BufferGeometry(); const zE = zc + s2 * (hz + ov), yE = top - ov * rise / hz;
    const pts = [[bb.x0 - ov, yE, zE], [bb.x1 + ov, yE, zE], [bb.x1 + ov, top + rise, zc], [bb.x0 - ov, top + rise, zc]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); const sl = Math.hypot(hz + ov, rise + ov * rise / hz), Lx = bb.x1 - bb.x0 + 2 * ov;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, Lx, 0, Lx, sl, 0, sl], 2)); g.setIndex(s2 > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); roofG.push(g); }
  // 山墙（东西两端三角）
  const gab = [];
  for (const x of [bb.x0, bb.x1]) { const sh = new THREE.Shape([new THREE.Vector2(-hz, 0), new THREE.Vector2(hz, 0), new THREE.Vector2(0, rise)]); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(x - (x === bb.x0 ? 0 : 0.5), top, zc); gab.push(g); }
  // 西立面山花线脚 + 檐口
  const cor = [];
  for (const s2 of [-1, 1]) { const g = boxGeo(0.7, 0.45, Math.hypot(hz + 0.6, rise) + 0.3); g.rotateX(s2 * Math.atan2(rise, hz)); g.translate(bb.x0 - 0.3, top + rise / 2 + 0.15, zc + s2 * hz / 2); cor.push(g); }
  cor.push(B(bb.x0 - 0.7, bb.x0 + 0.1, top - 0.5, top + 0.05, bb.z0 - 0.4, bb.z1 + 0.4));
  // 红五角星 + “1952”（山墙）
  const n = [-1, 0], sx = bb.x0 - 0.05;
  const sg = star5(2.0, 0.8, 0.3); sg.rotateY(-Math.PI / 2); sg.translate(sx, top + 2.0, zc);
  const t1952 = textPlane('1952', sx - 0.08, top - 1.6, zc, n, 1.6, { color: '#c8302a', key: 'redSign', weight: 800, emissive: 0x400000, night: [0, 0.4], metal: 0.2 });
  reg(id + '.star', id, '红色五角星与“1952”', grp(mesh(sg, M.redSign), t1952), { basis: '实拍照片 L055', desc: '西山墙中央大红五角星（直径约 4 m），其下红色“1952”（L055；照片中“1952”沿星下斜排，此处简化为水平）。', craft: MATLIB.redSign.craft, material: ['redSign'] });
  // 入口门廊：四柱 + 檐部 + 小山花
  const pw = 13, pd = 5, ph = 8.2, px0 = bb.x0 - pd, por = [];
  for (const k of [-1.5, -0.5, 0.5, 1.5]) { const z = zc + k * (pw / 4); por.push(cyl(0.45, 0.5, ph - 0.6, px0 + 0.8, 0.6, z, 20), RB(px0 + 0.15, px0 + 1.45, 0, 0.6, z - 0.65, z + 0.65, 0.03), RB(px0 + 0.2, px0 + 1.4, ph - 0.1, ph + 0.15, z - 0.6, z + 0.6, 0.03)); }
  por.push(RB(px0 - 0.2, bb.x0, ph + 0.15, ph + 1.3, zc - pw / 2 - 0.6, zc + pw / 2 + 0.6, 0.04));
  { const sh = new THREE.Shape([new THREE.Vector2(-pw / 2 - 0.6, 0), new THREE.Vector2(pw / 2 + 0.6, 0), new THREE.Vector2(0, 2.2)]); const g = new THREE.ExtrudeGeometry(sh, { depth: pd + 0.2, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(bb.x0, ph + 1.3, zc); por.push(g); }
  for (let k = 0; k < 3; k++) por.push(RB(px0 - 1.6 + k * 0.5, bb.x0, 0, 0.6 - k * 0.2, zc - pw / 2 - 1.2 + k * 0.3, zc + pw / 2 + 1.2 - k * 0.3, 0.02));
  const roofM = C.roofColor ? mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: C.roofColor, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }) : M.grayTile;
  reg(id + '.portico', id, '古典山墙、双坡屋顶与入口门廊', grp(mesh(merge(roofG), roofM), mesh(merge([...gab, ...cor]), M.beigeTile), mesh(merge(por), M.beigeTrim)),
    { basis: '官方示意图 + 实拍照片 L055 + 卫星图/航拍核对', desc: (C.roofColor ? 'v10 实景核对（卫星图 + 航拍 vjshi_16s/48s）：屋面为蓝色彩钢压型板（原模型为青灰瓦，已修正）；' : '青灰瓦；') + '双坡屋顶（屋脊东西向，坡高约 5 m）；东西两端三角山墙，西山墙带山花线脚；西立面四柱门廊（柱高约 7.6 m）+ 檐部 + 小山花 + 三级台阶（官方示意图：黄色古典山墙立面 + 坡屋顶 + 入口门廊）。尺寸推定。', craft: MATLIB.beigeTile.craft, material: [C.roofColor ? 'corrSteel' : 'grayTile', 'beigeTile', 'beigeStone'] });
  NIGHT_SPOTS.push({ pos: [bb.x0 - 20, 1, zc], target: [bb.x0, top + 1, zc], color: 0xffe2b8, intensity: 80, angle: 0.4, dist: 60 });
  return res;
}

/* —————————————— 艺术楼（红砖 + 蓝门 + 壁灯 + 藤蔓） & 后花园 P —————————————— */
function buildArt() {
  const C = CONFIG.buildings.art, P = WP(C.poly);
  const id = bRoot('art', { basis: '实拍照片 L022 L024 L027', desc: '依据：实拍照片 L022（红砖墙 + 花盆状壁灯 + 爬山虎）、L027（蓝色门板 + 白门）、L024（后花园木条墙挂字帖）；层数推定为 ' + C.floors + ' 层。红砖清水墙，顶部混凝土压顶；旁边 P（地图 green1）为其后花园。', craft: '框架结构，清水红砖外墙，混凝土压顶。' });
  const doorBlue = mat('trimBlue', { color: 0x2a5e9c, roughness: 0.5, metalness: 0.2 });
  const res = buildMass({ id, poly: P, floors: C.floors, fh: C.fh, wall: M.redBrick, trim: mat('concrete', { color: 0x9c9a94, roughness: 0.85 }), parapet: C.pitched ? 0.25 : 0.9, beltH: 0.18, equipment: !C.pitched,
    win: { w: 1.5, h: 1.9, sill: 0.95, bay: 3.6, frame: 0xf2f2ee, trimColor: 0xe8e4dc, surround: false },
    doors: [{ dir: [0, 1], w: 2.2, h: 2.8 }, { dir: [-1, 0], w: 2.2, h: 2.8 }], doorMat: doorBlue, compBasis: BASIS.PHOTO });
  if (C.pitched) pitchedRoof(id, C.floors * C.fh + 0.25, C.pitched, M.redBrick, '卫星图 + 航拍 bili_53s / vjshi_48s / vjshi_12s');
  // 壁灯
  const lamps = [], glow = [];
  const potG = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.12, 0.04], [0.2, 0.2], [0.23, 0.26], [0.2, 0.27]].map(([a, b]) => new THREE.Vector2(a, b)), 16), brk = [];
  for (const f of res.faces) { if (f.y0 > 0 || f.len < 8) continue; const n = Math.floor(f.len / 9); for (let k = 1; k <= n; k++) { const [x, z] = facePoint(f, k / (n + 1), 0.32); lamps.push(potG.clone().translate(x, 2.95, z)); const [wx, wz] = facePoint(f, k / (n + 1), 0.0); brk.push(tube([wx, 2.75, wz], [x, 2.98, z], 0.025, 5), tube([x, 2.2, z], [x, 2.95, z], 0.03, 5)); glow.push(new THREE.Vector3(x, 3.1, z)); } }
  const lampMesh = grp(mesh(merge(lamps), M.lampGlow, { cast: false }), mesh(merge(brk), M.steelDark, { cast: false }));
  const iv = ivyOnFaces(res.faces, f => !f.cut && f.len > 6 && rand() < 0.55, 9, 0.5);
  const g = grp(lampMesh, iv);
  for (const p of glow) addGlow(p.x, p.y, p.z, 1.4);
  reg(id + '.decor', id, '花盆状壁灯与攀援藤蔓', g, { basis: '实拍照片 L022', desc: '墙上花盆状（碗形）灯罩壁灯 + 铁艺托架（夜间点亮），爬山虎沿红砖墙与灯杆攀援（L022）。', craft: MATLIB.ivy.craft, material: ['led', 'ivy'] });
  // 后花园 P
  const G = cleanPoly(WP('green1')), gid = id + '.garden';
  registerPart({ id: gid, parent: id, name: '后花园（P）', category: '分组', basis: BASIS.PHOTO, desc: '地图 green1 多边形：艺术楼后花园，草坪、灌木、小径与挂字帖装饰的白墙（实拍照片）。' });
  const lawn = polyFlat(offsetPoly(G, -0.4), 0.06), edge = [];
  for (let i = 0; i < G.length; i++) edge.push(edgeBox(G[i], G[(i + 1) % G.length], edgeNormal(G, i), -0.4, 0, 0, 0.18, 0));
  reg(gid + '.lawn', gid, '草坪与路缘', grp(mesh(lawn, M.lawn, { cast: false }), mesh(merge(edge), M.kerb)), { desc: '草坪与石材路缘。', craft: MATLIB.grass.craft, material: ['grass', 'kerb'] });
  // 字帖白墙：沿花园北边
  const ni = G.map((_, i) => i).sort((a, b) => edgeNormal(G, a)[1] - edgeNormal(G, b)[1])[0];
  const a = G[ni], b = G[(ni + 1) % G.length], n = edgeNormal(G, ni);
  const wallG = [edgeBox(a, b, n, -0.9, -0.62, 0, 2.8, 0)], slat = [], frm = [];
  for (let y = 0.1; y < 2.75; y += 0.2) slat.push(edgeBox(a, b, n, -0.98, -0.9, y, y + 0.15, 0));
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), callG = [], nf = Math.floor(len / 1.6), mb = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]).negate(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-n[0], 0, -n[1]));
  for (let k = 0; k < nf; k++) { const t = (k + 0.5) / nf, hh = k % 2 ? 1.1 : 1.45, yc = k % 2 ? 1.35 : 1.55; const p = [a[0] + (b[0] - a[0]) * t - n[0] * 1.03, a[1] + (b[1] - a[1]) * t - n[1] * 1.03];
    const pg = new THREE.PlaneGeometry(0.75, hh); pg.applyMatrix4(mb); pg.translate(p[0], yc, p[1]); callG.push(pg);
    const fb = merge([B(-0.45, 0.45, -hh / 2 - 0.08, -hh / 2, -0.03, 0.03), B(-0.45, 0.45, hh / 2, hh / 2 + 0.08, -0.03, 0.03), B(-0.45, -0.38, -hh / 2, hh / 2, -0.03, 0.03), B(0.38, 0.45, -hh / 2, hh / 2, -0.03, 0.03)]); fb.applyMatrix4(mb); fb.translate(p[0] + n[0] * 0.02, yc, p[1] + n[1] * 0.02); frm.push(fb); }
  reg(gid + '.wall', gid, '木条墙与悬挂字帖（字帖幕墙）', grp(mesh(merge(wallG), M.white), mesh(merge(slat), M.wood), mesh(merge(frm), mat('wood', { color: 0x5a3a22, roughness: 0.6 })), mesh(merge(callG), M.callig, { cast: false })), { basis: '实拍照片 L024', desc: '后花园一面木条墙（横向木板条，缝隙约 5 cm），一幅幅书法字帖装入深色木框悬挂其上（L024“字帖幕墙”）；尺寸推定。', craft: '钢骨架 + 防腐木条横向挂装；字帖装裱入框挂装。', material: ['wood', 'coating'] });
  GARDEN_POLYS.push(G);
  return res;
}
const GARDEN_POLYS = [];

/* —————————————— v10 坡屋面（矩形分块：hip 四坡 / 双坡；分块实体相交自然形成斜沟） —————————————— */
function pitchedRoof(id, top, cfg, wallMat, basisTxt) {
  const ov = cfg.ov ?? 0.6, roofs = [], gables = [], fascia = [], byColor = new Map();
  const tri = (arr, a, b, c) => arr.push(...a, ...b, ...c);
  for (const r of cfg.rects) {
    const t = Math.tan((r.pitch ?? cfg.pitch) * Math.PI / 180), col = r.color ?? cfg.color;
    const alongX = (r.x1 - r.x0) >= (r.z1 - r.z0) ? (r.alongX ?? true) : (r.alongX ?? false);
    // 局部：u 沿屋脊，v 垂直屋脊
    const U0 = (alongX ? r.x0 : r.z0) - ov, U1 = (alongX ? r.x1 : r.z1) + (r.end === 'n' && !alongX ? 0 : ov), V0 = (alongX ? r.z0 : r.x0) - ov, V1 = (alongX ? r.z1 : r.x1) + ov;
    const hw = (V1 - V0) / 2, vc = (V0 + V1) / 2, yE = top - ov * t * 0.6, yR = yE + hw * t;
    const r0 = r.hip ? U0 + hw : U0, r1 = r.hip ? U1 - hw : U1;
    const W = (u, y, v) => alongX ? [u, y, v] : [v, y, u];
    const P = [];
    tri(P, W(U0, yE, V1), W(U1, yE, V1), W(r1, yR, vc)); tri(P, W(U0, yE, V1), W(r1, yR, vc), W(r0, yR, vc));
    tri(P, W(U1, yE, V0), W(U0, yE, V0), W(r0, yR, vc)); tri(P, W(U1, yE, V0), W(r0, yR, vc), W(r1, yR, vc));
    if (r.hip) { tri(P, W(U0, yE, V0), W(U0, yE, V1), W(r0, yR, vc)); tri(P, W(U1, yE, V1), W(U1, yE, V0), W(r1, yR, vc)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const uv = []; for (let i = 0; i < P.length; i += 3) uv.push(P[i], P[i + 2] + P[i + 1]); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); roofs.push(g); if (!byColor.has(col)) byColor.set(col, []); byColor.get(col).push(g);
    // 檐口封檐板
    for (const [a, b] of [[[U0, V0], [U1, V0]], [[U0, V1], [U1, V1]]]) { const p0 = W(a[0], yE, a[1]), p1 = W(b[0], yE, b[1]); fascia.push(B(Math.min(p0[0], p1[0]) - 0.05, Math.max(p0[0], p1[0]) + 0.05, yE - 0.3, yE, Math.min(p0[2], p1[2]) - 0.05, Math.max(p0[2], p1[2]) + 0.05)); }
    // 双坡端：三角山墙（墙体材质）
    if (!r.hip) for (const u of (r.end === 'n' ? [U0 + ov] : [U0 + ov, U1 - ov])) { const G = []; tri(G, W(u, top - 0.02, V0 + ov), W(u, top - 0.02, V1 - ov), W(u, yR - (ov * t), vc)); tri(G, W(u, top - 0.02, V1 - ov), W(u, top - 0.02, V0 + ov), W(u, yR - (ov * t), vc));
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(G, 3)); const uv2 = []; for (let i = 0; i < G.length; i += 3) uv2.push(G[i] + G[i + 2], G[i + 1]); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2)); gg.computeVertexNormals(); gables.push(gg); }
  }
  const roofMeshes = [...byColor].map(([col, gs]) => mesh(merge(gs), mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: col, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide })));
  reg(id + '.pitched', id, '彩钢坡屋面', grp(...roofMeshes, mesh(merge(fascia), M.white), gables.length ? mesh(merge(gables), wallMat) : null),
    { basis: basisTxt, desc: `v10 实景核对：${cfg.rects.length > 1 ? '主体四坡 + 翼楼双坡（屋面相交成斜沟）' : '四坡'}彩钢压型板屋面，坡度约 ${cfg.pitch}°，粉白色（卫星图与航拍中呈粉红/白色，日照面偏白），白色封檐板；原模型为平屋顶，已按实景修正。${cfg.rects.some(r => r.note) ? cfg.rects.filter(r => r.note).map(r => r.note).join('；') + '。' : ''}`, craft: '钢檩条/木屋架 + 彩涂压型钢板屋面，自攻钉固定；檐口封檐板 + 外天沟。', material: ['corrSteel', 'coating'] });
}

/* —————————————— 国际部 / 高三楼 / 教工活动中心 —————————————— */
function buildIntl() {
  const C = CONFIG.buildings.intl;
  const id = bRoot('intl', { basis: '实拍照片 L065–L067', desc: `依据：实拍照片 L065（红砖墙 + 浅蓝色檐口）、L066（墙边藤蔓、深绿窗框）、L067（入口：深色门框 + 红砖墙面 + 门前台阶，上方混凝土挑檐）；层数推定 ${C.floors} 层。`, craft: '框架结构，清水红砖外墙。' });
  const blue = mat('coating', { color: 0x9fc6dc, roughness: 0.6 });
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.redBrick, trim: M.coatingWarm, cornice: C.pitched ? null : blue, parapet: C.pitched ? 0 : 1.0, beltH: 0.2, equipment: !C.pitched,
    win: { w: 1.5, h: 2.0, sill: 0.9, bay: 3.6, frame: 0xf4f4f0, trimColor: 0xece6da, surround: false },
    doors: [{ dir: [0, 1], w: 3.4, h: 3, canopyDepth: 3.2 }, { dir: [-1, 0], w: 2.4, h: 3 }], doorMat: mat('glass', { color: 0x1d2326, roughness: 0.2, metalness: 0.6 }), corniceDesc: '浅蓝色檐口线脚（L065）。', compBasis: '实拍照片 L065–L067' });
  if (C.pitched) pitchedRoof(id, C.floors * C.fh, { ...C.pitched, color: C.pitched.color }, M.redBrick, '卫星图 + 航拍 vjshi_12s（正俯视 U 形）/ bili_53s / vjshi_48s');
  { const sv = _seed; _seed = 6606;   // v13：墙边藤蔓（L066）；独立随机种子，不影响其余随机摆放
    const iv = ivyOnFaces(res.faces, f => !f.cut && f.len > 6 && rand() < 0.5, 4.5, 0.35); _seed = sv;
    if (iv) reg(id + '.ivy', id, '墙边攀援藤蔓', iv, { basis: '实拍照片 L066', desc: '依据：实拍照片 L066「墙边秋纹」（国际部墙根与窗台上的藤蔓，秋季转橙红）；覆盖范围为推定（只做低矮、零星的几片）。', craft: MATLIB.ivy.craft, material: ['ivy'] }); }
  return res;
}
function buildSenior3() {
  const C = CONFIG.buildings.senior3;
  const id = bRoot('senior3', { basis: '用户确认 + 实拍照片 L031 L033', desc: `依据：用户确认（外墙为大块仿大理石板）+ 实拍照片 L031（米黄仿大理石板外墙、规则方窗）、L033（入口：平顶雨棚、暖粉色石材门头墙面、门前台阶与景石）；层数推定 ${C.floors} 层。`, craft: '框架结构，仿大理石板干挂/粘挂外墙。' });
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.marble, trim: M.coatingWarm, parapet: 1.0,
    win: { w: 1.6, h: 2.0, sill: 0.9, bay: 3.6, frame: 0xd9dde0, trimColor: 0xece9e2, surround: false, grid: 0, panes: 2 },
    doors: [{ dir: [0, 1], w: 3, h: 3, canopy: false }], wallDesc: '大块米黄仿大理石外墙板（约 1.2 × 1.2 m），浅色石纹，板缝明显（用户确认；L031）。', compBasis: '用户确认 + 实拍照片 L031' });
  const f = faceDir(res.faces, [0, 1]);
  if (f) {
    const [x, z] = facePoint(f, 0.5, 0), n = f.n, mb = new THREE.Matrix4().makeBasis(new THREE.Vector3(n[1], 0, -n[0]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1])).setPosition(x, 0, z);
    const pink = [B(-3.2, -1.75, 0, 4.4, 0, 0.12), B(1.75, 3.2, 0, 4.4, 0, 0.12), B(-3.2, 3.2, 3.3, 4.4, 0, 0.12)], can = [RB(-3.6, 3.6, 3.6, 3.85, 0, 3.0, 0.04)], st = [], cheek = [];
    for (let k = 0; k < 4; k++) st.push(RB(-2.4, 2.4, 0, 0.6 - k * 0.15, 0, 1.0 + k * 0.32, 0.02));
    cheek.push(RB(-3.2, -2.45, 0, 0.75, 0, 2.3, 0.03), RB(2.45, 3.2, 0, 0.75, 0, 2.3, 0.03));
    const gg = [merge(pink), merge(can), merge([...st, ...cheek])]; gg.forEach(g => g.applyMatrix4(mb));
    const rk = rockVariant(1).clone(); rk.scale(0.75, 1.4, 0.6); rk.applyMatrix4(new THREE.Matrix4().makeTranslation(-2.8, 0.6, 1.1)); rk.applyMatrix4(mb);
    r2Materials();
    reg(id + '.entry', id, '入口：平顶雨棚、粉色石材门头、台阶与景石', grp(mesh(gg[0], mat('granite', { map: TEX.granite, color: 0xd99a8a, roughness: 0.45 })), mesh(gg[1], M.white), mesh(gg[2], M.granite), mesh(rk, R2M.tanRock)),
      { basis: '实拍照片 L033', desc: '入口门洞四周暖粉色石材门头墙面，上方平顶雨棚（挑出约 3 m），门前四级台阶带两侧挡墙，台阶旁一块景石（L033）；尺寸推定。', craft: '花岗岩干挂门头；钢筋混凝土雨棚板；花岗岩台阶。', material: ['granite', 'coating', 'rock'] });
  }
  return res;
}
function buildStaff() {
  const C = CONFIG.buildings.staff;
  const id = bRoot('staff', { basis: BASIS.PHOTO, desc: `外墙有攀援秋藤（实拍照片）；层数推定 ${C.floors} 层。`, craft: '框架结构，涂料外墙。' });
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.coatingWarm, trim: M.white, parapet: 0.9,
    win: { w: 1.6, h: 1.9, sill: 0.9, bay: 3.6, frame: 0xf2f2ee, trimColor: 0xece6da, surround: false }, doors: [{ dir: [-1, 0], w: 2.6, h: 2.9 }], compBasis: BASIS.STD });
  reg('b.staff.ivy', 'b.staff', '攀援秋藤', ivyOnFaces(res.faces, f => f.len > 5, 8, 0.8), { basis: BASIS.PHOTO, desc: '外墙满布爬山虎，秋季转红橙色（实拍照片）。', craft: MATLIB.ivy.craft, material: ['ivy'] });
  return res;
}

/* —————————————— 食堂（二层通长大窗 + 室内桌椅） —————————————— */
function buildCanteen() {
  const C = CONFIG.buildings.canteen;
  const id = bRoot('canteen', { basis: '用户确认（3 层、东段屋面板；板的排布为推定）+ 实拍照片 L073 L074 O003', desc: `依据：用户确认（v11：食堂为 ${C.floors} 层，原模型 2 层已改；东段平屋面上有成排采光/光伏板）+ 实拍照片 L073 L074（二层清晨阳光照进大窗，成排长桌）、O003（官网“食堂内部”：白色桌面 + 红/蓝色连体椅，大面积白框窗）；层高 ${C.fh} m 与外墙浅色涂料为推定。二层通长大开窗，可从窗外看到室内成排桌椅；一、三层为普通窗。西段为白色筒形拱屋面（随 3 层整体抬高），东段平屋面满铺成排深蓝色采光/光伏板（板的排布、尺寸为推定）。`, craft: '框架结构；二层大窗为铝合金框 + 中空玻璃。' });
  const glassT = mat('glass', { color: 0xb8cdd6, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.3, depthWrite: false });
  const glassTL = nightEmissive(mat('glass', { color: 0xf3e2c0, emissive: 0xffd9a0, transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.1, depthWrite: false }), 0, 0.9);
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.coatingWarm, trim: M.white, parapet: 1.0, equipment: !C.panels,   // v11：东段为采光/光伏板，屋面不再随机布置设备（避免与板、筒拱穿插）
    wins: [{ w: 2.0, h: 2.4, sill: 0.9, bay: 4.2, floors: [0, ...(C.floors > 2 ? [2] : [])], frame: 0x9aa3a8, surround: false },
           { w: 3.5, h: 3.4, sill: 0.7, bay: 3.9, floors: [1], frame: 0xeef0f0, surround: false, transom: 0.78, panes: 3, litP: 0.75, glassMat: glassT, glassLitMat: glassTL }],
    doors: [{ dir: [0, 1], w: 4, h: 3.2 }, { dir: [1, 0], w: 3, h: 3 }], winDesc: '一层' + (C.floors > 2 ? '、三层' : '') + '普通窗；二层通长白框大玻璃窗（每樘三扇 + 上亮子，透明玻璃可见室内，L073 L074 O003）。', compBasis: '实拍照片 L073 L074 O003' });
  // v10 实景核对（卫星图）：西段主体上覆东西向白色筒形拱屋面（金属屋面），两端半圆山墙
  if (C.vault) {
    const V = C.vault, top = C.floors * C.fh + 1.0, span = V.z1 - V.z0, zc = (V.z0 + V.z1) / 2, L = V.x1 - V.x0;
    const sk = new THREE.CylinderGeometry(1, 1, L + 0.6, 40, 1, true, 0, Math.PI); sk.rotateZ(Math.PI / 2);
    sk.scale(1, V.rise, (span + 0.8) / 2); sk.translate((V.x0 + V.x1) / 2, top, zc);
    const ends = [], ribs = [];
    for (const x of [V.x0 - 0.3, V.x1 + 0.3]) { const d = new THREE.CircleGeometry(1, 40, 0, Math.PI); d.rotateY(Math.PI / 2); d.scale(1, V.rise, (span + 0.8) / 2); d.translate(x, top, zc); ends.push(d); }
    for (let x = V.x0; x <= V.x1 + 0.01; x += (L / Math.round(L / 1.2))) { const pts = []; for (let i = 0; i <= 20; i++) { const a = Math.PI * i / 20; pts.push(new THREE.Vector3(x, top + Math.sin(a) * V.rise + 0.03, zc + Math.cos(a) * (span + 0.8) / 2)); } ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.03, 4)); }
    const vm = mat('corrSteel', { color: V.color, roughness: 0.4, metalness: 0.35, side: THREE.DoubleSide });
    reg(id + '.vault', id, '筒形拱屋面（东西向）', grp(mesh(sk, vm), mesh(merge(ends), M.coatingWarm), mesh(merge(ribs), M.galv)), { basis: '卫星图（ref/sat/esri_z19_north.png）',
      desc: `v10 实景核对：卫星图中食堂西段为一整片白色筒形拱屋面（东端拱形轮廓清楚，明暗沿南北渐变），轴线东西向，跨度约 ${span.toFixed(0)} m、长约 ${L.toFixed(0)} m、拱高约 ${V.rise} m（推定），坐在女儿墙上（v11：食堂改为 ${C.floors} 层后拱脚随屋面抬到约 ${top.toFixed(1)} m）；两端为半圆形山墙。东段（采光/光伏板屋面）与北侧附房仍为平屋面。原模型为平屋顶，已修正。`, craft: '钢拱架 + 檩条 + 直立锁边金属屋面板。', material: ['corrSteel', 'coating', 'galv'] });
  }
  // v11：东段平屋面采光/光伏板（用户确认存在；排布推定）：成排向南倾斜的深蓝玻璃板 + 铝合金边框 + 镀锌钢支架
  if (C.panels) {
    const Pn = C.panels, yR = C.floors * C.fh + 0.03, t = Pn.tilt * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), hd = Pn.d / 2;
    const glassG = [], frameG = [], legG = [];
    // 局部板坐标（u 沿 x，v 沿坡向 −hd…hd，南高北低的反向：南缘低、北缘高 → 板面朝南）
    const P3 = (x, v, zc, off = 0) => [x, yR + Pn.lift + hd * st - v * st + off * ct, zc + v * ct + off * st];
    const quadBox = (x0, x1, v0, v1, zc, o0, o1) => { const g = B(x0, x1, o0, o1, v0, v1); const m = new THREE.Matrix4().makeRotationX(t); g.applyMatrix4(m); g.translate(0, yR + Pn.lift + hd * st, zc); return g; };
    let rows = 0;
    for (let zc = Pn.z0 + hd; zc + hd <= Pn.z1 + 0.01; zc += Pn.pitch) {
      rows++;
      glassG.push(quadBox(Pn.x0, Pn.x1, -hd + 0.03, hd - 0.03, zc, 0.0, 0.035));
      frameG.push(quadBox(Pn.x0 - 0.04, Pn.x1 + 0.04, -hd, -hd + 0.05, zc, -0.01, 0.06), quadBox(Pn.x0 - 0.04, Pn.x1 + 0.04, hd - 0.05, hd, zc, -0.01, 0.06), quadBox(Pn.x0 - 0.04, Pn.x1 + 0.04, -0.015, 0.015, zc, 0.02, 0.05));
      const nm = Math.round((Pn.x1 - Pn.x0) / Pn.module);
      for (let k = 0; k <= nm; k++) { const x = Pn.x0 + (Pn.x1 - Pn.x0) * k / nm; frameG.push(quadBox(x - 0.025, x + 0.025, -hd, hd, zc, -0.01, 0.06)); }
      // 支架：南（低）、北（高）两排短柱 + 斜梁，约 2.75 m 一榀
      const nl = Math.max(2, Math.round((Pn.x1 - Pn.x0) / 2.75));
      for (let k = 0; k <= nl; k++) { const x = Pn.x0 + 0.3 + (Pn.x1 - Pn.x0 - 0.6) * k / nl;
        for (const v of [-hd + 0.25, hd - 0.25]) { const [, y, z] = P3(x, v, zc, -0.01); legG.push(B(x - 0.04, x + 0.04, yR, y, z - 0.04, z + 0.04)); }
        legG.push(B(x - 0.08, x + 0.08, yR, yR + 0.08, zc - hd, zc + hd), quadBox(x - 0.03, x + 0.03, -hd + 0.1, hd - 0.1, zc, -0.09, -0.01)); }
    }
    const pvM = mat('glass', { color: 0x1d3563, roughness: 0.12, metalness: 0.65, envMapIntensity: 1.2 });
    const frM = mat('alu', { color: 0xc8ccd0, roughness: 0.35, metalness: 0.7 });
    reg(id + '.panels', id, '东段屋面采光/光伏板', grp(mesh(merge(glassG), pvM), mesh(merge(frameG), frM), mesh(merge(legG), M.galv)),
      { basis: '用户确认（东段屋面板存在；板的排布为推定）+ 卫星图', desc: `v11 用户确认：食堂东段平屋面（世界 x ≈ ${Pn.x0}…${Pn.x1} m）满铺采光/光伏板。做法（推定）：${rows} 排东西向长条板阵，每排板深约 ${Pn.d} m、向南倾斜约 ${Pn.tilt}°、排距约 ${Pn.pitch} m；深蓝色玻璃板面，约 ${Pn.module} m 一块组件，铝合金边框，镀锌钢支架架空约 ${Pn.lift} m 坐在屋面上（屋面高约 ${yR.toFixed(1)} m，女儿墙内）。西段筒拱屋面保留。`,
        craft: '屋面预埋支座 / 配重块 → 镀锌钢支架 → 铝合金框组件压块固定；接缝打胶、组件串并联接线。', material: ['glass', 'alu', 'galv'] });
  }
  // 二层室内：楼板、吊顶、内墙面、成排桌椅（O003 L074）
  const P = res.slabs[0].poly, inner = offsetPoly(P, -0.3), y0 = C.fh, y1 = 2 * C.fh;
  const shell = [polyFlat(inner, y0 + 0.02)], ceil = extrudePoly(inner, y1 - 0.35, y1 - 0.15), iw = [];
  for (let i = 0; i < inner.length; i++) { const a2 = inner[i], b2 = inner[(i + 1) % inner.length], n0 = edgeNormal(inner, i); iw.push(wallQuad(a2, b2, y0, y1 - 0.3, [-n0[0], -n0[1]])); }
  const bb = polyBBox(inner), tm = [], cm = [], cc = [], pal = [0x2f6fc0, 0xd84a2e, 0x2f6fc0, 0xe0822a];
  const in2 = offsetPoly(P, -2.2);
  for (let x = bb.x0 + 2; x < bb.x1 - 1.5; x += 2.6) for (let z = bb.z0 + 2; z < bb.z1 - 1.5; z += 1.9) {
    if (!pointInPoly(x, z, in2)) continue;
    tm.push(TRS(x, y0, z));
    for (const sz of [-1, 1]) for (const dx of [-0.45, 0.45]) { cm.push(TRS(x + dx, y0, z + sz * 0.62, sz > 0 ? 0 : Math.PI)); cc.push(new THREE.Color(pal[Math.floor(rand() * pal.length)])); }
  }
  const tableG = merge([RB(-0.85, 0.85, 0.72, 0.76, -0.38, 0.38, 0.01, 1), B(-0.03, 0.03, 0, 0.72, -0.03, 0.03), B(-0.6, 0.6, 0.05, 0.08, -0.03, 0.03)]);
  const chairG = merge([RB(-0.2, 0.2, 0.42, 0.46, -0.2, 0.2, 0.03, 1), RB(-0.2, 0.2, 0.46, 0.85, 0.16, 0.2, 0.03, 1), B(-0.02, 0.02, 0, 0.42, -0.02, 0.02)]);
  reg(id + '.interior', id, '二层就餐区（桌椅）', grp(mesh(merge(shell), mat('terrazzo', { color: 0xe6e2da, roughness: 0.35 }), { cast: false }), mesh(ceil, M.white, { cast: false }), mesh(merge(iw), M.white, { cast: false }),
      instanced(tableG, mat('coating', { color: 0xf4f4f2, roughness: 0.4 }), tm, { cast: false }), instanced(chairG, mat('pvc', { color: 0xffffff, roughness: 0.45 }), cm, { cast: false, colors: cc })),
    { basis: '实拍照片 L073 L074 O003', desc: `二层就餐区：成排四人位白色餐桌 ${tm.length} 张、红/蓝/橙色连体塑料椅 ${cm.length} 把（O003 L074），浅色地砖、白色吊顶与内墙；布置为推定。`, craft: '成品餐桌椅，地脚固定。', material: ['terrazzo', 'coating', 'pvc'] });
  return res;
}

/* —————————————— 1 号楼（老教学楼，坡屋顶） —————————————— */
function buildOld1() {
  const C = CONFIG.buildings.old1, P = orthoSnap(cleanPoly(WP(C.poly))), H = C.floors * C.fh + 0.6;
  const id = bRoot('old1', { basis: '实拍照片 L071 L072', desc: '依据：实拍照片 L071（褪色浅绿木框多格窗、灰色水泥墙面与混凝土窗套/窗台）、L072（鱼鳞状小木片木瓦坡屋面、红砖烟囱、三角老虎窗）；层数推定。老教学楼，砖混结构，木屋架双坡屋顶。', craft: '砖混结构，水泥砂浆抹灰外墙，木屋架坡屋顶，木瓦屋面。' });
  const cementM = mat('cement', { map: TEX.paint, color: 0xa9a8a1, roughness: 0.95 });
  const res = buildMass({ id, poly: P, floors: C.floors, fh: C.fh, wall: cementM, trim: mat('cement', { color: 0xbab8b0, roughness: 0.9 }), parapet: 0, belts: true, beltH: 0.2, equipment: false,
    wallDesc: '灰色水泥砂浆抹灰外墙（L071）。',
    win: { w: 1.5, h: 2.1, sill: 1.0, bay: 3.4, frame: 0x7fa596, trimColor: 0xc4c2ba, surround: true, transom: 0.68, panes: 3, grid: 4 },
    winDesc: '褪色浅绿色木框多格窗（每樘 3 列 × 4 行小格，上亮子），混凝土窗套与窗台（L071）。',
    doors: [{ dir: [1, 0], w: 2.6, h: 3.0 }], compBasis: BASIS.STD });
  res.meshes.roof.visible = false;
  // 坡屋顶：沿长轴（南北）
  const bb = polyBBox(P), ov = 0.6, x0 = bb.x0 - ov, x1 = bb.x1 + ov, z0 = bb.z0 - ov, z1 = bb.z1 + ov, xc = (bb.x0 + bb.x1) / 2;
  const top = C.floors * C.fh, rise = Math.tan(C.roofPitch * Math.PI / 180) * (xc - x0), ridge = top + rise;
  const roofGeo = (xa, xb) => { const g = new THREE.BufferGeometry(); const yA = top - Math.tan(C.roofPitch * Math.PI / 180) * ov * 0, P4 = [[xa, top - 0.35, z0], [xb, ridge, z0], [xb, ridge, z1], [xa, top - 0.35, z1]];
    const L = Math.hypot(xb - xa, ridge - top + 0.35);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P4.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, L, z1 - z0, L, z1 - z0, 0].map((v, i) => v), 2));
    g.setIndex(xa < xb ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; };
  const rg = [roofGeo(x0, xc), roofGeo(x1, xc)];
  const roofThick = []; // 檐口板
  roofThick.push(B(x0 - 0.05, x0 + 0.25, top - 0.6, top - 0.3, z0, z1), B(x1 - 0.25, x1 + 0.05, top - 0.6, top - 0.3, z0, z1));
  // 山墙
  const gab = [];
  for (const z of [bb.z0, bb.z1]) { const sh = new THREE.Shape([new THREE.Vector2(bb.x0, top), new THREE.Vector2(bb.x1, top), new THREE.Vector2(xc, ridge - 0.25)]); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }); g.translate(0, 0, z - 0.15); gab.push(g); }
  // 老虎窗（三角形）
  const dorm = [], dormWin = [], chim = [];
  const nD = Math.floor((bb.z1 - bb.z0) / 9);
  for (const side of [-1, 1]) for (let k = 0; k < nD; k++) {
    const z = bb.z0 + (k + 0.5) * (bb.z1 - bb.z0) / nD, d = 2.2, xEdge = side < 0 ? x0 + 1.6 : x1 - 1.6;
    const t = Math.abs(xEdge - (side < 0 ? x0 : x1)) / (xc - x0), yb = top - 0.35 + (ridge - top + 0.35) * t;
    const tri = new THREE.Shape([new THREE.Vector2(-1.1, 0), new THREE.Vector2(1.1, 0), new THREE.Vector2(0, 1.6)]);
    const fg = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false }); fg.rotateY(side < 0 ? -Math.PI / 2 : Math.PI / 2); fg.translate(xEdge, yb - 0.2, z); dorm.push(fg);
    const rf = new THREE.Shape([new THREE.Vector2(-1.35, -0.1), new THREE.Vector2(1.35, -0.1), new THREE.Vector2(0, 1.85)]); const rg2 = new THREE.ExtrudeGeometry(rf, { depth: d + 0.3, bevelEnabled: false });
    rg2.rotateY(side < 0 ? -Math.PI / 2 : Math.PI / 2); rg2.translate(xEdge + side * 0.0, yb - 0.1, z); chim.push(rg2);
    const wtri = new THREE.Shape([new THREE.Vector2(-0.7, 0.15), new THREE.Vector2(0.7, 0.15), new THREE.Vector2(0, 1.15)]); const wg = new THREE.ShapeGeometry(wtri); wg.rotateY(side < 0 ? -Math.PI / 2 : Math.PI / 2); wg.translate(xEdge + side * 0.02, yb - 0.2, z); dormWin.push(wg);
  }
  const chimB = [];
  for (const t of [0.18, 0.5, 0.82]) { const z = bb.z0 + (bb.z1 - bb.z0) * t, x = xc + (t === 0.5 ? -2.5 : 2.5); chimB.push(RB(x - 0.6, x + 0.6, top, ridge + 1.6, z - 0.45, z + 0.45, 0.03), RB(x - 0.7, x + 0.7, ridge + 1.6, ridge + 1.8, z - 0.55, z + 0.55, 0.02)); }
  reg(id + '.pitched', id, '坡屋顶（木瓦）与老虎窗', grp(mesh(merge(rg), M.shingle), mesh(merge(chim), M.shingle), mesh(merge(dorm), M.coating), mesh(merge(dormWin), M.winGlass, { cast: false }), mesh(merge([...roofThick, ...gab]), cementM)),
    { basis: '实拍照片 L072', desc: `双坡屋顶（坡度约 ${C.roofPitch}°），鱼鳞状小木片木瓦屋面（风化深褐灰色），两坡各 ${nD} 个三角形老虎窗（阁楼窗）（L072）。`, craft: MATLIB.shingle.craft, material: ['shingle', 'oldBrick', 'glass'] });
  reg(id + '.chimney', id, '红砖烟囱', mesh(merge(chimB), M.redBrick), { basis: '实拍照片 L072', desc: '屋面上的红砖烟囱（L072）。', craft: MATLIB.redBrick.craft });
  return res;
}

/* —————————————— 逸夫图书馆 —————————————— */
function buildLibrary() {
  const C = CONFIG.buildings.library, fh = C.fh, H = C.floors * fh;
  const id = bRoot('library', { basis: '用户确认（灰色大块石材、带窗）+ 实拍照片 L081', desc: `依据：用户确认（v11：外墙为灰色大块石材、带正常窗；原“深灰石材 + 窄高竖窗、开窗很少”作废）+ 实拍照片 L081（原站说明：楼前广场朝北拍全景）+ 航拍 bili_37s、vjshi_24s；尺寸推定。灰色大块石材（约 1.2 × 1.2 m 板，板缝明显）主体 ${C.floors} 层，四面每层一排常规横向矩形窗；南立面竖排立体字“逸夫图书馆”；东南角圆柱塔楼 ${C.towerFloors} 层，米黄石材环带与带状玻璃窗逐层交替；主体与塔楼之间为通高蓝绿色玻璃幕墙，底层玻璃门入口 + 雨棚。`, craft: '框架结构；石材干挂 + 玻璃幕墙。' });
  const [tcx, tcz] = MW(C.tower[0], C.tower[1]), tr = C.tower[2] * MAP.info.scale;
  let curtain = null;
  // v11：南立面（自东向西的比例 u/len）0.11–0.33 为玻璃幕墙段、0.50–0.66 为竖排大字段，此两段不开窗；其余各面每层常规窗
  const res = buildMass({ id, poly: WP(C.poly), floors: C.floors, fh, wall: M.libStone, trim: M.grayStone, parapet: 1.0, beltH: 0.14, snap: true, wallDesc: 'v11 用户确认：灰色大块石材干挂（约 1200 × 1200 mm 大板，浅灰带细石纹，板缝明显；做法同高三楼大块仿大理石板、颜色调灰）。',
    win: { w: 2.1, h: 1.8, sill: 0.95, bay: 3.6, frame: 0x4a5257, trimColor: 0x9a9da0, surround: true, transom: 0.72, panes: 3 },
    winDesc: 'v11 用户确认“带正常窗”：每层一排常规横向矩形窗（约 2.1 × 1.8 m，三扇 + 上亮子，深灰铝框，浅灰石材窗套与窗台），约 3.6 m 一樘；南立面玻璃幕墙段与竖排大字段不开窗。尺寸推定。',
    skipWin: (f) => Math.hypot((f.a[0] + f.b[0]) / 2 - tcx, (f.a[1] + f.b[1]) / 2 - tcz) < tr + 2,
    winFilter: (f, fl, u) => !(f.n[1] > 0.8 && ((u / f.len > 0.11 && u / f.len < 0.33) || (u / f.len > 0.5 && u / f.len < 0.66))),
    doors: [{ dir: [0, 1], t: 0.22, w: 3.5, h: 3.4, canopyDepth: 3 }], compBasis: '用户确认（灰色大块石材、带窗）' });
  // 南立面西段：蓝绿色玻璃幕墙
  const f = faceDir(res.faces, [0, 1]);
  const ext = [];
  if (f) {
    const a = facePoint(f, 0.13, 0.05), b = facePoint(f, 0.31, 0.05);   // 面方向自东向西：玻璃段紧邻东侧圆塔（L081）
    const cw = wallQuad(a, b, 0.6, H - 0.6, f.n); curtain = mesh(cw, M.curtainTeal, { cast: false });
    for (let k = 0; k <= 4; k++) { const p = [a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 8]; ext.push(B(p[0] - 0.06, p[0] + 0.06, 0.6, H - 0.6, p[1], p[1] + 0.16)); }
    for (let k = 1; k <= C.floors; k++) ext.push(edgeBox(a, b, f.n, 0, 0.16, k * fh - 0.08, k * fh + 0.08, 0));
    // 竖排立体字
    const p = facePoint(f, 0.58, 0.12);
    reg(id + '.text', id, '竖排立体字“逸夫图书馆”', textPlane('逸夫图书馆', p[0], H * 0.55, p[1], f.n, H * 0.62, { vertical: true, color: '#e9e4d8', key: 'stainless', weight: 700, emissive: 0x605a50, night: [0, 0.6], metal: 0.7 }),
      { basis: BASIS.PHOTO, desc: '外墙上的竖排立体字（实拍照片）。', craft: MATLIB.stainless.craft, material: ['stainless'] });
  }
  if (curtain) reg(id + '.curtain', id, '蓝绿色玻璃幕墙', grp(curtain, mesh(merge(ext), M.aluDark)), { basis: '实拍照片 L081', desc: '主体与圆柱塔楼之间的通高蓝绿色玻璃幕墙（L081）；宽度推定。', craft: MATLIB.curtainGlass.craft, material: ['curtainGlass', 'aluDark'] });
  // 圆柱塔楼
  const tw = [], tg = [], HT = C.towerFloors * fh;
  for (let k = 0; k < C.towerFloors; k++) {
    const y = k * fh; tw.push(cyl(tr + 0.12, tr + 0.12, 1.3, tcx, y, tcz, 48)); const g = new THREE.CylinderGeometry(tr - 0.05, tr - 0.05, fh - 1.3, 48, 1, true); g.translate(tcx, y + 1.3 + (fh - 1.3) / 2, tcz); tg.push(g);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; tw.push(B(tcx + Math.cos(a) * tr - 0.05, tcx + Math.cos(a) * tr + 0.05, y + 1.3, y + fh, tcz + Math.sin(a) * tr - 0.05, tcz + Math.sin(a) * tr + 0.05)); }
  }
  tw.push(cyl(tr + 0.25, tr + 0.25, 1.4, tcx, HT, tcz, 48), cyl(tr - 0.3, tr - 0.3, 0.05, tcx, HT + 1.4, tcz, 48));
  reg(id + '.tower', id, '圆柱形塔楼', grp(mesh(merge(tw), M.beigeTrim), mesh(merge(tg), M.curtainTeal, { cast: false })), { basis: BASIS.PHOTO, desc: `角部圆柱形塔楼（半径约 ${tr.toFixed(1)} m），米黄石材水平带与弧形玻璃带窗逐层交替（实拍照片）。`, craft: MATLIB.beigeStone.craft, material: ['beigeStone', 'curtainGlass'] });
  return res;
}

/* —————————————— 体育馆 —————————————— */
const FLOOD = [];
function buildGym() {
  const C = CONFIG.buildings.gym, P = orthoSnap(cleanPoly(WP(C.poly))), bb = polyBBox(P);
  const id = bRoot('gym', { basis: '实拍照片 + 用户确认更矮；' + C.hallHeight + ' m 为推定', desc: `灰色石材外墙；东立面有高大方柱柱廊、入口雨棚上有金色大字“体育馆”；部分体量为多层（规则窗格）（实拍照片）。主场馆单层 ${C.hallHeight} m（v11 用户确认比原模型 16 m 更矮，未给具体数，${C.hallHeight} m 为推定；场馆高侧窗随之下移），东侧北段附楼 ${C.annexFloors} 层（推定，约 ${(C.annexFloors * C.fh).toFixed(1)} m）。`, craft: '主场馆大跨钢网架屋盖；附楼框架结构；石材干挂外墙。' });
  const zs = lerp(bb.z0, bb.z1, 0.48), xa = bb.x1 - C.annexDepth;
  const N = clipPolyZ(P, -1e4, zs), S = clipPolyZ(P, zs, 1e4);
  const onZs = (a, b) => Math.abs(a[1] - zs) < 0.05 && Math.abs(b[1] - zs) < 0.05;
  const resN = buildMass({ id: id + '.n', register: false, poly: N, snap: false, floors: C.annexFloors, fh: C.fh, splits: [{ x0: -1e4, x1: xa, h: C.hallHeight, floors: 1, noWin: true }], wall: M.grayStone, trim: M.grayStone, parapet: 1.2,
    win: { w: 1.5, h: 2.0, sill: 0.9, bay: 3.3, pair: false, frame: 0x50575c, trimColor: 0x9a9a96, surround: false }, skipEdge: onZs, doors: [{ dir: [0, -1], w: 3, h: 3 }] });
  const resS = buildMass({ id: id + '.s', register: false, poly: S, snap: false, floors: 1, fh: C.hallHeight, wall: M.grayStone, trim: M.grayStone, parapet: 1.2, belts: false,
    win: { w: 2.4, h: 2.2, sill: C.hallHeight - 4.5, bay: 6, frame: 0x50575c, surround: false }, winFilter: f => f.n[0] < 0.8, doors: [{ dir: [1, 0], w: 6, h: 4.2, canopy: false }] });
  const join = k => [resN.meshes[k], resS.meshes[k]].filter(Boolean);
  reg(id + '.walls', id, '外墙（灰色石材）', grp(...join('walls')), { desc: '灰色花岗岩干挂外墙（实拍照片）。', craft: MATLIB.stone.craft, material: ['stone'] });
  reg(id + '.windows', id, '门窗（附楼规则窗格 / 场馆高侧窗）', grp(...join('windows')), { desc: '附楼规则窗格（实拍照片）；场馆高侧窗（推定）。', craft: MATLIB.windowFrame.craft, material: ['windowFrame', 'glass'] });
  reg(id + '.trim', id, '女儿墙 / 腰线 / 压顶', grp(...join('trim')), { desc: '女儿墙、腰线与压顶。', craft: MATLIB.stone.craft, material: ['stone'] });
  reg(id + '.roof', id, '屋面', grp(...join('roof'), ...join('equip')), { basis: BASIS.STD, desc: '场馆与附楼平屋面（推定）。', craft: MATLIB.roofMembrane.craft, material: ['roofMembrane', 'galv'] });
  FOOTPRINTS.push({ poly: P, pad: 3 });
  // 东立面柱廊（L044 L063 L064）：首层到二层通高方柱约 10 根，柱后玻璃，入口雨棚上金色“体育馆”
  const ex = bb.x1, n = 10, z0 = bb.z0 + 2.5, z1 = bb.z1 - 2.5, cols = [], glass = [], ch = 8.2, px = ex + 3.2;
  for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1); cols.push(RB(px - 0.55, px + 0.55, 0.3, ch, z - 0.55, z + 0.55, 0.05), RB(px - 0.7, px + 0.7, 0, 0.3, z - 0.7, z + 0.7, 0.04)); }
  cols.push(RB(ex, px + 0.75, ch, ch + 1.3, z0 - 1.0, z1 + 1.0, 0.06), RB(ex, px + 1.4, 0, 0.3, z0 - 1.3, z1 + 1.3, 0.04));
  for (let k = 0; k < 2; k++) cols.push(B(ex + 0.02, ex + 0.35, (k + 1) * 3.9 - 0.15, (k + 1) * 3.9 + 0.15, z0 - 1, z1 + 1));
  { const gq = wallQuad([ex + 0.06, z1 + 1], [ex + 0.06, z0 - 1], 0.3, ch, [1, 0]); glass.push(gq); for (let z = z0 - 1; z <= z1 + 1; z += 1.8) cols.push(B(ex + 0.06, ex + 0.16, 0.3, ch, z - 0.04, z + 0.04)); }
  const zc = lerp(z0, z1, 0.55);
  const canopy = RB(px + 0.75, px + 4.6, 4.3, 4.85, zc - 5.5, zc + 5.5, 0.06);
  const gold = textPlane('体育馆', px + 0.8, ch + 0.65, zc, [1, 0], 1.3, { weight: 900, brush: 'BRUSH', stroke: 0.03 });
  // 侧门台阶（L063：排球场旁台阶通向体育馆侧门）
  const sz = polyBBox(WP('pitch10')).z1 + 3.5, st = [];
  for (let k = 0; k < 5; k++) st.push(RB(px + 1.4 + k * 0.32, px + 3.4, 0, 0.75 - k * 0.15, sz - 2.2, sz + 2.2, 0.02));
  reg(id + '.colonnade', id, '东立面柱廊、玻璃幕墙、雨棚与金色大字', grp(mesh(merge([...cols, canopy, ...st]), M.grayStone), mesh(merge(glass), M.curtain, { cast: false }), gold),
    { basis: '实拍照片 L044 L063 L064', desc: `依据：实拍照片 L044（东立面全景）、L063 L064；尺寸推定。东立面（朝篮球场/操场）${n} 根首层到二层通高的灰色石材方柱（约 ${ch} m）柱廊，上承檐梁；柱后为通长玻璃幕墙；入口雨棚上金色“体育馆”；排球场旁一段台阶通向侧门（L063）。北段多层附楼为灰色石材 + 规则窗格（L063）。`, craft: MATLIB.stone.craft, material: ['stone', 'curtainGlass', 'gold'] });
  NIGHT_SPOTS.push({ pos: [px + 10, 0.5, zc], target: [px, 6, zc], color: 0xffe2b0, intensity: 50, angle: 0.7, dist: 40 });
}

/* —————————————— 待确认/附属建筑：宿舍、小卖部、F —————————————— */
function buildAnnexes() {
  const U = CONFIG.unknowns;
  for (const k of ['A', 'B', 'D', 'E', 'F', 'H']) {
    const u = U[k]; if (!u) continue;
    const id = 'b.' + k, basis = u.basis || (u.confirmed ? BASIS.USER : BASIS.TBD), P = WP(u.poly), fd = u.face || [0, 1];
    const desc = { dorm: u.solar ? `学生宿舍（用户确认用途）：v10 实景核对（航拍 vjshi_48s、bili_53s 两段视频数窗行均为 6 行；卫星图两楼北立面可见高度相同）为 ${u.floors} 层；四面规则方窗、每间一窗，南立面未见阳台（原模型 3 层 + 南阳台，已修正）；屋顶满铺太阳能板。依据：地图轮廓 + 用户确认 + 卫星图/航拍核对。` : `学生宿舍（用户确认）：规则小窗、每间一窗，南侧带阳台与晾衣杆；层数 ${u.floors} 层暂定（待确认）。依据：地图轮廓 + 用户确认。`,
      shop: '小卖部（用户确认）：单层小型商店，门头招牌“小卖部”，玻璃门窗，门前雨棚。依据：地图轮廓 + 用户确认。',
      kiosk: '小卖部附属售卖亭（用户确认 E 为小卖部，与 D 同属）：单层小亭，售卖窗口 + 招牌。依据：地图轮廓 + 用户确认。',
      paint: u.use ? `${u.use}（v11 用户确认用途；原为“附属楼 H（用途待确认）”）：v10 实景核对——卫星图中为带女儿墙的平屋面实体建筑（约 45 × 15 m），南侧沿墙一条蓝色顶棚；2022 航拍 vjshi_16s 可见带窗外墙。原按 3.5 m 轻钢连廊/车棚建模，已改为楼房；${u.floors} 层为推定（层数仍待确认）。依据：用户确认用途 + 地图轮廓 + 卫星图/航拍。` : u.blueCanopy ? `附属楼（用途待确认）：v10 实景核对——卫星图中为带女儿墙的平屋面实体建筑（约 45 × 15 m），南侧沿墙一条蓝色顶棚；2022 航拍 vjshi_16s 可见带窗外墙。原按 3.5 m 轻钢连廊/车棚建模，已改为楼房；${u.floors} 层为推定（待确认）。依据：地图轮廓 + 卫星图/航拍。` : `附属建筑（用途待确认），按 ${u.floors} 层推定。依据：地图轮廓 + 待确认。` }[u.style];
    registerPart({ id, parent: 'zone.life', name: u.name, category: '建筑', basis, desc: u.note ? desc + u.note : desc, craft: '框架/砖混结构（推定）。' });
    if (u.style === 'dorm') {
      const balc = [], rails = [];
      const res = buildMass({ id, poly: P, floors: u.floors, fh: u.fh, wall: M.coating, trim: M.coatingWarm, parapet: 1.0, equipment: !u.solar,
        win: { w: 1.2, h: 1.5, sill: 0.95, bay: 3.3, frame: 0xf0f0ec, surround: false, litP: 0.6 }, doors: [{ dir: [1, 0], w: 2.4, h: 2.9 }], compBasis: basis,
        onWindow: (m, f, fl) => { if (u.balcony === false || f.n[1] < 0.8 || fl < 1) return; const g = RB(-1.3, 1.3, -0.95, -0.8, 0, 1.3, 0.03, 1); g.applyMatrix4(m); balc.push(g); const r = merge([B(-1.3, 1.3, -0.8, 0.25, 1.22, 1.3), tube([-1.2, 1.9, 1.15], [1.2, 1.9, 1.15], 0.02, 5), tube([-1.2, 1.9, 0.6], [1.2, 1.9, 0.6], 0.02, 5)]); r.applyMatrix4(m); rails.push(r); } });
      if (u.solar) {   // v10：屋顶满铺太阳能板（卫星图 + 航拍 vjshi_10.5s/12s）
        const bb = polyBBox(orthoSnap(cleanPoly(P))), y = u.floors * u.fh, pv = [], fr = [];
        for (let x = bb.x0 + 1.6; x + 1.0 < bb.x1 - 1.4; x += 2.3) { pv.push(RB(x, x + 1.0, y + 0.9, y + 1.0, bb.z0 + 1.5, bb.z1 - 1.5, 0.01, 1)); fr.push(B(x + 0.45, x + 0.55, y, y + 0.9, bb.z0 + 1.6, bb.z1 - 1.6)); }
        const pvM = mat('glass', { color: 0x2a3f5c, roughness: 0.15, metalness: 0.6 });
        reg(id + '.solar', id, '屋顶太阳能板', grp(mesh(merge(pv), pvM), mesh(merge(fr), M.galv)), { basis: '卫星图 + 航拍 vjshi_10.5s/12s', desc: 'v10 实景核对：屋顶满铺南北向成排的太阳能集热/光伏板（卫星图与正俯视航拍均清楚可见），钢支架架空约 0.9 m。', craft: '屋面预埋支座 + 镀锌钢支架 + 组件压块固定。', material: ['glass', 'galv'] });
      }
      if (balc.length) reg(id + '.balcony', id, '阳台与晾衣杆', grp(mesh(merge(balc), M.white), mesh(merge(rails), M.stainless)), { basis, desc: '南向阳台板、栏板与晾衣杆（宿舍常见做法，推定）。', craft: '悬挑板 + 栏板；不锈钢晾衣杆。', material: ['coating', 'stainless'] });
    } else if (u.style === 'shop' || u.style === 'kiosk') {
      const big = u.style === 'shop';
      const res = buildMass({ id, poly: P, floors: 1, fh: u.fh, wall: M.coatingWarm, trim: M.white, parapet: 0.6, belts: false, equipment: false,
        win: { w: big ? 2.6 : 1.4, h: big ? 2.3 : 1.2, sill: big ? 0.5 : 1.0, bay: big ? 3.2 : 2.5, frame: 0x8f979c, surround: false, litP: 0.9, transom: false },
        doors: [{ dir: fd, w: big ? 2.4 : 1.0, h: 2.6, canopy: u.doorCanopy !== false }], compBasis: basis });
      const f = faceDir(res.faces, fd);
      if (f) {
        const [x, z] = facePoint(f, 0.5, 0.25), n = f.n, t = [(f.b[0] - f.a[0]) / f.len, (f.b[1] - f.a[1]) / f.len], L = Math.min(f.len - 1, big ? 9 : 4.5);
        const board = edgeBox([x - t[0] * L / 2, z - t[1] * L / 2], [x + t[0] * L / 2, z + t[1] * L / 2], n, -0.2, 0.05, u.fh - 1.25, u.fh - 0.15, 0);
        const sign = textPlane('小卖部', x + n[0] * 0.07, u.fh - 0.7, z + n[1] * 0.07, n, 0.8, { color: '#fff6e0', key: 'redSign', weight: 800, emissive: 0xffe0a0, night: [0, 1.5], metal: 0.1 });
        const can = edgeBox([x - t[0] * (L / 2 + 0.5), z - t[1] * (L / 2 + 0.5)], [x + t[0] * (L / 2 + 0.5), z + t[1] * (L / 2 + 0.5)], n, -0.25, u.canopyD ?? (big ? 2.4 : 1.3), 2.85, 3.0, 0);
        reg(id + '.sign', id, '门头招牌与雨棚', grp(mesh(board, M.redSign), sign, mesh(can, mat('trimBlue', { color: 0x2f6fb0, roughness: 0.5 }))), { basis, desc: '红底门头招牌“小卖部”与门前雨棚（用户确认）。', craft: MATLIB.redSign.craft, material: ['redSign', 'trimBlue'] });
      }
    } else {
      const res = buildMass({ id, poly: P, floors: u.floors, fh: u.fh, wall: M.coating, trim: M.coatingWarm, parapet: 0.9,
        win: { w: 1.5, h: 1.8, sill: 0.9, bay: 3.6, frame: 0xe6e8e8, surround: false }, doors: [{ dir: [0, 1], w: 2.2, h: 2.8 }], compBasis: BASIS.TBD });
      const f = u.blueCanopy && faceDir(res.faces, [0, 1]);
      if (f) {   // v10：南侧沿墙蓝色顶棚（卫星图）
        const can = edgeBox(f.a, f.b, f.n, 0, 2.6, 2.7, 2.85, 0), posts = [];
        for (let k = 0; k <= Math.floor(f.len / 4.5); k++) { const [x, z] = facePoint(f, Math.min(0.98, Math.max(0.02, k * 4.5 / f.len)), 2.4); posts.push(cyl(0.06, 0.06, 2.7, x, 0, z, 8)); }
        reg(id + '.canopy', id, '南侧蓝色顶棚', grp(mesh(can, mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: 0x2f7fd6, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide })), mesh(merge(posts), M.steelDark)),
          { basis: '卫星图', desc: 'v10 实景核对：卫星图中楼南侧沿墙一条蓝色顶棚（宽约 2.6 m，推定为自行车棚/雨棚）。', craft: MATLIB.corrSteel.craft, material: ['corrSteel', 'steelPaint'] });
      }
    }
  }
}
/* G/H/I：轻钢顶棚（连廊/车棚，待确认） */
function buildCanopies() {
  for (const [k, c] of Object.entries(CONFIG.canopies)) {
    const P = orthoSnap(cleanPoly(WP(c.poly))), id = 'b.' + k, h = c.height, bb = polyBBox(P);
    if (c.carport) { buildCarport(k, c, P, bb); continue; }
    registerPart({ id, parent: 'zone.life', name: c.name, category: '构筑物', basis: BASIS.TBD, desc: `地图细长轮廓（未命名 ${c.poly}），默认按连廊/车棚做成 ${h} m 高的轻钢顶棚。依据：地图轮廓 + 待确认。`, craft: '钢柱 + 钢檩条 + 压型钢板/阳光板屋面。' });
    const roof = extrudePoly(P, h, h + 0.16, { bevel: 0.03 }), cols = [], beams = [];
    const long = (bb.x1 - bb.x0) > (bb.z1 - bb.z0), L = long ? bb.x1 - bb.x0 : bb.z1 - bb.z0, n = Math.max(2, Math.round(L / 5));
    for (let i = 0; i <= n; i++) for (const s of [0.12, 0.88]) {
      const x = long ? bb.x0 + 0.4 + (L - 0.8) * i / n : lerp(bb.x0, bb.x1, s), z = long ? lerp(bb.z0, bb.z1, s) : bb.z0 + 0.4 + (L - 0.8) * i / n;
      if (!pointInPoly(x, z, P)) continue;
      cols.push(cyl(0.1, 0.1, h, x, 0, z, 10), RB(x - 0.25, x + 0.25, 0, 0.15, z - 0.25, z + 0.25, 0.03, 1));
    }
    reg(id + '.roof', id, '轻钢顶棚', mesh(roof, mat('steelPaint', { color: 0x9db4c4, roughness: 0.5, metalness: 0.4 })), { basis: BASIS.TBD, desc: '压型钢板屋面（颜色推定）。', craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
    reg(id + '.cols', id, '钢柱', mesh(merge(cols), M.steelDark), { basis: BASIS.TBD, desc: `钢管柱，间距约 ${(L / n).toFixed(1)} m。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
    FOOTPRINTS.push({ poly: P, pad: 1 });
  }
}

/* 停车场车棚 I（官方示意图“停车场”；钢结构单坡波纹板顶） */
function buildCarport(k, c, P, bb) {
  const id = 'b.' + k, long = (bb.z1 - bb.z0) > (bb.x1 - bb.x0), L = long ? bb.z1 - bb.z0 : bb.x1 - bb.x0, Wd = long ? bb.x1 - bb.x0 : bb.z1 - bb.z0;
  registerPart({ id, parent: 'zone.life', name: c.name, category: '构筑物', basis: c.basis || '官方示意图 + 校园地图',
    desc: `依据：官方 2025 开放日示意图（正门与图书馆之间标“停车场”，画有长条形坡顶车棚）+ 地图 clutter2 轮廓（约 ${Wd.toFixed(0)} × ${L.toFixed(0)} m）；构造与高度推定。钢结构单坡车棚：一侧钢柱高约 ${(c.height + 0.8).toFixed(1)} m、另一侧约 ${(c.height - 0.6).toFixed(1)} m，屋面为波纹压型钢板；棚下停放车辆（示意）。`, craft: '钢柱 + 钢梁 + C 型钢檩条 + 波纹压型钢板屋面；柱脚预埋件。' });
  const hi = c.height + 0.8, lo = c.height - 0.6, n = Math.max(2, Math.round(L / 6)), cols = [], beams = [], cars = [], carC = [];
  const at = (u, v) => long ? [lerp(bb.x0, bb.x1, v), bb.z0 + u] : [bb.x0 + u, lerp(bb.z0, bb.z1, v)];
  for (let i = 0; i <= n; i++) { const u = 0.4 + (L - 0.8) * i / n;
    for (const [v, hh] of [[0.06, hi], [0.94, lo]]) { const [x, z] = at(u, v); cols.push(RB(x - 0.13, x + 0.13, 0, hh, z - 0.13, z + 0.13, 0.02, 1), RB(x - 0.3, x + 0.3, 0, 0.12, z - 0.3, z + 0.3, 0.02, 1)); }
    const [ax, az] = at(u, 0), [bx, bz] = at(u, 1); beams.push(tube([ax, hi + 0.15 - 0.06 * 0, az], [bx, lo - 0.06, bz], 0.09, 6)); }
  if (c.arch) return buildArchCarport(id, c, P, bb, long, L, Wd, at, n);
  const roofG = new THREE.PlaneGeometry(L + 0.6, Math.hypot(Wd + 0.8, hi - lo), Math.round(L / 0.2), 1);
  const pa = roofG.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.abs(Math.sin(pa.getX(i) / 0.2 * Math.PI)) * 0.04);
  const uvA = roofG.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * (L + 0.6), uvA.getY(i) * 3);
  roofG.computeVertexNormals(); roofG.rotateX(-Math.PI / 2); roofG.rotateX(-Math.atan2(hi - lo, Wd + 0.8));
  if (long) roofG.rotateY(Math.PI / 2 * -1);
  const [mx, mz] = at(L / 2, 0.5); roofG.translate(mx, (hi + lo) / 2 + 0.2, mz);
  const carG = merge([RB(-0.9, 0.9, 0.25, 0.95, -2.2, 2.2, 0.2, 2), RB(-0.8, 0.8, 0.95, 1.45, -1.2, 1.1, 0.25, 2)]);
  const pal = [0xf2f2f2, 0x1f2328, 0x9aa1a8, 0xb03a2e, 0x2c4f7c, 0xd8d4c8];
  for (let i = 0; i < n * 2; i++) { if (rand() < 0.3) continue; const [x, z] = at(1.4 + (L - 2.8) * (i + 0.5) / (n * 2), 0.5); cars.push(long ? TRS(x, 0, z, Math.PI / 2) : TRS(x, 0, z, 0)); carC.push(new THREE.Color(pal[Math.floor(rand() * pal.length)])); }
  const roofM = mat('corrSteel', { color: 0xc9d3da, roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide });
  reg(id + '.roof', id, '单坡波纹钢板屋面', mesh(roofG, roofM), { desc: '单坡压型钢板屋面（波距约 0.2 m），坡向一侧排水。', craft: MATLIB.corrSteel.craft, material: ['corrSteel'] });
  reg(id + '.frame', id, '钢柱与钢梁', mesh(merge([...cols, ...beams]), M.steelDark), { desc: `钢柱 ${2 * (n + 1)} 根，柱距约 ${(L / n).toFixed(1)} m；斜钢梁承檩。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
  reg(id + '.cars', id, '停放车辆（示意）', instanced(carG, mat('steelPaint', { color: 0xffffff, roughness: 0.35, metalness: 0.6 }), cars, { colors: carC }), { basis: BASIS.STD, desc: '棚下停放的小汽车（示意）。', craft: '—', material: ['steelPaint'] });
  FOOTPRINTS.push({ poly: P, pad: 1 });
}

/* v10：蓝色彩钢拱形顶车棚（2022 航拍正门街景） */
function buildArchCarport(id, c, P, bb, long, L, Wd, at, n) {
  const h = c.height, rise = Math.min(2.2, Wd * 0.22), cols = [], beams = [], cars = [], carC = [];
  const PartP = PARTS.get(id); if (PartP) PartP.desc = `v10 实景核对（2022 航拍 vjshi_2s–10s：自西隔黄河南大街看正门，${c.note || '正门南侧沿街一长排蓝色彩钢拱形顶车棚'}）：钢柱两侧等高约 ${h} m，拱形（筒拱）蓝色压型钢板屋面，拱高约 ${rise.toFixed(1)} m；位置取地图 clutter2 轮廓（约 ${Wd.toFixed(0)} × ${L.toFixed(0)} m）。${c.note ? '原模型为 3.5 m 平顶轻钢棚，已修正' : '原模型为灰白单坡波纹板，已修正'}。卫星图（较早）此处为露天停车位，车棚应为后建。${c.gateGap && G_SHIFT.dz > 0 ? `v11 用户确认：G 离正门没那么远——按地图 clutter0 原位置，G 南端距门卫室北墙约 ${G_SHIFT.gap0.toFixed(1)} m，现整体向南（正门方向）平移 ${G_SHIFT.dz.toFixed(1)} m，南端距门卫室北墙约 ${G_SHIFT.gap.toFixed(1)} m（具体距离为推定）；通往 G 的地图道路 path17 末端随之截到 G 新南端。` : ''}`;
  for (let i = 0; i <= n; i++) { const u = 0.4 + (L - 0.8) * i / n;
    for (const v of [0.04, 0.96]) { const [x, z] = at(u, v); cols.push(RB(x - 0.11, x + 0.11, 0, h, z - 0.11, z + 0.11, 0.02, 1), RB(x - 0.28, x + 0.28, 0, 0.12, z - 0.28, z + 0.28, 0.02, 1)); }
    const pts = []; for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16, [x, z] = at(u, 0.04 + 0.92 * (0.5 + 0.5 * Math.cos(a))); pts.push(new THREE.Vector3(x, h + Math.sin(a) * rise, z)); }
    beams.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.07, 5)); }
  const sk = new THREE.CylinderGeometry(1, 1, L + 0.6, 32, 1, true, 0, Math.PI); sk.rotateZ(Math.PI / 2); sk.scale(1, rise, Wd * 0.5);
  if (long) sk.rotateY(Math.PI / 2);
  const [mx, mz] = at(L / 2, 0.5); sk.translate(mx, h + 0.05, mz);
  const carG = merge([RB(-0.9, 0.9, 0.25, 0.95, -2.2, 2.2, 0.2, 2), RB(-0.8, 0.8, 0.95, 1.45, -1.2, 1.1, 0.25, 2)]);
  const pal = [0xf2f2f2, 0x1f2328, 0x9aa1a8, 0xb03a2e, 0x2c4f7c, 0xd8d4c8];
  for (let i = 0; i < n * 2; i++) { if (rand() < 0.3) continue; const [x, z] = at(1.4 + (L - 2.8) * (i + 0.5) / (n * 2), 0.5); cars.push(long ? TRS(x, 0, z, Math.PI / 2) : TRS(x, 0, z, 0)); carC.push(new THREE.Color(pal[Math.floor(rand() * pal.length)])); }
  const roofM = mat('corrSteel', { map: TEX.corr, normalMap: TEX.corrN, color: c.arch.color, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide });
  reg(id + '.roof', id, '蓝色彩钢拱形屋面', mesh(sk, roofM), { basis: '航拍 vjshi_2s–10s', desc: 'v10 实景核对：蓝色彩涂压型钢板筒拱屋面（2022 航拍正门街景）。', craft: MATLIB.corrSteel.craft, material: ['corrSteel'] });
  reg(id + '.frame', id, '钢柱与拱形钢梁', mesh(merge([...cols, ...beams]), M.steelDark), { desc: `钢柱 ${2 * (n + 1)} 根，柱距约 ${(L / n).toFixed(1)} m；弧形钢梁承檩。`, craft: MATLIB.steelPaint.craft, material: ['steelPaint'] });
  reg(id + '.cars', id, '停放车辆（示意）', instanced(carG, mat('steelPaint', { color: 0xffffff, roughness: 0.35, metalness: 0.6 }), cars, { colors: carC }), { basis: BASIS.STD, desc: '棚下停放的小汽车（示意）。', craft: '—', material: ['steelPaint'] });
  FOOTPRINTS.push({ poly: P, pad: 1 });
}
/* v10：地图未画、按卫星图补建的建筑（CONFIG.extraBuildings） */
function buildExtraBuildings() {
  for (const [k, C] of Object.entries(CONFIG.extraBuildings || {})) {
    const id = 'b.x' + k, R0 = C.pitched.rects[0];
    registerPart({ id, parent: 'zone.teach', name: C.name, category: '建筑', basis: BASIS.SAT,
      desc: `v10 实景核对：lnsylight 地图未画此楼，但卫星图（ref/sat/esri_z19_north.png）中清楚可见——位于食堂以东网球场 Q 的东侧、紧贴东围墙，南北向长条，约 ${(R0.x1 - R0.x0).toFixed(0)} × ${(R0.z1 - R0.z0).toFixed(0)} m，四坡屋面、檐口为粉红色；2022 航拍 vjshi_48s 右上角可见红砖墙 + 粉白坡屋面。用途不明，层数 ${C.floors} 层为推定（待确认）。`, craft: '砖混结构（推定），清水红砖外墙，彩钢坡屋面。' });
    buildMass({ id, poly: WP(C.poly), floors: C.floors, fh: C.fh, wall: M.redBrick, trim: mat('concrete', { color: 0x9c9a94, roughness: 0.85 }), parapet: 0, beltH: 0.16, equipment: false,
      win: { w: 1.5, h: 1.9, sill: 0.95, bay: 3.6, frame: 0xf2f2ee, trimColor: 0xe8e4dc, surround: false }, doors: [{ dir: [-1, 0], w: 2.2, h: 2.8 }], compBasis: BASIS.SAT });
    pitchedRoof(id, C.floors * C.fh, C.pitched, M.redBrick, '卫星图 + 航拍 vjshi_48s');
  }
}
/* v11：车棚 G 向南（正门方向）平移，使 G 南端与门卫室北墙的南北向净距 = CONFIG.canopies.G.gateGap；返回平移量（m） */
const G_SHIFT = { dz: 0, gap0: 0, gap: 0, houseN: 0 };
function shiftCarportG() {
  const c = CONFIG.canopies.G; if (!c || !c.gateGap) return;
  const GF = gateFrame(cleanPoly(WP('boundary'))), houseN = GF.gz + GF.house[0];   // 门卫室北墙 z
  const P = WP(c.poly), bb = polyBBox(P), dz = (houseN - c.gateGap) - bb.z1;
  Object.assign(G_SHIFT, { dz, gap0: houseN - bb.z1, gap: c.gateGap, houseN });
  if (dz <= 0) return;
  MAP.polys[c.poly] = P.map(([x, z]) => [x, z + dz]);
}
function buildAllBuildings() {
  shiftCarportG();
  if (CONFIG.bridge) MAP.polys['科技楼'] = techPolyNoBump();   // v9：地图中科技楼伸向主楼的连接体改为悬空连廊（buildBridge）
  { const s0 = _seed; buildMainBuilding(); _seed = (s0 - 1621000173) | 0; }   // v14：主楼窗数变了，把全局随机序列对齐到改前的状态（其余随机摆放不变）
  buildTech(); buildHall(); buildArt(); buildIntl(); buildSenior3(); buildStaff(); buildCanteen(); buildOld1(); buildLibrary(); buildGym(); buildAnnexes(); buildCanopies(); buildExtraBuildings();
}


// ===== VENDOR: 15b-mainhall.js =====
/* ============================ 主教学楼大厅（可进入，L018 L016 L015 L012 L020） ============================
 * 位于中央塔楼底层主入口内：两层通高中庭，两侧弧形挑台 + 金属栏杆，藻井式方格吊顶 + 吊灯，正面一排玻璃门，抛光地砖。
 * 平面尺寸、层高均为推定（约 17 × 16 m，净高约 7.4 m）。
 */
const MAINHALL = {};
function hallMaterials() {
  if (M.terrazzo) return;
  const c = cnv(256), x = c.getContext('2d');
  x.fillStyle = '#c9bca6'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${150 + rr(0, 60)},${130 + rr(0, 50)},${110 + rr(0, 40)},${rr(0.1, 0.3)})`; x.fillRect(rr(0, 256), rr(0, 256), rr(1, 3), rr(1, 3)); }
  x.strokeStyle = 'rgba(120,108,92,0.7)'; x.lineWidth = 2; x.strokeRect(1, 1, 254, 254);
  M.terrazzo = mat('terrazzo', { map: tex(c, { tile: 0.8 }), roughness: 0.16, metalness: 0.05, envMapIntensity: 0.8 });
  M.hallWall = mat('coating', { color: 0xf1e8d6, roughness: 0.8 });
  M.hallGreen = mat('windowFrame', { color: 0x274338, roughness: 0.45, metalness: 0.4 });
  M.chandelier = nightEmissive(mat('led', { color: 0xfff3dc, emissive: 0xffd9a0, roughness: 0.3, metalness: 0.2 }), 0.6, 2.2);
  // 院士校友照片墙（L016）
  const pc = cnv(1024, 256), p = pc.getContext('2d');
  p.fillStyle = '#5a1e14'; p.fillRect(0, 0, 1024, 48); p.fillStyle = '#e8d6a8'; p.font = `700 34px ${FONT}`; p.textAlign = 'center'; p.fillText('辽宁省实验中学院士校友', 512, 36);
  p.fillStyle = '#efe6d2'; p.fillRect(0, 48, 1024, 208);
  for (let i = 0; i < 7; i++) { const x0 = 18 + i * 144; p.fillStyle = '#6b4a2a'; p.fillRect(x0, 62, 126, 180); p.fillStyle = '#f6efe0'; p.fillRect(x0 + 8, 70, 110, 164);
    p.fillStyle = '#7d7b78'; p.fillRect(x0 + 16, 80, 40, 52); p.fillStyle = '#9a9894'; for (let k = 0; k < 9; k++) p.fillRect(x0 + 16, 140 + k * 10, rr(60, 90), 4); for (let k = 0; k < 6; k++) p.fillRect(x0 + 62, 84 + k * 8, rr(30, 48), 3); }
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace;
  M.portraits = mat('coating', { map: pt, roughness: 0.7 });
  const bc = cnv(512, 128), b = bc.getContext('2d'); b.fillStyle = '#3a2a1c'; b.fillRect(0, 0, 512, 128);
  for (const y0 of [6, 68]) { let xx = 4; while (xx < 508) { const w = rr(5, 12); b.fillStyle = `hsl(${rr(0, 360)},${rr(20, 55)}%,${rr(30, 65)}%)`; b.fillRect(xx, y0 + rr(0, 10), w, 54 - rr(0, 10)); xx += w + 1; } }
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  M.books = mat('shelf', { map: bt, roughness: 0.8 });
  const sc = cnv(512, 128), sx = sc.getContext('2d'); const gr = sx.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, '#1d4f7a'); gr.addColorStop(0.5, '#d7a53c'); gr.addColorStop(1, '#2f7a48'); sx.fillStyle = gr; sx.fillRect(0, 0, 512, 128);
  sx.fillStyle = '#fff'; sx.font = `700 40px ${FONT}`; sx.textAlign = 'center'; sx.fillText('明心知往  力行求至', 256, 78);
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  M.screen = nightEmissive(mat('led', { color: 0x222222, emissive: 0xffffff, emissiveMap: st, map: st, roughness: 0.3 }), 0.8, 1.2);
}
function buildMainHall(bid, xc, zf) {
  hallMaterials();
  const W = 17, D = 16, H = 7.4, G = 3.6, x0 = xc - W / 2, x1 = xc + W / 2, zS = zf - 0.3, zN = zS - D, GD = 2.6;
  const id = bid + '.hall';
  registerPart({ id, parent: bid, name: '主楼大厅（可进入）', category: '分组', basis: '实拍照片 L018 L016 L015 L012 L020',
    view: { pos: [xc + 0.4, 1.65, zN + 2.2], target: [xc, 3.4, zS] },
    desc: `依据：实拍照片 L018（大厅全景）、L016（回廊照片墙与书架）、L015（走廊抛光地砖）、L012（楼梯金属栏杆）、L020（主楼大门内侧）；平面约 ${W} × ${D} m、净高约 ${H} m 为推定。中央塔楼底层主入口内的两层通高中庭：两侧二层挑台带弧形凸出阳台与金属栏杆，藻井式方格吊顶 + 吊灯，正面一排深绿框玻璃门（上方二层连廊与电子屏），抛光地砖地面；二层回廊墙上挂“院士校友”照片墙，下设书架；北侧楼梯（金属栏杆）通二层。`,
    craft: '框架结构；吊顶为轻钢龙骨石膏板藻井；挑台为悬挑混凝土板 + 不锈钢栏杆；地面抛光砖/水磨石。' });
  // 地面
  reg(id + '.floor', id, '抛光地砖地面', mesh(RB(x0, x1, 0, 0.08, zN, zS, 0.01, 1), M.terrazzo, { cast: false }), { desc: '800 × 800 mm 抛光地砖，镜面反光（L018 L015）。', craft: MATLIB.terrazzo.craft, material: ['terrazzo'] });
  // 墙体（内侧）：南墙开门洞 + 二层窗洞，北墙、东西墙
  const walls = [], wains = [];
  walls.push(wallWithOpenings('x', zS, zS + 0.25, x0, x1, 0, H, [{ u0: xc - 4.8, u1: xc + 4.8, y0: 0, y1: 3.4 }, ...[-1, 0, 1].map(k => ({ u0: xc + k * 4.2 - 1.3, u1: xc + k * 4.2 + 1.3, y0: 4.5, y1: 6.7 }))]));
  walls.push(B(x0, x1, 0, H, zN - 0.25, zN), B(x0 - 0.25, x0, 0, H, zN, zS), B(x1, x1 + 0.25, 0, H, zN, zS));
  for (const [a, b, c, d] of [[x0, xc - 4.8, zS - 0.04, zS], [xc + 4.8, x1, zS - 0.04, zS], [x0, x1, zN, zN + 0.04], [x0, x0 + 0.04, zN, zS], [x1 - 0.04, x1, zN, zS]]) wains.push(B(a, b, 0, 1.2, c, d));
  reg(id + '.walls', id, '墙面与石材墙裙', grp(mesh(merge(walls), M.hallWall), mesh(merge(wains), M.beigeTrim)), { desc: '浅米色涂料墙面，1.2 m 高米黄石材墙裙；南墙为主入口门洞与二层窗（L018）。', craft: MATLIB.coating.craft, material: ['coating', 'beigeStone'] });
  // 吊顶：藻井式方格
  const ceil = [B(x0, x1, H, H + 0.25, zN, zS)], beams = [];
  const nx = 5, nz = 5;
  for (let i = 0; i <= nx; i++) { const x = lerp(x0, x1, i / nx); beams.push(B(x - 0.2, x + 0.2, H - 0.55, H, zN, zS)); }
  for (let j = 0; j <= nz; j++) { const z = lerp(zN, zS, j / nz); beams.push(B(x0, x1, H - 0.55, H, z - 0.2, z + 0.2)); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = lerp(x0, x1, i / nx) + 0.2, b = lerp(x0, x1, (i + 1) / nx) - 0.2, c = lerp(zN, zS, j / nz) + 0.2, d = lerp(zN, zS, (j + 1) / nz) - 0.2; beams.push(B(a, b, H - 0.2, H - 0.12, c, c + 0.12), B(a, b, H - 0.2, H - 0.12, d - 0.12, d), B(a, a + 0.12, H - 0.2, H - 0.12, c, d), B(b - 0.12, b, H - 0.2, H - 0.12, c, d)); }
  // 吊灯（3 × 2）
  const chand = [], chain = [];
  for (const fx of [-1, 0, 1]) for (const fz of [0.32, 0.66]) {
    const cx = xc + fx * 4.6, cz = lerp(zN, zS, fz), y = H - 1.9;
    chain.push(tube([cx, H - 0.55, cz], [cx, y + 0.5, cz], 0.02, 4));
    const body = new THREE.LatheGeometry([[0, 0], [0.18, 0.05], [0.12, 0.3], [0.05, 0.55], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 12); body.translate(cx, y, cz); chand.push(body);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, ex = cx + Math.cos(a) * 0.7, ez = cz + Math.sin(a) * 0.7; chain.push(tube([cx, y + 0.15, cz], [ex, y + 0.05, ez], 0.015, 4)); chand.push(cyl(0.05, 0.08, 0.16, ex, y + 0.05, ez, 8), new THREE.SphereGeometry(0.07, 8, 6).translate(ex, y + 0.28, ez)); }
    addGlow(cx, y + 0.2, cz, 1.6);
  }
  reg(id + '.ceiling', id, '藻井式方格吊顶与吊灯', grp(mesh(merge([...ceil, ...beams]), M.white), mesh(merge(chand), M.chandelier, { cast: false }), mesh(merge(chain), M.stainless, { cast: false })), { desc: `${nx} × ${nz} 格藻井式方格吊顶（主梁外包石膏板 + 线脚），6 盏多臂吊灯（L018）。`, craft: '轻钢龙骨 + 纸面石膏板造型吊顶，乳胶漆饰面；吊灯吊杆锚固于结构楼板。', material: ['coating', 'led', 'stainless'] });
  // 方柱
  const cols = [];
  for (const sx of [-1, 1]) for (const z of [zS - 3.0, zN + 5.0]) { const x = xc + sx * (W / 2 - GD - 0.4); cols.push(RB(x - 0.42, x + 0.42, 0, H - 0.55, z - 0.42, z + 0.42, 0.03), RB(x - 0.52, x + 0.52, 0, 0.25, z - 0.52, z + 0.52, 0.02), RB(x - 0.5, x + 0.5, G - 0.15, G + 0.2, z - 0.5, z + 0.5, 0.02)); }
  reg(id + '.columns', id, '方柱（米黄石材包柱）', mesh(merge(cols), M.beigeTrim), { desc: '支承二层挑台的方柱，米黄石材包柱，柱头线脚（L018）。', craft: MATLIB.beigeStone.craft, material: ['beigeStone'] });
  // 二层挑台：东西两侧回廊 + 中部弧形凸出阳台 + 南侧门上连廊
  const slabs = [], rail = [], post = [];
  const bz = lerp(zN, zS, 0.5), BR = 2.0;
  for (const sx of [-1, 1]) {
    const xi = xc + sx * (W / 2 - GD);   // 挑台内缘
    const xw = sx < 0 ? x0 : x1;
    const sh = new THREE.Shape(); const pts = [[xw, zN], [xi, zN], [xi, bz - BR]];
    for (let k = 0; k <= 16; k++) { const a = -Math.PI / 2 + k / 16 * Math.PI; pts.push([xi + sx * -Math.cos(a) * 0 + (-sx) * Math.cos(a) * BR, bz + Math.sin(a) * BR]); }
    pts.push([xi, bz + BR], [xi, zS - 2.2], [xw, zS - 2.2]);
    pts.forEach(([a, b], i) => i ? sh.lineTo(a, -b) : sh.moveTo(a, -b));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.38, bevelEnabled: false, curveSegments: 16 }); g.rotateX(-Math.PI / 2); g.translate(0, G - 0.2, 0); slabs.push(g);
    const edge = pts.slice(1, -1);
    for (let i = 0; i < edge.length - 1; i++) { const [ax, az] = edge[i], [bx2, bz2] = edge[i + 1]; rail.push(tube([ax, G + 1.1, az], [bx2, G + 1.1, bz2], 0.035, 6), tube([ax, G + 0.25, az], [bx2, G + 0.25, bz2], 0.02, 5));
      const L = Math.hypot(bx2 - ax, bz2 - az), n = Math.max(1, Math.round(L / 0.14)); for (let k = 0; k < n; k++) { const t = k / n; post.push(B(lerp(ax, bx2, t) - 0.012, lerp(ax, bx2, t) + 0.012, G + 0.18, G + 1.1, lerp(az, bz2, t) - 0.012, lerp(az, bz2, t) + 0.012)); } }
  }
  // 南侧门上连廊（二层）
  slabs.push(B(x0, x1, G - 0.2, G + 0.18, zS - 2.2, zS));
  { const xa = xc - W / 2 + GD, xb = xc + W / 2 - GD, z = zS - 2.2; rail.push(tube([xa, G + 1.1, z], [xb, G + 1.1, z], 0.035, 6), tube([xa, G + 0.25, z], [xb, G + 0.25, z], 0.02, 5)); for (let x = xa; x <= xb; x += 0.14) post.push(B(x - 0.012, x + 0.012, G + 0.18, G + 1.1, z - 0.012, z + 0.012)); }
  const scr = []; for (const k of [-1, 0, 1]) { const g = new THREE.PlaneGeometry(2.4, 1.15); g.rotateY(Math.PI); g.translate(xc + k * 2.6, G - 0.85, zS - 2.24); scr.push(g); }
  reg(id + '.balcony', id, '二层挑台、弧形阳台与金属栏杆', grp(mesh(merge(slabs), M.white), mesh(merge([...rail, ...post]), M.stainless), mesh(merge(scr), M.screen, { cast: false })),
    { desc: '东西两侧二层回廊挑台（进深约 2.6 m），中部各一个半圆形凸出阳台（半径约 2 m）；南侧门上二层连廊，下挂三块电子屏；不锈钢立杆栏杆高 1.1 m（L018 L012）。', craft: '悬挑混凝土板，板底刷白；不锈钢栏杆焊接，扶手 φ70 mm。', material: ['coating', 'stainless', 'led'] });
  // 正面玻璃门（深绿框）
  const df = [], dg = [];
  for (let k = 0; k <= 8; k++) { const x = xc - 4.8 + k * 1.2; df.push(B(x - 0.05, x + 0.05, 0, 3.4, zS - 0.06, zS + 0.06)); }
  df.push(B(xc - 4.8, xc + 4.8, 2.62, 2.72, zS - 0.06, zS + 0.06), B(xc - 4.8, xc + 4.8, 3.3, 3.4, zS - 0.06, zS + 0.06), B(xc - 4.8, xc + 4.8, 0, 0.1, zS - 0.06, zS + 0.06));
  for (let k = 0; k < 8; k++) { const x = xc - 4.8 + k * 1.2 + 0.6; df.push(B(x - 0.02, x + 0.02, 0.9, 1.6, zS - 0.1, zS - 0.06)); }
  const gl = new THREE.PlaneGeometry(9.6, 3.4); gl.rotateY(Math.PI); gl.translate(xc, 1.7, zS - 0.01); dg.push(gl);
  reg(id + '.doors', id, '正面玻璃门（一排 8 扇）', grp(mesh(merge(df), M.hallGreen), mesh(merge(dg), M.curtainClear, { cast: false })), { desc: '一排 8 扇深绿色框玻璃门 + 上亮子（L018 L020）。', craft: MATLIB.windowFrame.craft, material: ['windowFrame', 'curtainGlass'] });
  // 照片墙 + 书架（二层回廊东西墙）
  const pw = [], bk = [], shelf = [];
  for (const sx of [-1, 1]) {
    const xw = sx < 0 ? x0 + 0.03 : x1 - 0.03, za = zN + 1.2, zb = zS - 2.6, L = zb - za;
    const p = new THREE.PlaneGeometry(L, L / 4); p.rotateY(sx < 0 ? Math.PI / 2 : -Math.PI / 2); p.translate(xw, G + 2.15, (za + zb) / 2); pw.push(p);
    shelf.push(B(Math.min(xw, xw - sx * 0.4), Math.max(xw, xw - sx * 0.4), G + 0.18, G + 1.2, za, zb));
    const b2 = new THREE.PlaneGeometry(L, 1.0); b2.rotateY(sx < 0 ? Math.PI / 2 : -Math.PI / 2); b2.translate(xw - sx * 0.41, G + 0.7, (za + zb) / 2); bk.push(b2);
  }
  reg(id + '.honor', id, '“院士校友”照片墙与书架', grp(mesh(merge(pw), M.portraits, { cast: false }), mesh(merge(shelf), M.wood), mesh(merge(bk), M.books, { cast: false })), { desc: '二层回廊墙上一排“辽宁省实验中学院士校友”镜框照片（肖像为示意），下设开放书架（L016）。', craft: '镜框挂装；书架为实木/钢木柜。', material: ['coating', 'wood', 'shelf'] });
  // 北侧楼梯（金属栏杆，L012）
  const st = [], sr = [];
  const sxa = xc - 1.0, sxb = xc + W / 2 - GD, n = 20, zb0 = zN + 0.1, zb1 = zN + 1.6;
  for (let k = 0; k < n; k++) { const x = lerp(sxa, sxb, k / n), y = G * (k + 1) / n; st.push(B(x, lerp(sxa, sxb, (k + 1) / n) + 0.02, 0, y, zb0, zb1)); }
  for (const z of [zb1]) { sr.push(tube([sxa, 1.0, z], [sxb, G + 1.0, z], 0.035, 6)); for (let k = 0; k <= n; k += 2) { const x = lerp(sxa, sxb, k / n), y = G * k / n; sr.push(B(x - 0.012, x + 0.012, y, y + 1.0, z - 0.012, z + 0.012)); } }
  reg(id + '.stair', id, '楼梯与金属栏杆', grp(mesh(merge(st), M.terrazzo), mesh(merge(sr), M.stainless)), { desc: '北墙一跑直梯通二层东侧回廊，抛光踏步 + 不锈钢立杆扶手（L012）。', craft: '现浇混凝土梯段，踏步贴抛光砖；不锈钢栏杆。', material: ['terrazzo', 'stainless'] });
  INTERIOR_LIGHTS.push(new THREE.Vector3(xc, H - 2.5, (zN + zS) / 2));
  Object.assign(MAINHALL, { pos: [xc + 0.4, 1.65, zN + 2.2], target: [xc, 3.4, zS], xc, zS, zN });
}


// ===== VENDOR: 16-landmarks.js =====
/* ============================ 园林、雕塑与小品（按地图 marker 定位） ============================ */
const SCULPT_SPOTS = [];
const PROP_CLEAR = [];   // 雕像正前方禁放小品区 {c, dir:[dx,dz], front:[d0,d1], half, side}：落入区内的路灯/长椅/垃圾桶横移到两侧
/* 胸像（简化人像：胸肩 + 颈 + 头），本地原点在胸像底面中心，面向 +Z */
function bustGeo(s = 1) {
  const g = [];
  const chest = new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.66, 0.12], [0.6, 0.45], [0.42, 0.66], [0.2, 0.74], [0, 0.76]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  chest.scale(1, 1, 0.55); g.push(chest);
  g.push(cyl(0.12, 0.14, 0.22, 0, 0.7, 0.0, 12));
  const head = new THREE.SphereGeometry(0.24, 20, 16); head.scale(0.86, 1.08, 0.98); head.translate(0, 1.12, 0.02); g.push(head);
  const nose = new THREE.ConeGeometry(0.045, 0.1, 8); nose.rotateX(Math.PI / 2); nose.translate(0, 1.1, 0.26); g.push(nose);
  const cap = new THREE.SphereGeometry(0.255, 18, 10, 0, Math.PI * 2, 0, 1.25); cap.scale(0.9, 0.9, 1.0); cap.translate(0, 1.16, 0.0); g.push(cap);
  for (const sd of [-1, 1]) { const ear = new THREE.SphereGeometry(0.05, 8, 6); ear.scale(0.5, 1, 0.8); ear.translate(sd * 0.205, 1.1, 0); g.push(ear); }
  const m = merge(g); m.scale(s, s, s); return m;
}
function pedestal(w, h, d, text, x, z, ry, gold = '#e2c070') {
  const g = new THREE.Group();
  const base = RB(-w / 2 - 0.3, w / 2 + 0.3, 0, 0.3, -d / 2 - 0.3, d / 2 + 0.3, 0.04), body = RB(-w / 2, w / 2, 0.3, h, -d / 2, d / 2, 0.04), cap = RB(-w / 2 - 0.08, w / 2 + 0.08, h, h + 0.12, -d / 2 - 0.08, d / 2 + 0.08, 0.03);
  g.add(mesh(merge([base, body, cap]), M.blackGranite));
  if (text) { const t = textPlane(text, 0, 0.3 + (h - 0.3) * 0.5, d / 2 + 0.012, [0, 1], Math.min(0.42, (h - 0.3) * 0.32), { color: gold, weight: 700, night: [0.05, 0.6] }); g.add(t); }
  g.position.set(x, 0, z); g.rotation.y = ry; return g;
}

function buildLandmarks() {
  const MK = MAP.markers;
  /* —— 升旗台 + 2 根旗杆（v6 用户确认：高杆挂国旗，矮杆为空杆）—— */
  {
    const [x, z] = MW(...CONFIG.buildings.main.flag), id = 'lm.flag';
    registerPart({ id, parent: 'zone.garden', name: '升旗台与旗杆', category: '小品', basis: BASIS.USER + ' + 实拍照片 L017 L021', desc: '主教学楼前（地图约 (543,958)）的升旗台，南侧即跑道北直道。旗杆：用户确认只有 2 根——一根高杆（约 15 m）挂国旗，位于台的南北中心线上（L017 L021 国旗杆正对主楼大门中轴）；一根矮杆（约 14 m）为空杆、不挂旗，在其东侧约 1.6 m 并列（L017/L021 中高杆两侧各见一根较矮杆，按用户确认现状只保留一根，取东侧为推定；杆距与高度比按照片估算）。台基尺寸推定。', craft: '花岗岩台基 + 不锈钢锥形旗杆，电动升旗装置。' });
    const pl = [RB(x - 7, x + 7, 0, 0.18, z - 3.5, z + 3.5, 0.04), RB(x - 6.2, x + 6.2, 0.18, 0.36, z - 2.8, z + 2.8, 0.04), RB(x - 5.4, x + 5.4, 0.36, 0.54, z - 2.1, z + 2.1, 0.04)];
    const rails = []; for (let i = 0; i <= 14; i++) { const xx = x - 5.2 + i * 10.4 / 14; rails.push(B(xx - 0.02, xx + 0.02, 0.54, 1.4, z - 2.0, z - 1.96)); } rails.push(tube([x - 5.2, 1.4, z - 1.98], [x + 5.2, 1.4, z - 1.98], 0.03));
    const poles = [], flags = [];
    [[0, 15], [1.6, 13.8]].forEach(([dx, h], i) => {
      poles.push(cyl(0.05, 0.11, h, x + dx, 0.54, z, 12), new THREE.SphereGeometry(0.12, 10, 8).translate(x + dx, 0.54 + h + 0.1, z), cyl(0.06, 0.06, 0.08, x + dx, 0.54 + h - 0.12, z, 10));   // 顶部球饰 + 滑轮座
      if (i === 1) poles.push(tube([x + dx + 0.07, 0.54 + h - 0.12, z], [x + dx + 0.07, 1.6, z], 0.006, 3));   // 空杆的升旗绳
    });
    // 旗帜（带波动的细分平面）
    const flagGeo = (w, h) => { const g = new THREE.PlaneGeometry(w, h, 16, 4); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const u = (pa.getX(i) + w / 2) / w; pa.setZ(i, Math.sin(u * 6) * 0.18 * u); } g.translate(w / 2, 0, 0); g.computeVertexNormals(); return g; };
    const fc = cnv(384, 256), fx = fc.getContext('2d'); fx.fillStyle = '#d62a20'; fx.fillRect(0, 0, 384, 256);
    const star = (cx, cy, r, rot) => { fx.beginPath(); for (let i = 0; i < 10; i++) { const rr2 = i % 2 ? r * 0.38 : r, a = rot - Math.PI / 2 + i * Math.PI / 5; fx.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } fx.closePath(); fx.fill(); };
    fx.fillStyle = '#ffde00'; star(64, 64, 38, 0); for (const [sx, sy] of [[128, 26], [154, 52], [154, 90], [128, 116]]) star(sx, sy, 13, Math.atan2(64 - sy, 64 - sx) + Math.PI / 2);
    const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
    const flagM = mat('redSign', { map: ft, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
    const f1 = flagGeo(2.88, 1.92); f1.rotateY(Math.PI); f1.translate(x, 0.54 + 15 - 1.0, z);   // 国旗向西飘（避开东侧空杆）
    reg(id + '.base', id, '升旗台台基与栏杆', grp(mesh(merge(pl), M.granite), mesh(merge(rails), M.stainless)), { desc: '三级花岗岩台基，北侧不锈钢栏杆（推定）。', craft: MATLIB.granite.craft, material: ['granite', 'stainless'] });
    reg(id + '.poles', id, '旗杆与旗帜', grp(mesh(merge(poles), M.stainless), mesh(f1, flagM)), { basis: BASIS.USER, desc: '用户确认：只有两根不锈钢锥形旗杆——高杆约 15 m 悬挂国旗（台中心线），矮杆约 14 m 在东侧约 1.6 m 并列、空杆不挂旗（顶部球饰 + 滑轮）。原先两侧校旗及多余旗杆已删除。', craft: MATLIB.stainless.craft, material: ['stainless', 'redSign'] });
    NO_TREE.push({ c: [x, z], r: 10 });
  }

  buildRound2Sculptures();   // 雷锋像 / 车向忱像 / 青春时代 / 爱因斯坦门 / 老校门 / 红门长廊 / 放心刻石 / 兔子灯（16b-sculpt2.js）
  /* —— 学子广场 —— */
  {
    const [x, z] = MK['学子广场'], id = 'lm.square';
    registerPart({ id, parent: 'zone.garden', name: '学子广场', category: '广场', basis: BASIS.MAP, desc: '地图标注的学子广场：圆形花岗岩铺装广场（半径约 15 m，推定），中心为同心圆铺装与环形坐凳。', craft: MATLIB.granite.craft });
    const g = [arcBand(x, z, 4.6, 5.0, 0, Math.PI * 2, 0.045, 64), arcBand(x, z, 9.6, 10.0, 0, Math.PI * 2, 0.045, 80)];
    const seat = arcSolid(x, z, 11.8, 12.4, 0.3, Math.PI * 2 - 0.3, 0, 0.45, 80);
    reg(id + '.pave', id, '同心圆铺装与环形坐凳', grp(mesh(merge(g), M.darkStone, { cast: false }), mesh(seat, M.granite)), { desc: '深色石材同心圆分隔带与环形石坐凳（推定）。', craft: MATLIB.granite.craft, material: ['darkStone', 'granite'] });
  }
  buildKeyStatue();
  buildGarden();
  buildMottoSign();
}

const PINE_SPOTS = [];


// ===== VENDOR: 16b-sculpt2.js =====
/* ============================ 第二轮照片校正：雕塑与小品（L037–L085 等） ============================
 * 依据：实拍照片（各构件 desc 注明编号）；尺寸、朝向未注明者为推定；照片拍摄方向原站多未说明，凡由画面推断者写“推断”。
 */
defMat('flowers', '花境（二月兰/丁香/海棠）', '#8a6cc4', '二月兰（诸葛菜）等低矮宿根花卉成片种植，花期 4–5 月；丁香、海棠为花灌木/小乔木（照片 L037 L084）。', '整地 → 撒播/穴植 → 覆土浇水，花后自播更新。');
defMat('glazedTile', '蓝绿色琉璃瓦', '#2f8f9a', '琉璃瓦（釉面陶瓦），蓝绿色釉，用于老校门柱顶小四坡顶（照片 L079）。', '木/混凝土基层 → 挂瓦 → 坐浆 → 调脊、安宝顶。');
defMat('cement', '灰色水泥砂浆墙面', '#9a9a94', '水泥砂浆抹灰/水刷石墙面，窗套为混凝土线脚（老楼，照片 L071）。', '基层清理 → 分层抹灰 → 压光/拉毛；窗套支模现浇或预制。');
defMat('terrazzo', '抛光地砖/水磨石', '#d9cfbf', '800 × 800 mm 抛光砖或现浇水磨石，表面镜面反光（照片 L018 L015）。', '找平层 → 铺贴/磨石 → 粗磨 → 细磨 → 抛光打蜡。');

const R2M = {};
function r2Materials() {
  if (R2M.flower) return;
  R2M.flower = mat('flowers', { color: 0xffffff, roughness: 0.85 });
  R2M.flowerLeaf = mat('flowers', { color: 0x4d6e35, map: TEX.grass, roughness: 0.95 });
  R2M.glazed = mat('glazedTile', { color: 0x1f8cab, roughness: 0.32, metalness: 0.15 });
  R2M.lattice = mat('glazedTile', { color: 0x2a7f8a, roughness: 0.4, metalness: 0.1 });
  R2M.whiteIron = mat('ironRail', { color: 0xf2f2ee, roughness: 0.45, metalness: 0.4 });
  R2M.redGate = mat('redLacquer', { color: 0xb3201a, roughness: 0.5 });
  R2M.inkBlack = mat('blackGranite', { color: 0x161616, roughness: 0.5 });
  R2M.sandstone = mat('beigeStone', { map: TEX.granite, color: 0xe8d7b4, roughness: 0.9 });
  R2M.tanRock = mat('rock', { color: 0xf0d2a0, vertexColors: true, roughness: 0.9 });
  R2M.rabbit = nightEmissive(mat('led', { color: 0xf4f2ec, emissive: 0xffe6c0, roughness: 0.55 }), 0.0, 1.4);
}
/* 本地坐标组：原点 (x,z)，绕 Y 旋转 ry */
function locGroup(x, z, ry = 0, y = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; return g; }
/* 花境：矩形带（本地坐标 [x0,z0,x1,z1]），实例化小花团 + 绿色基底 */
/* —— v5 花丛：叶丛底（实例化放射状叶片）+ 大量小花朵（实例化花序：每个实例为 6–8 朵小花盘组成的一簇，带实例色）——
 *    二月兰花海效果：绿叶层上浮着淡紫色小花点（L037）。4 个 draw call（底土、叶丛、花序、可选高花枝） —— */
let _fbGeo = null;
function flowerBedGeos() {
  if (_fbGeo) return _fbGeo;
  const tuft = [];
  for (let i = 0; i < 7; i++) {   // 放射状叶片：每片 2 个三角形，向上外倾
    const a = i / 7 * Math.PI * 2 + rand() * 0.4, L = rr(0.16, 0.26), w = rr(0.035, 0.05), tilt = rr(0.5, 0.95);
    const g = new THREE.BufferGeometry(); const v = [0, 0, 0, -w, L * 0.45, 0, 0, L, 0, w, L * 0.45, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.rotateX(-tilt); g.rotateY(a); g.computeVertexNormals();
    const c = new THREE.Color().setHSL(0.25 + rr(-0.02, 0.03), 0.45, rr(0.24, 0.34)), col = []; for (let k = 0; k < 4; k++) col.push(c.r * (k === 2 ? 1.25 : 1), c.g * (k === 2 ? 1.2 : 1), c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); tuft.push(g);
  }
  const keepColor = gs => { const m = mergeGeometries(gs.map(g => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; }), false); return m; };
  const blooms = [];
  for (let i = 0; i < 7; i++) {   // 花序：小花盘（四瓣近似为 5 边形）
    const d = new THREE.CircleGeometry(rr(0.022, 0.032), 5); d.rotateX(-Math.PI / 2 + rr(-0.5, 0.5)); d.rotateZ(rr(-0.4, 0.4));
    const r = rr(0, 0.07), a = rand() * 7; d.translate(Math.cos(a) * r, rr(0, 0.12), Math.sin(a) * r);
    const col = []; const n = d.attributes.position.count; for (let k = 0; k < n; k++) { const ctr = k === 0 ? 1.15 : 1; col.push(ctr, ctr, ctr); }
    d.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); blooms.push(d);
  }
  const stem = []; for (let i = 0; i < 3; i++) { const t = new THREE.CylinderGeometry(0.004, 0.006, 0.3, 3, 1, true); t.translate(rr(-0.04, 0.04), -0.15, rr(-0.04, 0.04)); const c = []; for (let k = 0; k < t.attributes.position.count; k++) c.push(0.22, 0.4, 0.16); t.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); stem.push(t); }
  _fbGeo = { tuft: keepColor(tuft), bloom: keepColor([...blooms, ...stem]) };
  return _fbGeo;
}
function flowerMats() {
  if (!R2M.fbLeaf) {
    R2M.fbLeaf = mat('flowers', { color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    R2M.fbBloom = mat('flowers', { color: 0xffffff, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x111111 });
  }
}
function flowerBed(rects, { colors = [0x8a6cc4, 0x9b7fd0, 0x7a5cb8, 0xb59ad8], density = 16, h = 0.32, white = 0.08 } = {}) {
  flowerMats();
  const G = flowerBedGeos(), tm = [], bm = [], bc = [], base = [];
  for (const [x0, z0, x1, z1] of rects) {
    base.push(RB(Math.min(x0, x1), Math.max(x0, x1), 0, 0.06, Math.min(z0, z1), Math.max(z0, z1), 0.03, 1));
    const A = Math.abs((x1 - x0) * (z1 - z0)), nT = Math.round(A * Math.min(26, density * 1.3)), nB = Math.round(A * density * 1.6);
    for (let i = 0; i < nT; i++) { const s = rr(0.8, 1.4); tm.push(TRS(lerp(x0, x1, rand()), 0.04, lerp(z0, z1, rand()), rr(0, 6.3), [s, s * rr(0.8, 1.3) * h / 0.32, s])); }
    for (let i = 0; i < nB; i++) {
      const x = lerp(x0, x1, rand()), z = lerp(z0, z1, rand()), s = rr(0.75, 1.25);
      bm.push(TRS(x, h * rr(0.55, 1.0) + 0.05, z, rr(0, 6.3), s));
      const c = rand() < white ? new THREE.Color(0xf2f0f6) : new THREE.Color(colors[Math.floor(rand() * colors.length)]);
      bc.push(c.multiplyScalar(rr(0.85, 1.12)));
    }
  }
  const g = grp(mesh(merge(base), R2M.flowerLeaf, { cast: false }));
  if (tm.length) { const t = instanced(G.tuft, R2M.fbLeaf, tm, { cast: false }); g.add(t); }
  if (bm.length) g.add(instanced(G.bloom, R2M.fbBloom, bm, { cast: false, colors: bc }));
  return g;
}
/* —— 阶梯式盆花花坛（O002 正门墙前）：tiers 级台阶，每级若干行花盆（陶盆 + 叶丛 + 花），颜色按色块分区 —— */
function potTerrace({ x0, x1, z0, z1, tiers = 4, rise = 0.22, blocks }) {
  // 本地：x 为进深方向（x0 靠墙、x1 外侧），z 沿墙；返回 Group（世界坐标）
  flowerMats();
  const G = flowerBedGeos(), steps = [], pots = [], tm = [], bm = [], bc = [];
  const depth = Math.abs(x1 - x0), sgn = Math.sign(x1 - x0), td = depth / tiers;
  const pot = merge([cyl(0.1, 0.075, 0.16, 0, 0, 0, 8), cyl(0.108, 0.108, 0.03, 0, 0.15, 0, 8)]);
  for (let t = 0; t < tiers; t++) {
    const xa = x0 + sgn * td * t, xb = x0 + sgn * td * (t + 1), y = (tiers - 1 - t) * rise;   // 靠墙最高
    if (y > 0) steps.push(RB(Math.min(xa, xb), Math.max(xa, xb), 0, y, Math.min(z0, z1), Math.max(z0, z1), 0.02, 1));
    const rows = Math.max(1, Math.round(td / 0.26));
    for (let r = 0; r < rows; r++) for (let z = Math.min(z0, z1) + 0.14; z < Math.max(z0, z1) - 0.1; z += 0.25) {
      const x = xa + sgn * td * (r + 0.5) / rows + rr(-0.03, 0.03), zz = z + rr(-0.03, 0.03);
      pots.push(TRS(x, y, zz, rr(0, 6))); tm.push(TRS(x, y + 0.12, zz, rr(0, 6.3), [1.0, 0.8, 1.0]));
      const col = blocks(zz, t);
      for (let k = 0; k < 3; k++) { bm.push(TRS(x + rr(-0.08, 0.08), y + 0.18 + rr(0, 0.08), zz + rr(-0.08, 0.08), rr(0, 6.3), rr(1.4, 1.9))); bc.push(new THREE.Color(col).multiplyScalar(rr(0.85, 1.1))); }
    }
  }
  if (!R2M.terracotta) R2M.terracotta = mat('flowers', { color: 0xa65a38, roughness: 0.85 });
  const g = new THREE.Group();
  if (steps.length) g.add(mesh(merge(steps), M.granite));
  g.add(instanced(pot, R2M.terracotta, pots, { cast: false }), instanced(G.tuft, R2M.fbLeaf, tm, { cast: false }), instanced(G.bloom, R2M.fbBloom, bm, { cast: false, colors: bc }));
  g.userData.potCount = pots.length;
  return g;
}
function star5(rO, rI, depth) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? rI : rO, a = Math.PI / 2 + i * Math.PI / 5; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); }
/* 齿轮外轮廓（带齿圆环），本地 XY 平面，挤出 depth */
function gearRing(R, inner, teeth, depth, toothH = 0.1, spokes = 0) {
  const s = new THREE.Shape(), N = teeth * 4;
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = (Math.floor((i + 1) / 2) % 2) ? R + toothH : R; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const h = new THREE.Path(); h.absarc(0, 0, inner, 0, Math.PI * 2, true); s.holes.push(h);
  const gs = [new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 })];
  if (spokes) { for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2, g = B(-0.035, 0.035, 0, inner, 0, depth); g.rotateZ(a); gs.push(g); } gs.push(cyl(inner * 0.28, inner * 0.28, depth, 0, 0, 0, 16).rotateX(Math.PI / 2)); }
  return merge(gs);
}

/* 胸像 v2：宽肩胸像 + 头部五官起伏；cap=true 时为军帽（帽顶 + 帽檐）。本地原点在底面中心，面朝 +Z */
function bust2(s = 1, { cap = false } = {}) {
  const g = [];
  const chest = new THREE.LatheGeometry([[0, 0], [0.74, 0], [0.8, 0.12], [0.76, 0.4], [0.58, 0.6], [0.3, 0.7], [0.14, 0.74], [0, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  chest.scale(1, 1, 0.52); g.push(chest);
  for (const sd of [-1, 1]) { const lp = new THREE.BoxGeometry(0.22, 0.32, 0.03); lp.rotateZ(sd * 0.5); lp.translate(sd * 0.16, 0.6, 0.36); g.push(lp); }   // 衣领
  g.push(cyl(0.13, 0.15, 0.24, 0, 0.7, 0.02, 14));
  const head = new THREE.SphereGeometry(0.25, 24, 18); head.scale(0.84, 1.08, 0.95); head.translate(0, 1.15, 0.03); g.push(head);
  const jaw = new THREE.SphereGeometry(0.17, 16, 10); jaw.scale(1, 0.75, 0.9); jaw.translate(0, 1.0, 0.09); g.push(jaw);
  const nose = new THREE.ConeGeometry(0.045, 0.12, 8); nose.rotateX(Math.PI / 2 - 0.25); nose.translate(0, 1.13, 0.28); g.push(nose);
  const brow = new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8); brow.rotateZ(Math.PI / 2); brow.translate(0, 1.21, 0.22); g.push(brow);
  for (const sd of [-1, 1]) { const ch = new THREE.SphereGeometry(0.06, 8, 6); ch.translate(sd * 0.1, 1.07, 0.2); g.push(ch); const ear = new THREE.SphereGeometry(0.055, 8, 6); ear.scale(0.45, 1, 0.8); ear.translate(sd * 0.215, 1.13, 0.0); g.push(ear); }
  if (cap) {
    const crown = new THREE.CylinderGeometry(0.27, 0.235, 0.2, 24); crown.scale(1, 1, 1.08); crown.translate(0, 1.36, 0.0); g.push(crown);
    const visor = new THREE.CylinderGeometry(0.25, 0.25, 0.025, 20, 1, false, -Math.PI / 2, Math.PI); visor.scale(1, 1, 0.75); visor.rotateX(0.18); visor.translate(0, 1.28, 0.1); g.push(visor);
    const flap = new THREE.TorusGeometry(0.245, 0.03, 6, 24); flap.rotateX(Math.PI / 2); flap.translate(0, 1.28, 0.0); g.push(flap);
  }
  const m = merge(g); m.scale(s, s, s); return m;
}

/* —— v5 军帽胸像（雷锋，L050 L052）：雕塑化的头部（细分球按面部特征位移：眉弓、眼窝、鼻、颧、唇、下颌收窄、下巴）
 *    + 有帽檐/帽墙/软顶的大檐帽与帽徽 + 宽肩胸像（肩章、翻领、领章、胸袋、纽扣），头肩比约 0.47。本地 +Z 为正面，底面 y=0 —— */
function bustCap(s = 1) {
  const g = [];
  const gs = (x, y, cx, cy, sx, sy) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((y - cy) ** 2) / (2 * sy * sy));
  // 胸像躯干：车削轮廓（平肩、胸部饱满），截面压扁为椭圆（深/宽 ≈ 0.5），肩宽约 1.28
  const tor = new THREE.LatheGeometry([[0, 0], [0.6, 0], [0.63, 0.18], [0.64, 0.42], [0.63, 0.56], [0.59, 0.65], [0.5, 0.71], [0.36, 0.755], [0.2, 0.78], [0, 0.79]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  { const tp = tor.attributes.position; for (let i = 0; i < tp.count; i++) { const z = tp.getZ(i), y = tp.getY(i); tp.setZ(i, z * (z > 0 ? 0.52 + 0.06 * Math.sin(Math.min(1, y / 0.6) * Math.PI) : 0.46)); } tor.computeVertexNormals(); }
  g.push(tor);
  // 颈 + 立领 / 翻领
  g.push(cyl(0.12, 0.14, 0.22, 0, 0.72, 0.01, 18));
  { const col = new THREE.CylinderGeometry(0.16, 0.19, 0.12, 24, 1, true, -Math.PI * 0.85, Math.PI * 1.7); col.translate(0, 0.8, 0.0); g.push(col); }
  for (const sd of [-1, 1]) {
    const lap = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(sd * 0.2, 0.06), new THREE.Vector2(sd * 0.17, 0.2), new THREE.Vector2(sd * 0.03, 0.17)]);
    const lg = new THREE.ExtrudeGeometry(lap, { depth: 0.03, bevelEnabled: false }); lg.rotateX(-0.45); lg.translate(0, 0.58, 0.285); g.push(lg);           // 翻领
    g.push(RB(sd * 0.12 - 0.04, sd * 0.12 + 0.04, 0.72, 0.78, 0.2, 0.26, 0.01, 1));                                                                   // 领章
    const ep = RB(-0.12, 0.12, 0, 0.03, -0.07, 0.07, 0.01, 1); ep.rotateZ(sd * -0.42); ep.translate(sd * 0.47, 0.705, 0.0); g.push(ep);       // 肩章
    g.push(RB(sd * 0.27 - 0.1, sd * 0.27 + 0.1, 0.4, 0.46, 0.3, 0.35, 0.012, 1), RB(sd * 0.27 - 0.09, sd * 0.27 + 0.09, 0.24, 0.4, 0.29, 0.325, 0.012, 1));   // 胸袋
  }
  for (const y of [0.2, 0.36, 0.52]) { const b = new THREE.SphereGeometry(0.02, 8, 6); b.translate(0, y, 0.36); g.push(b); }
  // 头部：宽 0.34 高 0.46 深 0.4（未含帽），面部按高斯位移
  const hd = new THREE.SphereGeometry(1, 48, 40), hp = hd.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    const f = Math.max(0, z);                                                // 正面权重
    let d = 0;
    d += 0.24 * gs(x, y, 0, -0.1, 0.09, 0.2) * f;                          // 鼻梁 / 鼻
    d += 0.08 * gs(x, y, 0, -0.3, 0.15, 0.06) * f;                         // 鼻底
    d += 0.1 * gs(x, y, 0, 0.22, 0.45, 0.07) * f;                          // 眉弓
    d -= 0.12 * (gs(x, y, -0.33, 0.08, 0.13, 0.08) + gs(x, y, 0.33, 0.08, 0.13, 0.08)) * f;   // 眼窝
    d += 0.09 * (gs(x, y, -0.46, -0.18, 0.15, 0.14) + gs(x, y, 0.46, -0.18, 0.15, 0.14)) * f; // 颧骨（笑意）
    d += 0.06 * gs(x, y, 0, -0.5, 0.22, 0.06) * f - 0.05 * gs(x, y, 0, -0.55, 0.2, 0.02) * f;  // 唇 + 唇缝
    d += 0.12 * gs(x, y, 0, -0.84, 0.22, 0.1) * f;                          // 下巴
    let r = 1 + d;
    const jaw = y < -0.1 ? 1 - 0.3 * Math.pow((-y - 0.1) / 0.9, 1.4) : 1;  // 下颌收窄
    x *= jaw; if (y < -0.3 && z < 0) z *= 0.85;                             // 后颈收
    hp.setXYZ(i, x * r * 0.2, y * r * 0.25, z * r * 0.225);
  }
  hd.computeVertexNormals(); hd.translate(0, 1.1, 0.03); g.push(hd);
  for (const sd of [-1, 1]) { const ear = new THREE.SphereGeometry(0.05, 10, 8); ear.scale(0.4, 1.2, 0.8); ear.translate(sd * 0.198, 1.08, 0.0); g.push(ear); }
  // 大檐帽：帽墙（略外撇）+ 软顶（前高后低）+ 帽檐（前下倾）+ 帽徽五角星
  { const band = new THREE.CylinderGeometry(0.225, 0.212, 0.1, 32, 1, true); band.scale(1, 1, 1.1); band.translate(0, 1.29, 0.03); g.push(band);
    const top = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2); const tq = top.attributes.position;
    for (let i = 0; i < tq.count; i++) { const x = tq.getX(i), y = tq.getY(i), z = tq.getZ(i); tq.setXYZ(i, x * 0.235, y * (0.11 + 0.06 * Math.max(0, z)), z * 0.26); }
    top.computeVertexNormals(); top.translate(0, 1.34, 0.03); g.push(top);
    const rim = new THREE.TorusGeometry(0.232, 0.02, 6, 32); rim.rotateX(Math.PI / 2); rim.scale(1, 1, 1.1); rim.translate(0, 1.34, 0.03); g.push(rim);
    const visor = new THREE.CylinderGeometry(0.22, 0.22, 0.018, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84); visor.scale(1, 1, 0.78); visor.translate(0, 0, 0.03); visor.rotateX(0.3); visor.translate(0, 1.245, 0.1); g.push(visor);
    const st = star5(0.035, 0.015, 0.012); st.translate(0, 1.3, 0.262); g.push(st); }
  const m = merge(g); m.scale(s, s, s); return m;
}

/* —— 雷锋雕像（L049–L053）—— */
function buildLeifeng2() {
  const [x, z] = MAP.markers['雷锋雕像'], id = 'lm.leifeng';
  registerPart({ id, parent: 'zone.garden', name: '雷锋雕像', category: '雕塑', basis: '实拍照片 L049–L053',
    desc: '依据：实拍照片 L049 L050 L051 L052 L053；尺寸推定。戴军帽的铜质胸像，立在约 2.6 m 高的黑色花岗岩方碑座上，碑正面竖排金色行书题字“向雷锋同志学习 毛泽东”；碑座位于抬高约 0.3 m 的铺装小广场上，前（东）侧有台阶；广场前方立红色立体字“辽宁省实验中学”与白色底座红字“1949—2023”；四周松树（L050 原站说明“松间，朝东北望雕像”；雕像朝东为推断：原站点位均在雕像东侧）。', craft: MATLIB.bronze.craft });
  const g = locGroup(x, z, Math.PI / 2);   // 本地 +Z = 世界 +X（东）
  const plaza = [RB(-5, 5, 0, 0.3, -5, 5.2, 0.04), RB(-4.6, 4.6, 0.3, 0.32, -4.6, 4.8, 0.01)];
  const steps = [RB(-5, 5, 0, 0.15, 5.2, 5.75, 0.03)];
  const ped = [RB(-1.15, 1.15, 0.3, 0.68, -0.95, 0.95, 0.03), RB(-0.82, 0.82, 0.68, 3.28, -0.62, 0.62, 0.03), RB(-0.9, 0.9, 3.28, 3.4, -0.7, 0.7, 0.02)];
  const bust = bustCap(1.2); bust.translate(0, 3.4, 0);
  const tN = [0, 1];  // 本地正面
  const t1 = textPlane('向雷锋', 0.36, 2.3, 0.625, tN, 1.75, { vertical: true, color: '#e3bf63', weight: 700, night: [0.05, 0.6], brush: 'BRUSH', stroke: 0.02 });
  const t2 = textPlane('同志学习', -0.04, 2.0, 0.625, tN, 2.2, { vertical: true, color: '#e3bf63', weight: 700, night: [0.05, 0.6], brush: 'BRUSH', stroke: 0.02 });
  const t3 = textPlane('毛泽东', -0.5, 1.45, 0.625, tN, 1.05, { vertical: true, color: '#e3bf63', weight: 600, night: [0.05, 0.6], brush: 'BRUSH', stroke: 0.015 });
  g.add(mesh(merge(plaza), M.granite), mesh(merge(steps), M.granite), mesh(merge(ped), M.blackGranite), mesh(bust, M.bronzePatina || (M.bronzePatina = mat('bronze', { color: 0x6a6448, roughness: 0.5, metalness: 0.75 }))), t1, t2, t3);
  reg(id + '.statue', id, '铜像、黑色花岗岩碑座与铺装平台', g, { desc: '铜铸胸像（v5 重塑：大檐军帽带帽檐与五角星帽徽，面部有眉弓/鼻/颧/唇/下巴起伏，宽肩胸像带肩章、翻领与领章、胸袋与纽扣，头肩比约 0.47；青铜绿褐色铜锈，L050 L052；高约 1.6 m）；黑色花岗岩方碑座高约 2.6 m（含底座约 3.1 m），正面竖排金色题字“向雷锋同志学习 毛泽东”（L050 L052）；抬高约 0.3 m 的花岗岩铺装平台，东侧台阶（L052）。', craft: MATLIB.blackGranite.craft, material: ['bronze', 'blackGranite', 'gold', 'granite'] });
  // 红色立体字 + 白色底座（v5，L052）：手写体红字高约 0.8 m，立在白色长条底座上，位于碑座正前方平台地面，字顶低于碑座题字；
  // 底座中央红色块内白字“1949—2023”，两侧红线
  const s = locGroup(x + 3.6, z + 0.9, Math.PI / 2, 0.3);
  const red = { color: '#d42a1f', key: 'redSign', weight: 900, emissive: 0x500000, night: [0, 0.6], metal: 0.15, brush: 'BRUSH', stroke: 0.035 };
  const letters = [];
  for (const dz of [0, -0.035, -0.07]) letters.push(textPlane('辽宁省实验中学', 0, 0.3 + 0.52, dz, [0, 1], 1.04, red));   // 画布含留白，字形高约 0.8 m
  const base = RB(-2.3, 2.3, 0, 0.3, -0.28, 0.12, 0.03);
  const block = RB(-0.62, 0.62, 0.02, 0.28, 0.1, 0.135, 0.01, 1);
  const date = textPlane('1949—2023', 0, 0.15, 0.137, [0, 1], 0.27, { color: '#ffffff', key: 'paint', weight: 700, emissive: 0, night: [0, 0.3], metal: 0 });
  const lines = [B(-2.15, -0.7, 0.135, 0.165, 0.12, 0.13), B(0.7, 2.15, 0.135, 0.165, 0.12, 0.13)];
  s.add(mesh(base, M.white), mesh(merge([block, ...lines]), M.redSign), date, ...letters);
  reg(id + '.sign', id, '红色立体字“辽宁省实验中学”与“1949—2023”底座', s, { basis: '实拍照片 L052', desc: '依据：实拍照片 L052；尺寸推定。碑座正前方平台地面上的白色长条底座（长约 4.6 m、高 0.3 m），其上立红色手写体立体字“辽宁省实验中学”（字高约 0.8 m，字顶低于碑座题字）；底座正面中央红色块内白字“1949—2023”，两侧红线。', craft: MATLIB.redSign.craft, material: ['redSign', 'coating', 'paint'] });
  // 雕像正前方小广场保持通透：路灯/长椅/垃圾桶挪到广场两侧（19-trees buildHedgesAndProps 读取）
  PROP_CLEAR.push({ c: [x, z], dir: [1, 0], front: [-1.5, 15], half: 6.5, side: 7.5 });
  SCULPT_SPOTS.push([x, 3.8, z]); PINE_SPOTS.push({ c: [x, z], r: 9, n: 8 }); NO_TREE.push({ c: [x + 2, z], r: 7 });
}

/* —— 车向忱雕像（L075 L076）：无喷泉 —— */
function buildChe2() {
  const [x, z] = MAP.markers['车向忱雕像'], id = 'lm.che';
  registerPart({ id, parent: 'zone.garden', name: '车向忱雕像', category: '雕塑', basis: '实拍照片 L075 L076',
    desc: '依据：实拍照片 L075 L076；尺寸推定。铜质胸像 + 黑色方碑座（碑面竖排金字“一代师表”），立在抬高的石材平台上，平台边一圈矮台阶；周边灌木绿篱与园路。更正：L075 中的“喷泉”实为工人用水管浇水，现场无喷泉水池，已删除。车向忱为学校创办人之一。雕像朝西为推断（原站点位在雕像西侧）。', craft: MATLIB.bronze.craft });
  const g = locGroup(x, z, -Math.PI / 2);   // 本地 +Z = 世界 −X（西）
  const plat = [arcSolid(0, 0, 0, 4.0, 0, Math.PI * 2, 0.2, 0.45, 48), arcSolid(0, 0, 0, 4.6, 0, Math.PI * 2, 0, 0.2, 48)];
  const ped = [RB(-1.0, 1.0, 0.45, 0.75, -0.85, 0.85, 0.03), RB(-0.72, 0.72, 0.75, 2.95, -0.58, 0.58, 0.03), RB(-0.78, 0.78, 2.95, 3.05, -0.64, 0.64, 0.02)];
  const bust = bust2(1.4); bust.translate(0, 3.05, 0);
  const t1 = textPlane('一代师表', 0.12, 1.95, 0.585, [0, 1], 1.45, { vertical: true, color: '#e3bf63', weight: 700, night: [0.05, 0.6] });
  const t2 = textPlane('车向忱先生', -0.38, 1.45, 0.585, [0, 1], 0.7, { vertical: true, color: '#d9b45a', weight: 500, night: [0.05, 0.5] });
  g.add(mesh(merge(plat), M.granite), mesh(merge(ped), M.blackGranite), mesh(bust, M.bronze), t1, t2);
  reg(id + '.statue', id, '铜像、黑色碑座与石材平台', g, { desc: '铜铸胸像（高约 1.7 m）；黑色花岗岩碑座约 2.3 m，碑面竖排金字“一代师表”（L076）；圆形石材平台高约 0.45 m，边缘一圈矮台阶（L075）。', craft: MATLIB.blackGranite.craft, material: ['bronze', 'blackGranite', 'gold', 'granite'] });
  const hed = [];
  for (let k = 0; k < 14; k++) { const a = Math.PI * 0.2 + k / 13 * Math.PI * 1.6;
    const r = 6.0, hx = Math.sin(a) * r, hz = Math.cos(a) * r, gg = RB(-0.9, 0.9, 0, 0.85, -0.4, 0.4, 0.15, 2); gg.rotateY(a); gg.translate(hx, 0, hz); hed.push(gg); }
  const h = locGroup(x, z, -Math.PI / 2); h.add(mesh(merge(hed), M.shrub));
  reg(id + '.hedge', id, '周边灌木绿篱', h, { desc: '平台背后与两侧的修剪绿篱（L075 L076），正面（西）留出园路入口。', craft: MATLIB.shrub.craft, material: ['shrub'] });
  SCULPT_SPOTS.push([x, 3.6, z]);
}

/* —— 青春时代（L068–L070）—— */
function buildYouth2() {
  const [x, z] = MAP.markers['青春时代'], id = 'lm.youth';
  registerPart({ id, parent: 'zone.garden', name: '青春时代（雕塑）', category: '雕塑', basis: '实拍照片 L068–L070',
    desc: '依据：实拍照片 L068 L069 L070；尺寸推定。红橙色钢板镂空齿轮时钟：外圈大齿轮环内排 1–12 立体数字，右下与左下另有大小辐条齿轮；钟面中央为奔跑人物剪影；立在黑色长条底座上，金色字牌“青春时代 YOUTH TIME”。位于主楼通往食堂的绿化小径旁（L070 原站说明）。', craft: MATLIB.orangeSteel.craft });
  const g = locGroup(x, z, Math.PI / 2);
  const cy = 1.68, d = 0.18, parts = [];
  const ring = gearRing(1.12, 0.9, 40, d, 0.11); ring.translate(0, cy, -d / 2); parts.push(ring);
  for (const [gx, gy, R, t, sp] of [[0.78, cy - 0.78, 0.4, 14, 6], [1.42, 0.62, 0.42, 14, 6], [-0.98, 0.62, 0.27, 10, 5], [1.75, 1.15, 0.2, 8, 0]]) { const gr = gearRing(R, R * 0.72, t, d, 0.08, sp); gr.translate(gx, gy, -d / 2); parts.push(gr); }
  // 中央奔跑人物
  const fs = new THREE.Shape(); const P = [[-0.1, 1.2], [0.12, 1.25], [0.3, 0.75], [0.75, 0.55], [0.7, 0.45], [0.25, 0.6], [0.2, 0.2], [0.55, -0.45], [0.95, -0.55], [0.92, -0.68], [0.45, -0.62], [0.05, 0.0], [-0.3, -0.35], [-0.7, -0.95], [-0.82, -0.88], [-0.48, -0.3], [-0.2, 0.3], [-0.55, 0.5], [-0.85, 0.32], [-0.9, 0.4], [-0.55, 0.68], [-0.15, 0.8]];
  P.forEach(([px, py], i) => i ? fs.lineTo(px * 0.72, py * 0.72) : fs.moveTo(px * 0.72, py * 0.72));
  const fig = new THREE.ExtrudeGeometry(fs, { depth: d, bevelEnabled: false }); fig.translate(-0.05, cy - 0.12, -d / 2); parts.push(fig, new THREE.SphereGeometry(0.15, 12, 10).translate(0.05, cy + 0.82, 0));
  // 支撑：齿环底部落在底座上
  parts.push(B(-0.06, 0.06, 0.36, cy - 0.9, -0.06, 0.06));
  // 1–12 数字（画布贴图，双面）
  const c = cnv(512, 512), cx = c.getContext('2d'); cx.clearRect(0, 0, 512, 512); cx.fillStyle = '#ffffff'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `900 60px ${FONT}`;
  for (let k = 1; k <= 12; k++) { const a = Math.PI / 2 - k / 12 * Math.PI * 2; cx.fillText(String(k), 256 + Math.cos(a) * 172, 256 - Math.sin(a) * 172); }
  const nt = new THREE.CanvasTexture(c); nt.colorSpace = THREE.SRGBColorSpace;
  const numM = mat('orangeSteel', { color: 0xe8701c, map: nt, alphaTest: 0.5, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide });
  const nums = [];
  for (const zz of [d / 2 + 0.01, -d / 2 - 0.01]) { const pg = new THREE.PlaneGeometry(2.25, 2.25); pg.translate(0, cy, zz); nums.push(pg); }
  const base = [RB(-1.75, 1.95, 0, 0.36, -0.42, 0.42, 0.03)];
  const plate = textPlane('青春时代', 0, 0.19, 0.43, [0, 1], 0.26, { color: '#e2bf5e', weight: 800, night: [0.05, 0.5] });
  const plate2 = textPlane('YOUTH TIME', 0.95, 0.19, 0.43, [0, 1], 0.14, { color: '#e2bf5e', weight: 700, night: [0.05, 0.5] });
  g.add(mesh(merge(parts), M.orange), mesh(merge(nums), numM, { cast: false }), mesh(merge(base), M.blackGranite), plate, plate2);
  reg(id + '.sculpture', id, '齿轮时钟、数字与奔跑人物', g, { desc: '外圈 40 齿大齿环（外径约 2.4 m）+ 3 个辐条齿轮 + 1 个小齿轮；环内 1–12 数字；中央奔跑人物剪影；黑色底座（约 3.7 × 0.36 m）正面金字“青春时代 YOUTH TIME”（L069 L070）。', craft: MATLIB.orangeSteel.craft, material: ['orangeSteel', 'blackGranite', 'gold'] });
  SCULPT_SPOTS.push([x, 1.8, z]);
}

/* —— 爱因斯坦门（L037–L042）：小路穿过门洞，两侧二月兰/丁香/海棠 —— */
function buildEinstein2() {
  const [x, z] = MAP.markers['爱因斯坦门'], id = 'lm.einstein';
  const p22 = MAP.polys.path22, dx = p22[1][0] - p22[0][0], dz = p22[1][1] - p22[0][1], ry = Math.atan2(dx, dz);   // 本地 +Z 沿 path22（门洞通行方向）
  registerPart({ id, parent: 'zone.garden', name: '爱因斯坦门', category: '雕塑', basis: '实拍照片 L037–L042',
    desc: '依据：实拍照片 L037 L038（L039–L042 同场景）；尺寸推定。米黄色石板门框约 2.6 m 宽 × 3.2 m 高 × 0.35 m 厚，门洞为爱因斯坦侧脸剪影镂空（下缘开口落地，小路正好穿过）；一侧刻 E=mc²、β、GM/r 等公式，另一侧刻圆形符号与竖排小字；两侧紫色二月兰与丁香、海棠花丛（L037）。门洞通行方向取 path22 走向（marker 恰在 path22 上；原站点位 L037/L038 亦在 path22 上，镜头沿路拍门，推断）。', craft: '石材雕刻拼装，内衬钢骨架。' });
  const g = locGroup(x, z, ry);
  const W = 2.6, H = 3.2, T = 0.35;
  // v5：门洞 = 爱因斯坦侧脸剪影（脸朝本地 +X），连续贝塞尔轮廓：后肩 → 后颈 → 后脑 → 蓬松卷发 → 额头 → 眉弓 → 眼窝 → 鼻 → 胡须 → 唇 → 下巴 → 颈前 → 前胸落地
  const sh = new THREE.Shape(); sh.moveTo(-W / 2, 0); sh.lineTo(-0.78, 0);
  const C = [   // [cp1x, cp1y, cp2x, cp2y, x, y]
    [-0.78, 0.45, -0.52, 0.66, -0.46, 0.86],      // 后肩 → 后颈
    [-0.42, 1.08, -0.8, 1.28, -0.8, 1.72],        // 后脑
    [-0.98, 1.84, -1.06, 2.0, -0.96, 2.14],       // 卷发团 1
    [-1.08, 2.3, -1.02, 2.48, -0.86, 2.5],        // 卷发团 2
    [-0.88, 2.74, -0.7, 2.86, -0.5, 2.8],         // 卷发团 3
    [-0.42, 2.98, -0.24, 2.97, -0.12, 2.88],      // 头顶卷发
    [0.0, 3.0, 0.22, 2.94, 0.3, 2.8],             // 前额上方卷发
    [0.48, 2.84, 0.64, 2.7, 0.56, 2.54],          // 额前发梢
    [0.52, 2.44, 0.6, 2.3, 0.6, 2.2],             // 额头
    [0.62, 2.12, 0.69, 2.07, 0.66, 2.0],          // 眉弓
    [0.63, 1.96, 0.6, 1.95, 0.61, 1.9],           // 眼窝
    [0.67, 1.8, 0.8, 1.72, 0.84, 1.65],           // 鼻梁 → 鼻尖
    [0.82, 1.6, 0.72, 1.6, 0.66, 1.6],            // 鼻底
    [0.72, 1.58, 0.76, 1.53, 0.72, 1.49],         // 胡须
    [0.68, 1.46, 0.65, 1.45, 0.66, 1.42],         // 上唇
    [0.68, 1.39, 0.69, 1.37, 0.66, 1.34],         // 下唇
    [0.63, 1.3, 0.67, 1.22, 0.6, 1.18],           // 下巴
    [0.52, 1.12, 0.42, 1.1, 0.37, 1.04],          // 颌下
    [0.33, 0.94, 0.36, 0.84, 0.4, 0.76],          // 颈前
    [0.52, 0.5, 0.84, 0.32, 0.86, 0.0],           // 前胸落地
  ];
  for (const c of C) sh.bezierCurveTo(...c);
  sh.lineTo(W / 2, 0); sh.lineTo(W / 2, H); sh.lineTo(-W / 2, H); sh.lineTo(-W / 2, 0);
  // 米黄石板（带水渍色斑：自顶部流下的竖向暗纹 + 斑驳色块），正面 UV = 形状坐标
  const stC = cnv(512, 640), sx = stC.getContext('2d'); noiseFill(stC, [214, 204, 172], 14);
  for (let i = 0; i < 26; i++) { const gx = rr(0, 512), gy = rr(0, 640), r = rr(30, 120), gg = sx.createRadialGradient(gx, gy, 0, gx, gy, r); const d = rand() < 0.5; gg.addColorStop(0, d ? 'rgba(120,112,84,0.16)' : 'rgba(250,244,222,0.18)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = gg; sx.fillRect(0, 0, 512, 640); }
  for (let i = 0; i < 70; i++) { const x0 = rr(0, 512), len = rr(40, 320) * (rand() < 0.3 ? 1.8 : 1), w = rr(2, 14), gg = sx.createLinearGradient(0, 0, 0, len); gg.addColorStop(0, `rgba(70,72,56,${rr(0.12, 0.3).toFixed(2)})`); gg.addColorStop(1, 'rgba(70,72,56,0)'); sx.fillStyle = gg; sx.fillRect(x0, 0, w, len); }
  const stT = new THREE.CanvasTexture(stC); stT.colorSpace = THREE.SRGBColorSpace; stT.wrapS = stT.wrapT = THREE.RepeatWrapping; stT.repeat.set(1 / W, 1 / H); stT.offset.set(0.5, 0); stT.anisotropy = MAX_ANISO;
  const einStone = mat('beigeStone', { map: stT, roughness: 0.88, color: 0xffffff });
  const slab = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 }); slab.translate(0, 0, -T / 2);
  // 刻字贴图
  const engr = (lines, w, h, font) => { const c = cnv(w, h), cx = c.getContext('2d'); cx.clearRect(0, 0, w, h); cx.strokeStyle = cx.fillStyle = 'rgba(95,78,52,0.95)'; cx.lineWidth = 6; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    // 凹刻：先画右下亮边（刻槽下沿受光），再画左上暗边与槽底，形成内凹观感
    const pass = (dx, dy, col) => { cx.strokeStyle = cx.fillStyle = col; for (const [t, px, py, sz, rot] of lines) { cx.save(); cx.translate(px + dx, py + dy); cx.rotate(rot || 0); cx.font = `600 ${sz}px ${font || FONT}`; if (t === 'O') { cx.beginPath(); cx.arc(0, 0, sz / 2, 0, 7); cx.stroke(); cx.beginPath(); cx.arc(0, 0, sz / 4, 0, 7); cx.stroke(); } else cx.fillText(t, 0, 0); cx.restore(); } };
    pass(2.5, 2.5, 'rgba(250,244,226,0.9)'); pass(-1.5, -1.5, 'rgba(70,58,38,0.95)'); pass(0, 0, 'rgba(128,112,82,0.95)');
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return mat('beigeStone', { map: tx, transparent: true, alphaTest: 0.3, roughness: 0.9, depthWrite: false }); };
  const mR = engr([['E=mc²', 128, 70, 46, -0.35], ['β', 128, 170, 70], ['GM/r', 128, 270, 44, 0.3], ['Δρ', 120, 360, 46], ['ψ', 128, 440, 56], ['ν=c/λ', 128, 520, 36, -0.2]], 256, 600, 'serif');
  const mL = engr([['O', 70, 60, 56], ['O', 150, 60, 56], ['O', 110, 120, 44], ['爱', 110, 230, 40], ['因', 110, 280, 40], ['斯', 110, 330, 40], ['坦', 110, 380, 40]], 220, 460);
  const fs = [];
  const mkP = (m, w, h, px, py, side) => { const pg = new THREE.PlaneGeometry(w, h); if (side < 0) pg.rotateY(Math.PI); pg.translate(px, py, side * (T / 2 + 0.03)); const ms = mesh(pg, m, { cast: false }); ms.userData.noAO = true; return ms; };
  for (const sd of [1, -1]) g.add(mkP(mR, 0.42, 1.0, sd * 1.0, 2.3, sd), mkP(mL, 0.42, 0.88, -sd * 1.03, 2.35, sd));
  g.add(mesh(slab, einStone), mesh(RB(-1.45, 1.45, -0.05, 0.08, -0.3, 0.3, 0.02), M.beigeTrim));
  reg(id + '.gate', id, '石板门框与侧脸剪影门洞', g, { desc: '米黄石板门框约 2.6 × 3.2 × 0.35 m，门洞为爱因斯坦侧脸剪影镂空（v5：贝塞尔曲线连续轮廓——蓬松卷发、额头、眉弓、鼻、胡须、嘴唇、下巴、颈与前胸，脸朝门正面右侧），下缘开口落地；石板米黄带自上而下的水渍色斑；一侧凹刻 E=mc²、β、GM/r 等公式，另一侧凹刻圆形符号与竖排“爱因斯坦”（L037 L038 L039）。', craft: '石材雕刻拼装，内衬钢骨架。', material: ['beigeStone'] });
  // 小路 + 花境
  const pg = locGroup(x, z, ry, 0.045);
  const walk = RB(-0.7, 0.7, 0, 0.03, -9, 9, 0.01, 1);
  pg.add(mesh(walk, M.paver, { cast: false }));
  pg.add(flowerBed([[-4.2, -8, -0.85, -0.45], [0.85, -8, 4.2, -0.45], [-4.2, 0.45, -0.85, 8], [0.85, 0.45, 4.2, 8]], { colors: [0x9a8cd6, 0xa99ade, 0x8a7cc8, 0xb3a6e2, 0x9384d0], density: 22, white: 0.12 }));
  reg(id + '.flowers', id, '穿门小路与二月兰花境', pg, { basis: '实拍照片 L037 L038', desc: '依据：实拍照片 L037 L038；范围推定。一条约 1.4 m 宽的混凝土砖小路沿 path22 方向正好穿过门洞；两侧成片紫色二月兰，夹杂白/粉色花（丁香、海棠见“乔木”实例）；照片中周围树干刷白（未建模）。', craft: MATLIB.flowers.craft, material: ['flowers', 'paver'] });
  const L = (lx, lz) => [x + Math.sin(ry) * lz + Math.cos(ry) * lx, z + Math.cos(ry) * lz - Math.sin(ry) * lx];
  for (const [lx, lz, t] of [[-5, -4, 'lilac'], [5.2, 3, 'lilac'], [-5.5, 5, 'blossom'], [5.5, -6, 'blossom']]) { const [wx, wz] = L(lx, lz); GARDEN_TREES.push([t, wx, wz, 0.8]); }
  NO_TREE.push({ c: [x, z], r: 6 });
}

/* —— 老校门（重建，L079）—— */
function buildOldGate2() {
  const [x, z] = MAP.markers['老校门'], id = 'lm.oldgate';
  registerPart({ id, parent: 'zone.garden', name: '老校门（重建）', category: '雕塑', basis: '实拍照片 L079',
    desc: '依据：实拍照片 L079；尺寸推定。两根米白色石柱跨 path1 布置（位置据地图 marker）：柱顶为蓝绿色琉璃瓦小四坡顶（像小亭盖）+ 宝顶，柱身上部为方形回纹格窗，中部红五角星，下面一条红色竖带，带内白底竖排黑字“辽宁省实验中学”；柱间白色铁艺门（半开），门上红色菱形格图案。', craft: '砖砌/混凝土柱抹灰刷白；琉璃瓦小坡顶；铁艺门扇。' });
  const p1 = MAP.polys.path1; let gx = x; for (let i = 0; i < p1.length - 1; i++) { const a = p1[i], b = p1[i + 1]; if ((z - a[1]) * (z - b[1]) <= 0) gx = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); }
  const half = 3.5, wp = 0.62;   // 柱中心到路中线；柱半宽
  const white = [], glazed = [], latt = [], red = [], panel = [], iron = [], diam = [];
  const texts = [];
  for (const s of [-1, 1]) {
    const cx = gx + s * half;
    white.push(RB(cx - 0.8, cx + 0.8, 0, 0.85, z - 0.8, z + 0.8, 0.03), RB(cx - wp, cx + wp, 0.85, 3.85, z - wp, z + wp, 0.02), RB(cx - 0.72, cx + 0.72, 3.85, 4.0, z - 0.72, z + 0.72, 0.02));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) white.push(RB(cx + sx * (wp - 0.24), cx + sx * (wp + 0.04), 0.85, 3.85, z + sz * (wp - 0.24), z + sz * (wp + 0.04), 0.02));   // 角部壁柱
    // 琉璃瓦小四坡顶：檐板 + 四坡 + 宝顶
    glazed.push(RB(cx - 1.2, cx + 1.2, 4.2, 4.32, z - 1.2, z + 1.2, 0.02), RB(cx - 0.8, cx + 0.8, 4.0, 4.2, z - 0.8, z + 0.8, 0.02));
    for (const [bx, bz] of [[-0.55, 0.85], [0, 0.85], [0.55, 0.85], [-0.55, -0.85], [0, -0.85], [0.55, -0.85], [0.85, -0.55], [0.85, 0], [0.85, 0.55], [-0.85, -0.55], [-0.85, 0], [-0.85, 0.55]]) glazed.push(B(cx + bx - 0.09, cx + bx + 0.09, 4.0, 4.2, z + bz - 0.09, z + bz + 0.09));   // 斗栱状托块
    const roof = new THREE.ConeGeometry(1.68, 0.62, 4, 1); roof.rotateY(Math.PI / 4); roof.translate(cx, 4.32 + 0.31, z); glazed.push(roof);
    const fin = new THREE.OctahedronGeometry(0.16); fin.scale(1, 1.4, 1); glazed.push(cyl(0.04, 0.06, 0.2, cx, 4.85, z, 8), fin.translate(cx, 5.15, z));
    // 方形回纹格窗（四面）：本地面坐标（x 沿面、y 向上、z 外凸 0–0.05）→ 旋转到各面
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const S = 0.42, yc = 3.35, lg = [B(-S, S, yc + S - 0.05, yc + S, 0, 0.05), B(-S, S, yc - S, yc - S + 0.05, 0, 0.05), B(-S, -S + 0.05, yc - S, yc + S, 0, 0.05), B(S - 0.05, S, yc - S, yc + S, 0, 0.05),
        B(-0.17, 0.17, yc + 0.14, yc + 0.18, 0, 0.04), B(-0.17, 0.17, yc - 0.18, yc - 0.14, 0, 0.04), B(-0.17, -0.13, yc - 0.18, yc + 0.18, 0, 0.04), B(0.13, 0.17, yc - 0.18, yc + 0.18, 0, 0.04),
        B(-0.02, 0.02, yc - S, yc - 0.18, 0, 0.04), B(-0.02, 0.02, yc + 0.18, yc + S, 0, 0.04), B(-S, -0.17, yc - 0.02, yc + 0.02, 0, 0.04), B(0.17, S, yc - 0.02, yc + 0.02, 0, 0.04)];
      const q = merge(lg); q.rotateY(Math.atan2(nx, nz)); q.translate(cx + nx * wp, 0, z + nz * wp); latt.push(q);
    }
    // 红五角星 + 红色竖带 + 白底黑字（南北两面）
    for (const nz of [1, -1]) {
      const st = star5(0.21, 0.085, 0.04); if (nz < 0) st.rotateY(Math.PI); st.translate(cx, 2.62, z + nz * (wp + 0.045)); red.push(st);
      red.push(B(cx - 0.4, cx + 0.4, 0.85, 2.82, nz > 0 ? z + wp : z - wp - 0.025, nz > 0 ? z + wp + 0.025 : z - wp));
      for (let y = 1.0; y < 2.8; y += 0.2) panel.push(B(cx - 0.4, cx + 0.4, y - 0.012, y + 0.012, nz > 0 ? z + wp + 0.025 : z - wp - 0.03, nz > 0 ? z + wp + 0.03 : z - wp - 0.025));   // 红带砖缝白线
      panel.push(B(cx - 0.17, cx + 0.17, 0.9, 2.42, nz > 0 ? z + wp + 0.025 : z - wp - 0.04, nz > 0 ? z + wp + 0.04 : z - wp - 0.025));
      texts.push(textPlane('辽宁省实验中学', cx, 1.66, z + nz * (wp + 0.045), [0, nz], 1.5, { vertical: true, color: '#1b1b1b', key: 'blackGranite', weight: 600, emissive: 0, night: [0, 0], metal: 0, brush: 'BRUSH' }));
    }
  }
  // 白色铁艺门（两扇，向北半开），中部红色菱形格
  for (const s of [-1, 1]) {
    const hx = gx + s * (half - wp - 0.05), L = half - wp - 0.12, open = s * 1.0;
    const leaf = new THREE.Group(); leaf.position.set(hx, 0, z); leaf.rotation.y = open;
    const lg = [], dg = [];
    const tipG = []; for (let k = 0; k <= 13; k++) { const u = -s * (0.05 + k * (L - 0.1) / 13); lg.push(B(u - 0.018, u + 0.018, 0.12, 2.25, -0.018, 0.018)); tipG.push(new THREE.ConeGeometry(0.035, 0.16, 4).translate(u, 2.33, 0)); }
    for (const y of [0.12, 0.62, 1.55, 2.05]) lg.push(B(-s * L, 0, y, y + 0.05, -0.025, 0.025).translate(s * 0, 0, 0));
    lg.push(B(Math.min(0, -s * L), Math.max(0, -s * L), 0.12, 0.17, -0.025, 0.025));
    const dia = (uc, yc, r) => { const pts = [[uc - r, yc], [uc, yc + r], [uc + r, yc], [uc, yc - r], [uc - r, yc]]; for (let i = 0; i < 4; i++) dg.push(tube([pts[i][0], pts[i][1], 0.03], [pts[i + 1][0], pts[i + 1][1], 0.03], 0.025, 5)); };
    for (let k = 0; k < 3; k++) dia(-s * (0.45 + k * 0.36), 1.08, 0.3);          // 中部三连菱形（L079）
    for (let k = 0; k < 4; k++) dia(-s * (0.35 + k * 0.3), 0.36, 0.2);          // 底部小菱形带
    leaf.add(mesh(merge(lg), R2M.whiteIron), mesh(merge(dg), M.redSign), mesh(merge(tipG), M.redSign));
    iron.push(leaf);
  }
  const pil = grp(mesh(merge(white), M.white), mesh(merge(glazed), R2M.glazed), mesh(merge(latt), R2M.lattice), mesh(merge(red), M.redSign), mesh(merge(panel), M.white), ...texts);
  reg(id + '.pillars', id, '石柱、琉璃瓦小坡顶、回纹格窗与竖向校名', pil, { desc: '米白色方柱（约 1.25 m 见方、高约 5.3 m 含顶，四角壁柱线脚）；柱顶蓝绿色琉璃瓦小四坡顶 + 宝顶；上部四面方形回纹格窗（蓝绿色）；中部红五角星；下部宽红色竖带（带白色砖缝线）内白底竖排黑字“辽宁省实验中学”（L079）。', craft: MATLIB.glazedTile.craft, material: ['coating', 'glazedTile', 'redSign', 'blackGranite'] });
  reg(id + '.gate', id, '白色铁艺门（红色菱形格）', grp(...iron), { desc: '两扇白色铁艺栅栏门，顶部红色矛尖，中部三连红色菱形、底部一排小菱形；半开（L079）。', craft: MATLIB.ironRail.craft, material: ['ironRail', 'redSign'] });
  NO_TREE.push({ c: [gx, z], r: 6 });
}

/* —— 学子广场举钥匙石雕（L077 L078，新增）—— */
function buildKeyStatue() {
  const [x, z] = MW(383, 752), id = 'lm.square.key';
  const g = locGroup(x, z, 0);   // 面向南（+Z，推断）
  const st = [];
  st.push(RB(-0.95, 0.95, 0, 0.9, -0.8, 0.8, 0.12, 2), RB(-0.75, 0.75, 0.9, 1.15, -0.65, 0.65, 0.1, 2));    // 粗石基座
  // 人物（约 3.2 m）：两腿、长袍下摆、躯干、头、双臂高举
  const robe = new THREE.LatheGeometry([[0, 0], [0.62, 0], [0.55, 0.5], [0.45, 1.1], [0.42, 1.45], [0.5, 1.75], [0.36, 1.95], [0.15, 2.02], [0, 2.02]].map(([a, b]) => new THREE.Vector2(a, b)), 16); robe.scale(1, 1, 0.7); robe.translate(0, 1.15, 0); st.push(robe);
  st.push(cyl(0.1, 0.12, 0.22, 0, 3.12, 0, 10));
  const head = new THREE.SphereGeometry(0.21, 16, 12); head.scale(0.9, 1.1, 0.95); head.translate(0, 3.48, 0.02); st.push(head);
  for (const s of [-1, 1]) {   // 上臂斜上 → 前臂竖直，手托钥匙
    st.push(tube([s * 0.42, 2.95, 0], [s * 0.62, 3.75, 0.05], 0.12, 8), tube([s * 0.62, 3.75, 0.05], [s * 0.55, 4.45, 0.05], 0.1, 8), new THREE.SphereGeometry(0.13, 10, 8).translate(s * 0.55, 4.5, 0.05));
  }
  const key = [tube([-1.15, 4.62, 0.05], [1.05, 4.62, 0.05], 0.1, 12)];
  const bow = new THREE.CylinderGeometry(0.32, 0.32, 0.16, 6); bow.rotateZ(Math.PI / 2); bow.rotateX(Math.PI / 2); bow.translate(-1.35, 4.62, 0.05); key.push(bow);
  key.push(B(0.75, 0.88, 4.3, 4.62, -0.03, 0.13), B(0.9, 1.05, 4.36, 4.62, -0.03, 0.13), cyl(0.12, 0.12, 0.2, 1.1, 4.52, 0.05, 10).rotateZ(0));
  g.add(mesh(merge(st), R2M.sandstone), mesh(merge(key), M.gold));
  reg(id, 'lm.square', '举钥匙石雕（学子广场）', g, { basis: '实拍照片 L077 L078', desc: '依据：实拍照片 L077 L078；尺寸推定（总高约 5 m，人物约 3.4 m）。米黄色石雕立像，人物双手把一把金色大钥匙高举过头；立在粗石基座上，位置约地图 (383,752)（学子广场中心附近），朝向推断为南。', craft: '石材圆雕（砂岩/花岗岩），钥匙为铸铜贴金/金色氟碳漆。', material: ['beigeStone', 'gold'] });
  SCULPT_SPOTS.push([x, 3, z]); NO_TREE.push({ c: [x, z], r: 4 });
}

/* —— 红门长廊“命运之门”（L084 L085，新增）—— */
const REDGATE = {};
function buildRedGates() {
  const id = 'lm.redgate', [ax, az] = MW(552, 737), [bx, bz] = MW(563, 736);
  const ang = Math.atan2(bz - az, bx - ax), ux = Math.cos(ang), uz = Math.sin(ang);
  const x0 = ax - ux * 0.5, z0 = az - uz * 0.5, n = 7, sp = 1.25, L = (n - 1) * sp;
  registerPart({ id, parent: 'zone.garden', name: '红门长廊“命运之门”', category: '小品', basis: '实拍照片 L084 L085',
    desc: `依据：实拍照片 L084 L085 + 原站点位（地图约 (552,737)–(563,736)）；尺寸推定。一条东西向木栈步道上等距排列 ${n} 个红色方形门框（净宽约 2.1 m、高约 2.7 m，间距约 ${sp} m），门框之间无顶，从一端看去形成“隧道”；步道两侧紫色花带（L085）。L085 背景可见科技楼青绿色玻璃幕墙，故步道东西走向（推断）。`, craft: '方钢管焊接门框，红色氟碳漆；底部预埋件锚固；木塑栈道。' });
  const g = locGroup(x0, z0, Math.PI / 2 - ang);   // 本地 +Z 沿步道
  const fr = [];
  for (let i = 0; i < n; i++) { const zz = i * sp; fr.push(B(-1.2, -1.04, 0, 2.85, zz - 0.11, zz + 0.11), B(1.04, 1.2, 0, 2.85, zz - 0.11, zz + 0.11), B(-1.2, 1.2, 2.7, 2.85, zz - 0.11, zz + 0.11)); }
  const deck = [RB(-1.35, 1.35, 0, 0.1, -1.6, L + 1.6, 0.02, 1)];
  for (let s = -1.5; s < L + 1.6; s += 0.3) deck.push(B(-1.33, 1.33, 0.1, 0.112, s, s + 0.012));
  g.add(mesh(merge(fr), R2M.redGate), mesh(merge(deck), M.wood), flowerBed([[-2.6, -1.4, -1.45, L + 1.4], [1.45, -1.4, 2.6, L + 1.4]], { density: 10 }));
  reg(id + '.frames', id, `${n} 个红色方形门框与木栈道`, g, { desc: `${n} 个红色方钢门框（截面约 0.16 × 0.22 m）等距排列，门框间无顶；木栈步道宽约 2.7 m；两侧紫色花带（L084 L085）。`, craft: '方钢管焊接，红色氟碳漆；木塑栈道。', material: ['redLacquer', 'wood', 'flowers'] });
  const ex = x0 + ux * L, ez = z0 + uz * L;
  Object.assign(REDGATE, { pos: [x0 - ux * 3.2, 1.6, z0 - uz * 3.2], target: [ex + ux * 4, 1.5, ez + uz * 4] });
  NO_TREE.push({ c: [(x0 + ex) / 2, (z0 + ez) / 2], r: 6 });
}

/* —— “放心”刻石（L082，新增）—— */
function buildFangxin() {
  const [x, z] = MW(392, 674), id = 'lm.fangxin', ry = -Math.PI / 2 + 0.35;   // 刻字面朝西偏北（推断：面向 path0 入口方向）
  const g = locGroup(x, z, ry);
  const rg = rockVariant(2).clone(); rg.scale(1.3, 2.9, 1.25); rg.translate(0, 0.45, 0);
  const red = { color: '#d8231b', key: 'redSign', weight: 900, emissive: 0x400000, night: [0, 0.3], metal: 0.1, brush: 'KAI', stroke: 0.02 };
  const t1 = textPlane('心怀祖国', 0, 1.6, 1.2, [0, 1], 0.62, red), t2 = textPlane('放眼世界', 0, 0.95, 1.2, [0, 1], 0.62, red);
  g.add(mesh(rg, R2M.tanRock), t1, t2);
  registerPart({ id, parent: 'zone.garden', name: '“放心”刻石（心怀祖国 放眼世界）', category: '小品', basis: '实拍照片 L082', object: g,
    desc: '依据：实拍照片 L082 + 原站点位（约地图 (392,674)）；尺寸推定（约 3.6 × 2.4 × 2.2 m）。一块大型黄褐色景石，正面刻红字“心怀祖国 放眼世界”（“放”“心”二字合称“放心”）。原站称在“校园入口处”；刻字面朝向推断为西偏北（面向 path0 入口方向）。', craft: '整石吊装就位，阴刻填红漆。', material: ['rock', 'redSign'] });
  NO_TREE.push({ c: [x, z], r: 4 });
}

/* —— 兔子灯（L083，新增）—— */
function buildRabbits() {
  const [x, z] = MW(408, 713), id = 'lm.rabbits';
  const rab = (s) => { const g = []; const body = new THREE.SphereGeometry(0.3, 18, 12); body.scale(0.9, 0.85, 1.25); body.translate(0, 0.27, -0.05); g.push(body);
    const head = new THREE.SphereGeometry(0.17, 16, 12); head.scale(0.95, 1.05, 1.1); head.translate(0, 0.6, 0.22); g.push(head);
    for (const sd of [-1, 1]) { const e = new THREE.SphereGeometry(0.06, 10, 8); e.scale(1, 4.3, 0.55); e.rotateZ(sd * 0.12); e.translate(sd * 0.065, 0.98, 0.18); g.push(e); }
    const m = merge(g); m.scale(s, s, s); return m; };
  const gs = [];
  for (const [dx, dz, s, r] of [[-0.9, 0.3, 0.85, 0.6], [0.4, -0.2, 1.05, -0.3], [0.9, 0.5, 1.2, -0.5]]) { const g = rab(s); g.rotateY(r); g.translate(x + dx, 0, z + dz); gs.push(g); addGlow(x + dx, 0.45 * s, z + dz, 1.2); }
  registerPart({ id, parent: 'zone.garden', name: '兔子灯（3 只）', category: '小品', basis: '实拍照片 L083', object: mesh(merge(gs), R2M.rabbit),
    desc: '依据：实拍照片 L083 + 原站点位（约地图 (408,713) 草坪）；尺寸推定（高约 0.75–1.1 m）。三只白色兔子造型草坪地灯，夜间内部发光。', craft: 'PE 滚塑灯罩 + 内置 LED 光源，低压供电。', material: ['led'] });
  NO_TREE.push({ c: [x, z], r: 3 });
}

function buildRound2Sculptures() {
  r2Materials();
  buildLeifeng2(); buildChe2(); buildYouth2(); buildEinstein2(); buildOldGate2(); buildRedGates(); buildFangxin(); buildRabbits();
}


// ===== VENDOR: 16c-pergola.js =====
/* ============================ 葡萄藤长廊（用户确认，v5） ============================
 * 篮球场 J 北侧、与主教学楼南立面平行的东西向花架：混凝土方柱两排 + 纵梁 + 横梁 + 顶部格栅木条；
 * 顶面爬满葡萄藤叶（实例化叶簇），两侧垂下藤叶；花架下一条通长素混凝土长凳（高 0.45 m、深 0.4 m）。参考 L013 O001（楼前绿色花架带）。 */
defMat('grapevine', '葡萄藤', '#4f7f34', '葡萄（藤本），攀爬于花架顶部格栅，夏季叶幕浓密，秋季叶色转黄。', '地栽 → 立柱牵引上架 → 冬季修剪、春季绑蔓。');
let _vineGeo = null;
function vineClumpGeo() {
  if (_vineGeo) return _vineGeo;
  const parts = [];
  for (let i = 0; i < 14; i++) {   // 掌状叶近似为五边形叶片，随机朝向，叶簇半径约 0.35 m
    const r = rr(0.09, 0.14), lf = new THREE.CircleGeometry(r, 5);
    lf.rotateX(-Math.PI / 2 + rr(-0.7, 0.7)); lf.rotateY(rr(0, 6.3)); lf.rotateZ(rr(-0.5, 0.5));
    const a = rand() * 6.3, d = rr(0, 0.32); lf.translate(Math.cos(a) * d, rr(-0.06, 0.12), Math.sin(a) * d);
    const c = new THREE.Color().setHSL(0.25 + rr(-0.03, 0.03), 0.55, rr(0.07, 0.13)), col = [];
    for (let k = 0; k < lf.attributes.position.count; k++) col.push(c.r * (k ? 1 : 1.2), c.g * (k ? 1 : 1.2), c.b);
    lf.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); parts.push(lf);
  }
  _vineGeo = mergeVC(parts); return _vineGeo;
}
function buildFrontPergola() {
  const P = CONFIG.pergola, R = siteRect(P.site === 'J' ? CONFIG.sites.J.polys[0] : P.site);
  const id = 'lm.pergola', W = P.width, H = P.height, z1 = R.z0 - P.gap, z0 = z1 - W, zc = (z0 + z1) / 2;   // 位于 J 北边线外侧
  const x0 = R.x0 + 0.5, x1 = R.x1 - 0.5, L = x1 - x0, nB = Math.max(2, Math.round(L / P.bay));
  registerPart({ id, parent: 'zone.garden', name: '葡萄藤长廊（篮球场 J 北侧）', category: '小品', basis: BASIS.USER,
    desc: `用户确认：篮球场 J 与主教学楼之间（J 北侧、与主楼南立面平行，东西走向）一道葡萄藤长廊，长约 ${L.toFixed(0)} m（覆盖 J 的东西向长度）、宽约 ${W} m、净高约 ${H} m；混凝土方柱两排（间距约 ${(L / nB).toFixed(1)} m）+ 纵横梁 + 顶部格栅花架，爬满葡萄藤叶并沿两侧垂下；花架下一条通长素混凝土长凳（高 ${P.bench.h} m、深 ${P.bench.d} m）。参考 L013 O001（楼前绿色花架带）；构件尺寸推定。`,
    craft: '混凝土柱现浇/预制，梁与格栅为防腐木或钢；葡萄地栽上架。' });
  const st = [], wood = [], bench = [];
  for (let i = 0; i <= nB; i++) { const x = x0 + L * i / nB; for (const z of [z0 + 0.15, z1 - 0.15]) st.push(RB(x - 0.15, x + 0.15, 0, H, z - 0.15, z + 0.15, 0.02, 1), RB(x - 0.22, x + 0.22, 0, 0.12, z - 0.22, z + 0.22, 0.02, 1)); }
  for (const z of [z0 + 0.15, z1 - 0.15]) st.push(RB(x0 - 0.4, x1 + 0.4, H, H + 0.3, z - 0.11, z + 0.11, 0.02, 1));            // 纵梁
  for (let x = x0 - 0.2; x <= x1 + 0.2; x += 0.75) wood.push(B(x - 0.05, x + 0.05, H + 0.3, H + 0.48, z0 - 0.45, z1 + 0.45));   // 横梁（两端挑出）
  for (let z = z0 - 0.3; z <= z1 + 0.3; z += 0.42) wood.push(B(x0 - 0.5, x1 + 0.5, H + 0.48, H + 0.56, z - 0.03, z + 0.03));   // 顶部格栅
  // 通长水泥长凳（沿长廊中线，素混凝土；每开间一组矮墩支承）
  const bh = P.bench.h, bd = P.bench.d;
  bench.push(RB(x0 + 0.3, x1 - 0.3, bh - 0.08, bh, zc - bd / 2, zc + bd / 2, 0.02, 1));
  for (let i = 0; i <= nB * 2; i++) { const x = x0 + 0.5 + (L - 1) * i / (nB * 2); bench.push(B(x - 0.12, x + 0.12, 0, bh - 0.08, zc - bd / 2 + 0.05, zc + bd / 2 - 0.05)); }
  // 葡萄藤：根部 + 沿柱攀爬的老藤（深褐）
  const vines = [];
  for (let i = 0; i <= nB; i += 1) { const x = x0 + L * i / nB; for (const [z, s] of [[z0 + 0.15, -1], [z1 - 0.15, 1]]) { if ((i + (s > 0 ? 1 : 0)) % 2) continue;
    const pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(new THREE.Vector3(x + 0.2 * Math.sin(t * 9 + i) , t * (H + 0.4), z + s * (0.22 + 0.05 * Math.cos(t * 7)))); }
    vines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.045, 5)); } }
  // 叶簇：顶面满铺（约 0.5 m 网格抖动）+ 两侧边缘下垂（纵向拉长、向下）
  const cm = [], hang = [];
  for (let x = x0 - 0.4; x <= x1 + 0.4; x += 0.48) for (let z = z0 - 0.35; z <= z1 + 0.35; z += 0.5) { if (rand() < 0.06) continue; const s = rr(0.9, 1.35); cm.push(TRS(x + rr(-0.15, 0.15), H + 0.62 + rr(-0.05, 0.12), z + rr(-0.12, 0.12), rr(0, 6.3), [s, s * 0.7, s])); }
  for (let x = x0 - 0.3; x <= x1 + 0.3; x += rr(0.5, 1.1)) for (const [z, s] of [[z0 - 0.42, -1], [z1 + 0.42, 1]]) { if (rand() < 0.35) continue; const len = rr(0.5, 1.4); hang.push(TRS(x, H + 0.5 - len * 0.42, z + s * rr(0, 0.06), s > 0 ? 0 : Math.PI, [0.6, 0.5, len * 1.3], Math.PI / 2 + rr(-0.15, 0.15))); }   // 叶簇竖起成下垂藤叶串
  if (!M.vine) { M.vine = foliageMat(mat('grapevine', { color: 0xffffff, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 4.0, 0.3); M.vineStem = mat('grapevine', { color: 0x5b4535, roughness: 0.9 }); }
  const vg = vineClumpGeo();
  const g = grp(mesh(merge(st), M.concrete), mesh(merge(wood), M.wood));
  reg(id + '.frame', id, '花架（混凝土柱 + 纵横梁 + 顶部格栅）', g, { desc: `混凝土方柱 0.3 × 0.3 m 两排共 ${(nB + 1) * 2} 根，纵梁 + 横梁（0.75 m 间距，两端挑出）+ 顶部格栅木条（0.42 m 间距）；用户确认长廊位置，构件尺寸推定。`, craft: '柱现浇/预制混凝土，梁与格栅防腐木。', material: ['concrete', 'wood'] });
  reg(id + '.vine', id, '葡萄藤叶幕与垂藤', grp(instanced(vg, M.vine, cm, { cast: true }), instanced(vg, M.vine, hang, { cast: false }), mesh(merge(vines), M.vineStem)),
    { desc: `顶部格栅上满铺葡萄藤叶簇 ${cm.length} 簇（实例化），两侧垂下藤叶 ${hang.length} 串，隔柱一株老藤沿柱攀爬上架（用户确认）。`, craft: MATLIB.grapevine.craft, material: ['grapevine'] });
  reg(id + '.bench', id, '通长水泥长凳', mesh(merge(bench), M.concrete), { desc: `花架下沿长廊中线通长素混凝土长凳，长约 ${(L - 0.6).toFixed(0)} m、高 ${bh} m、深 ${bd} m，下设矮墩支承（用户确认）。`, craft: '素混凝土预制条板 + 墩座，表面抹光倒角。', material: ['concrete'] });
  PLAZAS.push({ poly: [[x0 - 1, z0 - 1], [x1 + 1, z0 - 1], [x1 + 1, z1 + 1], [x0 - 1, z1 + 1]] });
  PERGOLA_BOX.push({ x0, x1, z0, z1 });
}
const PERGOLA_BOX = [];


// ===== VENDOR: 17-garden.js =====
/* ============================ 明心亭园林（按实拍照片 L001–L011 重做） ============================
 * 局部坐标：以明心亭中心（地图 (402,613)）为原点，x 沿地图东、z 沿地图南，单位 m；整组再按地图→世界旋转放置。
 * 依据：实拍照片（L001 L002 L004–L011）+ 原站地图点位；尺寸为推定。
 */
const GARDEN_TREES = [];
const REFLECTORS = [];
const G_WATER_REFL = {};   // [type, worldX, worldZ, scale]
const NO_FILL = [];        // 禁止随机植树的世界坐标多边形
const MX = { ax: 402, ay: 613 };
function gL(mx, my) { return [(mx - MX.ax) * MAP.info.scale, (my - MX.ay) * MAP.info.scale]; }
function gW(lx, lz) { return MW(MX.ax + lx / MAP.info.scale, MX.ay + lz / MAP.info.scale); }

/* —— 程序化纹理 —— */
function gardenTextures() {
  if (TEX.lanting) return;
  // 《兰亭集序》碑刻（白底黑字，竖排右起）
  {
    const W2 = 2048, H2 = 640, c = cnv(W2, H2), x = c.getContext('2d');
    x.fillStyle = '#f3f1ea'; x.fillRect(0, 0, W2, H2);
    x.strokeStyle = 'rgba(120,120,120,0.35)'; x.lineWidth = 2; for (const yy of [H2 / 3, 2 * H2 / 3]) { x.beginPath(); x.moveTo(0, yy); x.lineTo(W2, yy); x.stroke(); }
    const text = '蘭亭序永和九年歲在癸丑暮春之初會于會稽山陰之蘭亭脩禊事也群賢畢至少長咸集此地有崇山峻領茂林脩竹又有清流激湍暎帶左右引以為流觴曲水列坐其次雖無絲竹管弦之盛一觴一詠亦足以暢敘幽情是日也天朗氣清惠風和暢仰觀宇宙之大俯察品類之盛所以遊目騁懷足以極視聽之娛信可樂也夫人之相與俯仰一世或取諸懷抱悟言一室之内或因寄所託放浪形骸之外雖趣舍萬殊靜躁不同當其欣於所遇蹔得於己快然自足不知老之將至及其所之既惓情隨事遷感慨係之矣向之所欣俯仰之閒以為陳跡猶不能不以之興懷況脩短隨化終期於盡古人云死生亦大矣豈不痛哉每攬昔人興感之由若合一契未嘗不臨文嗟悼不能喻之於懷固知一死生為虛誕齊彭殤為妄作後之視今亦猶今之視昔悲夫故列敘時人錄其所述雖世殊事異所以興懷其致一也後之攬者亦將有感於斯文';
    const cols = 28, rows = 12, cw = (W2 - 120) / cols, ch = (H2 - 60) / rows, jit = [];
    for (let i = 0; i < cols * rows; i++) jit.push([0.78 + rand() * 0.12, rr(-3, 3)]);
    const draw = (fam) => {   // v5：书法楷书字体（Ma Shan Zheng）就绪后重绘
      x.fillStyle = '#f3f1ea'; x.fillRect(0, 0, W2, H2);
      x.strokeStyle = 'rgba(120,120,120,0.35)'; x.lineWidth = 2; for (const yy of [H2 / 3, 2 * H2 / 3]) { x.beginPath(); x.moveTo(0, yy); x.lineTo(W2, yy); x.stroke(); }
      x.fillStyle = '#151515'; x.textAlign = 'center'; x.textBaseline = 'middle';
      let k = 0;
      for (let ci = 0; ci < cols && k < text.length; ci++) for (let ri = 0; ri < rows && k < text.length; ri++) {
        const ch0 = text[k], [js, jx] = jit[k++]; x.font = `${ri === 0 && ci === 0 ? 700 : 400} ${ch * js}px ${fam}`;
        x.fillText(ch0, W2 - 60 - cw * (ci + 0.5) + jx, 30 + ch * (ri + 0.5));
      }
      x.fillStyle = 'rgba(190,30,30,0.85)'; for (const [sx, sy, s] of [[W2 - 90, 70, 40], [W2 - 420, 360, 52], [140, 120, 46], [520, 470, 36]]) { x.fillRect(sx, sy, s, s); x.fillStyle = 'rgba(250,240,235,0.7)'; x.fillRect(sx + 6, sy + 6, s - 12, s - 12); x.fillStyle = 'rgba(190,30,30,0.85)'; x.fillRect(sx + 10, sy + 10, s - 20, s - 20); }
    };
    draw(KAI.split(',').slice(1).join(','));
    c.redraw = draw;
    TEX.lanting = new THREE.CanvasTexture(c); TEX.lanting.colorSpace = THREE.SRGBColorSpace; TEX.lanting.anisotropy = MAX_ANISO;
    brushCanvasJob(c, text.slice(0, cols * rows), '"Ma Shan Zheng"', [TEX.lanting]);
  }
  // 白墙人物剪影浮雕（L007：黑色人物剪影）
  {
    const c = cnv(256, 512), x = c.getContext('2d'); x.clearRect(0, 0, 256, 512); x.fillStyle = '#16181b';
    const fig = (ox, s, flip) => { x.save(); x.translate(ox, 0); if (flip) { x.scale(-1, 1); } x.beginPath(); x.ellipse(0, 110 * s, 30 * s, 36 * s, 0, 0, 7); x.fill();
      x.beginPath(); x.moveTo(-40 * s, 160 * s); x.quadraticCurveTo(-70 * s, 260 * s, -55 * s, 470 * s); x.lineTo(60 * s, 470 * s); x.quadraticCurveTo(75 * s, 280 * s, 45 * s, 160 * s); x.quadraticCurveTo(0, 140 * s, -40 * s, 160 * s); x.fill();
      x.beginPath(); x.moveTo(40 * s, 190 * s); x.quadraticCurveTo(110 * s, 230 * s, 95 * s, 300 * s); x.lineTo(80 * s, 300 * s); x.quadraticCurveTo(85 * s, 240 * s, 35 * s, 220 * s); x.fill(); x.restore(); };
    fig(120, 1.05, false);
    TEX.figure = new THREE.CanvasTexture(c); TEX.figure.colorSpace = THREE.SRGBColorSpace;
  }
  // 跌水（白色水丝）
  {
    const c = cnv(64, 256), x = c.getContext('2d'); x.clearRect(0, 0, 64, 256);
    for (let i = 0; i < 40; i++) { const px = rr(4, 60); x.strokeStyle = `rgba(235,245,250,${rr(0.25, 0.8)})`; x.lineWidth = rr(1, 3); x.beginPath(); x.moveTo(px, 0); x.lineTo(px + rr(-4, 4), 256); x.stroke(); }
    TEX.fall = new THREE.CanvasTexture(c); TEX.fall.wrapS = TEX.fall.wrapT = THREE.RepeatWrapping;
  }
  // 葡萄藤叶
  {
    const S = 256, c = cnv(S), x = c.getContext('2d'); x.clearRect(0, 0, S, S);
    for (let i = 0; i < 1600; i++) { const px = rand() * S, py = rand() * S, r = rr(3, 7), k = rand(); x.fillStyle = k < 0.6 ? `rgb(${80 + rr(0, 40)},${120 + rr(0, 40)},${40})` : `rgb(${170 + rr(0, 40)},${150 + rr(0, 40)},${50})`;
      drawWrapped(x, S, px, py, r, (a, b) => { x.beginPath(); x.ellipse(a, b, r, r * 0.8, rr(0, 3), 0, 7); x.fill(); }); }
    TEX.vine = tex(c, { tile: 2 });
  }
}
function gardenMaterials() {
  if (M.gWater) return;
  M.gWater = mat('water', { color: 0x16231f, normalMap: TEX.waterN, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.05, metalness: 0.35, envMapIntensity: 0.9 });
  M.gRock = mat('rock', { color: 0xe6e0d4, vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.55 });
  M.gWhite = mat('coating', { color: 0xf1efe9, roughness: 0.92 });
  M.gWallGray = mat('coating', { color: 0xcfd0cd, roughness: 0.92 });
  M.gRed = mat('redLacquer', { color: 0x9e2a1d, roughness: 0.5 });
  M.gRedDark = mat('redLacquer', { color: 0x6e2016, roughness: 0.55 });
  M.gTileDark = mat('grayTile', { color: 0x4d5257, roughness: 0.7 });
  M.gTile = mat('grayTile', { map: TEX.tileRoof, normalMap: TEX.tileRoofN, color: 0xb9bec3, roughness: 0.72, side: THREE.DoubleSide });
  M.gLanting = mat('blackGranite', { map: TEX.lanting, roughness: 0.4 });
  M.gFigure = mat('blackGranite', { map: TEX.figure, alphaTest: 0.5, roughness: 0.35, side: THREE.DoubleSide });
  M.gFall = mat('water', { map: TEX.fall, transparent: true, depthWrite: false, opacity: 0.9, roughness: 0.1, emissive: 0x334044, side: THREE.DoubleSide });
  M.gVine = mat('ivy', { map: TEX.vine, alphaTest: 0.4, roughness: 0.85, side: THREE.DoubleSide });
  M.gBrick = mat('paver', { map: TEX.paver, normalMap: TEX.paverN, color: 0x9aa3a8, roughness: 0.9 });
  M.gStrip = nightEmissive(mat('led', { color: 0xf3e6cc, emissive: 0xffc982, roughness: 0.4 }), 0, 2.4);
  M.gLantern = nightEmissive(mat('redSign', { color: 0xc2382a, emissive: 0xff7a3a, roughness: 0.6 }), 0.05, 2.2);
  M.gArch = mat('steelPaint', { color: 0x2a2d31, roughness: 0.45, metalness: 0.6 });
}

/* —— 山石：细分二十面体 → 倒圆方体（超椭球）→ 低频平滑噪声位移 → 底部压平；顶点色：暖灰/黄褐 + 深色缝隙 + 苔藓 ——
 * 依据：实拍照片 L007 L008 L009（块石圆润厚重、黄褐/暖灰、石缝深色、局部苔痕，底部埋入水和土）。 */
const _rockVariants = [];
function vnoise3(x, y, z, seed) {   // 三线性插值值噪声（平滑，低频）
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf), h = (a, b, c) => hash3(xi + a + seed, yi + b, zi + c);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
function rockVariant(i) {
  if (_rockVariants[i]) return _rockVariants[i];
  let g = new THREE.IcosahedronGeometry(1, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, col = [], seed = i * 37.1 + 11;
  const sx = [1.25, 1.0, 1.4, 1.1, 1.2, 0.95][i % 6], sy = [0.62, 0.75, 0.55, 0.7, 0.66, 0.8][i % 6], sz = [0.95, 1.05, 0.85, 1.15, 0.9, 1.0][i % 6];
  const pal = [[0xa89a80, 0x8e826d], [0x9d9585, 0x857d70], [0xb09d7c, 0x93806a], [0x968f82, 0x7e776c], [0xa69476, 0x8a7a63], [0x9f9a8e, 0x87816f]][i % 6].map(c => new THREE.Color(c));
  const moss = new THREE.Color(0x5e6a3e), crack = new THREE.Color(0x3d3830), ne = 4.2, nv = new THREE.Vector3();
  const disp = [];
  for (let k = 0; k < p.count; k++) {
    nv.set(p.getX(k), p.getY(k), p.getZ(k)).normalize();
    // 倒圆方体：|x|^n+|y|^n+|z|^n = 1（n≈4，块体厚重、棱角倒圆）
    const r = 1 / Math.pow(Math.pow(Math.abs(nv.x), ne) + Math.pow(Math.abs(nv.y), ne) + Math.pow(Math.abs(nv.z), ne), 1 / ne);
    const n1 = vnoise3(nv.x * 1.3 + 5, nv.y * 1.3, nv.z * 1.3, seed) - 0.5, n2 = vnoise3(nv.x * 3.1, nv.y * 3.1 + 7, nv.z * 3.1, seed + 3) - 0.5;
    const d = r * (1 + n1 * 0.3 + n2 * 0.11);
    let x = nv.x * d * sx, y = nv.y * d * sy, z = nv.z * d * sz;
    if (y < -0.28) y = -0.28 + (y + 0.28) * 0.12;
    p.setXYZ(k, x, y, z); disp.push(n2);
  }
  g.computeVertexNormals();
  const nr = g.attributes.normal;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    const t = vnoise3(x * 2.2, y * 2.2, z * 2.2 + 3, seed + 9), c = pal[0].clone().lerp(pal[1], t);
    const cr = Math.max(0, -disp[k] - 0.12) * 4.0;                 // 凹处 → 深色缝隙
    c.lerp(crack, Math.min(0.75, cr));
    const up = nr.getY(k), mv = vnoise3(x * 3.5 + 9, y * 3.5, z * 3.5, seed + 21);
    if (up > 0.35 && mv > 0.58) c.lerp(moss, Math.min(0.55, (mv - 0.58) * 2.4 * up));   // 顶面苔藓
    if (y < -0.18) c.multiplyScalar(0.72);                         // 近地/近水处潮湿发暗
    const sh = 0.86 + 0.12 * hash3(x * 13 + seed, y * 13, z * 13);
    col.push(c.r * sh, c.g * sh, c.b * sh);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  _rockVariants[i] = g; return g;
}
function rocksMesh(list) {   // list: [x, y, z, ry, sx, sy, sz]；整体下沉约 30 % 高度，半埋入水/土
  const byV = [[], [], [], [], [], []];
  list.forEach((r, i) => byV[i % 6].push(TRS(r[0], r[1] - r[5] * 0.12, r[2], r[3], [r[4], r[5], r[6]], rr(-0.1, 0.1), rr(-0.1, 0.1))));
  const g = new THREE.Group(); byV.forEach((ms, i) => { if (ms.length) g.add(instanced(rockVariant(i), M.gRock, ms)); }); return g;
}

/* —— 六角攒尖屋面（方→六角映射 + 角部起翘），返回 {top, under, eaveRing(θ→点)} —— */
function hexR(theta, R) { const a = R * Math.cos(Math.PI / 6); const t = ((theta + Math.PI / 6) % (Math.PI / 3) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6; return a / Math.cos(t); }
function cornerF(theta) { return Math.pow((1 + Math.cos(6 * (theta - Math.PI / 6))) / 2, 6); }
function hexRoof(Rb, Rt, yb, yt, lift, { segs = 72, rings = 10, thick = 0.14, flare = 0.1, tipOut = 0.45, tipUp = 0.38 } = {}) {
  const P = (i, j, off = 0) => {
    const th = i / segs * Math.PI * 2, t = j / rings, cf = cornerF(th);
    const r = hexR(th, Rb + (Rt - Rb) * t) * (1 + flare * cf * (1 - t) ** 2);
    const y = yb + (yt - yb) * Math.pow(t, 1.7) + lift * cf * Math.pow(1 - t, 3) - off;
    return [Math.cos(th) * r, y, Math.sin(th) * r];
  };
  const build = (off, flip) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= segs; i++) { const q = P(i % segs, j, off); pos.push(...q); uv.push(i / segs * Math.PI * 2 * (Rb + Rt) / 2, j / rings * Math.hypot(Rb - Rt, yt - yb)); }
    for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + 1, c = a + segs + 1, d = c + 1; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const top = build(0, false);
  // 校正朝向：法线应朝上
  if (top.attributes.normal.getY(Math.floor(top.attributes.normal.count / 2)) < 0) { const ix = top.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } top.computeVertexNormals(); }
  const under = build(thick, true);
  if (under.attributes.normal.getY(Math.floor(under.attributes.normal.count / 2)) > 0) { const ix = under.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } under.computeVertexNormals(); }
  // 檐口封板 + 滴水 + 戗脊
  const fascia = [], drips = [], ridges = [];
  for (let i = 0; i < segs; i++) { const a = P(i, 0), b = P(i + 1, 0), a2 = P(i, 0, thick), b2 = P(i + 1, 0, thick); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...b2, ...a2], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); fascia.push(g); }
  const per = Math.round(2 * Math.PI * Rb / 0.24);
  for (let k = 0; k < per; k++) { const th = k / per * Math.PI * 2, i = th / (Math.PI * 2) * segs, i0 = Math.floor(i), f = i - i0, a = P(i0, 0), b = P(i0 + 1, 0);
    const x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f), z = lerp(a[2], b[2], f); const d = boxGeo(0.13, 0.11, 0.035); d.rotateY(th + Math.PI / 2); d.translate(x * 1.008, y - 0.07, z * 1.008); drips.push(d); }
  for (let v = 0; v < 6; v++) { const th = Math.PI / 6 + v * Math.PI / 3, i = th / (Math.PI * 2) * segs; const pts = []; for (let j = 0; j <= rings; j++) { const q = P(Math.round(i), j); pts.push(new THREE.Vector3(q[0], q[1] + 0.07, q[2])); }
    const tip = pts[0].clone(), dir = new THREE.Vector3(Math.cos(th), 0, Math.sin(th)); pts.unshift(tip.clone().add(dir.clone().multiplyScalar(tipOut)).add(new THREE.Vector3(0, tipUp, 0)));
    ridges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.075, 6)); }
  return { top, under, fascia: merge(fascia), drips: merge(drips), ridges: merge(ridges), P };
}

function buildGarden() {
  gardenTextures(); gardenMaterials();
  const S = MAP.info.scale, id = 'lm.garden';
  const root = new THREE.Group(); const [ox, oz] = MW(MX.ax, MX.ay); root.position.set(ox, 0, oz); root.rotation.y = -MAP.info.angleDeg * Math.PI / 180;
  const BASIS_G = BASIS.PHOTO;
  registerPart({ id, parent: 'zone.garden', name: '明心亭园林', category: '园林', basis: BASIS_G, object: root,
    view: { pos: [0, 0, 0], target: [0, 0, 0] },
    desc: '依据：实拍照片（L001 L002 L004–L011）+ 原站地图点位；具体尺寸为推定。园子位于 path13（西）、path5（东）、path23（北）、path0（南）围合地块：西侧南北向单面空廊（白墙），廊东紧贴曲折溪流，在亭西放宽成小池；东西向红漆木拱桥连接长廊与六角重檐明心亭；亭西南为假山跌水；亭东为独立的兰亭序白墙。', craft: '传统木构 + 园林叠石理水。' });

  /* ———— 1 长廊 ———— */
  const cl = [[381, 568], [381, 600], [382.5, 604.5], [382.5, 645]].map(([a, b]) => gL(a, b));
  const W_ = 2.6, open = 1.3;   // 廊宽，中心线到柱列
  const G = { wbench: [], seat: [], base: [], floor: [], wall: [], col: [], colBase: [], beam: [], lattice: [], bench: [], roof: [], ridgeCap: [], purlin: [], strip: [], vine: [], figure: [], lwin: [] };
  const tileRidgeM = [], dripM = [];
  const corrSeg = (a, b, si, nSeg) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), u = [dx / len, dz / len];
    const wd = [-u[1], u[0]];                         // 指向西（墙侧）
    const o = [a[0] - wd[0] * open, a[1] - wd[1] * open];   // 柱列线（东）起点
    const Mx = new THREE.Matrix4().makeBasis(new THREE.Vector3(u[0], 0, u[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(wd[0], 0, wd[1])).setPosition(o[0], 0, o[1]);
    const add = (arr, g) => { g.applyMatrix4(Mx); arr.push(g); };
    const ext0 = si === 0 ? 0 : -0.15, ext1 = si === nSeg - 1 ? 0 : 0.15;
    add(G.base, RB(ext0, len + ext1, 0, 0.3, -0.35, W_ + 0.3, 0.04));
    add(G.floor, B(ext0, len + ext1, 0.3, 0.34, -0.05, W_));
    // 白墙（带月洞窗、漏窗）
    const nb = Math.max(1, Math.round(len / 2.6)), bay = len / nb;
    const sh = new THREE.Shape([new THREE.Vector2(ext0, 0.3), new THREE.Vector2(len + ext1, 0.3), new THREE.Vector2(len + ext1, 3.9), new THREE.Vector2(ext0, 3.9)]);
    for (let k = 0; k < nb; k++) {
      const uc = (k + 0.5) * bay, kind = (k + si * 2) % 4;
      if (kind === 0 && bay > 2.2) { const h = new THREE.Path(); h.absarc(uc, 1.75, 0.85, 0, Math.PI * 2, true); sh.holes.push(h); }
      else if (kind === 2) { const h = new THREE.Path(); h.moveTo(uc - 0.55, 1.4); h.lineTo(uc - 0.55, 2.3); h.lineTo(uc + 0.55, 2.3); h.lineTo(uc + 0.55, 1.4); h.lineTo(uc - 0.55, 1.4); sh.holes.push(h);
        const lw = []; for (let s = -0.55; s <= 0.56; s += 0.18) { lw.push(B(uc + s - 0.02, uc + s + 0.02, 1.4, 2.3, W_ + 0.12, W_ + 0.18)); } for (const yy of [1.6, 1.85, 2.1]) lw.push(B(uc - 0.55, uc + 0.55, yy - 0.02, yy + 0.02, W_ + 0.12, W_ + 0.18));
        const q = merge(lw); q.applyMatrix4(Mx); G.lwin.push(q); }
      else { const pg = new THREE.PlaneGeometry(kind === 1 ? 0.9 : 0.75, kind === 1 ? 1.8 : 1.5); pg.rotateY(Math.PI); pg.translate(uc + (kind === 1 ? 0.3 : -0.3), kind === 1 ? 1.25 : 1.1, W_ - 0.012); add(G.figure, pg); }
    }
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 0.32, bevelEnabled: false, curveSegments: 20 }); wg.translate(0, 0, W_); add(G.wall, wg);
    add(G.wbench, RB(ext0 + 0.1, len + ext1 - 0.1, 0.3, 0.72, W_ - 0.42, W_ - 0.02, 0.03));
    // 柱 + 柱础
    for (let k = 0; k <= nb; k++) {
      const uu = k * bay; if ((k === 0 && si > 0)) continue;
      add(G.col, cyl(0.12, 0.13, 2.85, uu, 0.34, 0, 14)); add(G.colBase, cyl(0.19, 0.22, 0.16, uu, 0.34, 0, 14));
      add(G.col, cyl(0.12, 0.12, 2.85, uu, 0.34, W_ - 0.05, 12));
      add(G.beam, B(uu - 0.07, uu + 0.07, 2.95, 3.12, 0, W_));   // 穿枋
    }
    add(G.beam, B(ext0, len + ext1, 2.92, 3.15, -0.09, 0.09));      // 檐枋
    add(G.strip, B(ext0 + 0.2, len + ext1 - 0.2, 2.86, 2.9, -0.03, 0.05));
    // 挂落（红色木格）
    for (let k = 0; k < nb; k++) {
      const u0 = k * bay + 0.13, u1 = (k + 1) * bay - 0.13;
      add(G.lattice, B(u0, u1, 2.18, 2.24, -0.03, 0.03));
      for (let s = u0; s <= u1 + 1e-3; s += (u1 - u0) / 10) add(G.lattice, B(s - 0.018, s + 0.018, 2.18, 2.92, -0.025, 0.025));
      for (const yy of [2.42, 2.66]) add(G.lattice, B(u0, u1, yy - 0.016, yy + 0.016, -0.025, 0.025));
      // 坐凳栏杆（桥接口处断开）
      const ucW = gW(...[o[0] + u[0] * (k + 0.5) * bay, o[1] + u[1] * (k + 0.5) * bay]);
      const skip = si === nSeg - 1 && Math.abs((o[1] + u[1] * (k + 0.5) * bay) - BRIDGE.z) < bay * 0.6;
      if (!skip) { add(G.seat, RB(u0, u1, 0.78, 0.84, -0.18, 0.18, 0.02, 1)); for (let s = u0 + 0.1; s < u1; s += 0.3) add(G.lattice, B(s - 0.02, s + 0.02, 0.34, 0.78, -0.02, 0.02)); }
    }
    // 单坡屋面：墙侧高（3.95）→ 临水侧低（3.15），挑出 0.75
    const w0 = -0.75, w1 = W_ + 0.35, y0 = 3.1, y1 = 3.98, sl = Math.hypot(w1 - w0, y1 - y0), ang = Math.atan2(y1 - y0, w1 - w0);
    const slab = boxGeo(len + ext1 - ext0 + 0.3, 0.1, sl); slab.rotateX(-ang); slab.translate((ext0 + len + ext1) / 2, (y0 + y1) / 2, (w0 + w1) / 2); add(G.roof, slab);
    for (let s = ext0 - 0.1; s <= len + ext1 + 0.1; s += 0.24) {
      const m = new THREE.Matrix4().makeRotationX(-ang).premultiply(new THREE.Matrix4().makeTranslation(s, (y0 + y1) / 2 + 0.07, (w0 + w1) / 2)).premultiply(Mx); tileRidgeM.push(m);
      const d = new THREE.Matrix4().makeTranslation(s + 0.12, y0 - 0.02, w0 - 0.02).premultiply(Mx); dripM.push(d);
    }
    add(G.ridgeCap, (() => { const g = new THREE.CylinderGeometry(0.13, 0.13, len + ext1 - ext0 + 0.3, 10); g.rotateZ(Math.PI / 2); g.translate((ext0 + len + ext1) / 2, y1 + 0.08, w1 - 0.1); return g; })());
    for (const ww of [0.0, 1.3, W_]) add(G.purlin, (() => { const g = new THREE.CylinderGeometry(0.07, 0.07, len, 8); g.rotateZ(Math.PI / 2); g.translate(len / 2, y0 + (y1 - y0) * (ww - w0) / (w1 - w0) - 0.13, ww); return g; })());
    // 葡萄藤（廊东侧柱与檐口）
    for (let k = 1; k < nb; k += 3) { const uu = k * bay; for (const r of [0, Math.PI / 2]) { const v = new THREE.PlaneGeometry(0.34, 2.3); v.rotateY(r); v.translate(uu, 1.55, -0.02); add(G.vine, v); } }
    return { Mx, len };
  };
  // 桥位（局部）
  const BRIDGE = { z: gL(0, 612)[1], x0: gL(382.5, 0)[0] + open - 0.1, x1: -2.55 };
  const nSeg = cl.length - 1;
  for (let i = 0; i < nSeg; i++) corrSeg(cl[i], cl[i + 1], i, nSeg);
  // 北口弧形金属花架
  const arch = [];
  { const a = cl[0], wd = [-1, 0]; for (const dz of [-0.2, 0.25]) { const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16 * Math.PI; pts.push(new THREE.Vector3(a[0] + Math.cos(t) * 1.55, 0.3 + Math.sin(t) * 2.7, a[1] + dz - 0.6)); } arch.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.03, 6)); }
    for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI; arch.push(tube([a[0] + Math.cos(t) * 1.55, 0.3 + Math.sin(t) * 2.7, a[1] - 0.8], [a[0] + Math.cos(t) * 1.55, 0.3 + Math.sin(t) * 2.7, a[1] - 0.35], 0.02, 5)); } }
  const cid = id + '.corridor';
  registerPart({ id: cid, parent: id, name: '长廊（单面空廊）', category: '分组', basis: BASIS_G, desc: '依据：实拍照片（L001 L002 L007 L008 L009）+ 原站点位；尺寸推定。园子西侧南北走向，中心线约地图 x≈381，y 568→645（约 37 m），中段向东微折（L009）。廊宽约 2.6 m、柱高约 2.8 m。西侧白色实墙（月洞窗 L008、漏窗 L002、黑色人物剪影 L007、条石坐凳），东侧敞开：红柱、上部红色木格挂落、下部坐凳栏杆；灰色筒瓦单坡屋面，墙侧高、临水侧低（L001 L009）；北口弧形金属花架（L009）。', craft: '木构架 + 砖墙抹灰刷白；屋面筒瓦；挂落为榫卯木格。' });
  reg(cid + '.base', cid, '台基与木地板', grp(mesh(merge(G.base), M.granite), mesh(merge(G.floor), M.wood)), { desc: '石砌台基，廊内木地板（L001 可见）。', craft: MATLIB.wood.craft, material: ['granite', 'wood'] });
  reg(cid + '.wall', cid, '白墙（月洞窗 / 漏窗 / 人物剪影 / 条石坐凳）', grp(mesh(merge(G.wall), M.gWhite), mesh(merge(G.figure), M.gFigure, { cast: false }), mesh(merge(G.lwin), M.gArch), mesh(merge(G.wbench), M.granite)), { desc: '西侧白色实墙：圆形月洞窗（L008）、园林式漏窗（L002）、黑色人物剪影浮雕（L007）；墙下条石坐凳。', craft: '砖墙抹灰刷白；漏窗为铁艺/砖细花格。', material: ['coating', 'blackGranite', 'granite'] });
  reg(cid + '.frame', cid, '红柱、柱础、枋与挂落', grp(mesh(merge(G.col), M.gRed), mesh(merge(G.colBase), M.granite), mesh(merge(G.beam), M.gRed), mesh(merge(G.lattice), M.gRed), mesh(merge(G.seat), M.gRedDark)), { desc: '红色圆柱（柱高约 2.8 m）立于鼓形石柱础；柱间上部红色木格挂落，下部坐凳栏杆（L007）。', craft: MATLIB.redLacquer.craft, material: ['redLacquer', 'granite'] });
  const ridgeGeo = (() => { const g = new THREE.CylinderGeometry(0.075, 0.075, Math.hypot(W_ + 1.1, 0.88), 6, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); return g; })();
  const dripGeo = (() => { const g = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(-Math.PI / 2); return g; })();
  reg(cid + '.roof', cid, '灰色筒瓦单坡屋面', grp(mesh(merge(G.roof), M.gTile), instanced(ridgeGeo, M.gTileDark, tileRidgeM), instanced(dripGeo, M.gTileDark, dripM, { cast: false }), mesh(merge(G.ridgeCap), M.gTileDark), mesh(merge(G.purlin), M.gRedDark)),
    { desc: '单坡顶：屋脊在墙顶，坡向东侧水面；瓦垄间距 0.24 m，檐口滴水瓦；檐下红色檩（L001 L009）。', craft: MATLIB.grayTile.craft, material: ['grayTile', 'redLacquer'] });
  reg(cid + '.vine', cid, '葡萄藤与北口花架', grp(mesh(merge(G.vine), M.gVine, { cast: false }), mesh(merge(arch), M.gArch)), { desc: '廊东侧攀爬的葡萄藤（L008）；北口弧形金属花架（L009 近景）。', craft: '藤本植物牵引上架；花架为钢管弯制。', material: ['ivy', 'steelPaint'] });
  reg(cid + '.light', cid, '檐下灯带', mesh(merge(G.strip), M.gStrip, { cast: false }), { desc: '檐枋下暖色 LED 灯带，夜间点亮（L008 夜景氛围）。', craft: MATLIB.led.craft, material: ['led'] });

  /* ———— 2 溪池 ———— */
  const zs = gL(0, 575)[1], ze = gL(0, 648)[1], zp = gL(0, 614)[1];
  const cxAt = z => { const my = MX.ay + z / S; const pts = [[575, 389.5], [592, 388.8], [603, 390.8], [614, 391.6], [626, 391.0], [638, 389.6], [648, 388.6]]; for (let i = 0; i < pts.length - 1; i++) if (my <= pts[i + 1][0]) { const t = (my - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return (lerp(pts[i][1], pts[i + 1][1], t) - MX.ax) * S; } return (pts[pts.length - 1][1] - MX.ax) * S; };
  const hwAt = z => { const d = (z - zp) / 6.2, bump = Math.exp(-d * d * d * d); const wig = 0.25 * Math.sin(z * 0.9); return 1.7 + wig + 1.1 * bump; };
  const L = [], R = [], N = 70;
  for (let i = 0; i <= N; i++) { const z = lerp(zs, ze, i / N), c = cxAt(z), hw = hwAt(z), ends = Math.min(1, Math.min(i, N - i) / 3 + 0.25); L.push([c - hw * ends, z]); R.push([c + hw * ends, z]); }
  const waterPoly = [...L, ...R.reverse()]; R.reverse();
  const water = polyFlat(waterPoly, 0.06);
  const bed = polyFlat(offsetPoly(waterPoly, 0.5), -0.0);
  const bankRocks = [];
  for (const side of [L, R]) for (let i = 0; i <= N; i += 1) { if (rand() < 0.32) continue; const [x, z] = side[i], s = side === L ? -1 : 1; const sc = rr(0.42, 0.82); bankRocks.push([x + s * rr(0.05, 0.35), rr(-0.08, 0.05), z + rr(-0.2, 0.2), rr(0, 6), sc * rr(0.9, 1.3), sc * rr(0.6, 1.0), sc]); }
  // 亭台基临水一侧的山石驳岸
  for (let k = 0; k < 10; k++) { const th = Math.PI * (0.62 + k / 9 * 0.76); bankRocks.push([Math.cos(th) * 3.15, rr(-0.05, 0.1), Math.sin(th) * 3.15, rr(0, 6), rr(0.45, 0.7), rr(0.45, 0.7), rr(0.45, 0.7)]); }
  // 秋果平顶景石（地图约 (384,614)，落在池西岸）
  const [fx, fz] = gL(386.5, 619); bankRocks.push([fx, 0.0, fz, 0.4, 0.9, 0.42, 0.75]);
  reg(id + '.water', id, '溪池（曲溪 + 小池）', grp(mesh(water, M.gWater, { cast: false }), mesh(bed, M.soil, { cast: false })), { basis: BASIS_G, desc: '依据：实拍照片（L007 L008 L009）+ 原站点位；尺寸推定。窄而曲折的南北向溪流紧贴长廊东侧（水面中心约地图 x≈388–392，y 575→648，宽约 3–4 m），在亭西放宽成小池（受长廊与亭台基夹持，实际宽约 5 m × 长 12 m，较说明中的 9 m 略窄）。水面为低粗糙度反射材质 + 法线扰动；“高”画质下另加平面实时反射（Reflector，映出亭、桥、长廊与夜间灯光，对照 L008），中/低画质关闭。', craft: MATLIB.water.craft, material: ['water'] });
  // 平面反射（仅“高”画质）：Reflector 渲染镜像视图，半透明叠在水面上，夜间映出亭灯与长廊灯带（L008）
  {
    const sh = new THREE.Shape(waterPoly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const rg = new THREE.ShapeGeometry(sh);
    const refl = new Reflector(rg, { textureWidth: 512, textureHeight: 512, clipBias: 0.003, multisample: 0, color: new THREE.Color(0x9fb0aa),
      shader: { ...Reflector.ReflectorShader, uniforms: { ...Reflector.ReflectorShader.uniforms, opacity: { value: 0.62 } },
        fragmentShader: `uniform vec3 color; uniform float opacity; uniform sampler2D tDiffuse; varying vec4 vUv;
          #include <logdepthbuf_pars_fragment>
          void main() {
            #include <logdepthbuf_fragment>
            vec4 uv = vUv; uv.x += sin(vUv.y * 9.0) * 0.004 * vUv.w; uv.y += sin(vUv.x * 7.0) * 0.003 * vUv.w;
            vec4 base = texture2DProj(tDiffuse, uv);
            gl_FragColor = vec4(base.rgb * color, opacity);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` } });
    refl.material.transparent = true; refl.material.depthWrite = false;
    refl.rotation.x = -Math.PI / 2; refl.position.y = 0.068; refl.renderOrder = 1;
    refl.userData.fx = true; refl.userData.noAO = true; refl.castShadow = false; refl.receiveShadow = false;
    REFLECTORS.push(refl);
    G_WATER_REFL.obj = refl; PARTS.get(id + '.water').object.add(refl);
  }
  reg(id + '.banks', id, '驳岸山石', rocksMesh(bankRocks), { basis: BASIS_G, desc: '成排暖灰/黄褐色自然块石沿岸布置：倒圆厚重的块体、深色石缝与局部苔痕，底部约 1/3 埋入水和土中；亭台基临水一侧以山石驳岸；池西岸平顶景石。依据：实拍照片 L007 L008 L009；尺寸推定。', craft: MATLIB.rock.craft, material: ['rock'] });

  /* ———— 3 木拱桥 ———— */
  {
    const x0 = BRIDGE.x0, x1 = BRIDGE.x1, z = BRIDGE.z, span = x1 - x0, rise = 0.6, y0 = 0.34, y1 = 0.4, hw = 0.8;
    const deckY = t => lerp(y0, y1, t) + Math.sin(t * Math.PI) * rise;
    const deck = [], str = [], rail = [], post = [], bal = [];
    const NS = 18;
    for (let i = 0; i < NS; i++) { const t0 = i / NS, t1 = (i + 1) / NS, xa = x0 + span * t0, xb = x0 + span * t1, ya = deckY(t0), yb = deckY(t1);
      const g = boxGeo(Math.hypot(xb - xa, yb - ya) + 0.01, 0.06, 2 * hw - 0.02); g.rotateZ(Math.atan2(yb - ya, xb - xa)); g.translate((xa + xb) / 2, (ya + yb) / 2, z); deck.push(g);
      for (const s of [-1, 1]) { const sg = boxGeo(Math.hypot(xb - xa, yb - ya) + 0.02, 0.22, 0.12); sg.rotateZ(Math.atan2(yb - ya, xb - xa)); sg.translate((xa + xb) / 2, (ya + yb) / 2 - 0.12, z + s * (hw - 0.04)); str.push(sg);
        rail.push(tube([xa, ya + 0.92, z + s * hw], [xb, yb + 0.92, z + s * hw], 0.04, 6), tube([xa, ya + 0.22, z + s * hw], [xb, yb + 0.22, z + s * hw], 0.03, 5));
        for (let q = 0; q < 3; q++) { const t = t0 + (t1 - t0) * (q + 0.5) / 3, xx = x0 + span * t, yy = deckY(t); bal.push(B(xx - 0.018, xx + 0.018, yy + 0.04, yy + 0.92, z + s * hw - 0.018, z + s * hw + 0.018)); } } }
    for (const t of [0, 0.5, 1]) for (const s of [-1, 1]) { const xx = x0 + span * t, yy = deckY(t); post.push(B(xx - 0.06, xx + 0.06, yy - 0.1, yy + 1.15, z + s * hw - 0.06, z + s * hw + 0.06), RB(xx - 0.08, xx + 0.08, yy + 1.15, yy + 1.27, z + s * hw - 0.08, z + s * hw + 0.08, 0.03, 1)); }
    // 拱下券（红色木拱肋）
    const ribs = []; for (const s of [-1, 1]) { const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push(new THREE.Vector3(x0 + span * t, deckY(t) - 0.28, z + s * (hw - 0.06))); } ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.09, 6)); }
    reg(id + '.bridge', id, '红漆木拱桥', grp(mesh(merge(deck), M.wood), mesh(merge([...str, ...ribs]), M.gRedDark), mesh(merge([...rail, ...post, ...bal]), M.gRed)), { basis: BASIS_G,
      desc: `依据：实拍照片（L007 L008 L009）+ 原站点位；尺寸推定。东西向跨过小池，连接长廊（西）与亭台基（东），跨度约 ${span.toFixed(1)} m、宽 1.6 m、起拱 0.6 m；红漆望柱 + 直棂栏杆，木桥面板。`, craft: '木拱肋 + 桥面板；栏杆榫卯，朱红油饰。', material: ['wood', 'redLacquer'] });
    NO_FILL.push(waterPoly.map(([x, zz]) => gW(x, zz)));
  }

  /* ———— 4 明心亭（六角重檐攒尖，上层为带格窗小阁）———— */
  {
    const pid = id + '.pavilion';
    registerPart({ id: pid, parent: id, name: '明心亭（六角重檐攒尖）', category: '分组', basis: BASIS_G, desc: '依据：实拍照片（L005 L006 L007 L008 L009）+ 原站点位；尺寸推定。小池东岸，中心约地图 (402,613)。下层 6 根红柱（约 3.2 m），柱间红色坐凳栏杆/美人靠（L005）；上层为围合的小阁，六面红色木格窗（L007）；再上六角攒尖顶与宝顶；两层灰瓦、檐角明显起翘，檐下红色檩枋。立于 0.4 m 石台基上。', craft: MATLIB.redLacquer.craft });
    const Rc = 2.35, pl = 0.4;
    const plat = new THREE.CylinderGeometry(3.25, 3.3, pl, 6); plat.rotateY(Math.PI / 6 * 0); plat.translate(0, pl / 2, 0);
    const step = [RB(2.7, 3.7, 0, 0.2, -0.9, 0.9, 0.03), RB(2.7, 3.35, 0.2, 0.4, -0.9, 0.9, 0.03)];
    reg(pid + '.base', pid, '石台基与踏步', mesh(merge([plat, ...step]), M.granite), { desc: '六角石台基高约 0.4 m，东侧踏步；临水一侧山石驳岸。', craft: MATLIB.granite.craft, material: ['granite'] });
    const cols = [], bases = [], beams = [], latt = [], benches = [];
    const V = k => { const th = Math.PI / 6 + k * Math.PI / 3; return [Math.cos(th) * Rc, Math.sin(th) * Rc]; };
    for (let k = 0; k < 6; k++) { const [x, z] = V(k); cols.push(cyl(0.13, 0.14, 3.25, x, pl, z, 16)); bases.push(cyl(0.2, 0.24, 0.16, x, pl, z, 16)); }
    for (let k = 0; k < 6; k++) {
      const a = V(k), b = V((k + 1) % 6), len = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const along = (g) => { g.rotateY(-ang); g.translate(mid[0], 0, mid[1]); return g; };
      beams.push(along(B(-len / 2, len / 2, pl + 3.0, pl + 3.25, -0.08, 0.08)), along(B(-len / 2, len / 2, pl + 3.32, pl + 3.42, -0.1, 0.1)));
      // 挂落
      latt.push(along(B(-len / 2 + 0.13, len / 2 - 0.13, pl + 2.6, pl + 2.65, -0.025, 0.025)));
      for (let s = -len / 2 + 0.15; s <= len / 2 - 0.15; s += 0.22) latt.push(along(B(s - 0.016, s + 0.016, pl + 2.6, pl + 3.0, -0.02, 0.02)));
      latt.push(along(B(-len / 2 + 0.13, len / 2 - 0.13, pl + 2.82, pl + 2.85, -0.02, 0.02)));
      // 美人靠（东、西两面为入口）
      const midTh = Math.atan2(mid[1], mid[0]);
      if (Math.abs(Math.cos(midTh)) > 0.95) continue;
      benches.push(along(RB(-len / 2 + 0.14, len / 2 - 0.14, pl + 0.42, pl + 0.48, -0.25, 0.08, 0.02, 1)));
      for (let s = -len / 2 + 0.2; s <= len / 2 - 0.2; s += 0.16) { const g = B(s - 0.02, s + 0.02, 0, 0.6, -0.02, 0.02); g.rotateX(-0.35); g.translate(0, pl + 0.48, -0.22); benches.push(along(g)); }
      benches.push(along((() => { const g = B(-len / 2 + 0.14, len / 2 - 0.14, 0, 0.06, -0.05, 0.05); g.rotateX(-0.35); g.translate(0, pl + 1.04, -0.43); return g; })()));
      for (let s = -len / 2 + 0.2; s <= len / 2 - 0.2; s += 0.32) benches.push(along(B(s - 0.025, s + 0.025, pl, pl + 0.42, -0.02, 0.02)));
    }
    // 下檐
    const r1 = hexRoof(3.95, 1.85, pl + 3.42, pl + 4.3, 0.36, { flare: 0.07, tipOut: 0.3, tipUp: 0.22 });   // 翘角收小（对照 L007）
    // 上层小阁（六面红格窗）
    const drum = [], dwin = [], Rd = 1.75, yd0 = pl + 4.2, yd1 = pl + 5.55;
    for (let k = 0; k < 6; k++) {
      const th = Math.PI / 6 + k * Math.PI / 3; const x = Math.cos(th) * Rd, z = Math.sin(th) * Rd; drum.push(cyl(0.09, 0.09, yd1 - yd0, x, yd0, z, 10));
      const a = [x, z], th2 = th + Math.PI / 3, b = [Math.cos(th2) * Rd, Math.sin(th2) * Rd], len = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const along = (g) => { g.rotateY(-ang); g.translate(mid[0], 0, mid[1]); return g; };
      drum.push(along(B(-len / 2, len / 2, yd0, yd0 + 0.25, -0.06, 0.06)), along(B(-len / 2, len / 2, yd1 - 0.15, yd1, -0.07, 0.07)));
      const wy0 = yd0 + 0.3, wy1 = yd1 - 0.2;
      drum.push(along(B(-len / 2 + 0.1, len / 2 - 0.1, wy0, wy0 + 0.05, -0.04, 0.04)), along(B(-len / 2 + 0.1, len / 2 - 0.1, wy1 - 0.05, wy1, -0.04, 0.04)));
      for (let s = -len / 2 + 0.25; s < len / 2 - 0.15; s += 0.2) dwin.push(along(B(s - 0.015, s + 0.015, wy0, wy1, -0.025, 0.025)));
      for (let y = wy0 + 0.2; y < wy1; y += 0.2) dwin.push(along(B(-len / 2 + 0.1, len / 2 - 0.1, y - 0.015, y + 0.015, -0.025, 0.025)));
      const gp = new THREE.PlaneGeometry(len - 0.2, wy1 - wy0); gp.translate(0, (wy0 + wy1) / 2, -0.01); along(gp); drum.push(gp);
    }
    const r2 = hexRoof(2.65, 0.2, yd1, yd1 + 1.33, 0.32, { flare: 0.06, tipOut: 0.26, tipUp: 0.2 });   // 上檐高度 1.9 → 1.33 m（降约 30 %），坡度放缓（L007）
    const fin = new THREE.LatheGeometry([[0, 0], [0.32, 0], [0.34, 0.12], [0.22, 0.2], [0.26, 0.4], [0.18, 0.55], [0.24, 0.72], [0.12, 0.92], [0.05, 1.05], [0, 1.1]].map(([a, b]) => new THREE.Vector2(a, b)), 16); fin.scale(0.82, 0.82, 0.82); fin.translate(0, yd1 + 1.24, 0);
    const lantern = merge([cyl(0.22, 0.22, 0.42, 0, pl + 2.45, 0, 14), new THREE.SphereGeometry(0.25, 14, 10).scale(1, 0.8, 1).translate(0, pl + 2.66, 0)]);
    reg(pid + '.frame', pid, '红柱、柱础、檩枋与挂落', grp(mesh(merge(cols), M.gRed), mesh(merge(bases), M.granite), mesh(merge([...beams, ...latt]), M.gRed)), { desc: '六根红柱立于石柱础，柱头檐枋两道，柱间上部木格挂落。', craft: MATLIB.redLacquer.craft, material: ['redLacquer', 'granite'] });
    reg(pid + '.bench', pid, '坐凳栏杆 / 美人靠', mesh(merge(benches), M.gRedDark), { desc: '柱间一圈坐凳与外倾靠背栏杆（L005），东西两面留作出入口。', craft: '木作，朱红/赭红油饰。', material: ['redLacquer'] });
    reg(pid + '.roof1', pid, '下檐（灰瓦翘檐）', grp(mesh(r1.top, M.gTile), mesh(r1.under, M.gRed), mesh(r1.fascia, M.gRedDark), mesh(r1.drips, M.gTileDark, { cast: false }), mesh(r1.ridges, M.gTileDark)), { desc: '下层六角檐：灰色筒瓦（垄距约 0.24 m）、檐口滴水、六条戗脊，檐角起翘（按 L007 收小，起翘约 0.35 m）；檐下红色望板。依据：实拍照片 L007；尺寸推定。', craft: MATLIB.grayTile.craft, material: ['grayTile', 'redLacquer'] });
    reg(pid + '.loft', pid, '上层小阁（红色木格窗）', grp(mesh(merge(drum), M.gRed), mesh(merge(dwin), M.gRedDark)), { desc: '上檐下为一圈围合小阁，六面红色木格窗（L007 L008）。', craft: '木格窗榫卯拼装，朱红油饰。', material: ['redLacquer'] });
    reg(pid + '.roof2', pid, '上檐攒尖顶与宝顶', grp(mesh(r2.top, M.gTile), mesh(r2.under, M.gRed), mesh(r2.fascia, M.gRedDark), mesh(r2.drips, M.gTileDark, { cast: false }), mesh(r2.ridges, M.gTileDark), mesh(fin, M.gRedDark)), { desc: '六角攒尖顶：按 L007 校正——上檐高度降约 30 %（约 1.3 m）、坡度放缓，檐角起翘收小；顶上葫芦形宝顶（高约 0.9 m，比例对照 L007）。依据：实拍照片 L007 L009；尺寸推定。', craft: MATLIB.grayTile.craft, material: ['grayTile', 'redLacquer'] });
    reg(pid + '.lamp', pid, '亭内灯笼（夜间暖光）', mesh(lantern, M.gLantern, { cast: false }), { desc: '亭内悬挂灯笼，夜间点亮暖光（推定）。', craft: MATLIB.led.craft, material: ['redSign', 'led'] });
    const lp = gW(0, 0); INTERIOR_LIGHTS.push(new THREE.Vector3(lp[0], pl + 2.4, lp[1]));
    const g2 = gW(0, 0); addGlow(g2[0], pl + 2.55, g2[1], 1.3);
  }

  /* ———— 5 假山跌水 ———— */
  {
    const [rx, rz] = gL(394, 624.5), rocks = [];
    const stack = [[0, 0, 0, 1.6, 1.0, 1.3], [0.9, 0.6, 0.4, 1.1, 0.9, 1.0], [-0.8, 0.4, 0.3, 1.2, 0.9, 1.1], [0.2, 1.3, 0.2, 1.0, 0.8, 0.9], [-0.3, 2.0, -0.1, 0.75, 0.6, 0.8], [1.3, 0.1, -0.7, 0.8, 0.6, 0.7], [-1.5, 0.0, -0.4, 0.9, 0.55, 0.8], [0.5, 2.5, 0.3, 0.5, 0.45, 0.55], [1.6, 1.0, 0.6, 0.7, 0.8, 0.6], [-1.2, 1.2, 0.8, 0.7, 0.7, 0.6]];
    for (const [x, y, z, a, b, c] of stack) rocks.push([rx + x, y, rz + 0.8 + z, rr(0, 6), a, b, c]);
    const fall = new THREE.PlaneGeometry(0.55, 1.9); fall.translate(rx + 0.1, 0.95 + 0.1, rz - 0.15);
    const foam = disc(rx + 0.1, rz - 0.55, 0.6, 0.08);
    reg(id + '.rockery', id, '假山跌水', grp(rocksMesh(rocks), mesh(fall, M.gFall, { cast: false }), mesh(foam, M.gFall, { cast: false })), { basis: BASIS_G, desc: '依据：实拍照片（L011 亭旁假山流水处）+ 原站点位；尺寸推定。亭西南、池南端的一组 2–3 m 高叠石假山，一股细水自石间跌落入池，周围湿石。', craft: MATLIB.rock.craft, material: ['rock', 'water'] });
  }

  /* ———— 6 兰亭序白墙（独立墙，面朝西）———— */
  {
    const [x0, z0] = gL(418.5, 604), [, z1] = gL(418.5, 618.5), L2 = z1 - z0, zc = (z0 + z1) / 2, H = 2.6, t = 0.36;
    const wall = [RB(x0 - t / 2, x0 + t / 2, 0, H, z0, z1, 0.02), RB(x0 - t / 2 - 0.05, x0 + t / 2 + 0.05, 0, 0.35, z0 - 0.05, z1 + 0.05, 0.02)];
    const cap = [], capR = [];
    for (const s of [-1, 1]) { const g = boxGeo(0.42, 0.06, L2 + 0.3); g.rotateZ(s * 0.5); g.translate(x0 + s * 0.17, H + 0.14, zc); cap.push(g); }
    for (let z = z0 - 0.1; z <= z1 + 0.1; z += 0.2) for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.055, 0.055, 0.46, 6, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2 + s * 0.5); g.translate(x0 + s * 0.2, H + 0.18, z); capR.push(g); }
    capR.push((() => { const g = new THREE.CylinderGeometry(0.09, 0.09, L2 + 0.4, 8); g.rotateX(Math.PI / 2); g.translate(x0, H + 0.3, zc); return g; })());
    const fw = Math.min(5.6, L2 - 1), fh = fw * 640 / 2048 * 1.35;
    const frame = [B(x0 - t / 2 - 0.07, x0 - t / 2, 0.95, 0.95 + fh, zc - fw / 2 - 0.12, zc + fw / 2 + 0.12)];
    const plaque = new THREE.PlaneGeometry(fw, fh); plaque.rotateY(-Math.PI / 2); plaque.translate(x0 - t / 2 - 0.075, 0.95 + fh / 2, zc);
    reg(id + '.lanting', id, '兰亭序白墙', grp(mesh(merge(wall), M.gWhite), mesh(merge(cap), M.gTile), mesh(merge(capR), M.gTileDark), mesh(merge(frame), M.blackGranite), mesh(plaque, M.gLanting, { cast: false })),
      { basis: BASIS_G, desc: `依据：实拍照片（L004 L010）+ 原站点位；尺寸推定。亭东侧一段独立白墙（地图约 (418,604)–(419,618)），南北走向、面朝西（朝向亭与水面），长约 ${L2.toFixed(1)} m、高 2.6 m，灰色筒瓦双坡压顶；墙面中部嵌黑框横幅《兰亭集序》书法碑刻（程序化竖排文字）。`, craft: '砖墙抹灰刷白，小青瓦压顶；碑刻为石板刻字填墨，嵌黑色石框。', material: ['coating', 'grayTile', 'blackGranite'] });
  }

  /* ———— 7 园路 ———— */
  {
    const P = pl => pl.map(([a, b]) => gL(a, b));
    const north = P([[381, 553], [381, 568.5]]), east = P([[431, 611], [424.5, 620.5], [419, 622], [413, 618], [408.5, 613]]), south = P([[382.5, 645], [384.5, 655], [395, 661], [405, 664]]);
    const paths = [ribbon(north, 2.4, 0.07), ribbon(east, 1.6, 0.07), ribbon(south, 1.8, 0.07)];
    const edges = [];
    for (const pl of [east, south]) for (const s of [-1, 1]) { const op = offsetPolyline(pl, s * (pl === east ? 0.85 : 0.95)); for (let i = 0; i < op.length - 1; i++) { const a = op[i], b = op[i + 1], Lx = Math.hypot(b[0] - a[0], b[1] - a[1]); edges.push(edgeBox(a, b, [-(b[1] - a[1]) / Lx, (b[0] - a[0]) / Lx], -0.05, 0.05, 0, 0.12, 0)); } }
    reg(id + '.paths', id, '园路（青砖 / 碎石小路）', grp(mesh(merge(paths), M.gBrick, { cast: false }), mesh(merge(edges), M.kerb, { cast: false })), { basis: BASIS.STD, desc: '北口小路接长廊；东侧小路自 path5 绕过兰亭序墙南端到亭东踏步；长廊南端小路接 path0（走向推定）。', craft: MATLIB.paver.craft, material: ['paver', 'kerb'] });
  }

  /* ———— 8 植物（显式点位，地图坐标）———— */
  const T = (type, list) => { for (const [a, b, s] of list) { const [x, z] = MW(a, b); GARDEN_TREES.push([type, x, z, s || rr(0.85, 1.05)]); } };
  T('pine', [[371, 586], [370, 627], [373, 598], [399, 640], [414, 633], [408, 646], [372, 650]]);
  T('maple', [[409, 578], [413, 590], [399, 651], [372, 607], [425, 640]]);
  T('birch', [[406, 585], [416, 645], [389, 662], [371, 570]]);
  T('willow', [[399, 571, 0.95], [403, 559, 1.0]]);   // v6：垂柳（O005 水边）
  T('lilac', [[409.5, 598, 0.9], [410, 628, 0.9], [374, 637, 0.9]]);
  T('blossom', [[423, 598, 0.85], [412, 652, 0.85]]);
  reg(id + '.plants', id, '园林植物（见“乔木”实例）', new THREE.Group(), { basis: BASIS_G, desc: `松树、枫树（秋色）、银杏（秋色）、垂柳（溪池东岸，O005）、丁香、海棠共 ${GARDEN_TREES.length} 株，按照片中的树种布置（L001 L006 L008 L009），株位推定；几何并入全校“乔木”实例化网格。`, craft: MATLIB.tree.craft, material: ['pine', 'tree', 'blossom'] });

  // 禁随机植树范围 + 预设视角
  NO_FILL.push([[364, 558], [427, 558], [427, 660], [364, 660]].map(([a, b]) => MW(a, b)));
  const vp = (mx, my, y) => { const [x, z] = MW(mx, my); return [x, y, z]; };
  PARTS.get(id).view = { pos: vp(393.5, 584, 2.9), target: vp(390.5, 618, 2.3) };
  GARDEN_VIEWS.snow = PARTS.get(id).view;
  GARDEN_VIEWS.over = { pos: vp(383.5, 556, 11.5), target: vp(397, 614, 0) };
  GARDEN_VIEWS.center = MW(MX.ax - 6, MX.ay + 3);
}
const GARDEN_VIEWS = {};

/* 校训石牌（官方示意图：正门内“明心知往 力行求至”） */
function buildMottoSign() {
  // v6：移到正门入口内侧路边（path0 北侧，距门洞约 13 m），牌面朝西迎向入口
  const { gx, gz } = gateFrame(cleanPoly(WP('boundary'))), x = gx + 13, z = gz - 5.6, id = 'lm.motto';
  registerPart({ id, parent: 'zone.garden', name: '校训牌“明心知往 力行求至”', category: '小品', basis: '官方示意图', desc: '依据：官方示意图（官网 2025 校园开放日示意图，正门内路边立牌）；v6 移到正门入口内侧 path0 北侧路边（距门洞约 13 m）；位置与形式推定（示意图非测绘）。', craft: '石材基座 + 木框牌面，红字。' });
  const g = [RB(x - 0.4, x + 0.4, 0, 0.5, z - 1.5, z + 1.5, 0.04)], fr = [B(x - 0.08, x + 0.08, 0.5, 2.1, z - 1.45, z - 1.3), B(x - 0.08, x + 0.08, 0.5, 2.1, z + 1.3, z + 1.45), B(x - 0.08, x + 0.08, 2.1, 2.25, z - 1.5, z + 1.5), B(x - 0.06, x + 0.06, 0.85, 2.1, z - 1.3, z + 1.3)];
  const t1 = textPlane('明心知往', x - 0.07, 1.78, z, [-1, 0], 0.48, { color: '#c3271d', key: 'redSign', weight: 800, emissive: 0x300000, night: [0, 0.4], metal: 0.1 });
  const t2 = textPlane('力行求至', x - 0.07, 1.18, z, [-1, 0], 0.48, { color: '#c3271d', key: 'redSign', weight: 800, emissive: 0x300000, night: [0, 0.4], metal: 0.1 });
  reg(id + '.body', id, '石座与牌面', grp(mesh(merge(g), M.granite), mesh(merge(fr), M.wood), t1, t2), { desc: '面向正门（西）的校训立牌。', craft: '石材基座 + 木框牌面。', material: ['granite', 'wood', 'redSign'] });
  NO_TREE.push({ c: [x, z], r: 3 });
}


// ===== VENDOR: 17-shed.js =====
/* ============================ 彩钢板器材房（C，沿用一期模型与室内） ============================ */
const INTERIOR_LIGHTS = [];
function buildShed() {
  const P = orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly))), bb = polyBBox(P);
  const x0 = bb.x0, x1 = bb.x1, z0 = bb.z0, z1 = bb.z1, eave = 3.2, ridge = 4.1, xc = (x0 + x1) / 2, t = 0.1, pl = 0.5;
  FOOTPRINTS.push({ poly: P, pad: 2, noApron: !!CONFIG.endRubber });   // v9：四周为满铺塑胶 / 柏油，不另做散水铺装
  const view = { pos: [x1 - 0.9, 1.65, z0 + 1.0], target: [xc - 0.6, 1.0, z1 - 4] };
  registerPart({ id: 'shed', parent: 'zone.sport', name: '彩钢板器材房（C）', category: '建筑', basis: BASIS.PHOTO, view,
    desc: '地图未命名轮廓 C（b12），位于篮球场 L 南侧、跑道西端外侧。单层彩钢板活动房：白色竖向波纹彩钢板墙面、蓝色包边与屋脊线、双坡缓屋顶、正面 3 樘蓝框多格窗、底部红褐色砖砌勒脚（实拍照片）。室内为器材室（可进入查看，内部物品为合理推定）。',
    craft: '混凝土条基 + 砖砌勒脚 → 钢柱/钢梁 → C 型钢檩条与墙梁 → 彩钢夹芯板墙面、屋面 → 包边收口。' });

  // 勒脚
  const doorX = [xc - 1, xc + 1];
  const plinth = [B(x0, x1, 0, pl, z0, z0 + 0.24), B(x0, x0 + 0.24, 0, pl, z0, z1), B(x1 - 0.24, x1, 0, pl, z0, z1),
    B(x0, doorX[0], 0, pl, z1 - 0.24, z1), B(doorX[1], x1, 0, pl, z1 - 0.24, z1)];
  registerPart({ id: 'shed.plinth', parent: 'shed', name: '砖砌勒脚', basis: BASIS.PHOTO, desc: '墙体底部约 0.5 m 高红褐色砖砌勒脚。', craft: MATLIB.masonry.craft, object: mesh(merge(plinth), M.masonry) });
  registerPart({ id: 'shed.floor', parent: 'shed', name: '室内地坪', basis: BASIS.STD, desc: '混凝土地坪，表面压光。', craft: MATLIB.concrete.craft, object: mesh(B(x0 + 0.2, x1 - 0.2, 0, 0.12, z0 + 0.2, z1 - 0.2), M.concrete, { cast: false }) });

  // 墙体
  registerPart({ id: 'shed.walls', parent: 'shed', name: '彩钢板墙体', category: '分组', basis: BASIS.PHOTO, desc: '白色竖向波纹彩钢板（夹芯板）墙面，可单独隐藏以查看室内。', craft: MATLIB.corrSteel.craft });
  const winZ = [z0 + 3.5, (z0 + z1) / 2, z1 - 3.5], ww = 2.1, wy = [1.0, 2.35];
  const front = wallWithOpenings('z', x1 - t - 0.05, x1 - 0.05, z0, z1, pl, eave, winZ.map(z => ({ u0: z - ww / 2, u1: z + ww / 2, y0: wy[0], y1: wy[1] })));
  registerPart({ id: 'shed.walls.front', parent: 'shed.walls', name: '正立面墙（东）', desc: '面向操场，开 3 樘蓝框多格窗。', object: mesh(front, M.corr) });
  registerPart({ id: 'shed.walls.back', parent: 'shed.walls', name: '背立面墙（西）', object: mesh(wallWithOpenings('z', x0 + 0.05, x0 + 0.05 + t, z0, z1, pl, eave, []), M.corr) });
  const gable = (z, withDoor) => {
    const parts = [wallWithOpenings('x', z - t / 2, z + t / 2, x0 + 0.05, x1 - 0.05, withDoor ? 0 : pl, eave, withDoor ? [{ u0: doorX[0], u1: doorX[1], y0: 0, y1: 2.4 }] : [])];
    if (withDoor) parts.push(B(x0 + 0.05, doorX[0], 0, pl, z - t / 2, z + t / 2), B(doorX[1], x1 - 0.05, 0, pl, z - t / 2, z + t / 2)); // 被勒脚遮挡部分
    const sh = new THREE.Shape([new THREE.Vector2(x0 + 0.05, eave), new THREE.Vector2(x1 - 0.05, eave), new THREE.Vector2(xc, ridge)]);
    const tg = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); tg.translate(0, 0, z - t / 2); parts.push(tg);
    return merge(parts);
  };
  registerPart({ id: 'shed.walls.north', parent: 'shed.walls', name: '北山墙', object: mesh(gable(z0 + 0.05 + t / 2, false), M.corr) });
  registerPart({ id: 'shed.walls.south', parent: 'shed.walls', name: '南山墙（入口）', desc: '设双开门洞口（门扇为推定）。', object: mesh(gable(z1 - 0.05 - t / 2, true), M.corr) });

  // 窗与门
  const fr = [], gl = [];
  for (const z of winZ) {
    const xa = x1 - t - 0.06, xb = x1 + 0.02, za = z - ww / 2, zb = z + ww / 2;
    fr.push(B(xa, xb, wy[0], wy[0] + 0.06, za, zb), B(xa, xb, wy[1] - 0.06, wy[1], za, zb), B(xa, xb, wy[0], wy[1], za, za + 0.06), B(xa, xb, wy[0], wy[1], zb - 0.06, zb));
    for (let k = 1; k < 4; k++) fr.push(B(xa + 0.03, xb - 0.03, wy[0], wy[1], za + ww * k / 4 - 0.025, za + ww * k / 4 + 0.025));
    fr.push(B(xa + 0.03, xb - 0.03, (wy[0] + wy[1]) / 2 - 0.025, (wy[0] + wy[1]) / 2 + 0.025, za, zb));
    gl.push(B(x1 - 0.1, x1 - 0.09, wy[0], wy[1], za, zb));
  }
  const winG = new THREE.Group(); winG.add(mesh(merge(fr), M.trim), mesh(merge(gl), M.glass, { cast: false }));
  registerPart({ id: 'shed.windows', parent: 'shed', name: '蓝框多格窗（3 樘）', basis: BASIS.PHOTO, desc: '正立面 3 樘蓝色窗框多格窗。', craft: MATLIB.windowFrame.craft, material: ['trimBlue', 'glass'], object: winG });
  const doorG = new THREE.Group();
  const leaf = B(0, 1.0, 0, 2.38, -0.025, 0.025);
  const l1 = mesh(leaf.clone(), M.trim); l1.position.set(doorX[0], 0.01, z1 - 0.1); l1.rotation.y = -1.2;
  const l2 = mesh(leaf.clone().translate(-1.0, 0, 0), M.trim); l2.position.set(doorX[1], 0.01, z1 - 0.1); l2.rotation.y = 1.2;
  doorG.add(l1, l2);
  registerPart({ id: 'shed.door', parent: 'shed', name: '双开门（开启状态）', basis: BASIS.STD, desc: '南山墙入口双开钢门，示意为开启。', craft: '钢门框预埋，门扇合页连接。', material: ['trimBlue'], object: doorG });

  // 屋面 + 包边
  const half = (x1 - x0) / 2 + 0.3, rise = ridge - eave, ang = Math.atan2(rise, (x1 - x0) / 2), len = half / Math.cos(ang);
  const roofG = [];
  for (const s of [-1, 1]) {
    const g = boxGeo(len, 0.06, z1 - z0 + 0.5); g.rotateZ(-s * ang);
    const xm = xc + s * half / 2, ym = ridge - (half / 2) * Math.tan(ang) + 0.05;
    g.translate(xm, ym, (z0 + z1) / 2); roofG.push(g);
  }
  registerPart({ id: 'shed.roof', parent: 'shed', name: '双坡屋面', basis: BASIS.PHOTO, desc: '双坡缓屋顶，压型彩钢板，可单独隐藏查看室内。', craft: MATLIB.corrSteel.craft, material: ['corrSteel'], object: mesh(merge(roofG), M.corr) });
  const trim = [B(xc - 0.25, xc + 0.25, ridge + 0.04, ridge + 0.16, z0 - 0.28, z1 + 0.28)];
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) trim.push(B(x - 0.08, x + 0.08, pl, eave, z - 0.08, z + 0.08));
  trim.push(B(x1 - 0.02, x1 + 0.1, eave - 0.2, eave, z0, z1), B(x0 - 0.1, x0 + 0.02, eave - 0.2, eave, z0, z1));
  trim.push(B(x1 - 0.02, x1 + 0.08, pl - 0.02, pl + 0.06, z0, z1), B(x0 - 0.08, x0 + 0.02, pl - 0.02, pl + 0.06, z0, z1));
  for (const z of [z0 - 0.27, z1 + 0.27]) for (const s of [-1, 1]) trim.push(tube([xc, ridge + 0.08, z], [xc + s * (half + 0.02), ridge - half * Math.tan(ang) + 0.06, z], 0.06));
  registerPart({ id: 'shed.trim', parent: 'shed', name: '蓝色包边与屋脊', basis: BASIS.PHOTO, desc: '转角、檐口、勒脚压顶、山墙封檐及屋脊均为蓝色彩钢包边（实拍照片）。', craft: MATLIB.trimBlue.craft, object: mesh(merge(trim), M.trim) });

  // —— 室内 ——
  registerPart({ id: 'shed.interior', parent: 'shed', name: '室内（器材室）', category: '分组', basis: BASIS.STD, view,
    desc: '存放球类、标志桶、跨栏架、体操垫等体育器材；布置为合理推定。', craft: '货架靠墙固定，器材分区存放。' });
  const fl = 0.12;
  // 货架
  const rack = [];
  for (const [dz] of [[0]]) {
    for (const x of [0, 0.5]) for (const z of [0, 2]) rack.push(B(x - 0.02, x + 0.02, 0, 2.0, z - 0.02, z + 0.02));
    for (const y of [0.15, 0.75, 1.35, 1.95]) rack.push(B(-0.02, 0.52, y, y + 0.03, -0.02, 2.02));
  }
  const rackG = merge(rack);
  const racks = instanced(rackG, M.shelf, [TRS(x0 + 0.25, fl, z0 + 0.4), TRS(x0 + 0.25, fl, z0 + 2.6), TRS(x0 + 0.25, fl, z0 + 4.8)]);
  registerPart({ id: 'shed.interior.racks', parent: 'shed.interior', name: '钢制货架', desc: '靠西墙 3 组四层货架。', craft: MATLIB.shelf.craft, object: racks });
  // 球筐 + 球
  const basketG = new THREE.Group(), baskets = [[x0 + 1.6, z1 - 2.0], [x0 + 2.6, z1 - 2.0], [x0 + 1.6, z1 - 3.1]];
  const cage = new THREE.CylinderGeometry(0.42, 0.42, 0.9, 20, 1, true); const cuv = cage.attributes.uv; for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * 2.64, cuv.getY(i) * 0.9);
  const cageMats = baskets.map(([x, z]) => TRS(x, fl + 0.55, z));
  basketG.add(instanced(cage, M.net, cageMats, { cast: false }));
  const ringG = merge([new THREE.TorusGeometry(0.42, 0.015, 6, 24).rotateX(Math.PI / 2).translate(0, 0.45, 0), new THREE.TorusGeometry(0.42, 0.015, 6, 24).rotateX(Math.PI / 2).translate(0, -0.45, 0),
    ...[0, 1, 2, 3].map(i => tube([Math.cos(i * 1.57) * 0.42, -0.65, Math.sin(i * 1.57) * 0.42], [Math.cos(i * 1.57) * 0.42, 0.45, Math.sin(i * 1.57) * 0.42], 0.012, 6))]);
  basketG.add(instanced(ringG, M.galv, cageMats));
  const ballM = [], ballC = [], cW = new THREE.Color(0xf2f2f2), cK = new THREE.Color(0x222222), cO = new THREE.Color(0xd8692a);
  baskets.forEach(([x, z], bi) => { for (let i = 0; i < 18; i++) { const a = rand() * 6.28, r = rand() * 0.28, y = fl + 0.22 + Math.floor(i / 6) * 0.2 + rand() * 0.05; ballM.push(TRS(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); ballC.push(bi === 2 ? cO : (i % 3 ? cW : cK)); } });
  for (let i = 0; i < 6; i++) { ballM.push(TRS(x0 + rr(2.5, 4.5), fl + 0.11, z1 - rr(1, 4))); ballC.push(i % 2 ? cW : cO); }
  basketG.add(instanced(new THREE.IcosahedronGeometry(0.11, 2), M.pvc, ballM, { colors: ballC }));
  registerPart({ id: 'shed.interior.balls', parent: 'shed.interior', name: '球筐与球（足球/篮球）', desc: '钢丝球筐 3 个，内装足球与篮球；地面散放若干。', craft: '成品器材。', material: ['net', 'galv', 'pvc'], object: basketG });
  // 标志桶
  const coneG = merge([new THREE.ConeGeometry(0.11, 0.3, 14, 1, true).translate(0, 0.17, 0), B(-0.13, 0.13, 0, 0.02, -0.13, 0.13)]);
  const coneM = [], coneC = [], c1 = new THREE.Color(0xf07a22), c2 = new THREE.Color(0xe8d22a);
  for (let s = 0; s < 4; s++) for (let k = 0; k < 7; k++) { coneM.push(TRS(x1 - 0.7, fl + k * 0.035, z0 + 1.2 + s * 0.45)); coneC.push(s % 2 ? c2 : c1); }
  for (let k = 0; k < 6; k++) { coneM.push(TRS(x1 - rr(1.5, 3), fl, z0 + rr(3.5, 7))); coneC.push(c1); }
  registerPart({ id: 'shed.interior.cones', parent: 'shed.interior', name: '标志桶', desc: '训练用标志桶，叠放 4 摞 + 地面散放。', craft: '成品器材。', material: ['pvc'], object: instanced(coneG, M.pvc, coneM, { colors: coneC }) });
  // 跨栏架
  const hu = [];
  for (const s of [-1, 1]) { hu.push(B(-0.35, 0.35, 0, 0.04, s * 0.58 - 0.02, s * 0.58 + 0.02), B(0.31, 0.35, 0, 0.76, s * 0.58 - 0.02, s * 0.58 + 0.02)); }
  const huBoard = B(0.31, 0.37, 0.62, 0.76, -0.6, 0.6);
  const huM = []; for (let i = 0; i < 7; i++) huM.push(TRS(x1 - 2.2 + i * 0.14, fl, z1 - 2.2));
  const huG = new THREE.Group(); huG.add(instanced(merge(hu), M.galv, huM), instanced(huBoard, M.pvc, huM));
  registerPart({ id: 'shed.interior.hurdles', parent: 'shed.interior', name: '跨栏架', desc: '可调高度跨栏架 7 副，嵌套叠放。', craft: '成品器材。', material: ['galv', 'pvc'], object: huG });
  // 体操垫
  const matM = []; for (let i = 0; i < 5; i++) matM.push(TRS(xc + 0.3, fl + 0.05 + i * 0.1, z0 + 8.6 + (i % 2) * 0.05));
  matM.push(TRS(x0 + 0.8, fl + 0.95, z0 + 8.2, 0, 1, 0, Math.PI / 2 - 0.12));
  registerPart({ id: 'shed.interior.mats', parent: 'shed.interior', name: '体操垫', desc: '蓝色体操垫叠放 5 块，另 1 块倚墙。', craft: MATLIB.foam.craft, material: ['foam'], object: instanced(B(-1, 1, -0.05, 0.05, -0.5, 0.5), M.foam, matM) });
  // 灯管
  const tubes = [];
  for (const z of [z0 + 3, (z0 + z1) / 2, z1 - 3]) tubes.push(B(xc - 1.4, xc - 1.35, eave - 0.06, eave - 0.01, z - 0.6, z + 0.6), B(xc + 1.35, xc + 1.4, eave - 0.06, eave - 0.01, z - 0.6, z + 0.6));
  const beams = [];
  for (let z = z0 + 1.5; z < z1; z += 3) beams.push(B(x0 + 0.15, x1 - 0.15, eave - 0.01, eave + 0.05, z - 0.03, z + 0.03));
  const lg = new THREE.Group(); lg.add(mesh(merge(tubes), M.ledTube, { cast: false }), mesh(merge(beams), M.steel));
  registerPart({ id: 'shed.interior.lights', parent: 'shed.interior', name: 'LED 灯管与吊杆', desc: '顶部 6 支 LED 灯管（夜间模式开启），固定于横向钢梁。', craft: MATLIB.led.craft, material: ['led', 'steel'], object: lg });
  INTERIOR_LIGHTS.push(new THREE.Vector3(xc, eave - 0.3, (z0 + z1) / 2));
}



// ===== VENDOR: 18-sites.js =====
/* ============================ 各类场地（地图 pitch2–13）与灯杆 ============================ */
const SITE_RECTS = [];   // 供树木避让
const SITE_BOX = {};     // 合并排布场地的外包框（灯杆等据此定位）
function siteRect(k) { const P = orthoSnap(cleanPoly(WP(k))), b = polyBBox(P); return { P, ...b, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, lx: b.x1 - b.x0, lz: b.z1 - b.z0 }; }
/* 局部→世界：场地长轴沿本地 X；alongX=false 时旋转 90° */
function placeGeo(g, cx, cz, alongX, y = 0) { if (!alongX) g.rotateY(Math.PI / 2); g.translate(cx, y, cz); return g; }
const SURF = () => ({
  concrete: M.concrete, rubberRed: M.acrylicRed2 || (M.acrylicRed2 = mat('acrylic', { color: 0xffd8cc, roughness: 0.85, map: TEX.acrylicRed, normalMap: TEX.epdmN, normalScale: new THREE.Vector2(0.4, 0.4) })),
  rubberGreen: M.rubberGreen || (M.rubberGreen = mat('epdm', { map: TEX.epdmGreen, normalMap: TEX.epdmN, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.88 })),
  courtAsphalt: M.courtAsphalt || (M.courtAsphalt = mat('asphalt', { map: TEX.asphalt, color: 0xc4c4c2, roughness: 0.9 })),
  acrylicGreen: M.acrylic, acrylicBlue: M.acrylicBlue || (M.acrylicBlue = mat('acrylic', { map: TEX.acrylic, color: 0x7fa6e8, roughness: 0.75 })),
});
function lineRect(L, x0, z0, x1, z1, y, w = 0.05) { L.push(rectXZ(x0, z0, x1, z0 + w, y), rectXZ(x0, z1 - w, x1, z1, y), rectXZ(x0, z0, x0 + w, z1, y), rectXZ(x1 - w, z0, x1, z1, y)); }

/* 篮球场标线（本地，长 L 宽 Wd，按场地缩放，最大为 28×15 标准） */
function bballLines(Lc, Wc, y) {
  const s = Math.min(1, Lc / 28, Wc / 15), hl = Lc / 2, hw = Wc / 2, L = [], keys = [], w = 0.05;
  lineRect(L, -hl, -hw, hl, hw, y); L.push(rectXZ(-w / 2, -hw, w / 2, hw, y), arcBand(0, 0, 1.75 * s, 1.8 * s, 0, Math.PI * 2, y, 48));
  for (const sd of [-1, 1]) {
    const bl = sd * hl, bx = bl - sd * 1.575 * s, ft = bl - sd * 5.8 * s, kw = 2.45 * s;
    L.push(rectXZ(Math.min(bl, ft), -kw, Math.max(bl, ft), -kw + w, y), rectXZ(Math.min(bl, ft), kw - w, Math.max(bl, ft), kw, y), rectXZ(Math.min(ft, ft + sd * w), -kw, Math.max(ft, ft + sd * w), kw, y));
    keys.push(rectXZ(Math.min(bl, ft), -kw, Math.max(bl, ft), kw, y - 0.001));
    L.push(arcBand(ft, 0, 1.75 * s, 1.8 * s, 0, Math.PI * 2, y, 40));
    const R3 = 6.75 * s, side = Math.min(6.6 * s, hw - 0.3), al = Math.asin(Math.min(0.999, side / R3)), ac = sd > 0 ? Math.PI : 0, xe = bx - sd * R3 * Math.cos(al);
    L.push(arcBand(bx, 0, R3 - w, R3, ac - al, ac + al, y, 60));
    L.push(rectXZ(Math.min(bl, xe), -side - w / 2, Math.max(bl, xe), -side + w / 2, y), rectXZ(Math.min(bl, xe), side - w / 2, Math.max(bl, xe), side + w / 2, y));
  }
  return { lines: merge(L), keys: merge(keys), scale: s };
}
let _hoopGeo = null;
function hoopGeo() {
  if (_hoopGeo) return _hoopGeo;
  const st = [RB(-2.2, -1.2, 0, 0.25, -0.5, 0.5, 0.04), tube([-1.7, 0.25, 0], [-1.7, 3.35, 0], 0.08, 10), tube([-1.7, 3.3, 0], [1.1, 3.55, 0], 0.06), tube([-1.7, 2.3, 0], [1.1, 3.0, 0], 0.05),
    tube([1.1, 2.9, -0.4], [1.1, 3.8, -0.4], 0.04), tube([1.1, 2.9, 0.4], [1.1, 3.8, 0.4], 0.04)];
  const board = B(1.15, 1.18, 2.9, 3.95, -0.9, 0.9);
  const rim = merge([new THREE.TorusGeometry(0.225, 0.01, 6, 24).rotateX(Math.PI / 2).translate(1.575, 3.05, 0), B(1.18, 1.36, 3.03, 3.06, -0.05, 0.05)]);
  const net = new THREE.CylinderGeometry(0.225, 0.15, 0.42, 16, 1, true); const nu = net.attributes.uv; for (let i = 0; i < nu.count; i++) nu.setXY(i, nu.getX(i) * 1.41, nu.getY(i) * 0.42); net.translate(1.575, 2.83, 0);
  const border = merge([B(1.181, 1.186, 2.9, 2.95, -0.9, 0.9), B(1.181, 1.186, 3.9, 3.95, -0.9, 0.9), B(1.181, 1.186, 2.9, 3.95, -0.9, -0.85), B(1.181, 1.186, 2.9, 3.95, 0.85, 0.9),
    B(1.181, 1.186, 3.0, 3.03, -0.3, 0.3), B(1.181, 1.186, 3.42, 3.45, -0.3, 0.3), B(1.181, 1.186, 3.0, 3.45, -0.3, -0.27), B(1.181, 1.186, 3.0, 3.45, 0.27, 0.3)]);
  _hoopGeo = { st: merge(st), board, rim, net, border }; return _hoopGeo;
}
function hoopGroup(ms) {
  const h = hoopGeo(), g = new THREE.Group();
  g.add(instanced(h.st, M.steelGreen, ms), instanced(h.board, M.pc, ms, { cast: false }), instanced(h.border, M.steelWhite, ms, { cast: false }), instanced(h.rim, M.rim, ms), instanced(h.net, M.net, ms, { cast: false }));
  g.children.forEach(c => { if (c.material === M.net || c.material === M.pc) c.userData.noAO = true; });
  return g;
}
/* 围网（矩形） */
function fenceRect(x0, z0, x1, z1, h) {
  const posts = [], panels = [], rails = [];
  const sides = [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]];
  for (const [a, b] of sides) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 3);
    for (let i = 0; i < n; i++) { const t = i / n; posts.push(cyl(0.04, 0.04, h, a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t, 8)); }
    const p = planeGeoM(L, h - 0.1); p.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); p.translate((a[0] + b[0]) / 2, h / 2, (a[1] + b[1]) / 2); panels.push(p);
    rails.push(tube([a[0], h, a[1]], [b[0], h, b[1]], 0.03, 6), tube([a[0], 0.1, a[1]], [b[0], 0.1, b[1]], 0.025, 6));
  }
  const fm = mesh(merge(panels), M.fence, { receive: false }); fm.userData.noAO = true;
  return grp(fm, mesh(merge([...posts, ...rails]), M.fencePost));
}

/* v8 分边高度围网：h = {n, e, s, w}（n = −z 侧）；钢管立柱 + 绿色菱形钢丝网，高围网加中横杆（v8 另有内侧斜撑）
 * v9 opts：noBrace（去掉内侧斜撑，只留立柱与横杆，用户确认）；doors [{side, at, w, h}]：网门（门框立柱 + 门楣 + 两扇网门，一扇半开） */
function fenceRectH(x0, z0, x1, z1, h, opts = {}) {
  const posts = [], panels = [], rails = [], gates = [];
  const sides = [['n', [x0, z0], [x1, z0], h.n, [0, -1]], ['e', [x1, z0], [x1, z1], h.e, [1, 0]], ['s', [x1, z1], [x0, z1], h.s, [0, 1]], ['w', [x0, z1], [x0, z0], h.w, [-1, 0]]];
  const P = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const panel = (pa, pb, y0, y1) => { const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]); if (L < 0.05 || y1 - y0 < 0.05) return; const p = planeGeoM(L, y1 - y0); p.rotateY(-Math.atan2(pb[1] - pa[1], pb[0] - pa[0])); p.translate((pa[0] + pb[0]) / 2, (y0 + y1) / 2, (pa[1] + pb[1]) / 2); panels.push(p); };
  for (const [sd, a, b, hh, n] of sides) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), np = Math.ceil(L / 3), tall = hh > 4.5, pr = tall ? 0.06 : 0.04;
    const D = (opts.doors || []).filter(d => d.side === sd).map(d => { const ax = sd === 'n' || sd === 's' ? 0 : 1, t = (d.at - a[ax]) / (b[ax] - a[ax]), hw = d.w / 2 / L; return { ...d, t0: t - hw, t1: t + hw }; });
    const inDoor = t => D.some(d => t > d.t0 - 0.15 / L && t < d.t1 + 0.15 / L);
    for (let i = 0; i <= np; i++) { const t = i / np; if (inDoor(t)) continue; const [x, z] = P(a, b, t);
      const hp = (i === 0 || i === np) ? Math.max(hh, 3.6) : hh; posts.push(cyl(pr, pr, hp, x, 0, z, 8));
      if (tall && !opts.noBrace && i % 3 === 0) posts.push(tube([x, hh * 0.55, z], [x - n[0] * 1.6, 0.02, z - n[1] * 1.6], 0.035, 6)); }   // 高围网内侧斜撑（v9 可关闭）
    // 网片：门洞两侧通高，门洞上方从门楣到顶
    let tc = 0; for (const d of D.sort((p, q) => p.t0 - q.t0)) { panel(P(a, b, tc), P(a, b, d.t0), 0.05, hh - 0.05); panel(P(a, b, d.t0), P(a, b, d.t1), d.h + 0.08, hh - 0.05); tc = d.t1; }
    panel(P(a, b, tc), b, 0.05, hh - 0.05);
    for (const y of tall ? [hh, hh * 0.5, 2.0, 0.1] : [hh, 0.1]) {
      let t0 = 0; for (const d of D) { if (y < d.h + 0.1) { rails.push(tube([...P(a, b, t0).slice(0, 1), y, P(a, b, t0)[1]], [P(a, b, d.t0)[0], y, P(a, b, d.t0)[1]], 0.03, 6)); t0 = d.t1; } }
      const e = P(a, b, t0); rails.push(tube([e[0], y, e[1]], [b[0], y, b[1]], 0.03, 6)); }
    for (const d of D) {   // 门框 + 门楣 + 两扇网门（北/西侧门向外开启一扇）
      const pa = P(a, b, d.t0), pb = P(a, b, d.t1), dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      posts.push(cyl(0.07, 0.07, hh, pa[0], 0, pa[1], 10), cyl(0.07, 0.07, hh, pb[0], 0, pb[1], 10), tube([pa[0], d.h, pa[1]], [pb[0], d.h, pb[1]], 0.05, 6), tube([pa[0], d.h + 0.06, pa[1]], [pb[0], d.h + 0.06, pb[1]], 0.03, 6));
      const lw = d.w / 2 - 0.06;
      for (const [hg, sg, open] of [[pa, 1, 0], [pb, -1, 0.55]]) {
        const ux = dir[0] * sg * Math.cos(open) + n[0] * Math.sin(open), uz = dir[1] * sg * Math.cos(open) + n[1] * Math.sin(open);
        const q0 = [hg[0] + dir[0] * sg * 0.06, hg[1] + dir[1] * sg * 0.06], q1 = [q0[0] + ux * lw, q0[1] + uz * lw];
        for (const y of [0.08, d.h - 0.08, d.h / 2]) gates.push(tube([q0[0], y, q0[1]], [q1[0], y, q1[1]], 0.022, 6));
        for (const q of [q0, q1]) gates.push(tube([q[0], 0.08, q[1]], [q[0], d.h - 0.08, q[1]], 0.022, 6));
        panel(q0, q1, 0.1, d.h - 0.1);
      }
    }
  }
  const fm = mesh(merge(panels), M.fence, { receive: false }); fm.userData.noAO = true;
  return grp(fm, mesh(merge([...posts, ...rails, ...gates]), M.fencePost));
}

function buildSites() {
  for (const [key, S] of Object.entries(CONFIG.sites)) {
    const id = 'site.' + key, basis = S.confirmed ? BASIS.USER : BASIS.TBD;
    // v9：box（扩大后的地块，世界坐标）优先于地图轮廓
    const rects = S.box ? [(() => { const b = S.box, P = [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]]; return { P, ...b, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, lx: b.x1 - b.x0, lz: b.z1 - b.z0, raised: !!S.raise }; })()] : S.polys.map(siteRect);
    rects.forEach(r => SITE_RECTS.push(r));
    const typeName = { basketball: '篮球场', volleyball: '排球场', tennis: '网球场', badminton: '羽毛球场', pingpong: '乒乓球台区', hardcourt: '硬质活动场地', smallcourt: '小型球场', flowerbed: '花坛' }[S.type];
    registerPart({ id, parent: 'zone.sport', name: S.name, category: '场地', basis,
      desc: `地图 ${S.polys.join('、')} 轮廓（共 ${rects.length} 块）。类型：${typeName}。依据：地图轮廓 + ${S.confirmed ? '用户确认' : '待确认'}。`, craft: MATLIB.acrylic.craft });
    const P0 = PARTS.get(id);
    const surfK = S.surface || { basketball: 'concrete', volleyball: 'rubberRed', tennis: 'acrylicGreen', badminton: 'acrylicGreen', hardcourt: 'concrete', smallcourt: 'acrylicGreen', pingpong: 'concrete', flowerbed: 'concrete' }[S.type];
    const surf = SURF()[surfK];
    const surfG = [], lineG = [], keyG = [], extra = [], hoops = [], nets = [];
    let fences = [];
    const extraParts = [];
    const doRect = (r, alongX, cx, cz, Lc, Wc) => {
      if (S.type === 'basketball') {
        const bl = bballLines(Lc, Wc, 0.075); lineG.push(placeGeo(bl.lines, cx, cz, alongX)); keyG.push(placeGeo(bl.keys, cx, cz, alongX));
        for (const sd of [-1, 1]) { const lx = sd * Lc / 2, ry = sd > 0 ? Math.PI : 0; const lm = TRS(lx, 0, 0, ry); const wm = new THREE.Matrix4().makeRotationY(alongX ? 0 : Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(cx, 0, cz)); hoops.push(wm.multiply(lm)); }
      } else if (S.type === 'volleyball') {
        const L = []; lineRect(L, -9, -4.5, 9, 4.5, 0.075); L.push(rectXZ(-0.025, -4.5, 0.025, 4.5, 0.075), rectXZ(-3.025, -4.5, -2.975, 4.5, 0.075), rectXZ(2.975, -4.5, 3.025, 4.5, 0.075));
        const sc = Math.min(1, Lc / 18, Wc / 9); const g = merge(L); g.scale(sc, 1, sc); lineG.push(placeGeo(g, cx, cz, alongX));
        const ng = merge([cyl(0.05, 0.05, 2.55, 0, 0, -5.0, 10), cyl(0.05, 0.05, 2.55, 0, 0, 5.0, 10)]); extra.push(placeGeo(ng, cx, cz, alongX));
        const nt = planeGeoM(10, 1); nt.rotateY(Math.PI / 2); nt.translate(0, 1.93, 0); nets.push(placeGeo(nt, cx, cz, alongX));
      } else if (S.type === 'badminton') {
        const sc = Math.min(1, (Lc - 0.6) / 13.4, (Wc - 0.6) / 6.1), hl = 6.7, hw = 3.05, L = [];
        lineRect(L, -hl, -hw, hl, hw, 0.075, 0.04); L.push(rectXZ(-hl, -hw + 0.46, hl, -hw + 0.5, 0.075), rectXZ(-hl, hw - 0.5, hl, hw - 0.46, 0.075));
        L.push(rectXZ(-1.98 - 0.04, -hw, -1.98, hw, 0.075), rectXZ(1.98, -hw, 1.98 + 0.04, hw, 0.075), rectXZ(-hl + 0.72, -hw, -hl + 0.76, hw, 0.075), rectXZ(hl - 0.76, -hw, hl - 0.72, hw, 0.075));
        L.push(rectXZ(-hl, -0.02, -1.98, 0.02, 0.075), rectXZ(1.98, -0.02, hl, 0.02, 0.075));
        const g = merge(L); g.scale(sc, 1, sc); lineG.push(placeGeo(g, cx, cz, alongX));
        const ng = merge([cyl(0.03, 0.03, 1.55, 0, 0, -3.1 * sc, 8), cyl(0.03, 0.03, 1.55, 0, 0, 3.1 * sc, 8), RB(-0.2, 0.2, 0, 0.08, -3.1 * sc - 0.2, -3.1 * sc + 0.2, 0.02, 1), RB(-0.2, 0.2, 0, 0.08, 3.1 * sc - 0.2, 3.1 * sc + 0.2, 0.02, 1)]);
        extra.push(placeGeo(ng, cx, cz, alongX));
        const nt = planeGeoM(6.1 * sc, 0.76); nt.rotateY(Math.PI / 2); nt.translate(0, 1.524 - 0.38, 0); nets.push(placeGeo(nt, cx, cz, alongX));
      } else if (S.type === 'tennis') {
        const hl = 11.885, hw = 5.485, hs = 4.115, L = [];
        lineRect(L, -hl, -hw, hl, hw, 0.075); L.push(rectXZ(-hl, -hs, hl, -hs + 0.05, 0.075), rectXZ(-hl, hs - 0.05, hl, hs, 0.075), rectXZ(-6.4, -0.025, 6.4, 0.025, 0.075), rectXZ(-6.425, -hs, -6.375, hs, 0.075), rectXZ(6.375, -hs, 6.425, hs, 0.075));
        L.push(rectXZ(-hl, -0.025, -hl + 0.1, 0.025, 0.075), rectXZ(hl - 0.1, -0.025, hl, 0.025, 0.075));
        const sc = Math.min(1, (Lc - 2) / 23.77, (Wc - 1) / 10.97); const g = merge(L); g.scale(sc, 1, sc); lineG.push(placeGeo(g, cx, cz, alongX));
        extra.push(placeGeo(merge([cyl(0.05, 0.05, 1.07, 0, 0, -6.4 * sc, 10), cyl(0.05, 0.05, 1.07, 0, 0, 6.4 * sc, 10)]), cx, cz, alongX));
        const nt = planeGeoM(12.8 * sc, 0.95); nt.rotateY(Math.PI / 2); nt.translate(0, 0.475, 0); nets.push(placeGeo(nt, cx, cz, alongX));
        if (r) fences.push(fenceRect(r.x0 + 0.3, r.z0 + 0.3, r.x1 - 0.3, r.z1 - 0.3, 3.6));
      } else if (S.type === 'pingpong') {
        const n = Math.max(1, Math.floor(Lc / 6)); for (let i = 0; i < n; i++) { const x = -Lc / 2 + Lc * (i + 0.5) / n; extra.push(placeGeo(merge([RB(x - 1.37, x + 1.37, 0.68, 0.76, -0.76, 0.76, 0.03), RB(x - 0.9, x + 0.9, 0, 0.68, -0.12, 0.12, 0.03), B(x - 0.02, x + 0.02, 0.76, 0.91, -0.8, 0.8)]), cx, cz, alongX)); }
      } else if (S.type === 'smallcourt' || S.type === 'hardcourt') {
        const L = []; lineRect(L, -Lc / 2 + 0.5, -Wc / 2 + 0.5, Lc / 2 - 0.5, Wc / 2 - 0.5, 0.075, 0.06); L.push(rectXZ(-0.03, -Wc / 2 + 0.5, 0.03, Wc / 2 - 0.5, 0.075), arcBand(0, 0, 2.95, 3.0, 0, Math.PI * 2, 0.075, 40)); lineG.push(placeGeo(merge(L), cx, cz, alongX));
      }
    };
    let layoutNote = '';
    if (S.layout) {
      // 合并区域内按 CONFIG.sites[key].layout 排布 cols×rows 块全场（用户确认：L = 2×2 共 4 块南北向）
      const Lo = S.layout, NS = Lo.axis !== 'EW';
      const x0 = Math.min(...rects.map(r => r.x0)), x1 = Math.max(...rects.map(r => r.x1)), z0 = Math.min(...rects.map(r => r.z0)), z1 = Math.max(...rects.map(r => r.z1));
      SITE_BOX[key] = { x0, x1, z0, z1 };
      surfG.push(extrudePoly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0, 0.07));
      const [mEW, mNS] = Lo.margin || [1, 1.4], cw = (x1 - x0) / Lo.cols, rh = (z1 - z0) / Lo.rows;
      const cLen = (NS ? rh - mNS * 2 : cw - mEW * 2), cWid = (NS ? cw - mEW * 2 : rh - mNS * 2);   // 单块场地长 × 宽
      for (let i = 0; i < Lo.cols; i++) for (let j = 0; j < Lo.rows; j++) doRect(null, !NS, x0 + cw * (i + 0.5), z0 + rh * (j + 0.5), cLen, cWid);
      const sc = Math.min(1, cLen / 28, cWid / 15);
      layoutNote = `排布（用户确认）：${Lo.cols * Lo.rows} 块全场，东西并排 ${Lo.cols} 块 × 南北前后 ${Lo.rows} 块，每块长轴${NS ? '南北、篮架在南北两端' : '东西、篮架在东西两端'}。区域合计约 ${(x1 - x0).toFixed(1)} × ${(z1 - z0).toFixed(1)} m（东西 × 南北），放不下标准 28 × 15 m，单块按比例缩小为约 ${cLen.toFixed(1)} × ${cWid.toFixed(1)} m（长 × 宽），三分线/限制区等内部标线按 ${(sc * 100).toFixed(0)}% 缩放。`;
    } else if (S.type === 'tennis' && S.courts === 2) {
      // v8/v9（用户确认）：2 块网球场，长轴东西、南北并列；v9 地块扩大到能放下标准尺寸 + 缓冲区（box），放不下时才等比缩小
      const r = rects[0], ins = S.fenceInset ?? 0.3; surfG.push(extrudePoly(r.P, 0, 0.07));
      const fx0 = r.x0 + ins, fx1 = r.x1 - ins, fz0 = r.z0 + ins, fz1 = r.z1 - ins, FL = fx1 - fx0, FW = fz1 - fz0;
      const sc = Math.min(1, (FL - 2 * 5.0) / 23.77, (FW - 3 * 2.5) / (2 * 10.97)), cl = 23.77 * sc, cw = 10.97 * sc, gap = (FW - 2 * cw) / 3, back = (FL - cl) / 2;
      for (const zc of [fz0 + gap + cw / 2, fz1 - gap - cw / 2]) doRect(null, true, r.cx, zc, cl + 2, cw + 1);
      const H = S.fenceH || {};
      fences.push(fenceRectH(fx0, fz0, fx1, fz1, { n: H.n || 3.6, e: H.e || 3.6, s: H.s || 3.6, w: H.w || 3.6 }, { noBrace: S.noBrace, doors: S.doors }));
      const dTxt = (S.doors || []).map(d => ({ w: '西侧（朝主楼前平台，门外与平台面齐平衔接）', n: '北侧（朝主楼东端与东围墙之间的通道，门外 3 级仿大理石踏步下到柏油路，接通往科技楼的道路；用户口述“南侧”，方位按几何推断为北侧）', e: '东侧', s: '南侧' }[d.side] + ` ${d.w} m 宽网门`)).join('；');
      layoutNote = `排布（用户确认）：2 块标准网球场，长轴东西向、南北并列。v9：地块按用户确认扩大（向东到东围墙内侧、向北到北围墙内侧、向西与主楼前平台相接），约 ${r.lx.toFixed(1)} × ${r.lz.toFixed(1)} m（东西 × 南北），围网内 ${FL.toFixed(1)} × ${FW.toFixed(1)} m；单场 ${cl.toFixed(2)} × ${cw.toFixed(2)} m${sc < 1 ? `（按 ${(sc * 100).toFixed(0)}% 缩小）` : '（标准尺寸，未缩小）'}，端线外缓冲约 ${back.toFixed(2)} m、边线外/两场之间约 ${gap.toFixed(2)} m（国内业余场地常用最小值 5.48 / 3.05 m，场间略紧）。${S.raise ? `地坪（v9 用户确认）：与主楼前绿色平台等高（+${S.raise} m），高出下方塑胶操场，朝操场的南侧用仿大理石侧壁收口。` : ''}围网（用户确认）：临操场/平台的南侧与西侧约 ${H.s} m 高（约两层楼）绿色钢丝网${S.noBrace ? '，v9 用户确认去掉内侧全部斜撑，只留竖向立柱与横杆' : ''}；北、东两侧 ${H.n} m。网门：${dTxt || '无'}。`;
      if (S.raise) {
        const base = [B(r.x0, r.x1, -S.raise, 0, r.z0, r.z1)], stp = [];
        for (const d of (S.doors || []).filter(d => d.side === 'n')) for (let k = 1; k <= 2; k++) stp.push(B(d.at - 1.3, d.at + 1.3, -S.raise, -S.raise * k / 3, r.z0 - 0.35 * k, r.z0 - 0.35 * (k - 1)));
        extraParts.push(['.base', '平台基座与仿大理石侧壁', grp(mesh(merge(base), M.marble), stp.length ? mesh(merge(stp), M.marble) : null), `v9 用户确认：网球场地坪与主楼前绿色平台等高（+${S.raise} m），高出塑胶操场；四周（朝操场的南侧、东侧）仿大理石侧壁收口，西侧与主楼前平台相接；北门外 3 级仿大理石踏步下到柏油路（推定）。`]);
      }
    } else {
      for (const r of rects) {
        surfG.push(extrudePoly(r.P, 0, 0.07));
        const alongX = S.axis ? S.axis === 'EW' : r.lx >= r.lz, Lr = alongX ? r.lx : r.lz, Wr = alongX ? r.lz : r.lx;
        if (S.type === 'basketball' && Lr > 2 * 28 + 2) { for (const s of [-1, 1]) doRect(r, alongX, r.cx + (alongX ? s * Lr / 4 : 0), r.cz + (alongX ? 0 : s * Lr / 4), Lr / 2 - 1.5, Wr - 1); }
        else if (S.type === 'tennis') { doRect(r, alongX, r.cx, r.cz, Lr - 6, Wr - 4); }
        else doRect(r, alongX, r.cx, r.cz, Lr - (S.type === 'basketball' ? 2.2 : 0.4), Wr - (S.type === 'basketball' ? 1 : 0.4));
      }
      if (S.type === 'volleyball') layoutNote = `排布（用户确认）：${rects.length} 块排球场，长轴${S.axis === 'EW' ? '东西' : '南北'}，球网${S.axis === 'EW' ? '南北' : '东西'}向横跨场地中线；标准 18 × 9 m，地块不足处等比略缩。`;
    }
    if (layoutNote && P0) P0.desc += layoutNote;
    const lines = mesh(merge(lineG), M.paint, { cast: false });
    const g = grp(mesh(merge(surfG), surf, { cast: false }), lines);
    if (keyG.length && !/^rubber/.test(surfK) && S.keys !== false) g.add(mesh(merge(keyG), M.acrylicRed, { cast: false }));
    reg(id + '.surface', id, '面层与标线', g, { basis, desc: { rubberGreen: '绿色塑胶面层（用户确认）', courtAsphalt: '灰色沥青/水泥硬地（实拍 L064）', concrete: '灰色水泥地面', rubberRed: '红色塑胶/丙烯酸面层', acrylicGreen: '绿色丙烯酸面层', acrylicBlue: '蓝色丙烯酸面层' }[surfK] + (S.surfNote ? '（' + S.surfNote + '）' : '') + '，白色标线（标线按场地尺寸' + (S.type === 'badminton' ? '与标准 13.4 × 6.1 m 比较，过小者等比缩放' : '在标准尺寸内取值') + '）。', craft: MATLIB.acrylic.craft, material: [surf.userData.key, 'paint'] });
    if (hoops.length) reg(id + '.hoops', id, `篮球架（${hoops.length} 副）`, hoopGroup(hoops), { basis, desc: `绿色钢管篮球架（实拍 L043/L044），透明篮板、红色篮筐离地 3.05 m；${S.layout ? '每块场地南北两端各一副，篮板面向场内（用户确认排布）' : '每块场地两端各一副'}。`, craft: MATLIB.steelGreen.craft, material: ['steelGreen', 'pc', 'rimRed', 'net'] });
    if (extra.length || nets.length) { const ng = grp(extra.length ? mesh(merge(extra), S.type === 'pingpong' ? M.concrete : M.steelWhite) : null); if (nets.length) { const nm = mesh(merge(nets), M.net, { cast: false }); nm.userData.noAO = true; ng.add(nm); }
      reg(id + '.net', id, S.type === 'pingpong' ? '乒乓球台' : '网柱与球网', ng, { basis, desc: { volleyball: '排球网柱与球网，网高 2.43 m（男）/2.24 m（女），场地 9 × 18 m。', badminton: '羽毛球网柱（1.55 m）与球网（中高 1.524 m）。', tennis: '网球网柱与球网（中高 0.914 m）。', pingpong: '室外混凝土乒乓球台。' }[S.type] || '', craft: '成品器材，地埋套管固定。', material: ['steelWhite', 'net'] }); }
    if (fences.length) reg(id + '.fence', id, S.doors ? `围网与网门（${S.doors.length} 扇）` : '围网', grp(...fences), { basis, desc: S.fenceH ? `浸塑绿色菱形钢丝网 + 钢管立柱。v8 用户确认：靠操场/主楼前平台的南侧与西侧约 ${S.fenceH.s} m 高（约两层楼，加中横杆），北、东两侧 ${S.fenceH.n} m（常规）。${S.noBrace ? 'v9 用户确认：高围网内侧斜撑全部去掉，只留竖向立柱与横杆。' : ''}${S.doors ? `v9 用户确认：${S.doors.map(d => ({ w: '西侧（靠教学楼/主楼前平台）', n: '北侧（通往科技楼方向，方位按几何推断）' }[d.side] || d.side) + ' ' + d.w + ' m 宽网门').join('、')}——钢管门框 + 门楣 + 两扇钢丝网门（模型中一扇半开）。` : ''}` : '3.6 m 高浸塑钢丝围网。', craft: MATLIB.fencemesh.craft, material: ['fencemesh'] });
    for (const [suf, nm, obj, ds] of extraParts) reg(id + suf, id, nm, obj, { basis, desc: ds, craft: MATLIB.marble.craft, material: ['marble'] });
  }
}

/* 体育馆前 / 篮球场 L 西侧灯杆（夜间照明更正：不在主教学楼屋顶） */
function buildFloodPoles() {
  const F = CONFIG.floodPoles, id = 'site.flood';
  registerPart({ id, parent: 'zone.sport', name: `投光灯杆（${F.count} 根，约 ${F.height} m）`, category: '设施', basis: BASIS.PHOTO,
    desc: '照片：一排 5–6 盏投光灯安装在体育馆东侧篮球场一带的灯杆上，照向篮球场与操场方向（更正：并非装在主教学楼屋顶）。灯杆位置沿 L 场地西侧布置，夜间模式自动点亮。第二轮核对（实拍照片 L062 L064）：每杆灯头朝东照向篮球场 L。第三轮（用户确认篮球场改为 2×2 南北向后核对）：灯杆排在 L 西边线外约 1.2 m、排球场 O 东侧之间的空地上，不压场地，灯头朝东下方照向 4 块篮球场。', craft: MATLIB.led.craft });
  const poles = [], heads = [], lens = [];
  const g = new THREE.Group();
  const SB = F.site && SITE_BOX[F.site];
  for (let i = 0; i < F.count; i++) {
    // 沿篮球场 L 西边线外 offset m 等距一排（灯杆在场边，不进入场地）；无 SITE_BOX 时退回地图坐标
    const [x, z] = SB ? [SB.x0 - F.offset, lerp(SB.z0 + 3, SB.z1 - 3, i / (F.count - 1))] : MW(F.mx, lerp(F.my0, F.my1, i / (F.count - 1)));
    const tz = SB ? lerp(SB.z0 + 6, SB.z1 - 6, i / (F.count - 1)) : z + (i < F.count / 2 ? 10 : 25);
    poles.push(cyl(0.16, 0.26, F.height, x, 0, z, 12), RB(x - 0.5, x + 0.5, 0, 0.5, z - 0.5, z + 0.5, 0.05), B(x - 0.08, x + 1.2, F.height - 0.3, F.height - 0.1, z - 0.6, z + 0.6));
    for (const dz of [-0.35, 0.35]) {
      const pos = new THREE.Vector3(x + 0.9, F.height - 0.1, z + dz), target = new THREE.Vector3(SB ? (SB.x0 + SB.x1) / 2 + 2 : x + 40, 0, tz);
      const o = new THREE.Object3D(); o.position.copy(pos); o.lookAt(target); o.updateMatrix();
      const hg = B(-0.32, 0.32, -0.24, 0.24, -0.18, 0.1); hg.applyMatrix4(o.matrix); heads.push(hg);
      const lg = B(-0.28, 0.28, -0.2, 0.2, 0.1, 0.12); lg.applyMatrix4(o.matrix); lens.push(lg);
      const s = glowSprite(); s.position.copy(pos).add(new THREE.Vector3(0.25, -0.1, 0)); s.scale.setScalar(1.7); g.add(s);
    }
    FLOOD.push({ pos: new THREE.Vector3(x + 0.9, F.height, z), target: SB ? new THREE.Vector3((SB.x0 + SB.x1) / 2, 0, tz) : new THREE.Vector3(x + 38, 0, z + 12) });
  }
  g.add(mesh(merge(poles), M.lampPole), mesh(merge(heads), M.lampHousing), mesh(merge(lens), M.ledLens, { cast: false }));
  reg(id + '.poles', id, '灯杆与灯头', g, { desc: `钢灯杆高约 ${F.height} m，每杆 2 盏 LED 投光灯。`, craft: MATLIB.led.craft, material: ['steelPaint', 'led'] });
}


// ===== VENDOR: 19-trees.js =====
/* ============================ 程序化树木（多簇树冠，InstancedMesh）与小品 ============================ */
const GLOW_PTS = [];   // [x,y,z,size]
function addGlow(x, y, z, size) { GLOW_PTS.push([x, y, z, size]); }
function hash3(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
/* —— v6 树木：递归枝干骨架 + 大量小叶簇卡片（alpha 叶片纹理）——
 * 每树种 2–3 个原型（随机种子不同的枝干骨架），叶簇沿枝梢分布：每簇 = 2–3 片交叉面片，贴程序化 CanvasTexture（叶片轮廓 + 明暗，透明镂空）；
 * 顶点色：内部叶簇按到树冠中心的距离调暗（简单 AO）、上部受光略亮，个体随机色相（黄绿—深绿—蓝绿）。法线取自树冠中心向外（体积感光照）。
 * 枝干与叶簇共用一张图集（叶簇区 alpha 镂空 + 树皮区不透明）→ 每原型一个 InstancedMesh、一次 draw call；
 * 远处换成每树种一个简化原型（少量大叶簇 + 主枝），按相机距离分配实例（TREE_LOD）。 */
const TREE_ATLAS = { cells: {} };
function buildTreeAtlas() {
  if (TREE_ATLAS.tex) return TREE_ATLAS;
  const S = 1024, c = cnv(S), x = c.getContext('2d'); x.clearRect(0, 0, S, S);
  const cell = (name, cx, cy, w, h) => { (TREE_ATLAS.cells[name] = TREE_ATLAS.cells[name] || []).push([cx / S, 1 - (cy + h) / S, w / S, h / S]); return [cx, cy, w, h]; };
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  const shape = (a, seed) => 0.78 + 0.13 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2.3);
  // 阔叶叶簇：约 300 片小叶（椭圆，叶尖朝外），轮廓不规则、留空隙；下部/右侧偏暗
  const leafCluster = (cx, cy, w, h, seed, n = 300, len = [12, 20]) => {
    const R = w * 0.46;
    x.strokeStyle = 'rgba(70,58,44,0.9)'; x.lineWidth = 2;
    for (let k = 0; k < 5; k++) { const a = rand() * 6.28; x.beginPath(); x.moveTo(cx + w / 2, cy + h / 2); x.lineTo(cx + w / 2 + Math.cos(a) * R * 0.7, cy + h / 2 + Math.sin(a) * R * 0.7); x.stroke(); }
    for (let i = 0; i < n; i++) {
      const a = rand() * 6.28, r = R * Math.sqrt(rand()) * shape(a, seed); if (rand() < 0.18 && r < R * 0.5) continue;
      const px = cx + w / 2 + Math.cos(a) * r, py = cy + h / 2 + Math.sin(a) * r * 0.92;
      const dark = (py - cy) / h * 0.5 + (px - cx) / w * 0.2 + (1 - r / R) * 0.25;
      x.fillStyle = hsl(80 + rand() * 30, 18 + rand() * 18, 86 - dark * 38 + rr(-8, 8));
      const L = rr(len[0], len[1]); x.save(); x.translate(px, py); x.rotate(a + rr(-0.9, 0.9)); x.beginPath(); x.ellipse(0, 0, L / 2, L * 0.22, 0, 0, 7); x.fill(); x.restore();
    }
  };
  for (let i = 0; i < 4; i++) leafCluster(...cell('broad', (i % 2) * 256, (i >> 1) * 256, 256, 256), i * 1.7);
  // 针叶簇（油松）：若干束针叶自短枝放射，整体扁平
  for (let i = 0; i < 4; i++) {
    const [cx, cy, w, h] = cell('needle', 512 + (i % 2) * 256, (i >> 1) * 256, 256, 256);
    for (let b = 0; b < 26; b++) { const a = rand() * 6.28, r = w * 0.3 * Math.sqrt(rand()) * shape(a, i), bx = cx + w / 2 + Math.cos(a) * r, by = cy + h / 2 + Math.sin(a) * r * 0.7;
      x.strokeStyle = 'rgba(90,70,50,0.9)'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx + w / 2, cy + h / 2); x.lineTo(bx, by); x.stroke();
      for (let k = 0; k < 34; k++) { const an = rand() * 6.28, L = rr(14, 30), dark = (by - cy) / h * 0.5;
        x.strokeStyle = hsl(95 + rand() * 40, 14 + rand() * 14, 80 - dark * 40 + rr(-10, 8)); x.lineWidth = rr(1.2, 2.2);
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(an) * L, by + Math.sin(an) * L * 0.75); x.stroke(); } }
  }
  // 垂柳枝条：自顶部垂下的细长枝，两侧窄叶
  for (let i = 0; i < 2; i++) {
    const [cx, cy, w, h] = cell('willow', i * 256, 512, 256, 512);
    for (let s = 0; s < 22; s++) { let px = cx + w * rr(0.2, 0.8), py = cy + 6; const bend = rr(-0.5, 0.5), Lh = h * rr(0.6, 0.97);
      x.strokeStyle = 'rgba(120,110,70,0.9)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, py);
      const pts = []; for (let k = 0; k < 24; k++) { px += bend * (k / 24) * 2 + rr(-0.6, 0.6); py += Lh / 24; px = Math.min(cx + w - 8, Math.max(cx + 8, px)); pts.push([px, py]); x.lineTo(px, py); } x.stroke();
      for (const [lx, ly] of pts) for (const sd of [-1, 1]) { if (rand() < 0.2) continue; x.fillStyle = hsl(70 + rand() * 25, 25 + rand() * 15, 82 - (ly - cy) / h * 18 + rr(-8, 8));
        x.save(); x.translate(lx, ly); x.rotate(sd * rr(0.35, 0.8)); x.beginPath(); x.ellipse(0, 7, 2.2, 9, 0, 0, 7); x.fill(); x.restore(); } }
  }
  // 花簇（海棠/桃/丁香）：密集小花（五瓣）+ 少量深色叶
  for (let i = 0; i < 2; i++) {
    const [cx, cy, w, h] = cell('flower', 512, 512 + i * 256, 256, 256), R = w * 0.45;
    for (let k = 0; k < 90; k++) { const a = rand() * 6.28, r = R * Math.sqrt(rand()) * shape(a, i + 3); x.fillStyle = hsl(95, 22, 38 + rr(-6, 6));
      x.save(); x.translate(cx + w / 2 + Math.cos(a) * r, cy + h / 2 + Math.sin(a) * r); x.rotate(rand() * 6.28); x.beginPath(); x.ellipse(0, 0, 8, 3.5, 0, 0, 7); x.fill(); x.restore(); }
    for (let k = 0; k < 260; k++) { const a = rand() * 6.28, r = R * Math.sqrt(rand()) * shape(a, i + 3), px = cx + w / 2 + Math.cos(a) * r, py = cy + h / 2 + Math.sin(a) * r, l = 96 - (py - cy) / h * 22 + rr(-5, 3);
      x.fillStyle = hsl(340, 10, l); for (let p = 0; p < 5; p++) { const pa = p * 1.2566; x.beginPath(); x.arc(px + Math.cos(pa) * 2.6, py + Math.sin(pa) * 2.6, 2.4, 0, 7); x.fill(); }
      x.fillStyle = 'hsl(48,70%,62%)'; x.beginPath(); x.arc(px, py, 1.1, 0, 7); x.fill(); }
  }
  // 树皮（不透明）：浅灰褐底 + 竖向裂纹
  // v7 悬铃木树皮（斑驳灰白—绿褐—黄褐片状剥落），占原树皮区下部 192 px
  { const [cx, cy, w, h] = cell('barkPlane', 768, 832, 256, 192); x.fillStyle = '#cfc9b4'; x.fillRect(cx, cy, w, h);
    const pal = ['#e4e1d2', '#a9a383', '#8f9a74', '#c2b48a', '#d9d6c8', '#9c8f6c'];
    for (let k = 0; k < 140; k++) { x.fillStyle = pal[(rand() * pal.length) | 0]; x.globalAlpha = rr(0.55, 0.95); x.beginPath();
      const px = cx + rand() * w, py = cy + rand() * h, rx = rr(6, 26), ry = rr(8, 30); x.moveTo(px + rx, py);
      for (let a = 0.6; a < 6.3; a += 0.6) x.lineTo(px + Math.cos(a) * rx * rr(0.7, 1.2), py + Math.sin(a) * ry * rr(0.7, 1.2)); x.closePath(); x.fill(); }
    x.globalAlpha = 1; }
  { const [cx, cy, w, h] = cell('bark', 768, 512, 256, 320); x.fillStyle = '#8f877b'; x.fillRect(cx, cy, w, h);
    for (let k = 0; k < 900; k++) { const v = 108 + rand() * 58 | 0; x.fillStyle = `rgba(${v},${v - 6},${v - 14},0.5)`; x.fillRect(cx + rand() * w, cy + rand() * h, rr(2, 6), rr(6, 30)); }
    x.strokeStyle = 'rgba(48,40,34,0.8)'; for (let k = 0; k < 34; k++) { let px = cx + rand() * w, py = cy; x.lineWidth = rr(1, 3.5); x.beginPath(); x.moveTo(px, py); while (py < cy + h) { py += rr(10, 26); px += rr(-5, 5); x.lineTo(Math.min(cx + w, Math.max(cx, px)), py); } x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO;
  TREE_ATLAS.tex = t;
  TREE_ATLAS.mat = mat('tree', { map: t, alphaTest: 0.42, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
  TREE_ATLAS.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.42, side: THREE.DoubleSide });
  // 远处 mip 层 alpha 被平均而叶簇“变稀”：按 mip 级别放大 alpha（保持远处树冠覆盖度）
  const mipAlpha = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
      { vec2 dxm = dFdx(vMapUv * 1024.0), dym = dFdy(vMapUv * 1024.0); float mipL = max(0.0, 0.5 * log2(max(dot(dxm, dxm), dot(dym, dym))));
        diffuseColor.a *= 1.0 + mipL * 0.32; }
      #endif
      #include <alphatest_fragment>`); }; m.customProgramCacheKey = () => 'treeMipAlpha'; };
  mipAlpha(TREE_ATLAS.mat); mipAlpha(TREE_ATLAS.depth);
  return TREE_ATLAS;
}
/* 几何构建器：直接写数组（避免成千上万个小 BufferGeometry） */
class TreeGB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get nv() { return this.p.length / 3; }
  // 锥形枝段 a→b（开口圆台），树皮区 UV；white：离地该高度以下刷白
  seg(a, b, r0, r1, k, bark, white = 0, cellName = 'bark') {
    const d = new THREE.Vector3().subVectors(b, a), L = d.length(); d.normalize();
    const u = Math.abs(d.y) < 0.95 ? new THREE.Vector3(0, 1, 0).cross(d).normalize() : new THREE.Vector3(1, 0, 0).cross(d).normalize(), w = new THREE.Vector3().crossVectors(d, u);
    const [U0, V0, UW, VH] = TREE_ATLAS.cells[cellName][0], base = this.nv, vr = Math.min(1, L / 3.5) * VH;
    for (let j = 0; j < 2; j++) { const P = j ? b : a, r = j ? r1 : r0;
      for (let q = 0; q <= k; q++) { const t = q / k * Math.PI * 2, cx = Math.cos(t), sx = Math.sin(t), nx = u.x * cx + w.x * sx, ny = u.y * cx + w.y * sx, nz = u.z * cx + w.z * sx;
        const y = P.y + ny * r; this.p.push(P.x + nx * r, y, P.z + nz * r); this.n.push(nx, ny, nz); this.uv.push(U0 + 0.02 + q / k * UW * 0.96, V0 + 0.01 + j * vr);
        const col = y < white ? [1.28, 1.26, 1.2] : bark; const h = 0.9 + 0.2 * hash3(P.x * 3 + q, y, P.z); this.c.push(col[0] * h, col[1] * h, col[2] * h); } }
    for (let q = 0; q < k; q++) { const a0 = base + q, a1 = a0 + 1, b0 = base + k + 1 + q, b1 = b0 + 1; this.i.push(a0, b0, a1, a1, b0, b1); }
  }
  // 叶簇卡片：中心 c、边长 s、nq 片交叉面片；cellName 图集区；col 顶点色；C/R 树冠中心与半径（法线 + AO）
  card(c, s, nq, cellName, col, C, R, { flat = 0, hang = 0, aspect = 1 } = {}) {
    const cells = TREE_ATLAS.cells[cellName], [U0, V0, UW, VH] = cells[(rand() * cells.length) | 0];
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.6, 0.6), rand() * 6.28, rr(-0.6, 0.6)));
    const dc = Math.min(1.25, new THREE.Vector3().subVectors(c, C).length() / R), ao = Math.max(0.55, Math.min(1.18, 0.58 + 0.5 * dc + 0.18 * (c.y - C.y) / R)) * rr(0.88, 1.1);
    for (let k = 0; k < nq; k++) {
      let q;
      if (hang) q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-0.15, 0.15), k * Math.PI / nq + rand() * 0.6, 0));
      else if (flat && k === 0) q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + rr(-0.25, 0.25), rand() * 6.28, rr(-0.2, 0.2), 'YXZ'));
      else q = q0.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(k * 1.05, k * 2.1, 0)));
      const hw = s / 2, hh = s * aspect / 2, base = this.nv;
      const corners = [[-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1]];
      for (const [lx, ly, uu, vv] of corners) {
        const v = new THREE.Vector3(lx, hang ? ly - hh : ly, 0).applyQuaternion(q).add(c);
        const nn = new THREE.Vector3().subVectors(v, C).normalize().multiplyScalar(0.75); nn.y += 0.45; nn.normalize();
        this.p.push(v.x, v.y, v.z); this.n.push(nn.x, nn.y, nn.z); this.uv.push(U0 + (0.01 + uu * 0.98) * UW, V0 + (0.01 + vv * 0.98) * VH);
        const sh = ao * (1 + 0.08 * (vv - 0.5)); this.c.push(col.r * sh, col.g * sh, col.b * sh);
      }
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
/* 递归分枝：返回 {segs:[{a,b,r0,r1,lvl}], tips:[{p,d,lvl,t}]}；sp.levels[lvl] = {n 子枝数, ang 张角, len 长度比, rad 半径比, start 着生起点, trop 向上(+)/下垂(−)趋性, wob 弯曲, segs 分段} */
function growSkeleton(sp) {
  const V = THREE.Vector3, up = new V(0, 1, 0), segs = [], tips = [];
  const branch = (p, d, len, r, lvl) => {
    const S = sp.levels[lvl] || {}, ns = S.segs || 2, pts = [p.clone()]; let dir = d.clone(), cur = p.clone();
    for (let i = 0; i < ns; i++) { dir.add(new V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(S.wob || 0.12)).add(up.clone().multiplyScalar(S.trop || 0)).normalize(); cur = cur.clone().add(dir.clone().multiplyScalar(len / ns)); pts.push(cur); }
    const rEnd = r * (S.taper ?? 0.55);
    for (let i = 0; i < ns; i++) segs.push({ a: pts[i], b: pts[i + 1], r0: r + (rEnd - r) * i / ns, r1: r + (rEnd - r) * (i + 1) / ns, lvl });
    const at = t => { const f = t * ns, i = Math.min(ns - 1, Math.floor(f)); return [pts[i].clone().lerp(pts[i + 1], f - i), new V().subVectors(pts[i + 1], pts[i]).normalize(), r + (rEnd - r) * t]; };
    for (const t of (S.leafAt || [])) { const [q, dd] = at(t); tips.push({ p: q, d: dd, lvl, t }); }
    if (lvl >= sp.levels.length - 1) { tips.push({ p: cur.clone(), d: dir.clone(), lvl, t: 1 }); return; }
    const C = sp.levels[lvl + 1], n = Array.isArray(C.n) ? Math.round(rr(C.n[0], C.n[1])) : C.n, az0 = rand() * 6.28;
    for (let k = 0; k < n; k++) {
      const t = (C.start ?? 0.4) + (1 - (C.start ?? 0.4)) * (n === 1 ? 1 : (k + rr(0.1, 0.9)) / n), [q, pd, rr0] = at(Math.min(0.999, t));
      const side = new V().crossVectors(pd, Math.abs(pd.y) < 0.9 ? up : new V(1, 0, 0)).normalize().applyAxisAngle(pd, az0 + k * 2.39996 + rr(-0.3, 0.3));
      const ang = (Array.isArray(C.ang) ? rr(C.ang[0], C.ang[1]) : C.ang) * Math.PI / 180;
      const cd = pd.clone().multiplyScalar(Math.cos(ang)).add(side.multiplyScalar(Math.sin(ang))).normalize();
      const lf = C.lenProfile ? C.lenProfile(t) : 1;
      branch(q, cd, len * C.len * lf * rr(0.8, 1.15), Math.max(0.012, rr0 * C.rad), lvl + 1);
    }
  };
  branch(new THREE.Vector3(rr(-0.05, 0.05), 0, rr(-0.05, 0.05)), new THREE.Vector3(rr(-1, 1) * (sp.lean || 0.04), 1, rr(-1, 1) * (sp.lean || 0.04)).normalize(), sp.h * rr(0.92, 1.08), sp.r, 0);
  return { segs, tips };
}
/* 树种参数与叶色（低饱和度） */
const TREE_SPECIES = {
  poplar: { name: '杨树', protos: 3, h: 14, r: 0.27, white: 1.25, bark: [0.6, 0.6, 0.55], lean: 0.02,
    levels: [{ segs: 3, wob: 0.03, taper: 0.45, leafAt: [0.85, 0.95] },
             { n: [15, 19], start: 0.5, ang: [26, 38], len: 0.42, rad: 0.32, trop: 0.05, wob: 0.14, segs: 2, lenProfile: t => 0.8 - 1.1 * (t - 0.5), leafAt: [0.55] },
             { n: [2, 3], start: 0.35, ang: [28, 45], len: 0.5, rad: 0.5, trop: 0.06, wob: 0.2, segs: 1, leafAt: [0.5] }], leaf: { cell: 'broad', s: [1.0, 1.35], nq: 3, cols: [0x8aa25c, 0x7c9a56, 0x93a465] } },
  broad: { name: '槐/榆', protos: 3, h: 3.1, r: 0.3, white: 1.2, bark: [0.6, 0.56, 0.5],
    levels: [{ segs: 2, wob: 0.06, taper: 0.8 },
             { n: [3, 4], start: 0.97, ang: [32, 52], len: 1.25, rad: 0.62, trop: 0.02, wob: 0.14, segs: 3 },
             { n: [3, 4], start: 0.35, ang: [28, 48], len: 0.62, rad: 0.55, trop: 0.05, wob: 0.18, segs: 2, leafAt: [0.6] },
             { n: [3, 4], start: 0.4, ang: [30, 50], len: 0.55, rad: 0.5, trop: 0.03, wob: 0.25, segs: 1, leafAt: [0.3, 0.65] }],
    leaf: { cell: 'broad', s: [1.2, 1.6], nq: 3, cols: [0x7a9a50, 0x6d8f4c, 0x86995a] } },
  willow: { name: '垂柳', protos: 2, h: 2.8, r: 0.28, white: 1.1, bark: [0.55, 0.52, 0.46], lean: 0.18,
    levels: [{ segs: 2, wob: 0.1, taper: 0.8 },
             { n: [4, 5], start: 0.95, ang: [30, 50], len: 1.2, rad: 0.6, trop: 0.03, wob: 0.15, segs: 2 },
             { n: [3, 4], start: 0.3, ang: [25, 45], len: 0.6, rad: 0.5, trop: -0.02, wob: 0.2, segs: 2, leafAt: [0.35, 0.7] }],
    hang: true, leaf: { cell: 'willow', s: [1.0, 1.3], aspect: 2.6, nq: 2, cols: [0x9aab5e, 0x8fa457, 0xa3b066] } },
  pine: { name: '油松', protos: 3, h: 7.5, r: 0.24, white: 0.9, bark: [0.66, 0.42, 0.32], lean: 0.08,
    levels: [{ segs: 4, wob: 0.07, taper: 0.3, leafAt: [0.97] },
             { n: [11, 14], start: 0.3, ang: [70, 95], len: 0.4, rad: 0.3, trop: 0.07, wob: 0.12, segs: 2, lenProfile: t => 1.15 - 0.85 * t, leafAt: [0.45, 0.75] },
             { n: [2, 3], start: 0.35, ang: [35, 60], len: 0.42, rad: 0.5, trop: 0.1, wob: 0.15, segs: 1 }],
    flat: 1, leaf: { cell: 'needle', s: [1.2, 1.6], nq: 3, cols: [0x48664c, 0x415f47, 0x506c52] } },
  blossom: { name: '海棠/桃', protos: 3, h: 1.3, r: 0.13, white: 1.0, bark: [0.5, 0.42, 0.38],
    levels: [{ segs: 1, wob: 0.05, taper: 0.8 },
             { n: [4, 5], start: 0.95, ang: [22, 40], len: 1.7, rad: 0.6, trop: 0.04, wob: 0.14, segs: 2, leafAt: [0.7] },
             { n: [2, 3], start: 0.4, ang: [25, 45], len: 0.55, rad: 0.55, trop: 0.05, wob: 0.2, segs: 1, leafAt: [0.5] }],
    leaf: { cell: 'flower', s: [0.85, 1.1], nq: 3, cols: [0xf6c4d2, 0xfbeef2, 0xf0b4c6], green: 0.22 } },
  // v13 北美海棠（实拍照片 L065：国际部红砖楼旁，满树玫红色花）：比普通海棠更高、更直立，花色深玫红
  crab: { name: '北美海棠', protos: 2, h: 1.5, r: 0.13, white: 0, bark: [0.45, 0.36, 0.33],
    levels: [{ segs: 1, wob: 0.05, taper: 0.8 },
             { n: [6, 7], start: 0.95, ang: [14, 32], len: 2.4, rad: 0.6, trop: 0.05, wob: 0.12, segs: 2, leafAt: [0.4, 0.6, 0.8] },
             { n: [3, 4], start: 0.25, ang: [20, 40], len: 0.5, rad: 0.55, trop: 0.05, wob: 0.2, segs: 1, leafAt: [0.5, 0.9] }],
    leaf: { cell: 'flower', s: [1.15, 1.5], nq: 3, cols: [0xf0558a, 0xe6457c, 0xf76e9e, 0xdb3a70], green: 0.05 } },
  maple: { name: '枫树（秋色）', protos: 2, h: 2.2, r: 0.17, white: 1.0, bark: [0.55, 0.5, 0.46],
    levels: [{ segs: 1, wob: 0.05, taper: 0.8 },
             { n: [3, 4], start: 0.95, ang: [30, 48], len: 1.3, rad: 0.6, trop: 0.03, wob: 0.14, segs: 2, leafAt: [0.6] },
             { n: [3, 3], start: 0.4, ang: [28, 45], len: 0.55, rad: 0.55, trop: 0.04, wob: 0.2, segs: 1, leafAt: [0.5] }],
    leaf: { cell: 'broad', s: [0.95, 1.25], nq: 3, cols: [0xc0582a, 0xcf7a33, 0xb04424, 0xd89a3c] } },
  birch: { name: '银杏（秋色）', protos: 2, h: 10.5, r: 0.2, white: 0, bark: [0.62, 0.58, 0.52],
    levels: [{ segs: 3, wob: 0.03, taper: 0.25, leafAt: [0.95] },
             { n: [11, 14], start: 0.28, ang: [45, 60], len: 0.27, rad: 0.3, trop: 0.05, wob: 0.12, segs: 2, lenProfile: t => 1.2 - 0.9 * t, leafAt: [0.5] },
             { n: [2, 2], start: 0.4, ang: [30, 45], len: 0.45, rad: 0.5, trop: 0.05, wob: 0.15, segs: 1 }],
    leaf: { cell: 'broad', s: [0.9, 1.2], nq: 3, cols: [0xd2b64a, 0xc9ae45, 0xdcc35a] } },
  // v7 悬铃木（梧桐，用户确认）：通直主干约 3 m 分枝，4–5 根主枝斜展成宽大伞形树冠；斑驳灰白-绿褐树皮；宽大掌状叶（大叶簇卡片）
  plane: { name: '悬铃木（梧桐）', protos: 3, h: 3.1, r: 0.34, white: 0, bark: [0.9, 0.9, 0.84], barkCell: 'barkPlane', lean: 0.03,   // v8：树高约 14–18 m、冠幅 10–12 m、主干粗、分枝点约 3 m
    levels: [{ segs: 2, wob: 0.03, taper: 0.82 },
             { n: [4, 5], start: 0.97, ang: [22, 38], len: 3.1, rad: 0.6, trop: 0.05, wob: 0.09, segs: 4 },
             { n: [4, 5], start: 0.3, ang: [26, 46], len: 0.42, rad: 0.5, trop: 0.03, wob: 0.16, segs: 2, leafAt: [0.6] },
             { n: [3, 4], start: 0.35, ang: [30, 55], len: 0.6, rad: 0.5, trop: 0.0, wob: 0.22, segs: 1, leafAt: [0.3, 0.7] }],
    leaf: { cell: 'broad', s: [1.9, 2.5], nq: 3, cols: [0x5f8c3c, 0x6b9845, 0x56813a, 0x74a04c] } },
  // v7 连翘（用户确认“可能是连翘”）：树池内低矮拱垂灌丛，满枝黄色小花（花簇卡片 + 黄色顶点色）
  forsythia: { name: '连翘（花灌木）', protos: 2, h: 0.12, r: 0.03, white: 0, bark: [0.55, 0.48, 0.36],
    levels: [{ segs: 1, wob: 0.05, taper: 0.9 },
             { n: [6, 8], start: 0.9, ang: [25, 60], len: 5.5, rad: 0.6, trop: -0.02, wob: 0.25, segs: 2, leafAt: [0.45, 0.8] }],
    leaf: { cell: 'flower', s: [0.32, 0.45], nq: 2, cols: [0xffd21a, 0xf8c400, 0xffe23c], green: 0.12 } },
  lilac: { name: '丁香', protos: 1, h: 0.4, r: 0.06, white: 0, bark: [0.5, 0.45, 0.4],
    levels: [{ segs: 1, wob: 0.05, taper: 0.9 },
             { n: [5, 6], start: 0.9, ang: [15, 35], len: 4.5, rad: 0.7, trop: 0.03, wob: 0.15, segs: 2, leafAt: [0.5, 0.75] },
             { n: [2, 2], start: 0.5, ang: [25, 40], len: 0.35, rad: 0.6, trop: 0.05, wob: 0.2, segs: 1 }],
    leaf: { cell: 'flower', s: [0.75, 0.95], nq: 3, cols: [0xb59ad0, 0xa58cc4, 0xc4aedb], green: 0.35 } },
};
/* 原型几何：lod 0 = 近景（全部叶簇 + 全部枝干），1 = 远景（每 2 簇取 1、放大 1.6 倍、2 片面片；仅主干 + 一级枝） */
function treeProtoGeo(key, seed, lod) {
  const sp = TREE_SPECIES[key], save = _seed; _seed = 7919 * (seed + 1) + key.length * 131;
  const { segs, tips } = growSkeleton(sp);
  const gb = new TreeGB(), pts = tips.map(t => t.p), C = new THREE.Vector3(), lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (const p of pts) { C.add(p); lo.min(p); hi.max(p); } C.multiplyScalar(1 / Math.max(1, pts.length));
  const R = Math.max(1, hi.clone().sub(lo).length() / 2);
  const radial = [7, 5, 4, 3];
  for (const s of segs) { if (lod && s.lvl > 1) continue; const k = lod ? Math.max(3, radial[s.lvl] - 2) : radial[Math.min(3, s.lvl)]; if (!lod && s.lvl >= 3 && s.r1 < 0.015) continue; gb.seg(s.a, s.b, s.lvl === 0 && s.a.y < 0.01 ? s.r0 * 1.25 : s.r0, s.r1, k, sp.bark, s.lvl === 0 ? sp.white : 0, sp.barkCell || 'bark'); }
  const L = sp.leaf, cols = L.cols.map(c => new THREE.Color(c)), green = [new THREE.Color(0x6e8a4c), new THREE.Color(0x5f7d45)];
  tips.forEach((t, i) => {
    if (lod && i % 2) return;
    const isG = L.green && rand() < L.green, col = (isG ? green[i % 2] : cols[i % cols.length]).clone().offsetHSL(rr(-0.015, 0.015), rr(-0.04, 0.03), rr(-0.04, 0.04));
    const s = rr(L.s[0], L.s[1]) * (lod ? 1.6 : 1);
    const p = t.p.clone().add(new THREE.Vector3(rr(-0.25, 0.25), rr(-0.15, 0.25), rr(-0.25, 0.25)));
    gb.card(p, s, lod ? 2 : L.nq, isG ? 'broad' : L.cell, col, C, R, { flat: sp.flat, hang: sp.hang, aspect: L.aspect || 1 });
  });
  _seed = save;
  const g = gb.geo(); g.userData = { tris: gb.i.length / 3, C, R };
  return g;
}
/* 实例 LOD：每树种的近景原型（多个）与远景原型（1 个）按相机距离分配 */
const TREE_LOD = { items: [], groups: [], last: new THREE.Vector3(1e9, 0, 0), near: 95 };
function updateTreeLOD(force) {
  if (!TREE_LOD.items.length) return;
  const cp = camera.position, D = QUALITY.level === 'high' ? 150 : TREE_LOD.near;
  if (!force && cp.distanceToSquared(TREE_LOD.last) < 9 && TREE_LOD.lastD === D) return;
  TREE_LOD.last.copy(cp); TREE_LOD.lastD = D;
  for (const G of TREE_LOD.groups) for (const m of [...G.near, G.far]) m.userData.n = 0;
  let changed = false;
  for (const it of TREE_LOD.items) {
    const nearNow = Math.hypot(it.x - cp.x, it.z - cp.z, cp.y * 0.35) < D;
    if (nearNow !== it.near) { it.near = nearNow; changed = true; }
    const G = TREE_LOD.groups[it.g], m = nearNow ? G.near[it.p] : G.far, k = m.userData.n++;
    m.setMatrixAt(k, it.m); m.setColorAt(k, it.c);
  }
  for (const G of TREE_LOD.groups) for (const m of [...G.near, G.far]) { m.count = m.userData.n; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; if (m.count) m.computeBoundingSphere(); }
  if (changed || force) markShadowDirty();
}

function mergeVC(list) { return mergeGeometries(list.map(g => { if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.attributes.normal) g.computeVertexNormals(); return g; }), false); }
/* 叶簇着色：按叶团局部坐标（+ 实例位置偏移）3D 噪声生成两级斑点，打破平滑表面；只改漫反射与粗糙度，不增 draw call */
function foliageMat(m, scale = 2.6, amt = 0.38) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFolP;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vFolP = position;
      #ifdef USE_INSTANCING
        vFolP += instanceMatrix[3].xyz * 0.37;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vFolP;
      float hF(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float nF(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hF(i), hF(i + vec3(1, 0, 0)), f.x), mix(hF(i + vec3(0, 1, 0)), hF(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(hF(i + vec3(0, 0, 1)), hF(i + vec3(1, 0, 1)), f.x), mix(hF(i + vec3(0, 1, 1)), hF(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float a = nF(vFolP * ${scale.toFixed(2)}), b = nF(vFolP * ${(scale * 2.7).toFixed(2)} + 11.0);
        float leaf = smoothstep(0.25, 0.75, a * 0.6 + b * 0.4);
        diffuseColor.rgb *= mix(1.0 - ${amt.toFixed(2)}, 1.0 + ${(amt * 0.45).toFixed(2)}, leaf);
        diffuseColor.rgb += vec3(0.02, 0.035, 0.0) * step(0.82, b); }`);
  };
  m.customProgramCacheKey = () => 'foliage' + scale + amt;
  return m;
}

function buildTrees() {
  buildTreeAtlas();
  const BND = offsetPoly(cleanPoly(WP('boundary')), -1.8);
  const fps = FOOTPRINTS.map(f => offsetPoly(f.poly, f.pad + 0.5));
  // v6（用户更正：球场与相邻建筑之间没有树、长椅、垃圾桶）：球场（J K L M N O）边 6 m 内不种树、不放长椅/垃圾桶
  const sites = SITE_RECTS.map(r => offsetPoly(r.P, 6));
  COURT_CLEAR.length = 0; COURT_CLEAR.push(...sites);
  // 球场与相邻建筑之间的带（球场外 16 m 内且距建筑 10 m 内）同样清空
  const court16 = SITE_RECTS.map(r => offsetPoly(r.P, 16)), bld10 = FOOTPRINTS.map(f => offsetPoly(f.poly, 10));
  COURT_BETWEEN.length = 0; COURT_BETWEEN.push((x, z) => court16.some(P => pointInPoly(x, z, P)) && bld10.some(P => pointInPoly(x, z, P)));
  const trackO = offsetPoly(TRACK_OUTLINE, 3.5);
  const gardens = GARDEN_POLYS.map(p => p);
  const placed = [];
  const free = (x, z, rClear = 3.2, allowGarden = false) => {
    if (!pointInPoly(x, z, BND)) return false;
    if (CONFIG.noPlantSouth && z > CONFIG.noPlantSouth.zMin) return false;   // v9 用户确认：操场南面（南直道以南、看台前后、南围墙内侧）不种任何植物
    if (pointInPoly(x, z, trackO)) return false;
    for (const p of fps) if (pointInPoly(x, z, p)) return false;
    for (const p of sites) if (pointInPoly(x, z, p)) return false;
    if (COURT_BETWEEN[0](x, z)) return false;
    if (!allowGarden) for (const p of gardens) if (pointInPoly(x, z, p)) return false;
    for (const p of noFill) if (pointInPoly(x, z, p)) return false;
    for (const pl of PATHS) if (distToPolyline(x, z, pl) < CONFIG.pathWidth / 2 + 1.0) return false;
    for (const q of PLAZAS) { if (q.poly && pointInPoly(x, z, q.poly)) return false; if (q.c && Math.hypot(x - q.c[0], z - q.c[1]) < q.r) return false; if (q.seg && distToSeg(x, z, q.seg[0], q.seg[1]) < q.w / 2) return false; }
    for (const q of NO_TREE) if (Math.hypot(x - q.c[0], z - q.c[1]) < q.r) return false;
    for (const p of placed) if (Math.hypot(x - p[0], z - p[1]) < rClear) return false;
    return true;
  };
  const list = { poplar: [], broad: [], pine: [], blossom: [], crab: [], maple: [], birch: [], lilac: [], willow: [], plane: [], forsythia: [] };
  const noFill = NO_FILL.map(p => p);
  const add = (type, x, z, s = 1) => { placed.push([x, z]); list[type].push([x, z, s]); };
  // 1 道路行道树（杨树为主）
  const pits = [];
  for (const pl of PATHS) for (const sd of [-1, 1]) {
    const op = offsetPolyline(pl, sd * (CONFIG.pathWidth / 2 + 1.6));
    for (const p of samplePolyline(op, 8)) { if (free(p.x, p.z, 6)) { add(rand() < 0.75 ? 'poplar' : 'broad', p.x, p.z, rr(0.85, 1.1)); pits.push(TRS(p.x, 0, p.z, Math.atan2(p.dx, p.dz))); } }
  }
  // 2 松树组团（雷锋像、园林）
  for (const s of PINE_SPOTS) for (let i = 0; i < s.n; i++) { const a = i / s.n * Math.PI * 2 + rr(-0.3, 0.3), r = s.r * rr(0.75, 1.05), x = s.c[0] + Math.cos(a) * r, z = s.c[1] + Math.sin(a) * r; if (free(x, z, 2.6, true)) add('pine', x, z, rr(0.8, 1.15)); }
  // 3 草坪内散植（阔叶 / 海棠 / 松）
  const bb = polyBBox(BND);
  for (let x = bb.x0; x < bb.x1; x += 8.5) for (let z = bb.z0; z < bb.z1; z += 8.5) {
    const px = x + rr(-3, 3), pz = z + rr(-3, 3); if (rand() < 0.38) continue;
    if (!free(px, pz, 6.5)) continue;
    const k = rand(); add(k < 0.34 ? 'broad' : k < 0.54 ? 'blossom' : k < 0.70 ? 'poplar' : 'pine', px, pz, rr(0.8, 1.15));
  }
  // 4 园林内海棠
  for (const g of GARDEN_POLYS) { const b = polyBBox(g); for (let i = 0; i < 10; i++) { const x = rr(b.x0, b.x1), z = rr(b.z0, b.z1); if (pointInPoly(x, z, g) && free(x, z, 4, true) && !FOOTPRINTS.some(f => pointInPoly(x, z, f.poly))) add('blossom', x, z, rr(0.8, 1.0)); } }
  // 4b 明心亭园林显式点位
  for (const [type, x, z, s] of GARDEN_TREES) { list[type].push([x, z, s]); placed.push([x, z]); }
  // 4c v7 主楼前平台梧桐树池（悬铃木 + 树下连翘；y = 平台面高程）
  for (const [type, x, z, s, y] of FRONT_TREES) { list[type].push([x, z, s, y]); if (type === 'plane') placed.push([x, z]); }
  // 4d v13 照片实证点位（lnsylight 逐图点位 → 世界坐标，仿射拟合残差 < 0.3 m；点位是原站地图点，不是测量机位，故株数/精确位置为推定）。
  //    本段不调用 rand()，其余随机摆放保持不变。
  let evidAdded = 0;
  {
    const near = (c, r, types) => { const o = []; for (const t of types) list[t].forEach((e, i) => { const d = Math.hypot(e[0] - c[0], e[1] - c[1]); if (d < r) o.push({ t, e, d }); }); return o.sort((a, b) => a.d - b.d); };
    const retag = (q, to) => { const a = list[q.t], i = a.indexOf(q.e); if (i >= 0) { a.splice(i, 1); list[to].push(q.e); } };
    const ring = (c, r0, n, a0 = 0) => [...Array(n)].map((_, i) => { const a = a0 + i / n * Math.PI * 2, r = r0 * (0.85 + 0.3 * hash3(c[0] + i, 3, c[1])); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0.85 + 0.25 * hash3(c[0], i, c[1])]; });
    const E = CONFIG.treeEvidence;
    // 北美海棠：点位周边的散植树改为北美海棠，不足 min 株时在空地补栽
    for (const s of E.crab) { const qs = near(s.c, s.r, ['blossom', 'broad', 'poplar']).slice(0, s.max); qs.forEach(q => retag(q, 'crab'));
      let n = qs.length; for (const [x, z, sc] of ring(s.c, s.r * 0.55, 8, 0.4)) { if (n >= s.min) break; if (free(x, z, 3.5)) { add('crab', x, z, sc); n++; evidAdded++; } } }
    // 桃花：点位 7 m 内没有花树时，先在空地补 1–2 株，补不了再把最近的散植阔叶树改为花树
    for (const c of E.peach) { if (near(c, 7, ['blossom']).length) continue; let n = 0;
      for (const [x, z, sc] of ring(c, 4.5, 6, 1.1)) { if (n >= 2) break; if (free(x, z, 3.2, true)) { add('blossom', x, z, sc); n++; evidAdded++; } }
      if (!n) { const q = near(c, 11, ['broad', 'poplar'])[0]; if (q) retag(q, 'blossom'); } }
    // 松柏：雕像背后/周围（L076 车向忱像身后深绿松柏；L069 青春时代身后覆雪松枝）
    for (const s of E.pine) { let n = near(s.c, s.r + 2, ['pine']).length;
      for (const [x, z, sc] of [...ring(s.c, s.r, s.n + 2, s.a0), ...ring(s.c, s.r + 3, s.n + 3, s.a0 + 0.5), ...ring(s.c, s.r + 6, s.n + 4, s.a0 + 0.2)]) { if (n >= s.n) break; if (s.side && (x - s.c[0]) * s.side[0] + (z - s.c[1]) * s.side[1] < 0) continue; if (free(x, z, 2.6, true)) { add('pine', x, z, sc); n++; evidAdded++; } } }
  }
  console.info('树木实证点位：补栽 ' + evidAdded + ' 株；北美海棠 ' + list.crab.length + '，花树 ' + list.blossom.length + '，松 ' + list.pine.length);
  // 5 校外行道树
  const street = [];
  const bndO = offsetPoly(cleanPoly(WP('boundary')), 1);
  for (const [x, z] of STREET_TREES) if (!pointInPoly(x, z, bndO) && !GATE_CLEAR.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) street.push([x, z, rr(0.9, 1.1)]);
  list.broad.push(...street);

  const g = new THREE.Group(), cntAll = {}, sub = [];
  TREE_LOD.items.length = 0; TREE_LOD.groups.length = 0;
  let triNear = 0, triFar = 0, protoN = 0;
  const tints = [[1.0, 1.0, 0.86], [0.92, 0.97, 0.9], [0.86, 0.95, 0.98], [0.95, 0.93, 0.85], [0.9, 0.9, 0.92]];
  const mkIM = (geo, cap) => { const m = new THREE.InstancedMesh(geo, TREE_ATLAS.mat, cap); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = TREE_ATLAS.depth;
    for (let i = 0; i < cap; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); m.count = 0; m.userData.n = 0; return m; };
  const _svInst = _seed;
  for (const [type, arr] of Object.entries(list)) {
    if (!arr.length) continue;
    const sp = TREE_SPECIES[type], np = Math.min(sp.protos, arr.length), gi = TREE_LOD.groups.length;
    const nearG = [...Array(np)].map((_, i) => treeProtoGeo(type, i, 0)), farG = treeProtoGeo(type, 0, 1);
    const pick = arr.map(([x, , z], i) => (i + Math.floor(hash3(x, 1, z) * np)) % np), counts = Array(np).fill(0); pick.forEach(p => counts[p]++);
    const G = { near: nearG.map((geo, i) => mkIM(geo, Math.max(1, counts[i]))), far: mkIM(farG, arr.length) };
    TREE_LOD.groups.push(G);
    const grpT = new THREE.Group(); G.near.forEach(m => grpT.add(m)); grpT.add(G.far);
    arr.forEach(([x, z, s, y0], i) => { const ry = rr(0, 6.28), sx = s * rr(0.86, 1.14), sy = s * rr(0.9, 1.1), t = tints[(rand() * tints.length) | 0], b = rr(0.86, 1.08);
      const c = type === 'forsythia' ? new THREE.Color(1.35 * b, 1.28 * b, 1.1 * b) : /^(blossom|crab|maple|birch|lilac|plane)$/.test(type) ? new THREE.Color(b, b, b) : new THREE.Color(t[0] * b, t[1] * b, t[2] * b);
      TREE_LOD.items.push({ x, z, g: gi, p: pick[i], m: TRS(x, y0 || 0, z, ry, [sx, sy, sx]), c, near: null });
      triNear += nearG[pick[i]].userData.tris; triFar += farG.userData.tris; });
    protoN += np + 1; cntAll[type] = arr.length; sub.push([type, grpT, nearG, farG]);
  }
  { const nAll = Object.values(list).reduce((a, b) => a + b.length, 0); _seed = _svInst; for (let i = 0; i < (nAll - evidAdded) * 5; i++) rand(); }   // v13：把全局随机序列对齐到“未补栽”时的状态，后续绿篱/小品的随机摆放不变
  updateTreeLOD(true);
  const total = Object.values(cntAll).reduce((a, b) => a + b, 0);
  reg('ground.trees', 'zone.ground', `乔木（${total} 株）`, g, { basis: BASIS.PHOTO,
    desc: `程序化树木 v6（依据实拍照片 L037 L039 L052 L058 O001 O005 L050 的北方校园树）：每株 = 递归分枝的枝干骨架（主干 → 主枝 → 侧枝 → 小枝，树皮纹理，主干离地约 1.2 m 以下刷白）+ 沿枝梢分布的大量小叶簇卡片（交叉面片 + 程序化叶片 alpha 纹理），轮廓不规则、有空隙透光；内部叶簇按到树冠中心距离调暗（简单 AO），个体随机色相（黄绿—深绿—蓝绿）、低饱和度。每树种 1–3 个原型 × InstancedMesh（枝干与叶簇共用一张图集 → 每原型 1 次 draw call，共 ${protoN} 个原型含远景），随机旋转/缩放；相机约 ${TREE_LOD.near} m（高画质 150 m）外换成简化远景原型（每 2 簇取 1 并放大、只留主枝；按 mip 级别放大 alpha 防止远处树冠变稀）。全部用近景时约 ${(triNear / 1000).toFixed(0)}k 三角面，全部远景约 ${(triFar / 1000).toFixed(0)}k。株位为程序布置（避让建筑、道路；球场边 6 m 内、以及球场与相邻建筑之间的带内不种树——用户更正）；明心亭园林树按照片显式布置。`,
    craft: MATLIB.tree.craft, material: ['tree'] });
  const desc = { crab: '北美海棠（实拍照片 L065「花海晴空」：国际部红砖楼旁成片盛开的玫红色花海）：直立小乔木，花色深玫红；株数与精确位置为推定（按原站地图点位周边布置）。', plane: '悬铃木（梧桐，用户确认）：主楼前绿色塑胶平台南缘、西缘各一排（v8：南缘间距约 14 m、西缘 3 棵，升旗台正前方留空），每株立于方形木条凳树池中；粗壮通直主干约 3 m 分出 4–5 根主枝斜上展开，高大伞形树冠（v8 用户确认：树高约 14–18 m、冠幅约 10–12 m），斑驳灰白—绿褐片状剥落树皮，宽大掌状叶以大叶簇卡片表现。', forsythia: '连翘（用户说“可能是连翘”）：梧桐树池凳圈内、树干周围的低矮拱垂花灌丛，满枝黄色小花（花簇卡片实例化）。', poplar: '高瘦竖向：通直主干约 14 m，侧枝以 26–38° 斜上着生、下长上短，形成窄柱状树冠（校园行道树主体）。', broad: '宽伞形、细碎：约 3 m 分叉为 3–4 根主枝，三级分枝，叶簇细碎、冠幅约 9–11 m。', willow: '垂柳：主枝斜展，枝梢挂下 2.5–3.5 m 的细长下垂枝条（O005 明心亭水边可见），黄绿色。', pine: '油松：枝干红褐、主干微弯，侧枝近水平层状平展并微上翘，针叶团扁平，深蓝绿色。', blossom: '海棠/桃：约 1.3 m 分叉的花瓶形小乔木，枝梢密集粉白小花团，夹少量绿叶。', maple: '枫树（秋色）：圆冠，红橙叶簇。', birch: '银杏（秋色）：通直主干、塔形树冠，金黄叶簇（沿用原 birch 点位）。', lilac: '丁香：多干丛生花灌木，紫色花序夹绿叶。' };
  for (const [type, grpT, nearG, farG] of sub) reg('ground.trees.' + type, 'ground.trees', `${TREE_SPECIES[type].name}（${cntAll[type]} 株）`, grpT, { basis: type === 'willow' ? '实拍照片 O005' : /^(plane|forsythia)$/.test(type) ? BASIS.USER : BASIS.PHOTO,
    desc: `${desc[type]}原型 ${nearG.length} 个（每个约 ${Math.round(nearG.reduce((a, g) => a + g.userData.tris, 0) / nearG.length)} 三角面）+ 远景简化原型 1 个（约 ${farG.userData.tris} 三角面）。`, craft: MATLIB.tree.craft, material: ['tree'] });
  // 树池
  if (pits.length) reg('ground.pits', 'zone.ground', `树池（${pits.length} 个）`, instanced(merge([B(-0.8, 0.8, -0.05, 0.12, -0.8, -0.68), B(-0.8, 0.8, -0.05, 0.12, 0.68, 0.8), B(-0.8, -0.68, -0.05, 0.12, -0.68, 0.68), B(0.68, 0.8, -0.05, 0.12, -0.68, 0.68)]), M.granite, pits, { cast: false }), { basis: BASIS.STD, desc: '行道树石材树池（1.6 m 方形）。', craft: MATLIB.granite.craft, material: ['granite'] });
  buildHedgesAndProps(free);
}

function buildHedgesAndProps(free) {
  // —— 绿篱：主楼前广场南缘、环路内侧 ——
  const hm = [];
  const mb = polyBBox(WP('主教学楼'));
  // v7：主楼前平台南缘绿篱改为梧桐树池（用户确认）
  if (!CONFIG.planeRow) for (let x = mb.x0 + 2; x < mb.x1 - 2; x += 3.2) { if (Math.abs(x - MW(543, 958)[0]) < 9) continue; hm.push(TRS(x, 0, -49.6, 0, [3.0, 1.0, 1.0])); }
  const loop = MAP.polys.path0.slice(5);
  for (const p of samplePolyline(offsetPolyline(loop, -4.2), 3.4)) hm.push(TRS(p.x, 0, p.z, Math.atan2(-p.dz, p.dx), [3.1, 0.9, 0.9]));
  const hedgeG = RB(-0.5, 0.5, 0, 1, -0.5, 0.5, 0.18, 2);
  reg('ground.hedges', 'zone.ground', '灌木绿篱', instanced(hedgeG, M.shrub, hm), { basis: BASIS.PHOTO, desc: '修剪绿篱（大叶黄杨类）：雕塑环路内侧（照片可见绿篱；位置推定）。v7：主教学楼前平台南缘原绿篱按用户确认改为梧桐树池。', craft: MATLIB.shrub.craft, material: ['shrub'] });
  // —— 路灯 / 长椅 / 垃圾桶 ——
  const lampM = [], benchM = [], binM = [], pools = [];
  // 雕像前通透区（PROP_CLEAR）：沿雕像朝向的纵深 front 内、横向 |t|<half 的小品横移到 |t| = side（广场两侧）
  const clr = (x, z) => { for (const P of PROP_CLEAR) { const dx = x - P.c[0], dz = z - P.c[1], a = dx * P.dir[0] + dz * P.dir[1], t = -dx * P.dir[1] + dz * P.dir[0];
      if (a > P.front[0] && a < P.front[1] && Math.abs(t) < P.half) { const t2 = (t < 0 ? -1 : 1) * P.side; return [P.c[0] + P.dir[0] * a - P.dir[1] * t2, P.c[1] + P.dir[1] * a + P.dir[0] * t2]; } } return [x, z]; };
  let k = 0, dropped = 0, courtDrop = 0;
  // v8：主楼前平台边缘（含台阶带）1.2 m 内不放路灯/长椅，避免插进台阶；低区内小品随地坪下移（groundY）
  const platX = FRONT_PLAT.poly ? offsetPoly(FRONT_PLAT.poly, 1.2) : null, nearPlat = (x, z) => platX && pointInPoly(x, z, platX) && !pointInPoly(x, z, FRONT_PLAT.poly) || (FRONT_PLAT.poly && pointInPoly(x, z, FRONT_PLAT.poly));
  const ENDS = PATHS.flatMap(pl => [pl[0], pl[pl.length - 1]]);
  const atJunction = (x, z, own) => { for (const e of ENDS) if (Math.hypot(x - e[0], z - e[1]) < 10) return true;
    for (const pl of PATHS) if (pl !== own && distToPolyline(x, z, pl) < CONFIG.pathWidth / 2 + 7) return true; return false; };
  for (const pl of PATHS) {
    const op = offsetPolyline(pl, (k++ % 2 ? 1 : -1) * (CONFIG.pathWidth / 2 + 0.6));
    for (const p0 of samplePolyline(op, 24)) { const [px, pz] = clr(p0.x, p0.z); if (nearPlat(px, pz)) continue; const gy = groundY(px, pz); lampM.push(TRS(px, gy, pz)); addGlow(px, 4.35 + gy, pz, 2.6); pools.push(TRS(px, 0.07 + gy, pz, 0, [7, 1, 7])); }
    const bo = offsetPolyline(pl, (k % 2 ? -1 : 1) * (CONFIG.pathWidth / 2 + 0.9));
    for (const p of samplePolyline(bo, 37)) { const ry = Math.atan2(p.dx, p.dz) + (k % 2 ? Math.PI / 2 : -Math.PI / 2), [bx, bz] = clr(p.x, p.z), [cx, cz] = clr(p.x + p.dx * 1.6, p.z + p.dz * 1.6);
      // v6（用户：交叉部分没有椅子）：道路交叉口/端点附近不放长椅与垃圾桶；被挪到雕像广场两侧的（雷锋小广场）保留
      const moved = Math.abs(bx - p.x) + Math.abs(bz - p.z) > 0.01;
      if (!moved && atJunction(p.x, p.z, pl)) { dropped++; continue; }
      if (COURT_CLEAR.some(P => pointInPoly(bx, bz, P) || pointInPoly(cx, cz, P)) || COURT_BETWEEN[0](bx, bz)) { courtDrop++; continue; }
      if (nearPlat(bx, bz) || nearPlat(cx, cz)) continue;
      benchM.push(TRS(bx, groundY(bx, bz), bz, ry)); binM.push(TRS(cx, groundY(cx, cz), cz)); }
  }
  // 学子广场环形坐凳旁灯
  const [qx, qz] = MAP.markers['学子广场'];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; lampM.push(TRS(qx + Math.cos(a) * 13.5, 0, qz + Math.sin(a) * 13.5)); addGlow(qx + Math.cos(a) * 13.5, 4.35, qz + Math.sin(a) * 13.5, 2.6); pools.push(TRS(qx + Math.cos(a) * 13.5, 0.07, qz + Math.sin(a) * 13.5, 0, [7, 1, 7])); }
  const pole = merge([cyl(0.06, 0.09, 4.0, 0, 0, 0, 8), RB(-0.18, 0.18, 0, 0.3, -0.18, 0.18, 0.03, 1), cyl(0.24, 0.16, 0.1, 0, 4.55, 0, 12), cyl(0.05, 0.05, 0.15, 0, 4.65, 0, 6)]);
  const head = merge([cyl(0.15, 0.2, 0.5, 0, 4.05, 0, 12)]);
  const bench = merge([RB(-0.9, 0.9, 0.42, 0.47, -0.22, 0.22, 0.015, 1), RB(-0.9, 0.9, 0.5, 0.85, 0.2, 0.25, 0.015, 1), B(-0.8, -0.74, 0, 0.45, -0.2, 0.2), B(0.74, 0.8, 0, 0.45, -0.2, 0.2), B(-0.8, -0.74, 0.45, 0.85, 0.18, 0.24), B(0.74, 0.8, 0.45, 0.85, 0.18, 0.24)]);
  const bin = merge([cyl(0.22, 0.2, 0.85, 0, 0, 0, 12), cyl(0.24, 0.24, 0.06, 0, 0.85, 0, 12)]);
  const pm = new THREE.Group();
  pm.add(instanced(pole, M.lampPole, lampM), instanced(head, M.lampGlow, lampM, { cast: false }), instanced(bench, M.bench, benchM), instanced(bin, M.lampPole, binM));
  // 夜间地面光斑
  const pc = cnv(128), px = pc.getContext('2d'), gr = px.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,150,0.55)'); gr.addColorStop(0.5, 'rgba(255,200,130,0.18)'); gr.addColorStop(1, 'rgba(255,200,130,0)');
  px.fillStyle = gr; px.fillRect(0, 0, 128, 128);
  const poolTex = new THREE.CanvasTexture(pc); poolTex.colorSpace = THREE.SRGBColorSpace;
  POOL_MAT.m = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
  const poolMesh = new THREE.InstancedMesh(pg, POOL_MAT.m, pools.length); pools.forEach((m, i) => poolMesh.setMatrixAt(i, m)); poolMesh.userData.fx = true; poolMesh.userData.noAO = true; poolMesh.renderOrder = 2; poolMesh.visible = false;
  POOL_MAT.mesh = poolMesh;
  pm.add(poolMesh);
  reg('ground.props', 'zone.ground', `路灯 ${lampM.length} / 长椅 ${benchM.length} / 垃圾桶 ${binM.length}`, pm, { basis: BASIS.STD, desc: `沿校内道路约 24 m 一盏庭院灯（夜间暖色点亮，地面光斑），保留；长椅 + 垃圾桶约 37 m 一组，仅放在路段中部——v6 按用户反馈“交叉部分没有椅子”删去道路交叉口/端点 10 m 内的 ${dropped} 组；雷锋小广场两侧的长椅保留；按用户更正，各球场（J K L M N O）边 6 m 内以及球场与相邻建筑之间的人行带（球场外 16 m 内且距建筑 10 m 内）不放长椅/垃圾桶（删去 ${courtDrop} 组），该处路灯暂保留（推定，无照片依据）。布置均为推定。`, craft: MATLIB.led.craft, material: ['led', 'steelPaint', 'wood'] });
}
const POOL_MAT = {};
const COURT_CLEAR = [], COURT_BETWEEN = [];   // 球场外扩 6 m：不种树、不放长椅/垃圾桶


// ===== VENDOR: 20-front.js =====
/* ============================ v7：主楼前抬高平台 + 梧桐树池 + 操场南侧看台（乒乓球室） ============================ */
defMat('sportFloor', '运动地胶（PVC）', '#a63c34', 'PVC 运动地板（乒乓球专用地胶），厚约 6–7 mm，表面压纹防滑，红褐色。', '基层找平 → 自流平 → 满铺地胶 → 焊缝。');
defMat('softPad', '墙面防护软包', '#2b5ea8', '阻燃海绵 + 防水 PU 革面层的墙面软包，厚约 40 mm，高约 1.5 m。', '木龙骨/阻燃板基层 → 成品软包块挂装。');
defMat('ttTable', '乒乓球台', '#1f4f9a', '标准乒乓球台：2.74 × 1.525 m，台面高 0.76 m，蓝色哑光台面、白色 2 cm 边线与 3 mm 中线，球网高 15.25 cm。', '成品器材，折叠式底架 + 万向轮。');
defMat('seatPlastic', '看台塑料座椅', '#2a64c0', 'HDPE 中空吹塑看台座椅，抗紫外线，按色块分段（蓝 | 橙 | 绿 | 蓝）。', '膨胀螺栓固定于看台踏步。');
const FRONT_TREES = [];     // [type, x, z, scale, y]：buildTrees 读取
const FRONT_PLAT = {};
const STAND_INFO = {};

/* —— v8 西侧低区（用户确认）：篮球场 L / 排球场 O / 西侧柏油路一带比操场跑道面低 d m，连续柏油面 —— */
const WEST_LOW_BLD = ['gym', 'library'];
let _westZone = null;
function westZone() {
  if (_westZone) return _westZone;
  const FP = CONFIG.frontPlatform, xStep = FP.xWest - (FP.westSteps - 1) * FP.tread, R = CONFIG.westLow.rampZ[1];
  const gym = polyBBox(WP('体育馆')), lib = polyBBox(WP('逸夫图书馆'));
  // 体育馆东墙根 → 图书馆南墙根 → 道路 path1 东缘 → 平台西缘台阶脚 → 跑道北直道西端外（缓坡）→ 器材房 C 北侧
  _westZone = [[gym.x1, lib.z1 - 0.2], [-88.5, lib.z1 - 0.2], [-88.5, R], [-71.6, R], [xStep, -83.4], [xStep, -49.8 + CONFIG.westLow.slope], [-85, -49.8 + CONFIG.westLow.slope], CONFIG.lowWall ? (() => { const sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly)))); return [sb.x1, sb.z0 + 0.05]; })() : [-94.5, -53.5], [gym.x1, -53.5]];
  return _westZone;
}
function groundY(x, z) {
  if (FRONT_PLAT.poly && pointInPoly(x, z, FRONT_PLAT.poly)) return FRONT_PLAT.H0;
  if (CONFIG.westLow && pointInPoly(x, z, westZone())) return -CONFIG.westLow.d;
  return 0;
}
function buildWestLow() {
  const W = CONFIG.westLow; if (!W) return;
  const D = W.d, Z = westZone(), [r0, r1] = W.rampZ;
  for (const id of ['b.gym', 'b.library', 'site.flood']) { const p = PARTS.get(id); if (p) p.object.position.y -= D; }
  for (const id of ['site.L', 'site.O']) { const p = PARTS.get(id); if (p) p.object.position.y -= D + 0.055; }   // 场地面层顶与柏油面基本齐平
  const surf = [polyFlat(Z, -D)];
  // 跑道北直道西端外与柏油路交界：slope m 长缓坡（−d → 0）
  let xs = Z[5][0], xs0 = -85;
  if (CONFIG.lowWall) { const [ox, ow] = CONFIG.lowWall.opening; xs0 = ox - ow / 2; xs = ox + ow / 2; }   // v9：矮墙开口处保留缓坡
  surf.push(quad4([xs0, -D + 0.004, -49.8], [xs, -D + 0.004, -49.8], [xs, 0.0, -49.8 + W.slope], [xs0, 0.0, -49.8 + W.slope]));
  // 边缘路沿（缓坡段、平台台阶段、道路穿越处除外）
  const kerb = [];
  const seg = (a, b, skip) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const g = B(-L / 2, L / 2, -D, 0.03, -0.08, 0.08); g.rotateY(-ang); g.translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); kerb.push(g); };
  for (let i = 0; i < Z.length; i++) { const a = Z[i], b = Z[(i + 1) % Z.length];
    if (i === 4 || i === 5 || (CONFIG.lowWall && i === 6)) continue;     // 平台台阶脚、缓坡 / v9 大理石矮墙
    if (i === 2) { seg(a, [-77.0, a[1]]); continue; }                       // 北缘：道路穿越处留口
    if (i === 3) continue;                                                 // 道路东缘（斜段）由道路路沿处理
    seg(a, b); }
  // path1：低区内为 −d，rampZ 段渐变到 0，北段为 0；路沿只在低区外生成
  const pl = MAP.polys.path1, w = CONFIG.pathWidth, yAt = z => z > r1 ? -D : z < r0 ? 0 : -D * (z - r0) / (r1 - r0);
  const pts = []; for (let i = 0; i < pl.length - 1; i++) { const [ax, az] = pl[i], [bx, bz] = pl[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } pts.push(pl[pl.length - 1]);
  const pos = [], uv = [], idx = [], rk = [];
  pts.forEach(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, y = yAt(z) + 0.02;
    pos.push(x - nx * w / 2, y, z - nz * w / 2, x + nx * w / 2, y, z + nz * w / 2); uv.push(0, i, w, i);
    if (i) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, (i - 1) * 2 + 1, i * 2, i * 2 + 1);
    if (i && z < r1 + 0.5) for (const sd of [-1, 1]) { const p0 = pts[i - 1], y0 = yAt(p0[1]) + 0.02, o = w / 2 + 0.06;
      const A = [p0[0] + sd * nx * o, p0[1] + sd * nz * o], Bq = [x + sd * nx * o, z + sd * nz * o], yy = Math.min(y, y0);
      const L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), g = B(-L / 2 - 0.02, L / 2 + 0.02, yy - 0.07, Math.max(yy + 0.13, 0.03), -0.07, 0.07); g.rotateY(-Math.atan2(Bq[1] - A[1], Bq[0] - A[0])); g.translate((A[0] + Bq[0]) / 2, 0, (A[1] + Bq[1]) / 2); rk.push(g); } });
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fixWindingUp(pos, idx); rg.setIndex(idx); rg.computeVertexNormals();
  const end = pl[pl.length - 1], cap = arcBand(end[0], end[1], 0, w / 2, 0, Math.PI * 2, 0.02 - D, 20);
  registerPart({ id: 'ground.westLow', parent: 'zone.ground', name: '篮球场 L / 排球场 O 一带连续柏油面（低区）', category: '分组', basis: BASIS.USER,
    desc: `用户确认：篮球场 L 的 4 块场地之间、篮球场与排球场 O 之间、排球场之间及周边原绿色草带全部取消，从体育馆、图书馆墙根一直到道路 path1 统一为连续柏油面，只保留白线（用户截图 courts_all_asphalt）。用户确认：这一片（含西侧柏油路）比操场跑道面低约 ${D} m——体育馆、图书馆、L、O、投光灯杆随之整体下移 ${D} m（建筑北、西侧勒脚埋入地坪）；操场跑道（北直道西端外）与柏油路交界处为一段约 ${W.slope} m 长的缓坡；道路 path1 在 z ≈ ${r0}…${r1} m 段由 0 渐降到 −${D} m 与北侧道路衔接；主楼前平台西缘三级台阶落到这片柏油面（每级约 ${((CONFIG.frontPlatform.h + D) / CONFIG.frontPlatform.westSteps * 100).toFixed(0)} cm）。低区其余边缘为花岗岩路沿收口（推定）。`,
    craft: '路基 → 水稳碎石 → 沥青混凝土面层（细粒式）→ 场地内标线；边缘花岗岩路沿；缓坡段与跑道基层顺接。' });
  registerPart({ id: 'ground.westLow.surface', parent: 'ground.westLow', name: '连续柏油面与缓坡', basis: BASIS.USER, desc: `低区柏油面（顶面 −${D} m）+ 跑道交界处 ${W.slope} m 长缓坡。`, craft: MATLIB.asphalt.craft, material: ['asphalt'], object: mesh(merge(surf), M.courtAsphalt, { cast: false }) });
  registerPart({ id: 'ground.westLow.kerb', parent: 'ground.westLow', name: '低区边缘路沿', basis: BASIS.STD, desc: '低区与周边草坪/地坪高差处的花岗岩路沿（推定）。', craft: MATLIB.granite.craft, material: ['granite'], object: mesh(merge(kerb), M.granite, { cast: false }) });
  registerPart({ id: 'ground.westLow.path1', parent: 'ground.westLow', name: '道路 path1（随低区下降）', basis: BASIS.USER, desc: `校内道路 path1：低区内顶面 −${D} m，北段渐变坡（z ≈ ${r0}…${r1} m）回到 0，两侧路沿只在低区外。`, craft: MATLIB.roadAsphalt.craft, material: ['roadAsphalt', 'kerb'],
    object: grp(mesh(merge([rg, cap]), M.roadAsphalt, { cast: false }), rk.length ? mesh(merge(rk), M.kerb, { cast: false }) : null) });
  PLAZAS.push({ poly: Z });
}

/* —— 主楼前绿色塑胶场地抬高平台（用户确认）—— */
function buildFrontPlatform() {
  const C = CONFIG.frontPlatform, H0 = C.h, tr = C.tread, DL = CONFIG.westLow ? CONFIG.westLow.d : 0;
  const nS = C.southSteps, nW = C.westSteps, nE = C.eastSteps, rS = H0 / nS, rW = (H0 + DL) / nW, rE = nE ? H0 / nE : 0;
  const xW = C.xWest, xE = C.xEast, zS = C.zSouth ?? (-TK.R8 - (nS - 1) * tr - 0.02);   // 南缘：最低一级台阶前沿正好落在跑道外缘
  // 北缘沿主教学楼南立面（向北缩进 0.3 m 藏入楼体），主楼整体随平台抬高并加勒脚
  const mp = WP('主教学楼'), face = mp.slice(1, 11).map(([x, z]) => [x, z - 0.3]);
  const zNW = face[0][1], zNE = -78.9;
  const poly = [[xW, zNW], ...face, [xE, zNE], [xE, zS], [xW, zS]];
  Object.assign(FRONT_PLAT, { H0, xW, xE, zS, zNW, poly });
  // 抬高平台上的既有部件整体上移
  const lifted = ['b.main', 'site.J', 'site.M', 'lm.pergola', 'lm.flag', 'ground.frontRubber', ...Object.entries(CONFIG.sites).filter(([, S]) => S.raise).map(([k]) => 'site.' + k)];
  for (const id of lifted) { const p = PARTS.get(id); if (p) p.object.position.y += H0; }
  if (MAINHALL.pos) { MAINHALL.pos[1] += H0; MAINHALL.target[1] += H0; }
  const fr = PARTS.get('ground.frontRubber');
  fr.object.geometry.dispose(); fr.object.geometry = polyFlat(poly, 0.012);
  fr.desc += ` v7（用户确认）：整片场地抬高约 ${H0} m（主楼前地坪、升旗台、葡萄藤长廊、篮球场 J、羽毛球场 M 均在这层平台上，跑道与操场在下层），范围改为平台顶面（南缘到 z ≈ ${zS.toFixed(2)} m）。`;
  PLAZAS.push({ poly });
  // 主楼勒脚（楼体随平台抬高 H0，北、东、西侧露出的部分）
  registerPart({ id: 'b.main.plinth', parent: 'b.main', name: '勒脚（随平台抬高）', basis: BASIS.STD, desc: `v7：主楼前平台抬高 ${H0} m 后主楼首层地坪随之抬高；楼体北、东、西侧露出约 ${H0} m 高灰色石材勒脚（推定）。主入口雨棚下三级台阶随楼体抬高，从平台面再上三级进入大厅。`, craft: MATLIB.stone.craft, material: ['stone'],
    object: mesh(extrudePoly(cleanPoly(mp), -H0, 0.02), M.grayStone, { cast: false }) });

  // 平台侧壁 + 台阶（仿大理石）
  const side = extrudePoly(poly, 0, H0), steps = [];
  const wD = (nW - 1) * tr, eD = Math.max(0, nE - 1) * tr;
  for (let k = 1; k < nS; k++) steps.push(B(xW - wD, xE + eD, 0, H0 - k * rS, zS, zS + k * tr));
  for (let k = 1; k < nW; k++) steps.push(B(xW - k * tr, xW, -DL, H0 - k * rW, zNW, zS));
  if (DL) steps.push(B(xW - 0.01, xW + 0.3, -DL, 0.02, zNW, zS));   // 平台西侧壁下延到低区柏油面
  for (let k = 1; k < nE; k++) steps.push(B(xE, xE + k * tr, 0, H0 - k * rE, zNE, zS));
  // 踏步前沿防滑条（深灰细条）
  const nos = [];
  for (let k = 0; k < nS; k++) { const z = zS + k * tr, y = H0 - k * rS; nos.push(B(xW - wD, xE + eD, y - 0.004, y + 0.003, z - 0.02, z + 0.06)); }
  for (let k = 0; k < nW; k++) { const x = xW - k * tr, y = H0 - k * rW; nos.push(B(x - 0.06, x + 0.02, y - 0.004, y + 0.003, zNW, zS)); }
  registerPart({ id: 'ground.platform', parent: 'zone.ground', name: '主楼前抬高平台与台阶', category: '分组', basis: BASIS.USER,
    desc: `用户确认：主教学楼门口的绿色塑胶场地（连同梧桐树池一线）高于跑道约 ${H0} m——主楼前地坪、升旗台、葡萄藤长廊、篮球场 J、羽毛球场 M 都在这层平台上，跑道与操场在下层。南缘向南下 ${nS} 级仿大理石台阶（每级约 ${(rS * 100).toFixed(1)} cm，踏面 ${tr} m）直达红色塑胶跑道面；西缘向西下 ${nW} 级同样式台阶（每级约 ${(rW * 100).toFixed(1)} cm，v8 用户确认：西侧篮球场/柏油路比跑道低约 ${DL} m，共约 ${(H0 + DL).toFixed(2)} m 落差）到达篮球场 L 一侧的连续柏油面；东缘无台阶（v8 用户确认），为仿大理石侧壁收口，外侧为网球场 K。平台侧壁为仿大理石板饰面。`,
    craft: '素土夯实 → 级配碎石 → 钢筋混凝土板/挡墙（四周） → 找平层 → 绿色塑胶面层；台阶为混凝土踏步 + 仿大理石板饰面，踏步前沿深灰防滑条。' });
  registerPart({ id: 'ground.platform.side', parent: 'ground.platform', name: '平台侧壁（仿大理石）', basis: BASIS.USER, desc: '平台四周侧壁，仿大理石板饰面；北侧与主楼南立面衔接（主楼随平台抬高）。', craft: MATLIB.marble.craft, material: ['marble'], object: mesh(side, M.marble, { cast: false }) });
  registerPart({ id: 'ground.platform.steps', parent: 'ground.platform', name: `台阶（南 ${nS} 级 / 西 ${nW} 级）`, basis: BASIS.USER,
    desc: `南缘 ${nS} 级（每级高 ${(rS * 100).toFixed(1)} cm，用户确认 25–30 cm）、西缘 ${nW} 级（每级高 ${(rW * 100).toFixed(1)} cm，用户确认 25–30 cm：平台面 +${H0} m → 西侧柏油面 −${DL} m）；东缘无台阶（用户确认）；踏面 ${tr} m，仿大理石。`, craft: MATLIB.marble.craft, material: ['marble', 'aluDark'],
    object: grp(mesh(merge(steps), M.marble), mesh(merge(nos), M.aluDark, { cast: false })) });

  buildPlanePools();
}

/* —— 梧桐树池：方形木条凳 + 四角仿大理石方柱 + 凳圈内连翘（用户确认）—— */
function buildPlanePools() {
  const R = CONFIG.planeRow, F = FRONT_PLAT, H0 = F.H0, P = R.pool, hp = P / 2, sw = R.seatW, sh = R.seatH, po = R.post, ins = 0.3;
  const xWc = F.xW + ins + hp, zSc = F.zS - ins - hp, xEnd = F.xE - ins - hp;
  const step = (xEnd - xWc) / (R.south - 1), [flagX] = MW(...CONFIG.buildings.main.flag), pts = [];
  let skipped = 0;
  for (let i = 0; i < R.south; i++) { const x = xWc + i * step; if (Math.abs(x - flagX) < R.skipFlag) { skipped++; continue; } pts.push([x, zSc, 'S']); }
  let nWest = 0;
  for (let j = 1; j <= R.west; j++) { const z = zSc - j * step; if (z - hp < F.zNW + ins) break; pts.push([xWc, z, 'W']); nWest++; }
  Object.assign(FRONT_PLAT, { pools: pts, step });
  // 本地几何（y = 0 为平台面）
  const wood = [], marble = [], soil = [];
  const sideSlats = (len) => { const g = []; const n = 4, w = (sw - 0.06) / n;
    for (let k = 0; k < n; k++) { const z0 = hp - sw + k * (w + 0.02); g.push(B(-len / 2, len / 2, sh - 0.045, sh, z0, z0 + w)); }
    g.push(B(-len / 2, len / 2, sh - 0.13, sh - 0.045, hp - 0.05, hp - 0.01), B(-len / 2, len / 2, sh - 0.13, sh - 0.045, hp - sw + 0.01, hp - sw + 0.05));   // 内外木挂边
    return merge(g); };
  for (let q = 0; q < 4; q++) { const g = sideSlats(q % 2 ? P - 2 * sw : P); g.rotateY(q * Math.PI / 2); wood.push(g); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) marble.push(B(sx * hp - po / 2 - sx * po / 2, sx * hp + po / 2 - sx * po / 2, 0, sh - 0.045, sz * hp - po / 2 - sz * po / 2, sz * hp + po / 2 - sz * po / 2));
  const ih = hp - sw, t = 0.1;
  marble.push(B(-ih, ih, 0, 0.3, -ih, -ih + t), B(-ih, ih, 0, 0.3, ih - t, ih), B(-ih, -ih + t, 0, 0.3, -ih + t, ih - t), B(ih - t, ih, 0, 0.3, -ih + t, ih - t));
  soil.push(B(-ih + t, ih - t, 0, 0.22, -ih + t, ih - t));
  const mats = pts.map(([x, z]) => TRS(x, H0, z));
  if (!M.woodSeat) M.woodSeat = mat('wood', { map: retile(TEX.wood, 0.55), color: 0xd6a878, roughness: 0.62 });
  registerPart({ id: 'ground.planes', parent: 'zone.ground', name: `梧桐树池（${pts.length} 个）`, category: '分组', basis: BASIS.USER,
    view: { pos: [pts[2][0] + 5.5, H0 + 1.7, pts[2][1] + 4.5], target: [pts[2][0] - 1, H0 + 1.4, pts[2][1] - 1.5] },
    desc: `用户确认：主楼前绿色塑胶平台南缘（靠跑道一侧）一行、西缘（下三级台阶到篮球场 L 的一侧）一行梧桐（悬铃木），树池在平台边缘内侧（距边 ${ins} m）、台阶在其外。南缘按边缘长度均分 ${R.south} 个点位，间距约 ${step.toFixed(2)} m${skipped ? `（升旗台正前方 ${skipped} 个点位留空，便于看台—升旗台视线，推定）` : ''}；西缘同间距 ${nWest} 个（与南缘共用西南角一株）。每棵树下一个边长约 ${P} m 的方形树池座凳平台：四边为连通的木制条凳（坐面高 ${sh} m、宽 ${sw} m，4 根木条 + 内外木挂边，木纹），条凳中间挑空、下方无实墙，四角各一根 ${po} m 见方的仿大理石方柱支撑；凳圈内侧一圈低矮仿大理石路沿围合种植土，树干周围种满连翘（黄色小花灌丛）。`,
    craft: '方柱：混凝土芯 + 仿大理石板包覆；条凳：防腐木（樟子松/菠萝格）条板，不锈钢螺栓固定于钢托架；种植土回填后栽植悬铃木（胸径约 20–25 cm）与连翘。' });
  registerPart({ id: 'ground.planes.bench', parent: 'ground.planes', name: '木制条凳（四边连通）', basis: BASIS.USER, desc: `坐面高 ${sh} m、宽 ${sw} m，4 根木条，中间挑空。`, craft: '防腐木条板 + 木挂边，清漆饰面。', material: ['wood'], object: instanced(merge(wood), M.woodSeat, mats) });
  registerPart({ id: 'ground.planes.posts', parent: 'ground.planes', name: '四角仿大理石方柱与内侧路沿', basis: BASIS.USER, desc: `四角各一根 ${po} × ${po} m 仿大理石方柱支撑条凳；凳圈内侧 0.3 m 高仿大理石路沿围合种植池（路沿为推定）。`, craft: MATLIB.marble.craft, material: ['marble'], object: instanced(merge(marble), M.marble, mats) });
  registerPart({ id: 'ground.planes.soil', parent: 'ground.planes', name: '种植土', basis: BASIS.STD, desc: '树池种植土，略低于路沿。', craft: MATLIB.soil.craft, material: ['soil'], object: instanced(merge(soil), M.soil, mats, { cast: false }) });
  // 树（交给 buildTrees 统一实例化 + LOD）
  for (const [x, z] of pts) {
    FRONT_TREES.push(['plane', x, z, rr(0.95, 1.08), H0 + 0.18]);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + rr(-0.15, 0.15), r = (k % 2 ? 0.7 : 0.6); FRONT_TREES.push(['forsythia', x + Math.cos(a) * r, z + Math.sin(a) * r, rr(0.85, 1.1), H0 + 0.2]); }
  }
}

/* —— 看台窗贴：黑底橙色运动小人剪影（4 种）—— */
function sportFigTexture() {
  const S = 128, CW = 205, c = cnv(CW * 4, S), x = c.getContext('2d');
  x.fillStyle = '#121212'; x.fillRect(0, 0, CW * 4, S);
  x.strokeStyle = '#3a3a3a'; x.lineWidth = 4; for (let i = 0; i < 4; i++) x.strokeRect(i * CW + 3, 3, CW - 6, S - 6);
  x.lineWidth = 11; x.strokeStyle = x.fillStyle = '#f08a24'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 11;
  const fig = (i, head, lines, ball) => { const o = i * CW + (CW - S) / 2; x.beginPath(); x.arc(o + head[0], head[1], 10, 0, 7); x.fill();
    for (const l of lines) { x.beginPath(); l.forEach(([a, b], k) => k ? x.lineTo(o + a, b) : x.moveTo(o + a, b)); x.stroke(); }
    if (ball) { x.beginPath(); x.arc(o + ball[0], ball[1], ball[2], 0, 7); x.fill(); } };
  fig(0, [70, 26], [[[66, 40], [58, 72]], [[58, 72], [80, 88], [74, 112]], [[58, 72], [42, 92], [24, 96]], [[64, 48], [86, 58], [98, 46]], [[64, 48], [44, 56], [34, 70]]]);                 // 跑步
  fig(1, [56, 24], [[[58, 38], [62, 72]], [[62, 72], [76, 92], [70, 114]], [[62, 72], [50, 94], [44, 114]], [[60, 46], [82, 34], [92, 18]], [[60, 46], [40, 58]]], [98, 14, 9]);         // 篮球
  fig(2, [50, 24], [[[52, 38], [58, 70]], [[58, 70], [52, 92], [50, 114]], [[58, 70], [82, 82], [100, 76]], [[54, 46], [32, 58]], [[54, 46], [76, 50]]], [108, 96, 9]);                  // 足球
  fig(3, [60, 26], [[[60, 40], [56, 72]], [[56, 72], [72, 92], [72, 114]], [[56, 72], [42, 94], [40, 114]], [[58, 48], [84, 60]], [[58, 48], [38, 62]]], [100, 50, 6]);                   // 乒乓
  x.lineWidth = 8; const o3 = 3 * CW + (CW - S) / 2; x.beginPath(); x.moveTo(o3 + 84, 60); x.lineTo(o3 + 92, 52); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t;
}
function padTexture() {
  const c = cnv(256, 256), x = c.getContext('2d'); x.fillStyle = '#2f62ad'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) { const v = rand(); x.fillStyle = `rgba(${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},0.035)`; x.fillRect(rand() * 256, rand() * 256, 3, 3); }
  x.fillStyle = 'rgba(10,25,60,0.75)'; x.fillRect(0, 0, 4, 256); x.fillRect(0, 0, 256, 3);
  const t = tex(c, { tile: 1.2 }); return t;
}

/* —— 操场南侧看台 + 看台下室内乒乓球室（用户照片 field_north_stand.jpg + 用户确认）—— */
function buildStand() {
  const C = CONFIG.stand, north = C.side === 'north';
  const x1 = C.cx + C.length / 2, zf = TK.R8 + C.gap, wh = C.wallH, ww = C.walkway;
  const zr0 = zf + ww, zb = zr0 + C.rows * C.tread + 0.25, yTop = wh + C.rows * C.riser, yPar = yTop + C.backParapet, tw = 0.25;
  // v9（用户确认）：西端直抵西南角圆角围墙——各水平面按圆弧裁切；xw(z) = 该进深处的西界（随 z 增大向东收）
  const CWg = (C.westToWall && !north && CONFIG.cornerWall) ? cornerWallGeom() : null;
  const xw = z => CWg ? CWg.innerXAt(z) + 0.03 : C.cx - C.length / 2;
  const x0 = xw(zf), xA = x0, xBk = xw(zb);
  const topAt = z => wh + 1.1 + (z - zf) / (zb - zf) * (yPar - wh - 1.1);
  const W = (x, z) => north ? [-x, -z] : [x, z];       // 本地（按南侧建模）→ 世界
  Object.assign(STAND_INFO, { x0, x1, zf, zb, yTop, W, topAt });
  const root = new THREE.Group(); if (north) root.rotation.y = Math.PI;
  const bndZ = (() => { const P = cleanPoly(WP('boundary')); let best = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.min(a[1], b[1]) > 40) best = Math.min(best, a[1], b[1]); } return best; })();
  // 裁切棱柱：z ∈ [za, zb_]、西界沿圆弧、东到 x1
  const clipPrism = (za, zb_, y0, y1, xe = x1) => { if (!CWg) return B(xw(za), xe, y0, y1, za, zb_); const pts = []; for (let k = 0; k <= 8; k++) { const z = za + (zb_ - za) * k / 8; pts.push([xw(z), z]); } pts.push([xe, zb_], [xe, za]); return extrudePoly(pts, y0, y1); };
  // 两组楼梯（v9 用户确认）：东、西八人制球门背后向看台中部偏 shift m；中间门 + 左右各一部对称楼梯（自门边起步、背离门斜上）
  const SG = C.stairGroups, D = SG.door, nst = Math.round(wh / 0.165), rs = wh / nst, ts = 0.28, run = nst * ts, land = 1.3;
  const goalX = CONFIG.field.length / 4, groups = [-1, 1].map(s => s * (goalX - SG.shift));
  const flights = []; for (const gx of groups) for (const d of [-1, 1]) { const xb = gx + d * (D.w / 2 + SG.gapFromDoor), xt = xb + d * run, xl = xt + d * land; flights.push({ gx, d, xb, xt, xl, lo: Math.min(xb, xl), hi: Math.max(xb, xl) }); }
  const iv = W(groups[1] + 6, zf - 9), it = W(groups[1], zf + 2);
  const sgTxt = groups.map(g => g.toFixed(1)).join(' / ');
  registerPart({ id: 'stand', parent: 'zone.sport', name: '操场南侧看台与乒乓球室', category: '建筑', basis: north ? '用户照片 + 推断（当前设置为北侧，几何冲突）' : '用户照片 + 用户确认', object: root,
    view: { pos: [iv[0], 3.2, iv[1]], target: [it[0], 2.6, it[1]] },
    desc: `依据：用户照片（ref/user/field_north_stand.jpg：从跑道望向场地对面）+ 用户确认（位于操场南侧，临崇山中路；看台下一层为室内乒乓球室）。位置：跑道南直道外侧（前墙距跑道外缘 ${C.gap} m）与南围墙之间（围墙内侧约 z ≈ ${bndZ.toFixed(1)} m）；东端 x ≈ ${x1.toFixed(0)} m，v9 用户确认：最西端没有空地，直接与西南角圆角围墙相接（座椅区西端随圆弧裁切，前沿到 x ≈ ${x0.toFixed(0)} m、后沿到 x ≈ ${xBk.toFixed(0)} m）。v9 用户确认阶梯更缓：${C.rows} 排（每排踏深 ${C.tread} m、高 ${C.riser} m，坡度约 ${(Math.atan(C.riser / C.tread) * 180 / Math.PI).toFixed(0)}°），不压南围墙；塑料座椅按色块分段：蓝 | 橙 | 绿 | 蓝（从场内看自左向右，即自东向西），前沿 ${ww} m 宽横走道 + 白色金属栏杆。v9 用户确认楼梯共两组，分别在东、西两座八人制球门背后、略偏看台中间（x ≈ ${sgTxt} m）：每组中间一樘进入乒乓球室的双开栅栏玻璃门，门左右各一部贴前墙对称斜上到看台的室外楼梯。看台下为一层高约 ${wh} m 的米黄色墙体，墙上一排小方窗（窗上贴黑底橙色运动小人剪影）。背立面（朝南、临崇山中路）以实墙为主（用户确认“南面大部分是墙”）。`,
    craft: '钢筋混凝土框架 + 现浇斜梁与预制看台板；首层砌体填充墙、外墙涂料；座椅膨胀螺栓固定；栏杆为不锈钢/喷塑钢管。' });

  // —— 看台上部：踏步、座椅、栏杆、楼梯 ——
  registerPart({ id: 'stand.seating', parent: 'stand', name: '阶梯看台', category: '分组', basis: '用户照片 + 用户确认' });
  const stp = [clipPrism(zf, zb, wh - 0.25, wh)];
  for (let k = 0; k < C.rows; k++) stp.push(clipPrism(zr0 + k * C.tread, zb - tw, wh, wh + (k + 1) * C.riser));
  registerPart({ id: 'stand.steps', parent: 'stand.seating', name: `看台踏步（${C.rows} 排）与前走道`, basis: BASIS.USER, desc: `前沿横走道宽 ${ww} m（即乒乓球室屋面），其后 ${C.rows} 排踏步，v9 用户确认更宽更矮：每排深 ${C.tread} m、高 ${C.riser} m（原 0.6 / 0.38 m、8 排），最高排面约 ${yTop.toFixed(1)} m；西端随圆角围墙裁切。`, craft: '预制钢筋混凝土 L 形看台板，表面防水涂层。', material: ['concrete'], object: mesh(merge(stp), M.concrete) });
  // 座椅（按色块，从东往西：蓝 橙 绿 蓝；色块按座椅区实际长度分配）
  const seatG = merge([B(-0.04, 0.04, 0, 0.3, 0.02, 0.1), B(-0.22, 0.22, 0.3, 0.36, -0.12, 0.24), B(-0.22, 0.22, 0.34, 0.72, 0.22, 0.27)]);
  const COL = { blue: new THREE.Color(0x1d5cc0), orange: new THREE.Color(0xec7a2c), green: new THREE.Color(0x2f9d5a) };
  const Ls = x1 - xw(zr0 + 0.2), segs = []; { let xa = x1; for (const [c, f] of C.colors) { const xb = xa - Ls * f; segs.push([xb, xa, c]); xa = xb; } }
  const sm = [], sc = [];
  for (let k = 0; k < C.rows; k++) { const zs = zr0 + k * C.tread + 0.22; for (let x = xw(zs + 0.3) + 0.45; x < x1 - 0.4; x += 0.5) {
    const seg = segs.find(([a, b]) => x >= a - 1e-6 && x <= b + 1e-6) || segs[segs.length - 1];
    sm.push(TRS(x, wh + (k + 1) * C.riser, zs)); sc.push(COL[seg[2]].clone().offsetHSL(0, 0, rr(-0.02, 0.02))); } }
  const CN = { blue: '蓝', orange: '橙', green: '绿' }, colTxt = C.colors.map(([c, f]) => `${CN[c]} ${Math.round(f * 100)}%`).join(' | ');
  if (!M.seat) M.seat = mat('seatPlastic', { color: 0xffffff, roughness: 0.45 });
  registerPart({ id: 'stand.seats', parent: 'stand.seating', name: `塑料座椅（${sm.length} 个）`, basis: '用户照片', desc: `HDPE 中空座椅，按色块分段——自东向西：${colTxt}（照片中从左到右蓝 | 橙 | 绿 | 蓝）；间距 0.5 m。`, craft: MATLIB.seatPlastic.craft, material: ['seatPlastic'], object: instanced(seatG, M.seat, sm, { colors: sc }) });
  // 室外楼梯：贴前墙外侧，自门边起步背离门斜上到看台前走道；梯段下为米黄色实体楔形墙，顶端平台
  const sz0 = zf - SG.width, sz1 = zf - 0.02, stair = [], stW = [], rail = [], yR = wh + 1.05, zR = zf + 0.08;
  for (const F of flights) {
    for (let i = 0; i < nst; i++) { const xa = F.xb + F.d * i * ts, xc = F.xb + F.d * (i + 1) * ts; stair.push(B(Math.min(xa, xc) - 0.01, Math.max(xa, xc) + 0.01, (i + 1) * rs - 0.05, (i + 1) * rs, sz0, sz1)); }
    const sh = new THREE.Shape([new THREE.Vector2(F.xb, 0), new THREE.Vector2(F.xt, wh - 0.05), new THREE.Vector2(F.xt, 0)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: SG.width - 0.02, bevelEnabled: false }); g.translate(0, 0, sz0); stW.push(g, B(Math.min(F.xt, F.xl), Math.max(F.xt, F.xl), 0, wh, sz0, sz1));
    const z = sz0 + 0.05;
    for (let i = 0; i <= nst; i += 3) { const x = F.xb + F.d * i * ts, y = i * rs; rail.push(tube([x, y, z], [x, y + 1.0, z], 0.022, 6)); }
    rail.push(tube([F.xb, 1.0, z], [F.xt, wh + 1.0, z], 0.028, 6), tube([F.xb, 0.5, z], [F.xt, wh + 0.5, z], 0.018, 6), tube([F.xt, wh + 1.0, z], [F.xl, wh + 1.0, z], 0.028, 6), tube([F.xl, wh + 1.0, z], [F.xl, wh + 1.0, zR], 0.028, 6), tube([F.xl, wh, z], [F.xl, wh + 1.0, z], 0.022, 6));
  }
  // 前沿栏杆：楼梯顶端平台处断开（每组门两侧的楼梯顶端在外侧）
  const gapsR = flights.map(F => [Math.min(F.xt, F.xl), Math.max(F.xt, F.xl)]).sort((p, q) => p[0] - q[0]);
  const runs = []; { let xa = xw(zR) + 0.15; for (const [g0, g1] of gapsR) { runs.push([xa, g0]); xa = g1; } runs.push([xa, x1]); }
  for (const [a, b] of runs) { for (let x = a; x <= b; x += 1.6) rail.push(tube([x, wh, zR], [x, yR, zR], 0.025, 6)); for (const y of [yR, wh + 0.55, wh + 0.12]) rail.push(tube([a, y, zR], [b, y, zR], y === yR ? 0.03 : 0.018, 6)); }
  registerPart({ id: 'stand.rail', parent: 'stand.seating', name: '白色金属栏杆', basis: '用户照片', desc: '看台前沿与楼梯外侧白色喷塑钢管栏杆，高约 1.05 m，立柱间距约 1.6 m；楼梯顶端平台处断开。', craft: MATLIB.steelWhite.craft, material: ['steelWhite'], object: mesh(merge(rail), M.steelWhite) });
  registerPart({ id: 'stand.stair', parent: 'stand.seating', name: `室外楼梯（2 组 × 2 部）`, basis: BASIS.USER, desc: `v9 用户确认：共两组楼梯，分别在东、西两座八人制球门背后、略偏看台中间（门中心 x ≈ ${sgTxt} m，八人制球门 x = ±${goalX.toFixed(2)} m，向中部偏 ${SG.shift} m）。每组 = 中间一樘双开栅栏玻璃门 + 门左右各一部对称楼梯：贴前墙外侧、自门边起步背离门斜上到看台前走道，各 ${nst} 级，每级高约 ${(rs * 100).toFixed(1)} cm、踏面 ${ts} m，宽约 ${SG.width} m，顶端 ${land} m 小平台；梯段下为米黄色实体楔形墙，外侧白色栏杆（形式同照片）。原东段单部楼梯与门已删除。`, craft: '现浇钢筋混凝土梯段，外墙涂料。', material: ['concrete', 'coating'],
    object: grp(mesh(merge(stair), M.concrete), mesh(merge(stW), M.coatingWarm)) });

  // —— 外墙：前墙（窗 + 门）、背立面（实墙为主）、东端墙（西端由圆角围墙兼作）——
  registerPart({ id: 'stand.shell', parent: 'stand', name: '外墙', category: '分组', basis: '用户照片' });
  const doors = groups.map(gx => [gx - D.w / 2, gx + D.w / 2]), wins = [];
  const blocked = x => doors.some(([a, b]) => x > a - 1.5 && x < b + 1.5) || flights.some(F => x > F.lo - 1.0 && x < F.hi + 1.0);
  const [wsz, whh, wy0] = C.win, wy1 = wy0 + whh;
  for (let x = x1 - C.windowEvery / 2; x > xw(zf + tw) + 1.5; x -= C.windowEvery) if (!blocked(x)) wins.push(x);
  const front = wallWithOpenings('x', zf, zf + tw, xA, x1, 0, wh - 0.25, [...doors.map(([a, b]) => ({ u0: a, u1: b, y0: 0, y1: D.h })), ...wins.map(x => ({ u0: x - wsz / 2, u1: x + wsz / 2, y0: wy0, y1: wy1 }))]);
  const trimF = [B(xA - 0.05, x1 + 0.05, wh - 0.3, wh, zf - 0.05, zf + 0.02), B(xA - 0.03, x1 + 0.03, 0, 0.35, zf - 0.03, zf + 0.02)];
  for (const x of wins) trimF.push(B(x - wsz / 2 - 0.06, x + wsz / 2 + 0.06, wy0 - 0.08, wy0, zf - 0.06, zf + 0.02));
  registerPart({ id: 'stand.front', parent: 'stand.shell', name: '前墙（米黄色，朝场内）', basis: '用户照片', desc: `首层前墙高约 ${wh} m，米黄色涂料，顶部压檐、底部浅色勒脚；一排小窗（约 ${wsz} × ${whh} m、窗台高约 ${wy0} m、间距约 ${C.windowEvery} m，照片比例估计），楼梯与门洞处不设窗。`, craft: MATLIB.coating.craft, material: ['coating'],
    object: grp(mesh(front, M.coatingWarm), mesh(merge(trimF), M.beigeTrim)) });
  // 窗贴（黑底橙色运动小人）
  const figT = sportFigTexture(), wg = [];
  wins.forEach((x, i) => { const g = new THREE.PlaneGeometry(wsz, whh); const k = i % 4, uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setX(j, (k + uv.getX(j)) / 4); g.translate(x, (wy0 + wy1) / 2, zf + 0.06); wg.push(g); });
  const figM = mat('glass', { map: figT, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide });
  registerPart({ id: 'stand.windows', parent: 'stand.shell', name: `小方窗（${wins.length} 樘，运动剪影窗贴）`, basis: '用户照片', desc: '窗玻璃贴黑底橙色运动小人剪影（跑步、篮球、足球、乒乓 4 种交替，照片可见黑底橙色小人图案）。', craft: '断桥铝窗 + 单向透视窗贴。', material: ['glass'], object: mesh(merge(wg), figM, { cast: false }) });
  // 双开栅栏玻璃门（每组一樘；西组一扇开启，便于看进室内）
  const door = [], dglass = [], lw = D.w / 2 - 0.04;
  const leaf = (xa) => { const g = []; g.push(B(xa, xa + lw, 0.05, 0.1, -0.02, 0.02), B(xa, xa + lw, D.h - 0.08, D.h - 0.03, -0.02, 0.02), B(xa, xa + lw, 1.0, 1.05, -0.02, 0.02), B(xa, xa + 0.05, 0.05, D.h - 0.03, -0.02, 0.02), B(xa + lw - 0.05, xa + lw, 0.05, D.h - 0.03, -0.02, 0.02));
    for (let x = xa + 0.12; x < xa + lw - 0.08; x += 0.1) g.push(B(x - 0.012, x + 0.012, 0.1, D.h - 0.08, -0.012, 0.012)); return merge(g); };
  const pane = (xa) => { const g = new THREE.PlaneGeometry(lw - 0.1, D.h - 0.2); g.translate(xa + lw / 2, D.h / 2, 0.035); return g; };
  doors.forEach(([dx0, dx1], gi) => {
    door.push(B(dx0 - 0.08, dx0, 0, D.h + 0.08, zf - 0.02, zf + tw + 0.02), B(dx1, dx1 + 0.08, 0, D.h + 0.08, zf - 0.02, zf + tw + 0.02), B(dx0, dx1, D.h, D.h + 0.08, zf - 0.02, zf + tw + 0.02));
    const l1 = leaf(dx0 + 0.02); l1.translate(0, 0, zf + 0.12); door.push(l1); const p1 = pane(dx0 + 0.02); p1.translate(0, 0, zf + 0.12); dglass.push(p1);
    const l2 = leaf(-lw), p2 = pane(-lw); for (const g of [l2, p2]) { if (gi === 0) g.rotateY(1.25); g.translate(dx1 - 0.02, 0, zf + 0.12); } door.push(l2); dglass.push(p2);
  });
  registerPart({ id: 'stand.door', parent: 'stand.shell', name: '入口：双开栅栏玻璃门（2 樘）', basis: BASIS.USER, desc: `v9 用户确认：每组楼梯中间一樘进入乒乓球室的双开栅栏玻璃门（净宽约 ${D.w} m、高约 ${D.h} m），不锈钢方管格栅 + 内侧玻璃；模型中西组一扇开启，便于看进乒乓球室。`, craft: MATLIB.stainless.craft, material: ['stainless', 'curtainGlass'], object: grp(mesh(merge(door), M.stainless), mesh(merge(dglass), M.curtainClear, { cast: false })) });
  // 背立面：以实墙为主（用户确认“南面大部分是墙”），少量高位通风百叶
  const back = [B(xBk, x1, 0, yPar, zb - tw, zb)], backTrim = [B(xBk, x1 + 0.05, yPar, yPar + 0.1, zb - tw - 0.05, zb + 0.05), B(xBk, x1 + 0.03, 0, 0.45, zb - 0.02, zb + 0.03), B(xBk, x1, wh - 0.1, wh + 0.05, zb - 0.02, zb + 0.04)], louv = [];
  for (let x = xBk + 5; x < x1 - 3; x += 12) { louv.push(B(x - 0.6, x + 0.6, 2.6, 3.1, zb - 0.01, zb + 0.02)); for (let y = 2.66; y < 3.08; y += 0.08) louv.push(B(x - 0.58, x + 0.58, y, y + 0.03, zb + 0.02, zb + 0.06)); }
  registerPart({ id: 'stand.back', parent: 'stand.shell', name: '背立面（朝南临街，实墙为主）', basis: '用户口述（方位经推断更正）+ 用户确认',
    desc: `用户确认：校园南边与道路、校外建筑接壤的一侧大部分是实墙；看台背立面（朝南、临崇山中路）做成以实墙为主——米黄色涂料墙面，总高约 ${yPar.toFixed(1)} m（含 ${C.backParapet} m 实体女儿墙），底部勒脚、首层顶标高处一道腰线，每隔约 12 m 一处高位通风百叶，无大开口。`, craft: MATLIB.coating.craft, material: ['coating', 'aluDark'],
    object: grp(mesh(merge(back), M.coatingWarm), mesh(merge(backTrim), M.beigeTrim), mesh(merge(louv), M.aluDark, { cast: false })) });
  const endW = [];
  { const pts = [[zf, 0], [zb, 0], [zb, yPar], [zf, wh + 1.1]], xa = x1 - tw;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: tw + 0.04, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); g.translate(xa + tw + 0.02, 0, 0); endW.push(g); }
  if (!CWg) { const pts = [[zf, 0], [zb, 0], [zb, yPar], [zf, wh + 1.1]]; const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: tw + 0.04, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(x0 + tw + 0.02, 0, 0); endW.push(g); }
  registerPart({ id: 'stand.ends', parent: 'stand.shell', name: CWg ? '东端墙（西端由圆角围墙兼作）' : '端墙（东、西）', basis: BASIS.STD, desc: `看台东端实体端墙，顶面随看台坡度（推定）。${CWg ? 'v9 用户确认：看台西端直接与西南角圆角围墙相接，该段围墙墙顶随看台坡度升高兼作西端墙。' : ''}`, craft: MATLIB.coating.craft, material: ['coating'], object: mesh(merge(endW), M.coatingWarm) });

  // —— 室内乒乓球室（看台下一层，用户确认）——
  const ix0 = xBk + 0.3 + tw, ix1 = x1 - tw, iz0 = zf + tw, iz1 = zb - tw, ych = wh - 0.3, izc = (iz0 + iz1) / 2;
  const [dx0, dx1] = doors[0], iv2 = W(dx1 - 2.5, iz0 + 0.9), it2 = W(dx1 - 16, izc + 0.6);
  registerPart({ id: 'stand.room', parent: 'stand', name: '室内乒乓球室（可进入）', category: '分组', basis: BASIS.USER,
    view: { pos: [iv2[0], 1.6, iv2[1]], target: [it2[0], 1.0, it2[1]] },
    desc: `用户确认：看台下一层是室内乒乓球室。室内净长约 ${(ix1 - ix0).toFixed(0)} m、进深约 ${(iz1 - iz0).toFixed(1)} m、净高约 ${ych.toFixed(1)} m；沿长向一字排开 ${C.tables} 张标准乒乓球台（台面长轴东西向），台间以可移动挡板分隔；红褐色运动地胶，墙面下部 1.5 m 蓝色防护软包，白色吊顶 + 条形 LED 顶灯。室内布置为推定（无室内照片）。从西组楼梯中间开启的栅栏玻璃门可进入查看；室内西端为一道隔墙（其外为看台西端与圆角墙之间的封闭空间）。`,
    craft: '首层框架结构；地面：混凝土垫层 → 自流平 → PVC 运动地胶；墙面：软包 + 乳胶漆；吊顶：轻钢龙骨铝扣板 + LED 灯。' });
  if (!M.sportFloor) M.sportFloor = mat('sportFloor', { map: retile(TEX.paint, 2), color: 0xb0453a, roughness: 0.55 });
  registerPart({ id: 'stand.room.floor', parent: 'stand.room', name: '运动地胶地面', desc: '红褐色 PVC 乒乓球专用地胶（推定颜色）。', craft: MATLIB.sportFloor.craft, material: ['sportFloor'], object: mesh(B(ix0, ix1, 0, 0.05, iz0, iz1), M.sportFloor, { cast: false }) });
  if (!M.softPad) M.softPad = mat('softPad', { map: padTexture(), roughness: 0.8 });
  const pad = [B(ix0, ix1, 0.05, 1.55, iz1 - 0.05, iz1), B(ix0, ix0 + 0.05, 0.05, 1.55, iz0, iz1), B(ix1 - 0.05, ix1, 0.05, 1.55, iz0, iz1)];
  { let a = ix0; for (const [d0, d1] of doors) { pad.push(B(a, d0 - 0.1, 0.05, 1.55, iz0, iz0 + 0.05)); a = d1 + 0.1; } pad.push(B(a, ix1, 0.05, 1.55, iz0, iz0 + 0.05)); }
  if (CWg) pad.push(B(ix0 - tw, ix0, 0, wh - 0.25, iz0, iz1));   // 室内西端隔墙
  registerPart({ id: 'stand.room.pad', parent: 'stand.room', name: '墙面防护软包', desc: '四周墙面下部 1.5 m 蓝色防护软包，约 1.2 m 一块。', craft: MATLIB.softPad.craft, material: ['softPad'], object: mesh(merge(pad), M.softPad, { cast: false }) });
  const ceil = [B(ix0, ix1, ych, ych + 0.05, iz0, iz1), B(ix0, ix1, 1.55, ych, iz1 - 0.03, iz1), B(ix0, ix0 + 0.03, 1.55, ych, iz0, iz1), B(ix1 - 0.03, ix1, 1.55, ych, iz0, iz1)], lamps = [];
  const pitch = (ix1 - ix0) / C.tables;
  for (let i = 0; i < C.tables; i++) { const cx = ix0 + pitch * (i + 0.5); for (const dz of [-1.0, 1.0]) for (const dx of [-1.6, 1.6]) lamps.push(B(cx + dx - 0.6, cx + dx + 0.6, ych - 0.05, ych, izc + dz - 0.08, izc + dz + 0.08)); }
  registerPart({ id: 'stand.room.ceiling', parent: 'stand.room', name: '吊顶、上部墙面与条形顶灯', desc: `白色吊顶（净高约 ${ych.toFixed(1)} m）与上部白色墙面；每张球台上方 4 支条形 LED 灯（夜间点亮）。`, craft: '轻钢龙骨铝扣板吊顶 + LED 条形灯。', material: ['coating', 'led'],
    object: grp(mesh(merge(ceil), M.white, { cast: false }), mesh(merge(lamps), M.ledTube, { cast: false })) });
  // 球台
  const tm = [], bm = [];
  for (let i = 0; i < C.tables; i++) { const cx = ix0 + pitch * (i + 0.5); if (cx > dx0 - 2 && cx < dx1 + 2) { /* 门口留出通道 */ } tm.push(TRS(cx, 0.05, izc)); for (const s of [-1, 1]) bm.push(TRS(cx + s * (pitch / 2 - 0.05), 0.05, izc, Math.PI / 2)); }
  const top = B(-1.37, 1.37, 0.73, 0.76, -0.7625, 0.7625);
  const lines = merge([B(-1.37, 1.37, 0.76, 0.763, -0.7625, -0.7425), B(-1.37, 1.37, 0.76, 0.763, 0.7425, 0.7625), B(-1.37, -1.35, 0.76, 0.763, -0.7625, 0.7625), B(1.35, 1.37, 0.76, 0.763, -0.7625, 0.7625), B(-1.37, 1.37, 0.76, 0.763, -0.0015, 0.0015)]);
  const frameT = merge([B(-1.1, -0.95, 0, 0.73, -0.65, -0.55), B(-1.1, -0.95, 0, 0.73, 0.55, 0.65), B(0.95, 1.1, 0, 0.73, -0.65, -0.55), B(0.95, 1.1, 0, 0.73, 0.55, 0.65), B(-1.1, 1.1, 0.12, 0.17, -0.04, 0.04), B(-1.2, 1.2, 0.66, 0.73, -0.7, -0.66), B(-1.2, 1.2, 0.66, 0.73, 0.66, 0.7),
    B(-0.02, 0.02, 0.76, 0.92, -0.93, -0.91), B(-0.02, 0.02, 0.76, 0.92, 0.91, 0.93)]);
  const netG = new THREE.PlaneGeometry(1.83, 0.1525); netG.rotateY(Math.PI / 2); netG.translate(0, 0.76 + 0.076, 0);
  { const uv = netG.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 1.83 / 0.06, uv.getY(j) * 0.1525 / 0.06); }
  if (!M.ttTop) { M.ttTop = mat('ttTable', { color: 0x1f4f9a, roughness: 0.55 }); M.ttFrame = mat('ttTable', { color: 0x2a2d31, roughness: 0.5, metalness: 0.4 }); M.ttNet = mat('net', { map: retile(TEX.net, 0.06), alphaTest: 0.3, side: THREE.DoubleSide, color: 0x22262c, roughness: 0.8 }); M.ttBar = mat('ttTable', { color: 0x9a1f2a, roughness: 0.6 }); }
  const barrier = merge([B(-0.7, 0.7, 0.05, 0.72, -0.015, 0.015), B(-0.72, -0.62, 0, 0.06, -0.15, 0.15), B(0.62, 0.72, 0, 0.06, -0.15, 0.15)]);
  const tg = grp(instanced(top, M.ttTop, tm), instanced(lines, M.white, tm, { cast: false }), instanced(frameT, M.ttFrame, tm), instanced(netG, M.ttNet, tm, { cast: false }), instanced(barrier, M.ttBar, bm));
  tg.children[3].userData.noAO = true;
  registerPart({ id: 'stand.room.tables', parent: 'stand.room', name: `乒乓球台（${C.tables} 张）与挡板`, basis: BASIS.USER, desc: `用户确认室内为乒乓球室；${C.tables} 张标准球台（2.74 × 1.525 m，台面高 0.76 m，蓝色台面、白色边线与中线、黑色球网高 15.25 cm），每台间距约 ${pitch.toFixed(1)} m，台间以红色可移动挡板分隔。张数在用户所说 6–10 张范围内取值（CONFIG.stand.tables）。`, craft: MATLIB.ttTable.craft, material: ['ttTable', 'net', 'coating'], object: tg });
  // 植树/小品避让
  const fp = [[xA - 1, zf - 1.5], [x1 + 1, zf - 1.5], [x1 + 1, zb + 0.5], [xA - 1, zb + 0.5]].map(([x, z]) => W(x, z));
  if (!north) PLAZAS.push({ poly: fp });
  NO_FILL.push(fp);
}


// ===== VENDOR: 21-city.js =====
/* ============================ 校外住宅（背景，7–25 层） ============================ */
function buildCity() {
  const id = 'city.resi';
  registerPart({ id, parent: 'zone.city', name: '校外住宅（背景）', category: '背景', basis: BASIS.PHOTO, desc: '依据：实拍照片 O001 L044 L048 L062 L064（背景）。校外西、南方向为 7–30 层住宅楼，部分为红褐色/橙色外墙（L048 L064）；此处按地图 outside_b11 轮廓及街道外侧程序布置简化体块 + 窗格贴图，仅作背景，可整体隐藏。', craft: '—' });
  const BND = cleanPoly(WP('boundary')), BND12 = offsetPoly(BND, 12);
  const A = [], Bm = [], roofs = [];
  const streetW = resamplePolyline(MAP.polys.street_west_b, 60), streetS = resamplePolyline(MAP.polys.street_south_a, 60);
  const clear = (x0, x1, z0, z1) => {
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, (z0 + z1) / 2]]) {
      if (pointInPoly(x, z, BND12)) return false;
      if (distToPolyline(x, z, MAP.polys.street_west_a) < 14 || distToPolyline(x, z, streetW) < 12) return false;
      if (distToPolyline(x, z, MAP.polys.street_south_b) < 14 || distToPolyline(x, z, streetS) < 12) return false;
    }
    return true;
  };
  const Cm = [];
  const addTower = (x, z, w, d, fl) => { const h = fl * 3, r = rand(); (r < 0.22 ? Cm : r < 0.6 ? A : Bm).push(B(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2)); roofs.push(RB(x - w / 2 - 0.3, x + w / 2 + 0.3, h, h + 1.0, z - d / 2 - 0.3, z + d / 2 + 0.3, 0.1, 1), B(x - 2, x + 2, h + 1, h + 4, z - 1.5, z + 1.5)); };
  // 西侧（黄河南大街以西）
  for (let z = -470; z < 140; z += rr(34, 46)) for (let x = -215; x > -420; x -= rr(30, 42)) {
    const w = rr(18, 34), d = rr(12, 16), fl = Math.round(rr(7, 30));
    if (clear(x - w / 2, x + w / 2, z - d / 2, z + d / 2) && rand() < 0.8) addTower(x, z, w, d, fl);
  }
  // 南侧
  for (let x = -200; x < 260; x += rr(36, 48)) for (let z = 112; z < 300; z += rr(32, 44)) {
    const w = rr(20, 36), d = rr(12, 16), fl = Math.round(rr(7, 30));
    if (clear(x - w / 2, x + w / 2, z - d / 2, z + d / 2) && rand() < 0.8) addTower(x, z, w, d, fl);
  }
  // 东侧（地图外，少量低层）
  for (let z = -380; z < 60; z += rr(40, 60)) { const x = rr(140, 200), w = rr(14, 24), d = rr(24, 40); if (clear(x - w / 2, x + w / 2, z - d / 2, z + d / 2)) addTower(x, z, w, d, Math.round(rr(6, 12))); }
  const b11 = extrudePoly(orthoSnap(cleanPoly(WP('outside_b11'))), 0, 18);
  reg(id + '.blocks', id, '住宅楼体', grp(A.length ? mesh(merge(A), M.resi) : null, Bm.length ? mesh(merge(Bm), M.resi2) : null, Cm.length ? mesh(merge(Cm), M.resi3) : null, mesh(merge(roofs), M.resiPlain), mesh(b11, M.resi)),
    { desc: `共 ${A.length + Bm.length + Cm.length + 1} 栋背景住宅（7–30 层，层高 3 m；其中 ${Cm.length} 栋为红褐/橙色外墙（L048 L064）；含地图 outside_b11 轮廓 6 层体块）。`, craft: '—', material: ['residential'] });
}


// ===== VENDOR: 22-section.js =====
/* ============================ 构造剖切样块（厚度放大示意） ============================ */
const SECTION = { layers: [], t: 0, target: 0 };
function buildSection() {
  const root = new THREE.Group(); root.position.set(...CONFIG.section.position);
  registerPart({ id: 'section', name: '构造剖面展示台', category: '区域', basis: BASIS.STD, object: root,
    desc: '位于校园东侧围墙外的展示台（非实景）。放大展示塑胶跑道、人造草坪、彩钢夹芯板墙体与石材干挂幕墙的分层构造；层厚为示意放大，非真实比例。可用“爆炸分层”拉开各层。',
    craft: '各层工艺见对应部件。' });
  const plinth = mesh(RB(-10, 16, 0, 0.3, -2.6, 2.6, 0.05), M.concrete);
  const title = makeLabel('构造剖切样块（层厚放大示意）', 0.6, { size: 44 }); title.position.set(3, 4.6, 0);
  const pg = new THREE.Group(); pg.add(plinth, title);
  registerPart({ id: 'section.base', parent: 'section', name: '展示底座', desc: '样块展示台。', craft: '—', object: pg });

  const S = 2.4, h = S / 2, y0 = 0.3;
  const defs = [
    { id: 'track', name: '塑胶跑道构造', x: -6, axis: 'y', layers: [
      { id: 'soil', name: '压实素土', mat: M.soil, t: 0.45, desc: '路基，压实度 ≥ 93 %。', craft: MATLIB.soil.craft },
      { id: 'gravel', name: '级配碎石垫层 150–250 mm', mat: M.gravel, t: 0.5, desc: '承重与排水垫层。', craft: MATLIB.gravel.craft },
      { id: 'asphalt', name: '沥青混凝土层 50–70 mm', mat: M.asphalt, t: 0.3, desc: '塑胶面层的刚性基层，要求平整、坡度准确。', craft: MATLIB.asphalt.craft },
      { id: 'epdm', name: '13 mm EPDM/聚氨酯面层', mat: M.epdm, t: 0.13, desc: '运动面层，提供弹性、防滑与耐候。', craft: MATLIB.epdm.craft },
    ] },
    { id: 'turf', name: '人造草坪构造', x: 0, axis: 'y', layers: [
      { id: 'drain', name: '压实素土 + 盲沟排水管', mat: M.soil, t: 0.55, drain: true, desc: '素土路基中设盲沟：碎石包裹 HDPE 打孔波纹管，排出渗水。', craft: MATLIB.hdpePipe.craft, keys: ['soil', 'gravel', 'hdpePipe'] },
      { id: 'base', name: '级配碎石 + 沥青（或水稳）基层', mat: M.gravel, t: 0.42, split: [M.gravel, 0.3, M.asphalt, 0.12], desc: '透水/不透水基层，按设计找坡 0.3–0.5 %。', craft: MATLIB.gravel.craft + ' ' + MATLIB.asphalt.craft, keys: ['gravel', 'asphalt'] },
      { id: 'pad', name: '弹性垫层 10–20 mm', mat: M.shockpad, t: 0.1, desc: '提升冲击吸收与脚感。', craft: MATLIB.shockpad.craft },
      { id: 'infill', name: '石英砂 + 橡胶颗粒填充', mat: M.infill, t: 0.16, desc: '稳定草丝、提供回弹。', craft: MATLIB.infill.craft },
      { id: 'blades', name: '人造草丝（含背衬）', mat: M.turf, t: 0.03, blades: true, desc: 'PE 草丝簇绒于背衬，草高约 50 mm（示意放大）。', craft: MATLIB.turf.craft, keys: ['turf'] },
    ] },
    { id: 'panel', name: '彩钢夹芯板墙体构造', x: 6, axis: 'z', layers: [
      { id: 'purlin', name: 'C 型钢墙梁/檩条', mat: M.steel, t: 0.2, purlin: true, desc: '冷弯薄壁 C 型钢，固定夹芯板并传力至钢柱。', craft: MATLIB.steel.craft },
      { id: 'inner', name: '内层钢板', mat: M.corrIn, t: 0.04, desc: '内侧压型钢板（浅波）。', craft: MATLIB.corrSteel.craft },
      { id: 'core', name: 'EPS / 岩棉芯材', mat: M.core, t: 0.3, desc: '保温隔热芯材，岩棉为 A 级不燃。', craft: MATLIB.core.craft },
      { id: 'outer', name: '外层彩钢板（竖向波纹）', mat: M.corr, t: 0.05, desc: '白色彩涂钢板，竖向波纹（与器材房墙面一致）。', craft: MATLIB.corrSteel.craft },
    ] },
    { id: 'stone', name: '石材干挂幕墙构造（主教学楼等）', x: 12, axis: 'z', layers: [
      { id: 'masonry', name: '砌体墙 / 混凝土墙', mat: M.concrete, t: 0.4, desc: '加气混凝土砌块或钢筋混凝土墙体，承托幕墙埋件。', craft: '砌体墙中设混凝土圈梁/构造柱，预埋钢板或后置化学锚栓。' },
      { id: 'insul', name: '保温层（岩棉板）', mat: M.core, t: 0.18, desc: 'A 级岩棉板 80–100 mm，锚栓 + 粘结固定，外覆防水透气膜。', craft: '粘锚结合铺贴，错缝，锚栓 ≥ 6 个/m²。' },
      { id: 'keel', name: '镀锌钢龙骨（竖向槽钢 + 横向角钢）', mat: M.steel, t: 0.2, purlin: true, desc: '竖龙骨 [8 槽钢，横龙骨 L50×5 角钢，热镀锌，与埋件焊接。', craft: '放线 → 竖龙骨焊接校正 → 横龙骨按板高安装 → 焊缝防锈。', keys: ['steel'] },
      { id: 'anchor', name: '不锈钢挂件（T 形/背栓）', mat: M.stainless, t: 0.08, anchors: true, desc: 'SUS304 不锈钢 T 形挂件或背栓，每块石材 4 点支承，可三维调节。', craft: '挂件螺栓连接横龙骨，石材开槽/背栓孔注胶后挂装。', keys: ['stainless'] },
      { id: 'stone', name: '米黄石材板 25–30 mm（板缝打胶）', mat: M.beige, t: 0.12, desc: '米黄色石材板 1200 × 600 mm，板缝 6–8 mm 打石材专用耐候胶。', craft: MATLIB.beigeStone.craft, keys: ['beigeStone'] },
    ] },
  ];
  for (const d of defs) {
    const gid = `section.${d.id}`, grp = new THREE.Group(); grp.position.x = d.x;
    registerPart({ id: gid, parent: 'section', name: d.name, category: '分组', object: grp, desc: `${d.name}（自下而上 / 自内而外分层）。` });
    const lt = makeLabel(d.name, 0.42, { size: 40 }); lt.position.set(0, d.axis === 'y' ? 3.4 : 3.2, 0); grp.add(lt);
    let acc = d.axis === 'y' ? y0 : -0.9;
    d.layers.forEach((L, i) => {
      const g = new THREE.Group();
      if (d.axis === 'y') {
        const a = acc, b = acc + L.t;
        if (L.split) { g.add(mesh(B(-h, h, a, a + L.split[1], -h, h), L.split[0]), mesh(B(-h, h, a + L.split[1], b, -h, h), L.split[2])); }
        else if (L.drain) {
          g.add(mesh(merge([B(-h, -0.3, a, b, -h, h), B(0.3, h, a, b, -h, h), B(-0.3, 0.3, a, a + 0.08, -h, h)]), M.soil));
          g.add(mesh(B(-0.3, 0.3, a + 0.08, b, -h, h), M.gravel));
          const pipe = new THREE.CylinderGeometry(0.11, 0.11, S + 0.5, 20); pipe.rotateX(Math.PI / 2); pipe.translate(0, a + 0.24, 0.25);
          g.add(mesh(pipe, M.pipe));
        } else g.add(mesh(B(-h, h, a, b, -h, h), L.mat));
        if (L.blades && BLADE_GEO) {
          const ms = [], cs = [], c = new THREE.Color(0x5a9a46);
          for (let x = -h + 0.25; x < h; x += 0.5) for (let z = -h + 0.25; z < h; z += 0.5) for (let k = 0; k < 2; k++) { ms.push(TRS(x + rr(-0.1, 0.1), b, z + rr(-0.1, 0.1), rr(0, 6.28), [1, 4.2, 1])); cs.push(c); }
          g.add(instanced(BLADE_GEO, M.turfBlade, ms, { cast: false, colors: cs }));
        }
        const lb = makeLabel(L.name, 0.26, { size: 36, left: true }); lb.position.set(h + 0.25, (a + b) / 2, h); g.add(lb);
        acc = b;
      } else {
        const a = acc, b = acc + L.t, top = y0 + S;
        if (L.anchors) {
          for (const yy of [y0 + 0.5, y0 + 1.1, y0 + 1.7]) for (const xx of [-0.7, 0, 0.7]) g.add(mesh(merge([B(xx - 0.08, xx + 0.08, yy - 0.01, yy + 0.01, a, b), B(xx - 0.08, xx + 0.08, yy, yy + 0.08, b - 0.015, b)]), M.stainless));
        } else if (L.purlin) {
          for (const yy of [y0 + 0.5, y0 + 1.8]) g.add(mesh(merge([B(-h, h, yy - 0.08, yy + 0.08, a, a + 0.015), B(-h, h, yy + 0.065, yy + 0.08, a, b), B(-h, h, yy - 0.08, yy - 0.065, a, b),
            B(-h, h, yy + 0.04, yy + 0.08, b - 0.015, b), B(-h, h, yy - 0.08, yy - 0.04, b - 0.015, b)]), M.steel));
          g.add(mesh(B(-0.08, 0.08, y0, top, a - 0.25, a), M.steel));
        } else g.add(mesh(B(-h, h, y0, top, a, b), L.mat));
        const lb = makeLabel(L.name, 0.26, { size: 36, left: true }); lb.position.set(h + 0.25, y0 + 0.4 + i * 0.5, (a + b) / 2); g.add(lb);
        acc = b + 0.0;
      }
      registerPart({ id: `${gid}.${L.id}`, parent: gid, name: L.name, category: '构造层', desc: L.desc, craft: L.craft, material: L.keys || [L.mat.userData.key], object: g });
      SECTION.layers.push({ obj: g, idx: i, axis: d.axis });
    });
  }
}
function updateSection(dt) {
  if (Math.abs(SECTION.t - SECTION.target) < 1e-4) return;
  const k = Math.min(1, dt * 4);
  SECTION.t += (SECTION.target - SECTION.t) * k;
  if (Math.abs(SECTION.t - SECTION.target) < 0.002) SECTION.t = SECTION.target;
  const e = SECTION.t * SECTION.t * (3 - 2 * SECTION.t);
  for (const L of SECTION.layers) { if (L.axis === 'y') L.obj.position.y = L.idx * 0.42 * e; else L.obj.position.z = L.idx * 0.55 * e; }
  markShadowDirty();
}


// ===== VENDOR: 23-v9.js =====
/* ============================ v9：圆角围墙 + 九宫格球门墙、操场两端满铺塑胶、器材房一带、连廊、科技楼东侧路与车棚 ============================ */
defMat('muralPaint', '墙面射门靶彩绘', '#2f7a46', '外墙弹性涂料彩绘：白色 11 人制球门框线与网格纹，门内 3×3 九宫格射门目标区，每格标分值（角上分高）。', '墙面找平 → 封闭底漆 → 弹线分格 → 外墙涂料手绘 → 罩面清漆。');
defMat('bridgeGlass', '连廊落地玻璃', '#bcd6de', '连廊两侧通高落地玻璃（Low-E 中空夹胶），竖向铝合金窗框分格；夜间室内暖光透出。', '钢桁架/钢梁连廊 → 铝合金竖框 → 中空夹胶玻璃安装 → 打胶。');

/* —— 圆角墙几何：沿地图 boundary 西边界（器材房 C 东南角以南）→ 西南角圆角 → 南边界（到圆弧切点）；中心线 + 内侧（校内）面 —— */
let _cw = null;
function cornerWallGeom() {
  if (_cw) return _cw;
  const C = CONFIG.cornerWall, BND = cleanPoly(WP('boundary')), n = BND.length, th = C.thick, R = C.r;
  const iC = BND.findIndex(([x, z]) => x < -85 && z > 45), iN = BND.findIndex(([x, z]) => x < -85 && x > -100 && z > -33 && z < -26);
  const step = ((iN + 1) % n) && BND[(iN + 1) % n][1] > BND[iN][1] ? 1 : -1;   // 从北往南的索引方向
  const at = i => BND[((i % n) + n) % n];
  const west = []; for (let i = iN; i !== iC; i = (i + step + n) % n) west.push(at(i));
  const Cn = at(iC), prev = west[west.length - 1], next = at(iC + step);
  const nrm = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l]; };
  const d1 = nrm(prev, Cn), d2 = nrm(Cn, next);
  const cosT = -(d1[0] * d2[0] + d1[1] * d2[1]), theta = Math.acos(Math.max(-1, Math.min(1, cosT))), t = R / Math.tan(theta / 2);
  const T1 = [Cn[0] - d1[0] * t, Cn[1] - d1[1] * t], T2 = [Cn[0] + d2[0] * t, Cn[1] + d2[1] * t];
  const ins = d => [d[1], -d[0]];                                   // 南行/东行线段的校内侧法向（东 / 北）
  const n1 = ins(d1), ctr = [T1[0] + n1[0] * R, T1[1] + n1[1] * R];
  const a0 = Math.atan2(T1[1] - ctr[1], T1[0] - ctr[0]), a1 = Math.atan2(T2[1] - ctr[1], T2[0] - ctr[0]);
  let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const arc = []; const NA = 28; for (let k = 0; k <= NA; k++) { const a = a0 + da * k / NA; arc.push([ctr[0] + Math.cos(a) * R, ctr[1] + Math.sin(a) * R]); }
  const start = [west[0][0], C.endZ];
  const chain = [start, ...west, ...arc];                         // 中心线（北 → 南 → 东）
  const segLen = Math.hypot(next[0] - Cn[0], next[1] - Cn[1]);
  const rIn = R - th / 2;
  const innerXAt = z => { const dz = z - ctr[1]; if (dz <= 0) return ctr[0] - rIn; if (dz >= rIn) return ctr[0]; return ctr[0] - Math.sqrt(rIn * rIn - dz * dz); };
  // 内侧面折线（逐段法向偏移）
  const inner = chain.map((p, i) => { const a = chain[Math.max(0, i - 1)], b = chain[Math.min(chain.length - 1, i + 1)], d = nrm(a, b), m = ins(d); return [p[0] + m[0] * th / 2, p[1] + m[1] * th / 2]; });
  _cw = { chain, inner, arc, T1, T2, ctr, R, rIn, iN, iC, step, tE: t / segLen, innerXAt, th, n };
  return _cw;
}
// 围墙（13-ground）跳过圆角墙替代的 boundary 段：返回 {skip:Set(段起点索引), trim:{i, t0}}（pts 为 13-ground 中的 [...BND, BND[0]] 顺序）
function cornerWallSkips() {
  if (!CONFIG.cornerWall) return null;
  const G = cornerWallGeom(), skip = new Set(), n = G.n; let trim;
  if (G.step === 1) { for (let i = G.iN; i !== G.iC; i = (i + 1) % n) skip.add(i); trim = { i: G.iC, t0: G.tE, t1: 1 }; }
  else { for (let i = G.iC; i !== G.iN; i = (i + 1) % n) skip.add(i); trim = { i: (G.iC - 1 + n) % n, t0: 0, t1: 1 - G.tE }; }
  return { skip, trim, pt: G.chain[1] };
}
// 带斜顶的墙段（中心线 a→b，厚 th，底 y0，两端顶高 ha / hb）
function slopedWallSeg(a, b, th, y0, ha, hb, ext = 0.02) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), g = B(-L / 2 - ext, L / 2 + ext, y0, 1e4, -th / 2, th / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 1e3) { const u = (p.getX(i) + L / 2) / L; p.setY(i, ha + (hb - ha) * Math.min(1, Math.max(0, u))); }
  g.computeVertexNormals(); g.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); g.translate((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); return g;
}

/* —— 九宫格球门墙绘 —— */
function goalMuralTexture(Wm, Hm, G) {
  const ppm = 120, c = cnv(Math.round(Wm * ppm), Math.round(Hm * ppm)), x = c.getContext('2d'), W = c.width, H = c.height;
  const X = m => (m + Wm / 2) * ppm, Y = m => H - m * ppm;            // 以球门中心线为 x=0、地面为 y=0
  x.clearRect(0, 0, W, H);
  // 门内底色（深绿）+ 九宫格
  const gw = G.width, gh = G.height, cw = gw / 3, ch = gh / 3;
  x.fillStyle = 'rgba(28,92,58,0.94)'; x.fillRect(X(-gw / 2), Y(gh), gw * ppm, gh * ppm);
  const tint = s => s >= 10 ? 'rgba(214,48,40,0.88)' : s >= 8 ? 'rgba(240,128,30,0.88)' : s >= 5 ? 'rgba(242,196,40,0.82)' : s >= 3 ? 'rgba(52,130,200,0.78)' : s >= 2 ? 'rgba(90,170,220,0.7)' : 'rgba(255,255,255,0.18)';
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const s = G.scores[r][k], x0 = X(-gw / 2 + k * cw), y0 = Y(gh - r * ch); x.fillStyle = tint(s); x.fillRect(x0 + 6, y0 + 6, cw * ppm - 12, ch * ppm - 12); }
  // 网格纹
  x.strokeStyle = 'rgba(255,255,255,0.32)'; x.lineWidth = 2;
  for (let m = -gw / 2; m <= gw / 2 + 1e-6; m += 0.2) { x.beginPath(); x.moveTo(X(m), Y(gh)); x.lineTo(X(m), Y(0)); x.stroke(); }
  for (let m = 0; m <= gh + 1e-6; m += 0.2) { x.beginPath(); x.moveTo(X(-gw / 2), Y(m)); x.lineTo(X(gw / 2), Y(m)); x.stroke(); }
  // 九宫格分隔线（白色粗线）
  x.strokeStyle = '#ffffff'; x.lineWidth = 10;
  for (const k of [1, 2]) { x.beginPath(); x.moveTo(X(-gw / 2 + k * cw), Y(gh)); x.lineTo(X(-gw / 2 + k * cw), Y(0)); x.stroke(); x.beginPath(); x.moveTo(X(-gw / 2), Y(k * ch)); x.lineTo(X(gw / 2), Y(k * ch)); x.stroke(); }
  // 分值
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const s = G.scores[r][k], cx = X(-gw / 2 + (k + 0.5) * cw), cy = Y(gh - (r + 0.5) * ch);
    x.font = `900 ${Math.round(ch * ppm * (s >= 10 ? 0.62 : 0.56))}px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
    x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,0.45)'; x.strokeText(String(s), cx, cy + 4); x.fillStyle = '#ffffff'; x.fillText(String(s), cx, cy + 4); }
  // 门框（白色，宽 12 cm）+ 地线
  const pw = 0.12 * ppm; x.fillStyle = '#ffffff';
  x.fillRect(X(-gw / 2) - pw, Y(gh) - pw, pw, gh * ppm + pw); x.fillRect(X(gw / 2), Y(gh) - pw, pw, gh * ppm + pw); x.fillRect(X(-gw / 2) - pw, Y(gh) - pw, gw * ppm + 2 * pw, pw);
  x.fillRect(X(-Wm / 2 + 0.1), Y(0.06), (Wm - 0.2) * ppm, 0.06 * ppm);
  // 标题
  x.font = `700 ${Math.round(0.3 * ppm)}px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`; x.fillStyle = '#1d5a3a'; x.fillText('射门挑战 · 九宫格', X(0), Y(gh + 0.42));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t;
}

/* —— 西南角圆角墙 + 墙绘 + 墙端钢丝网（与器材房 C 之间的空隙）—— */
function buildCornerWall() {
  const C = CONFIG.cornerWall; if (!C) return;
  const G = cornerWallGeom(), S = STAND_INFO, H = C.height, th = C.thick;
  const topAt = (x, z) => (S.topAt && x < S.x1 + 0.5 && z >= S.zf - 0.05 && z <= S.zb + 0.4) ? Math.max(H, S.topAt(Math.min(z, S.zb))) : H;
  const body = [], cap = [];
  for (let i = 0; i < G.chain.length - 1; i++) { const a = G.chain[i], b = G.chain[i + 1];
    const ha = topAt(a[0], a[1]), hb = topAt(b[0], b[1]);
    body.push(slopedWallSeg(a, b, th, 0, ha, hb)); cap.push(slopedWallSeg(a, b, th + 0.06, Math.min(ha, hb) - 0.08, ha + 0.06, hb + 0.06, 0.035)); }
  // 墙端收头（北端）
  const e = G.chain[0];
  registerPart({ id: 'ground.cornerWall', parent: 'zone.ground', name: '西南角圆角围墙（高墙，无壁柱）', category: '构筑物', basis: BASIS.USER,
    desc: `用户确认：看台最西端没有空地，直接与围墙相接；围墙在操场西南角以圆角拐过来（圆角半径约 ${C.r} m，推定），沿西边界一直连到篮球场旁的器材房 C。这段墙比其他围墙更高（约 ${H} m），墙面平整、没有凸出壁柱（米黄色外墙涂料 + 浅灰压顶）；与看台相接的一段墙顶随看台坡度升高，兼作看台西端墙。墙北端距器材房东南角约 ${Math.hypot(e[0] - (polyBBox(WP(CONFIG.unknowns.C.poly)).x1), e[1] - polyBBox(WP(CONFIG.unknowns.C.poly)).z1).toFixed(1)} m，空隙用 ${C.fenceH} m 高钢丝网封住。走向沿地图 boundary 西边界（北端由地图 z ≈ −29.9 m 处的墙角向北延长到 z ≈ ${C.endZ} m，延长段为推定）。`,
    craft: '条形基础 → 砖砌/砌块墙身（内设构造柱，不外凸）→ 水泥砂浆抹灰找平 → 外墙涂料；石材压顶。', material: ['coating', 'stone'],
    object: grp(mesh(merge(body), M.coatingWarm), mesh(merge(cap), M.grayStone)) });
  // 九宫格球门墙绘：画在 iN 段（器材房以南第一段）墙面内侧
  const GW = CONFIG.goalWall;
  if (GW) {
    const Wm = GW.width + 1.3, Hm = GW.height + 0.75, z = GW.z;
    const seg = [G.chain[1], G.chain[2]], u = (z - seg[0][1]) / (seg[1][1] - seg[0][1]), xm = seg[0][0] + (seg[1][0] - seg[0][0]) * u + th / 2 + 0.012;
    const g = new THREE.PlaneGeometry(Wm, Hm); g.rotateY(Math.PI / 2); g.translate(xm, Hm / 2 + 0.02, z);
    const m = mat('muralPaint', { map: goalMuralTexture(Wm, Hm, GW), transparent: true, alphaTest: 0.02, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const sc = GW.scores, cellTxt = `上排 ${sc[0].join(' / ')}，中排 ${sc[1].join(' / ')}，下排 ${sc[2].join(' / ')}`;
    registerPart({ id: 'ground.goalWall', parent: 'ground.cornerWall', name: '墙绘：11 人制球门 + 九宫格射门靶', basis: '用户口述 + 推定分值',
      view: { pos: [xm + 11, 1.7, z + 1.5], target: [xm, 1.6, z] },
      desc: `用户口述：靠近器材房那段墙面画有一个 11 人制足球门（${GW.width} × ${GW.height} m 白色门框线 + 网格纹），门内划成 3×3 九宫格射门目标区，每格标分值，角上分高。分值为推定默认值（CONFIG.goalWall.scores）：${cellTxt}；角格红/橙、上中黄、两侧蓝、下中浅蓝、正中留白。墙绘中心约 z = ${z} m，面向操场（东）。`,
      craft: MATLIB.muralPaint.craft, material: ['muralPaint'], object: mesh(g, m, { cast: false }) });
  }
  // 墙端与器材房之间空隙：约 2 m 高钢丝网（立柱 + 钢丝网）
  const sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly)))), a = [e[0] - th / 2, e[1]], b = [sb.x1 - 0.02, sb.z1 - 0.02], fh = C.fenceH;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), p = planeGeoM(L, fh - 0.1); p.rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])); p.translate((a[0] + b[0]) / 2, fh / 2, (a[1] + b[1]) / 2);
  const posts = [cyl(0.04, 0.04, fh, a[0], 0, a[1], 8), cyl(0.04, 0.04, fh, b[0], 0, b[1], 8), tube([a[0], fh, a[1]], [b[0], fh, b[1]], 0.025, 6), tube([a[0], 0.1, a[1]], [b[0], 0.1, b[1]], 0.02, 6)];
  const fm = mesh(p, M.fence, { receive: false }); fm.userData.noAO = true;
  registerPart({ id: 'ground.cornerWall.gapFence', parent: 'ground.cornerWall', name: `墙端—器材房空隙钢丝网（约 ${L.toFixed(1)} m 宽、${fh} m 高）`, basis: BASIS.USER,
    desc: `用户确认：器材房与旁边围墙之间有 1–2 m 宽的空隙，用一道约 ${fh} m 高的铁丝网拦住（钢管立柱 + 绿色浸塑钢丝网，上下横杆）。`, craft: MATLIB.fencemesh.craft, material: ['fencemesh'], object: grp(fm, mesh(merge(posts), M.fencePost)) });
}

/* —— 操场东、西两端（及看台一带）满铺红色塑胶到墙根；器材房一带无植物；大理石贴砖矮墙 —— */
function endRubberPoly() {
  const out = [], { R8, R0 } = TK, TO = TRACK_OUTLINE;
  // 内边：跑道外轮廓（北直道顶边除外），自北直道西端 → 西弯道 → 南直道 → 东弯道 → 北直道东端
  for (let i = 1; i < TO.length; i++) out.push(TO[i]); out.push(TO[0]);
  // 外边：网球场 K 平台南缘 → 东围墙 → 南围墙 → 西南角圆角墙 → 西围墙 → 墙端/钢丝网 → 器材房东墙 → 矮墙 → 主楼前平台西缘台阶脚
  const K = CONFIG.sites.K.box, BND = cleanPoly(WP('boundary'));
  const ei = BND.findIndex(([x, z]) => x > 90 && z > 45), eN = BND.findIndex(([x, z]) => x > 90 && x < 93 && z < -70 && z > -80);
  const eA = BND[ei], eB = BND[eN], ex = z => eA[0] + (eB[0] - eA[0]) * (z - eA[1]) / (eB[1] - eA[1]) - CONFIG.southWall.thick / 2 - 0.02;
  const G = cornerWallGeom(), sZ = x => G.T2[1] + (eA[1] - G.T2[1]) * (x - G.T2[0]) / (eA[0] - G.T2[0]) - G.th / 2 - 0.02;
  const xE = TO[0][0];
  out.push([K.x0, -R8], [K.x0, K.z1], [ex(K.z1), K.z1], [ex(eA[1] - 0.2), sZ(ex(eA[1] - 0.2))]);
  const inn = G.inner.slice().reverse();            // 内侧面：东（切点）→ 圆弧 → 西墙 → 北端
  for (const p of inn) out.push(p);
  const sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly))));
  const Z = westZone(), FP = CONFIG.frontPlatform, xStep = FP.xWest - (FP.westSteps - 1) * FP.tread;
  out.push([G.chain[0][0] - G.th / 2, G.chain[0][1] - 0.05], [sb.x1, sb.z1], [sb.x1, sb.z0], [Z[6][0], Z[6][1]], [xStep, Z[5][1]], [xStep, -R8]);
  return out;
}
function buildEndRubber() {
  if (!CONFIG.endRubber) return;
  const poly = endRubberPoly(), y = CONFIG.endRubber.y;
  PLAZAS.push({ poly });
  registerPart({ id: 'ground.endRubber', parent: 'zone.sport', name: '操场两端与看台一带满铺红色塑胶', category: '场地', basis: BASIS.USER,
    desc: '用户确认：操场东、西两端（跑道半圆区以外）一直到围墙墙根全部直接铺红色塑胶，原有灰色道路/铺装、草地、树木、灌木全部取消；看台前后、看台与南围墙之间同样为塑胶硬地（v9 用户确认：操场南面没有任何植物）。范围：西至西南角圆角墙、北至器材房 C 东墙与大理石矮墙（篮球场柏油区分界）及主楼前平台西缘台阶脚，东至东围墙、北至网球场 K 平台南侧壁。面层略低于跑道面，与跑道塑胶连续。',
    craft: MATLIB.epdm.craft, material: ['epdm'], object: mesh(polyFlat(poly, y), M.epdm, { cast: false }) });
  // 器材房 C 一带：墙后夹角空地硬化（无植物）
  const G = cornerWallGeom(), sb = polyBBox(orthoSnap(cleanPoly(WP(CONFIG.unknowns.C.poly)))), w0 = G.chain[0], w1 = G.chain[1];
  const pocket = [[sb.x0, sb.z1], [sb.x1, sb.z1], [w0[0] - G.th / 2, w0[1]], [w1[0] - G.th / 2, w1[1] - 0.25], [sb.x0, w1[1] - 0.6]];
  const corner = [G.T1, ...G.arc, [G.T1[0] - 1, G.T2[1] + 1]];
  PLAZAS.push({ poly: pocket }, { poly: [[sb.x0 - 4, sb.z0 - 4], [-84, sb.z0 - 4], [-84, -28], [sb.x0 - 4, -28]] }, { poly: [[G.T1[0] - 2, G.T1[1]], [G.T2[0], G.T1[1]], [G.T2[0], G.T2[1] + 2], [G.T1[0] - 2, G.T2[1] + 2]] });
  NO_FILL.push(pocket, corner);
  registerPart({ id: 'ground.shedPocket', parent: 'ground.endRubber', name: '器材房南侧墙后空地（硬化）', basis: BASIS.STD,
    desc: '用户确认器材房一带没有任何植物：器材房南山墙与围墙之间、新墙段背后的夹角空地改为水泥硬化地面（推定）。', craft: MATLIB.concrete.craft, material: ['concrete'], object: mesh(polyFlat(pocket, 0.004), M.concrete, { cast: false }) });
  // 大理石贴砖矮墙：器材房 C 东北角 → 低区边缘 → 平台西缘台阶脚；留开口接 0.5 m 缓坡
  const LW = CONFIG.lowWall, D = CONFIG.westLow ? CONFIG.westLow.d : 0, Z = westZone(), FP = CONFIG.frontPlatform, xStep = FP.xWest - (FP.westSteps - 1) * FP.tread;
  const line = [[sb.x1, sb.z0 + 0.05], [Z[6][0], Z[6][1]], [xStep, Z[5][1]]], [ox, ow] = LW.opening, wg = [], cg = [];
  for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1];
    const parts = (Math.abs(a[1] - b[1]) < 0.01 && ox > Math.min(a[0], b[0]) && ox < Math.max(a[0], b[0])) ? [[a, [ox + ow / 2 * Math.sign(a[0] - b[0]), a[1]]], [[ox - ow / 2 * Math.sign(a[0] - b[0]), a[1]], b]] : [[a, b]];
    for (const [p, q] of parts) { if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05) continue; wg.push(slopedWallSeg(p, q, LW.thick, -D, LW.h, LW.h, 0)); cg.push(slopedWallSeg(p, q, LW.thick + 0.06, LW.h - 0.02, LW.h + 0.05, LW.h + 0.05, 0.03)); } }
  registerPart({ id: 'ground.lowWall', parent: 'ground.endRubber', name: '大理石贴砖矮墙（篮球场柏油区 / 操场塑胶区分界）', basis: BASIS.USER,
    desc: `用户确认：从器材房 C 朝篮球场一侧延伸出一道膝盖高（塑胶面以上约 ${LW.h} m，柏油侧约 ${(LW.h + D).toFixed(2)} m）的大理石贴砖矮墙，作为篮球场柏油区（低 ${D} m）与操场塑胶区的分界，矮墙只在西段；东端紧贴主楼前平台西缘台阶处留约 ${ow} m 宽开口进入操场（用户更正：口在绿色平台一边，不在墙中间），开口处为 ${CONFIG.westLow ? CONFIG.westLow.slope : 0.5} m 长缓坡（与原缓坡衔接）。`,
    craft: '混凝土矮墙 → 仿大理石面砖湿贴/干挂 → 石材压顶。', material: ['marble', 'stone'], object: grp(mesh(merge(wg), M.marble), mesh(merge(cg), M.grayStone)) });
}

/* —— 网球场北门 → 主楼东端 → 科技楼东侧柏油路 + 沿东围墙自行车棚（用户确认）—— */
function buildEastLane() {
  const E = CONFIG.eastLane; if (!E) return;
  const BND = cleanPoly(WP('boundary')), ia = BND.findIndex(([x, z]) => x > 62 && x < 66 && z < -78 && z > -80), A = BND[ia];
  const nb = [BND[(ia + 1) % BND.length], BND[(ia - 1 + BND.length) % BND.length]].find(p => p[1] < -200);
  const wx = z => A[0] + (nb[0] - A[0]) * (z - A[1]) / (nb[1] - A[1]) - CONFIG.southWall.thick / 2 - 0.05;   // 东围墙内侧面 x
  const K = CONFIG.sites.K, dN = (K.doors || []).find(d => d.side === 'n'), gx = dN ? dN.at : 61.5, tp = polyBBox(WP('科技楼'));
  const main = [[gx, K.box.z0 - 0.6], [gx, -95.5], [57.4, -99.8], [57.0, -114.0]];
  const lane = [[57.0, -114.0], [(60.8 + wx(-118.8)) / 2 + 0.05, -118.8], [(tp.x1 - 0.7 + wx(tp.z0)) / 2, tp.z0 + 0.5]];
  const roads = [ribbon(main, E.w, 0.025), ribbon(lane, E.wNarrow, 0.025)];
  const kerb = [];
  for (const [pl, w] of [[main.slice(0, 2), E.w]]) for (const s of [-1, 1]) { const op = offsetPolyline(pl, s * (w / 2 + 0.06)); for (let i = 0; i < op.length - 1; i++) { const a = op[i], b = op[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; kerb.push(edgeBox(a, b, n, -0.07, 0.07, -0.05, 0.13, 0)); } }
  const band = (pl, w) => [...offsetPolyline(pl, w / 2), ...offsetPolyline(pl, -w / 2).reverse()];
  for (const [pl, w] of [[main, E.w + 3], [lane, E.wNarrow + 2]]) { PLAZAS.push({ poly: band(pl, w) }); NO_TREE.push(...pl.map(p => ({ c: p, r: 4 }))); }
  for (let z = main[0][1]; z > lane[2][1]; z -= 4) NO_TREE.push({ c: [wx(z) - 2.5, z], r: 3.5 });
  registerPart({ id: 'ground.eastLane', parent: 'zone.ground', name: '网球场北门—科技楼东侧柏油路', category: '道路', basis: BASIS.USER,
    desc: `用户确认：网球场北侧网门外接一条柏油路，沿主教学楼东端与东围墙之间的通道向北，经主楼东北侧开阔地并入道路 path15（连廊下穿过），再沿科技楼东侧与东围墙之间向北（方位按几何推断）。路宽约 ${E.w} m；地图上科技楼东墙到东围墙只有约 ${(wx(tp.z0) - tp.x1).toFixed(1)}–${(wx(-118.8) - 60.8).toFixed(1)} m，科技楼东侧段只能做到约 ${E.wNarrow} m 宽（与用户所说“几米宽”有出入，待确认地图或建筑轮廓）。`,
    craft: MATLIB.roadAsphalt.craft, material: ['roadAsphalt', 'kerb'], object: grp(mesh(merge(roads), M.roadAsphalt, { cast: false }), mesh(merge(kerb), M.kerb, { cast: false })) });
  // —— 自行车棚：沿东围墙，单坡轻钢顶棚（高边朝路）——
  const S = E.shed, z0 = S.z1, z1 = S.z0, xb = Math.min(wx(z0), wx(z1)) - 0.05, xf = xb - S.depth, [hl, hh] = S.h;
  const posts = [], roof = [], rack = [];
  const nb2 = Math.max(2, Math.round((z0 - z1) / 3));
  for (let k = 0; k <= nb2; k++) { const z = z1 + (z0 - z1) * k / nb2; posts.push(B(xf - 0.05, xf + 0.05, 0, hh, z - 0.05, z + 0.05), B(xb - 0.25, xb - 0.15, 0, hl, z - 0.05, z + 0.05), slopedWallSeg([xf, z], [xb - 0.1, z], 0.08, hh - 0.25, hh - 0.02, hl - 0.02, 0)); }
  const roofG = B(xf - 0.45, xb + 0.05, 0, 0.04, z1 - 0.3, z0 + 0.3), rp = roofG.attributes.position;
  for (let i = 0; i < rp.count; i++) { const u = (rp.getX(i) - (xf - 0.45)) / (xb + 0.5 - xf); rp.setY(i, rp.getY(i) + hh + 0.02 + (hl - hh) * u); }
  roofG.computeVertexNormals(); roof.push(roofG);
  rack.push(tube([xb - 0.6, 0.32, z1 + 0.3], [xb - 0.6, 0.32, z0 - 0.3], 0.025, 6), tube([xb - 0.6, 0.05, z1 + 0.3], [xb - 0.6, 0.05, z0 - 0.3], 0.03, 6));
  const bikes = [], cols = [], pal = [0x1f3c7a, 0x2a2a2a, 0xb23a2e, 0x4f7f4a, 0xd0d0d0, 0x3a6fb0, 0x6b4b8a];
  const nBike = S.bikes, gap = (z0 - z1 - 1.0) / nBike;
  for (let k = 0; k < nBike; k++) { if (k % 9 === 4) continue; const z = z1 + 0.5 + gap * (k + 0.5);
    rack.push(tube([xb - 0.6, 0.05, z], [xb - 0.6, 0.55, z], 0.018, 5));
    bikes.push(TRS(xb - 0.6 - 0.15 + rr(-0.06, 0.06), 0, z, Math.PI + rr(-0.04, 0.04))); cols.push(new THREE.Color(pal[(k * 5) % pal.length])); }
  // 自行车（沿 x 长约 1.7 m）
  const wh = r => { const g = new THREE.TorusGeometry(0.33, 0.022, 5, 18); g.translate(r, 0.35, 0); return g; };
  const bikeG = merge([wh(-0.52), wh(0.52), tube([-0.52, 0.35, 0], [-0.05, 0.38, 0], 0.018, 5), tube([-0.05, 0.38, 0], [-0.12, 0.85, 0], 0.02, 5), tube([-0.12, 0.85, 0], [0.38, 0.82, 0], 0.02, 5),
    tube([-0.05, 0.38, 0], [0.38, 0.82, 0], 0.022, 5), tube([0.38, 0.82, 0], [0.52, 0.35, 0], 0.018, 5), tube([0.38, 0.82, 0], [0.33, 1.0, 0], 0.018, 5), tube([0.33, 1.0, -0.26], [0.33, 1.0, 0.26], 0.015, 5),
    tube([-0.52, 0.35, 0], [-0.12, 0.85, 0], 0.014, 5), RB(-0.24, 0.0, 0.88, 0.94, -0.07, 0.07, 0.02, 1)]);
  if (!M.bikePaint) M.bikePaint = mat('steelPaint', { color: 0xffffff, roughness: 0.45, metalness: 0.4 });
  registerPart({ id: 'ground.bikeShed', parent: 'ground.eastLane', name: `自行车棚（沿东围墙，约 ${(z0 - z1).toFixed(0)} m）`, basis: BASIS.USER,
    view: { pos: [xf - 7, 2.0, z1 - 6], target: [xb - 1, 1.2, (z0 + z1) / 2] },
    desc: `用户确认：科技楼东侧与东围墙之间的路边有一个自行车棚，沿墙布置。做法（推定）：单坡轻钢顶棚，高边朝路约 ${hh} m、靠墙约 ${hl} m，进深约 ${S.depth} m，长约 ${(z0 - z1).toFixed(0)} m；钢管立柱约 3 m 一跨，压型钢板屋面；地面一排镀锌钢管车架，停放 ${bikes.length} 辆自行车（实例）。地图上科技楼东侧过窄，车棚落在主楼东北侧—科技楼东南角外开阔段（z ≈ ${z1.toFixed(0)}…${z0.toFixed(0)} m）。`,
    craft: '独立基础 → 钢管柱/钢梁 → C 型钢檩条 → 压型钢板屋面；车架膨胀螺栓固定。', material: ['steelPaint', 'corrSteel', 'galv'],
    object: grp(mesh(merge(posts), M.steelPaint), mesh(merge(roof), M.corr), mesh(merge(rack), M.galv), instanced(bikeG, M.bikePaint, bikes, { colors: cols })) });
  PLAZAS.push({ poly: [[xf - 1, z1 - 1], [xb + 0.3, z1 - 1], [xb + 0.3, z0 + 1], [xf - 1, z0 + 1]] });
}

/* —— 主教学楼三楼 → 科技楼 悬空连廊（用户确认）—— */
function buildBridge() {
  const Bc = CONFIG.bridge; if (!Bc) return;
  const mfh = CONFIG.buildings.main.fh, y0 = (Bc.mainFloor - 1) * mfh + (FRONT_PLAT.H0 || 0), h = Bc.h;
  const xa = Bc.x - Bc.w / 2, xb = Bc.x + Bc.w / 2;
  const mp = WP('主教学楼'), tp = WP('科技楼');
  // 主楼北墙 / 科技楼南墙在连廊中心 x 处的 z
  const zAt = (P, pick) => { let best = null; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[0] - Bc.x) * (b[0] - Bc.x) > 0 || a[0] === b[0]) continue; const z = a[1] + (b[1] - a[1]) * (Bc.x - a[0]) / (b[0] - a[0]); if (best === null || pick(z, best)) best = z; } return best; };
  const zM = zAt(mp, (z, b) => z < b) + 0.3, zT = zAt(tp, (z, b) => z > b) - 0.3;   // 主楼最北墙、科技楼最南墙（各伸入楼体 0.3 m）
  const za = Math.min(zM, zT), zb = Math.max(zM, zT);
  const stone = [B(xa - 0.15, xb + 0.15, y0 - 0.7, y0, za, zb), B(xa - 0.25, xb + 0.25, y0 + h, y0 + h + 0.6, za, zb), B(xa - 0.15, xb + 0.15, y0 - 0.72, y0 - 0.66, za, zb)];
  const frame = [], glass = [], led = [], floor = [B(xa, xb, y0, y0 + 0.03, za, zb)];
  const n = Math.max(2, Math.round((zb - za) / 1.5));
  for (const x of [xa, xb]) {
    for (let k = 0; k <= n; k++) { const z = za + (zb - za) * k / n; frame.push(B(x - 0.06, x + 0.06, y0, y0 + h, z - 0.04, z + 0.04)); }
    for (const y of [y0 + 0.06, y0 + h - 0.06]) frame.push(B(x - 0.07, x + 0.07, y - 0.05, y + 0.05, za, zb));
    const g = new THREE.PlaneGeometry(zb - za, h - 0.1); g.rotateY(Math.PI / 2); g.translate(x, y0 + h / 2, (za + zb) / 2); glass.push(g);
  }
  for (let z = za + 1; z < zb - 0.5; z += 2) led.push(B(Bc.x - 0.6, Bc.x + 0.6, y0 + h - 0.06, y0 + h - 0.02, z - 0.08, z + 0.08));
  const ceil = B(xa + 0.05, xb - 0.05, y0 + h - 0.03, y0 + h, za, zb);
  if (!M.bridgeGlass) M.bridgeGlass = nightEmissive(mat('bridgeGlass', { color: 0xc6dde3, transparent: true, opacity: 0.4, roughness: 0.04, metalness: 0.25, depthWrite: false, side: THREE.DoubleSide, emissive: 0xffc27a }), 0.0, 0.55);
  if (!M.bridgeLed) M.bridgeLed = nightEmissive(mat('led', { color: 0xf6f1e6, emissive: 0xffd49a, roughness: 0.3 }), 0.1, 2.6);
  const gm = mesh(merge(glass), M.bridgeGlass, { cast: false }); gm.userData.noAO = true;
  registerPart({ id: 'b.bridge', parent: 'zone.teach', name: '主教学楼—科技楼悬空连廊', category: '建筑', basis: BASIS.USER,
    view: { pos: [Bc.x + 10, 1.7, zb + 8], target: [Bc.x, y0 + 1.5, (za + zb) / 2] },
    desc: `用户确认：主教学楼三楼伸出一条悬空连廊连到科技楼（两楼最接近处：主楼北凸出部与科技楼南侧之间，地图约 x 653–702 / y 821–838 一带；原地图在此处画成连接体，已改为科技楼主体 + 悬空连廊）。连廊宽约 ${Bc.w} m（推定）、跨度约 ${(zb - za).toFixed(1)} m，楼面标高约 ${y0.toFixed(2)} m（主楼三楼楼面；主楼随前平台抬高 ${(FRONT_PLAT.H0 || 0)} m），净高约 ${h} m；两侧通高落地玻璃（竖向铝合金窗框约 ${((zb - za) / n).toFixed(1)} m 一格），顶板与底板浅色石材饰面；下方为正常柏油路面（道路 path15 从连廊下穿过），无落地立柱，荷载由两端楼体承担。夜间连廊内暖光透出。`,
    craft: '两端楼体预埋件/牛腿 → 钢桁架（或钢梁）连廊主体 → 压型钢板组合楼板 → 铝合金竖框 + Low-E 中空夹胶玻璃 → 顶、底板铝板/石材饰面。', material: ['bridgeGlass', 'beigeStone', 'aluDark', 'led'] });
  registerPart({ id: 'b.bridge.shell', parent: 'b.bridge', name: '顶板、底板（浅色石材饰面）', basis: BASIS.USER, desc: '连廊顶板与底板外包浅色石材/铝板饰面，底面离地约一层半到两层高（三楼楼面标高）。', craft: MATLIB.beigeStone ? MATLIB.beigeStone.craft : '', object: mesh(merge(stone), M.beigeTrim) });
  registerPart({ id: 'b.bridge.glass', parent: 'b.bridge', name: '两侧落地玻璃与竖向窗框', basis: BASIS.USER, desc: '两侧通高落地玻璃 + 竖向铝合金窗框、上下横框。夜间透出暖光。', craft: MATLIB.bridgeGlass.craft, material: ['bridgeGlass', 'aluDark'], object: grp(gm, mesh(merge(frame), M.aluDark)) });
  registerPart({ id: 'b.bridge.interior', parent: 'b.bridge', name: '连廊室内（地面、吊顶与灯带）', basis: BASIS.STD, desc: '浅色石材地面、白色吊顶、居中条形暖光灯（夜间点亮）。', craft: '石材地面；铝扣板吊顶 + LED 灯。', material: ['granite', 'coating', 'led'],
    object: grp(mesh(merge(floor), M.granite, { cast: false }), mesh(ceil, M.white, { cast: false }), mesh(merge(led), M.bridgeLed, { cast: false })) });
}
// 科技楼：去掉地图中伸向主楼的连接体（改为悬空连廊）
function techPolyNoBump() {
  const P = WP('科技楼'), mb = polyBBox(WP('主教学楼'));
  const out = P.filter(([x, z]) => !(z > mb.z0 + 2 && z < -100));   // 删除伸到主楼北墙（z ≈ −108）的两个点
  return out;
}

/* —— v11：艺术楼与 H 之间通向东侧小区的柏油路 + 东围墙双开铁艺门（用户确认存在；位置、尺寸推定）—— */
function buildEastGate() {
  const E = CONFIG.eastGate, G = eastGateGeom(); if (!E || !G) return;
  const { c, t, o } = G, lw = E.leafW, h = E.h, ps = E.post, pH = E.postH;
  const basisM = new THREE.Matrix4().makeBasis(new THREE.Vector3(t[0], 0, t[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(o[0], 0, o[1])).setPosition(c[0], 0, c[1]);
  const L = g => { g.applyMatrix4(basisM); return g; };   // 局部：x 沿墙、y 向上、z 朝校外
  // 门柱（砖砌 + 压顶，与围墙砖柱同材质）
  const posts = [], caps = [];
  for (const s of [-1, 1]) { const u = s * (lw + ps / 2);
    posts.push(L(RB(u - ps / 2, u + ps / 2, 0, pH, -ps / 2, ps / 2, 0.03, 1)));
    caps.push(L(RB(u - ps / 2 - 0.06, u + ps / 2 + 0.06, pH, pH + 0.12, -ps / 2 - 0.06, ps / 2 + 0.06, 0.02, 1)), L(RB(u - 0.12, u + 0.12, pH + 0.12, pH + 0.3, -0.12, 0.12, 0.04, 1))); }
  // 两扇铁艺门：外框 + 上中下横档 + 竖向圆钢栏杆（间距约 0.12 m）+ 栏杆顶矛尖；关闭状态，中缝 2 cm
  const iron = [], tips = [], y0 = 0.08;
  for (const s of [-1, 1]) {
    const u0 = s < 0 ? -lw + 0.01 : 0.01, u1 = s < 0 ? -0.01 : lw - 0.01;
    iron.push(L(B(u0, u0 + 0.06, y0, h, -0.03, 0.03)), L(B(u1 - 0.06, u1, y0, h, -0.03, 0.03)));                    // 边框竖料
    for (const [ya, yb] of [[y0, y0 + 0.06], [h * 0.5 - 0.03, h * 0.5 + 0.03], [h - 0.18, h - 0.12]]) iron.push(L(B(u0, u1, ya, yb, -0.025, 0.025)));   // 横档
    const n = Math.round((u1 - u0 - 0.12) / 0.12);
    for (let k = 1; k < n; k++) { const u = u0 + 0.06 + (u1 - u0 - 0.12) * k / n; iron.push(L(B(u - 0.011, u + 0.011, y0, h + 0.02, -0.011, 0.011)));
      const cg = new THREE.ConeGeometry(0.03, 0.11, 4); cg.translate(u, h + 0.075, 0); tips.push(L(cg)); }
    for (const yc of [h * 0.25, h * 0.75]) { const ring = new THREE.TorusGeometry(0.13, 0.012, 4, 16); ring.translate((u0 + u1) / 2, yc + 0.0, 0); iron.push(L(ring)); }   // 横档间圆环装饰
    for (const yy of [0.35, h - 0.4]) iron.push(L(B(s < 0 ? -lw - 0.02 : lw - 0.04, s < 0 ? -lw + 0.04 : lw + 0.02, yy, yy + 0.1, -0.04, 0.04)));   // 合页
  }
  iron.push(L(B(-0.02, 0.02, 0, 0.5, 0.03, 0.06)));   // 中缝落地插销
  if (!M.gateIron) M.gateIron = mat('ironRail', { color: 0x16181b, roughness: 0.45, metalness: 0.55 });
  // 墙外柏油路（接小区一侧），宽 roadW、长 outside；校内段即地图 path7（5 m 柏油路，已存在）
  const a = [c[0] + o[0] * 0.15, c[1] + o[1] * 0.15], b = [c[0] + o[0] * E.outside, c[1] + o[1] * E.outside];
  const road = ribbon([a, b], E.roadW, -0.02, { joints: false });
  NO_TREE.push({ c, r: 5 });
  const p7 = MAP.polys.path7, art = polyBBox(WP('艺术楼')), hb = polyBBox(WP(CONFIG.unknowns.H.poly));
  registerPart({ id: 'ground.eastGate', parent: 'zone.ground', name: '东侧小区出入口：柏油路 + 双开铁艺门', category: '道路', basis: '用户确认（存在道路与双开铁门）；位置、尺寸为推定',
    view: { pos: [c[0] - 16, 5.5, c[1] + 11], target: [c[0], 1.2, c[1]] },
    desc: `v11 用户确认：艺术楼与 H（杂物/印刷用房）之间有一条通向旁边小区的柏油路，校园边界上有一樘双开铁门。位置判断：艺术楼南墙 z ≈ ${art.z1.toFixed(1)} m、H 北墙 z ≈ ${hb.z0.toFixed(1)} m，空隙中线 z ≈ ${((art.z1 + hb.z0) / 2).toFixed(1)} m；离此处最近的校园边界为东边界（x ≈ ${c[0].toFixed(1)} m，北边界远在 z ≈ −390 m）。地图道路 path7 东段正好沿此空隙东西向布置（z ≈ ${p7[1][1].toFixed(1)}…${p7[0][1].toFixed(1)} m），并止于东边界的一个折点，因此校内段直接采用 path7（${CONFIG.pathWidth} m 宽深灰黑沥青路面，与其他校内道路同材质），不再重复铺设；本部件为东围墙上的门洞与铁门，以及墙外接小区一侧约 ${E.outside} m 长、${E.roadW} m 宽的柏油路。铁门：黑色铁艺竖栏杆双开门，两扇各约 ${lw} m 宽、约 ${h} m 高（栏杆顶矛尖、上中下横档、圆环装饰、合页与落地插销），现状按关闭表示；两侧 ${ps} × ${ps} m 砖砌门柱（高约 ${pH} m，石材压顶，与围墙砖柱同材质）；围墙在门洞处断开约 ${(2 * G.half).toFixed(1)} m。`,
    craft: '铁门：方钢/圆钢焊接，热镀锌后喷黑色氟碳漆，合页焊于门柱预埋件；门柱：砖砌 + 构造柱，石材压顶；道路：沥青混凝土面层（同校内道路）。', material: ['ironRail', 'masonry', 'roadAsphalt'],
    object: grp(mesh(merge(posts), M.masonry), mesh(merge(caps), M.grayStone), mesh(merge(iron), M.gateIron), mesh(merge(tips), M.gateIron), mesh(road, M.roadAsphalt, { cast: false })) });
}


// ===== VENDOR: 25-lighting.js =====
/* ============================ 天空、环境光、阳光与昼夜 ============================ */
const LIGHTS = {};
const SKY = {};
const GLOWS = [];
let _glowTex = null;
function glowTexture() {
  if (!_glowTex) {
    const c = cnv(128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,248,225,1)'); g.addColorStop(0.2, 'rgba(255,232,185,0.55)'); g.addColorStop(1, 'rgba(255,226,175,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  return _glowTex;
}
function glowSprite() {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false });
  const s = new THREE.Sprite(m); s.userData.fx = true; s.userData.glow = true; s.visible = false; GLOWS.push(s); return s;
}
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cloud: { value: 1 }, top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, haze: { value: new THREE.Color() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 haze; uniform float cloud; varying vec3 vDir;
      float hS(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nS(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hS(i), hS(i+vec2(1,0)), f.x), mix(hS(i+vec2(0,1)), hS(i+vec2(1,1)), f.x), f.y); }
      float fbmS(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * nS(p); p = p * 2.03 + 17.0; a *= 0.5; } return v; }
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, top, pow(clamp(h,0.0,1.0), 0.5)) : mix(horizon, bottom, clamp(-h*5.0,0.0,1.0));
        float s = max(dot(d, sunDir), 0.0);
        c += haze * pow(1.0 - abs(h), 6.0) * (0.35 + 0.65 * pow(s, 3.0));
        if (h > 0.02 && cloud > 0.01) {   // v12 高空薄云（程序噪声，仅白天）
          vec2 uv = d.xz / (h + 0.18) * 1.15; float n = fbmS(uv + vec2(3.1, 1.7));
          float cov = smoothstep(0.50, 0.78, n) * smoothstep(0.02, 0.22, h) * cloud;
          vec3 cc = mix(vec3(0.82, 0.85, 0.90), vec3(1.0, 0.98, 0.95), smoothstep(0.55, 0.9, n)) + sunCol * 0.10 * pow(s, 4.0);
          c = mix(c, cc, cov * 0.72);
        }
        c += sunCol * (pow(s, 900.0) * 6.0 + pow(s, 40.0) * 0.25 + pow(s, 6.0) * 0.08);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
function buildEnvMaps() {
  try {
  // 用独立的天空场景生成 PMREM 环境贴图（昼 / 夜各一张）
  const pm = new THREE.PMREMGenerator(renderer);
  const mk = (t) => {
    const s = new THREE.Scene(), m = skyMaterial(); setSkyUniforms(m, t);
    s.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m));
    const gr = new THREE.Mesh(new THREE.CircleGeometry(90, 32).rotateX(-Math.PI / 2).translate(0, -8, 0), new THREE.MeshBasicMaterial({ color: t ? 0x0a0c10 : 0x7d8572 }));
    s.add(gr);
    const rt = pm.fromScene(s, 0.02); return rt.texture;
  };
  SKY.envDay = mk(0); SKY.envNight = mk(1);
  pm.dispose();
  scene.environment = SKY.envDay;
  } catch (_err) { SKY.envDay = null; SKY.envNight = null; scene.environment = null; }
}
const DAYN = {
  top: [new THREE.Color(0x3d7cc9), new THREE.Color(0x03060f)], horizon: [new THREE.Color(0xd5e2ec), new THREE.Color(0x141c2e)], bottom: [new THREE.Color(0xa7aa98), new THREE.Color(0x05070a)],
  haze: [new THREE.Color(0xf6dcb8), new THREE.Color(0x1a2236)],
  fog: [new THREE.Color(0xd3dde4), new THREE.Color(0x0d1320)],
  hemiSky: [new THREE.Color(0xdfe9f7), new THREE.Color(0x2c3c66)], hemiGround: [new THREE.Color(0x8a8670), new THREE.Color(0x0e1216)],
  sunCol: [new THREE.Color(0xffe3c0), new THREE.Color(0x9fb4e0)],
};
const _c = new THREE.Color();
function lerpC(pair, t) { return _c.copy(pair[0]).lerp(pair[1], t); }
function setSkyUniforms(m, t) {
  m.uniforms.top.value.copy(lerpC(DAYN.top, t)); m.uniforms.horizon.value.copy(lerpC(DAYN.horizon, t)); m.uniforms.bottom.value.copy(lerpC(DAYN.bottom, t));
  m.uniforms.haze.value.copy(lerpC(DAYN.haze, t)).multiplyScalar(0.35);
  const sd = (LIGHTS.sunDayDir || new THREE.Vector3(-0.42, 0.55, 0.72)).clone().lerp(new THREE.Vector3(-0.5, 0.7, 0.5), t).normalize();
  m.uniforms.sunDir.value.copy(sd); m.uniforms.cloud.value = Math.max(0, 1 - t * 1.5);
  m.uniforms.sunCol.value.setRGB(1, 0.86, 0.66).multiplyScalar(Math.max(0, 1 - t * 1.6));
}
function buildSkyAndLights() {
  LIGHTS.sunDayDir = new THREE.Vector3(-0.42, 0.55, 0.72).normalize();      // 西南方向、高度角约 33°：暖色午后阳光
  SKY.mat = skyMaterial();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), SKY.mat); dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.noAO = true;
  scene.add(dome); SKY.dome = dome;
  buildEnvMaps();
  // 星点 + 月亮
  const sp = [];
  for (let i = 0; i < 1600; i++) { const u = rand(), v = rand() * 0.95 + 0.04, th = u * Math.PI * 2, ph = Math.acos(v); sp.push(Math.sin(ph) * Math.cos(th) * 2800, Math.cos(ph) * 2800, Math.sin(ph) * Math.sin(th) * 2800); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  SKY.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  SKY.stars.visible = false; scene.add(SKY.stars);
  const mc = cnv(128), mx = mc.getContext('2d'), mg = mx.createRadialGradient(64, 64, 0, 64, 64, 64);
  mg.addColorStop(0, 'rgba(240,244,255,1)'); mg.addColorStop(0.32, 'rgba(225,232,250,1)'); mg.addColorStop(0.38, 'rgba(180,200,240,0.25)'); mg.addColorStop(1, 'rgba(150,170,220,0)');
  mx.fillStyle = mg; mx.fillRect(0, 0, 128, 128);
  SKY.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), transparent: true, opacity: 0, fog: false, depthWrite: false }));
  SKY.moon.position.set(-900, 1200, 1400); SKY.moon.scale.setScalar(220); SKY.moon.visible = false; scene.add(SKY.moon);

  LIGHTS.hemi = new THREE.HemisphereLight(0xdfe9f7, 0x8a8670, 0.55); scene.add(LIGHTS.hemi);
  const sun = new THREE.DirectionalLight(0xffe3c0, 3.2);
  sun.castShadow = true;
  const S = CONFIG.shadowMapSize[QUALITY.level] || CONFIG.shadowMapSize.medium || 2048; sun.shadow.mapSize.set(S, S);
  const sc = sun.shadow.camera; sc.left = -265; sc.right = 265; sc.top = 265; sc.bottom = -265; sc.near = 50; sc.far = 1400;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.5;
  sun.target.position.set(-28, 0, -168); scene.add(sun, sun.target);
  LIGHTS.sun = sun;
  // 投光灯（相邻两杆合并为 1 盏聚光灯以控制开销）
  LIGHTS.flood = [];
  for (let i = 0; i < FLOOD.length; i += 2) {
    const a = FLOOD[i], b = FLOOD[Math.min(i + 1, FLOOD.length - 1)];
    const l = new THREE.SpotLight(0xfff1d6, 0, 140, 0.72, 0.6, 1.3);
    l.position.copy(a.pos).add(b.pos).multiplyScalar(0.5); l.target.position.copy(a.target).add(b.target).multiplyScalar(0.5);
    scene.add(l, l.target); LIGHTS.flood.push(l);
  }
  // 立面/雕塑射灯
  LIGHTS.spots = [];
  for (const s of NIGHT_SPOTS) { const l = new THREE.SpotLight(s.color, 0, s.dist, s.angle, 0.6, 1.4); l.userData.max = s.intensity; l.position.set(...s.pos); l.target.position.set(...s.target); scene.add(l, l.target); LIGHTS.spots.push(l); }
  for (const p of SCULPT_SPOTS.slice(0, 3)) { const l = new THREE.SpotLight(0xffd9a6, 0, 22, 0.55, 0.7, 1.5); l.userData.max = 35; l.position.set(p[0] + 4, 0.4, p[2] + 4); l.target.position.set(p[0], p[1], p[2]); scene.add(l, l.target); LIGHTS.spots.push(l); }
  // 室内灯（器材室、科技楼中庭）
  LIGHTS.interior = INTERIOR_LIGHTS.map(p => { const l = new THREE.PointLight(0xfff0dc, 0, 30, 2); l.position.copy(p); scene.add(l); return l; });
  // 路灯/壁灯光晕（单个 Points，按顶点尺寸）
  {
    const pos = [], size = []; for (const [x, y, z, s] of GLOW_PTS) { pos.push(x, y, z); size.push(s); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: glowTexture() }, opacity: { value: 0 }, scale: { value: 600 } },
      vertexShader: `attribute float size; uniform float scale; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float opacity; void main(){ vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(c.rgb * c.a * opacity, c.a * opacity); }` });
    SKY.glowPts = new THREE.Points(g, m); SKY.glowPts.visible = false; SKY.glowPts.frustumCulled = false; scene.add(SKY.glowPts);
  }
  for (const s of GLOWS) if (!s.parent) scene.add(s);
  applyNight(0);
}
function applyNight(t) {
  STATE.night = t;
  setSkyUniforms(SKY.mat, t);
  const sd = LIGHTS.sunDayDir.clone().lerp(new THREE.Vector3(-0.5, 0.7, 0.5).normalize(), t).normalize();
  LIGHTS.sun.position.copy(LIGHTS.sun.target.position).addScaledVector(sd, 700);
  scene.fog.color.copy(lerpC(DAYN.fog, t));
  LIGHTS.hemi.color.copy(lerpC(DAYN.hemiSky, t)); LIGHTS.hemi.groundColor.copy(lerpC(DAYN.hemiGround, t));
  LIGHTS.hemi.intensity = lerp(0.6, 0.95, t);   // v5：夜间环境光略提，近景不出现大片死黑
  LIGHTS.sun.color.copy(lerpC(DAYN.sunCol, t)); LIGHTS.sun.intensity = lerp(3.2, 0.62, t);
  scene.environment = t > 0.5 ? SKY.envNight : SKY.envDay;
  SKY.stars.material.opacity = Math.max(0, t * 1.3 - 0.3); SKY.stars.visible = t > 0.25;
  SKY.moon.material.opacity = t; SKY.moon.visible = t > 0.05;
  const on = THREE.MathUtils.smoothstep(t, 0.25, 0.9);
  for (const l of LIGHTS.flood) { l.intensity = on * 520; }
  for (const l of LIGHTS.spots) l.intensity = on * l.userData.max * 4;
  for (const l of LIGHTS.interior) l.intensity = lerp(3, 32, on);
  for (const e of NIGHT_EMISSIVE) e.mat.emissiveIntensity = lerp(e.day, e.night, on);
  for (const g of GLOWS) { g.material.opacity = on * 0.9; g.visible = on > 0.01; }
  if (SKY.glowPts) { SKY.glowPts.material.uniforms.opacity.value = on; SKY.glowPts.visible = on > 0.01; }
  if (POOL_MAT.m) { POOL_MAT.m.opacity = on; POOL_MAT.mesh.visible = on > 0.01; }
  if (typeof G_WATER_REFL !== 'undefined' && G_WATER_REFL.obj) { const u = G_WATER_REFL.obj.material.uniforms; u.color.value.setRGB(lerp(0.62, 1.15, on), lerp(0.69, 1.1, on), lerp(0.67, 1.0, on)); u.opacity.value = lerp(0.62, 0.8, on); }
  renderer.toneMappingExposure = lerp(1.0, 1.25, t);
  syncAllOv();
  markShadowDirty();
}
let nightAnim = null;
function setNight(on) { nightAnim = { from: STATE.night, to: on ? 1 : 0, t0: performance.now(), dur: 1000 }; }
function updateNight() {
  if (!nightAnim) return;
  const k = Math.min(1, (performance.now() - nightAnim.t0) / nightAnim.dur), e = k * k * (3 - 2 * k);
  applyNight(lerp(nightAnim.from, nightAnim.to, e));
  if (k >= 1) nightAnim = null;
}


  // ===== BUILD FULL LNSY CAMPUS IN EXACT DEPENDENCY ORDER =====
  buildTextures();
  buildMaterials();
  buildZones();
  buildTrack();
  buildField();
  buildEvents();
  buildAllBuildings();
  buildShed();
  buildSites();
  buildFloodPoles();
  buildLandmarks();
  buildFrontPergola();
  buildGround();
  buildStreets();
  buildFrontPlatform();
  buildWestLow();
  buildStand();
  buildCornerWall();
  buildEndRubber();
  buildEastLane();
  buildBridge();
  buildEastGate();
  buildTrees();
  if (includeCity) buildCity();
  if (includeSection) buildSection();
  buildSkyAndLights();

  if (typeof REFLECTORS !== 'undefined') {
    for (const r of REFLECTORS) r.visible = false;
  }

  modelRoot.updateMatrixWorld(true);
  markShadowDirty();

  return {
    modelRoot,
    PARTS,
    M,
    MATLIB,
    TEX,
    SKY,
    LIGHTS,
    CONFIG,
    MAP,
    SITE_BOX,
    SITE_RECTS,
    FRONT_PLAT,
    STATE,
    REFLECTORS,
    TREE_LOD,
    NIGHT_EMISSIVE,
    GLOWS,
    POOL_MAT,
    QUALITY,
    applyNight,
    updateTreeLOD,
    markShadowDirty,
    siteRect,
  };
}
