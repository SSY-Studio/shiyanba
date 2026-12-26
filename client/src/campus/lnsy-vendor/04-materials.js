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
