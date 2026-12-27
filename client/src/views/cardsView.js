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

function ultimateBadges(player) {
  const { triggerMode, sideScope } = resolveUltimate(player);
  const scope = sideScope === 'both' ? '攻防双端' : sideScope === 'defense' ? '仅防守' : '仅进攻';
  return `<span class="cb-ult-badges"><b>${triggerMode === 'auto_only' ? '仅自动' : '手动+自动'}</b>
    <b class="cb-scope-${escapeHtml(sideScope)}">${scope}</b></span>`;
}

function createInspector(host, ctx, { modal = false } = {}) {
  host.replaceChildren(document.querySelector('#player-inspector').content.cloneNode(true));
  const stageEl = host.querySelector('.card-3d-stage');
  const innerEl = host.querySelector('.card-3d-inner');
  const frontEl = host.querySelector('.card-3d-face.front');
  const backEl = host.querySelector('.card-3d-face.back');
  const metaTitle = host.querySelector('.inspect-meta-title');
  const metaBadges = host.querySelector('.inspect-meta-badges');
  const metaDesc = host.querySelector('.inspect-meta-desc');
  const metaTrait = host.querySelector('.inspect-meta-trait');
  const metaUlt = host.querySelector('.inspect-meta-ult');
  const modes = host.querySelector('.inspect-modes');
  const model = host.querySelector('.inspect-model');
  const trade = host.querySelector('.inspect-trade-btn');
  const closeButton = host.querySelector('.inspect-close-btn');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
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
    if (modal) host.classList.remove('open');
    frontEl.replaceChildren();
    backEl.replaceChildren();
    stageEl.classList.remove('deal-in');
  }

  async function selectMode(mode) {
    releaseModel();
    resetTilt();
    stageEl.classList.remove('deal-in');
    stageEl.hidden = mode === 'model';
    stageEl.setAttribute('aria-pressed', String(mode === 'back'));
    frontEl.setAttribute('aria-hidden', String(mode !== 'front'));
    backEl.setAttribute('aria-hidden', String(mode !== 'back'));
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
    // The wall image is usually already decoded. Swap only once the full art is ready.
    const portrait = frontEl.querySelector('.card-layer-art img');
    if (portrait && portrait.getAttribute('src') !== p.art) {
      const full = new Image();
      full.src = p.art;
      full.decode().then(() => {
        if (portrait.isConnected) portrait.src = full.src;
      }).catch(() => {});
    }
    backEl.innerHTML = renderCardBackHTML(p);
    metaTitle.textContent = `#${p.num} ${p.nameCn} (${p.pos})`;
    metaBadges.innerHTML = `
      <span class="num">OVR ${p.ovr}</span>
      <span class="num">POT ${p.potential}</span>
      <span class="num">${p.age} 岁 · ${formatSalary(p.salary)} / ${p.contractYears}Y</span>
    `;
    metaDesc.textContent = p.bio;
    metaUlt.innerHTML = `
      <div class="cb-inspect-skill"><span class="display">⚡ ${escapeHtml(p.ultName)}</span>${ultimateBadges(p)}</div>
      <div class="num">${escapeHtml(p.ultEn)}</div>
      <div class="inspect-trigger">判定条件：${escapeHtml(p.ultTrigger)}</div>
      ${escapeHtml(p.ultDesc)}
    `;
    metaTrait.innerHTML = `
      <strong class="display">★ 被动特性 · ${escapeHtml(p.trait)}</strong>
      <div>${escapeHtml(p.traitDesc)}</div>
    `;
    if (modal) host.classList.add('open');
    host.scrollTop = 0;
    stageEl.classList.add('deal-in');
  };

  innerEl.addEventListener('animationend', (event) => {
    if (event.target === innerEl) stageEl.classList.remove('deal-in');
  });

  stageEl.addEventListener('pointermove', (e) => {
    if (reduced.matches || stageEl.classList.contains('is-flipped') || e.pointerType === 'touch') return;
    const r = stageEl.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    innerEl.style.setProperty('--ry', `${(nx * 22).toFixed(1)}deg`);
    innerEl.style.setProperty('--rx', `${(-ny * 18).toFixed(1)}deg`);
  });

  stageEl.addEventListener('pointerleave', resetTilt);
  stageEl.onclick = () => selectMode(stageEl.classList.contains('is-flipped') ? 'front' : 'back');
  stageEl.onkeydown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      stageEl.click();
    }
  };
  modes.onclick = (event) => {
    const mode = event.target.closest('button')?.dataset.mode;
    if (mode) selectMode(mode);
  };
  trade.onclick = () => {
    const target = { teamId: activePlayer.ownerTeamId, playerId: activePlayer.id };
    close();
    ctx.navigate('trade', target);
  };
  if (modal) {
    closeButton.onclick = close;
    host.onclick = (event) => { if (event.target === host) close(); };
  } else {
    closeButton.hidden = true;
  }
  host.querySelector('.inspect-cutin-btn').onclick = () => playUltimateCutinPreview(activePlayer);

  return { open, close };
}

