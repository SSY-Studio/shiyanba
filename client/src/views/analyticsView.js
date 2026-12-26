// ============================================================================
// COURT BOSS // VIEW 5: Broadcast Analytics Sub-Mode (Indigo — Real DB Reports)
// ============================================================================

import { COURT_SIM } from '@shared/basketball-constants.js';
import { api } from '../api/client.js';
import { escapeHtml, ratingTierClass } from './helpers.js';

function mapShotToHalfCourtPct(s) {
  // Support both canonical 3D sim coords (courtX in [-14, 14], courtZ in [-7.5, 7.5])
  // and pre-normalized 0..100 coords (x, y)
  if (s.courtX != null && s.courtZ != null) {
    const absX = Math.abs(Number(s.courtX));
    const distFromBaseline = Math.max(0.4, COURT_SIM.halfLength - absX); // 0..14m
    const yPct = Math.max(5, Math.min(94, (distFromBaseline / COURT_SIM.halfLength) * 92 + 4));
    const xPct = Math.max(5, Math.min(95, ((Number(s.courtZ) + COURT_SIM.halfWidth) / COURT_SIM.width) * 90 + 5));
    return { x: xPct, y: yPct };
  }
  return {
    x: Number(s.x ?? 50),
    y: Number(s.y ?? 35),
  };
}

