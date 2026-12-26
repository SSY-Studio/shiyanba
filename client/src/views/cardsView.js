// ============================================================================
// COURT BOSS // VIEW 3: Collectible Card Wall & 3D Z-Parallax Inspect (Cobalt)
// ============================================================================

import {
  escapeHtml,
  formatSalary,
  normalizePlayer,
  renderCardFrontHTML,
  renderCardBackHTML,
  triggerComicCutin,
} from './helpers.js';

export function mountInspectModal(modalEl) {
  const stageEl = modalEl.querySelector('#inspect-stage');
  const innerEl = modalEl.querySelector('#inspect-inner');
  const frontEl = modalEl.querySelector('#inspect-front');
  const backEl = modalEl.querySelector('#inspect-back');
  const metaTitle = modalEl.querySelector('#inspect-meta-title');
  const metaBadges = modalEl.querySelector('#inspect-meta-badges');
  const metaDesc = modalEl.querySelector('#inspect-meta-desc');
  const metaTrait = modalEl.querySelector('#inspect-meta-trait');
  const flipBtn = modalEl.querySelector('#inspect-flip-btn');
  const cutinBtn = modalEl.querySelector('#inspect-cutin-btn');
  const closeBtn = modalEl.querySelector('#inspect-close-btn');

  let activePlayer = null;
  let flipped = false;

  const close = () => {
    modalEl.classList.remove('open');
    flipped = false;
    stageEl.classList.remove('is-flipped', 'deal-in');
    innerEl.style.setProperty('--rx', '0deg');
    innerEl.style.setProperty('--ry', '0deg');
  };

  const open = (rawPlayer) => {
    const p = normalizePlayer(rawPlayer);
    activePlayer = p;
    flipped = false;
    stageEl.classList.remove('is-flipped', 'deal-in');
    frontEl.innerHTML = renderCardFrontHTML(p, { includeSheen: true });
    backEl.innerHTML = renderCardBackHTML(p);
    metaTitle.textContent = `#${p.num} ${p.nameCn} (${p.pos})`;
    metaBadges.innerHTML = `
      <span class="num" style="background:var(--accent);color:var(--ink);padding:3px 8px;border:2px solid var(--ink);font-size:13px;">OVR ${p.ovr}</span>
      <span class="num" style="background:var(--ink-row);color:var(--paper);padding:3px 8px;border:2px solid var(--paper);font-size:13px;">POT ${p.potential}</span>
      <span class="num" style="background:var(--ink-row);color:var(--ink-muted);padding:3px 8px;border:2px solid var(--ink-hover);font-size:13px;">${p.age} 岁 · ${formatSalary(p.salary)} / ${p.contractYears}Y</span>
    `;
    metaDesc.textContent = p.bio;
    metaTrait.innerHTML = `
      <strong class="display" style="color:var(--accent);font-size:17px;">★ ${escapeHtml(p.trait)} // ${escapeHtml(p.traitEn)}</strong>
      <div style="margin-top:4px;font-size:13px;color:var(--ink-muted);">${escapeHtml(p.traitDesc)}</div>
    `;
    flipBtn.textContent = '翻面查看 5 维球探雷达 ↻';
    modalEl.classList.add('open');
    requestAnimationFrame(() => stageEl.classList.add('deal-in'));
  };

  stageEl.addEventListener('pointermove', (e) => {
    if (flipped) return;
    const r = stageEl.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    innerEl.style.setProperty('--ry', `${(nx * 22).toFixed(1)}deg`);
    innerEl.style.setProperty('--rx', `${(-ny * 18).toFixed(1)}deg`);
  });

  stageEl.addEventListener('pointerleave', () => {
    if (flipped) return;
    innerEl.style.setProperty('--rx', '0deg');
    innerEl.style.setProperty('--ry', '0deg');
  });

  const toggleFlip = () => {
    flipped = !flipped;
    innerEl.style.setProperty('--rx', '0deg');
    innerEl.style.setProperty('--ry', '0deg');
    stageEl.classList.toggle('is-flipped', flipped);
    flipBtn.textContent = flipped ? '翻回正面闪卡 ↺' : '翻面查看 5 维球探雷达 ↻';
  };

  flipBtn.addEventListener('click', toggleFlip);
  stageEl.addEventListener('click', toggleFlip);
  closeBtn.addEventListener('click', close);
  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) close();
  });

  cutinBtn.addEventListener('click', () => {
    if (!activePlayer) return;
    close();
    triggerComicCutin({
      mainText: `王牌觉醒 · ${activePlayer.trait}!!`,
      kickerText: `${activePlayer.nameEn} #${activePlayer.num} // ${activePlayer.traitEn}`,
      art: activePlayer.art || '/assets/coach-eyecatch.webp',
      side: 'home',
    });
  });

  return { open, close };
}

