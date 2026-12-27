// ============================================================================
// COURT BOSS // Pre-Match Dramatic Flow (VS Split Duel -> 3-Col Tactical Setup)
// Implements comic-poster-ui/references/match-stage-and-hud.md Section 2
// ============================================================================

import '../styles/match-hud.css';
import { enhanceComicSelects } from './comicSelect.js';
import {
  POSITIONS,
  OFFENSIVE_PLAYS,
  DEFENSIVE_SCHEMES,
  INTENSITY_LEVELS,
  LNSY_VENUES,
  getUltimateForPlayer,
} from '@shared/basketball-constants.js';
import { api, nextOpponent } from '../api/client.js';
import {
  cardThumbnail,
  escapeHtml,
  normalizePlayer,
  normalizeTeam,
  PLAY_DIAGRAMS,
  renderHalfCourtSVG,
  renderJerseyCrestSVG,
  triggerComicPop,
} from './helpers.js';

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

function ultimateBadges(player) {
  const { triggerMode, sideScope } = resolveUltimate(player);
  const scope = sideScope === 'both' ? '攻防双端' : sideScope === 'defense' ? '防守' : '进攻';
  return `<span class="pm-ult-badges"><b>${triggerMode === 'auto_only' ? '仅自动' : '手动+自动'}</b>
    <b class="pm-scope-${escapeHtml(sideScope)}">${scope}</b></span>`;
}

function renderStarterUltimates(starters) {
  return `<div class="starter-ult-list">${starters.map((p) => `
    <div class="starter-ult-row">
      <span class="starter-ult-who"><span class="num">#${escapeHtml(p.num)}</span> ${escapeHtml(p.nameCn)}</span>
      <span class="starter-ult-skill">⚡ ${escapeHtml(p.ultName)}</span>
      ${ultimateBadges(p)}
      <span class="starter-ult-trigger">判定：${escapeHtml(p.ultTrigger)}</span>
    </div>`).join('')}</div>`;
}