export function createAnalyticsView(root) {
  let history = [];
  let selectedMatchId = null;
  let report = null;
  let activeTab = 'compare';
  let shotFilter = 'all';
  let sortKey = 'rtg';
  let sortDir = -1;

  function renderTugOfWar(rep) {
    const tugStats = rep.tugStats || rep.tug_stats || [];
    if (!tugStats.length) {
      return '<div style="color:var(--ink-muted);">暂无对比统计数据</div>';
    }
    return `
      <h3 class="bc-section-title">全场技术统计对抗 // TEAM COMPARISON</h3>
      <div class="tug-list">
        ${tugStats
          .map((s) => {
            const a = Number(s.a ?? s.home ?? 0);
            const b = Number(s.b ?? s.away ?? 0);
            const fmt = s.fmt || s.unit || '';
            const total = a + b || 1;
            const pctA = ((a / total) * 100).toFixed(1);
            const pctB = (100 - Number(pctA)).toFixed(1);
            const leadA = a > b ? 'lead-a' : '';
            const leadB = b > a ? 'lead-b' : '';
            return `
              <div class="tug-row">
                <div class="tug-meta">
                  <span class="tug-val ${leadA}">${a}${escapeHtml(fmt)}</span>
                  <span class="tug-label">${escapeHtml(s.label || s.name)}</span>
                  <span class="tug-val ${leadB}">${b}${escapeHtml(fmt)}</span>
                </div>
                <div class="tug-bar">
                  <div class="tug-fill-a" style="width:${pctA}%"></div>
                  <div class="tug-fill-b" style="width:${pctB}%"></div>
                </div>
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  function renderShotChart(rep) {
    const allShots = rep.shots || [];
    const boxScore = rep.boxScore || rep.box_score || [];
    const playerOptions = [
      { id: 'all', label: '全场 ALL' },
      ...boxScore
        .filter((r) => (r.side || 'home') === 'home')
        .slice(0, 6)
        .map((r) => ({ id: String(r.playerId || r.id || r.name), label: r.name })),
    ];

    const shots =
      shotFilter === 'all'
        ? allShots
        : allShots.filter((s) => String(s.playerId || s.player || s.playerName) === shotFilter);

    const made = shots.filter((s) => s.made).length;
    const pct = shots.length ? Math.round((made / shots.length) * 100) : 0;
    const threes = shots.filter((s) => Number(s.points) === 3);
    const threeMade = threes.filter((s) => s.made).length;
    const threePct = threes.length ? Math.round((threeMade / threes.length) * 100) : 0;

    const markers = shots
      .map((s) => {
        const pt = mapShotToHalfCourtPct(s);
        const x = (pt.x / 100) * 600;
        const y = (pt.y / 100) * 400;
        const tip = `${s.playerName || ''} ${s.zone || ''} · ${s.made ? '命中' : '打铁'}`;
        if (s.made) {
          return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="#4ade80" stroke="#0d1430" stroke-width="2.5" /><title>${escapeHtml(tip)}</title></g>`;
        }
        return `<g stroke="#fb7185" stroke-width="3" stroke-linecap="round"><line x1="${(x - 5.5).toFixed(1)}" y1="${(y - 5.5).toFixed(1)}" x2="${(x + 5.5).toFixed(1)}" y2="${(y + 5.5).toFixed(1)}" /><line x1="${(x + 5.5).toFixed(1)}" y1="${(y - 5.5).toFixed(1)}" x2="${(x - 5.5).toFixed(1)}" y2="${(y + 5.5).toFixed(1)}" /><title>${escapeHtml(tip)}</title></g>`;
      })
      .join('');

    return `
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
        <h3 class="bc-section-title" style="margin:0;">半场投篮热图 // SHOT TELEMETRY (${shots.length} 次出手)</h3>
        <div class="para-tabs">
          ${playerOptions
            .map(
              (f) => `
              <button class="para-tab ${shotFilter === f.id ? 'active' : ''}" data-shotfilter="${escapeHtml(f.id)}" style="padding:7px 13px;font-size:13.5px;">
                ${escapeHtml(f.label)}
              </button>`
            )
            .join('')}
        </div>
      </div>
      <div class="shotchart-grid">
        <div style="background:var(--ink-deep);border:2.5px solid var(--ink-hover);padding:12px;">
          <svg viewBox="0 0 600 400" style="width:100%;display:block;background:#111c3f;">
            <rect x="20" y="14" width="560" height="372" fill="none" stroke="rgba(251,240,217,0.45)" stroke-width="2.5" />
            <rect x="220" y="14" width="160" height="170" fill="rgba(76,141,255,0.14)" stroke="rgba(251,240,217,0.5)" stroke-width="2.5" />
            <circle cx="300" cy="184" r="52" fill="none" stroke="rgba(251,240,217,0.4)" stroke-width="2" />
            <line x1="64" y1="14" x2="64" y2="112" stroke="rgba(251,240,217,0.55)" stroke-width="2.5" />
            <line x1="536" y1="14" x2="536" y2="112" stroke="rgba(251,240,217,0.55)" stroke-width="2.5" />
            <path d="M 64 112 A 244 244 0 0 0 536 112" fill="none" stroke="rgba(251,240,217,0.55)" stroke-width="2.5" />
            <circle cx="300" cy="46" r="9" fill="none" stroke="#ffd34d" stroke-width="3.5" />
            ${markers}
          </svg>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="kpi-cell" style="border-top-color:var(--dv-rate-good);">
            <span>筛选投篮命中率 FG%</span>
            <strong>${pct}<em>%</em></strong>
            <div class="num" style="font-size:14px;color:var(--ink-muted);margin-top:4px;">${made} 命中 / ${shots.length} 出手</div>
          </div>
          <div class="kpi-cell" style="border-top-color:var(--accent);">
            <span>三分线外命中率 3P%</span>
            <strong>${threePct}<em>%</em></strong>
            <div class="num" style="font-size:14px;color:var(--ink-muted);margin-top:4px;">${threeMade} 命中 / ${threes.length} 三分出手</div>
          </div>
          <div class="kpi-cell" style="border-top-color:var(--dv-team-a);">
            <span>图例说明 LEGEND</span>
            <div style="display:flex;gap:16px;margin-top:8px;font-size:13px;">
              <span style="color:#4ade80;">● 投篮命中</span>
              <span style="color:#fb7185;">✕ 投篮打铁</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderTimeline(rep) {
    const timeline = rep.timeline || [];
    if (!timeline.length) {
      return '<div style="color:var(--ink-muted);">本场比赛暂无文字轴记录</div>';
    }
    return `
      <h3 class="bc-section-title">决胜时刻文字轴 // CLUTCH PLAY-BY-PLAY</h3>
      <div class="timeline-axis">
        ${timeline
          .map((ev) => {
            const side = ev.side || 'home';
            const type = ev.type || 'clutch';
            const tag = ev.tag || (type === 'skill' ? '技' : type === 'foul' ? '犯' : '攻');
            const clock = ev.clock || `Q${ev.quarter || 4}`;
            const homeCell =
              side === 'home'
                ? `<div class="tl-card home"><span>${escapeHtml(ev.text || ev.headline)}</span><i class="tl-badge ${escapeHtml(type)}">${escapeHtml(tag)}</i></div>`
                : `<div></div>`;
            const awayCell =
              side === 'away'
                ? `<div class="tl-card away"><i class="tl-badge ${escapeHtml(type)}">${escapeHtml(tag)}</i><span>${escapeHtml(ev.text || ev.headline)}</span></div>`
                : `<div></div>`;
            return `
              <div class="tl-item">
                ${homeCell}
                <div class="tl-clock">${escapeHtml(clock)}</div>
                ${awayCell}
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  function renderBoxScore(rep) {
    const rawRows = rep.boxScore || rep.box_score || [];
    const rows = [...rawRows]
      .map((r) => ({
        name: r.name || r.playerName || `#${r.num || 0} ${r.nameCn || ''}`,
        pos: r.pos || r.position || 'PG',
        side: r.side || 'home',
        min: Number(r.min ?? r.minutes ?? 12),
        pts: Number(r.pts ?? 0),
        reb: Number(r.reb ?? 0),
        ast: Number(r.ast ?? 0),
        stl: Number(r.stl ?? 0),
        blk: Number(r.blk ?? 0),
        fg: r.fg || `${r.fgm ?? 0}/${r.fga ?? 0}`,
        rtg: Number(r.rtg ?? r.rating ?? 7.0),
        mvp: Boolean(r.mvp || r.isMvp),
      }))
      .sort((a, b) => {
        const va = a[sortKey];
        const vb = b[sortKey];
        if (typeof va === 'number') return (va - vb) * sortDir;
        return String(va).localeCompare(String(vb)) * sortDir;
      });

    const arrow = (k) => (sortKey === k ? (sortDir < 0 ? ' ▼' : ' ▲') : '');

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap;">
        <h3 class="bc-section-title" style="margin:0;">赛后球员评分表 // BOX SCORE (点击表头排序)</h3>
        <span style="font-size:12.5px;color:var(--ink-muted);">MVP 采用复古纸色整行反白高亮 + 4 档评分胶囊</span>
      </div>
      <div style="overflow-x:auto;">
        <table class="boxscore-table">
          <thead>
            <tr>
              <th data-sort="name">球员 PLAYER${arrow('name')}</th>
              <th data-sort="pos">位置</th>
              <th data-sort="min">时间${arrow('min')}</th>
              <th data-sort="pts">得分 PTS${arrow('pts')}</th>
              <th data-sort="reb">篮板 REB${arrow('reb')}</th>
              <th data-sort="ast">助攻 AST${arrow('ast')}</th>
              <th data-sort="stl">抢断 STL${arrow('stl')}</th>
              <th data-sort="blk">盖帽 BLK${arrow('blk')}</th>
              <th>命中 FG</th>
              <th data-sort="rtg">赛后评分${arrow('rtg')}</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
                <tr class="${r.mvp ? 'mvp-row' : ''} ${r.side === 'away' ? 'is-away' : ''}">
                  <td>${escapeHtml(r.name)} ${r.mvp ? '<span style="background:var(--red);color:var(--paper);padding:2px 6px;font:600 11px/1 var(--font-num);margin-left:6px;">MVP</span>' : ''}</td>
                  <td>${escapeHtml(r.pos)}</td>
                  <td>${r.min}'</td>
                  <td class="mvp-pts">${r.pts}</td>
                  <td>${r.reb}</td>
                  <td>${r.ast}</td>
                  <td>${r.stl}</td>
                  <td>${r.blk}</td>
                  <td>${escapeHtml(r.fg)}</td>
                  <td><span class="rating-pill ${ratingTierClass(r.rtg)}">${r.rtg.toFixed(1)}</span></td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderBody() {
    const body = root.querySelector('#bc-body');
    if (!body || !report) return;

    if (activeTab === 'compare') {
      body.innerHTML = renderTugOfWar(report);
    } else if (activeTab === 'shots') {
      body.innerHTML = renderShotChart(report);
      body.querySelectorAll('[data-shotfilter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          shotFilter = btn.dataset.shotfilter;
          renderBody();
        });
      });
    } else if (activeTab === 'timeline') {
      body.innerHTML = renderTimeline(report);
    } else if (activeTab === 'boxscore') {
      body.innerHTML = renderBoxScore(report);
      body.querySelectorAll('th[data-sort]').forEach((th) => {
        th.addEventListener('click', () => {
          const k = th.dataset.sort;
          if (sortKey === k) sortDir *= -1;
          else {
            sortKey = k;
            sortDir = -1;
          }
          renderBody();
        });
      });
    }
  }

  function render() {
    if (!report) {
      root.innerHTML = `
        <div class="poster-empty-demo" style="margin-top:40px;">
          <h3 class="extruded-wordmark gold">NO MATCH REPORTS YET!!</h3>
          <div class="poster-empty-banner">暂未有已完赛的比赛记录，点击右上角【🏀 开赛 / LIVE】打响首战！</div>
        </div>
      `;
      return;
    }

    const sb = report.scoreboard || {};
    const homeName = sb.homeName || sb.home?.nameCn || report.homeTeamName || '赤焰飓风';
    const homeEn = sb.homeEn || sb.home?.nameEn || 'HOME';
    const awayName = sb.awayName || sb.away?.nameCn || report.awayTeamName || '陵南铁骑';
    const awayEn = sb.awayEn || sb.away?.nameEn || 'AWAY';
    const homeScore = Number(sb.homeScore ?? sb.home?.score ?? report.homeScore ?? 0);
    const awayScore = Number(sb.awayScore ?? sb.away?.score ?? report.awayScore ?? 0);
    const quarters = sb.quarters || report.quarters || [];
    const mvp = report.mvp || {};

    root.innerHTML = `
      <div class="section-header-row">
        <div>
          <h1 class="extruded-wordmark section-heading">BROADCAST REPORT // 赛后数据播报</h1>
        </div>
        <div class="match-select-bar">
          ${
            history.length
              ? `<select id="analytics-match-select" class="comic-select" aria-label="选择历史比赛战报">
                  ${history
                    .map((m) => {
                      const mid = m.id || m.matchId;
                      const label = `${m.label || `DAY ${m.day ?? '-'}`} · ${m.homeTeamName || m.homeName || '主'} ${m.homeScore ?? ''} - ${m.awayScore ?? ''} ${m.awayTeamName || m.awayName || '客'}`;
                      return `<option value="${escapeHtml(mid)}" ${String(mid) === String(selectedMatchId) ? 'selected' : ''}>${escapeHtml(label)}</option>`;
                    })
                    .join('')}
                </select>`
              : ''
          }
          <span class="sticker-tag paper">广播分析子模式 · 真实赛果 SQLite 战报</span>
        </div>
      </div>

      <div class="analytics-grid">
        <!-- Manga Leaderboard Hero Panel (MVP Banner) -->
        <div class="manga-leader-hero">
          <img src="${escapeHtml(mvp.banner || '/assets/mvp-banner.jpg')}" alt="全场最佳 ${escapeHtml(mvp.name || 'MVP')}" />
          <div class="stat-box">
            <span class="big-pts">${escapeHtml(mvp.pts ?? 32)}</span>
            <span class="pts-lbl">GAME MVP · PTS</span>
          </div>
          <div class="nameplate">
            <strong>${escapeHtml(mvp.headline || `${mvp.name || '#7 陆 燃'} · 全场最佳表现`)}</strong>
            <span>${escapeHtml(mvp.subline || `${mvp.reb ?? 5} REB · ${mvp.ast ?? 9} AST · RATING ${Number(mvp.rtg ?? mvp.rating ?? 9.2).toFixed(1)}`)}</span>
          </div>
        </div>

        <!-- Calm Broadcast Analytics Console -->
        <div class="broadcast-console">
          <div class="bc-scoreboard">
            <div class="bc-team home">
              <div class="bc-team-slash"></div>
              <div>
                <div class="bc-team-name">${escapeHtml(homeName)}</div>
                <div class="bc-team-sub">${escapeHtml(homeEn)} · HOME</div>
              </div>
            </div>

            <div class="bc-score-center">
              <div class="bc-score-nums">
                <span class="${homeScore >= awayScore ? 'win-score' : ''}">${homeScore}</span>
                <span style="font-size:24px;color:var(--ink-muted);">—</span>
                <span class="${awayScore > homeScore ? 'win-score' : ''}">${awayScore}</span>
              </div>
              <div class="bc-quarter-strip">
                ${
                  quarters.length
                    ? quarters
                        .map(
                          (q, i) =>
                            `<span style="${i === quarters.length - 1 ? 'color:var(--accent);' : ''}">${escapeHtml(q.label || `Q${i + 1}`)} ${q.home ?? q.a ?? 0}-${q.away ?? q.b ?? 0}</span>`
                        )
                        .join('')
                    : '<span>FINAL</span>'
                }
              </div>
            </div>

            <div class="bc-team away">
              <div>
                <div class="bc-team-name">${escapeHtml(awayName)}</div>
                <div class="bc-team-sub">${escapeHtml(awayEn)} · AWAY</div>
              </div>
              <div class="bc-team-slash"></div>
            </div>
          </div>

          <div class="bc-tabs">
            <button class="bc-tab ${activeTab === 'compare' ? 'active' : ''}" data-bctab="compare">数据对抗 COMPARISON</button>
            <button class="bc-tab ${activeTab === 'shots' ? 'active' : ''}" data-bctab="shots">投篮热图 SHOT CHART</button>
            <button class="bc-tab ${activeTab === 'timeline' ? 'active' : ''}" data-bctab="timeline">关键回合 TIMELINE</button>
            <button class="bc-tab ${activeTab === 'boxscore' ? 'active' : ''}" data-bctab="boxscore">球员评分 BOX SCORE</button>
          </div>

          <div id="bc-body" class="bc-body"></div>
        </div>
      </div>
    `;

    root.querySelector('#analytics-match-select')?.addEventListener('change', async (ev) => {
      selectedMatchId = ev.target.value;
      shotFilter = 'all';
      await loadReport(selectedMatchId);
    });

    root.querySelectorAll('.bc-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeTab = tab.dataset.bctab;
        root.querySelectorAll('.bc-tab').forEach((t) => t.classList.toggle('active', t === tab));
        renderBody();
      });
    });

    renderBody();
  }

  async function loadReport(matchId) {
    if (!matchId) return;
    report = await api.getMatchReport(matchId);
    render();
  }

  async function mount(preferredMatchId = null) {
    try {
      const histRes = await api.getMatchHistory();
      history = Array.isArray(histRes) ? histRes : histRes?.matches || [];
      if (preferredMatchId) {
        selectedMatchId = preferredMatchId;
      } else if (!selectedMatchId && history.length) {
        selectedMatchId = history[0].id || history[0].matchId;
      }
      if (selectedMatchId) {
        await loadReport(selectedMatchId);
      } else {
        report = null;
        render();
      }
    } catch (err) {
      root.innerHTML = `<div class="ink-dock comic-status-card"><h2 class="display" style="color:var(--accent);">加载赛后战报失败</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  return { mount, unmount() {} };
}
