// ============================================================================
// COURT BOSS // VIEW 2: Persistent Half-Court Tactics & Lineup (Emerald)
// ============================================================================

import {
  POSITIONS,
  OFFENSIVE_PLAYS,
  DEFENSIVE_SCHEMES,
  INTENSITY_LEVELS,
  MATCH_RULES,
  possessionTempo,
  LNSY_VENUES,
} from '@shared/basketball-constants.js';
import { api } from '../api/client.js';
import { playUltimateCutinPreview } from './ultimateOverlay.js';
import {
  cardThumbnail,
  escapeHtml,
  normalizePlayer,
  PLAY_DIAGRAMS,
  renderHalfCourtSVG,
  renderJerseyCrestSVG,
  renderStarterUltimates,
  triggerComicCutin,
  triggerComicPop,
} from './helpers.js';

export function createTacticsView(root, ctx) {
  let rosterData = null;
  let starters = [];
  let bench = [];
  let tactics = {
    offensePlay: 'horns_pnr',
    defenseScheme: 'man_to_man',
    intensity: 3,
    venueId: 'lnsy_j_east',
    plateMode: 'dusk',
  };
  let playModeTab = 'offense';
  let selectedStarterIdx = null;
  let selectedBenchId = null;
  let saving = false;

  function computeProjections() {
    const offPlay = OFFENSIVE_PLAYS[tactics.offensePlay] || OFFENSIVE_PLAYS.horns_pnr;
    const defScheme = DEFENSIVE_SCHEMES[tactics.defenseScheme] || DEFENSIVE_SCHEMES.man_to_man;
    const intObj = INTENSITY_LEVELS.find((x) => x.lvl === Number(tactics.intensity)) || INTENSITY_LEVELS[2];

    const avgOvr = starters.length
      ? starters.reduce((s, p) => s + p.ovr, 0) / starters.length
      : 86;
    const avgSht = starters.length
      ? starters.reduce((s, p) => s + p.ratings.sht, 0) / starters.length
      : 84;
    const avgDef = starters.length
      ? starters.reduce((s, p) => s + p.ratings.def, 0) / starters.length
      : 84;

    // Position fit bonus
    let posMatches = 0;
    starters.forEach((p, idx) => {
      if (p.pos === POSITIONS[idx]) posMatches += 1;
    });
    const chem = Math.min(99, Math.round(78 + posMatches * 4 + (offPlay.assistMod - 1) * 18));
    // A possession per side took ~8.7 live seconds in seeded league games.
    // Only our build-up (~3.5s) scales with our tempo. Assume an average opponent.
    const liveSeconds = MATCH_RULES.quarters * MATCH_RULES.quarterSeconds / MATCH_RULES.clockTimeScale;
    const tempo = possessionTempo(96 * offPlay.paceMod * intObj.paceMod);
    const possessions = liveSeconds / (5.2 + 3.5 / tempo);
    const offenseRating = 106 + (avgOvr - 80) * 0.22 + (avgSht - 80) * 0.25 + (intObj.offMod - 1) * 48;
    const defenseRating = (117 - (avgDef - 80) * 0.48 + (1 - intObj.defMod) * 48)
      / ((defScheme.rimDefMod + defScheme.threeDefMod) / 2);
    const drainPct = Math.round((intObj.drainMod * defScheme.staminaDrain - 1) * 100);

    return {
      projOff: (offenseRating * possessions / 100).toFixed(1),
      projDef: (defenseRating * possessions / 100).toFixed(1),
      possessions: Math.round(possessions),
      chem,
      drainLabel: drainPct >= 0 ? `+${drainPct}%` : `${drainPct}%`,
      offPlay,
      defScheme,
      intObj,
    };
  }

  async function saveLineupToDB(anchorRect = null) {
    try {
      const starterIds = starters.map((p) => p.id);
      const updated = await api.updateLineup(starterIds);
      if (updated?.starters) applyRosterPayload(updated);
      triggerComicPop('首发阵容已保存!!', anchorRect);
    } catch (err) {
      triggerComicPop(`保存失败: ${err.message}`, anchorRect, 'red');
    }
  }

  async function saveTacticsToDB(anchorRect = null, silent = false) {
    saving = true;
    try {
      const updated = await api.updateTactics({
        offensePlay: tactics.offensePlay,
        defenseScheme: tactics.defenseScheme,
        intensity: Number(tactics.intensity),
        venueId: tactics.venueId,
        plateMode: tactics.plateMode,
      });
      if (updated?.tactics) {
        tactics = { ...tactics, ...updated.tactics };
      }
      if (!silent) triggerComicPop('战术体系已同步至 SQLite!!', anchorRect);
    } catch (err) {
      triggerComicPop(`同步失败: ${err.message}`, anchorRect, 'red');
    } finally {
      saving = false;
    }
  }

  function applyRosterPayload(data) {
    rosterData = data;
    starters = (data.starters || []).map(normalizePlayer).slice(0, 5);
    bench = (data.bench || []).map(normalizePlayer);
    const t = data.tactics || {};
    tactics = {
      offensePlay: t.offensePlay || t.offense_play || tactics.offensePlay,
      defenseScheme: t.defenseScheme || t.defense_scheme || tactics.defenseScheme,
      intensity: Number(t.intensity ?? tactics.intensity ?? 3),
      venueId: t.venueId || t.venue_id || tactics.venueId,
      plateMode: t.plateMode || t.plate_mode || tactics.plateMode,
    };
  }

  function render(dropSlotIdx = null) {
    const me = ctx.getOnlineUser?.();
    const proj = computeProjections();
    const activePlayKey = playModeTab === 'offense' ? tactics.offensePlay : tactics.defenseScheme;
    const diagram = PLAY_DIAGRAMS[activePlayKey] || PLAY_DIAGRAMS.horns_pnr;
    const activePlayObj = playModeTab === 'offense' ? proj.offPlay : proj.defScheme;
    const playList = playModeTab === 'offense' ? Object.values(OFFENSIVE_PLAYS) : Object.values(DEFENSIVE_SCHEMES);

    const tokensHTML = POSITIONS.map((posKey, idx) => {
      const p = starters[idx];
      if (!p) return '';
      const coords = diagram.positions[posKey] || { x: 50, y: 50 };
      const isSel = selectedStarterIdx === idx;
      const dropCls = dropSlotIdx === idx ? 'slot-drop' : '';
      const art = cardThumbnail(p.actionArt);
      const portrait = art
        ? `<img src="${escapeHtml(art)}" alt="${escapeHtml(p.nameCn)}" />`
        : `<div style="width:100%;height:100%;padding:6px 4px 20px;background:var(--ink-card);">${renderJerseyCrestSVG(p)}</div>`;
      return `
        <div class="court-token ${isSel ? 'is-active' : ''} ${dropCls}"
             data-starter-idx="${idx}"
             style="left:${coords.x}%;top:${coords.y}%;"
             title="⚡ ${escapeHtml(p.ultName)} · 判定：${escapeHtml(p.ultTrigger)}&#10;点击与其他首发互换位置，或先点下方替补再点此处换人">
          <div class="token-frame">
            ${portrait}
            <span class="token-pos-pill">${posKey}</span>
            <span class="token-ovr-pill">${p.ovr}</span>
            <div class="token-nameplate">#${escapeHtml(p.num)} ${escapeHtml(p.nameCn)}</div>
          </div>
        </div>
      `;
    }).join('');

    const benchHTML = bench
      .map((b) => {
        const isSel = selectedBenchId === b.id;
        return `
          <div class="roster-tile bench-tile ${isSel ? 'is-selected is-star' : ''}" data-bench-id="${escapeHtml(b.id)}" role="button" tabindex="0">
            <span class="bench-rank">${escapeHtml(b.pos)}</span>
            <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding-bottom:24px;background:linear-gradient(150deg, ${b.shards[1]}cc, #0d1430);">
              ${
                b.art
                  ? `<img src="${escapeHtml(cardThumbnail(b.art))}" alt="${escapeHtml(b.nameCn)}" style="height:82px;object-fit:contain;" />`
                  : `<div class="num" style="font-size:40px;line-height:0.85;color:var(--paper);-webkit-text-stroke:5px var(--ink);paint-order:stroke fill;">#${escapeHtml(b.num)}</div>
                     <div style="font:400 11.5px/1 var(--font-display);background:var(--accent);color:var(--ink);padding:2px 6px;margin-top:4px;border:2px solid var(--ink);">${escapeHtml(b.trait)}</div>`
              }
            </div>
            <div class="bench-label">
              <strong>${escapeHtml(b.nameCn)}</strong>
              <span>${b.ovr}</span>
            </div>
          </div>
        `;
      })
      .join('');

    const venues = Object.values(LNSY_VENUES);

    root.innerHTML = `
      <div class="section-header-row">
        <div>
          <h1 class="extruded-wordmark section-heading">TACTICS BOARD // 战术与首发</h1>
          ${me?.clubName ? `<div class="display" style="margin-top:12px;">${escapeHtml(me.clubName)}${me.coachName ? ' · 主帅 ' + escapeHtml(me.coachName) : ''}</div>` : ''}
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <div class="para-tabs">
            <button class="para-tab ${playModeTab === 'offense' ? 'active' : ''}" data-playmode="offense">进攻体系 OFFENSE (4)</button>
            <button class="para-tab ${playModeTab === 'defense' ? 'active' : ''}" data-playmode="defense">防守策略 DEFENSE (5)</button>
          </div>
          <button id="tac-save-all-btn" class="btn-racing" style="font-size:18px;padding:10px 20px 11px 44px;" ${saving ? 'disabled' : ''}>
            保存全部战术至数据库 ✓
          </button>
        </div>
      </div>

      <div class="tactics-grid">
        <!-- Left: Half-Court Whiteboard + Bench Swap Strip -->
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="ink-dock court-board-wrap">
            <div class="dock-head" style="padding:0 0 11px;margin-bottom:13px;">
              <h2 class="dock-title">半场实战战术板 · ${escapeHtml(activePlayObj.nameCn)}</h2>
              <span class="dock-sub">
                ${
                  selectedBenchId
                    ? '已选中替补 → 点击场上任意位置完成换人'
                    : selectedStarterIdx != null
                    ? '已选中首发 → 点击另一位首发互换位置，或点替补换下'
                    : '点击两名首发互换位置，或点击替补换上首发'
                }
              </span>
            </div>

            <div id="court-svg-stage" class="court-svg-stage">
              ${renderHalfCourtSVG(diagram.arrows)}
              ${tokensHTML}
            </div>

            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:13px;">
              <div style="display:flex;gap:14px;font-size:12.5px;color:var(--ink-muted);flex-wrap:wrap;">
                <span><b style="color:#ffd34d;">━━┳</b> 掩护/顺下</span>
                <span><b style="color:#ff7a3c;">━━▶</b> 持球强突</span>
                <span><b style="color:#38bdf8;">╌╌▶</b> 传导分球</span>
                <span><b style="color:#fbf0d9;">╌╌▶</b> 无球空切</span>
              </div>
              <button id="tac-run-play-btn" class="btn-paper">▶ 演练当前战术动画</button>
            </div>
          </div>

          <!-- Bench Strip (Interactive Starter <-> Bench Swapper) -->
          <div class="ink-dock" style="padding:16px 18px;">
            <div class="dock-head" style="padding:0 0 10px;">
              <h2 class="dock-title">替补轮换席 (${bench.length} 人)</h2>
              <span class="dock-sub">CLICK BENCH PLAYER → CLICK STARTER TO SWAP</span>
            </div>
            <div class="bench-grid">${benchHTML}</div>
          </div>

          <section class="ink-dock starter-arsenal">
            <div class="dock-head">
              <h2 class="dock-title">首发王牌大招情报</h2>
              <span class="dock-sub">STARTERS ULTIMATE ARSENAL</span>
            </div>
            ${renderStarterUltimates(starters, true)}
          </section>
        </div>

        <!-- Right: Playbook, Intensity & LNSY Home Court Venue -->
        <div style="display:flex;flex-direction:column;gap:16px;">
          <div class="ink-dock" style="padding:16px 18px;">
            <div class="dock-head" style="padding:0 0 10px;margin-bottom:12px;">
              <h2 class="dock-title">常规时间预测</h2>
              <span class="dock-sub">每队约 ${proj.possessions} 回合</span>
            </div>

            <div class="coach-kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px;">
              <div class="kpi-cell">
                <span>预计得分</span>
                <strong>${proj.projOff}</strong>
              </div>
              <div class="kpi-cell is-green">
                <span>预计失分</span>
                <strong>${proj.projDef}</strong>
              </div>
              <div class="kpi-cell is-blue">
                <span>位置契合</span>
                <strong>${proj.chem}<em>%</em></strong>
              </div>
              <div class="kpi-cell is-red">
                <span>体能负荷</span>
                <strong style="font-size:21px;padding-top:3px;">${proj.drainLabel}</strong>
              </div>
            </div>

            <div style="background:var(--ink-card);border-left:5px solid var(--accent);padding:10px 12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;">
                <strong class="display" style="font-size:19px;color:var(--accent);">${escapeHtml(activePlayObj.nameCn)}</strong>
                <span class="num" style="font-size:12px;color:var(--ink-muted);">${escapeHtml(activePlayObj.nameEn)}</span>
              </div>
              <div style="font-size:13px;color:var(--paper);line-height:1.45;">${escapeHtml(activePlayObj.desc)}</div>
            </div>

            <div class="playbook-list">
              ${playList
                .map(
                  (pb) => `
                  <button class="play-choice ${pb.id === activePlayKey ? 'active' : ''}" data-pbid="${escapeHtml(pb.id)}">
                    <strong>${escapeHtml(pb.nameCn)}</strong>
                    <span>${escapeHtml(pb.nameEn)}</span>
                  </button>`
                )
                .join('')}
            </div>
          </div>

          <!-- 5-Step Intensity Bar -->
          <div class="ink-dock" style="padding:16px 18px;">
            <div class="dock-head" style="padding:0 0 10px;">
              <h2 class="dock-title">五档攻防强度滑块</h2>
              <span class="dock-sub">5-STEP INTENSITY SCALE</span>
            </div>
            <div class="intensity-bar">
              ${INTENSITY_LEVELS.map(
                (it) => `
                <button class="intensity-step ${it.lvl === Number(tactics.intensity) ? 'active' : ''}" data-lvl="${it.lvl}">
                  <div>${escapeHtml(it.nameCn)}</div>
                  <div class="num" style="font-size:10.5px;opacity:0.8;margin-top:2px;">${escapeHtml(it.nameEn)}</div>
                </button>`
              ).join('')}
            </div>
          </div>

          <!-- LNSY Home Court Venue Picker -->
          <div class="ink-dock" style="padding:16px 18px;">
            <div class="dock-head" style="padding:0 0 10px;margin-bottom:10px;">
              <h2 class="dock-title">LNSY 校园默认主场选择</h2>
              <span class="dock-sub">3D CAMPUS VENUE</span>
            </div>
            <div class="venue-picker-grid">
              ${venues
                .map(
                  (v) => `
                  <button class="venue-btn ${v.id === tactics.venueId ? 'active' : ''}" data-venue-id="${escapeHtml(v.id)}">
                    <strong>${escapeHtml(v.nameCn.split(' · ')[0])}</strong>
                    <span>${escapeHtml(v.nameCn.split(' · ')[1] || v.siteKey)}</span>
                  </button>`
                )
                .join('')}
            </div>
            <div style="margin-top:9px;font-size:12.5px;color:var(--ink-muted);">
              ${escapeHtml((LNSY_VENUES[tactics.venueId] || LNSY_VENUES.lnsy_j_east).desc)}
            </div>
          </div>
        </div>
      </div>
    `;

    // Wire mode tabs
    root.querySelectorAll('[data-playmode]').forEach((tab) => {
      tab.addEventListener('click', () => {
        playModeTab = tab.dataset.playmode;
        render();
      });
    });

    // Wire playbook choice
    root.querySelectorAll('[data-pbid]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        if (playModeTab === 'offense') tactics.offensePlay = btn.dataset.pbid;
        else tactics.defenseScheme = btn.dataset.pbid;
        render();
        saveTacticsToDB(ev.currentTarget.getBoundingClientRect(), true);
      });
    });

    // Wire intensity
    root.querySelectorAll('.intensity-step[data-lvl]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        tactics.intensity = Number(btn.dataset.lvl);
        render();
        saveTacticsToDB(ev.currentTarget.getBoundingClientRect(), true);
      });
    });

    // Wire LNSY venue
    root.querySelectorAll('[data-venue-id]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        tactics.venueId = btn.dataset.venueId;
        tactics.plateMode = LNSY_VENUES[tactics.venueId]?.defaultPlate || tactics.plateMode;
        render();
        saveTacticsToDB(ev.currentTarget.getBoundingClientRect());
      });
    });

    // Wire starter token click (reorder starters OR swap with selected bench)
    root.querySelectorAll('[data-starter-idx]').forEach((tok) => {
      tok.addEventListener('click', async () => {
        const idx = Number(tok.dataset.starterIdx);
        const rect = tok.getBoundingClientRect();

        if (selectedBenchId) {
          const bIdx = bench.findIndex((b) => b.id === selectedBenchId);
          if (bIdx >= 0) {
            const incoming = bench[bIdx];
            const outgoing = starters[idx];
            starters[idx] = incoming;
            bench[bIdx] = outgoing;
            selectedBenchId = null;
            selectedStarterIdx = null;
            render(idx);
            await saveLineupToDB(rect);
            return;
          }
        }

        if (selectedStarterIdx == null) {
          selectedStarterIdx = idx;
          render();
          return;
        }
        if (selectedStarterIdx === idx) {
          selectedStarterIdx = null;
          render();
          return;
        }
        const tmp = starters[selectedStarterIdx];
        starters[selectedStarterIdx] = starters[idx];
        starters[idx] = tmp;
        selectedStarterIdx = null;
        render(idx);
        await saveLineupToDB(rect);
      });
    });

    // Wire bench tile click (select bench OR swap with selected starter)
    root.querySelectorAll('[data-bench-id]').forEach((tile) => {
      tile.addEventListener('click', async () => {
        const bid = tile.dataset.benchId;
        const rect = tile.getBoundingClientRect();
        if (selectedStarterIdx != null) {
          const bIdx = bench.findIndex((b) => b.id === bid);
          if (bIdx >= 0) {
            const incoming = bench[bIdx];
            const outgoing = starters[selectedStarterIdx];
            const dropIdx = selectedStarterIdx;
            starters[dropIdx] = incoming;
            bench[bIdx] = outgoing;
            selectedStarterIdx = null;
            selectedBenchId = null;
            render(dropIdx);
            await saveLineupToDB(rect);
            return;
          }
        }
        selectedBenchId = selectedBenchId === bid ? null : bid;
        render();
      });
    });

    root.querySelectorAll('[data-ult-preview]').forEach((btn) => {
      btn.addEventListener('click', () => playUltimateCutinPreview(starters[Number(btn.dataset.ultPreview)]));
    });

    // Wire drill cut-in
    root.querySelector('#tac-run-play-btn')?.addEventListener('click', () => {
      triggerComicCutin({
        mainText: `战术执行 · ${activePlayObj.nameCn}!!`,
        kickerText: `COACH PLAYBOOK // ${activePlayObj.nameEn}`,
      });
    });

    // Wire explicit Save All button
    root.querySelector('#tac-save-all-btn')?.addEventListener('click', async (ev) => {
      const rect = ev.currentTarget.getBoundingClientRect();
      await saveLineupToDB(rect);
      await saveTacticsToDB(rect);
    });
  }

  async function mount() {
    try {
      await ctx.watch(['roster'], (data) => {
        applyRosterPayload(data);
        render();
      });
    } catch (err) {
      root.innerHTML = `<div class="ink-dock comic-status-card"><h2 class="display" style="color:var(--accent);">加载阵容失败</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  return { mount, unmount() {} };
}
