import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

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
