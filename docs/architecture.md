# COURT BOSS // Full-Stack Architecture & LNSY 3D Campus Geometry Spec

> 本文档固化 `d:\disctop\胡思乱想\court-boss` 的单仓目录归属、冻结 REST/WS 接口、实景 LNSY 3D 校园球场的毫米级几何核验数据与坐标变换公式，以及 4-Plate Risograph 三渲二着色的安全接入指南。

---

## 1. Monorepo 结构与目录归属 (Structure & Ownership)

```text
court-boss/
├── package.json                       # 根脚本 (dev:server, dev:client, build:client, test:server)
├── shared/                            # 【冻结契约，只读】前后端共享规范
│   ├── basketball-constants.js        # COURT_SIM, LNSY_VENUES, OFFENSIVE_PLAYS, DEFENSIVE_SCHEMES, INTENSITY_LEVELS, MATCH_RULES, CBA_RULES
│   └── protocol.js                    # API_ENDPOINTS, WS_SERVER_EVENTS, WS_CLIENT_COMMANDS
├── server/                            # 【@backend 独占】Node 24 + Express + ws + node:sqlite
│   ├── data/court-boss.sqlite         # 持久化数据库（运行时自动建库与播种）
│   ├── src/
│   │   ├── index.js                   # Express (port 3001) + WebSocketServer (/ws/match/:matchId) + 生产态托管 client/dist
│   │   ├── db/{database.js,seed.js}   # SQLite schema & 8 队 80 球员 + 12 自由球员 + 选秀权 + 赛程 + 预置 G48 战报
│   │   ├── engine/                    # tacticsMath.js, matchEngine.js (15 Hz), ultimates.js, classicDraftEngine.js, tradeEngine.js, seasonEngine.js
│   │   └── routes/                    # REST 路由实现
│   └── tests/engine.test.js           # 全链路自动化测试 (npm --prefix server test)
├── client/                            # Vite 6 + Three.js 0.160.0 + Vanilla ES Modules
│   ├── index.html & vite.config.js    # 【@frontend】Vite 5173 代理 /api -> :3001, /ws -> ws://:3001
│   ├── public/assets/                 # 9 张 Flow 2K Cel-Shaded 静态美术资源（只读）
│   └── src/
│       ├── main.js                    # 【@frontend】顶部 62px 导航壳与视图路由
│       ├── api/client.js              # 【@frontend】REST + WebSocket 客户端封装
│       ├── styles/                    # 【@frontend】tokens.css, components.css, views.css, match-hud.css
│       ├── views/                     # 【@frontend】lobby, prematch, liveMatch, tactics, cards, trade, analytics, pass
│       └── campus/                    # 【@scene3d 独占】3D 实景校园与 Risograph 渲染管线
│           ├── lnsy-vendor/           # 26 个只读实景校园程序化建模脚本（00-config.js .. 25-lighting.js）
│           ├── lnsySceneBuilder.js    # Vite ES 模块化装配完整 LNSY 校园（无原 UI/99-main）
│           ├── risographPass.js       # 可逆 4-Plate Risograph 材质板转换 + Sobel 6fps 线抖 + 错版后处理
│           └── matchRenderer3D.js     # 冻结导出 class MatchRenderer3D
└── docs/                              # 【@researcher 独占】
    ├── basketball-mechanics.md        # 篮球规则、战术相克数学与 CBA 交易算法规范
    └── architecture.md                # 本文档
```

### 全栈数据流架构图
```mermaid
flowchart LR
  DB["SQLite (node:sqlite)\n8 Teams / 80 Players / Matches"] <--> API["Express REST (:3001)\nLeague / Roster / Trade / Scout"]
  API <--> DRAFT["ClassicDraftEngine / In-memory rooms"]
  DRAFT -->|"startClassic"| ENG
  DB <--> ENG["MatchEngine (15 Hz)\nCOURT_SIM 28x15m Physics"]
  ENG <-->|"WS /ws/match/:id\n7 Server Events / 9 Coach Cmds"| CLI["Frontend API Client\nclient/src/api/client.js"]
  API <-->|"Vite Proxy /api -> :3001"| CLI
  CLI --> HUD["Diegetic Manga HUD Views\nLobby / PreMatch / Live / Trade / Analytics"]
  CLI -->|"applySnapshot / triggerShotVfx"| R3D["MatchRenderer3D\nSim-to-LNSY Transform + 10 Toon Players"]
  LNSY["Vendored LNSY Campus 3D\n26 Procedural Scripts"] --> RISO["4-Plate Risograph Pass\nReversible Toon + Sobel Boil"]
  RISO --> R3D
  R3D -->|"onFrame + projectSimToScreen\n+ getBallScreenPos"| HUD
```

