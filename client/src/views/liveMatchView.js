// ============================================================================
// COURT BOSS // Live 3D LNSY Campus Match + Diegetic Sports Manga HUD
// Implements comic-poster-ui/references/match-stage-and-hud.md Section 3
// ============================================================================

import {
  OFFENSIVE_PLAYS,
  DEFENSIVE_SCHEMES,
  INTENSITY_LEVELS,
  MATCH_RULES,
  POSITIONS,
} from '@shared/basketball-constants.js';
import { MatchRenderer3D } from '../campus/matchRenderer3D.js';
import { connectMatchSocket } from '../api/client.js';
import {
  escapeHtml,
  formatClock,
  normalizePlayer,
  PLAY_DIAGRAMS,
  renderHalfCourtSVG,
  triggerComicPop,
} from './helpers.js';

function createOnoBurstSVG(text, isRed = false) {
  const fill = isRed ? '#e2311f' : '#ffd34d';
  const txtFill = isRed ? '#fbf0d9' : '#0d1430';
  const stroke = '#0d1430';
  const w = Math.max(150, text.length * 24 + 54);
  return `
    <svg width="${w}" height="82" viewBox="0 0 220 96" aria-hidden="true">
      <polygon
        points="16,48 3,24 42,27 54,4 88,20 116,2 142,22 184,7 182,32 218,36 196,58 214,82 172,76 154,94 118,78 86,94 64,74 18,86 30,62"
        fill="${fill}" stroke="${stroke}" stroke-width="6" stroke-linejoin="round" />
      <text x="110" y="57" text-anchor="middle" fill="${txtFill}" stroke="${isRed ? stroke : 'none'}" stroke-width="${isRed ? 6 : 0}" paint-order="stroke fill"
            font-family="Smiley Sans, ZCOOL QingKe HuangYou, Microsoft YaHei UI, sans-serif" font-size="28">${escapeHtml(text)}</text>
    </svg>
  `;
}

