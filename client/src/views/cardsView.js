// ============================================================================
// COURT BOSS // VIEW 3: Collectible Card Wall & 3D Z-Parallax Inspect (Cobalt)
// ============================================================================

import { getUltimateForPlayer } from '@shared/basketball-constants.js';
import {
  escapeHtml,
  formatSalary,
  normalizePlayer,
  renderCardFrontHTML,
  renderCardBackHTML,
} from './helpers.js';
import { playUltimateCutinPreview } from './ultimateOverlay.js';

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

function ultimateBadges(player, inspect = false) {
  const { triggerMode, sideScope } = resolveUltimate(player);
  const scope = sideScope === 'both' ? '攻防双端' : (inspect ? '仅' : '') + (sideScope === 'defense' ? '防守' : '进攻');
  return `<span class="cb-ult-badges"><b>${triggerMode === 'auto_only' ? '仅自动' : '手动+自动'}</b>
    <b class="cb-scope-${escapeHtml(sideScope)}">${scope}</b></span>`;
}

function ensureBadgeStyles() {
  if (document.getElementById('cb-ult-mode-badges-style')) return;
  const style = document.createElement('style');
  style.id = 'cb-ult-mode-badges-style';
  style.textContent = `
    .cb-card-item { min-width: 0; text-align: center; }
    .cb-card-item .card-shell { text-align: left; }
    .cb-inspect-skill { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; }
    .cb-ult-badges {
      display: inline-flex; vertical-align: middle; gap: 2px; padding: 2px;
      background: var(--ink); color: var(--paper); font: 400 13px/1.1 var(--font-display);
    }
    .cb-card-item > .cb-ult-badges {
      margin-top: 9px; border: 2px solid var(--paper); box-shadow: 3px 3px 0 var(--ink);
    }
    .cb-ult-badges b { padding: 3px 6px; font-weight: 400; white-space: nowrap; }
    .cb-scope-offense { background: var(--red); }
    .cb-scope-defense { background: var(--blue); }
    .cb-scope-both { background: var(--accent); color: var(--ink); }
  `;
  document.head.appendChild(style);
}

export function mountInspectModal(modalEl, ctx) {
  ensureBadgeStyles();
  const stageEl = modalEl.querySelector('#inspect-stage');
  const innerEl = modalEl.querySelector('#inspect-inner');
  const frontEl = modalEl.querySelector('#inspect-front');
  const backEl = modalEl.querySelector('#inspect-back');
  const metaTitle = modalEl.querySelector('#inspect-meta-title');
  const metaBadges = modalEl.querySelector('#inspect-meta-badges');
  const metaDesc = modalEl.querySelector('#inspect-meta-desc');
  const metaTrait = modalEl.querySelector('#inspect-meta-trait');
  const metaUlt = modalEl.querySelector('#inspect-meta-ult');
  const modes = modalEl.querySelector('#inspect-modes');
  const model = modalEl.querySelector('#inspect-model');
  const trade = modalEl.querySelector('#inspect-trade-btn');
  let activePlayer;
  let viewer;
  let generation = 0;

  function resetTilt() {
    innerEl.style.setProperty('--rx', '0deg');
    innerEl.style.setProperty('--ry', '0deg');
  }

  function releaseModel() {
    generation++;
    viewer?.dispose();
    viewer = null;
    model.replaceChildren();
  }

  function close() {
    releaseModel();
    activePlayer = null;
    modalEl.classList.remove('open');
    stageEl.classList.remove('deal-in');
  }

  async function selectMode(mode) {
    releaseModel();
    resetTilt();
    stageEl.hidden = mode === 'model';
    model.hidden = !stageEl.hidden;
    stageEl.classList.toggle('is-flipped', mode === 'back');
    for (const btn of modes.children) btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
    if (model.hidden) return;
    const token = generation;
    model.textContent = '正在装配球衣与模型…';
    try {
      const { createPlayerCardViewer } = await import('../campus/playerCardViewer3D.js');
      if (generation !== token) return;
      const instance = await createPlayerCardViewer(model, activePlayer, () => generation === token);
      if (generation === token) viewer = instance;
      else instance?.dispose();
    } catch (err) {
      if (generation === token) model.textContent = `模型加载失败 · ${err.message}`;
    }
  }

  const open = (rawPlayer) => {
    const p = normalizePlayer(rawPlayer);
    activePlayer = p;
    selectMode('front');
    trade.hidden = p.isUserOwned || !p.ownerTeamId;
    frontEl.innerHTML = renderCardFrontHTML(p, { includeSheen: true });
    backEl.innerHTML = renderCardBackHTML(p);
    metaTitle.textContent = `#${p.num} ${p.nameCn} (${p.pos})`;
    metaBadges.innerHTML = `
      <span class="num" style="background:var(--accent);color:var(--ink);padding:3px 8px;border:2px solid var(--ink);font-size:13px;">OVR ${p.ovr}</span>
      <span class="num" style="background:var(--ink-row);color:var(--paper);padding:3px 8px;border:2px solid var(--paper);font-size:13px;">POT ${p.potential}</span>
      <span class="num" style="background:var(--ink-row);color:var(--ink-muted);padding:3px 8px;border:2px solid var(--ink-hover);font-size:13px;">${p.age} 岁 · ${formatSalary(p.salary)} / ${p.contractYears}Y</span>
    `;
    metaDesc.textContent = p.bio;
    metaUlt.innerHTML = `
      <div class="cb-inspect-skill"><span class="display">⚡ ${escapeHtml(p.ultName)}</span>${ultimateBadges(p, true)}</div>
      <div class="num">${escapeHtml(p.ultEn)}</div>
      <div class="inspect-trigger">判定条件：${escapeHtml(p.ultTrigger)}</div>
      ${escapeHtml(p.ultDesc)}
    `;
    metaTrait.innerHTML = `
      <strong class="display" style="color:var(--accent);font-size:17px;">★ 被动特性 · ${escapeHtml(p.trait)}</strong>
      <div style="margin-top:4px;font-size:13px;color:var(--ink-muted);">${escapeHtml(p.traitDesc)}</div>
    `;
    modalEl.classList.add('open');
    modalEl.scrollTop = 0;
    requestAnimationFrame(() => stageEl.classList.add('deal-in'));
  };

  stageEl.addEventListener('pointermove', (e) => {
    if (stageEl.classList.contains('is-flipped') || e.pointerType === 'touch') return;
    const r = stageEl.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    innerEl.style.setProperty('--ry', `${(nx * 22).toFixed(1)}deg`);
    innerEl.style.setProperty('--rx', `${(-ny * 18).toFixed(1)}deg`);
  });

  stageEl.addEventListener('pointerleave', resetTilt);
  stageEl.onclick = () => selectMode(stageEl.classList.contains('is-flipped') ? 'front' : 'back');
  modes.onclick = (event) => {
    const mode = event.target.closest('button')?.dataset.mode;
    if (mode) selectMode(mode);
  };
  trade.onclick = () => {
    const target = { teamId: activePlayer.ownerTeamId, playerId: activePlayer.id };
    close();
    ctx.navigate('trade', target);
  };
  modalEl.querySelector('#inspect-close-btn').onclick = close;
  modalEl.onclick = (event) => { if (event.target === modalEl) close(); };
  modalEl.querySelector('#inspect-cutin-btn').onclick = () => playUltimateCutinPreview(activePlayer);

  return { open, close };
}