---

## 2. 冻结接口契约汇总 (Frozen Contracts)

### 2.1 REST API (`shared/protocol.js`)

| 分组 | 方法 & 路径 | 职责与核心返回体 |
|---|---|---|
| 联机登录 | `POST /api/online/login` | 使用 `{ clubName, password }` 登录，球队名去除首尾空格后匹配。教练名用于展示。 |
| 联机对战记录 | `GET /api/online/history?page=1` | 按当前登录球队查主客场已结算的真人及 AI 守擂比赛，按完赛时间倒序每页 10 场。返回 `{ matches, page, pages, total }`，点击后按 `matchId` 读取完整赛后战报。 |
| 联赛赛季 | `GET /api/league/state` | `{ season, day, userTeamId, teams, standings, nextGame, news, recentMatches }` |
| 联赛赛季 | `POST /api/league/advance` | 模拟当日 AI 比赛并推进日程，返回最新联赛态 |
| 联赛赛季 | `POST /api/league/reset` | 重置 SQLite 回到初始赛季并重播种子数据 |
| 阵容战术 | `GET /api/roster` | `{ team, starters, bench, tactics, salarySummary }` |
| 阵容战术 | `POST /api/roster/lineup` | 入参 `{ starterIds: [pg,sg,sf,pf,c] }` → 更新首发 |
| 阵容战术 | `POST /api/roster/tactics` | 入参 `{ offensePlay, defenseScheme, intensity, venueId, plateMode }` → 持久化战术与主场 |
| 赛前球探 | `GET /api/scout/:teamId` | `{ team, roster, dailyModifiers, keyThreats, projectedWinPct }` |
| 交易自由市场 | `GET /api/trade/market` | `{ userTeam, otherTeams, freeAgents, draftPicks, cbaRules }` |
| 交易自由市场 | `POST /api/trade/evaluate` | CBA 合法性校验 + AI GM 评估 + 自动 `counterOffer` |
| 交易自由市场 | `POST /api/trade/execute` | 原子执行 SQLite 球员/选秀权过户并生成更衣室新闻 |
| 交易自由市场 | `POST /api/trade/sign-fa` | 入参 `{ playerId, waivePlayerId? }` → 签下自由球员 |
| 球员图鉴 | `GET /api/catalog/24` | 24 人名册与生涯归属 |
| 直播与战报 | `POST /api/match/start` 或 `POST /api/matches/start` | 入参 `{ awayTeamId?, venueId?, plateMode?, speed? }` → `{ matchId, initialSnapshot }` |
| 直播与战报 | `GET /api/match/:matchId/report` | 完整赛后广播级分析（`scoreboard, mvp, tugStats, shots, timeline, boxScore`） |
| 直播与战报 | `GET /api/match/history` | 生涯已完赛历史列表 |

#### 经典选秀房间

每个服务实例由 `ClassicDraftEngine` 管理一组内存房间。主队为席位 0（真人），客队为席位 1（AI）。客户端只可提交主队操作，服务端生成房间 ID、猜拳结果、选人顺序和比赛名单。当前没有开放第二个真人席位。

| 方法和路径 | 请求与结果 |
|---|---|
| `POST /api/classic/rooms` | 可传 `opponentMode`（仅 `ai`）、`autoPickMode`（默认 `rank`）、`presetOrder`、`venueId` 和 `plateMode`。返回 24 人房间快照 |
| `GET /api/classic/rooms/:roomId` | 读取最新快照，补算到期的回合 |
| `POST …/:roomId/rps` | `{ seat: 0, choice }`，可选 `rock`、`paper`、`scissors`。平局递增 `rpsRound`，胜者 `firstPickSeat` 先选 |
| `POST …/:roomId/config` | 猜拳或选人中更新 `autoPickMode` 或 `presetOrder`。自定义列表允许只列部分球员，不能重复 |
| `POST …/:roomId/pick` | `{ seat: 0, playerId }`。也可发送 `{ resolveTimeout: true }` 请求结算超时，提前请求返回 409 |
| `POST …/:roomId/ai-step` | 在 `aiPending` 时请求 AI 选一人。也可在 900 毫秒后读取快照，服务端自动处理 |
| `POST …/:roomId/quick-draft` | 保留已有结果并按当前顺序交替选完，两队各 10 人，剩 4 人 |
| `POST …/:roomId/lineup` | `starterIds` 为本队五个不同的 ID，顺序对应场上槽位。可同时提交 `offensePlay`、`defenseScheme`、`intensity`、`venueId`、`plateMode` |
| `POST …/:roomId/start-match` | 仅在阵容阶段接受一次，返回 `{ matchId, initialSnapshot }`，沿用现有比赛 WebSocket |