function shadeHex(hex, factor = 0.72) {
  const m = String(hex || '#1b56e0').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return '#10296b';
  const n = parseInt(m[1], 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

const PLATE_OPTIONS = [
  { id: 'day', cn: '日场', en: 'DAY', swatch: '#ffc928' },
  { id: 'dusk', cn: '黄昏', en: 'DUSK', swatch: '#f2452b' },
  { id: 'night', cn: '夜赛', en: 'NIGHT', swatch: '#122a7c' },
];

export function createPrematchView(root, ctx) {
  let step = 1; // 1 = Diagonal VS Duel, 2 = 3-Column Tactical Setup
  let opponentId = null;
  let scoutData = null;
  let rosterData = null;
  let starters = [];
  let bench = [];
  let tactics = {
    offensePlay: 'horns_pnr',
    defenseScheme: 'man_to_man',
    intensity: 4,
    venueId: 'lnsy_j_east',
    plateMode: 'dusk',
  };

  let playTab = 'offense';
  let selectedStarterIdx = null;
  let selectedBenchId = null;
  let countdownSec = 60;
  let timerId = null;
  let launching = false;
  let warmup;

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startSetupCountdown() {
    stopTimer();
    countdownSec = 60;
    timerId = setInterval(() => {
      countdownSec = Math.max(0, countdownSec - 1);
      const numEl = root.querySelector('#pm-countdown-num');
      if (numEl) numEl.textContent = `${String(countdownSec).padStart(2, '0')}s`;
    }, 1000);
  }

  function getOpponentTeam() {
    const state = ctx.getLeagueState();
    const teams = (state?.teams || []).map(normalizeTeam);
    return (
      teams.find((t) => t.id === opponentId) ||
      normalizeTeam(scoutData?.team) ||
      teams.find((t) => t.id !== (state?.userTeamId || 'crimson_flame')) || {
        id: 'ryonan_knights',
        nameCn: '陵南铁骑',
        nameEn: 'RYONAN KNIGHTS',
        primaryColor: '#1b56e0',
        wins: 35,
        losses: 13,
      }
    );
  }

  function getHomeTeam() {
    const me = ctx.getOnlineUser?.();
    const state = ctx.getLeagueState();
    const uid = state?.userTeamId || 'crimson_flame';
    const teams = (state?.teams || []).map(normalizeTeam);
    const home = (
      teams.find((t) => t.id === uid) ||
      normalizeTeam(rosterData?.team) || {
        id: uid,
        nameCn: '赤焰飓风',
        nameEn: 'CRIMSON FLAME',
        primaryColor: '#e2311f',
        wins: 38,
        losses: 10,
      }
    );
    return me?.clubName ? { ...home, nameCn: me.clubName, coachName: me.coachName, nameEn: '' } : home;
  }

  function loadScout(id) {
    const current = ctx.isCurrent();
    warmup?.abort();
    warmup = new AbortController();
    const { signal } = warmup;
    opponentId = id;
    scoutData = null;
    if (!api.getCached(api.urls.scout(id))) renderStep1Duel();
    api.swr(api.urls.scout(id), (data) => {
      if (!current() || opponentId !== id || launching) return;
      scoutData = data;
      if (step === 1) renderStep1Duel();
      else renderStep2Setup();
      const away = (data.starters || data.roster || []).slice(0, 5);
      if (starters.length === 5 && away.length === 5) {
        const lineup = { players: [...starters, ...away], homeTeam: getHomeTeam(), awayTeam: getOpponentTeam() };
        import('../campus/matchRenderer3D.js').then(view =>
          view.warmCourt(tactics.venueId, signal, lineup)).catch(() => {});
      }
    }).catch(() => {}); // The VS screen also works without the optional scout sheet.
  }

  function renderStep1Duel() {
    stopTimer();
    const state = ctx.getLeagueState();
    const userTeamId = state?.userTeamId || 'crimson_flame';
    const home = getHomeTeam();
    const homeMeta = home.nameEn || (home.coachName && `主帅 ${home.coachName}`);
    const away = getOpponentTeam();
    const rivalTeams = (state?.teams || []).map(normalizeTeam).filter((t) => t.id !== userTeamId);
    const awayRoster = (scoutData?.roster || scoutData?.starters || []).slice(0, 5).map(normalizePlayer);
    const homeAce = starters[0];
    const awayAce = awayRoster.find((p) => p.hasSignatureUlt) || awayRoster[0] || {
      num: 10,
      nameCn: `${away.shortName}王牌`,
      pos: 'SF',
      ovr: 90,
      shards: [shadeHex(away.primaryColor, 0.55), away.primaryColor, '#0d1430', '#ffd34d'],
    };

    const rivalArt = awayAce.actionArt || awayAce.ultArt;
    const clashTag = (player, label) => player?.ultName ? `
      <div class="duel-ult-tag">
        <span>⚡ ${label}：${escapeHtml(player.ultName)}</span>
        ${ultimateBadges(player)}
        <span>${escapeHtml(player.ultTrigger)}</span>
      </div>` : '';
    const awayC1 = shadeHex(away.primaryColor, 0.72);
    const awayC2 = away.primaryColor || '#2f86e8';
    const venues = Object.values(LNSY_VENUES);

    root.innerHTML = `
      <div class="duel-stage" style="--duel-home-1:#b81f24;--duel-home-2:#ef4a2a;--duel-away-1:${escapeHtml(awayC1)};--duel-away-2:${escapeHtml(awayC2)};">
        <div class="duel-half duel-left"></div>
        <div class="duel-half duel-right"></div>
        <div class="duel-seam-line"></div>

        <!-- Home Header (Left) -->
        <div class="duel-side-content left">
          <div class="duel-team-kicker">HOME · 主场坐镇</div>
          <h1 class="duel-team-title">${escapeHtml(home.nameCn)}</h1>
          <div class="duel-team-meta">${home.wins}W - ${home.losses}L${homeMeta ? ' · ' + escapeHtml(homeMeta) : ''}</div>
          ${clashTag(homeAce, '主队王牌大招')}
        </div>

        <!-- Away Header (Right) + Opponent Switcher -->
        <div class="duel-side-content right">
          <div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap;">
            <select id="duel-opp-select" class="comic-select" aria-label="切换对阵对手"
              data-select-variant="paper" data-select-badge="对手" data-select-tone="red"
              data-select-menu-title="SWITCH RIVAL · 切换对阵对手">
              ${rivalTeams
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t.id)}" ${t.id === away.id ? 'selected' : ''}
                      data-meta="${t.wins}W-${t.losses}L"
                      data-sub="${escapeHtml(t.nameEn || 'LEAGUE RIVAL')} · 胜率 ${Math.round(100 * t.wins / Math.max(1, t.wins + t.losses))}%">${escapeHtml(t.nameCn)}</option>`
                )
                .join('')}
            </select>
            <div class="duel-team-kicker" style="background:var(--red);color:var(--paper);">AWAY · 客场来袭</div>
          </div>
          <h1 class="duel-team-title">${escapeHtml(away.nameCn)}</h1>
          <div class="duel-team-meta">${away.wins}W - ${away.losses}L · ${escapeHtml(away.nameEn)}</div>
          ${clashTag(awayAce, '警戒对手大招')}
        </div>

        <!-- Sliding Cel-Shaded Graphics with Alternating Sway -->
        <div class="duel-graphic-left">
          <img src="${escapeHtml(homeAce?.actionArt || '/assets/ult/ult-pg.webp')}" alt="${escapeHtml(homeAce?.nameCn || home.nameCn)}" />
        </div>
        <div class="duel-graphic-right">
          ${rivalArt ? `<img src="${escapeHtml(rivalArt)}" alt="${escapeHtml(awayAce.nameCn)}" onerror="this.remove()" />` : ''}
          ${renderJerseyCrestSVG(awayAce, away.primaryColor)}
        </div>

        <!-- Giant -8deg Extruded Yellow VS Emblem Over Seam -->
        <div class="duel-vs-emblem" aria-hidden="true">VS</div>

        <!-- Centered Level Dark Ink Dock with Venue, Plate & Burning Fuse -->
        <div class="ink-dock duel-bottom-dock">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap;">
            <div class="display" style="font-size:18px;color:var(--accent);">🏟 LNSY 校园实景赛场 & 孔版印色板配置</div>
            <div class="num" style="font-size:13px;color:var(--ink-muted);">
              赛前预测胜率：<b style="color:var(--accent);font-size:15px;">${Math.round(Number(scoutData?.projectedWinPct ?? 56))}%</b>
            </div>
          </div>

          <div class="duel-controls-row">
            <div>
              <div class="num" style="font-size:11px;color:var(--ink-muted);margin-bottom:5px;letter-spacing:.08em;">LNSY 3D CAMPUS VENUE · 选择比赛球场</div>
              <div class="venue-picker-grid">
                ${venues
                  .map(
                    (v) => `
                    <button class="venue-btn ${v.id === tactics.venueId ? 'active' : ''}" data-duel-venue="${escapeHtml(v.id)}">
                      <strong>${escapeHtml(v.nameCn.split(' · ')[0])}</strong>
                      <span>${escapeHtml(v.nameCn.split(' · ')[1] || v.siteKey)}</span>
                    </button>`
                  )
                  .join('')}
              </div>
            </div>

            <div>
              <div class="num" style="font-size:11px;color:var(--ink-muted);margin-bottom:5px;letter-spacing:.08em;">RISOGRAPH PLATE · 光照印色</div>
              <div class="plate-picker-row">
                ${PLATE_OPTIONS.map(
                  (pl) => `
                  <button class="plate-btn ${pl.id === tactics.plateMode ? 'active' : ''}" data-duel-plate="${pl.id}">
                    <span style="display:inline-block;width:10px;height:10px;background:${pl.swatch};border:1.5px solid var(--ink);margin-right:4px;vertical-align:middle;"></span>${pl.cn}
                    <div class="num" style="font-size:10px;opacity:0.8;margin-top:2px;">${pl.en}</div>
                  </button>`
                ).join('')}
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:6px;">
              <button id="duel-next-btn" class="btn-racing" style="font-size:21px;padding:13px 22px 14px 48px;white-space:nowrap;">
                进入赛前战术布置 →
              </button>
              <button id="duel-back-lobby-btn" class="btn-ink-outline" style="padding:7px 12px;font-size:13.5px;">← 返回主帅大厅</button>
            </div>
          </div>

          <div class="comic-fuse" style="--duration:30s;margin:12px 0 0;height:10px;"></div>
        </div>
      </div>
    `;

    enhanceComicSelects(root);
    root.querySelector('#duel-opp-select')?.addEventListener('change', (ev) => {
      loadScout(ev.target.value);
    });

    root.querySelectorAll('[data-duel-venue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tactics.venueId = btn.dataset.duelVenue;
        tactics.plateMode = LNSY_VENUES[tactics.venueId]?.defaultPlate || tactics.plateMode;
        renderStep1Duel();
      });
    });

    root.querySelectorAll('[data-duel-plate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tactics.plateMode = btn.dataset.duelPlate;
        renderStep1Duel();
      });
    });

    root.querySelector('#duel-next-btn')?.addEventListener('click', () => {
      step = 2;
      startSetupCountdown();
      renderStep2Setup();
    });

    root.querySelector('#duel-back-lobby-btn')?.addEventListener('click', () => {
      ctx.navigate('lobby');
    });
  }

  function renderStep2Setup() {
    const home = getHomeTeam();
    const away = getOpponentTeam();
    const venueObj = LNSY_VENUES[tactics.venueId] || LNSY_VENUES.lnsy_j_east;
    const plateObj = PLATE_OPTIONS.find((p) => p.id === tactics.plateMode) || PLATE_OPTIONS[1];

    const activePlayKey = playTab === 'offense' ? tactics.offensePlay : tactics.defenseScheme;
    const diagram = PLAY_DIAGRAMS[activePlayKey] || PLAY_DIAGRAMS.horns_pnr;
    const playList = playTab === 'offense' ? Object.values(OFFENSIVE_PLAYS) : Object.values(DEFENSIVE_SCHEMES);

    const oppRoster = (scoutData?.roster || scoutData?.starters || []).map(normalizePlayer).slice(0, 5);
    const awayAce = oppRoster.find((p) => p.hasSignatureUlt) || oppRoster[0];
    const dailyMods = scoutData?.dailyModifiers || scoutData?.daily_modifiers || [];
    const keyThreats = scoutData?.keyThreats || scoutData?.key_threats || [];
    const projWin = Math.round(Number(scoutData?.projectedWinPct ?? 56));

    const tokensHTML = POSITIONS.map((posKey, idx) => {
      const p = starters[idx];
      if (!p) return '';
      const coords = diagram.positions[posKey] || { x: 50, y: 50 };
      const isSel = selectedStarterIdx === idx;
      const art = p.art
        ? `<img src="${escapeHtml(cardThumbnail(p.art))}" alt="${escapeHtml(p.nameCn)}" />`
        : `<div style="width:100%;height:100%;padding:4px 3px 18px;background:var(--ink-card);">${renderJerseyCrestSVG(p)}</div>`;
      return `
        <div class="court-token ${isSel ? 'is-active' : ''}" data-pm-starter="${idx}" style="left:${coords.x}%;top:${coords.y}%;width:70px;">
          <div class="token-frame" style="height:76px;">
            ${art}
            <span class="token-pos-pill">${posKey}</span>
            <span class="token-ovr-pill">${p.ovr}</span>
            <div class="token-nameplate">#${p.num} ${escapeHtml(p.nameCn)}</div>
          </div>
        </div>
      `;
    }).join('');

    const moodChar = (m) => {
      if (m === 'happy' || m === 'hot') return '↑';
      if (m === 'angry' || m === 'fired') return '!';
      if (m === 'gloomy' || m === 'cold') return '↓';
      return '•';
    };

    root.innerHTML = `
      <!-- Top Header Ribbon Split by Full-Height Skewed Yellow Countdown Parallelogram -->
      <div class="prematch-ribbon">
        <div class="prematch-ribbon-side">
          <button id="pm-back-step1" class="btn-ink-outline" style="padding:6px 12px;font-size:13.5px;">← 重选球场/对手</button>
          <div>
            <strong class="display" style="font-size:21px;color:var(--accent);">${escapeHtml(home.nameCn)}</strong>
            <span class="num" style="font-size:13px;color:var(--ink-muted);margin-left:8px;">${escapeHtml(venueObj.nameCn.split(' · ')[1] || 'J-EAST')} · ${plateObj.cn}</span>
          </div>
        </div>

        <div class="prematch-skew-countdown">
          <span class="num" style="font-size:11px;letter-spacing:.12em;">PRE-MATCH LOCK</span>
          <strong id="pm-countdown-num" class="num" style="font-size:26px;line-height:0.95;">${String(countdownSec).padStart(2, '0')}s</strong>
        </div>

        <div class="prematch-ribbon-side right">
          <div>
            <strong class="display" style="font-size:21px;color:var(--paper);">VS ${escapeHtml(away.nameCn)}</strong>
            <div class="num" style="font-size:12px;color:var(--accent);">预测胜率 ${projWin}%</div>
          </div>
        </div>
      </div>

      <!-- 3 Balanced Columns -->
      <div class="prematch-3col">
        <!-- Col 1: Tactical Half-Court with Starting 5 + Compact Bench -->
        <div class="ink-dock" style="padding:14px;">
          <div class="dock-head" style="padding:0 0 9px;margin-bottom:10px;">
            <h2 class="dock-title" style="font-size:19px;">我方首发半场站位</h2>
            <span class="dock-sub">点击首发或替补微调阵容</span>
          </div>
          <div class="court-svg-stage">
            ${renderHalfCourtSVG(diagram.arrows)}
            ${tokensHTML}
          </div>
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:10px;">
            ${bench
              .slice(0, 5)
              .map(
                (b) => `
                <button class="btn-ink-outline ${selectedBenchId === b.id ? 'is-active' : ''}" data-pm-bench="${escapeHtml(b.id)}"
                  style="flex-direction:column;gap:2px;padding:6px 4px;font-size:12px;${selectedBenchId === b.id ? 'background:var(--accent);color:var(--ink);border-color:var(--ink);' : ''}">
                  <span class="num" style="font-size:11px;opacity:0.8;">${escapeHtml(b.pos)} · ${b.ovr}</span>
                  <span>${escapeHtml(b.nameCn)}</span>
                </button>`
              )
              .join('')}
          </div>
          <section class="prematch-ultimates">
            <h3>我方首发大招触发条件</h3>
            ${renderStarterUltimates(starters)}
          </section>
        </div>

        <!-- Col 2: Dark Ink Formation/Playbook/Intensity Dock + Racing Tip-Off CTA -->
        <div class="ink-dock" style="padding:15px 16px;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <h2 class="dock-title" style="font-size:19px;">临场战术指令</h2>
            <div class="para-tabs">
              <button class="para-tab ${playTab === 'offense' ? 'active' : ''}" data-pm-tab="offense" style="padding:6px 14px;font-size:13.5px;">进攻</button>
              <button class="para-tab ${playTab === 'defense' ? 'active' : ''}" data-pm-tab="defense" style="padding:6px 14px;font-size:13.5px;">防守</button>
            </div>
          </div>

          <div class="playbook-list" style="margin-top:0;">
            ${playList
              .map(
                (pb) => `
                <button class="play-choice ${pb.id === activePlayKey ? 'active' : ''}" data-pm-play="${escapeHtml(pb.id)}" style="padding:8px 10px;">
                  <strong style="font-size:15px;">${escapeHtml(pb.nameCn)}</strong>
                  <span style="font-size:10.5px;">${escapeHtml(pb.nameEn)}</span>
                </button>`
              )
              .join('')}
          </div>

          <div>
            <div class="num" style="font-size:11.5px;color:var(--ink-muted);letter-spacing:.08em;margin-bottom:5px;">比赛攻防强度 INTENSITY</div>
            <div class="intensity-bar" style="margin-top:0;">
              ${INTENSITY_LEVELS.map(
                (it) => `
                <button class="intensity-step ${it.lvl === Number(tactics.intensity) ? 'active' : ''}" data-lvl="${it.lvl}" data-pm-int="${it.lvl}" style="padding:7px 3px;font-size:12.5px;">
                  ${escapeHtml(it.nameCn)}
                </button>`
              ).join('')}
            </div>
          </div>

          <div style="background:var(--ink-card);border-left:4px solid var(--accent);padding:8px 10px;font-size:12.5px;color:var(--ink-muted);">
            当前组合：<b style="color:var(--paper);">${escapeHtml(OFFENSIVE_PLAYS[tactics.offensePlay]?.nameCn)}</b> +
            <b style="color:var(--paper);">${escapeHtml(DEFENSIVE_SCHEMES[tactics.defenseScheme]?.nameCn)}</b> ·
            球场 <b style="color:var(--accent);">${escapeHtml(venueObj.nameCn)}</b>
          </div>

          <button id="pm-tipoff-btn" class="btn-racing" style="width:100%;font-size:23px;padding:15px 22px 16px 52px;" ${launching ? 'disabled' : ''}>
            ${launching ? '⏳ 正在加载 LNSY 3D 校园球场...' : '全员就绪 · 跳球开赛!!'}
          </button>
        </div>

        <!-- Col 3: Vintage Cream Opponent Scout Sheet -->
        <div class="print-sheet scout-sheet paper-grain">
          <div class="scout-header">
            <div>
              <div class="num" style="font-size:11px;color:var(--red);letter-spacing:.12em;">OPPONENT SCOUT REPORT</div>
              <h3>${escapeHtml(away.nameCn)} 球探简报</h3>
            </div>
            <span class="num" style="background:var(--ink);color:var(--accent);padding:4px 8px;font-size:14px;">${away.wins}W-${away.losses}L</span>
          </div>

          <div class="scout-roster-strip">
            ${
              oppRoster.length
                ? oppRoster
                    .map(
                      (p) => `
                      <div class="scout-player-row">
                        <span class="scout-pos-tag">${escapeHtml(p.pos)}</span>
                        <div style="min-width:0;">
                          <strong class="display" style="font-size:15px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">#${p.num} ${escapeHtml(p.nameCn)}</strong>
                          <span style="font-size:11px;opacity:0.75;">${escapeHtml(p.trait)}</span>
                        </div>
                        <span class="num" style="font-size:18px;color:var(--red);text-align:right;">${p.ovr}</span>
                        <span class="scout-mood-dot" title="今日状态: ${escapeHtml(p.mood)}">${moodChar(p.mood)}</span>
                        <div class="scout-ult-line">
                          <span>⚡ ${escapeHtml(p.ultName)}</span>
                          ${ultimateBadges(p)}
                          <span>判定：${escapeHtml(p.ultTrigger)}</span>
                        </div>
                      </div>`
                    )
                    .join('')
                : '<div style="font-size:13px;">对手首发情报加载中...</div>'
            }
          </div>

          ${
            keyThreats.length || awayAce
              ? `<div style="background:var(--paper-bright);border:2.5px solid var(--ink);padding:8px 10px;margin-bottom:12px;font-size:12.5px;">
                  <strong class="display" style="color:var(--red);font-size:15px;display:block;margin-bottom:3px;">⚠ 重点盯防警告</strong>
                  ${awayAce ? `<div class="scout-ace-alert">#${escapeHtml(awayAce.num)} ${escapeHtml(awayAce.nameCn)} · ⚡ ${escapeHtml(awayAce.ultName)}
                    ${ultimateBadges(awayAce)}<br/>判定：${escapeHtml(awayAce.ultTrigger)}</div>` : ''}
                  ${keyThreats.map((th) => `<div>• ${escapeHtml(typeof th === 'string' ? th : th.text || th.desc || th.name)}</div>`).join('')}
                </div>`
              : ''
          }

          <div class="scout-mod-feed">
            <div class="num" style="font-size:11.5px;letter-spacing:.1em;color:var(--blue);">DAILY STATUS & MODIFIERS · 今日赛前动态</div>
            ${
              dailyMods.length
                ? dailyMods
                    .map((mod) => {
                      const isObj = mod && typeof mod === 'object';
                      const pillLabel = isObj && mod.label && mod.delta != null
                        ? `${mod.label} ${Number(mod.delta) >= 0 ? '+' : ''}${mod.delta}`
                        : null;
                      const descText = typeof mod === 'string'
                        ? mod
                        : pillLabel
                        ? `${mod.tone === 'debuff' ? '赛前疲态波动' : '今日热身加成'} · ${mod.label}`
                        : mod.desc || mod.text || '';
                      const pills = Array.isArray(mod?.pills)
                        ? mod.pills
                        : pillLabel
                        ? [pillLabel]
                        : mod?.modifier
                        ? [mod.modifier]
                        : [];
                      return `
                        <div style="font-size:12.5px;line-height:1.45;border-bottom:1.5px dashed rgba(13,20,48,0.22);padding-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:6px;">
                          <span>${escapeHtml(descText)}</span>
                          <span>${pills.map((pl) => `<span class="scout-mod-pill">${escapeHtml(pl)}</span>`).join('')}</span>
                        </div>`;
                    })
                    .join('')
                : `
                  <div style="font-size:12.5px;line-height:1.45;">
                    <span>赛前热身手感滚烫</span><span class="scout-mod-pill">投射 +3</span>
                  </div>
                  <div style="font-size:12.5px;line-height:1.45;">
                    <span>客场舟车劳顿体能略降</span><span class="scout-mod-pill">体能 -4</span>
                  </div>
                `
            }
          </div>
        </div>
      </div>
    `;

    root.querySelector('#pm-back-step1')?.addEventListener('click', () => {
      step = 1;
      renderStep1Duel();
    });

    root.querySelectorAll('[data-pm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTab = btn.dataset.pmTab;
        renderStep2Setup();
      });
    });

    root.querySelectorAll('[data-pm-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (playTab === 'offense') tactics.offensePlay = btn.dataset.pmPlay;
        else tactics.defenseScheme = btn.dataset.pmPlay;
        renderStep2Setup();
      });
    });

    root.querySelectorAll('[data-pm-int]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tactics.intensity = Number(btn.dataset.pmInt);
        renderStep2Setup();
      });
    });

    root.querySelectorAll('[data-pm-starter]').forEach((tok) => {
      tok.addEventListener('click', () => {
        const idx = Number(tok.dataset.pmStarter);
        if (selectedBenchId) {
          const bIdx = bench.findIndex((b) => b.id === selectedBenchId);
          if (bIdx >= 0) {
            const tmp = starters[idx];
            starters[idx] = bench[bIdx];
            bench[bIdx] = tmp;
            selectedBenchId = null;
            selectedStarterIdx = null;
            renderStep2Setup();
            return;
          }
        }
        if (selectedStarterIdx == null) {
          selectedStarterIdx = idx;
          renderStep2Setup();
          return;
        }
        if (selectedStarterIdx === idx) {
          selectedStarterIdx = null;
          renderStep2Setup();
          return;
        }
        const tmp = starters[selectedStarterIdx];
        starters[selectedStarterIdx] = starters[idx];
        starters[idx] = tmp;
        selectedStarterIdx = null;
        renderStep2Setup();
      });
    });

    root.querySelectorAll('[data-pm-bench]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.dataset.pmBench;
        if (selectedStarterIdx != null) {
          const bIdx = bench.findIndex((b) => b.id === bid);
          if (bIdx >= 0) {
            const tmp = starters[selectedStarterIdx];
            starters[selectedStarterIdx] = bench[bIdx];
            bench[bIdx] = tmp;
            selectedStarterIdx = null;
            selectedBenchId = null;
            renderStep2Setup();
            return;
          }
        }
        selectedBenchId = selectedBenchId === bid ? null : bid;
        renderStep2Setup();
      });
    });

    root.querySelector('#pm-tipoff-btn')?.addEventListener('click', async (ev) => {
      if (launching) return;
      const current = ctx.isCurrent({ cancelOnNavigate: true });
      launching = true;
      const rect = ev.currentTarget.getBoundingClientRect();
      renderStep2Setup();
      try {
        // Persist latest lineup & tactics before tip-off
        await Promise.all([
          api.updateLineup(starters.map((p) => p.id)),
          api.updateTactics({
            offensePlay: tactics.offensePlay,
            defenseScheme: tactics.defenseScheme,
            intensity: Number(tactics.intensity),
            venueId: tactics.venueId,
            plateMode: tactics.plateMode,
          }),
        ]);

        if (!current()) return;
        const res = await api.startMatch({
          awayTeamId: away.id,
          venueId: tactics.venueId,
          plateMode: tactics.plateMode,
          speed: 1,
        });

        if (!current()) return;
        launching = false;
        stopTimer();
        ctx.launchLiveMatch({
          matchId: res.matchId || res.id,
          initialSnapshot: res.initialSnapshot || res.snapshot || null,
          venueId: tactics.venueId,
          plateMode: tactics.plateMode,
          homeTeam: home,
          awayTeam: away,
        });
      } catch (err) {
        if (!current()) return;
        launching = false;
        triggerComicPop(`开赛失败: ${err.message}`, rect, 'red');
        renderStep2Setup();
      }
    });
  }

  async function mount(preferredOpponentId = null) {
    step = 1;
    launching = false;
    selectedStarterIdx = null;
    selectedBenchId = null;

    try {
      ctx.prefetch('live');
      opponentId = null;
      await ctx.watch(['league', 'roster'], (state, rData) => {
        if (step !== 1 || launching) return;
        rosterData = rData;
        starters = (rData.starters || []).map(normalizePlayer).slice(0, 5);
        bench = (rData.bench || []).map(normalizePlayer);
        const t = rData.tactics || {};
        tactics = {
          offensePlay: t.offensePlay || t.offense_play || tactics.offensePlay,
          defenseScheme: t.defenseScheme || t.defense_scheme || tactics.defenseScheme,
          intensity: Number(t.intensity ?? tactics.intensity ?? 4),
          venueId: t.venueId || t.venue_id || tactics.venueId,
          plateMode: t.plateMode || t.plate_mode || tactics.plateMode,
        };
        if (opponentId) renderStep1Duel();
        else loadScout(preferredOpponentId || nextOpponent(state) || 'ryonan_knights');
      });
    } catch (err) {
      root.innerHTML = `<div class="ink-dock comic-status-card"><h2 class="display" style="color:var(--accent);">加载赛前对决失败</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  function unmount() {
    warmup?.abort();
    stopTimer();
  }

  return { mount, unmount };
}