export function createCardsView(root, ctx) {
  ensureBadgeStyles();
  let filter;
  let groups;
  function render() {
    root.innerHTML = `
      <div class="section-header-row cards-header">
        <h1 class="extruded-wordmark section-heading">王牌卡库 // PLAYER CARDS</h1>
        <div class="para-tabs">${Object.entries(groups).map(([key, [label, list]]) =>
          `<button class="para-tab ${filter === key ? 'active' : ''}" data-card-filter="${key}"
            aria-pressed="${filter === key}">${label} (${list.length})</button>`).join('')}</div>
      </div>
      <div id="cards-wall" class="cards-wall">${groups[filter][1].map((p, index) =>
        `<div class="cb-card-item">
          <div class="card-shell" data-index="${index}" data-player-id="${escapeHtml(p.id)}" role="button"
            tabindex="0" aria-label="检视 ${escapeHtml(p.nameCn)}">${renderCardFrontHTML(p)}</div>
          ${ultimateBadges(p)}
        </div>`).join('')}</div>`;
  }

  root.onclick = (event) => {
    const tab = event.target.closest('[data-card-filter]');
    if (tab) {
      filter = tab.dataset.cardFilter;
      render();
      root.querySelector(`[data-card-filter="${filter}"]`).focus({ preventScroll: true });
    }
    const card = event.target.closest('.card-shell');
    if (card) ctx.inspectPlayer(groups[filter][1][card.dataset.index]);
  };
  root.onkeydown = (event) => {
    if (event.target.matches('.card-shell') && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.target.click();
    }
  };

  function mount() {
    filter = 'all';
    return ctx.watch(['catalog', 'roster'], ({ players }, roster) => {
      const catalog = new Map(players.map((p) => [p.id, p]));
      const own = ['starters', 'bench'].flatMap((key) => roster[key].map((player) =>
        normalizePlayer({ ...catalog.get(player.id), ...player,
          isStarter: key === 'starters', isUserOwned: true, team: roster.team })));
      const rosterById = new Map(own.map((p) => [p.id, p]));
      const all = players.map((p) => rosterById.get(p.id) || normalizePlayer(p));
      groups = {
        all: ['全部 24 人图鉴', all],
        own: ['我的生涯阵容', own],
        class: ['2401班', all.filter((p) => p.cardGroup === '2401班')],
        others: ['其他球星', all.filter((p) => p.cardGroup !== '2401班')],
      };
      render();
    }).catch((err) => {
      root.innerHTML = `<div class="ink-dock comic-status-card">加载卡库失败 · ${escapeHtml(err.message)}</div>`;
    });
  }

  return { mount };
}
