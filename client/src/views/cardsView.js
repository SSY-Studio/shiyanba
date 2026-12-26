// ============================================================================
// COURT BOSS // VIEW 3: Collectible Card Wall & 3D Z-Parallax Inspect (Cobalt)
// ============================================================================

import {
  escapeHtml,
  formatSalary,
  normalizePlayer,
  renderCardFrontHTML,
  renderCardBackHTML,
  renderUltimateKind,
} from './helpers.js';
import { playUltimateCutinPreview } from './ultimateOverlay.js';

export function mountInspectModal(modalEl, ctx) {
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
      <div>${renderUltimateKind(p.ultKind)} <span class="display">⚡ ${escapeHtml(p.ultName)}</span></div>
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
        `<div class="card-shell" data-index="${index}" data-player-id="${escapeHtml(p.id)}" role="button"
          tabindex="0" aria-label="检视 ${escapeHtml(p.nameCn)}">${renderCardFrontHTML(p)}</div>`).join('')}</div>`;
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