除开赛外，各接口都返回房间快照。`phase` 依次为 `rps → draft → lineup → match → final`。`rpsResult` 包含 `round, choice, aiChoice, tie, winnerSeat`。`pool` 只含剩余球员，按 `draftRank` 排序。选中者可通过 `getShiyanPlayer(id)` 查阅。`picks` 记录每次的 `seat, playerId, source, pickedAt`，其中 `source` 为 `human`、`ai`、`timeout` 或快速选人的 `auto`。`seats[]` 含 `seat, side, controller, playerIds, starterIds, benchIds, tactics`。

`serverNow`、`pickDeadlineAt` 和 `pickedAt` 均使用 Unix 毫秒。每轮 8 秒，`currentSeat` 表示当前席位。读取和操作先按原截止时间补算，迟到的选人请求只返回结算后的快照。`rank` 先按自定义顺序，再按默认顺位，`random` 在余下球员中均匀抽取。AI 兼顾总评、位置深度和剩余人数，优先为每个位置选两人。选完后双方默认各位置取最高顺位，缺位置时取总评最高的五人，其余五人为替补。

经典比赛在 `MatchEngine` 中标为 `isClassic: true`，从共享名册创建满体力球员，沿用直播、换人、战术、觉醒和战报逻辑。终场通过 `match:final.report` 返回完整战报和 `ultimates`，也可用现有战报 GET 接口读取。经典比赛不写 SQLite，不进入生涯历史，不受赛季推进或重置影响。每分钟清理闲置满一小时的房间与关联比赛，有直播连接的进行中比赛保留。服务重启会清空房间和经典战报。

#### 生涯名册与外观数据

`SHIYAN_24` 按 `s01` 至 `s24` 排列。SQLite 的 `players.id`、球员图鉴和比赛共用这些 ID，`umxyf53rah6bq` 作为 `s22` 的输入别名。原名册信息保存在 `h, w, hair, glasses, classGroup`。引擎按篮球位置换算 `heightCm` 和 `weightKg`，用于篮板和碰撞。渲染以外观档案为准，马博和信砚杰佩戴眼镜，Bellingham 无眼镜。无袖球衣的 `kitPalette` 含 `primary, secondary, number, shorts, socks, sneakerAccent, pattern, sleeveless`。

`GET /api/catalog/24` 返回 `{ players }`，每人含五维 `ratings`、`bio`、`trait`、`draftRank`、完整 `ultimate` 和下表字段。以数据库实时补充 `ownerTeamId, ownerTeamName, ownerTeamColor, isUserOwned, isStarter, salary, contractYears`。自由球员的三个归属字段为 `null`。

数据库表结构保持不变。启动时若 `league_meta.seeded_version` 缺失或不等于 `'2'`，同一事务内清空旧生涯并重新播种，失败则回滚。版本 2 再次启动保留进度。实验赤焰飓风首发依次为单曦、范潇宁、杜彦霏、杨添淇、马博，替补为五名青训球员。其余 19 名球星在七支对手球队首发，另有 12 名自由球员。


`shared/basketball-constants.js` 导出 `ULTIMATE_RULES`、`ULTIMATE_SKILLS`、`PLAYER_VISUAL_PROFILES`。
`getUltimateForPlayer(player)` 先查显式 `ultId`，再查球员 ID 和位置，缺省使用控卫技能。
`getVisualProfileForPlayer(player)` 支持球员 ID、`v01` 至 `v24` 和含 `visualProfileId` 的对象。未登记的球员按 ID 稳定映射到 24 份档案之一，转会后外观保持一致。

`server/src/db/store.js` 的 `roster()` 在读取时调用 `enrichPlayer()`。因此 `GET /api/roster` 的首发和替补、`GET /api/scout/:teamId` 的球员名单、`GET /api/trade/market` 的各队阵容与自由球员，以及比赛引擎使用相同的九个字段。

| 字段 | 含义 |
|---|---|
| `ultId`、`ultName`、`ultEn` | 技能 ID、中文名、英文名 |
| `ultTrigger`、`ultKind`、`ultTheme` | 触发摘要、攻防类型、演出主题 |
| `ultArt`、`ultDesc`、`visualProfileId` | 技能立绘路径、说明、外观档案 ID |

24 人的 `art` 和 `ultArt` 共用 `/assets/cards/s01.webp` 至 `/assets/cards/s24.webp`，其他球员保留位置技能和可空肖像。

