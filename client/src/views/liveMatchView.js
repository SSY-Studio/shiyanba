// ============================================================================
// COURT BOSS // Live 3D LNSY Campus Match + Diegetic Sports Manga HUD
// Implements comic-poster-ui/references/match-stage-and-hud.md Section 3
// ============================================================================

import '../styles/match-hud.css';
import {
  COURT_SIM,
  OFFENSIVE_PLAYS,
  DEFENSIVE_SCHEMES,
  INTENSITY_LEVELS,
  MATCH_RULES,
  POSITIONS,
  ULTIMATE_RULES,
  getUltimateForPlayer,
} from '@shared/basketball-constants.js';
import { cleanHudText, createUltimateOverlay } from './ultimateOverlay.js';
import { enhanceComicSelects, syncComicSelect, closeAllComicSelects } from './comicSelect.js';
import { MatchRenderer3D } from '../campus/matchRenderer3D.js';
export { preloadPlayerAssets } from '../campus/playerSkeleton3D.js';
import '../styles/pro-analytics.css';
import {
  normalizeLiveAnalytics, scoreMetrics, renderEventsHTML, renderGroupedFotMobStatsHTML,
  renderMomentumHTML, renderRatingsCourtHTML, renderShotsHTML,
} from './proDataWidgets.js';
import { api, connectMatchSocket } from '../api/client.js';
import { courtSfx } from '../audio/courtSoundEngine.js';
import {
  escapeHtml,
  formatClock,
  triggerComicPop,
  normalizeAssetUrl,
  ratingTierClass,
  PLAY_DIAGRAMS,
  renderHalfCourtSVG,
} from './helpers.js';

const offenseMeta = { horns_pnr: '挡拆', five_out: '5-OUT', princeton: '传切', iso_clutch: '单打' };
const defenseMeta = {
  man_to_man: '盯人', zone_23: '2-3联防', box_one: '一盯四联', switch_all: '换防', full_press: '紧逼',
};
const timeoutIntensity = ['死守', '稳健', '攻守平衡', '疾风偏攻', '全场狂轰'];
const timeoutOffense = {
  horns_pnr: '牛角双挡拆', five_out: '五外跑轰', princeton: '普林斯顿', iso_clutch: '王牌单挑',
};
const timeoutDefense = {
  ...defenseMeta, man_to_man: '人盯人', switch_all: '无限换防', full_press: '全场紧逼',
};
const subHint = '点选一名首发和一名替补即可换人，先选谁都可以';

// Older snapshots and catalogs may predate the v7 trigger metadata.
const AUTO_ONLY = new Set(['s01', 's02', 's04', 's08', 's13', 's17', 's19', 's24',
  'ult_role_pg', 'ult_role_sg', 'ult_role_sf', 'ult_role_pf', 'ult_role_c']);
const DEFENSE_ONLY = new Set(['s01', 's06', 's09', 's23', 'ult_role_c']);

function resolveUltimate(player) {
  const ult = getUltimateForPlayer(player);
  const key = ult.playerId ?? ult.id;
  const triggerMode = player.ultTriggerMode ?? ult.triggerMode ??
    (AUTO_ONLY.has(key) ? 'auto_only' : 'manual_or_auto');
  const sideScope = player.ultSideScope ?? ult.sideScope ??
    (key === 's21' ? 'both' : DEFENSE_ONLY.has(key) ? 'defense' : 'offense');
  return { ult, triggerMode, sideScope };
}

function shortUltimate({ triggerMode, sideScope }) {
  if (triggerMode === 'auto_only') return '仅自动';
  return sideScope === 'both' ? '手·双' : sideScope === 'defense' ? '手·防' : '手·攻';
}

function jerseyOf(p) {
  return p.num ?? p.jerseyNum ?? p.jersey ?? '–';
}

function foulsOf(p) {
  return p.fouls ?? p.pf ?? p.stats?.fouls ?? 0;
}

function benchLocked(p) {
  return p.fouledOut || foulsOf(p) >= 6;
}

function timeoutMarkup() {
  return `
    <div id="hud-timeout-modal" role="dialog" aria-modal="true" aria-labelledby="to-title" tabindex="-1">
      <div class="to-dock">
        <header class="to-header">
          <div class="to-heading">
            <span class="to-kicker" id="to-status"></span>
            <h2 id="to-title"></h2>
          </div>
          <div class="to-scoreboard">
            <span id="to-home"></span><strong id="to-score"></strong><span id="to-away"></span>
          </div>
          <div class="to-time"><strong id="to-clock"></strong><span id="to-remaining"></span></div>
        </header>
        <div class="to-body">
          <section class="to-roster">
            <h3>阵容轮换 <small>ON-COURT 5 vs BENCH</small></h3>
            <div id="to-sub-hint" role="status">${subHint}</div>
            <h4>场上首发 <small>ON COURT</small></h4>
            <div id="to-starters-list" class="to-list"></div>
            <h4>替补席 <small>BENCH</small></h4>
            <div id="to-bench-list" class="to-list"></div>
          </section>
          <section class="to-tactics">
            <h3>攻防指挥台 <small>GAME PLAN</small></h3>
            <h4>偏守 ↔ 偏攻 <small>INTENSITY</small></h4>
            <div class="to-options to-intensity">
              ${timeoutIntensity.map((label, i) =>
                `<button data-to-int="${i + 1}"><b>${i + 1}</b> ${label}</button>`).join('')}
            </div>
            <h4>进攻战术 <small>OFFENSE</small></h4>
            <div class="to-options to-offense">
              ${Object.entries(timeoutOffense).map(([id, label]) => `
                <button data-to-off="${id}" title="${escapeHtml(OFFENSIVE_PLAYS[id].desc)}">
                  ${label}<small>${escapeHtml(OFFENSIVE_PLAYS[id].nameEn)}</small>
                </button>`).join('')}
            </div>
            <h4>防守策略 <small>DEFENSE</small></h4>
            <div class="to-options to-defense">
              ${Object.entries(timeoutDefense).map(([id, label]) =>
                `<button data-to-def="${id}" title="${escapeHtml(DEFENSIVE_SCHEMES[id].desc)}">${label}</button>`).join('')}
            </div>
          </section>
        </div>
        <footer><button class="btn-racing" id="btn-timeout-resume">▶ 继续比赛 RESUME MATCH</button></footer>
      </div>
    </div>`;
}

const foulLabels = {
  shooting_foul: '投篮犯规', bonus_foul: '加罚犯规', and_one: '2+1 加罚', technical: '技术犯规',
  charge: '带球撞人', reach_in: '打手犯规',
};
const bodyBump = { text: '对抗!!', tone: 'ink' };
const contactImpacts = {
  block: { text: '大帽!!', tone: 'red' },
  screen: { text: '掩护!', tone: 'gold' },
  boxout: { text: '卡位!', tone: 'ink' },
  knockdown: { text: '倒地!', tone: 'red' },
  elbow: { text: '铁肘!!', tone: 'gold' },
  body_bump: bodyBump,
  bump: bodyBump,
};

const popLabels = {
  steal: '抢断!!', STL: '抢断!!', block: '大帽!!', BLK: '大帽!!', BOX: '卡位!',
  boxout: '卡位!', MISS: '未中!', '+2': '命中 +2', '+3': '三分 +3',
};

function calloutImpact(ev) {
  const pop = cleanHudText(ev.popText);
  let text = pop || '高光!!';
  if (pop.includes('零吹罚')) text = '零吹罚!!';
  else if (/2\s*\+\s*1|and\s*1/i.test(pop)) text = '2+1!!';
  else if (Object.hasOwn(popLabels, pop)) text = popLabels[pop];
  else if (Object.hasOwn(popLabels, ev.category)) text = popLabels[ev.category];
  const tone = ev.popColor === 'red' || ev.side === 'away' ? 'red'
    : ['2+1!!', '抢断!!', '零吹罚!!'].includes(text) ? 'gold' : ev.side === 'home' ? 'blue' : 'ink';
  return { text, tone, key: ev.id };
}

function shotImpact(ev) {
  const away = ev.side === 'away';
  if (ev.buzzerBeater) return { text: '压哨绝杀!!', tone: 'gold' };
  if (ev.andOne || (ev.foul && Number(ev.points) === 2)) return { text: '2+1!!', tone: 'gold' };
  if (ev.isDunk) return { text: '暴扣!!', tone: 'gold' };
  if (Number(ev.points) === 3) return { text: '三分 +3', tone: away ? 'red' : 'gold' };
  if (ev.swish) return { text: '空心 +2', tone: away ? 'red' : 'blue' };
  return { text: `命中 +${ev.points || 2}`, tone: away ? 'red' : 'ink' };
}

function pergolaLane(simX, cameraMode) {
  if (cameraMode !== 'broadcast' || !Number.isFinite(simX)) return 'center';
  return simX < -2.2 ? 'left' : simX > 2.2 ? 'right' : 'center';
}

const burstPoints = '5,46 34,35 13,14 61,26 53,5 90,20 108,4 124,17 155,5 153,20 ' +
  '203,6 186,27 234,17 208,39 235,50 201,56 225,80 177,67 181,86 145,72 ' +
  '122,87 103,72 65,86 72,68 20,82 40,59 7,62 27,49';

function advanceFreeThrowTrip(previous, ft, foulCall, quarter) {
  const total = Math.max(1, Number(ft.totalAttempts ?? foulCall?.ftsTotal ?? 2));
  const key = foulCall?.id || `${ft.shooterId}:${total}:${quarter}`;
  const trip = previous?.key === key && previous.total === total ? previous : null;
  const zeroBased = ft.attemptIndex === 0 || !!trip?.zeroBased;
  const attempt = zeroBased ? Number(ft.attemptIndex ?? 0) + 1 : Number(ft.attemptIndex || foulCall?.ftsCurrent || 1);
  const currentIdx = Math.max(1, Math.min(total, attempt));
  const made = Math.min(currentIdx, Math.max(0, Number(ft.madeSoFar ?? foulCall?.ftsMade ?? trip?.made ?? 0)));
  const current = currentIdx - 1;
  const outcomes = trip?.outcomes || Array(total).fill('pending');
  if (Array.isArray(ft.attemptResults)) {
    for (let i = 0; i < total; i++) {
      const value = ft.attemptResults[i];
      outcomes[i] = value === 'made' || value === 'miss' ? value : 'pending';
    }
  } else if (!trip) {
    // Older snapshots only provide the cumulative count and active attempt.
    outcomes.fill('miss', 0, current);
    outcomes.fill('made', 0, made);
  } else {
    // The score can arrive on the release tick or together with the next prep.
    let newMakes = made - trip.made;
    for (let i = current - 1; i >= trip.currentIdx - 1; i--) {
      if (outcomes[i] === 'made') continue;
      outcomes[i] = newMakes > 0 ? 'made' : 'miss';
      if (newMakes > 0) newMakes--;
    }
    if (newMakes > 0) outcomes[current] = 'made';
  }
  const outcome = ft.lastResult ?? outcomes[current];
  const result = ft.stage === 'result' && (outcome === 'made' || outcome === 'miss') ? outcome : null;
  if (result) outcomes[current] = result;
  if (outcomes[current] === 'pending') outcomes[current] = 'current';
  return { key, total, zeroBased, currentIdx, made, outcomes, result };
}

function moodMeta(mood) {
  switch (String(mood || 'normal').toLowerCase()) {
    case 'happy':
    case 'hot':
      return { cls: 'mood-happy', sym: '★', title: '手感火热' };
    case 'angry':
    case 'fired':
      return { cls: 'mood-angry', sym: '!', title: '斗志爆发' };
    case 'gloomy':
    case 'cold':
    case 'tired':
      return { cls: 'mood-gloomy', sym: '↓', title: '状态低迷' };
    default:
      return { cls: 'mood-normal', sym: '•', title: '状态平稳' };
  }
}