export function createCardsView(root, ctx) {
  let filter = 'all';
  let starters = [];
  let bench = [];

  function render() {
    const list =
      filter === 'starters'
        ? starters
        : filter === 'bench'
        ? bench
        : [...starters, ...bench];

    root.innerHTML = `
      <div class="section-header-row">
        <div>
          <h1 class="extruded-wordmark section-heading">ROSTER CARDS // 王牌球员卡库</h1>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <div class="para-tabs">
            <button class="para-tab ${filter === 'all' ? 'active' : ''}" data-card-filter="all">全部球员 (${starters.length + bench.length})</button>
            <button class="para-tab ${filter === 'starters' ? 'active' : ''}" data-card-filter="starters">王牌首发 (${starters.length})</button>
            <button class="para-tab ${filter === 'bench' ? 'active' : ''}" data-card-filter="bench">轮换替补 (${bench.length})</button>
          </div>
          <span class="sticker-tag">点击任意卡牌进入 3D 视差检视与 5 维球探雷达 ↻</span>
        </div>
      </div>

      <div id="cards-wall" class="cards-wall">
        ${list
          .map(
            (p) => `
            <div class="card-shell" data-player-id="${escapeHtml(p.id)}" role="button" tabindex="0" aria-label="检视 ${escapeHtml(p.nameCn)} 卡牌">
              ${renderCardFrontHTML(p, { includeSheen: false })}
            </div>`
          )
          .join('')}
      </div>

      <div class="ink-dock" style="margin-top:22px;padding:14px 18px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <strong class="display" style="font-size:19px;color:var(--accent);">卡牌工艺 · MATTE PRINT RESTRAINT</strong>
          <span style="font-size:13.5px;color:var(--ink-muted);">列表墙保持复古哑光孔版卡纸质感（斜切 5:7 轮廓 + 64 射线爆发 + 首发手绘立绘 / 替补赛璐璐球衣纹章）；点击进入 3D 检视模式解锁 Z 轴视差、斜向烫金扫光与 180° 球探雷达。</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <span class="num" style="background:linear-gradient(90deg,#b98118,#fff0b8,#ff9fb4,#86cdfa);color:var(--ink);padding:4px 10px;font-size:12px;border:2px solid var(--ink);">90+ PRISMATIC</span>
          <span class="num" style="background:linear-gradient(90deg,#8a5a12,#ffe7a0,#d29a2c);color:var(--ink);padding:4px 10px;font-size:12px;border:2px solid var(--ink);">80+ GOLD</span>
          <span class="num" style="background:linear-gradient(90deg,#6f7b90,#f2f5fa,#98a3b6);color:var(--ink);padding:4px 10px;font-size:12px;border:2px solid var(--ink);">72+ SILVER</span>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-card-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filter = btn.dataset.cardFilter;
        render();
      });
    });

    root.querySelectorAll('.card-shell').forEach((el) => {
      const open = () => {
        const p = [...starters, ...bench].find((x) => String(x.id) === String(el.dataset.playerId));
        if (p) ctx.inspectPlayer(p);
      };
      el.addEventListener('click', open);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  async function mount() {
    try {
      await ctx.watch(['roster'], (data) => {
        starters = (data.starters || []).map(normalizePlayer);
        bench = (data.bench || []).map(normalizePlayer);
        render();
      });
    } catch (err) {
      root.innerHTML = `<div class="ink-dock comic-status-card"><h2 class="display" style="color:var(--accent);">加载卡库失败</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  return { mount, unmount() {} };
}