登录后，每个标签页在 `/ws/online?presence=1&compact=1&token=…` 维持一条全站连接，切换页面或退到后台仍可接收约战，重连补发未过期的邀请。进入和离开联机页发送 `lobby:watch`，载荷为 `{ watching: true/false }`，仅订阅期间接收大厅和房间推送、参与赛前手动操作。旧客户端默认订阅。服务器每 25 秒检查会话并用 ping/pong 清理失联连接。任一标签页在线即显示在线，联机房间中的球队优先显示比赛中。

### 2.2 WebSocket 协议 (`ws://<host>/ws/match/:matchId`)

倍速和战术指令可在消息顶层携带递增的 `controlId`。服务器在发给操作方的快照或增量顶层回传已处理的序号，包含拒绝或状态无变化的情况。客户端在确认前保留各控件的最新选择，模拟与比分仍以服务端为准。断线清除待确认状态。
- **Server → Client (`WS_SERVER_EVENTS`)**：
  1. `match:snapshot`（15 Hz）包含时钟、比分、24s 进攻表、球权、3D 球轨迹、球员、双方数据、犯规、暂停、气势、当前战术、场馆画板和 `activeUltimate`。
     `physicsTick` 为累计物理步数，教练指令回包和暂停可重复同一步。客户端按实际到包间隔平滑播放，重复步只同步状态，旧快照缺少此字段时按倍速估算步长。迟包时球员水平位置最多预测 25 毫秒，进球、落点和动作仍由服务端决定。
     - 比赛连接加 `?compact=1` 后，首帧、换人、积压恢复和终场发送完整快照。其余帧使用 `match:delta`，跳过完全相同的状态。按同一连接的接收顺序，用 `state` 覆盖顶层字段，按数组下标合并 `players/homeBench/awayBench` 中的球员字段，按字段合并 `liveAnalytics`。嵌套值整体替换。重连重新建立基准。
     - 联机大厅连接加 `compact=1` 时，若该用户的所有连接都支持精简格式，`room:update` 的 `pool` 返回剩余球员 ID 列表。联机房间操作请求可用 `compact: true` 获取同一格式。完整资料来自共享球员表或初始房间，客户端兼容两种格式。
     - 约战时服务端独立随机抽取球场和时段。双方赛前共享同一组 `venueId`、`plateMode`，排阵和准备操作沿用抽签结果，开赛后可用 `coach:plate` 切换时段。
  2. `match:callout`：三层漫画叙事提示 + 世界坐标拟声词弹窗 (`worldPos`, `popText`) + 球员气泡 (`speech`)。
  3. `match:cutin`：王牌必杀/战术切入横幅。
  4. `match:dare_offer`：末节/胶着/暂停时的限时生死豪赌挑战（带燃烧引线）。
  5. `match:shot_event`：出手命中/打铁 + 球网震荡/彩带/压哨 VFX 触发。
  6. `match:final`：终场哨响、`reportId` 和完整 `report`。
  7. `WS_SERVER_EVENTS.ULTIMATE`（`match:ultimate`）携带大招双方、触发原因、世界坐标、结果和四段演出参数，随后仍发送兼容事件 `match:cutin`。完整字段见 `shared/protocol.js`。
- **Client → Server (`WS_CLIENT_COMMANDS`)**：
  `coach:speed` (`0|1|2|4`)、`coach:tactics`、`coach:timeout`、`coach:sub`、`coach:skill`、`coach:dare`、`coach:sim_end`、`coach:plate` (`day|dusk|night`)、`coach:ult_done`。

#### 直播快照与大招时序

`publicPlayer(p)` 同时用于 `players`、`homeBench` 和 `awayBench`。快照新增 `ultId`、`ultName`、`ultEn`、`ultTrigger`、`ultKind`、`ultTheme`、`ultArt`、`ultReady`（场上、未罚离且能量够用）、`awakened`（`hot > 0`）、`hot`（剩余强化出手次数）、`visualProfileId`、`heightCm`、`weightKg`。完整发型和配件只需按 ID 从共享表读取。