export function mountInspectModal(modalEl, ctx) {
  return createInspector(modalEl, ctx, { modal: true });
}

export function createCardsView(root, ctx) {
  let filter;
  let groups;
  let selectedId;
  let inspector;
  let wall;
  let detail;

  function selectPlayer(player) {
    selectedId = player.id;
    const current = wall.querySelector('[aria-pressed="true"]');
    current?.setAttribute('aria-pressed', 'false');
    const card = wall.querySelector(`[data-player-id="${CSS.escape(selectedId)}"]`);
    card.setAttribute('aria-pressed', 'true');
    inspector.open(player);
  }

  function renderGroup() {
    const list = groups[filter][1];
    for (const tab of root.querySelectorAll('[data-card-filter]')) {
      const active = filter === tab.dataset.cardFilter;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', String(active));
    }
    wall.innerHTML = list.map((p, index) => `
      <button class="card-shell" data-index="${index}" data-player-id="${escapeHtml(p.id)}"
        aria-pressed="false" aria-label="检视 ${escapeHtml(p.nameCn)}">${renderCardFrontHTML(p, { lazy: index >= 5 })}</button>`).join('');
    wall.scrollTop = 0;
    const player = list.find(p => p.id === selectedId) || list[0];
    if (!player) {
      inspector.close();
      detail.hidden = true;
      wall.innerHTML = '<p class="sticker-tag">当前分组暂无球员</p>';
      return;
    }
    detail.hidden = false;
    selectPlayer(player);
    const selected = wall.querySelector('[aria-pressed="true"]');
    if (selected.offsetTop + selected.offsetHeight > wall.clientHeight) {
      wall.scrollTop = selected.offsetTop - 10;
    }
  }

  function render({ players }, roster) {
    const catalog = new Map(players.map((p) => [p.id, p]));
    const own = ['starters', 'bench'].flatMap((key) => roster[key].map((player) =>
      normalizePlayer({ ...catalog.get(player.id), ...player,
        isStarter: key === 'starters', isUserOwned: true, team: roster.team })));
    const rosterById = new Map(own.map((p) => [p.id, p]));
    const all = players.map((p) => rosterById.get(p.id) || normalizePlayer(p));
    groups = {
      all: ['全部', all],
      own: ['我的阵容', own],
      class: ['2401班', all.filter((p) => p.cardGroup === '2401班')],
      others: ['其他球星', all.filter((p) => p.cardGroup !== '2401班')],
    };
    inspector?.close();
    root.innerHTML = `
      <div class="cards-layout">
        <aside class="cards-detail" aria-label="球员详情"></aside>
        <section class="cards-picker" aria-label="选择球员">
          <div class="cards-header para-tabs" role="group" aria-label="球员分组">
            ${Object.entries(groups).map(([key, [label, list]]) => `
              <button class="para-tab" data-card-filter="${key}">${label} <span class="num">${list.length}</span></button>`).join('')}
          </div>
          <div id="cards-wall" class="cards-wall"></div>
        </section>
      </div>`;
    detail = root.querySelector('.cards-detail');
    inspector = createInspector(detail, ctx);
    wall = root.querySelector('.cards-wall');
    renderGroup();
  }

  root.onclick = (event) => {
    const tab = event.target.closest('[data-card-filter]');
    if (tab && filter !== tab.dataset.cardFilter) {
      filter = tab.dataset.cardFilter;
      renderGroup();
    }
    const card = event.target.closest('.cards-wall .card-shell');
    if (!card) return;
    if (selectedId !== card.dataset.playerId) selectPlayer(groups[filter][1][card.dataset.index]);
    if (matchMedia('(max-width: 760px)').matches) {
      detail.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      detail.scrollIntoView({ block: 'start' });
    }
  };

  function mount(playerId) {
    filter = 'all';
    selectedId = playerId ?? selectedId;
    return ctx.watch(['catalog', 'roster'], render).catch((err) => {
      root.innerHTML = `<div class="ink-dock comic-status-card">加载卡库失败 · ${escapeHtml(err.message)}</div>`;
    });
  }

  function unmount() {
    inspector?.close();
    inspector = null;
    root.replaceChildren();
    wall = detail = null;
  }

  return { mount, unmount };
}