export function createLiveMatchView(root, ctx) {
  let renderer = null;
  let initializing = null;
  let socket = null;
  let matchId = null;
  let latestSnap = null;
  let isClassic = false;
  let matchIsOnline = false;
  let mySeat = 0;
  let mySide = 'home';
  let myStarters = [];
  let soloClassic = false;
  let onlineMeta;
  let homeTeam;
  let awayTeam;
  let userBenchList = [];

  // UI toggles
  let cleanMode = false;
  let drawer = 'compact';
  let tab = 'momentum';
  let shotSide = 'all';
  let eventFilter = 'all';
  let lastDrawerPaint = -Infinity;
  let drawerTimer;
  let lastBody = '';
  let rectTime = -Infinity;
  let fpsTime = -Infinity;
  let frameDuration = 0;
  let worldTop = 0;
  let prevHudState = new WeakMap();
  const contacts = new Set();
  const events = [];
  const pendingCallouts = [];
  let pendingUltimateShot = null;
  let eventsChanged = false;
  const shots = new Map();
  let lastSnapshotShot;
  const snapById = new Map();
  const tabs = { momentum: '动量', stats: '统计', events: '事件轴', shots: '热图', ratings: '评分' };
  let formationPadOpen = false;
  let cameraMode = 'broadcast'; // 'broadcast' | 'vertical' | 'hero'
  let plateMode = 'dusk';       // 'day' | 'dusk' | 'night'
  let risograph = true;
  let subSelection = null;
  let manualPauseOpen = false;
  let lastLiveSpeed = 1;
  let focusBeforePause = null;
  let selectedAwakenId = null;
  let hoveredStarterId = null;
  let currentSpeed = 1;
  let simToEnd = false;
  let ultimateOverlay = null;
  let activeUltimate = null;
  const handledUltimates = new Set();
  const recentUltimates = new Map();
  let toastTimer;
  let finalReportId = null;

  // Live feeds & timers
  let pbpLines = [];
  let calloutTimer = null;
  let skillCutinTimer = null;
  const activeBursts = new Map();
  const recentImpacts = new Map();
  const seenFouls = new Set();
  let stripTimer = null;
  let ftTripState = null;
  const nameplatePool = new Map();

  // Cached DOM references for fast 15Hz / 60fps updates
  let dom = {};

  function canControlSpeed() {
    return !matchIsOnline;
  }

  function teamNames() {
    const me = ctx.getOnlineUser?.();
    const solo = soloClassic && !matchIsOnline;
    return {
      homeName: onlineMeta.homeClub || (!matchIsOnline && me?.clubName) || (solo ? '我方' : homeTeam.nameCn || '主队'),
      awayName: onlineMeta.awayClub || (solo ? 'AI 教练' : awayTeam.nameCn || '客队'),
    };
  }

  function syncMatchMode() {
    dom.stageRoot.classList.toggle('is-online-match', matchIsOnline);
    dom.sbHomeName.parentElement.classList.toggle('is-my-side', matchIsOnline && mySide === 'home');
    dom.sbAwayName.parentElement.classList.toggle('is-my-side', matchIsOnline && mySide === 'away');
    dom.onlineBadge.hidden = !matchIsOnline;
    dom.speeds.forEach((btn) => { btn.hidden = matchIsOnline; });
    dom.simEnd.hidden = matchIsOnline;
    dom.exitBtn.textContent = matchIsOnline ? '返回联机大厅' : '退出';
    dom.exitBtn.title = dom.finalLobby.textContent = matchIsOnline ? '返回联机大厅' : '返回主帅大厅';
    const { homeName, awayName } = teamNames();
    setText(dom.sbHomeName, homeName);
    setText(dom.sbAwayName, awayName);
    invalidateRects();
  }

  function buildShell() {
    const offOptions = Object.values(OFFENSIVE_PLAYS)
      .map((p) => `<option value="${escapeHtml(p.id)}" data-meta="${offenseMeta[p.id] || ''}"
        data-sub="${escapeHtml(p.desc)}">${escapeHtml(p.nameCn)}</option>`)
      .join('');
    const defOptions = Object.values(DEFENSIVE_SCHEMES)
      .map((d) => `<option value="${escapeHtml(d.id)}" data-meta="${defenseMeta[d.id] || ''}"
        data-sub="${escapeHtml(d.desc)}">${escapeHtml(d.nameCn)}</option>`)
      .join('');

    root.innerHTML = `
      <div class="live-stage-root" id="live-stage-root">
        <!-- 3D LNSY Campus + 4-Plate Risograph Canvas Host -->
        <div class="live-canvas-host" id="live-canvas-host"></div>

        <!-- Projected player nameplates only -->
        <div class="live-world-layer" id="live-world-layer"></div>

        <!-- Corner-Anchored Diegetic Sports Manga HUD -->
        <div class="live-hud-layer" id="live-hud-layer">

          <!-- 3.1 Top-Left Skewed Broadcast Scoreboard (skew(-7deg)) + PBP Lines -->
          <div class="hud-top-left">
            <div class="hud-scoreboard" id="hud-scoreboard" style="--sb-home:var(--blue);--sb-away:var(--red);">
              <div class="hud-sb-team home">
                <div class="hud-sb-twinbars" aria-hidden="true"><i></i><i></i></div>
                <span class="hud-sb-name" id="sb-home-name"></span>
              </div>

              <div class="hud-sb-score-seg">
                <span class="hud-sb-arrow" id="sb-arr-home">▶</span>
                <span class="hud-sb-num" id="sb-home-score">0</span>
                <span style="opacity:0.55;font:600 18px/1 var(--font-num);">-</span>
                <span class="hud-sb-num" id="sb-away-score">0</span>
                <span class="hud-sb-arrow" id="sb-arr-away">◀</span>
              </div>

              <div class="hud-sb-team away">
                <span class="hud-sb-name" id="sb-away-name"></span>
                <div class="hud-sb-twinbars" aria-hidden="true"><i></i><i></i></div>
              </div>

              <div class="hud-sb-clock-seg">
                <div class="hud-sb-clock-row">
                  <span class="hud-sb-q" id="sb-quarter">Q1</span>
                  <span class="hud-sb-time" id="sb-clock">03:00</span>
                </div>
                <span class="hud-sb-shotclock" id="sb-shotclock">24s</span>
                <div class="hud-sb-progress"><div class="hud-sb-progress-fill" id="sb-progress" style="width:0%;"></div></div>
              </div>
            </div>

            <div class="hud-status-row hud-hide-in-clean">
              <div class="hud-phase" id="hud-phase"><b id="phase-tag"></b><span id="phase-label"></span></div>
              <div class="hud-officiating-strip hud-hide-in-clean" id="hud-officiating-strip" hidden></div>
            </div>
            <div class="hud-callout-stack hud-hide-in-clean" id="hud-callout-stack"></div>
            <div class="hud-pbp-feed hud-hide-in-clean" id="hud-pbp-feed"></div>
          </div>

          <div class="hud-pergola-band hud-hide-in-clean" id="hud-pergola-band" aria-live="polite"></div>

          <!-- 3.2 Top-Right Minimal Toolbar + 260px Micro-Dotted Live Mini-Stats Drawer -->
          <div class="hud-top-right">
            <div class="hud-toolbar" id="hud-toolbar">
              <button class="hud-tool-btn" id="btn-clean-mode" title="纯净画面模式">纯净</button>
              <button class="hud-tool-btn active" id="btn-ministats" title="展开或收起专业数据中心" aria-controls="hud-ministats" aria-expanded="false">数据中心</button>
              <span class="hud-tool-sep"></span>
              <button class="hud-tool-btn active" data-cam="broadcast">转播</button>
              <button class="hud-tool-btn" data-cam="vertical">底线</button>
              <button class="hud-tool-btn" data-cam="hero">追随</button>
              <span class="hud-tool-sep"></span>
              <button class="hud-tool-btn" data-plate="day">日</button>
              <button class="hud-tool-btn active" data-plate="dusk">暮</button>
              <button class="hud-tool-btn" data-plate="night">夜</button>
              <button class="hud-tool-btn active" id="btn-riso-toggle" title="切换 4-Plate 孔版漫画 / 写实校园">孔版</button>
              <button class="hud-tool-btn active" id="btn-sound-toggle" title="开关大招与赛场音效">🔊 音效</button>
              <span class="hud-tool-sep"></span>
              <span id="hud-online-lock-badge" hidden>联机 1× 实时</span>
              <button class="hud-tool-btn" data-speed="0" aria-label="战术暂停">⏸</button>
              <button class="hud-tool-btn active" data-speed="1">1×</button>
              <button class="hud-tool-btn" data-speed="2">2×</button>
              <button class="hud-tool-btn" data-speed="4">4×</button>
              <button class="hud-tool-btn" id="btn-sim-end" title="快速模拟至终场">直达终场</button>
              <span class="hud-tool-sep"></span>
              <span class="hud-perf-badge" id="hud-perf-badge">60 FPS · -- DC</span>
              <button class="hud-tool-btn danger" id="btn-exit-live" title="返回主帅大厅">退出</button>
            </div>

            <div class="hud-ministats hud-hide-in-clean hud-avoidable" id="hud-ministats">
              <div class="ms-compact">
                <div class="ms-title"><b>实时简报 <small>LIVE</small></b><button class="hud-tool-btn" id="ms-hide" aria-label="隐藏数据中心">×</button></div>
                <div class="ms-tug-top"><b id="ms-win-home"></b><span class="ms-tug-lbl">胜率</span><b id="ms-win-away"></b></div>
                <div class="pro-split with-marker"><i id="ms-win-fill"></i></div>
                <div class="ms-tug-top ms-xpts"><b id="ms-x-home"></b><span class="ms-tug-lbl">PTS / xPTS</span><b id="ms-x-away"></b></div>
                <div class="ms-poss-pill" title="控球回合占比">
                  <div class="ms-poss-a" id="ms-poss-a"></div>
                  <div class="ms-poss-b" id="ms-poss-b"></div>
                </div>
                <div id="ms-bars-host"></div>
                <div class="ms-footer-meta">
                  <span id="ms-fouls"></span>
                  <span id="ms-timeouts"></span>
                </div>
                <button id="ms-expand" class="hud-act-btn">📊 展开专业数据中心 ⤢</button>
                <button id="ms-full-report-btn" class="hud-act-btn">完整战报</button>
              </div>
              <div class="ms-expanded">
                <div class="ms-title"><b>比赛数据中心 <small>MATCH CENTER</small></b>
                  <button class="hud-tool-btn" id="ms-shrink">收起 ↘</button></div>
                <div class="bc-tabs">${Object.entries(tabs).map(([key, label]) =>
                  '<button class="bc-tab" data-live-tab="' + key + '">' + label + '</button>').join('')}</div>
                <div class="pro-live-body" id="ms-body"></div>
              </div>
            </div>
          </div>

          <!-- Edge Skill Pre-Cast Cut-In Banner -->
          <div id="hud-skill-cutin-slot"></div>

          <!-- 3.4 Bottom-Left Coach Console + Pop-Up Mini-Court Formation Pad -->
          <div class="hud-bottom-left hud-hide-in-clean hud-avoidable" id="hud-bottom-left">
            <div class="hud-formation-popover" id="hud-formation-popover">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong class="display" style="font-size:15px;color:var(--accent);">实时阵型微调 · 不暂停赛场</strong>
                <button id="btn-close-pad" class="hud-tool-btn" style="padding:2px 7px;font-size:11px;">✕</button>
              </div>
              <div class="mini-court-pad" id="mini-court-pad"></div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                ${Object.values(OFFENSIVE_PLAYS)
                  .map(
                    (p) =>
                      `<button class="hud-tool-btn" data-pad-off="${escapeHtml(p.id)}" style="border-radius:4px;font-size:11.5px;">${escapeHtml(p.nameCn)}</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="hud-coach-console" id="hud-coach-console">
              <div class="hud-int-row" id="hud-int-row">
                ${INTENSITY_LEVELS.map(
                  (it) => `<button class="hud-int-btn" data-lvl="${it.lvl}" data-live-int="${it.lvl}">${escapeHtml(it.nameCn.slice(0, 2))}</button>`
                ).join('')}
              </div>

              <div class="hud-tactic-toggles">
                <select id="live-off-select" aria-label="临场进攻战术" data-select-variant="ink"
                  data-select-size="compact" data-select-direction="up" data-select-badge="攻" data-select-tone="red"
                  data-select-menu-title="OFFENSE PLAYBOOK · 临场进攻战术">${offOptions}</select>
                <select id="live-def-select" aria-label="临场防守策略" data-select-variant="ink"
                  data-select-size="compact" data-select-direction="up" data-select-badge="防" data-select-tone="blue"
                  data-select-menu-title="DEFENSE SCHEME · 临场防守策略">${defOptions}</select>
              </div>

              <div class="hud-awaken-preview" id="hud-awaken-preview" title="悬停首发查看大招，点击锁定或取消觉醒人选">
                <div><span id="awaken-player"></span><span id="awaken-kind"></span></div>
                <div><span id="awaken-trigger"></span><span id="awaken-ready"></span></div>
                <div class="hud-energy-track"><div id="awaken-fill"></div></div>
              </div>
              <div class="hud-console-actions">
                <button class="hud-act-btn" id="btn-live-pad">改站位</button>
                <button class="hud-act-btn" id="btn-live-timeout">叫暂停 <span class="num" id="live-to-count">3</span></button>
                <button class="hud-act-btn" id="btn-live-skill" disabled>王牌觉醒</button>
              </div>
              <div class="hud-awaken-toast" role="status" hidden></div>
            </div>
          </div>

          <!-- 3.5 Live starters double as awakening targets. -->
          <div class="hud-bottom-right hud-hide-in-clean hud-avoidable" id="hud-bottom-right">
            <div id="hud-sub-hint" hidden></div>
            <div id="hud-bench-row" hidden></div>
            <button id="btn-hud-sub-shortcut" aria-controls="hud-timeout-modal">⚙ 暂停换人</button>
            <div class="hud-roster-row" id="hud-starters-row"></div>
          </div>
        </div>

        ${timeoutMarkup()}

        <!-- Match Final Poster Overlay -->
        <div class="hud-final-overlay" id="hud-final-overlay">
          <div class="hud-final-poster paper-grain" id="hud-final-poster">
            <div class="num" id="final-kicker" style="font-size:13px;letter-spacing:.14em;color:var(--red);">FINAL BUZZER // LNSY CAMPUS</div>
            <h2 class="display" id="final-title" style="margin:6px 0 8px;font-size:48px;line-height:0.95;color:var(--ink);">主场大胜!!</h2>
            <div class="num" id="final-scoreline" style="font-size:52px;line-height:1;color:var(--red);margin-bottom:10px;">108 - 101</div>
            <div id="final-mvp-box" style="background:var(--ink);color:var(--paper);border:3px solid var(--ink);padding:10px 14px;margin-bottom:16px;text-align:left;"></div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <button id="final-report-btn" class="btn-racing" style="width:100%;font-size:22px;">查看赛后广播战报 →</button>
              <button id="final-lobby-btn" class="btn-paper" style="width:100%;">返回主帅大厅</button>
            </div>
          </div>
        </div>
      </div>
    `;

    dom = {
      stageRoot: root.querySelector('#live-stage-root'),
      onlineBadge: root.querySelector('#hud-online-lock-badge'),
      simEnd: root.querySelector('#btn-sim-end'),
      exitBtn: root.querySelector('#btn-exit-live'),
      finalLobby: root.querySelector('#final-lobby-btn'),
      soundBtn: root.querySelector('#btn-sound-toggle'),
      awakenPreview: root.querySelector('#hud-awaken-preview'),
      awakenPlayer: root.querySelector('#awaken-player'),
      awakenKind: root.querySelector('#awaken-kind'),
      awakenTrigger: root.querySelector('#awaken-trigger'),
      awakenReady: root.querySelector('#awaken-ready'),
      awakenFill: root.querySelector('#awaken-fill'),
      awakenToast: root.querySelector('.hud-awaken-toast'),
      canvasHost: root.querySelector('#live-canvas-host'),
      worldLayer: root.querySelector('#live-world-layer'),
      hudLayer: root.querySelector('#live-hud-layer'),
      sbHomeName: root.querySelector('#sb-home-name'),
      sbAwayName: root.querySelector('#sb-away-name'),
      sbHomeScore: root.querySelector('#sb-home-score'),
      sbAwayScore: root.querySelector('#sb-away-score'),
      sbArrHome: root.querySelector('#sb-arr-home'),
      sbArrAway: root.querySelector('#sb-arr-away'),
      sbQuarter: root.querySelector('#sb-quarter'),
      sbClock: root.querySelector('#sb-clock'),
      sbShotClock: root.querySelector('#sb-shotclock'),
      sbProgress: root.querySelector('#sb-progress'),
      pbpFeed: root.querySelector('#hud-pbp-feed'),
      pergolaBand: root.querySelector('#hud-pergola-band'),
      officiatingStrip: root.querySelector('#hud-officiating-strip'),
      miniStats: root.querySelector('#hud-ministats'),
      msPossA: root.querySelector('#ms-poss-a'),
      msPossB: root.querySelector('#ms-poss-b'),
      msBarsHost: root.querySelector('#ms-bars-host'),
      msFouls: root.querySelector('#ms-fouls'),
      msTimeouts: root.querySelector('#ms-timeouts'),
      calloutStack: root.querySelector('#hud-callout-stack'),
      skillCutinSlot: root.querySelector('#hud-skill-cutin-slot'),
      bottomLeft: root.querySelector('#hud-bottom-left'),
      bottomRight: root.querySelector('#hud-bottom-right'),
      formationPop: root.querySelector('#hud-formation-popover'),
      miniCourtPad: root.querySelector('#mini-court-pad'),
      offSelect: root.querySelector('#live-off-select'),
      defSelect: root.querySelector('#live-def-select'),
      toCount: root.querySelector('#live-to-count'),
      skillBtn: root.querySelector('#btn-live-skill'),
      startersRow: root.querySelector('#hud-starters-row'),
      timeout: root.querySelector('#hud-timeout-modal'),
      toBody: root.querySelector('.to-body'),
      starterRows: [],
      benchRows: [],
      toStatus: root.querySelector('#to-status'),
      toTitle: root.querySelector('#to-title'),
      toHome: root.querySelector('#to-home'),
      toAway: root.querySelector('#to-away'),
      toScore: root.querySelector('#to-score'),
      toClock: root.querySelector('#to-clock'),
      toRemaining: root.querySelector('#to-remaining'),
      toHint: root.querySelector('#to-sub-hint'),
      toStarters: root.querySelector('#to-starters-list'),
      toBench: root.querySelector('#to-bench-list'),
      toPlays: root.querySelectorAll('.to-options button'),
      finalOverlay: root.querySelector('#hud-final-overlay'),
      finalPoster: root.querySelector('#hud-final-poster'),
      finalTitle: root.querySelector('#final-title'),
      finalScoreline: root.querySelector('#final-scoreline'),
      finalMvpBox: root.querySelector('#final-mvp-box'),
      phase: root.querySelector('#hud-phase'),
      phaseTag: root.querySelector('#phase-tag'),
      phaseLabel: root.querySelector('#phase-label'),
      perf: root.querySelector('#hud-perf-badge'),
      intensity: root.querySelectorAll('[data-live-int]'),
      speeds: root.querySelectorAll('[data-speed]'),
      winHome: root.querySelector('#ms-win-home'),
      winAway: root.querySelector('#ms-win-away'),
      winFill: root.querySelector('#ms-win-fill'),
      xHome: root.querySelector('#ms-x-home'),
      xAway: root.querySelector('#ms-x-away'),
      drawerBtn: root.querySelector('#btn-ministats'),
      drawerTabs: root.querySelectorAll('[data-live-tab]'),
      drawerBody: root.querySelector('#ms-body'),
    };
    dom.starters = createCards(dom.startersRow);
    syncMatchMode();
    dom.avoid = [dom.bottomLeft, dom.bottomRight, dom.miniStats].map((el) => ({ el }));
    dom.bars = ['投篮命中率', '三分命中', '总篮板', '助攻 + 抢断'].map((label) => {
      const row = document.createElement('div');
      row.className = 'ms-tug';
      row.innerHTML = `<div class="ms-tug-top"><b></b><span class="ms-tug-lbl">${label}</span><b></b></div>
        <div class="ms-tug-track"><div class="ms-tug-a"></div><div class="ms-tug-b"></div></div>`;
      dom.msBarsHost.appendChild(row);
      const [a, b] = row.querySelectorAll('b');
      return { a, b, fill: row.querySelector('.ms-tug-a') };
    });
    enhanceComicSelects(dom.stageRoot);
    setDrawer('compact');
  }

  function changed(el, key, value) {
    let state = prevHudState.get(el);
    if (!state) {
      state = Object.create(null);
      prevHudState.set(el, state);
    }
    if (state[key] === value) return false;
    state[key] = value;
    return true;
  }

  function setText(el, value) {
    if (changed(el, 'text', value)) el.textContent = value;
  }

  function setWidth(el, value) {
    if (changed(el, 'width', value)) el.style.width = value + '%';
  }

  function toggle(el, key, flag) {
    if (changed(el, key, flag)) el.classList.toggle(key, flag);
  }

  function createCards(row) {
    return Array.from({ length: 5 }, () => {
      const btn = document.createElement('button');
      btn.className = 'hud-player-card';
      btn.hidden = true;
      btn.innerHTML = `<span class="hud-ball-dot" title="当前持球" hidden></span><span class="hud-mood-badge"></span>
        <div class="hud-card-head"><span class="hud-card-num"></span><span class="hud-card-pos"></span><span class="rating-pill"></span></div>
        <div class="hud-card-identity"><span class="hud-card-name"></span><span class="hud-ready-spark" hidden>⚡</span></div>
        <div class="hud-card-player"><span class="hud-card-mode"></span><span class="hud-card-pts"></span></div>
        <span class="hud-awakened-badge" hidden></span>
        <div class="hud-stamina-track"><div class="hud-stamina-fill"></div></div>`;
      row.appendChild(btn);
      btn.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return;
        hoveredStarterId = btn.dataset.liveStarter;
        updateAwakenPreview();
      });
      btn.addEventListener('pointerleave', () => {
        hoveredStarterId = null;
        updateAwakenPreview();
      });
      return {
        spark: btn.querySelector('.hud-ready-spark'), badge: btn.querySelector('.hud-awakened-badge'),
        mode: btn.querySelector('.hud-card-mode'),
        btn, numEl: btn.querySelector('.hud-card-num'), posEl: btn.querySelector('.hud-card-pos'),
        nameEl: btn.querySelector('.hud-card-name'), ptsEl: btn.querySelector('.hud-card-pts'),
        rtgEl: btn.querySelector('.rating-pill'), stamFillEl: btn.querySelector('.hud-stamina-fill'),
        moodEl: btn.querySelector('.hud-mood-badge'), ballDotEl: btn.querySelector('.hud-ball-dot'),
      };
    });
  }

  function invalidateRects() {
    rectTime = -Infinity;
  }

  function setDrawer(mode) {
    drawer = mode;
    const expanded = mode === 'expanded';
    dom.miniStats.classList.toggle('is-expanded', expanded);
    dom.miniStats.classList.toggle('is-collapsed', mode === 'collapsed');
    dom.hudLayer.dataset.drawer = mode;
    dom.drawerBtn.classList.toggle('active', mode !== 'collapsed');
    dom.drawerBtn.setAttribute('aria-expanded', String(expanded));
    invalidateRects();
    if (expanded) renderDrawer(true);
    else if (latestSnap) renderMiniStats(latestSnap);
  }

  function renderDrawer(immediate = false) {
    if (drawer !== 'expanded' || !latestSnap || cleanMode) return;
    if (tab === 'events' && !immediate && !eventsChanged) return;
    const delay = 400 - (performance.now() - lastDrawerPaint);
    if (delay > 0 && !immediate) {
      drawerTimer ??= setTimeout(() => {
        drawerTimer = null;
        renderDrawer();
      }, delay);
      return;
    }
    clearTimeout(drawerTimer);
    drawerTimer = null;
    lastDrawerPaint = performance.now();
    const names = teamNames();
    const data = tab === 'events' ? null : normalizeLiveAnalytics(
      tab === 'shots' && shots.size ? { ...latestSnap, shots: [...shots.values()] } : latestSnap);
    let html;
    switch (tab) {
      case 'momentum': html = renderMomentumHTML(data, names); break;
      case 'stats': html = renderGroupedFotMobStatsHTML(data, names); break;
      case 'events':
        html = renderEventsHTML(events, eventFilter, true);
        eventsChanged = false;
        break;
      case 'shots': html = renderShotsHTML(data, names, shotSide); break;
      case 'ratings':
        html = renderRatingsCourtHTML(data.homePlayers, data.awayPlayers, {
          ...names, homeBench: data.homeBench, awayBench: data.awayBench,
        });
        break;
    }
    if (immediate) {
      dom.drawerTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.liveTab === tab));
      dom.drawerBody.scrollTop = 0;
    }
    if (lastBody === html) return;
    lastBody = html;
    // Keep the original filter buttons mounted between pointer-down and click.
    if (!immediate && (tab === 'events' || tab === 'shots') && dom.drawerBody.querySelector('.pro-filters')) {
      const template = document.createElement('template');
      template.innerHTML = html;
      const parts = tab === 'events' ? ['.pro-timeline'] : ['.pro-map', '.pro-shot-key', '.pro-channels'];
      for (const selector of parts) {
        dom.drawerBody.querySelector(selector).replaceWith(template.content.querySelector(selector));
      }
    } else {
      dom.drawerBody.innerHTML = html;
      enhanceComicSelects(dom.drawerBody);
    }
  }

  function wireControls() {
    const syncSound = (muted) => {
      dom.soundBtn.textContent = muted ? '🔇 静音' : '🔊 音效';
      dom.soundBtn.classList.toggle('active', !muted);
      dom.soundBtn.setAttribute('aria-pressed', String(!muted));
      renderer?.setSoundMuted(muted);
    };
    syncSound(courtSfx.isMuted());
    dom.soundBtn.addEventListener('click', () => syncSound(courtSfx.toggleMuted()));
    window.addEventListener('keydown', onCinemaKey, true);
    // Clean Mode
    const btnClean = root.querySelector('#btn-clean-mode');
    btnClean?.addEventListener('click', () => {
      cleanMode = !cleanMode;
      btnClean.classList.toggle('active', cleanMode);
      dom.hudLayer.classList.toggle('is-clean', cleanMode);
      if (!cleanMode) renderDrawer(true);
    });

    dom.drawerBtn.addEventListener('click', () => {
      if (cleanMode) btnClean.click();
      setDrawer(drawer === 'expanded' ? 'compact' : 'expanded');
    });
    root.querySelector('#ms-hide').addEventListener('click', () => setDrawer('collapsed'));
    root.querySelector('#ms-shrink').addEventListener('click', () => setDrawer('compact'));
    root.querySelector('#ms-expand').addEventListener('click', () => setDrawer('expanded'));
    dom.miniStats.addEventListener('transitionend', (ev) => {
      if (ev.propertyName === 'width' && ev.target === dom.miniStats) invalidateRects();
    });
    dom.miniStats.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-live-tab], [data-shot-side], [data-event-filter]');
      if (!btn) return;
      tab = btn.dataset.liveTab || tab;
      shotSide = btn.dataset.shotSide || shotSide;
      eventFilter = btn.dataset.eventFilter || eventFilter;
      renderDrawer(true);
    });
    window.addEventListener('resize', invalidateRects);
    dom.startersRow.addEventListener('click', (ev) => {
      const id = ev.target.closest('[data-live-starter]')?.dataset.liveStarter;
      if (!id || !latestSnap) return;
      selectedAwakenId = selectedAwakenId === id ? null : id;
      renderRosterCards(latestSnap);
    });
    dom.timeout.addEventListener('click', onTimeoutClick);
    root.querySelector('#btn-hud-sub-shortcut').addEventListener('click', () => {
      if (canControlSpeed()) pauseForTactics();
      else callTimeout();
    });

    // Camera Mode ('broadcast' | 'vertical' | 'hero')
    root.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (cameraMode !== btn.dataset.cam) clearPergola();
        cameraMode = btn.dataset.cam;
        root.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('active', b === btn));
        renderer?.setCameraMode(cameraMode);
        updateAttackArrows();
      });
    });

    // Plate Mode ('day' | 'dusk' | 'night')
    root.querySelectorAll('[data-plate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        plateMode = btn.dataset.plate;
        root.querySelectorAll('[data-plate]').forEach((b) => b.classList.toggle('active', b === btn));
        renderer?.setPlateMode(plateMode);
        socket?.setVenuePlate(plateMode);
      });
    });

    // Risograph / Real-Campus Toggle
    const btnRiso = root.querySelector('#btn-riso-toggle');
    btnRiso?.addEventListener('click', () => {
      risograph = !risograph;
      btnRiso.classList.toggle('active', risograph);
      btnRiso.textContent = risograph ? '孔版' : '实景';
      renderer?.setRisograph(risograph);
    });

    dom.speeds.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!canControlSpeed()) return;
        const speed = Number(btn.dataset.speed);
        if (speed === 0) return pauseForTactics();
        if (speed >= 4) ultimateOverlay.skip();
        setLiveSpeed(speed);
        socket?.setSpeed(speed);
      });
    });

    dom.simEnd.addEventListener('click', () => {
      if (!canControlSpeed()) return;
      simToEnd = true;
      ultimateOverlay.skip();
      socket?.simToEnd();
    });

    // Full Report / Exit
    const openReport = () => {
      if (finalReportId) ctx.exitLiveToAnalytics(finalReportId, isClassic);
      else {
        tab = 'stats';
        setDrawer('expanded');
        pushPergolaBurst({ text: '战报', tag: '终场后开放', tone: 'gold' });
      }
    };
    root.querySelector('#ms-full-report-btn')?.addEventListener('click', openReport);
    root.querySelector('#final-report-btn')?.addEventListener('click', openReport);

    const exitLobby = () => matchIsOnline ? ctx.navigate('classic') : ctx.exitLiveToLobby();
    dom.exitBtn.addEventListener('click', exitLobby);
    dom.finalLobby.addEventListener('click', exitLobby);

    // Bottom-Left Coach Console: Intensity
    root.querySelectorAll('[data-live-int]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.dataset.liveInt);
        dom.intensity.forEach((b) => toggle(b, 'active', b === btn));
        socket?.setTactics({ intensity: lvl });
      });
    });

    // Live Offense / Defense quick selects
    dom.offSelect?.addEventListener('change', (ev) => {
      socket?.setTactics({ offensePlay: ev.target.value });
      renderMiniFormationPad(ev.target.value);
    });
    dom.defSelect?.addEventListener('change', (ev) => {
      socket?.setTactics({ defenseScheme: ev.target.value });
    });

    // Live Pop-Up Mini-Court Formation Pad ("改站位")
    const btnPad = root.querySelector('#btn-live-pad');
    btnPad?.addEventListener('click', () => {
      formationPadOpen = !formationPadOpen;
      btnPad.classList.toggle('is-active', formationPadOpen);
      dom.formationPop.classList.toggle('open', formationPadOpen);
      if (formationPadOpen) renderMiniFormationPad(dom.offSelect.value);
    });
    root.querySelector('#btn-close-pad')?.addEventListener('click', () => {
      formationPadOpen = false;
      btnPad?.classList.remove('is-active');
      dom.formationPop.classList.remove('open');
    });
    root.querySelectorAll('[data-pad-off]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.padOff;
        dom.offSelect.value = pid;
        syncComicSelect(dom.offSelect);
        socket?.setTactics({ offensePlay: pid });
        renderMiniFormationPad(pid);
      });
    });

    root.querySelector('#btn-live-timeout').addEventListener('click', callTimeout);
    dom.skillBtn.addEventListener('click', () => {
      const star = awakenTarget();
      const block = star && awakenState(star).block;
      if (!star || block || dom.skillBtn.disabled) {
        courtSfx.uiDeny();
        showToast(block || dom.skillBtn.textContent);
        return;
      }
      dom.awakenToast.hidden = true;
      socket?.triggerSkill(star.id);
    });
  }

  function showToast(message) {
    dom.awakenToast.textContent = message;
    dom.awakenToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { dom.awakenToast.hidden = true; }, 1800);
  }

  function setLiveSpeed(speed) {
    currentSpeed = speed;
    if ([1, 2, 4].includes(speed)) lastLiveSpeed = speed;
    dom.speeds.forEach((btn) => toggle(btn, 'active', Number(btn.dataset.speed) === speed));
  }

  function myTimeouts() {
    return latestSnap?.timeouts?.[mySide] ?? 3;
  }

  function myTactics() {
    const tactics = latestSnap?.activeTactics;
    const active = tactics?.[mySide] || (mySide === 'home' ? tactics : null) || {};
    return {
      offensePlay: socket?.pendingControl('offensePlay') ?? active.offensePlay,
      defenseScheme: socket?.pendingControl('defenseScheme') ?? active.defenseScheme,
      intensity: socket?.pendingControl('intensity') ?? active.intensity,
    };
  }

  function myBench() {
    if (mySide === 'away') return latestSnap?.awayBench || [];
    return latestSnap?.homeBench ?? userBenchList.filter((p) => !snapById.has(String(p.id)));
  }

  function callTimeout() {
    if (myTimeouts() <= 0) return showToast('本半场暂停次数已用完');
    socket?.callTimeout();
    pushPergolaBurst({ text: '暂停!!', tag: '主帅叫暂停', tone: 'gold' });
  }

  function pauseForTactics() {
    if (!canControlSpeed() || finalReportId || latestSnap?.status === 'final') return;
    manualPauseOpen = true;
    setLiveSpeed(0);
    socket?.setSpeed(0);
    renderTimeout();
  }

  function closeTimeout() {
    manualPauseOpen = false;
    if (!dom.timeout.classList.contains('open')) return;
    dom.timeout.classList.remove('open');
    dom.hudLayer.inert = false;
    subSelection = null;
    focusBeforePause?.focus({ preventScroll: true });
    focusBeforePause = null;
  }

  function resumeMatch() {
    closeTimeout();
    if (canControlSpeed()) {
      const nextSpeed = Math.max(1, lastLiveSpeed || 1);
      setLiveSpeed(nextSpeed);
      socket?.setSpeed(nextSpeed);
    } else socket?.resumeMatch();
  }

  function createTimeoutRow(list) {
    const btn = document.createElement('button');
    btn.className = 'to-player';
    btn.innerHTML = `<b class="to-number"></b><span class="to-pos"></span><strong class="to-name"></strong>
      <span class="to-rating"></span>
      <span class="to-stamina"><span class="hud-stamina-track"><span class="hud-stamina-fill"></span></span><b></b></span>
      <span class="to-fouls"></span><span class="to-ult"></span>`;
    list.appendChild(btn);
    return {
      btn, number: btn.querySelector('.to-number'), pos: btn.querySelector('.to-pos'),
      name: btn.querySelector('.to-name'), rating: btn.querySelector('.to-rating'),
      stamina: btn.querySelector('.to-stamina b'), fill: btn.querySelector('.hud-stamina-fill'),
      fouls: btn.querySelector('.to-fouls'), ult: btn.querySelector('.to-ult'),
    };
  }

  function patchTimeoutList(list, rows, players, bench) {
    // Keep the actual buttons mounted through pointerdown, snapshot and click.
    while (rows.length > players.length) rows.pop().btn.remove();
    players.forEach((p, index) => {
      const row = rows[index] ??= createTimeoutRow(list);
      const id = String(p.id);
      const selected = subSelection?.bench === bench && subSelection.id === id;
      const stamina = Math.max(0, Math.min(100, Math.round(p.stamina ?? 100)));
      const fouls = foulsOf(p);
      const locked = bench && benchLocked(p);
      const ovr = p.ovr ?? p.overall;
      if (changed(row.btn, 'player', id)) row.btn.dataset.toPlayer = id;
      if (changed(row.btn, 'selected', selected)) row.btn.setAttribute('aria-pressed', String(selected));
      if (changed(row.btn, 'locked', locked)) row.btn.disabled = locked;
      setText(row.number, `#${jerseyOf(p)}`);
      setText(row.pos, p.pos || p.position || '–');
      setText(row.name, p.nameCn || p.name || '–');
      setText(row.rating, ovr != null ? `OVR ${ovr}` : `${p.pts ?? p.stats?.pts ?? 0}分`);
      setText(row.stamina, `${stamina}%`);
      setWidth(row.fill, stamina);
      toggle(row.fill, 'low', stamina < 40);
      setText(row.fouls, locked ? '6犯毕业' : `${fouls}犯`);
      toggle(row.fouls, 'is-trouble', locked || fouls >= 4);
      setText(row.ult, `${shortUltimate(resolveUltimate(p))} ⚡${Math.floor(energyOf(p))}%`);
    });
  }

  function renderTimeoutRoster() {
    const bench = myBench();
    if (subSelection) {
      const selected = (subSelection.bench ? bench : myStarters).find((p) => String(p.id) === subSelection.id);
      if (!selected || (subSelection.bench && benchLocked(selected))) {
        subSelection = null;
        setText(dom.toHint, subHint);
      }
    }
    patchTimeoutList(dom.toStarters, dom.starterRows, myStarters, false);
    patchTimeoutList(dom.toBench, dom.benchRows, bench, true);
  }

  function chooseSubstitute(id, bench) {
    const starterId = bench ? subSelection?.id : id;
    const benchId = bench ? id : subSelection?.id;
    const out = myStarters.find((p) => String(p.id) === starterId);
    const into = myBench().find((p) => String(p.id) === benchId);
    const player = bench ? into : out;
    if (!player || (bench && benchLocked(player))) return;
    if (subSelection && subSelection.bench !== bench && out && into && !benchLocked(into)) {
      socket?.substitute(out.id, into.id);
      subSelection = null;
      setText(dom.toHint, `已换人：#${jerseyOf(out)} 下场 ⇄ #${jerseyOf(into)} 上场`);
      pushPergolaBurst({ text: '换人!!', tag: '实时换人指令', tone: 'gold' });
    } else {
      subSelection = subSelection?.id === id ? null : { id, bench };
      setText(dom.toHint, subSelection
        ? `已选 #${jerseyOf(player)} ${player.nameCn} · ${bench ? '请选择下场首发' : '请选择上场替补'}` : subHint);
    }
    renderTimeoutRoster();
  }

  function syncTimeoutTactics(tactics) {
    for (const btn of dom.toPlays) {
      const { toInt, toOff, toDef } = btn.dataset;
      const value = toInt ? tactics.intensity : toOff ? tactics.offensePlay : tactics.defenseScheme;
      if (value == null) continue;
      const active = String(value) === (toInt || toOff || toDef);
      if (changed(btn, 'active', active)) {
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
    }
  }

  function onTimeoutClick(event) {
    const btn = event.target.closest('button');
    if (!btn || btn.disabled || !dom.timeout.classList.contains('open')) return;
    if (btn.id === 'btn-timeout-resume') return resumeMatch();
    const { toPlayer, toInt, toOff, toDef } = btn.dataset;
    if (toPlayer != null) return chooseSubstitute(toPlayer, btn.parentElement === dom.toBench);
    const tactics = toInt ? { intensity: Number(toInt) } : toOff ? { offensePlay: toOff } : { defenseScheme: toDef };
    syncTimeoutTactics(tactics);
    socket?.setTactics(tactics);
  }

  function renderTimeout() {
    const snap = latestSnap || {};
    const timeout = snap.status === 'timeout' && !(socket?.pendingControl('speed') > 0);
    const open = dom.timeout.classList.contains('open');
    if (finalReportId || snap.status === 'final' ||
        (snap.status === 'live' && (snap.speed ?? currentSpeed) > 0 && !manualPauseOpen)) {
      if (open) closeTimeout();
      return;
    }
    if (!open) {
      if (!timeout && !manualPauseOpen) return;
      closeAllComicSelects();
      focusBeforePause = document.activeElement;
      dom.hudLayer.inert = true;
      dom.timeout.classList.add('open');
      dom.timeout.focus({ preventScroll: true });
      dom.toBody.scrollTop = dom.toBench.scrollTop = 0;
      setText(dom.toHint, subHint);
    }
    const { homeName, awayName } = teamNames();
    const q = snap.quarter ?? 1;
    setText(dom.toStatus, timeout ? 'TIMEOUT HUDDLE' : 'TACTICAL PAUSE');
    setText(dom.toTitle, timeout ? '主帅叫暂停 · 全队体力恢复' : '战术暂停调整');
    setText(dom.toHome, homeName);
    setText(dom.toAway, awayName);
    setText(dom.toScore, `${snap.score?.home ?? snap.homeScore ?? 0} - ${snap.score?.away ?? snap.awayScore ?? 0}`);
    setText(dom.toClock, `${q > 4 ? 'OT' : 'Q' + q}  ${formatClock(snap.clock ?? MATCH_RULES.quarterSeconds)}`);
    setText(dom.toRemaining, `剩余暂停 ${myTimeouts()}`);
    renderTimeoutRoster();
    syncTimeoutTactics(myTactics());
  }

  function energyOf(p) {
    return Math.max(0, Math.min(100, p.energy ?? p.skillEnergy ?? 0));
  }

  function awakenState(star) {
    const { ult, triggerMode, sideScope } = resolveUltimate(star);
    const awakenCost = Number(latestSnap?.awakenCost ?? ULTIMATE_RULES.awakenCost ?? 60);
    const energy = Math.floor(energyOf(star));
    const poss = latestSnap?.possession || 'home';
    const reason = star.ultBlockReason;
    const charging = `充能 ${energy} / ${awakenCost}`;
    let block = null;
    if (triggerMode === 'auto_only') block = '仅自动触发';
    else if (star.fouledOut) block = '已罚下';
    else if (latestSnap?.playContext?.phase === 'free_throw' || reason === '罚球中不可用') block = '罚球中不可用';
    else if (star.action === 'knockdown' || star.action === 'get_up' || reason === '倒地恢复中') block = '倒地恢复中';
    else if (sideScope === 'offense' && poss !== mySide) block = '仅进攻回合可用';
    else if (sideScope === 'defense' && poss === mySide) block = '仅防守回合可用';
    else if (energy < awakenCost || reason === '能量不足') block = charging;
    else if (reason || star.ultManualAllowed === false) block = reason || '暂不可用';

    // A playable card outranks a charging one, then off-possession/manual, then passive.
    const priority = !block ? 3 : block === charging ? 2 : triggerMode === 'manual_or_auto' ? 1 : 0;
    return { ult, triggerMode, sideScope, energy, awakenCost, block, priority };
  }

  function awakenTarget(starters = myStarters) {
    const find = (id) => id && starters.find((p) => String(p.id) === id);
    const chosen = find(hoveredStarterId) || find(selectedAwakenId);
    if (chosen) return chosen;
    let best = null;
    let bestPriority = -1;
    for (const player of starters) {
      const { priority } = awakenState(player);
      if (priority > bestPriority || (priority === bestPriority && energyOf(player) > energyOf(best))) {
        best = player;
        bestPriority = priority;
      }
    }
    return best;
  }

  function updateAwakenPreview() {
    const star = awakenTarget();
    if (!star) {
      dom.skillBtn.disabled = true;
      toggle(dom.skillBtn, 'skill-ready', false);
      setText(dom.skillBtn, '王牌觉醒');
      if (!dom.awakenPreview.hidden) dom.awakenPreview.hidden = true;
      return;
    }
    if (dom.awakenPreview.hidden) dom.awakenPreview.hidden = false;
    const state = awakenState(star);
    const { ult, triggerMode, sideScope, energy, awakenCost, block } = state;
    const auto = triggerMode === 'auto_only';
    const scope = sideScope === 'both' ? '攻防双端' : sideScope === 'defense' ? '仅防守' : '仅进攻';
    setText(dom.awakenPlayer, `#${jerseyOf(star)} ${star.nameCn} · ${star.ultName || ult.nameCn}`);
    setText(dom.awakenKind, auto ? '仅自动触发' : `手动+自动 · ${scope}`);
    toggle(dom.awakenKind, 'is-auto-only', auto);
    toggle(dom.awakenKind, 'is-both-scope', sideScope === 'both');
    setText(dom.awakenTrigger, `判定：${star.ultTrigger || ult.triggerSummary}`);
    setText(dom.awakenReady, `${energy} / ${awakenCost}`);
    setWidth(dom.awakenFill, Math.min(100, 100 * energy / awakenCost));
    setText(dom.skillBtn, block || `⚡ 王牌觉醒 ${energy}%`);
    if (dom.skillBtn.disabled !== !!block) dom.skillBtn.disabled = !!block;
    toggle(dom.awakenPreview, 'is-ready', !block);
    toggle(dom.skillBtn, 'skill-ready', !block);
  }

  function flattenSnapPlayers(snap) {
    if (!snap || !snap.players) return [];
    if (Array.isArray(snap.players)) return snap.players;
    return [
      ...(snap.players.home || []).map((p) => ({ ...p, side: 'home' })),
      ...(snap.players.away || []).map((p) => ({ ...p, side: 'away' })),
    ];
  }

  function rendererSnapshot(snap) {
    if (!snap) return null;
    return {
      ...snap,
      // Never let an old snapshot restart a locally skipped sequence during GPU startup.
      activeUltimate: handledUltimates.has(snap.activeUltimate?.ultEventId) && !activeUltimate
        ? null : snap.activeUltimate,
      homeColor: snap.homeColor || snap.homeTeam?.color || homeTeam.primaryColor || '#e2311f',
      awayColor: snap.awayColor || snap.awayTeam?.color || awayTeam.primaryColor || '#1b56e0',
    };
  }

  function renderMiniFormationPad(playId) {
    if (!formationPadOpen) return;
    const lineup = myStarters.map((p) => p.id).join(',');
    if (!changed(dom.miniCourtPad, 'formation', `${playId}:${lineup}`)) return;
    const diagram = PLAY_DIAGRAMS[playId] || PLAY_DIAGRAMS.horns_pnr;
    const dots = POSITIONS.map((pos, idx) => {
      const c = diagram.positions[pos] || { x: 50, y: 50 };
      const p = myStarters[idx];
      return `<div class="mini-pad-dot" style="left:${c.x}%;top:${c.y}%;" title="${escapeHtml(p?.nameCn || pos)}">${p ? `#${p.num ?? p.jerseyNum ?? idx + 1}` : pos}</div>`;
    }).join('');
    dom.miniCourtPad.innerHTML = renderHalfCourtSVG(diagram.arrows) + dots;
  }

  function updateAttackArrows() {
    if (!dom.sbArrHome || !dom.sbArrAway) return;
    const isVert = cameraMode === 'vertical';
    const poss = latestSnap?.possession || 'home';
    setText(dom.sbArrHome, isVert ? '▲' : '▶');
    setText(dom.sbArrAway, isVert ? '▼' : '◀');
    toggle(dom.sbArrHome, 'active', poss === 'home');
    toggle(dom.sbArrAway, 'active', poss === 'away');
  }

  function pushPbpLine(side, tag, text) {
    pbpLines.unshift({ side, tag, text });
    pbpLines = pbpLines.slice(0, 2);
    if (!dom.pbpFeed) return;
    dom.pbpFeed.innerHTML = pbpLines
      .map(
        (l) => `
        <div class="hud-pbp-line side-${escapeHtml(l.side || 'home')}${l.tag === '⚡ 大招' ? ' is-ultimate' : ''}">
          <span class="hud-pbp-tag">${escapeHtml(l.tag)}</span>
          <span>${escapeHtml(cleanHudText(l.text))}</span>
        </div>`
      )
      .join('');
  }

  function show3TierCallout({ category, headline, detail, side = 'home' }) {
    if (!dom.calloutStack) return;
    if (calloutTimer) clearTimeout(calloutTimer);
    dom.calloutStack.innerHTML = `
      <div class="callout-3tier">
        <div class="callout-t1 ${side === 'away' ? 'side-away' : ''}">${escapeHtml(category || '战况')}</div>
        <div class="callout-t2">${escapeHtml(cleanHudText(headline))}</div>
        ${detail ? `<div class="callout-t3">${escapeHtml(cleanHudText(detail))}</div>` : ''}
      </div>
    `;
    calloutTimer = setTimeout(() => {
      if (dom.calloutStack) dom.calloutStack.innerHTML = '';
    }, 2400);
  }

  function removeBurst(lane) {
    const active = activeBursts.get(lane);
    if (!active) return;
    clearTimeout(active.timer);
    active.el.remove();
    activeBursts.delete(lane);
    invalidateRects();
  }

  function clearPergola() {
    for (const lane of activeBursts.keys()) removeBurst(lane);
    recentImpacts.clear();
  }

  function pushPergolaBurst({ text, tag, tone = 'ink', simX, key, playerId, playerName }) {
    if (!dom.pergolaBand) return;
    text = cleanHudText(text);
    if (!text) return;
    const lane = pergolaLane(simX, cameraMode);
    const sticker = cleanHudText(tag || playerLabel(playerId, playerName, ' · '));
    const now = performance.now();
    for (const [id, at] of recentImpacts) {
      if (now - at >= 350) recentImpacts.delete(id);
    }
    const signature = `${lane}:${text}:${sticker}`;
    if (recentImpacts.has(signature) || (key != null && recentImpacts.has(key))) return;
    recentImpacts.set(signature, now);
    if (key != null) recentImpacts.set(key, now);

    // Deleting before re-inserting keeps Map order identical to arrival order.
    removeBurst(lane);
    if (activeBursts.size >= 2) removeBurst(activeBursts.keys().next().value);
    const el = document.createElement('div');
    el.className = `pergola-burst tone-${tone}`;
    if (lane !== 'center' && latestSnap?.playContext?.freeThrow) el.classList.add('is-at-line');
    el.dataset.lane = lane;
    el.innerHTML = `<div class="pergola-print">
      <svg viewBox="0 0 240 92" preserveAspectRatio="none" aria-hidden="true">
        ${tone === 'ink' ? `<polygon points="${burstPoints}" fill="none" stroke="var(--paper)" stroke-width="11" stroke-linejoin="round"/>` : ''}
        <polygon points="${burstPoints}" fill="var(--burst-fill)" stroke="var(--ink)" stroke-width="6" stroke-linejoin="round"/>
      </svg>
      <span class="pergola-text${text.length > 4 ? ' is-long' : ''}">${escapeHtml(text)}</span>
      ${sticker ? `<span class="pergola-tag">${escapeHtml(sticker)}</span>` : ''}
    </div>`;
    dom.pergolaBand.append(el);
    const timer = setTimeout(() => removeBurst(lane), 1250);
    activeBursts.set(lane, { el, timer });
    invalidateRects();
  }

  function showSkillCutin(ev) {
    if (!dom.skillCutinSlot) return;
    if (skillCutinTimer) clearTimeout(skillCutinTimer);
    renderer?.triggerCutinVfx();

    const side = ev.side || 'home';
    const art = normalizeAssetUrl(ev.art) || '/assets/coach-eyecatch.webp';
    const playerLabel = `#${ev.jerseyNum ?? ev.num ?? ''} ${ev.playerName || ev.nameCn || '王牌'}`;
    const skillName = ev.skillName || ev.title || '王牌觉醒!!';
    const skillEn = ev.skillEn || 'OVERDRIVE';
    const desc = ev.desc || ev.description || '触发专属王牌气场，投篮命中与防守压迫力暴涨！';

    dom.skillCutinSlot.innerHTML = `
      <div class="hud-skill-cutin">
        <div class="skill-cutin-top ${side === 'away' ? 'side-away' : ''}">
          <img class="skill-cutin-headshot" src="${escapeHtml(art)}" alt="${escapeHtml(playerLabel)}" />
          <div class="skill-cutin-info">
            <div class="display" style="font-size:17px;line-height:1;">${escapeHtml(playerLabel)}</div>
            <div class="skill-cutin-pill">★ ${escapeHtml(skillName)}</div>
          </div>
        </div>
        <div class="skill-cutin-sub">
          <span>${escapeHtml(skillEn)}</span>
          <span>${escapeHtml(desc)}</span>
        </div>
      </div>
    `;
    skillCutinTimer = setTimeout(() => {
      if (dom.skillCutinSlot) dom.skillCutinSlot.innerHTML = '';
    }, 2600);
  }

  function renderMiniStats(snap) {
    const hs = snap.homeStats || {};
    const as = snap.awayStats || {};
    const hPoss = Number(hs.possessions ?? hs.poss ?? 0);
    const aPoss = Number(as.possessions ?? as.poss ?? 0);
    const share = (a, b) => a + b ? Math.round(100 * a / (a + b)) : 50;
    const homePct = share(hPoss, aPoss);
    const { winProb, homePts, awayPts, xPts, xEstimated } = scoreMetrics(snap);
    setText(dom.winHome, winProb.home + '%');
    setText(dom.winAway, winProb.away + '%');
    setWidth(dom.winFill, winProb.home);
    setText(dom.xHome, `${homePts} / ${xEstimated.home ? '≈' : ''}${xPts.home.toFixed(1)}`);
    setText(dom.xAway, `${awayPts} / ${xEstimated.away ? '≈' : ''}${xPts.away.toFixed(1)}`);
    setWidth(dom.msPossA, homePct);
    setWidth(dom.msPossB, 100 - homePct);
    setText(dom.msPossA, `球权 ${homePct}%`);
    setText(dom.msPossB, `${100 - homePct}%`);
    const fg = (s) => s.fga ? Math.round(100 * s.fgm / s.fga) : Number(s.fgPct ?? 0);
    const bar = (i, a, b, suffix = '') => {
      const row = dom.bars[i];
      setText(row.a, a + suffix);
      setText(row.b, b + suffix);
      setWidth(row.fill, share(a, b));
    };
    bar(0, fg(hs), fg(as), '%');
    bar(1, hs.tpm ?? hs.threeMade ?? 0, as.tpm ?? as.threeMade ?? 0);
    bar(2, hs.reb ?? 0, as.reb ?? 0);
    bar(3, (hs.ast ?? 0) + (hs.stl ?? 0), (as.ast ?? 0) + (as.stl ?? 0));
    setText(dom.msFouls, `犯规 ${snap.teamFouls?.home ?? 0} - ${snap.teamFouls?.away ?? 0}`);
    setText(dom.msTimeouts, `暂停 ${snap.timeouts?.home ?? 3} - ${snap.timeouts?.away ?? 3}`);
  }

  function patchCard(card, player, carrierId) {
    const { btn, numEl, posEl, nameEl, ptsEl, rtgEl, stamFillEl, moodEl, ballDotEl } = card;
    if (btn.hidden !== !player) btn.hidden = !player;
    if (!player) return;
    const id = String(player.id);
    if (changed(btn, 'player', id)) btn.dataset.liveStarter = id;
    const carrier = player.hasBall || (carrierId != null && String(carrierId) === id);
    toggle(btn, 'is-carrier', !!carrier);
    const hot = !!player.awakened || (player.hot ?? 0) > 0;
    const state = awakenState(player);
    const locked = id === selectedAwakenId;
    toggle(btn, 'is-awaken-target', locked);
    toggle(btn, 'is-awakened', hot);
    if (changed(btn, 'locked', locked)) btn.setAttribute('aria-pressed', String(locked));
    if (changed(btn, 'hot', hot)) card.badge.hidden = !hot;
    if (hot) setText(card.badge, `★ 觉醒 ×${player.hot || 1}`);
    setText(card.mode, state.triggerMode === 'auto_only' ? '自动' : shortUltimate(state));
    if (changed(btn, 'ready', !state.block)) card.spark.hidden = !!state.block;
    const title = `${player.nameCn} · ${state.block || '可觉醒'} · 能量 ${state.energy}% · 点击锁定觉醒人选`;
    if (changed(btn, 'title', title)) btn.title = title;
    if (ballDotEl.hidden === !!carrier) ballDotEl.hidden = !carrier;
    setText(numEl, '#' + jerseyOf(player));
    setText(posEl, player.pos || player.position || '');
    setText(nameEl, player.nameCn || player.name || '');
    setText(ptsEl, `${player.pts ?? player.stats?.pts ?? 0}分 ${foulsOf(player)}犯`);
    const rating = player.rating ?? player.rtg;
    const tier = rating == null ? '' : ratingTierClass(rating);
    if (changed(rtgEl, 'tier', tier)) rtgEl.className = 'rating-pill ' + tier;
    setText(rtgEl, rating == null ? '—' : (tier === 'star' ? '★' : '') + Number(rating).toFixed(1));
    const stam = Math.max(0, Math.min(100, Math.round(player.stamina ?? 100)));
    setWidth(stamFillEl, stam);
    toggle(stamFillEl, 'low', stam < 40);
    if (changed(moodEl, 'mood', player.mood || 'normal')) {
      const mood = moodMeta(player.mood);
      moodEl.className = 'hud-mood-badge ' + mood.cls;
      moodEl.title = mood.title;
      setText(moodEl, mood.sym);
    }
  }

  function renderRosterCards(snap) {
    if (!myStarters.some((p) => String(p.id) === selectedAwakenId)) selectedAwakenId = null;
    if (!myStarters.some((p) => String(p.id) === hoveredStarterId)) hoveredStarterId = null;
    updateAwakenPreview();
    for (let i = 0; i < 5; i++) patchCard(dom.starters[i], myStarters[i], snap.ball?.carrierId);
  }

  function logEvent(ev) {
    const player = snapById.get(String(ev.playerId ?? ev.actorId));
    const entry = {
      ...ev, playerName: ev.playerName || player?.nameCn,
      side: ev.side || player?.side || latestSnap?.possession,
      quarter: ev.quarter ?? latestSnap?.quarter, clock: ev.clock ?? latestSnap?.clock,
      score: ev.score || latestSnap?.score,
    };
    events.push(entry);
    eventsChanged = true;
    if (events.length > 300) {
      // Frequent contact frames must not evict the match's signature plays.
      const oldest = events.findIndex((item) => !item.isUltimate && item.category !== 'skill');
      events.splice(Math.max(0, oldest), 1);
    }
    if (tab === 'events') renderDrawer();
    return entry;
  }

  function onCinemaKey(e) {
    if (e.key !== 'Escape' || !ultimateOverlay?.isBlocking()) return;
    if (e.target.closest?.('.cs-trigger[aria-expanded="true"]')) return;
    e.stopImmediatePropagation();
    ultimateOverlay.skip();
  }

  function acknowledgeUltimate(ev) {
    // skipUltimateVfx may synchronously call back with 'done'.
    if (activeUltimate !== ev) return;
    activeUltimate = null;
    socket?.ultimateDone(ev.ultEventId);
    const recent = recentUltimates.get(String(ev.playerId));
    if (recent) recent.at = performance.now();
  }

  function driveUltimate(ev) {
    renderer?.triggerUltimateVfx(ev, (state) => {
      if (activeUltimate !== ev) return;
      if (state.phase === 'done') {
        ultimateOverlay.completeFrom3D(state.skipped);
        acknowledgeUltimate(ev);
      } else {
        ultimateOverlay.syncPhase(state.phase, state.progress);
      }
    });
  }

  function handleUltimate(ev) {
    if (!ev?.ultEventId || handledUltimates.has(ev.ultEventId)) return;
    if (activeUltimate) ultimateOverlay.skip();
    handledUltimates.add(ev.ultEventId);
    activeUltimate = ev;
    const headline = `${ev.playerName} · ${ev.skillName} · ${ev.outcomeHeadline}`;
    const entry = logEvent({ ...ev, type: 'ultimate', isUltimate: true, tag: '⚡ 大招',
      headline, detail: ev.outcomeDetail });
    recentUltimates.set(String(ev.playerId), { entry, at: performance.now() });
    pushPbpLine(ev.side, entry.tag, `${headline} ${ev.statTag}`);

    if ((latestSnap?.speed ?? currentSpeed) >= 4 || currentSpeed >= 4 ||
        simToEnd || latestSnap?.simToEnd || finalReportId || latestSnap?.status === 'final') {
      ultimateOverlay.flashCompact(ev);
      acknowledgeUltimate(ev);
      return;
    }
    closeAllComicSelects();
    ultimateOverlay.start(ev, {
      onSkip() {
        renderer?.skipUltimateVfx();
        acknowledgeUltimate(ev);
      },
      onComplete: () => acknowledgeUltimate(ev),
    });
    driveUltimate(ev);
  }

  function pairedUltimate(ev) {
    if (ev.category !== 'skill') return null;
    const recent = recentUltimates.get(String(ev.playerId));
    if (!recent) return null;
    const { entry, at } = recent;
    // The engine may wait for cinema completion before logging the actual shot.
    if (activeUltimate?.ultEventId !== entry.ultEventId && performance.now() - at > 3000) return null;
    const matches = ev.skillName ? ev.skillName === entry.skillName : ev.headline?.includes(entry.skillName);
    if (!matches) return null;
    recentUltimates.delete(String(ev.playerId));
    if (ev.score) entry.score = ev.score;
    if (ev.clock != null) entry.clock = ev.clock;
    eventsChanged = true;
    return entry;
  }

  function shotKey(shot) {
    const coords = [shot.playerId, shot.courtX ?? shot.x, shot.courtZ ?? shot.z];
    return shot.quarter != null && shot.clock != null
      ? [shot.quarter, shot.clock, ...coords].join('/')
      : shot.id ?? [...coords, shot.side, shot.made, shot.points].join('/');
  }

  function rememberShot(shot) {
    if (!shot) return;
    const key = shotKey(shot);
    if (shots.has(key) && shot.countsAsAttempt == null) return;
    shots.set(key, shot);
  }

  function trackContacts(snap) {
    for (const contact of snap.contacts || []) {
      if (contact?.id == null || contacts.has(contact.id)) continue;
      contacts.add(contact.id);
      if (contacts.size > 120) contacts.delete(contacts.values().next().value);
      const impact = Object.hasOwn(contactImpacts, contact.kind) ? contactImpacts[contact.kind] : bodyBump;
      const label = contact.label || impact.text;
      renderer?.triggerContactVfx?.(contact);
      if (contact.intensity >= 0.55 || ['screen', 'boxout', 'block', 'knockdown', 'elbow'].includes(contact.kind)) {
        logEvent({ ...contact, type: 'contact', label });
      }
      pushPergolaBurst({ ...impact, simX: contact.x, playerId: contact.actorId, key: `contact:${contact.id}` });
    }
  }

  const phases = {
    transition: '转换', setup: '落位', screen_action: '挡拆', screen: '挡拆', drive: '强突',
    read_react: '强突', finish: '终结', rebound_battle: '争板', pass: '传切', free_throw: '罚球',
  };

  function playerLabel(id, fallback, separator = ' ') {
    const p = snapById.get(String(id));
    const num = p?.num ?? p?.jerseyNum ?? p?.jersey;
    const name = p?.nameCn || p?.name || fallback || '';
    return num == null ? name : `#${num}${separator}${name}`;
  }

  function updateOfficiating(snap) {
    const { freeThrow: ft, foulCall: foul } = snap.playContext || {};
    const strip = dom.officiatingStrip;
    if (!ft || foul?.noCall) ftTripState = null;
    if (!ft && !foul) {
      if (!stripTimer && !strip.hidden) strip.hidden = true;
      return;
    }

    const key = foul && (foul.id || `${foul.kind}:${foul.offenderId}:${foul.victimId}:${snap.quarter}:${Math.floor(snap.clock)}`);
    if (foul && !seenFouls.has(key)) {
      seenFouls.add(key);
      const simX = snapById.get(String(foul.victimId))?.x ?? snapById.get(String(foul.offenderId))?.x ?? latestSnap?.ball?.x;
      const impact = foul.noCall === true
        ? { text: '零吹罚!!', tag: 'DESERT CAMEL · 无吹罚', tone: 'gold' }
        : foul.kind === 'and_one'
          ? { text: '2+1!!', playerId: foul.victimId, playerName: foul.victimName, tone: 'gold' }
          : { text: '犯规!', playerId: foul.offenderId, playerName: foul.offenderName, tone: 'red' };
      pushPergolaBurst({ ...impact, simX, key: `foul:${key}` });
    }

    const mode = foul?.noCall === true ? 'nocall' : ft ? 'freethrow' : 'foul';
    if (changed(strip, 'call', `${mode}:${key}`) || strip.hidden) {
      clearTimeout(stripTimer);
      stripTimer = null;
      strip.hidden = false;
      strip.className = `hud-officiating-strip hud-hide-in-clean is-${mode}`;
      // Guarantee a short read time for a whistle that lasts only one snapshot.
      if (mode === 'nocall' || (mode === 'foul' && !Number(foul.ftsTotal))) {
        stripTimer = setTimeout(() => {
          stripTimer = null;
          const play = latestSnap?.playContext;
          if (!play?.foulCall && !play?.freeThrow) strip.hidden = true;
        }, 2200);
      }
    }

    const label = cleanHudText(foul?.labelCn) || foulLabels[foul?.kind] || (ft ? '罚球回合' : '裁判吹罚犯规');
    const whistle = `<span class="hud-whistle-chip">吹罚</span><span class="hud-whistle-label">${escapeHtml(label)}</span>`;
    let html;
    if (mode === 'nocall') {
      html = '<span class="hud-whistle-chip is-nocall-chip">★ 零吹罚</span>裁判视而不见!!';
    } else if (ft) {
      const previous = ftTripState;
      ftTripState = advanceFreeThrowTrip(ftTripState, ft, foul, snap.quarter);
      const { currentIdx, total, outcomes, result } = ftTripState;
      const repeated = previous?.key === ftTripState.key && previous.currentIdx === currentIdx && previous.result;
      if (result && !repeated) {
        const simX = ft.dir ? ft.dir * COURT_SIM.hoopOffsetFromCenter
          : snapById.get(String(ft.shooterId))?.x ?? snap.ball?.x;
        const impact = result === 'made' ? { text: '罚中 +1!', tone: 'gold' } : { text: '弹框打铁!', tone: 'red' };
        pushPergolaBurst({ ...impact, simX, playerId: ft.shooterId, playerName: ft.shooterName,
          key: `ft:${ftTripState.key}:${currentIdx}` });
      }
      const shooter = playerLabel(ft.shooterId, ft.shooterName || foul?.victimName || '罚球队员');
      const dots = outcomes.map((status) => {
        const symbol = status === 'made' ? '●' : status === 'miss' ? '✕' : '○';
        return `<i class="hud-ft-dot is-${status}">${symbol}</i>`;
      }).join('');
      html = `${whistle}
        <span class="hud-ft-shooter">· ${escapeHtml(cleanHudText(shooter))}</span>
        <b>罚球 ${currentIdx}/${total}</b><span class="hud-ft-dots">${dots}</span>`;
    } else {
      const detail = cleanHudText(foul.detailCn || playerLabel(foul.offenderId, foul.offenderName));
      html = `${whistle}${detail ? `<span class="hud-foul-detail">${escapeHtml(detail)}</span>` : ''}`;
    }
    if (changed(strip, 'html', html)) strip.innerHTML = html;
  }

  function applySnapshotToHud(snap) {
    if (!snap) return;
    pendingUltimateShot = null;
    const prevSnap = latestSnap;
    const players = flattenSnapPlayers(snap);
    const nextSnap = players === snap.players ? snap : { ...snap, players };
    latestSnap = nextSnap;
    if (!matchIsOnline && (snap.isOnline === true || snap.allowSpeedControl === false)) {
      matchIsOnline = true;
      manualPauseOpen = false;
      simToEnd = false;
      syncMatchMode();
    }
    if (snap.onlineMeta && (snap.onlineMeta.homeClub !== onlineMeta.homeClub ||
        snap.onlineMeta.awayClub !== onlineMeta.awayClub)) {
      if (snap.onlineMeta.homeClub) onlineMeta.homeClub = snap.onlineMeta.homeClub;
      if (snap.onlineMeta.awayClub) onlineMeta.awayClub = snap.onlineMeta.awayClub;
      const { homeName, awayName } = teamNames();
      setText(dom.sbHomeName, homeName);
      setText(dom.sbAwayName, awayName);
    }
    if (!manualPauseOpen && snap.speed != null) setLiveSpeed(socket?.pendingControl('speed') ?? Number(snap.speed));
    if (currentSpeed >= 4 || snap.simToEnd || snap.status === 'final') {
      if (activeUltimate) ultimateOverlay.skip();
    } else if (snap.activeUltimate?.ultEventId) {
      handleUltimate(snap.activeUltimate);
    }
    const isPaused = manualPauseOpen || currentSpeed === 0 || snap.status === 'timeout';
    courtSfx.onLiveSnapshot(prevSnap, nextSnap, { paused: isPaused, cinemaActive: !!renderer?.isUltimateActive?.() });
    // Older callout frames omit clock and score. The next tick includes the play.
    if (pendingCallouts.length) {
      for (const { entry, payload } of pendingCallouts) {
        if (!payload.score && snap.score) entry.score = snap.score;
        if (payload.clock == null && entry.quarter === snap.quarter) entry.clock = snap.clock;
      }
      pendingCallouts.length = 0;
      eventsChanged = true;
    }
    snapById.clear();
    for (const p of players) snapById.set(String(p.id), p);
    myStarters = players.filter((p) => (p.side || 'home') === mySide);
    const hScore = Number(snap.score?.home ?? snap.homeScore ?? 0);
    const aScore = Number(snap.score?.away ?? snap.awayScore ?? 0);
    setText(dom.sbHomeScore, hScore);
    setText(dom.sbAwayScore, aScore);
    toggle(dom.sbHomeScore, 'is-leading', hScore > aScore);
    toggle(dom.sbAwayScore, 'is-leading', aScore > hScore);
    const q = Number(snap.quarter ?? 1);
    setText(dom.sbQuarter, q > 4 ? 'OT' + (q - 4) : 'Q' + q);
    setText(dom.sbClock, formatClock(snap.clock));
    const sc = Math.max(0, Math.ceil(Number(snap.shotClock ?? 24)));
    setText(dom.sbShotClock, sc + 's');
    toggle(dom.sbShotClock, 'urgent', sc <= 5);
    const qLen = MATCH_RULES.quarterSeconds;
    const rem = typeof snap.clock === 'number' ? snap.clock : qLen;
    setWidth(dom.sbProgress, Math.min(100, Math.max(0, (q * qLen - rem) * 25 / qLen)).toFixed(1));
    updateAttackArrows();

    const play = snap.playContext || {};
    const tac = myTactics();
    setText(dom.phaseTag, phases[play.phase] || (play.passLane?.active ? '传切' : '战术'));
    const phaseLabel = play.phase === 'free_throw' ? '罚球准备'
      : OFFENSIVE_PLAYS[play.offensePlay || tac.offensePlay]?.nameCn || '组织进攻';
    setText(dom.phaseLabel, play.stepLabel || phaseLabel);
    toggle(dom.phase, 'is-screen', !!play.screenActive);
    toggle(dom.phase, 'is-freethrow', play.phase === 'free_throw');
    updateOfficiating(snap);
    if (tac.offensePlay && dom.offSelect.value !== tac.offensePlay) {
      dom.offSelect.value = tac.offensePlay;
      syncComicSelect(dom.offSelect);
    }
    if (tac.defenseScheme && dom.defSelect.value !== tac.defenseScheme) {
      dom.defSelect.value = tac.defenseScheme;
      syncComicSelect(dom.defSelect);
    }
    if (tac.intensity != null) dom.intensity.forEach((b) => toggle(b, 'active', +b.dataset.liveInt === +tac.intensity));
    if (formationPadOpen) renderMiniFormationPad(dom.offSelect.value);
    setText(dom.toCount, myTimeouts());
    renderRosterCards(snap);
    renderTimeout();
    const recent = snap.liveAnalytics?.recentShots;
    if (Array.isArray(recent) && recent.length) {
      // Absorb every new attempt after a skipped frame without rescanning a stable list.
      let first = recent.length;
      while (first && (!recent[first - 1] || shotKey(recent[first - 1]) !== lastSnapshotShot)) first--;
      for (let i = first; i < recent.length; i++) rememberShot(recent[i]);
      if (first < recent.length && recent[recent.length - 1]) lastSnapshotShot = shotKey(recent[recent.length - 1]);
    }
    trackContacts(snap);
    if (drawer === 'compact') renderMiniStats(snap);
    if (drawer === 'expanded') renderDrawer();
  }

  // ---- 60fps World-Space Projection + Smart Ball-Occlusion Avoidance ----
  function handleRendererFrame(frameInfo = {}) {
    if (!renderer || !dom.worldLayer) return;
    const now = performance.now();
    if (now - rectTime >= 500) {
      for (const target of dom.avoid) target.rect = target.el.getBoundingClientRect();
      for (const burst of activeBursts.values()) burst.rect = burst.el.getBoundingClientRect();
      worldTop = dom.worldLayer.offsetTop;
      rectTime = now;
    }
    const dt = frameInfo.dt;
    if (dt > 0) {
      const sample = dt > 1 ? dt / 1000 : dt;
      frameDuration = frameDuration ? frameDuration + (sample - frameDuration) * 0.08 : sample;
    }
    if (now - fpsTime >= 500) {
      fpsTime = now;
      const perf = frameInfo.perf || {};
      const fallback = perf.fps == null || perf.drawCalls == null ? renderer.getPerfStats?.() : null;
      const rate = perf.fps ?? fallback?.fps ?? (frameDuration && 1 / frameDuration);
      setText(dom.perf, `${rate ? Math.round(rate) : '--'} FPS · ${perf.drawCalls ?? fallback?.drawCalls ?? '--'} DC`);
    }

    const visible = frameInfo.playersScreen;
    const screenList = visible?.length ? visible : [...snapById.values()].map((p) => ({
      id: p.id, ...renderer.projectSimToScreen(p.x ?? 0, 2.3, p.z ?? 0),
    }));
    for (const sp of screenList) {
      const id = String(sp.id);
      const player = snapById.get(id);
      if (!player) continue;
      let el = nameplatePool.get(id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-nameplate';
        el.style.setProperty('--side-ink', sp.sideColor || (player.side === 'away' ? '#e2311f' : '#1b56e0'));
        const number = document.createElement('span');
        number.className = 'np-num';
        number.textContent = '#' + (sp.jerseyNum ?? player.num ?? player.jerseyNum ?? '');
        el.append(number, player.nameCn || player.name || '');
        dom.worldLayer.appendChild(el);
        nameplatePool.set(id, el);
      }
      if (el.hidden !== !sp.visible) el.hidden = !sp.visible;
      if (!sp.visible) continue;
      const x = Number(sp.headX ?? sp.x ?? 0).toFixed(1);
      const y = Number(sp.headY ?? sp.y ?? 0);
      toggle(el, 'is-carrier', !!sp.hasBall || String(latestSnap?.ball?.carrierId) === id);
      toggle(el, 'side-away', (sp.side || player.side) === 'away');
      const transform = `translate3d(${x}px, ${(y - 8).toFixed(1)}px, 0) translate(-50%, -100%)`;
      if (changed(el, 'transform', transform)) el.style.transform = transform;
    }
    if (nameplatePool.size > snapById.size) {
      for (const [id, el] of nameplatePool) {
        if (!snapById.has(id)) {
          el.remove();
          nameplatePool.delete(id);
        }
      }
    }

    const ball = frameInfo.ballScreen || renderer.getBallScreenPos?.();
    const ballY = (ball?.y ?? 0) + worldTop;
    // Camera cuts and high arcs can briefly bring play into the sky strip.
    // Measure the stationary lane box, never the animated inner print.
    if (activeBursts.size) {
      const { hoopOffsetFromCenter, rimHeight } = COURT_SIM;
      const leftRim = renderer.projectSimToScreen(-hoopOffsetFromCenter, rimHeight, 0);
      const rightRim = renderer.projectSimToScreen(hoopOffsetFromCenter, rimHeight, 0);
      const rimMargin = Math.min(24, window.innerHeight * .032);
      for (const { el, rect } of activeBursts.values()) {
        const covers = (point, margin) => point?.visible &&
          point.x >= rect.left - margin && point.x <= rect.right + margin &&
          point.y + worldTop >= rect.top - margin && point.y + worldTop <= rect.bottom + margin;
        const blocked = covers(ball, 16) || covers(leftRim, rimMargin) || covers(rightRim, rimMargin) ||
          screenList.some((sp) => covers(sp, 20));
        toggle(el, 'is-obstructing', blocked);
      }
    }
    const pad = 58;
    for (const { el, rect: r } of dom.avoid) {
      const near = !!ball?.visible && ball.x >= r.left - pad && ball.x <= r.right + pad &&
        ballY >= r.top - pad && ballY <= r.bottom + pad;
      toggle(el, 'clear-ball', near && !(el === dom.miniStats && drawer === 'expanded'));
    }
  }

  function showFinalPoster(ev) {
    closeTimeout();
    closeAllComicSelects();
    ultimateOverlay.skip();
    ctx.closeDareModal();
    finalReportId = ev.reportId || ev.matchId || matchId;
    const hScore = Number(ev.homeScore ?? ev.score?.home ?? latestSnap?.score?.home ?? 0);
    const aScore = Number(ev.awayScore ?? ev.score?.away ?? latestSnap?.score?.away ?? 0);
    const won = mySide === 'away' ? aScore >= hScore : hScore >= aScore;
    courtSfx.onFinal({ ...ev, won });
    const { homeName, awayName } = teamNames();
    const mvp = ev.mvp || ev.report?.mvp || {};
    const rating = mvp.rtg ?? mvp.rating;

    dom.finalPoster.classList.toggle('is-defeat', !won);
    dom.finalTitle.textContent = won ? (mySide === 'away' ? '客场大胜!! VICTORY!!' : '主场大胜!! VICTORY!!') : '惜败收官 · 重整旗鼓!';
    dom.finalScoreline.textContent = `${hScore} — ${aScore}`;
    dom.finalMvpBox.innerHTML = `
      <div class="num" style="font-size:12px;color:var(--accent);letter-spacing:.1em;">GAME MVP · 全场最佳</div>
      <div class="display" style="font-size:22px;margin-top:2px;">${escapeHtml(mvp.name || mvp.headline || `${mySide === 'away' ? awayName : homeName} 全队鏖战`)}</div>
      <div class="num" style="font-size:14px;color:var(--ink-muted);margin-top:2px;">
        ${mvp.pts != null ? `${mvp.pts} PTS · ${mvp.reb ?? 0} REB · ${mvp.ast ?? 0} AST · RATING ${rating == null ? '—' : Number(rating).toFixed(1)}` : '本场赛果已存档，可在战报中查看详细统计。'}
      </div>
    `;
    dom.finalOverlay.classList.add('open');
    if (!isClassic && !matchIsOnline) {
      api.invalidateMatchCaches(finalReportId);
      ctx.refreshLeagueState().catch(() => {});
    }
    if (ev.report?.scoreboard) api.cacheMatchReport(finalReportId, ev.report);
    else api.getMatchReport(finalReportId).catch(() => {});
  }

  async function mount(opts = {}) {
    unmount();

    matchId = opts.matchId;
    isClassic = Boolean(opts.isClassic || opts.mode === 'classic');
    matchIsOnline = Boolean(opts.isOnline || opts.allowSpeedControl === false ||
      opts.initialSnapshot?.isOnline || opts.initialSnapshot?.allowSpeedControl === false);
    mySeat = Number(opts.mySeat ?? opts.initialSnapshot?.mySeat ?? 0) === 1 ? 1 : 0;
    mySide = mySeat === 1 ? 'away' : 'home';
    myStarters = [];
    soloClassic = isClassic && !opts.homeTeam?.nameCn;
    onlineMeta = { ...opts.onlineMeta, ...opts.initialSnapshot?.onlineMeta };
    if (opts.homeClubName) onlineMeta.homeClub = opts.homeClubName;
    if (opts.awayClubName) onlineMeta.awayClub = opts.awayClubName;
    homeTeam = opts.homeTeam || opts.initialSnapshot?.homeTeam || {};
    awayTeam = opts.awayTeam || opts.initialSnapshot?.awayTeam || {};
    plateMode = opts.plateMode || opts.initialSnapshot?.plateMode || 'dusk';
    cameraMode = 'broadcast';
    risograph = true;
    cleanMode = false;
    drawer = 'compact';
    tab = 'momentum';
    shotSide = eventFilter = 'all';
    lastBody = '';
    frameDuration = worldTop = 0;
    rectTime = fpsTime = lastDrawerPaint = -Infinity;
    prevHudState = new WeakMap();
    formationPadOpen = false;
    subSelection = focusBeforePause = null;
    manualPauseOpen = false;
    selectedAwakenId = hoveredStarterId = null;
    currentSpeed = lastLiveSpeed = 1;
    simToEnd = false;
    finalReportId = null;
    pbpLines = [];

    document.body.classList.add('is-live-match');

    const current = ctx.isCurrent();
    userBenchList = [];
    if (!isClassic && !matchIsOnline && !opts.initialSnapshot?.homeBench) {
      ctx.getRosterData().then((data) => {
        if (!current()) return;
        userBenchList = [...(data.starters || []), ...(data.bench || [])];
        if (dom.timeout.classList.contains('open')) renderTimeoutRoster();
      }).catch(() => {});
    }

    root.classList.toggle('is-classic', isClassic);
    buildShell();
    ultimateOverlay = createUltimateOverlay(dom.stageRoot);
    wireControls();

    // Sync initial plate button active state
    root.querySelectorAll('[data-plate]').forEach((b) => b.classList.toggle('active', b.dataset.plate === plateMode));

    // Start receiving snapshots while the GPU initializes.
    socket = connectMatchSocket(matchId, {
      onReconnecting() {
        if (current()) triggerComicPop('连接中断，正在重连…');
      },
      onRestored() {
        if (current()) triggerComicPop('比赛已重新同步');
      },
      onUnavailable() {
        if (current()) triggerComicPop('重连失败，请返回大厅重新进入比赛');
      },
      onSnapshot(snap) {
        if (!current()) return;
        renderer?.applySnapshot(rendererSnapshot(snap));
        applySnapshotToHud(snap);
      },
      onUltimate(ev) {
        if (current()) handleUltimate(ev);
      },
      onCallout(ev) {
        if (!current()) return;
        courtSfx.onCallout(ev);
        const paired = pairedUltimate(ev);
        // A resolved shot follows its skill callout in the same simulation tick.
        pendingUltimateShot = paired;
        const entry = paired || logEvent(ev);
        if (!ev.score || ev.clock == null) pendingCallouts.push({ entry, payload: ev });
        if (ev.popText || Object.hasOwn(popLabels, ev.category)) {
          const simX = ev.worldPos?.[0] ?? snapById.get(String(ev.playerId))?.x ?? latestSnap?.ball?.x;
          pushPergolaBurst({ ...calloutImpact(ev), simX, playerId: ev.playerId, playerName: ev.playerName });
        }
        if (paired) return;
        show3TierCallout(ev);
        pushPbpLine(ev.side || 'home', ev.category || '战况', ev.headline || ev.detail || '');
      },
      onCutin(ev) {
        if (!current()) return;
        logEvent({ ...ev, type: 'skill', headline: ev.skillName || '王牌觉醒' });
        showSkillCutin(ev);
        pushPbpLine(ev.side || 'home', '觉醒', `${ev.playerName || ''} 发动【${ev.skillName || '王牌技能'}】`);
      },
      onDareOffer(ev) {
        if (!current()) return;
        closeAllComicSelects();
        ctx.openDareModal(ev, (accept) => {
          socket?.resolveDare(ev.dareId || ev.id, accept);
        });
      },
      onShotEvent(ev) {
        if (!current()) return;
        courtSfx.onShotEvent(ev);
        rememberShot(ev);
        const ult = pendingUltimateShot;
        pendingUltimateShot = null;
        const pairedShot = ult && (
          (ult.playerId === ev.playerId && ult.outcomeTag === (ev.made ? 'made' : 'miss')) ||
          (ult.targetId === ev.playerId && (ev.made
            ? ult.outcomeTag === 'beaten' && ult.source !== 'coach_awaken'
            : ult.outcomeTag === 'block'))
        );
        const last = pairedShot ? ult : events[events.length - 1];
        const score = { ...latestSnap?.score };
        if (ev.made && ev.side && score[ev.side] != null) score[ev.side] += Number(ev.points || 0);
        if (pairedShot || (ev.made && last?.category === 'score' && last.playerId === ev.playerId)) {
          Object.assign(last, { xPts: ev.xPts, clock: ev.clock ?? last.clock, score: ev.score ?? score });
          const pending = pendingCallouts[pendingCallouts.length - 1];
          if (pending?.entry === last) pendingCallouts.pop();
          eventsChanged = true;
        } else {
          logEvent({ ...ev, score: ev.score ?? score, headline: ev.made ? `命中 +${ev.points}` : '投篮未中' });
        }
        renderer?.triggerShotVfx(ev);
        if (ev.made) {
          const simX = ev.courtX ?? ev.x ?? snapById.get(String(ev.playerId))?.x ?? (ev.side === 'away' ? -11 : 11);
          pushPergolaBurst({ ...shotImpact(ev), simX, playerId: ev.playerId, playerName: ev.playerName, key: `shot:${shotKey(ev)}` });
        }
      },
      onFinal(ev) {
        if (current()) showFinalPoster(ev);
      },
    });

    if (opts.initialSnapshot) applySnapshotToHud(opts.initialSnapshot);
    let instance;
    try {
      instance = new MatchRenderer3D({
        container: dom.canvasHost,
        venueId: opts.venueId || opts.initialSnapshot?.venueId || 'lnsy_j_east',
        plateMode,
        risograph,
        cameraMode,
        onFrame: handleRendererFrame,
      });
      initializing = instance;
      await instance.init(latestSnap, () => rendererSnapshot(latestSnap));
      instance.setSoundMuted(courtSfx.isMuted());
      if (!current()) {
        instance.dispose();
        return;
      }
      renderer = instance;
      renderer.setCameraMode(cameraMode);
      renderer.setPlateMode(plateMode);
      renderer.setRisograph(risograph);
      if (activeUltimate) driveUltimate(activeUltimate);
    } catch (err) {
      instance?.dispose();
      if (!current()) return;
      renderer = null;
      console.error('[LiveMatch] MatchRenderer3D init error:', err);
      dom.canvasHost.innerHTML = `<div class="hud-render-error">3D 球场初始化失败 · ${escapeHtml(err.message)}</div>`;
    } finally {
      if (initializing === instance) initializing = null;
    }
  }

  function unmount() {
    initializing?.dispose();
    initializing = null;
    courtSfx.resetMatchState();
    closeAllComicSelects();
    document.body.classList.remove('is-live-match');
    window.removeEventListener('resize', invalidateRects);
    window.removeEventListener('keydown', onCinemaKey, true);
    clearTimeout(toastTimer);
    ultimateOverlay?.skip();
    ultimateOverlay?.dispose();
    ultimateOverlay = activeUltimate = null;
    handledUltimates.clear();
    recentUltimates.clear();
    clearTimeout(drawerTimer);
    drawerTimer = null;
    contacts.clear();
    shots.clear();
    lastSnapshotShot = null;
    snapById.clear();
    events.length = pendingCallouts.length = 0;
    pendingUltimateShot = null;
    eventsChanged = false;
    ctx.closeDareModal();
    latestSnap = null;
    matchId = null;
    if (calloutTimer) {
      clearTimeout(calloutTimer);
      calloutTimer = null;
    }
    if (skillCutinTimer) {
      clearTimeout(skillCutinTimer);
      skillCutinTimer = null;
    }
    clearPergola();
    seenFouls.clear();
    clearTimeout(stripTimer);
    stripTimer = null;
    ftTripState = null;
    nameplatePool.clear();
    if (socket) {
      socket.close();
      socket = null;
    }
    if (renderer) {
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
      renderer = null;
    }
    root.replaceChildren();
    dom = {};
  }

  return {
    mount,
    unmount,
    isActive: () => Boolean(matchId && socket),
  };
}