1. `MatchEngine.release()` 完成出手测量和球轨迹更新后，调用 `server/src/engine/ultimates.js` 的 `evaluateAutoUltimate()`。独立随机流决定是否触发和成败。`resolveUltimate()` 发布事件，将自动结果暂存在当前回合的 `pendingUltimate`。
2. 1× 或 2× 下，`snapshot().activeUltimate` 是当前事件的浅拷贝，重连可按 `ultEventId` 去重。演出期间仍发布快照，比赛状态保持 `live`。客户端完成或跳过时发送 `WS_CLIENT_COMMANDS.ULTIMATE_DONE`（`coach:ult_done`），载荷为 `{ ultEventId? }`。匹配或省略 ID 都会立即解除等待并推送快照，过期 ID 无效。
3. 等待最多 48 个 15 Hz 定时帧，0× 冻结倒计时。叫暂停、切换 4×、直接推进、快进或终场都会清除等待，快照中的 `activeUltimate` 恢复为 `null`。4× 和 `simToEnd()` 仍产生相同的事件与比赛结果。
4. 球抵筐时，`resolveShot()` 调用 `applyUltimateShotOutcome()`，按预告结果走统一的 `settleShot()`。手动 `coach:skill` 由 `triggerCoachAwaken()` 即时处理。详见[大招与王牌觉醒](basketball-mechanics.md#v3-ultimates)。

### 2.3 Frontend ↔ Scene3D 冻结类接口 (`client/src/campus/matchRenderer3D.js`)
```js
new MatchRenderer3D({ container, venueId, plateMode, risograph, cameraMode, onFrame })
// 方法: init() [async], applySnapshot(snap), triggerShotVfx(ev), triggerCutinVfx(),
//       setVenue(id), setPlateMode(mode), setRisograph(bool), setCameraMode(mode),
//       getBallScreenPos(), projectSimToScreen(simX, simY, simZ), dispose()
```

---

## 3. LNSY 实景 3D 校园球场几何审计与坐标变换 (Geometry Audit)

> **关键审计发现**：经逐行核验 `00-config.js`、`01-mapdata.js`、`14-facade.js` (`orthoSnap`)、`18-sites.js` (`siteRect`, `bballLines`, `hoopGeo`, `buildSites`) 与 `20-front.js` (`buildFrontPlatform`, `buildWestLow`)，并用 Three.js `Matrix4` 实算确认——`shared/basketball-constants.js` 中的 `LNSY_VENUES` 数值是由未经 `orthoSnap` 处理的原始地图顶点估算的，与 `18-sites.js` 实际生成的 3D 球场及篮筐存在 **10–88 cm** 的位置/尺寸偏差，且存在两处必须精确补偿的篮筐几何陷阱！

### 3.1 实景 3D 球场精确世界坐标（单位：米，Three.js 右手系 `+X` 东、`+Z` 南、`+Y` 上）

| 场馆 ID | 所属部件 / 地图源 | `cx` (实际 vs 常量) | `cz` (实际 vs 常量) | 组偏移 `groupY` | 板面顶 / 标线 `y` | 实际长 `Lc` × 宽 `Wc` (vs 常量) | `alongX` | `bballLines` 内部标线缩放 `s` |
|---|---|---|---|---|---|---|---|---|
| **`lnsy_j_east`** | `site.J` 东场 (`pitch2`, `s=+1`) | **`37.2076`** (`37.338`) | **`-67.3833`** (`-67.144`) | **`+0.550`** (`H0`) | `0.620` / **`0.625`** | **`29.2698 × 14.3705`** (`29.5 × 15.25`) | `true` | `0.9580` |
| **`lnsy_j_west`** | `site.J` 西场 (`pitch2`, `s=-1`) | **`6.4379`** (`6.338`) | **`-67.3833`** (`-67.144`) | **`+0.550`** (`H0`) | `0.620` / **`0.625`** | **`29.2698 × 14.3705`** (`29.5 × 15.25`) | `true` | `0.9580` |
| **`lnsy_l_ne`** | `site.L` 东北场 (`pitch6+7`, `i=1,j=0`) | **`-82.8304`** (`-82.727`) | **`-92.6470`** (`-92.742`) | **`-0.325`** (`-(0.27+0.055)`) | `-0.255` / **`-0.250`** | **`22.0260 × 9.6548`** (`22.09 × 10.07`) | `false` | `0.6437` |

*(注：`site.L` 其余三块全场中心分别为 `L_NW (-94.4851, -92.6470)`、`L_SW (-94.4851, -67.8210)`、`L_SE (-82.8304, -67.8210)`，同为 `22.0260 × 9.6548 m`、`linesY = -0.250`、`alongX = false`。)*

### 3.2 精确 3D 篮筐中心世界坐标 `(x, y, z)` 与两大几何陷阱

`18-sites.js` 中 `hoopGeo()` 的本地篮圈中心为 `(1.575, 3.05, 0)`（内径 `0.45 m`，篮板前表面位于本地 `x = 1.18`），经 `wm.multiply(lm)`（`alongX=false` 时 `rotateY(+π/2)` 使本地 `+X → 世界 -Z`、本地 `+Z → 世界 +X`）并叠加父组 `position.y` 后，精确世界坐标如下：

| 场馆 ID | 客队篮筐 (`sd = -1`, `simX = -12.425`) | 主队篮筐 (`sd = +1`, `simX = +12.425`) | 篮筐中心距球场中心 | 篮板前表面偏移 |
|---|---|---|---|---|
| **`lnsy_j_east`** | **`(24.1478, 3.6000, -67.3833)`**（西筐） | **`(50.2675, 3.6000, -67.3833)`**（东筐） | `13.0599 m` | 距筐外侧 `0.395 m` (`x=23.7528 / 50.6625`) |
| **`lnsy_j_west`** | **`(-6.6220, 3.6000, -67.3833)`**（西筐） | **`(19.4978, 3.6000, -67.3833)`**（东筐） | `13.0599 m` | 距筐外侧 `0.395 m` (`x=-7.0170 / 19.8928`) |
| **`lnsy_l_ne`** | **`(-82.8304, 2.7250, -83.2090)`**（南筐） | **`(-82.8304, 2.7250, -102.0850)`**（北筐） | `9.4380 m` | 距筐外侧 `0.395 m` (`z=-82.8140 / -102.4800`) |

> **陷阱 A — 垂直 `7.5 cm` 高差**：`18-sites.js` 把球场底板从本地 `y=0` 挤出到 `0.07`、标线画在 `0.075`，但 `hoopGeo()` 仍放在本地 `y=0`（篮圈本地 `y=3.05`）。因此实际篮筐比标线面仅高 **`2.975 m`**（J 场 `3.600 m` 而非 `3.675 m`；L 场 `2.725 m` 而非 `2.800 m`）。
>
> **陷阱 B — 水平非线性篮筐偏移（L 场高达 `33.6 cm` 穿板误差！）**：`hoopGeo()` 的实例矩阵缩放恒为 `1.0`，故实际 3D 篮筐永远距底线固定内收 `1.575 m`，而非按球场长度等比缩放！若直接用 `simX * (Lc / 28)` 线性映射：
> - J 场 `12.425 × (29.2698 / 28) = 12.9885 m` vs 实际 `13.0599 m`（短 **`7.1 cm`**）；
> - L 场 `12.425 × (22.0260 / 28) = 9.7740 m` vs 实际 `9.4380 m`（**超出 `33.6 cm`，投篮直接穿进 `9.833 m` 处的透明篮板！**）。

### 3.3 零误差 `Sim → LNSY World` 分段线性映射公式（供 `matchRenderer3D.js` 使用）
采用**以篮筐为锚点的分段线性映射**，同时保证球员双脚 100% 贴地、底线不越界、且所有投篮 100% 穿心通过实景 3D 篮圈：

```js
// 实景精确参数（可直接由运行期 scene 中 site.J / site.L 实测，或使用下述经 orthoSnap 核验的精确表）
export const LNSY_EXACT_COURTS = {
  lnsy_j_east: { cx: 37.207625, cz: -67.38325, floorY: 0.625, rimY: 3.600, length: 29.26975, width: 14.3705,  alongX: true  },
  lnsy_j_west: { cx: 6.437875,  cz: -67.38325, floorY: 0.625, rimY: 3.600, length: 29.26975, width: 14.3705,  alongX: true  },
  lnsy_l_ne:   { cx: -82.830375, cz: -92.647,  floorY: -0.250, rimY: 2.725, length: 22.026,  width: 9.65475,  alongX: false },
};

const SIM_HALF_L = 14.0, SIM_HALF_W = 7.5, SIM_RIM_X = 12.425, SIM_RIM_Y = 3.05, HOOP_INSET = 1.575;

export function simToLnsyWorld(simX, simY, simZ, court) {
  const halfL = court.length / 2;
  const rimDist = halfL - HOOP_INSET;              // 实景篮筐距中线距离（J: 13.0599, L: 9.4380）
  const sign = simX < 0 ? -1 : 1;
  const ax = Math.abs(simX);
  // 1) 纵向 u：分段线性锚定 simX = ±12.425 -> ±rimDist，±14.0 -> ±halfL
  const u = ax <= SIM_RIM_X
    ? sign * (ax / SIM_RIM_X) * rimDist
    : sign * (rimDist + ((ax - SIM_RIM_X) / (SIM_HALF_L - SIM_RIM_X)) * HOOP_INSET);
  // 2) 横向 v：线性缩放到实景场宽
  const v = (simZ / SIM_HALF_W) * (court.width / 2);
  // 3) 高度 y：simY=0 贴死标线面 floorY，simY=3.05 精准对齐实景篮圈 rimY (2.975/3.05 比例)
  const y = court.floorY + simY * ((court.rimY - court.floorY) / SIM_RIM_Y);
  // 4) 朝向旋转（与 18-sites.js placeGeo 的 rotateY(+π/2) 严格一致）
  return court.alongX
    ? { x: court.cx + u, y, z: court.cz + v }
    : { x: court.cx + v, y, z: court.cz - u }; // +simX 指向正北(-Z)篮筐
}
```
> **运行期自校验提示**：加载完校园后，也可遍历 `PARTS.get('site.J.hoops')` / `PARTS.get('site.L.hoops')` 内 `InstancedMesh`（第 3 个子节点为 `M.rim` 篮筐），对每个实例矩阵执行 `new THREE.Vector3(1.575, 3.05, 0).applyMatrix4(instMat).applyMatrix4(im.matrixWorld)`，即可在运行期 100% 校验上述篮筐坐标。

### 3.4 推荐三视角机位与实景地标构图
- **`lnsy_j_east` / `lnsy_j_west`（东西向，主楼在北 `-Z`）**：
  - `broadcast`：南侧高位 `(cx, floorY + 13.5, cz + 21.5)` 看向 `(cx, floorY + 1.2, cz - 1.0)` → 正对主教学楼南立面、中央蓝穹顶钟楼、金色“辽宁省实验中学”大字与葡萄藤长廊 (`lm.pergola`)，且避开南缘梧桐树冠 (`z ≈ -48.8`) 遮挡。
  - `vertical`：底线后方 2K 视角 `(cx - 21.5, floorY + 9.5, cz)` 看向 `(cx + 4.0, floorY + 1.5, cz)`（可随进攻方向翻转，同时通知 HUD 旋转进攻箭头为 `▲/▼`）。
- **`lnsy_l_ne`（南北向，体育馆与 6 根 15m 高杆灯在西 `-X`）**：
  - `broadcast`：东侧高位 `(cx + 18.5, floorY + 12.0, cz)` 看向 `(cx - 1.5, floorY + 1.2, cz)` → 将西侧 6 根高杆投光灯 (`site.flood`, `x = -101.51`)、体育馆 (`b.gym`) 与逸夫图书馆 (`b.library`) 完整收入背景！
  - `vertical`：南底线外 `(cx, floorY + 8.5, cz + 17.5)` 看向 `(cx, floorY + 1.5, cz - 4.0)`（正望图书馆与主楼方向）。

---

## 4. `lnsy-vendor` 场景组织与 4-Plate Risograph 安全着色指南

### 4.1 全局场景对象组织结构
- **`modelRoot`** (`THREE.Group`)：挂载全部 7 个根分组（均注册在 `PARTS: Map<id, part>`）：
  - `zone.teach`（主教学楼 `b.main`、科技楼 `b.tech`、图书馆 `b.library`、连廊 `b.bridge` 等）
  - `zone.sport`（跑道 `track`、足球场 `field`、体育馆 `b.gym`、篮球场 `site.J`/`site.L`/`site.N`、网球场 `site.K`、高杆灯 `site.flood`、南看台 `stand`、两端塑胶 `ground.endRubber`）
  - `zone.life`（食堂、宿舍、小卖部）、`zone.garden`（葡萄藤长廊 `lm.pergola`、升旗台 `lm.flag`、明心亭）、`zone.ground`（草坪、道路、抬高平台 `ground.platform`、梧桐树池 `ground.planes`、低区柏油 `ground.westLow`、树木 `ground.trees.*`）、`zone.city`（背景住宅与城市道路）、`section`（东墙外构造剖切展台，比赛模式建议直接 `visible = false` 隐藏）。
- **网格元数据**：`registerPart()` 自动给 `modelRoot` 内每个非特效网格打标：
  - `mesh.userData.partId`（如 `'b.main.walls'`, `'site.J.surface'`, `'site.J.hoops'`, `'ground.trees.plane'`）
  - `mesh.userData.baseMat`（原始材质引用，且加入 `BASE_MATS`；材质自身携带 `mat.userData.key` 指向 `MATLIB` 键名，如 `'beigeStone'`, `'glass'`, `'paint'`, `'epdm'`, `'pc'`, `'net'`, `'rimRed'`, `'tree'`, `'fencemesh'`）
  - 特效网格标记 `userData.fx = true`（灯晕精灵 `GLOWS`、夜间地面光斑 `POOL_MAT.mesh`、水体反射镜 `G_WATER_REFL.obj`），不会被 `registerPart` 纳入 `baseMat`。
- **`SKY` 与 `LIGHTS`（直接挂在 `scene` 下，不在 `modelRoot` 内）**：
  - `SKY`: `{ dome (ShaderMaterial, R=3000, renderOrder=-10), mat, envDay, envNight, stars, moon, glowPts }`
  - `LIGHTS`: `{ hemi, sun (+target), flood[] (3 盏 SpotLight 覆盖 L 场 6 杆), spots[], interior[] }`
  - `applyNight(t ∈ [0,1])` 统一驱动太阳/环境光、高杆投光灯 `LIGHTS.flood`、夜间自发光 `NIGHT_EMISSIVE[]`、星月与光晕。

### 4.2 4-Plate Risograph 可逆转换与 6 大避坑清单
**推荐分板映射规则**（遍历 `modelRoot` 所有 `o.isMesh && !o.userData.fx`，切换回实景时直接 `o.material = o.userData.baseMat` 零残留复原）：

| Risograph 印版 | 匹配规则 (`partId` / `mat.userData.key`) | 目标风格处理 |
|---|---|---|
| **Plate 1 · 远景天空** | `SKY.dome`（替换 `SKY.dome.material`） | 定制 Ben-Day 网点渐变天空 Shader（日 `#ffc928→#ff9d1c` / 暮 `#f2452b→#c21f2c` / 夜 `#122a7c→#0b1748`） |
| **Plate 2 · 建筑背景剪影** | `partId` 以 `b.` 或 `city.` 开头（除 `glass`/`curtainGlass`/`gold` 外） | 深靛蓝平涂 `MeshToonMaterial`（暮 `#1c2f86` / 日 `#233b7a` / 夜 `#121c4a`）；窗玻璃 `glass`/`curtainGlass` 替换为程序化随机亮黄 `#ffd34d` 窗格 Canvas 贴图 |
| **Plate 3 · 中景设施与树木** | `ground.trees.*`, `lm.pergola`, `stand.*`, `ground.wall*`, `ground.planes.*`, `site.flood` | 暖橘/琥珀/暮蓝平涂（暮 `#ff9a5a` / 日 `#e8a855` / 夜 `#34517a`）叠加 45° 深墨斜网点纹理 |
| **Plate 4 · 比赛球场与地坪** | `site.J.*`, `site.L.*`, `ground.frontRubber`, `ground.westLow`, `track.*`, `field.*` | 高辨识度双色平涂球场（如绿松 `#239a78` / 深青 `#0f6a62` 或复古柏油 `#223052`）+ 暖粉笔白 `#fbf0d9` 标线 + 鲜红 `#e2311f` 篮筐 |

**必须规避的 6 个渲染陷阱**：
1. **切勿直接覆写 `alphaTest` 镂空材质为不透明球/片**：`ground.trees.*` 使用 `TREE_ATLAS.mat`（含 `map: TREE_ATLAS.tex`, `alphaTest: 0.42`, `side: DoubleSide` 及 `customDepthMaterial: TREE_ATLAS.depth`），`M.net`（球网）、`M.fence`（网球围网）、`M.ironBars`、`M.ivy`、`M.vine` 均依赖 `alphaTest`！Risograph 替代材质**必须**继承原 `map` 与 `alphaTest`（可将树木 `vertexColors` 设为 `false` 以去掉写实绿叶色差、统一染成暖橘剪影）。
2. **保护透明篮板 (`M.pc`)**：`site.*.hoops` 中的透明 PC 篮板必须维持 `transparent: true, opacity: 0.35, depthWrite: false`（可微调蓝白线条边），否则篮板变成实体色块挡住篮筐！
3. **保留标线 `polygonOffset`**：`M.paint`、`M.turfLine`、`M.epdmOverlay`、`M.acrylicRed` 仅高出地面 `5 mm`，Risograph 标线材质必须保留 `polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4` 以防广播视角 Z-fighting。
4. **注意 `InstancedMesh.instanceColor` 乘法**：`stand.seats`、`ground.trees.*`、`ground.bikeShed` 带有每实例颜色 `instanceColor`（Three.js 会自动与 `material.color` 相乘），着色前需知晓其乘法叠加特性。
5. **关闭 ACESFilmic 与昂贵后处理**：Risograph 模式下将 `renderer.toneMapping` 切为 `THREE.NoToneMapping`（防止 `#f2452b`/`#ffd34d`/`#fbf0d9` 专色发灰）、关闭 `GTAOPass` 与 `REFLECTORS` 水面镜面反射；切回实景（`setRisograph(false)`）时恢复 `ACESFilmicToneMapping` 与原始 `SKY.mat`。
6. **静态阴影缓存 + 轻量人物贴地阴影**：`lnsy-vendor/02-core.js` 默认 `renderer.shadowMap.autoUpdate = false`。比赛渲染器保持校园静态阴影贴图按需刷新（仅在切换日/暮/夜画板时 `markShadowDirty()`），10 名动态球员与篮球改用高对比度深墨色贴地圆形/椭圆平面投影（`MeshBasicMaterial` + `polygonOffset`），兼顾纯正二次元漫画硬阴影与 SwiftShader WebGL 下流畅 60fps！