function moodMeta(mood) {
  switch (String(mood || 'normal').toLowerCase()) {
    case 'happy':
    case 'hot':
      return { cls: 'mood-happy', sym: '★', title: '手感火热' };
    case 'angry':
    case 'fired':
      return { cls: 'mood-angry', sym: '⚡', title: '斗志爆发' };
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
  let socket = null;
  let matchId = null;
  let latestSnap = null;
  let homeTeam = { nameCn: '赤焰飓风', primaryColor: '#e2311f' };
  let awayTeam = { nameCn: '陵南铁骑', primaryColor: '#1b56e0' };
  let userBenchList = [];

  // UI toggles
  let cleanMode = false;
  let showMiniStats = true;
  let formationPadOpen = false;
  let cameraMode = 'broadcast'; // 'broadcast' | 'vertical' | 'hero'
  let plateMode = 'dusk';       // 'day' | 'dusk' | 'night'
  let risograph = true;
  let simSpeed = 1;
  let selectedBenchId = null;
  let finalReportId = null;

  // Live feeds & timers
  let pbpLines = [];
  let calloutTimer = null;
  let skillCutinTimer = null;
  let activeSpeech = null; // { playerId, text, expiresAt }
  let nameplatePool = new Map();
  let speechEl = null;

  // Cached DOM references for fast 10Hz / 60fps updates
  let dom = {};

  function buildShell() {
    const offOptions = Object.values(OFFENSIVE_PLAYS)
      .map((p) => `<option value="${escapeHtml(p.id)}">攻 · ${escapeHtml(p.nameCn)}</option>`)
      .join('');
    const defOptions = Object.values(DEFENSIVE_SCHEMES)
      .map((d) => `<option value="${escapeHtml(d.id)}">防 · ${escapeHtml(d.nameCn)}</option>`)
      .join('');

    root.innerHTML = `
      <div class="live-stage-root" id="live-stage-root">
        <!-- 3D LNSY Campus + 4-Plate Risograph Canvas Host -->
        <div class="live-canvas-host" id="live-canvas-host"></div>

        <!-- World-Space Diegetic Callouts (Nameplates, Speech Bubbles, SVG Onomatopoeia) -->
        <div class="live-world-layer" id="live-world-layer"></div>

        <!-- Corner-Anchored Diegetic Sports Manga HUD -->
        <div class="live-hud-layer" id="live-hud-layer">

          <!-- 3.1 Top-Left Skewed Broadcast Scoreboard (skew(-7deg)) + PBP Lines -->
          <div class="hud-top-left">
            <div class="hud-scoreboard" id="hud-scoreboard" style="--sb-home:${escapeHtml(homeTeam.primaryColor || '#e2311f')};--sb-away:${escapeHtml(awayTeam.primaryColor || '#1b56e0')};">
              <div class="hud-sb-team home">
                <div class="hud-sb-twinbars" aria-hidden="true"><i></i><i></i></div>
                <span class="hud-sb-name" id="sb-home-name">${escapeHtml(homeTeam.nameCn)}</span>
              </div>

              <div class="hud-sb-score-seg">
                <span class="hud-sb-arrow" id="sb-arr-home">▶</span>
                <span class="hud-sb-num" id="sb-home-score">0</span>
                <span style="opacity:0.55;font:600 18px/1 var(--font-num);">-</span>
                <span class="hud-sb-num" id="sb-away-score">0</span>
                <span class="hud-sb-arrow" id="sb-arr-away">◀</span>
              </div>

              <div class="hud-sb-team away">
                <span class="hud-sb-name" id="sb-away-name">${escapeHtml(awayTeam.nameCn)}</span>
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

            <div class="hud-pbp-feed hud-hide-in-clean" id="hud-pbp-feed"></div>
          </div>

          <!-- 3.2 Top-Right Minimal Toolbar + 244px Micro-Dotted Live Mini-Stats Drawer -->
          <div class="hud-top-right">
            <div class="hud-toolbar" id="hud-toolbar">
              <button class="hud-tool-btn" id="btn-clean-mode" title="纯净画面模式">纯净</button>
              <button class="hud-tool-btn active" id="btn-ministats" title="开关实时数据简报">简报</button>
              <span class="hud-tool-sep"></span>
              <button class="hud-tool-btn active" data-cam="broadcast">转播</button>
              <button class="hud-tool-btn" data-cam="vertical">底线</button>
              <button class="hud-tool-btn" data-cam="hero">追随</button>
              <span class="hud-tool-sep"></span>
              <button class="hud-tool-btn" data-plate="day">日</button>
              <button class="hud-tool-btn active" data-plate="dusk">暮</button>
              <button class="hud-tool-btn" data-plate="night">夜</button>
              <button class="hud-tool-btn active" id="btn-riso-toggle" title="切换 4-Plate 孔版漫画 / 写实校园">孔版</button>
              <span class="hud-tool-sep"></span>
              <button class="hud-tool-btn" data-speed="0">⏸</button>
              <button class="hud-tool-btn active" data-speed="1">1×</button>
              <button class="hud-tool-btn" data-speed="2">2×</button>
              <button class="hud-tool-btn" data-speed="4">4×</button>
              <button class="hud-tool-btn" id="btn-sim-end" title="快速模拟至终场">直达终场</button>
              <span class="hud-tool-sep"></span>
              <button class="hud-tool-btn" id="btn-open-report" title="查看赛后广播战报">完整战报</button>
              <button class="hud-tool-btn danger" id="btn-exit-live" title="返回主帅大厅">退出</button>
            </div>

            <div class="hud-ministats hud-hide-in-clean hud-avoidable" id="hud-ministats">
              <div class="ms-poss-pill">
                <div class="ms-poss-a" id="ms-poss-a" style="width:50%;">50%</div>
                <div class="ms-poss-b" id="ms-poss-b" style="width:50%;">50%</div>
              </div>
              <div id="ms-bars-host"></div>
              <div class="ms-footer-meta">
                <span id="ms-fouls">犯规 0 - 0</span>
                <span id="ms-timeouts">暂停 3 - 3</span>
              </div>
              <button id="ms-full-report-btn" class="hud-act-btn" style="width:100%;background:var(--accent);">完整数据 REPORT</button>
            </div>
          </div>

          <!-- 3.3 Mid-Left 3-Tier Stacked Narrative Callout -->
          <div class="hud-callout-stack hud-hide-in-clean" id="hud-callout-stack"></div>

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
                <select id="live-off-select" class="hud-mini-select" aria-label="临场进攻战术">${offOptions}</select>
                <select id="live-def-select" class="hud-mini-select" aria-label="临场防守策略">${defOptions}</select>
              </div>

              <div class="hud-console-actions">
                <button class="hud-act-btn" id="btn-live-pad">改站位</button>
                <button class="hud-act-btn" id="btn-live-timeout">叫暂停 <span class="num" id="live-to-count">3</span></button>
                <button class="hud-act-btn" id="btn-live-skill">⚡ 王牌觉醒 <span class="num" id="live-skill-pct">0%</span></button>
              </div>
            </div>
          </div>

          <!-- 3.5 Bottom-Right Roster Card Strip (5 Starters + Steel-Blue Bench) -->
          <div class="hud-bottom-right hud-hide-in-clean hud-avoidable" id="hud-bottom-right">
            <div class="hud-sub-hint" id="hud-sub-hint" style="display:none;"></div>
            <div class="hud-roster-row" id="hud-bench-row"></div>
            <div class="hud-roster-row" id="hud-starters-row"></div>
          </div>
        </div>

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
      skillPct: root.querySelector('#live-skill-pct'),
      subHint: root.querySelector('#hud-sub-hint'),
      startersRow: root.querySelector('#hud-starters-row'),
      benchRow: root.querySelector('#hud-bench-row'),
      finalOverlay: root.querySelector('#hud-final-overlay'),
      finalPoster: root.querySelector('#hud-final-poster'),
      finalTitle: root.querySelector('#final-title'),
      finalScoreline: root.querySelector('#final-scoreline'),
      finalMvpBox: root.querySelector('#final-mvp-box'),
    };
  }

  function wireControls() {
    // Clean Mode
    const btnClean = root.querySelector('#btn-clean-mode');
    btnClean?.addEventListener('click', () => {
      cleanMode = !cleanMode;
      btnClean.classList.toggle('active', cleanMode);
      dom.hudLayer.classList.toggle('is-clean', cleanMode);
    });

    // Mini-Stats Drawer Toggle
    const btnMs = root.querySelector('#btn-ministats');
    btnMs?.addEventListener('click', () => {
      showMiniStats = !showMiniStats;
      btnMs.classList.toggle('active', showMiniStats);
      dom.miniStats.classList.toggle('is-collapsed', !showMiniStats);
    });

    // Camera Mode ('broadcast' | 'vertical' | 'hero')
    root.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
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

    // Speed buttons
    root.querySelectorAll('[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        simSpeed = Number(btn.dataset.speed);
        root.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('active', b === btn));
        socket?.setSpeed(simSpeed);
      });
    });

    // Sim to end
    root.querySelector('#btn-sim-end')?.addEventListener('click', () => {
      socket?.simToEnd();
    });

    // Full Report / Exit
    const openReport = () => {
      const targetId = finalReportId || matchId;
      ctx.exitLiveToAnalytics(targetId);
    };
    root.querySelector('#btn-open-report')?.addEventListener('click', openReport);
    root.querySelector('#ms-full-report-btn')?.addEventListener('click', openReport);
    root.querySelector('#final-report-btn')?.addEventListener('click', openReport);

    const exitLobby = () => ctx.exitLiveToLobby();
    root.querySelector('#btn-exit-live')?.addEventListener('click', exitLobby);
    root.querySelector('#final-lobby-btn')?.addEventListener('click', exitLobby);

    // Bottom-Left Coach Console: Intensity
    root.querySelectorAll('[data-live-int]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.dataset.liveInt);
        root.querySelectorAll('[data-live-int]').forEach((b) => b.classList.toggle('active', b === btn));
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
        socket?.setTactics({ offensePlay: pid });
        renderMiniFormationPad(pid);
      });
    });

    // Call Timeout ("叫暂停")
    root.querySelector('#btn-live-timeout')?.addEventListener('click', (ev) => {
      socket?.callTimeout();
      triggerComicPop('主帅叫暂停!!', ev.currentTarget.getBoundingClientRect());
    });

    // Ace Awakening ("王牌觉醒")
    dom.skillBtn?.addEventListener('click', () => {
      const homePlayers = flattenSnapPlayers(latestSnap).filter((p) => (p.side || 'home') === 'home');
      const star = [...homePlayers].sort((a, b) => (b.skillEnergy ?? b.ovr ?? 0) - (a.skillEnergy ?? a.ovr ?? 0))[0];
      if (star) {
        socket?.triggerSkill(star.id);
      }
    });
  }

  function flattenSnapPlayers(snap) {
    if (!snap || !snap.players) return [];
    if (Array.isArray(snap.players)) return snap.players;
    return [
      ...(snap.players.home || []).map((p) => ({ ...p, side: 'home' })),
      ...(snap.players.away || []).map((p) => ({ ...p, side: 'away' })),
    ];
  }

  function applySnapshotToRenderer(snap) {
    if (!renderer || !snap) return;
    renderer.applySnapshot({
      ...snap,
      homeColor: snap.homeColor || snap.homeTeam?.color || homeTeam.primaryColor || '#e2311f',
      awayColor: snap.awayColor || snap.awayTeam?.color || awayTeam.primaryColor || '#1b56e0',
    });
  }

  function renderMiniFormationPad(playId) {
    if (!dom.miniCourtPad) return;
    const diagram = PLAY_DIAGRAMS[playId] || PLAY_DIAGRAMS.horns_pnr;
    const homeStarters = flattenSnapPlayers(latestSnap).filter((p) => (p.side || 'home') === 'home');
    const dots = POSITIONS.map((pos, idx) => {
      const c = diagram.positions[pos] || { x: 50, y: 50 };
      const p = homeStarters[idx];
      return `<div class="mini-pad-dot" style="left:${c.x}%;top:${c.y}%;" title="${escapeHtml(p?.nameCn || pos)}">${p ? `#${p.num ?? p.jerseyNum ?? idx + 1}` : pos}</div>`;
    }).join('');
    dom.miniCourtPad.innerHTML = renderHalfCourtSVG(diagram.arrows) + dots;
  }

  function updateAttackArrows() {
    if (!dom.sbArrHome || !dom.sbArrAway) return;
    const isVert = cameraMode === 'vertical';
    const poss = latestSnap?.possession || 'home';
    dom.sbArrHome.textContent = isVert ? '▲' : '▶';
    dom.sbArrAway.textContent = isVert ? '▼' : '◀';
    dom.sbArrHome.classList.toggle('active', poss === 'home');
    dom.sbArrAway.classList.toggle('active', poss === 'away');
  }

  function pushPbpLine(side, tag, text) {
    pbpLines.unshift({ side, tag, text });
    pbpLines = pbpLines.slice(0, 3);
    if (!dom.pbpFeed) return;
    dom.pbpFeed.innerHTML = pbpLines
      .map(
        (l) => `
        <div class="hud-pbp-line side-${escapeHtml(l.side || 'home')}">
          <span class="hud-pbp-tag">${escapeHtml(l.tag)}</span>
          <span>${escapeHtml(l.text)}</span>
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
        <div class="callout-t2">${escapeHtml(headline || '')}</div>
        ${detail ? `<div class="callout-t3">${escapeHtml(detail)}</div>` : ''}
      </div>
    `;
    calloutTimer = setTimeout(() => {
      if (dom.calloutStack) dom.calloutStack.innerHTML = '';
    }, 3400);
  }

  function spawnWorldOnoBurst(text, worldPos, isRed = false) {
    if (!dom.worldLayer) return;
    let sx = window.innerWidth * 0.5;
    let sy = window.innerHeight * 0.38;
    if (renderer && Array.isArray(worldPos) && worldPos.length >= 3) {
      const proj = renderer.projectSimToScreen(worldPos[0], worldPos[1], worldPos[2]);
      if (proj && proj.visible) {
        sx = Math.max(90, Math.min(window.innerWidth - 90, proj.x));
        sy = Math.max(84, Math.min(window.innerHeight - 120, proj.y));
      }
    }
    const el = document.createElement('div');
    el.className = 'world-ono-burst';
    el.style.left = `${sx.toFixed(0)}px`;
    el.style.top = `${sy.toFixed(0)}px`;
    el.style.setProperty('--r', `${(Math.random() * 12 - 6).toFixed(1)}deg`);
    el.innerHTML = createOnoBurstSVG(text, isRed);
    dom.worldLayer.appendChild(el);
    setTimeout(() => el.remove(), 1180);
  }

  function showSkillCutin(ev) {
    if (!dom.skillCutinSlot) return;
    if (skillCutinTimer) clearTimeout(skillCutinTimer);
    renderer?.triggerCutinVfx();

    const side = ev.side || 'home';
    const art = ev.art || '/assets/coach-eyecatch.jpg';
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
    const hPoss = Number(hs.possessions ?? hs.poss ?? 50);
    const aPoss = Number(as.possessions ?? as.poss ?? 50);
    const totalPoss = hPoss + aPoss || 100;
    const hPct = Math.round((hPoss / totalPoss) * 100);
    const aPct = 100 - hPct;
    dom.msPossA.style.width = `${hPct}%`;
    dom.msPossA.textContent = `${hPct}%`;
    dom.msPossB.style.width = `${aPct}%`;
    dom.msPossB.textContent = `${aPct}%`;

    const hFgPct = hs.fga ? Math.round((hs.fgm / hs.fga) * 100) : Number(hs.fgPct ?? 0);
    const aFgPct = as.fga ? Math.round((as.fgm / as.fga) * 100) : Number(as.fgPct ?? 0);

    const bars = [
      { lbl: '投篮命中%', a: hFgPct, b: aFgPct, fmt: '%' },
      { lbl: '三分命中', a: Number(hs.tpm ?? hs.threeMade ?? 0), b: Number(as.tpm ?? as.threeMade ?? 0), fmt: '' },
      { lbl: '总篮板', a: Number(hs.reb ?? 0), b: Number(as.reb ?? 0), fmt: '' },
      { lbl: '助攻+抢断', a: Number(hs.ast ?? 0) + Number(hs.stl ?? 0), b: Number(as.ast ?? 0) + Number(as.stl ?? 0), fmt: '' },
    ];

    dom.msBarsHost.innerHTML = bars
      .map((r) => {
        const tot = r.a + r.b || 1;
        const pa = ((r.a / tot) * 100).toFixed(1);
        return `
          <div class="ms-tug">
            <div class="ms-tug-top">
              <span>${r.a}${r.fmt}</span>
              <span class="ms-tug-lbl">${r.lbl}</span>
              <span>${r.b}${r.fmt}</span>
            </div>
            <div class="ms-tug-track">
              <div class="ms-tug-a" style="width:${pa}%"></div>
              <div class="ms-tug-b" style="width:${(100 - Number(pa)).toFixed(1)}%"></div>
            </div>
          </div>
        `;
      })
      .join('');

    const tf = snap.teamFouls || {};
    const to = snap.timeouts || {};
    dom.msFouls.textContent = `犯规 ${tf.home ?? 0} - ${tf.away ?? 0}`;
    dom.msTimeouts.textContent = `暂停 ${to.home ?? 3} - ${to.away ?? 3}`;
  }

  function renderRosterCards(snap) {
    const carrierId = snap.ball?.carrierId;
    const homeOnCourt = flattenSnapPlayers(snap).filter((p) => (p.side || 'home') === 'home');
    const onCourtIds = new Set(homeOnCourt.map((p) => String(p.id)));

    const benchSource = Array.isArray(snap.homeBench)
      ? snap.homeBench
      : userBenchList.filter((p) => !onCourtIds.has(String(p.id)));

    // Hint bar when a bench player is armed for live substitution
    if (selectedBenchId) {
      const bObj = benchSource.find((b) => String(b.id) === String(selectedBenchId));
      dom.subHint.style.display = 'block';
      dom.subHint.textContent = `换人就绪：点击下方场上首发，派上 #${bObj?.num ?? bObj?.jerseyNum ?? ''} ${bObj?.nameCn || '替补'}`;
    } else {
      dom.subHint.style.display = 'none';
    }

    // 5 Active Starters (--paper cards; carrier turns solid --accent with basketball dot)
    dom.startersRow.innerHTML = homeOnCourt
      .map((p) => {
        const isCarrier = carrierId != null && String(carrierId) === String(p.id);
        const stam = Math.max(0, Math.min(100, Math.round(Number(p.stamina ?? 85))));
        const mood = moodMeta(p.mood);
        const pts = p.pts ?? p.stats?.pts ?? 0;
        const fouls = p.fouls ?? p.stats?.fouls ?? 0;
        return `
          <button class="hud-player-card ${isCarrier ? 'is-carrier' : ''} ${selectedBenchId ? 'is-sub-target' : ''}" data-live-starter="${escapeHtml(p.id)}">
            ${isCarrier ? '<span class="hud-ball-dot" title="当前持球"></span>' : ''}
            <span class="hud-mood-badge ${mood.cls}" title="${mood.title}">${mood.sym}</span>
            <div class="hud-card-head">
              <span class="hud-card-num">#${escapeHtml(p.num ?? p.jerseyNum ?? '')}</span>
              <span class="hud-card-pos">${escapeHtml(p.pos || '')}</span>
            </div>
            <div class="hud-card-name">${escapeHtml(p.nameCn || p.name || '')}</div>
            <div class="hud-card-pts">${pts}分 · ${fouls}犯</div>
            <div class="hud-stamina-track">
              <div class="hud-stamina-fill ${stam < 40 ? 'low' : ''}" style="width:${stam}%;"></div>
            </div>
          </button>
        `;
      })
      .join('');

    // Muted Steel-Blue Bench Cards (#c9d8f1)
    dom.benchRow.innerHTML = benchSource
      .slice(0, 5)
      .map((b) => {
        const stam = Math.max(0, Math.min(100, Math.round(Number(b.stamina ?? 96))));
        const isSel = String(selectedBenchId) === String(b.id);
        return `
          <button class="hud-player-card is-bench ${isSel ? 'is-selected' : ''}" data-live-bench="${escapeHtml(b.id)}" title="点击选中替补，再点击场上首发完成实时换人">
            <div class="hud-card-head">
              <span class="hud-card-num" style="font-size:15px;">#${escapeHtml(b.num ?? b.jerseyNum ?? '')}</span>
              <span class="hud-card-pos">${escapeHtml(b.pos || '')}</span>
            </div>
            <div class="hud-card-name" style="font-size:12px;">${escapeHtml(b.nameCn || b.name || '')}</div>
            <div class="hud-stamina-track">
              <div class="hud-stamina-fill" style="width:${stam}%;"></div>
            </div>
          </button>
        `;
      })
      .join('');

    dom.benchRow.querySelectorAll('[data-live-bench]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.dataset.liveBench;
        selectedBenchId = String(selectedBenchId) === String(bid) ? null : bid;
        if (latestSnap) renderRosterCards(latestSnap);
      });
    });

    dom.startersRow.querySelectorAll('[data-live-starter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!selectedBenchId) return;
        const outId = btn.dataset.liveStarter;
        const inId = selectedBenchId;
        selectedBenchId = null;
        socket?.substitute(outId, inId);
        triggerComicPop('实时换人指令!!', btn.getBoundingClientRect());
        if (latestSnap) renderRosterCards(latestSnap);
      });
    });
  }

  function applySnapshotToHud(snap) {
    if (!snap) return;
    latestSnap = snap;

    const hScore = Number(snap.score?.home ?? snap.homeScore ?? 0);
    const aScore = Number(snap.score?.away ?? snap.awayScore ?? 0);
    dom.sbHomeScore.textContent = hScore;
    dom.sbAwayScore.textContent = aScore;
    dom.sbHomeScore.classList.toggle('is-leading', hScore > aScore);
    dom.sbAwayScore.classList.toggle('is-leading', aScore > hScore);

    const q = Number(snap.quarter ?? 1);
    dom.sbQuarter.textContent = q > 4 ? `OT${q - 4}` : `Q${q}`;
    dom.sbClock.textContent = formatClock(snap.clock);

    const sc = Math.max(0, Math.ceil(Number(snap.shotClock ?? 24)));
    dom.sbShotClock.textContent = `${sc}s`;
    dom.sbShotClock.classList.toggle('urgent', sc <= 5);

    // Total elapsed % across 4 quarters
    const qLen = MATCH_RULES.quarterSeconds;
    const remSec = typeof snap.clock === 'number' ? snap.clock : qLen;
    const elapsed = (Math.min(4, q) - 1) * qLen + Math.max(0, qLen - remSec);
    const pct = Math.min(100, Math.max(0, (elapsed / (4 * qLen)) * 100));
    dom.sbProgress.style.width = `${pct.toFixed(1)}%`;

    updateAttackArrows();

    // Sync active tactics controls
    const tac = snap.activeTactics?.home || snap.activeTactics || {};
    if (tac.offensePlay && dom.offSelect && dom.offSelect.value !== tac.offensePlay) {
      dom.offSelect.value = tac.offensePlay;
    }
    if (tac.defenseScheme && dom.defSelect && dom.defSelect.value !== tac.defenseScheme) {
      dom.defSelect.value = tac.defenseScheme;
    }
    if (tac.intensity != null) {
      root.querySelectorAll('[data-live-int]').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.liveInt) === Number(tac.intensity));
      });
    }

    // Timeouts & Skill Energy meter
    const homeTo = snap.timeouts?.home ?? 3;
    dom.toCount.textContent = homeTo;

    const homePlayers = flattenSnapPlayers(snap).filter((p) => (p.side || 'home') === 'home');
    const maxEnergy = homePlayers.reduce((m, p) => Math.max(m, Number(p.skillEnergy ?? snap.skillEnergy?.home ?? 0)), 0);
    const pctEnergy = Math.min(100, Math.round(maxEnergy));
    dom.skillPct.textContent = `${pctEnergy}%`;
    dom.skillBtn.classList.toggle('skill-ready', pctEnergy >= 100);

    renderMiniStats(snap);
    renderRosterCards(snap);
  }

  // ---- 60fps World-Space Projection + Smart Ball-Occlusion Avoidance ----
  function handleRendererFrame(frameInfo = null) {
    if (!renderer || !dom.worldLayer) return;

    const snapPlayers = flattenSnapPlayers(latestSnap);
    const snapById = new Map(snapPlayers.map((p) => [String(p.id), p]));
    const carrierId = latestSnap?.ball?.carrierId;
    const screenList = Array.isArray(frameInfo?.playersScreen) && frameInfo.playersScreen.length
      ? frameInfo.playersScreen
      : snapPlayers.map((p) => {
          const proj = renderer.projectSimToScreen(Number(p.x || 0), 2.3, Number(p.z || 0));
          return {
            id: p.id,
            side: p.side || 'home',
            jerseyNum: p.num ?? p.jerseyNum ?? '',
            hasBall: carrierId != null && String(carrierId) === String(p.id),
            x: proj?.x ?? 0,
            y: proj?.y ?? 0,
            visible: Boolean(proj?.visible),
          };
        });

    const seenIds = new Set();

    for (const sp of screenList) {
      const pid = String(sp.id);
      const meta = snapById.get(pid);
      seenIds.add(pid);

      let el = nameplatePool.get(pid);
      if (!el) {
        el = document.createElement('div');
        el.className = 'world-nameplate';
        dom.worldLayer.appendChild(el);
        nameplatePool.set(pid, el);
      }

      const displayNum = sp.jerseyNum ?? meta?.num ?? meta?.jerseyNum ?? '';
      const displayName = meta?.nameCn || meta?.name || '';
      const labelKey = `${displayNum}|${displayName}`;
      if (el.dataset.labelKey !== labelKey) {
        el.dataset.labelKey = labelKey;
        el.innerHTML = `<span class="np-num">#${escapeHtml(displayNum)}</span><span>${escapeHtml(displayName)}</span>`;
      }

      if (!sp.visible) {
        el.style.display = 'none';
        continue;
      }

      const px = Number(sp.headX ?? sp.x ?? 0);
      const py = Number(sp.headY ?? sp.y ?? 0);
      const isCarrier = Boolean(sp.hasBall || (carrierId != null && String(carrierId) === pid));

      el.style.display = 'flex';
      el.classList.toggle('is-carrier', isCarrier);
      el.classList.toggle('side-away', (sp.side || meta?.side || 'home') === 'away');
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${(py - 8).toFixed(1)}px, 0) translate(-50%, -100%)`;

      // Update world-space pointer speech bubble if this player is speaking
      if (activeSpeech && String(activeSpeech.playerId) === pid) {
        if (performance.now() > activeSpeech.expiresAt) {
          activeSpeech = null;
          if (speechEl) speechEl.style.display = 'none';
        } else {
          if (!speechEl) {
            speechEl = document.createElement('div');
            speechEl.className = 'world-speech';
            dom.worldLayer.appendChild(speechEl);
          }
          speechEl.style.display = 'block';
          speechEl.textContent = activeSpeech.text;
          speechEl.style.left = `${px.toFixed(1)}px`;
          speechEl.style.top = `${(py - 36).toFixed(1)}px`;
        }
      }
    }

    // Remove stale nameplates after substitutions
    for (const [pid, el] of nameplatePool.entries()) {
      if (!seenIds.has(pid)) {
        el.remove();
        nameplatePool.delete(pid);
      }
    }

    // Smart Ball-Occlusion Avoidance (`clear-ball`, 58px proximity margin)
    let ballPos = frameInfo?.ballScreen || renderer.getBallScreenPos?.();
    if ((!ballPos || !ballPos.visible) && latestSnap?.ball) {
      ballPos = renderer.projectSimToScreen(
        Number(latestSnap.ball.x || 0),
        Number(latestSnap.ball.y || 1.2),
        Number(latestSnap.ball.z || 0)
      );
    }

    const pad = 58;
    const checkOcclude = (el) => {
      if (!el) return;
      if (!ballPos || !ballPos.visible) {
        el.classList.remove('clear-ball');
        return;
      }
      const r = el.getBoundingClientRect();
      const near =
        ballPos.x >= r.left - pad &&
        ballPos.x <= r.right + pad &&
        ballPos.y >= r.top - pad &&
        ballPos.y <= r.bottom + pad;
      el.classList.toggle('clear-ball', near);
    };

    checkOcclude(dom.bottomLeft);
    checkOcclude(dom.bottomRight);
    checkOcclude(dom.miniStats);
  }

  function showFinalPoster(ev) {
    finalReportId = ev.reportId || ev.matchId || matchId;
    const hScore = Number(ev.homeScore ?? ev.score?.home ?? latestSnap?.score?.home ?? 0);
    const aScore = Number(ev.awayScore ?? ev.score?.away ?? latestSnap?.score?.away ?? 0);
    const won = hScore >= aScore;
    const mvp = ev.mvp || {};

    dom.finalPoster.classList.toggle('is-defeat', !won);
    dom.finalTitle.textContent = won ? '主场大胜!! VICTORY!!' : '惜败收官 · 重整旗鼓!';
    dom.finalScoreline.textContent = `${hScore} — ${aScore}`;
    dom.finalMvpBox.innerHTML = `
      <div class="num" style="font-size:12px;color:var(--accent);letter-spacing:.1em;">GAME MVP · 全场最佳</div>
      <div class="display" style="font-size:22px;margin-top:2px;">${escapeHtml(mvp.name || mvp.headline || `${homeTeam.nameCn} 全队鏖战`)}</div>
      <div class="num" style="font-size:14px;color:var(--ink-muted);margin-top:2px;">
        ${mvp.pts != null ? `${mvp.pts} PTS · ${mvp.reb ?? 0} REB · ${mvp.ast ?? 0} AST · RATING ${Number(mvp.rtg ?? mvp.rating ?? 8.8).toFixed(1)}` : '真实赛果已归档至 SQLite 赛季战绩库'}
      </div>
    `;
    dom.finalOverlay.classList.add('open');
    ctx.refreshLeagueState().catch(() => {});
  }

  async function mount(opts = {}) {
    unmount();

    matchId = opts.matchId;
    homeTeam = opts.homeTeam || homeTeam;
    awayTeam = opts.awayTeam || awayTeam;
    plateMode = opts.plateMode || 'dusk';
    cameraMode = 'broadcast';
    risograph = true;
    cleanMode = false;
    showMiniStats = true;
    formationPadOpen = false;
    simSpeed = 1;
    selectedBenchId = null;
    finalReportId = null;
    pbpLines = [];

    document.body.classList.add('is-live-match');

    // Cache user's full roster so bench strip stays populated even before snapshot includes bench
    try {
      const rData = await ctx.getRosterData();
      userBenchList = [...(rData.starters || []), ...(rData.bench || [])].map(normalizePlayer);
    } catch {
      userBenchList = [];
    }

    buildShell();
    wireControls();

    // Sync initial plate button active state
    root.querySelectorAll('[data-plate]').forEach((b) => b.classList.toggle('active', b.dataset.plate === plateMode));

    // Mount 3D LNSY Campus + 4-Plate Risograph Renderer
    try {
      renderer = new MatchRenderer3D({
        container: dom.canvasHost,
        venueId: opts.venueId || 'lnsy_j_east',
        plateMode,
        risograph,
        cameraMode,
        onFrame: handleRendererFrame,
      });
      await renderer.init();
    } catch (err) {
      console.error('[LiveMatch] MatchRenderer3D init error:', err);
      dom.canvasHost.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--accent);font:400 22px var(--font-display);">3D 球场初始化提示: ${escapeHtml(err.message)}</div>`;
    }

    if (opts.initialSnapshot) {
      applySnapshotToHud(opts.initialSnapshot);
      applySnapshotToRenderer(opts.initialSnapshot);
    }

    // Connect Live 10Hz Match WebSocket
    socket = connectMatchSocket(matchId, {
      onSnapshot(snap) {
        applySnapshotToHud(snap);
        applySnapshotToRenderer(snap);
      },
      onCallout(ev) {
        show3TierCallout(ev);
        pushPbpLine(ev.side || 'home', ev.category || '战况', ev.headline || ev.detail || '');
        if (ev.popText) {
          spawnWorldOnoBurst(ev.popText, ev.worldPos, ev.popColor === 'red' || ev.side === 'away');
        }
        if (ev.speech?.playerId && ev.speech?.text) {
          activeSpeech = {
            playerId: ev.speech.playerId,
            text: ev.speech.text,
            expiresAt: performance.now() + 2300,
          };
        }
      },
      onCutin(ev) {
        showSkillCutin(ev);
        pushPbpLine(ev.side || 'home', '觉醒', `${ev.playerName || ''} 发动【${ev.skillName || '王牌技能'}】`);
      },
      onDareOffer(ev) {
        ctx.openDareModal(ev, (accept) => {
          socket?.resolveDare(ev.dareId || ev.id, accept);
        });
      },
      onShotEvent(ev) {
        renderer?.triggerShotVfx(ev);
        if (ev.made) {
          const ono = ev.buzzerBeater
            ? '压哨绝杀!!'
            : Number(ev.points) === 3
            ? '三分穿针!!'
            : ev.swish
            ? '空心入网!!'
            : '打进!!';
          spawnWorldOnoBurst(ono, [ev.courtX ?? 0, 3.2, ev.courtZ ?? 0], ev.side === 'away');
        }
      },
      onFinal(ev) {
        showFinalPoster(ev);
      },
    });
  }

  function unmount() {
    document.body.classList.remove('is-live-match');
    if (calloutTimer) {
      clearTimeout(calloutTimer);
      calloutTimer = null;
    }
    if (skillCutinTimer) {
      clearTimeout(skillCutinTimer);
      skillCutinTimer = null;
    }
    activeSpeech = null;
    speechEl = null;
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
    root.innerHTML = '';
  }

  return {
    mount,
    unmount,
    isActive: () => Boolean(matchId && socket),
  };
}
