# COURT BOSS // Basketball Systems, Tactics & CBA Engineering Reference

> 面向 `server/src/engine/` (`tacticsMath.js`, `matchEngine.js`, `tradeEngine.js`) 与前端战术/交易界面的权威工程规范。所有常量名称与数值均与 [basketball-constants.js](file:///d:/disctop/胡思乱想/court-boss/shared/basketball-constants.js) 和 [protocol.js](file:///d:/disctop/胡思乱想/court-boss/shared/protocol.js) 严格对齐。

---

## 1. 比赛规则与球场坐标系 (NBA / FIBA Canonical Match Rules)

### 1.1 标准仿真球场坐标 (`COURT_SIM`)
后端以 15 Hz 在标准 FIBA/NBA 球场坐标系中模拟，单位为米。前端 `MatchRenderer3D` 将坐标映射到实景 LNSY 球场。

| 参数 | 常量名 | 数值 | 说明 |
|---|---|---|---|
| 球场全长 / 半长 | `length` / `halfLength` | `28.0 m` / `14.0 m` | `x ∈ [-14.0, +14.0]`；主队进攻 `+X`，客队进攻 `-X` |
| 球场全宽 / 半宽 | `width` / `halfWidth` | `15.0 m` / `7.5 m` | `z ∈ [-7.5, +7.5]` |
| 篮筐中心 X | `±hoopOffsetFromCenter` | `±12.425 m` | 距底线内收 `1.575 m`，`z = 0.0 m` |
| 篮筐高度 Y | `rimHeight` | `3.05 m` | 篮圈内径 `0.45 m`（半径 `0.225 m`） |
| 弧顶三分半径 | `threePointRadius` | `6.75 m` | 以进攻篮筐 `(±12.425, 0)` 为圆心 |
| 底角三分线 Z | `cornerThreeZ` | `±6.60 m` | 直线底角区域（距边线 `0.90 m`） |

**三分判定公式**（进攻篮筐 `hx = attackDir * 12.425`）：
```js
const distToRim = Math.hypot(x - hx, z);
const isThree = Math.abs(z) >= 6.60 ? Math.abs(x - hx) <= 2.99 : distToRim >= 6.75;
```

### 1.2 节次、进攻时限与节奏缩放 (`MATCH_RULES`)
为了在 **12 分钟实玩时间**（或 `2× / 4×` 倍速下 `3–6` 分钟）内产出真实的 NBA 比分（`95–115` 分），采用高密度回合节奏映射：

| 规则项 | 常量 | 数值 | 工程实现要点 |
|---|---|---|---|
| 常规时间 | `quarters × quarterSeconds` | `4 × 180 s`（共 `720 s`） | 每节末清零球队犯规，节间全员恢复体能 `+18%` |
| 加时赛 (OT) | `overtimeSeconds` | `60 s` | 四节打平自动进入 OT1/OT2…，体能恢复 `+10%` |
| 进攻 24 秒 | `shotClockSeconds` | `24 s` | 球权转换、前场发球或非投篮防守犯规（在后场）重置为 `24 s` |
| 进攻篮板 14 秒 | `offensiveReboundShotClock` | `14 s` | 抢下进攻篮板（ORB）或前场非投篮犯规且剩余 `<14 s` 时重置为 `14 s`；归零判 `24s` 违例失误 |
| 目标回合节奏 | Scaled Pace | `~92–104` 回合/队/场 | 平均单回合实耗 `~6.8–7.8 s`（等价 NBA `14–16 s`），`paceMod` 与 `intensity.paceMod` 线性调节推进/出手决策速度 |
| 犯满离场 | `foulOutLimit` | `6` 次个人犯规 | 第 6 犯自动强制换人；犯规困扰管理（H1 ≥ 3 犯 / Q3 ≥ 4 犯 / Q4 = 5 犯）降低防守侵略性 `-12%` 并触发 AI 保护性轮换 |
| 球队罚球奖励 (Bonus) | `teamBonusFouls` | 单节第 `5` 次团队犯规起 | 达 `5` 犯后，任何非投篮防守犯规立即进入 Bonus `2 FT`；投篮犯规按 `2PT → 2 FT`、`3PT → 3 FT`、`打进加罚 (And-1) → 1 FT` 结算 |
| 暂停 | `timeoutsPerHalf` / `maxTimeouts` | 半场 `3` 次 / 全场上限 `7` 次 | 立即暂停时钟，场上 5 人体能 `+12%`，清空对手连续得分气势（Momentum），可调整战术/换人，关键分差时可触发 `match:dare_offer`（生死豪赌） |

**罚球命中率公式 (Free Throw %)**：
$$\text{FT\%} = \operatorname{clamp}\big(0.56 + 0.0038 \cdot \text{sht} - \text{fatiguePen} \cdot 0.08 - \text{clutchStress}, \; 0.45, \; 0.96\big)$$

### 1.3 体能衰减曲线、气势与王牌觉醒 (Fatigue, Momentum & Skill Energy)
- **实时体能消耗**（`stamina ∈ [0, 100]`，每秒扣减）：
  $$\Delta \text{stam}/s = 0.24 \cdot \text{intensity.drainMod} \cdot \text{defense.staminaDrain} \cdot \big(1.18 - 0.0035 \cdot \text{ath}\big) \cdot \text{roleLoad}$$
  其中持球核心/领防者 `roleLoad = 1.12`，无球空间点 `0.94`。
- **非线性体能衰减系数 (`fatigueFactor`)**：
  - `stamina ≥ 65`：`1.00`（满状态）
  - `35 ≤ stamina < 65` 时取 `0.86 + 0.14 × (stamina - 35) / 30`
  - `stamina < 35` 时取 `0.72 + 0.14 × (max(0, stamina) / 35)^1.8`
- **替补席恢复**：在板凳上每秒恢复 `+2.1` 点体能（坐满 `~35 s` 即可满血重返）。
- **球员情绪 (`mood`)**：基于近期正负值、命中率与体能映射为 `happy`（连进/高士气 `+3%` 命中）、`normal`、`angry`（被盖/犯规困扰：对抗 `+4%` 但失误/犯规 `+5%`）、`gloomy`（连续打铁或体能 `<35%`：命中 `-4%`）。
- **王牌能量** `skillEnergy ∈ [0, 100]`。常规得分增加 12 点，助攻、抢断或盖帽增加 10 点，防守篮板增加 6 点。场上球员达到 75 点即可手动觉醒。

<a id="v3-ultimates"></a>

### 1.4 v3 篮球大招与王牌觉醒

`shared/basketball-constants.js` 的 `ULTIMATE_RULES` 固定以下五项规则。

| 参数 | 数值 | 用途 |
|---|---:|---|
| `maxPerMatch` | 6 | 双方合计的自动触发上限，包含加时 |
| `cooldownTicks` | 150 | 任一大招后，至少再推进 150 个物理帧才可自动触发 |
| `awakenCost` | 75 | 手动觉醒消耗的能量 |
| `awakenOverdriveShots` | 3 | 觉醒后保留的强化出手次数 |
| `cinemaPauseTicks` | 48 | 直播等待演出结束的定时帧上限 |

#### 自动触发条件

球离手后，`ultimates.js` 按实际投篮区域、最近防守距离和本回合传球记录检查投手、送出最后一传且技能类型为 `symphony_dime` 的球员和防方护筐球员。每次出手至多触发一次，候选人须有至少 25 点体能。胶着指双方分差不超过 6 分。

| 球员或位置 | 大招与 ID | 触发情境 |
|---|---|---|
| 张宇晨 | 万金油补防 `ult_s01` | 对手在篮下或油漆区出手，距投手 ≤ 4.8 米或距防守篮筐 ≤ 3.2 米 |
| 范潇宁 | 神鬼莫测三分 `ult_s02` | 三分出手，空位接球、胶着或第 4 节起权重乘 1.4 |
| 单曦 | Logo超远穿心 `ult_s03` | 三分出手，空位接球、胶着或第 4 节起权重乘 1.4 |
| 李秉兴 | 底角高速切入 `ult_s04` | 两分出手，且防守距离 ≤ 2.5 米、掩护奏效或正在快攻 |
| 范泰麟 | 影帝造犯2+1 `ult_s05` | 两分出手，且采用王牌单打、已到第 3 节或防守距离 ≤ 2.2 米 |
| 杨添淇 | 永动机死亡缠绕 `ult_s06` | 对手在篮下或油漆区出手，距投手 ≤ 4.8 米或距防守篮筐 ≤ 3.2 米 |
| 李昊轩 | 节拍器穿针引线 `ult_s07` | 全队至少完成两次传球，本人送出最后一传或出手 |
| 王轶凡 | 背身陀螺拉杆 `ult_s08` | 全队至少完成两次传球，本人送出最后一传或出手 |
| 马博 | 禁区排球钉板帽 `ult_s09` | 对手在篮下或油漆区出手，距投手 ≤ 4.8 米或距防守篮筐 ≤ 3.2 米 |
| 徐昊 | 左手重炮轰筐 `ult_s10` | 中投或三分，且防守距离 ≤ 2.6 米或采用五外战术 |
| 邓长灏 | 逆风曼巴时刻 `ult_s11` | 篮下终结、转换快攻或扣篮 |
| 杜彦霏 | 小打大脚踝终结 `ult_s12` | 两分出手，且防守距离 ≤ 2.5 米、掩护奏效或正在快攻 |
| 张振 | 硬汉铁壁卡位 `ult_s13` | 前场板后的出手，或胶着、有人投失过时的近筐强攻 |
| 高若天 | 无解连珠干拔 `ult_s14` | 中投或三分，且防守距离 ≤ 2.6 米或采用五外战术 |
| 张宸熙 | 拒传球一条龙 `ult_s15` | 篮下终结、转换快攻或扣篮 |
| 信砚杰 | 心有灵犀空接 `ult_s16` | 全队至少完成两次传球，本人送出最后一传或出手 |
| 李柯昊 | 几何学高打板 `ult_s17` | 前场板后的出手，或胶着、有人投失过时的近筐强攻 |
| 范艺博 | 左手高位发牌机 `ult_s18` | 全队至少完成两次传球，本人送出最后一传或出手 |
| 郑奕楠 | 场边满血快攻 `ult_s19` | 两分出手，且防守距离 ≤ 2.5 米、掩护奏效或正在快攻 |
| Messi | 上帝之手梦幻步 `ult_s20` | 两分出手，且防守距离 ≤ 2.5 米、掩护奏效或正在快攻 |
| C. Ronaldo | SIUUU平筐战斧 `ult_s21` | 篮下终结、转换快攻或扣篮 |
| Bellingham | 张开双臂绝杀球 `ult_s22` | 中投或三分，且防守距离 ≤ 2.6 米或采用五外战术 |
| 叶天翼 | 扫荡漂移大帽 `ult_s23` | 对手在篮下或油漆区出手，距投手 ≤ 4.8 米或距防守篮筐 ≤ 3.2 米 |
| 颜旭 | 左手一键清场 `ult_s24` | 前场板后的出手，或胶着、有人投失过时的近筐强攻 |
| PG | 变速穿针 `ult_role_pg` | 掩护奏效或快攻中的两分出手 |
| SG | 底角冷箭 `ult_role_sg` | 底角三分或空位接球投三分 |
| SF | 飞翼突袭 `ult_role_sf` | 反击、篮下终结或扣篮 |
| PF | 二次起跳 `ult_role_pf` | 前场篮板后的二次进攻 |
| C | 篮下铁壁 `ult_role_c` | 与马博相同的协防护筐距离和区域 |

张宇晨的「万金油补防」自动触发时封盖对手，己方持球时手动觉醒可以补扣。范泰麟的「影帝造犯2+1」命中两分后追加一次罚球，罚球结果独立结算。

专属技能基础触发率为 5%，位置技能为 2.2%。全场不足两次时，第 3 节起权重翻倍。已触发两三次时权重乘 0.7，四五次时乘 0.24。所有判定使用 `seededRandom((seed ^ 0x9e3779b9) >>> 0)` 生成的独立随机流，等待演出不会消耗随机数。

#### 成功概率与离手判定

触发后再计算 `okRate`。三分箭与后撤步使用 `sht`，突破、单打、扣篮与补篮使用 `0.6 fin + 0.4 ath`，护筐使用 `0.65 def + 0.35 ath`，`symphony_dime` 使用 `0.5 ply + 0.5 sht`。

```text
skill = rating × getFatigueMultiplier(stamina)
space = clamp((contestDist - 1.7) × 0.04, -0.06, 0.08)
okRate = clamp(0.65 + (skill - 82) × 0.006 - (resistance - 82) × 0.003
               + attackSign × (space + matchupDelta × 0.6)
               + sideSign × momentum × 0.0009 + awakenBonus, 0.35, 0.90)
```

进攻时 `attackSign = +1`，阻力取防守者的 `def`。防守时取 −1，阻力取进攻者的 `fin`。主队 `sideSign = +1`，客队取 −1。球未离手的抢断使用双方实际距离。手动觉醒的 `awakenBonus` 为 0.12，自动触发为 0。

自动大招在离手帧用 `ultRand() < okRate` 锁定成败，立即发布 `match:ultimate` 和 `match:cutin`，球从投手实测位置开始飞行。抵筐后只结算一次。进攻成功记命中，失败记投失。自动护筐成功记封盖和对方投失，失败则对方命中。`pointsAwarded` 只记录技能方得分，实际投篮得分由 `match:shot_event` 给出。

所有技能投篮都按实际坐标判定两分或三分，记入 FGA、三分出手、投篮图、个人和球队 `xPts`。期望得分取 `shotQuality × 分值`，保留两位小数。防守距离 ≤ 1.8 米或完成盖帽时，防方干扰数加一。命中记 FGM、对应的三分命中、内线或快攻分数，有队友传球时记助攻。未中进入篮板争抢，节末按比赛时钟处理。成功对抗产生 `body_bump`、`block` 或 `boxout`，受影响球员踉跄 9 帧。战报以 `skill` 和「技」标记结果。

#### 教练指令与演出

教练发送 `coach:skill`，可指定 `playerId`，默认选择主队场上能量最高者。替补、罚离或不足 75 点能量时拒绝指令。扣除 75 点后立即发动专属或位置大招，情绪为 `happy`，无论成败均保留三次强化出手。后续普通投篮的命中概率增加 0.14。觉醒本身不消耗强化次数，不返还能量，不占自动次数，但重置自动冷却。

- 己方持球且尚未出手时，按技能选择三分线外、中距离或篮下位置，重新测量后立即结算。命中由对方发球，投失争抢篮板。
- 对手持球时，夹击成功记抢断和对手失误，由发动者带队快攻。对手已出手时，护筐成功记封盖并发动快攻，进攻型技能成功则先记对手投失与前场板，再记落地抢断。防守失败保留原回合。成功增加己方气势 12 点，失败也增加 4 点。
- 己方已经出手、双方正争抢篮板或投篮已有预告结果时，觉醒改为争抢卡位，保留原投篮及其判定。卡位成功增加篮板争抢权重，实际篮板仍由回合结算。

四段演出的建议时长依次为 1.15、1.45、2.25、0.95 秒，总计 5.8 秒。服务器在 1× 和 2× 最多等待 48 个定时帧（约 3.2 秒），期间保持 `live` 并推送 `activeUltimate`。发送 `coach:ult_done` 可提前结束等待，过期 ID 无效。0× 保持等待，4× 和 `simToEnd()` 跳过等待。

---

## 2. 战术克制矩阵与空间数学 (Tactical Rock-Paper-Scissors & Spacing Math)

### 2.1 官方进攻与防守体系基础修正 (`shared/basketball-constants.js`)

**进攻体系 (`OFFENSIVE_PLAYS`)**：

| ID | 中文 / 英文 | `paceMod` | `threeRateMod` | `rimRateMod` | `assistMod` | `turnoverMod` | 克制防守 | 被防守克制 |
|---|---|---|---|---|---|---|---|---|
| `horns_pnr` | 牛角双挡拆风暴 / Horns P&R | `1.04` | `1.08` | `1.15` | `1.18` | `1.02` | `switch_all`, `man_to_man` | `zone_23` |
| `five_out` | 五外跑轰三分雨 / Pace & Space 5-Out | `1.14` | `1.38` | `0.92` | `1.14` | `1.06` | `zone_23`, `box_one` | `switch_all` |
| `princeton` | 普林斯顿后门传切 / Princeton Backdoor | `0.94` | `0.96` | `1.22` | `1.28` | `0.90` | `full_press`, `switch_all` | `zone_23` |
| `iso_clutch` | 王牌单挑绝杀阵 / Clutch Hero ISO | `0.90` | `1.05` | `1.12` | `0.78` | `0.85` | `switch_all`, `man_to_man` | `box_one` |

**防守体系 (`DEFENSIVE_SCHEMES`)**：

| ID | 中文 / 英文 | `rimDefMod` | `threeDefMod` | `stealMod` | `foulMod` | `staminaDrain` | 核心战术定位 |
|---|---|---|---|---|---|---|---|
| `man_to_man` | 全场人盯人铁防 / Man-to-Man | `1.04` | `1.04` | `1.00` | `1.00` | `1.00` | 均衡基线，检验单防与协防轮转 |
| `zone_23` | 2-3 铁桶联防 / 2-3 Paint Fortress | `1.24` | `0.82` | `0.92` | `0.82` | `0.88` | 极强护筐/省体力/少犯规；放底角与弧顶三分 |
| `box_one` | 一盯四联锁王牌 / Box-and-One Lock | `1.08` | `0.94` | `1.08` | `1.08` | `1.08` | 专人死锁对手头号持球核（削减其出手与命中） |
| `switch_all` | 无限换防窒息网 / Switch Everything | `0.95` | `1.22` | `1.06` | `1.04` | `1.06` | 扼杀无球掩护与外线三分；怕低位错位单打与反跑 |
| `full_press` | 全场疯狗紧逼 / Full-Court Trap | `0.86` | `0.96` | `1.48` | `1.38` | `1.42` | 极致造失误反击；高体力损耗、高犯规、防后门空切极弱 |

**五档攻防强度 (`INTENSITY_LEVELS`)**：
- `L1 死守禁区`: `off 0.90 / def 1.12 / pace 0.86 / drain 0.78`
- `L2 稳健阵地`: `off 0.96 / def 1.05 / pace 0.94 / drain 0.90`
- `L3 攻守平衡`: `off 1.00 / def 1.00 / pace 1.00 / drain 1.00`
- `L4 疾风快攻`: `off 1.07 / def 0.96 / pace 1.10 / drain 1.16`
- `L5 全场狂轰`: `off 1.14 / def 0.90 / pace 1.22 / drain 1.38`

### 2.2 4 × 5 战术相克定量修正矩阵 (Matchup Delta Table)
单元格格式：`[对位结果] 进攻 eFG% 修正 / 失误率(TOV%) 修正 / 预期 ORtg 差值`：

| 进攻 \ 防守 | `man_to_man` 人盯人 | `zone_23` 2-3 联防 | `box_one` 一盯四联 | `switch_all` 无限换防 | `full_press` 全场紧逼 |
|---|---|---|---|---|---|
| **`horns_pnr`** 牛角双挡拆 | **微优** `+2.0% eFG` / `0% TOV` / `+3.5` | **被克** `-4.5% eFG` / `+1.5% TOV` / `-7.5` | **均势** `+0.5% eFG` / `+0.5% TOV` / `+0.5` | **克制** `+3.5% eFG` / `-0.5% TOV` / `+6.0` | **均势** `+1.5% eFG` / `+3.0% TOV` / `-1.0` |
| **`five_out`** 五外跑轰 | **均势** `+0.5% eFG` / `0% TOV` / `+1.0` | **强克** `+6.5% eFG` / `-1.0% TOV` / `+10.5` | **克制** `+4.0% eFG` / `-0.5% TOV` / `+6.5` | **被克** `-5.0% eFG` / `+1.5% TOV` / `-8.0` | **微优** `+2.5% eFG` / `+2.5% TOV` / `+1.0` |
| **`princeton`** 普林斯顿 | **均势** `+0.5% eFG` / `-1.0% TOV` / `+1.5` | **被克** `-4.0% eFG` / `+1.0% TOV` / `-6.5` | **微优** `+2.0% eFG` / `-0.5% TOV` / `+3.5` | **克制** `+4.0% eFG` / `-1.0% TOV` / `+7.0` | **强克** `+6.0% eFG` / `-3.0% TOV` / `+11.0` |
| **`iso_clutch`** 王牌单挑 | **克制** `+3.0% eFG` / `-1.0% TOV` / `+5.5` | **微劣** `-2.0% eFG` / `+0.5% TOV` / `-3.5` | **强被克** `-7.5% eFG` / `+2.5% TOV` / `-12.0` | **克制** `+4.5% eFG` / `-1.0% TOV` / `+7.5` | **微劣** `-1.0% eFG` / `+3.5% TOV` / `-4.5` |

> **工程机理说明**：
> - `box_one` 对 `iso_clutch` 额外施加头号球星出手权重 `-35%` 与单打命中 `-9%`（逼迫副攻手处理球）。
> - `switch_all` 对 `horns_pnr` / `iso_clutch` 会触发**错位点名（Mismatch Hunting）**：若进攻方控卫 `ath` 高于换防中锋 `ath + 12`，或内线 `fin` 高于换防后卫 `def + 12`，获得额外 `+4%` 篮下/突破命中加成。
> - `princeton` 克制 `full_press` 的本质是高位中锋轴心出球与弱侧反跑空切（Backdoor Cut），抵消紧逼 `stealMod = 1.48` 的 `60%` 增益并直接转化出高命中篮下终结。

### 2.3 空间牵引力 (Spacing Gravity) 与 5 区域出手分布
1. **无球空间牵引力 (`spacingGravity ∈ [0.85, 1.18]`)**：
   $$\text{Gravity} = 0.85 + 0.33 \cdot \operatorname{clamp}\left(\frac{\overline{\text{sht}}_{\text{4 off-ball}} - 62}{32}, \; 0, \; 1\right) \cdot \text{playSpaceWeight}$$
   高空间牵引力直接放大突破篮下命中率（`+0%..+6%`）并降低协防盖帽率（`-0%..-22%`）。
2. **各进攻体系基准 5 区域出手分布**（在 `man_to_man` 下基准；遇到 `zone_23` 时三分占比 `+12%`、篮下 `-10%`；遇到 `switch_all` 时三分占比 `-10%`、篮下/中投 `+10%`）：

| 投篮区域 (Shot Zone) | 基础命中率 (联盟均值) | `horns_pnr` | `five_out` | `princeton` | `iso_clutch` | 典型坐标 (`COURT_SIM`, 攻 `+X`) |
|---|---|---|---|---|---|---|
| **篮下合理冲撞区 (Rim)** | `63.5%` | `35%` | `26%` | `40%` | `32%` | `dist ≤ 2.2 m` (`x ∈ [10.4, 13.4], \|z\| ≤ 2.0`) |
| **油漆区近框 (Paint Non-RA)** | `43.0%` | `15%` | `9%` | `18%` | `14%` | `2.2 < dist ≤ 4.5 m` |
| **中距离 (Mid-Range)** | `41.5%` | `12%` | `7%` | `12%` | `21%` | `4.5 < dist < 6.75 m` |
| **底角三分 (Corner 3)** | `38.5%` | `14%` | `22%` | `11%` | `10%` | `x ∈ [10.0, 13.6], \|z\| ∈ [6.65, 7.25]` |
| **弧顶/两翼三分 (ATB 3)** | `35.5%` | `24%` | `36%` | `19%` | `23%` | `dist ∈ [6.85, 8.2 m], \|z\| < 6.5` |

### 2.4 阵地战战术落位锚点 (`COURT_SIM` 半场进攻模板，攻 `+X`)
供 `matchEngine.js` 以 15 Hz 连续推进跑位，客队攻 `-X` 时 `x` 取反。
- **`horns_pnr`**：PG 弧顶持球 `(4.5, 0)`；PF/C 分站双肘区 `(8.2, -2.5)` & `(8.2, +2.5)`（轮流上提至 `(6.0, ±1.4)` 掩护后顺下篮筐）；SG/SF 埋伏双底角 `(12.6, -6.8)` & `(12.6, +6.8)`。
- **`five_out`**：全员五点拉开至三分线外弧顶 `(4.6, 0)`、45° 两翼 `(6.8, ±5.4)`、双底角 `(12.5, ±6.85)`，彻底清空三秒区供突破分球（Drive-and-Kick）。
- **`princeton`**：C 站高位罚球线轴心 `(7.6, 0)` 策应；PG/SG 在两翼 `(6.4, ±4.8)` 交叉手递手；SF/PF 从弱侧底角 `(12.0, ±6.5)` 反复切向篮筐 `(11.8, ±0.9)` 打后门空切。
- **`iso_clutch`**：强侧王牌在 45°/弧顶单挑 `(6.8, +3.4)`，其余 4 人拉空至弱侧与双底角 `(12.6, -6.8)`, `(7.2, -5.8)`, `(4.2, -3.5)`, `(12.2, +6.8)` 禁止协防包夹。

---

## 3. NBA CBA 工资帽与交易机器规范 (Salary Cap & Trade Machine)

### 3.1 硬性薪资门槛 (`CBA_RULES`)

| 规则项 | 常量 | 数值 | 工程校验规则 |
|---|---|---|---|
| 工资帽 (Salary Cap) | `salaryCap` | **`$140.0M`** | 低于此线可用薪资空间直接吃进合同 |
| 奢侈税线 (Luxury Tax) | `luxuryTax` | **`$170.0M`** | 超过此线触发奢侈税惩罚（AI GM 预算阻力上升） |
| 第一土豪线 (First Apron) | `firstApron` | **`$178.0M`** | 触及/超过此线后**禁止** `125%` 匹配，严格 `in ≤ 100% out` |
| 标准薪资匹配比例 | `tradeMatchPct` | **`1.25` (125%)** | 超过工资帽但未触及第一土豪线时适用 |
| 标准薪资匹配缓冲 | `tradeMatchBuffer` | **`$0.25M` ($250K)** | 最大可换入薪资 = `outSalary × 1.25 + 0.25` |
| 阵容人数上下限 | `minRosterSize` / `maxRosterSize` | **`8` – `15` 人** | 交易或签约后双方阵容人数必须落在 `[8, 15]` |

### 3.2 交易合法性验证算法 (`validateTradeLegality`)
对交易双方 **每一支球队** 独立执行以下检查（任一失败即 `legal = false` 并写入中文+英文 `capErrors`）：
```js
const payrollBefore = sum(team.roster.salary);
const payrollAfter  = payrollBefore - outSalary + inSalary;
const rosterAfter   = team.roster.length - outPlayers.length + inPlayers.length;

// 1. 阵容人数校验
if (rosterAfter < 8 || rosterAfter > 15) fail('ROSTER_BOUNDS');

// 2. 薪资匹配校验（三段式 CBA 规则）
if (payrollAfter <= 140.0) {
  // OK: 处于工资帽内，可直接吸收薪资差额
} else if (payrollBefore >= 178.0 || payrollAfter > 178.0) {
  // First Apron 硬限制：换入薪资严禁超过换出薪资的 100%
  if (inSalary > outSalary + 1e-6) fail('FIRST_APRON_100_PCT');
} else {
  // 介于 Cap ($140M) 与 First Apron ($178M) 之间：适用 125% + $0.25M 规则
  const maxAllowedIn = outSalary * 1.25 + 0.25;
  if (inSalary > maxAllowedIn + 1e-6) fail('SALARY_MATCH_125_PCT');
}
```
> **自由球员签约 (`POST /api/trade/sign-fa`)**：超过 `$140.0M` 工资帽时仍允许使用底薪特例（Veteran Minimum `≤ $3.2M`）签约，前提是总人数 `≤ 15`（若已满 15 人须传入 `waivePlayerId` 裁员）。

### 3.3 球员综合交易估值模型 (Player Valuation Formula)
真实 NBA 中 **1 名 92 OVR 超级巨星的价值远大于 2 名 78 OVR 轮换球员**，因此采用凸幂次基础分 + 年龄/潜力曲线 + 合同溢价 + 球队需求修正：

1. **巨星凸曲线基础分 (`baseValue`)**：
   $$\text{baseValue} = \max(1, \; \text{OVR} - 58)^{2.15} \times 0.12$$
   参考刻度：`OVR 72 → 35`、`OVR 80 → 92`、`OVR 86 → 155`、`OVR 90 → 208`、`OVR 94 → 269`。
2. **年龄与潜力系数 (`agePotMult`)**：
   - `age ≤ 23`：`1.10 + 0.025 × max(0, potential - OVR)`（新秀红利与上限溢价）
   - `24 ≤ age ≤ 28`：`1.05 + 0.012 × max(0, potential - OVR)`（黄金巅峰期）
   - `29 ≤ age ≤ 31`：`0.96 - 0.03 × (age - 28)`
   - `age ≥ 32`：`max(0.55, 0.85 - 0.07 × (age - 31))`（老将衰退折价）
3. **合同性价比溢价 (`contractMod`)**：
   - 公允年薪基准 `fairSalary = 1.5 + max(0, OVR - 68)^1.65 × 0.28`（约 `75 OVR ≈ $8.5M`, `84 OVR ≈ $28.7M`, `90 OVR ≈ $46.5M`）。
   - `surplus = (fairSalary - actualSalary) × 1.6`（上限 `±45` 分；廉价优质合同加分，高薪低能溢价合同显著扣分）。
4. **球队时间线与位置需求修正 (`needMult`)**：
   - **争冠队 (`contending`)**：`OVR ≥ 86` 球星价值 `×1.15`；匹配球队 `teamNeed`（`shooting` 需 `sht ≥ 85`、`rim_protection` 需 `def ≥ 84 & pos ∈ {PF,C}`、`playmaking` 需 `ply ≥ 84`、`wing_defense` 需 `def ≥ 84 & pos ∈ {SG,SF}`）额外 `×1.14`；32+ 岁即战力不额外苛扣。
   - **重建队 (`rebuilding`)**：`age ≤ 24` 且 `potential ≥ 85` 新星价值 `×1.25`；首轮选秀权价值 `×1.22`；`age ≥ 30` 老将价值 `×0.78`。
5. **非卖品保护税 (`franchiseTax`)**：球队第一高 OVR 且 `OVR ≥ 90, age ≤ 29` 的建队基石，作为换出方时 AI 要价额外 `×1.22`（防止玩家用一堆边缘碎片白嫖联盟超巨）。

### 3.4 选秀权价值曲线 (Draft Pick Value Curve)
选秀权价值取决于**原始归属球队当前的战绩倒序（越靠前越值钱）**与**年份折现**：

| 选秀权档位 | 所属队战绩定位 | 2027 首轮 (1st) | 2028 首轮 (1st, ×0.92) | 2027 次轮 (2nd) | 2028 次轮 (2nd, ×0.92) |
|---|---|---|---|---|---|
| 乐透前列 (Top 1–2) | 联盟倒数 1–2 名 | `165` | `152` | `32` | `29` |
| 乐透中后 (Pick 3–4) | 联盟倒数 3–4 名 | `120` | `110` | `24` | `22` |
| 中段首轮 (Pick 5–6) | 联盟中游 | `82` | `75` | `17` | `16` |
| 季后赛末段 (Pick 7–8) | 联盟前 2 强队 | `56` | `52` | `12` | `11` |

### 3.5 AI GM 谈判决策与自动还价逻辑 (`counterOffer`)
计算 AI 视角收益比 `aiScore = (aiValueIn - taxPenalty) / max(1, aiValueOut)`（若交易让 AI 首次突破 `$170M` 奢侈税线，施加 `taxPenalty = 18`；突破 `$178M` 则已被 CBA 规则拦下）：
- **`aiScore ≥ 1.00` 且 `legal === true`**：**直接接受 (`aiAccepted: true`)**，给出符合球队人设的赞许语录。
- **`0.80 ≤ aiScore < 1.00`（差距在 `1–20%` 内）**：**拒绝并生成可执行 `counterOffer`**：
  1. 优先尝试向玩家索要一枚最贴合价值缺口 `gap = aiValueOut - aiValueIn` 的次轮签或首轮签；
  2. 若缺口仍存在或薪资不匹配，从玩家非核心轮换（`bench`）中挑选 1 名能同时补足价值缺口且满足 CBA 125% 薪资匹配的球员加入 `sendPlayerIds`；
  3. 仅当生成的还价方案通过 `validateTradeLegality` 且 `aiScore >= 1.00` 时返回给前端，前端一键点击即可采纳还价！
- **`aiScore < 0.80`**：**断然拒绝 (`counterOffer: null`)**，返回尖锐的总经理拒绝金句（例如指出“别拿角色球员打包换我们的建队核心”或“薪资差额触及第一土豪线”）。
