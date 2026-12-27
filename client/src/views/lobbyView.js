// ============================================================================
// COURT BOSS // VIEW 1: Command Lobby — 5-Layer 2.5D Cutout Parallax (Crimson)
// ============================================================================

import { api } from '../api/client.js';
import { cardThumbnail, escapeHtml, normalizeTeam, triggerComicCutin, triggerComicPop } from './coreHelpers.js';

export function mountParallaxStage({ wordmarkEl, heroEl, propEl, heroTilt = -2.4 }) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let targetX = 0;
  let targetY = 0;
  let curX = 0;
  let curY = 0;

  const onMove = (e) => {
    targetX = e.clientX / window.innerWidth - 0.5;
    targetY = e.clientY / window.innerHeight - 0.5;
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  let rafId = 0;
  const tick = (t) => {
    curX += (targetX - curX) * 0.08;
    curY += (targetY - curY) * 0.08;

    const bob = reduced ? 0 : 5 * Math.sin(t / 1100);

    if (wordmarkEl) {
      const wx = reduced ? 0 : 10 * curX;
      const wy = reduced ? 0 : 6 * curY;
      wordmarkEl.style.transform = `translate3d(${wx.toFixed(2)}px, ${wy.toFixed(2)}px, 0)`;
    }
    if (heroEl) {
      const hx = reduced ? 0 : -26 * curX;
      const hy = reduced ? 0 : -16 * curY + bob;
      heroEl.style.transform = `translate3d(${hx.toFixed(2)}px, ${hy.toFixed(2)}px, 0) rotate(${heroTilt}deg)`;
    }
    if (propEl) {
      const px = reduced ? 0 : -46 * curX;
      const py = reduced ? 0 : -30 * curY + 1.6 * bob;
      const spin = reduced ? 0 : (t / 40) % 360;
      propEl.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) rotate(${spin.toFixed(1)}deg)`;
    }
    if (!reduced) rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', onMove);
  };
}

export function warmLobbyCards() {
  if (navigator.connection?.saveData) return;
  import('@shared/basketball-constants.js').then(({ SHIYAN_24 }) => {
    for (const player of SHIYAN_24.slice(0, 6)) {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = cardThumbnail(player.art);
    }
  }).catch(() => {});
}

async function mountCardReel(reel, ctx) {
  const track = reel.querySelector('.reel-track');
  const toggle = reel.querySelector('[data-reel="pause"]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;

  function syncToggle() {
    toggle.textContent = paused ? '▶' : 'Ⅱ';
    toggle.setAttribute('aria-label', paused ? '播放球员卡' : '暂停球员卡');
  }

  function step(direction) {
    const first = track.firstElementChild;
    const next = first?.nextElementSibling;
    const end = track.scrollWidth - track.clientWidth;
    if (!next || end <= 1) return;
    const stride = next.offsetLeft - first.offsetLeft;
    const wrap = direction > 0 ? track.scrollLeft >= end - 1 : track.scrollLeft <= 1;
    const left = wrap ? (direction > 0 ? 0 : end) : track.scrollLeft + direction * stride;
    track.scrollTo({ left, behavior: reduced.matches || wrap ? 'instant' : 'smooth' });
  }

  const [{ players }, { renderCardFrontHTML }] = await Promise.all([
    api.getCatalog24(), import('./helpers.js'),
  ]);
  if (!reel.isConnected) return;
  if (!players.length) throw new Error('暂无球员卡');
  const visible = Number(getComputedStyle(reel).getPropertyValue('--reel-count')) || 6;
  track.innerHTML = players.map((player, index) => `
    <button class="card-shell" data-player-id="${escapeHtml(player.id)}"
      aria-label="在卡库查看 ${escapeHtml(player.nameCn)}">${index < visible ? renderCardFrontHTML(player) : ''}</button>`).join('');
  // Fixed-size shells preserve scroll snapping and keyboard navigation.
  const upcoming = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      upcoming.unobserve(target);
      const player = players.find(p => p.id === target.dataset.playerId);
      target.innerHTML = renderCardFrontHTML(player);
    }
  }, { root: track, rootMargin: '0px 25%' });
  for (const shell of track.querySelectorAll('.card-shell:empty')) upcoming.observe(shell);
  reel.querySelector('.reel-controls').hidden = false;
  syncToggle();
  reel.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.playerId) ctx.navigate('cards', button.dataset.playerId);
    if (button.dataset.reel === 'prev') step(-1);
    if (button.dataset.reel === 'next') step(1);
    if (button === toggle) {
      paused = !paused;
      syncToggle();
    }
  };

  function syncMotion() {
    paused = reduced.matches;
    syncToggle();
  }
  reduced.addEventListener('change', syncMotion);
  const timer = setInterval(() => {
    if (paused || document.hidden || track.matches(':hover, :focus-within')) return;
    step(1);
  }, 3200);
  return () => {
    clearInterval(timer);
    upcoming.disconnect();
    reduced.removeEventListener('change', syncMotion);
  };
}

export function createLobbyView(root, ctx) {
  let stopParallax = null;
  let stopReel = null;
  let advancing = false;

  function render(state) {
    unmount();

    const userTeamId = state.userTeamId || 'crimson_flame';
    const rawTeams = state.teams || [];
    const teamsMap = new Map(rawTeams.map((t) => [t.id, normalizeTeam(t)]));
    const standingsRaw = state.standings && state.standings.length ? state.standings : rawTeams;
    const standings = standingsRaw.map((row, idx) => {
      const base = teamsMap.get(row.id || row.teamId) || normalizeTeam(row);
      return {
        ...base,
        rank: row.rank ?? idx + 1,
        wins: Number(row.wins ?? base.wins ?? 0),
        losses: Number(row.losses ?? base.losses ?? 0),
        streak: row.streak || base.streak || 'W1',
        ours: (row.id || row.teamId) === userTeamId,
      };
    });

    const ourTeam = standings.find((t) => t.ours) || normalizeTeam(teamsMap.get(userTeamId)) || {
      id: userTeamId,
      nameCn: '赤焰飓风',
      nameEn: 'CRIMSON FLAME',
      wins: 38,
      losses: 10,
      rank: 1,
      streak: 'W7',
      offRtg: 118.4,
      defRtg: 104.2,
      chemistry: 94,
      morale: 96,
    };

    const onlineUser = ctx.getOnlineUser?.();
    const clubName = onlineUser?.clubName || onlineUser?.club_name || ourTeam.nameCn;
    const coachName = onlineUser?.coachName || onlineUser?.coach_name || ourTeam.coachName || '林战';
    const nextGame = state.nextGame || state.next_game || null;
    const oppId =
      nextGame?.opponent?.id ||
      nextGame?.opponentId ||
      (nextGame?.homeTeamId === userTeamId ? nextGame?.awayTeamId : nextGame?.homeTeamId) ||
      standings.find((t) => !t.ours)?.id ||
      'ryonan_knights';
    const oppTeam =
      standings.find((t) => t.id === oppId) ||
      teamsMap.get(oppId) ||
      normalizeTeam(nextGame?.opponent || nextGame?.awayTeam) || {
        id: oppId,
        nameCn: '陵南铁骑',
        nameEn: 'RYONAN KNIGHTS',
        wins: 35,
        losses: 13,
        rank: 2,
      };

    const seasonNum = state.season ?? 4;
    const dayNum = state.day ?? 1;
    const newsList = Array.isArray(state.news) ? state.news : [];
    const ourRank = ourTeam.rank || 1;
    const streakLabel = String(ourTeam.streak || 'W1').startsWith('W')
      ? `🔥 ${String(ourTeam.streak).slice(1)} 连胜火热势头中!!`
      : `⚡ 重整旗鼓 · 冲击榜首!!`;

    root.innerHTML = `
      <nav class="mode-chooser" aria-label="选择模式">
        <button data-mode="career"><span>生涯模式 <b>CAREER</b></span><small>单人 AI 经营 · 交易补强 · 支持 1×/2×/4× 倍速</small></button>
        <button data-mode="classic"><span>联机对战 <b>ONLINE</b></span><small>邀请码注册 · 真人联机 PvP · 离线 AI 友谊赛 · 积分排行榜</small></button>
      </nav>
      <div class="lobby-stage">
        <div class="lobby-showcase">
          <div class="lobby-poster-zone">
            <div id="lobby-layer-wordmark" class="stage-layer-wordmark">
              <h1 class="extruded-wordmark hero-wordmark-en">COURT<br />BOSS</h1>
              <div class="hero-wordmark-cn">${escapeHtml(clubName)} · 主教练 ${escapeHtml(coachName)}</div>
            </div>
            <div class="lobby-issue-stamp">
              S${escapeHtml(seasonNum)} · DAY ${escapeHtml(dayNum)}
              <b>#${ourRank}</b>
              LEAGUE RANK
            </div>
            <div id="lobby-layer-hero" class="stage-layer-hero">
              <img src="/assets/coach-full.webp" fetchpriority="high" alt="${escapeHtml(clubName)}主教练 ${escapeHtml(coachName)}" />
            </div>
            <div id="lobby-layer-prop" class="stage-layer-prop">
              <img src="/assets/prop-ball.webp" alt="" />
            </div>
            <div class="stage-callout-sticker">
              <span class="sticker-tag">${escapeHtml(streakLabel)}</span>
            </div>
          </div>

          <section class="card-reel ink-dock" aria-label="王牌球员轮播">
            <div class="dock-head">
              <h2 class="dock-title">王牌球员</h2>
              <div class="reel-controls" hidden>
                <button data-reel="prev" aria-label="上一张球员卡">‹</button>
                <button data-reel="pause" aria-label="暂停球员卡">Ⅱ</button>
                <button data-reel="next" aria-label="下一张球员卡">›</button>
              </div>
            </div>
            <div class="reel-track">正在加载球员卡…</div>
          </section>
        </div>

        <!-- Layer 4: Static Anchored Foreground Docks -->
        <div class="lobby-dock-stack">
          <!-- Next Matchup Dock -->
          <div class="ink-dock">
            <div class="dock-head">
              <h2 class="dock-title">下一场校园焦点战</h2>
              <span class="dock-sub">SEASON ${escapeHtml(seasonNum)} · DAY ${escapeHtml(dayNum)} TIP-OFF</span>
            </div>

            <div class="matchup-banner">
              <div class="team-pill home">
                <span class="team-tag">HOME · 主场</span>
                <strong>${escapeHtml(clubName)}</strong>
                <span class="team-rec">主帅 ${escapeHtml(coachName)} · ${ourTeam.wins}W-${ourTeam.losses}L · #${ourRank}</span>
              </div>
              <div class="vs-diamond">VS</div>
              <div class="team-pill away">
                <span class="team-tag">AWAY · 对手</span>
                <strong>${escapeHtml(oppTeam.nameCn)}</strong>
                <span class="team-rec">${oppTeam.wins}W - ${oppTeam.losses}L · #${oppTeam.rank || 2}</span>
              </div>
            </div>

            <div class="coach-kpi-grid">
              <div class="kpi-cell">
                <span>进攻效率 OFF</span>
                <strong>${Number(ourTeam.offRtg || 116.5).toFixed(1)}<em>RTG</em></strong>
              </div>
              <div class="kpi-cell is-green">
                <span>球队默契 CHEM</span>
                <strong>${Math.round(ourTeam.chemistry || 94)}<em>%</em></strong>
              </div>
              <div class="kpi-cell is-blue">
                <span>更衣室士气</span>
                <strong>${Math.round(ourTeam.morale || 92)}<em>MOR</em></strong>
              </div>
            </div>

            <div class="lobby-cta-row">
              <button id="lobby-prematch-btn" class="btn-racing">进入赛前对决 →</button>
              <div class="lobby-sub-actions">
                <button id="lobby-advance-btn" class="btn-paper" ${advancing ? 'disabled' : ''}>
                  ${advancing ? '⏳ 模拟联盟赛果...' : '⏭ 推进一天 (ADVANCE)'}
                </button>
                <button id="lobby-tactics-btn" class="btn-ink-outline">📋 赛前战术与首发</button>
              </div>
            </div>
          </div>

          <!-- League Standings Dock (Full-Row Paper Inversion for Our Team) -->
          <div class="ink-dock">
            <div class="dock-head">
              <h2 class="dock-title">全国校园联赛积分榜</h2>
              <span class="dock-sub">LEAGUE STANDINGS</span>
            </div>
            <div class="dock-rows">
              ${standings
                .slice(0, 8)
                .map(
                  (s) => `
                <div class="dock-row standings-row ${s.ours ? 'inverted' : s.rank <= 2 ? 'is-red' : ''}">
                  <span class="rank-num">#${s.rank}</span>
                  <div>
                    <strong class="display">${escapeHtml(s.ours ? clubName : s.nameCn)}</strong>
                    <span class="num team-subtitle">${s.ours ? `主帅 ${escapeHtml(coachName)}` : escapeHtml(s.nameEn)}</span>
                  </div>
                  <span class="num" style="text-align:right;">${s.wins}W-${s.losses}L</span>
                  <span class="streak-badge">${escapeHtml(s.streak)}</span>
                </div>`
                )
                .join('')}
            </div>
          </div>

          <!-- Locker Room News Ticker -->
          <div class="ink-dock">
            <div class="dock-head">
              <h2 class="dock-title">更衣室与联盟快报</h2>
              <span class="dock-sub">LOCKER ROOM WIRE</span>
            </div>
            <div class="news-ticker-list">
              ${
                newsList.length
                  ? newsList
                      .slice(0, 6)
                      .map((n) => {
                        const type = n.type || n.category || 'match';
                        const title = n.headline || n.title || n.text || '';
                        const body = n.body || n.detail || (n.headline && n.text ? n.text : '');
                        const dayTag = n.day != null ? `DAY ${n.day}` : 'NEWS';
                        return `
                          <div class="news-ticker-item type-${escapeHtml(type)}">
                            <div class="news-ticker-meta">${escapeHtml(dayTag)} · ${escapeHtml(String(type).toUpperCase())}</div>
                            <strong style="color:var(--paper);">${escapeHtml(title)}</strong>
                            ${body ? `<div style="color:var(--ink-muted);margin-top:2px;">${escapeHtml(body)}</div>` : ''}
                          </div>`;
                      })
                      .join('')
                  : `<div class="news-ticker-item"><strong style="color:var(--accent);">赛季揭幕！</strong> 主教练 ${escapeHtml(coachName)} 率 ${escapeHtml(clubName)} 入驻 LNSY 校园球场，冲击冠军宝座。</div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    const reel = root.querySelector('.card-reel');
    mountCardReel(reel, ctx).then((stop) => {
      if (stop) stopReel = stop;
    }).catch(() => {
      reel.querySelector('.reel-track').textContent = '球员卡暂时无法加载';
    });

    stopParallax = mountParallaxStage({
      wordmarkEl: root.querySelector('#lobby-layer-wordmark'),
      heroEl: root.querySelector('#lobby-layer-hero'),
      propEl: root.querySelector('#lobby-layer-prop'),
      heroTilt: -2.4,
    });

    root.querySelector('[data-mode="career"]').onclick = () => ctx.openPrematch(oppTeam.id);
    const online = root.querySelector('[data-mode="classic"]');
    ctx.warmOnIntent(online, 'classic');
    online.onclick = () => ctx.navigate('online');
    ctx.warmOnIntent(root.querySelector('#lobby-prematch-btn'), 'prematch');
    root.querySelector('#lobby-prematch-btn')?.addEventListener('click', () => {
      ctx.openPrematch(oppTeam.id);
    });

    root.querySelector('#lobby-tactics-btn')?.addEventListener('click', () => {
      ctx.navigate('tactics');
    });

    root.querySelector('#lobby-advance-btn')?.addEventListener('click', async (ev) => {
      if (advancing) return;
      const current = ctx.isCurrent();
      advancing = true;
      const rect = ev.currentTarget.getBoundingClientRect();
      render(state);
      try {
        const updated = await api.advanceDay();
        advancing = false;
        ctx.setLeagueState(updated);
        triggerComicPop(`DAY ${updated.day ?? dayNum + 1} 推进完成!!`, rect);
        if (current()) render(updated);
      } catch (err) {
        advancing = false;
        triggerComicPop(`推进失败: ${err.message}`, rect, 'red');
        if (current()) render(state);
      }
    });
  }

  async function mount() {
    try {
      api.getCatalog24().catch(() => {});
      import('./helpers.js').catch(() => {});
      await ctx.watch(['league'], render);
    } catch (err) {
      root.innerHTML = `
        <div class="ink-dock comic-status-card">
          <h2 class="display" style="font-size:32px;color:var(--accent);margin:0 0 10px;">无法连接赛场服务器</h2>
          <p style="color:var(--ink-muted);margin:0 0 16px;">${escapeHtml(err.message)}</p>
          <button id="lobby-retry-btn" class="btn-racing">重试加载赛季数据 ↻</button>
        </div>
      `;
      root.querySelector('#lobby-retry-btn')?.addEventListener('click', () => mount());
    }
  }

  function unmount() {
    stopParallax?.();
    stopParallax = null;
    stopReel?.();
    stopReel = null;
    root.replaceChildren();
  }

  return { mount, unmount, render, triggerCutin: triggerComicCutin };
}
