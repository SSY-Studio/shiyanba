import '../styles/pro-analytics.css';
import { enhanceComicSelects } from './comicSelect.js';
import { api } from '../api/client.js';
import { getShiyanPlayer } from '@shared/basketball-constants.js';
import { escapeHtml, normalizeAssetUrl } from './coreHelpers.js';
import {
  normalizeLiveAnalytics, ratingPill, renderEventsHTML, renderGroupedFotMobStatsHTML,
  renderMomentumHTML, renderRatingsCourtHTML, renderShotsHTML,
} from './proDataWidgets.js';

const tabs = [
  ['momentum', '动量与概览 MOMENTUM'], ['stats', '数据对抗 STATS'],
  ['shots', '热图与通道 SHOTS'], ['timeline', '关键回合 TIMELINE'], ['boxscore', '评分与统计 BOX SCORE'],
];
const columns = [
  ['name', '球员'], ['pos', '位置'], ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'],
  ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['fg', 'FG'], ['tp', '3P'],
  ['ft', 'FT'], ['tov', 'TO'], ['pf', 'PF'], ['rtg', '评分'],
];

export function createAnalyticsView(root, ctx) {
  let history = [];
  let isClassic = false;
  let historyPage = 1;
  let selectedMatchId;
  let report;
  let data;
  let names;
  let activeTab = 'momentum';
  let shotSide = 'all';
  let shotFilter = 'all';
  let eventFilter = 'all';
  let sortKey = 'rtg';
  let sortDir = -1;

  function renderBoxScore() {
    const rows = [...data.homePlayers, ...data.homeBench, ...data.awayPlayers, ...data.awayBench].map((p) => ({
      ...p, name: p.name || p.nameCn || p.playerName, pos: p.pos || p.position, min: p.min ?? p.minutes,
      fg: p.fg || `${p.fgm ?? 0}/${p.fga ?? 0}`, tp: `${p.tpm ?? 0}/${p.tpa ?? 0}`,
      ft: `${p.ftm ?? 0}/${p.fta ?? 0}`, pf: p.pf ?? p.fouls, rtg: p.rating ?? p.rtg,
      mvp: p.mvp || p.isMvp || (p.id != null && p.id === report.mvp?.id),
    }));
    const value = (row) => {
      if (['fg', 'tp', 'ft'].includes(sortKey)) {
        const [made, attempts] = row[sortKey].split('/').map(Number);
        return attempts ? made / attempts : -1;
      }
      return row[sortKey] ?? 0;
    };
    rows.sort((a, b) => sortDir * (['name', 'pos'].includes(sortKey)
      ? String(value(a)).localeCompare(String(value(b)), 'zh-CN') : value(a) - value(b)));
    return renderRatingsCourtHTML(data.homePlayers, data.awayPlayers, { ...names, compactTable: false }) +
      `<div class="pro-table-wrap"><table class="boxscore-table"><thead><tr>
        ${columns.map(([key, label]) => `<th data-sort="${key}" aria-sort="${key === sortKey ? sortDir < 0 ? 'descending' : 'ascending' : 'none'}">
          <button>${label}${key === sortKey ? sortDir < 0 ? ' ▼' : ' ▲' : ''}</button></th>`).join('')}
      </tr></thead><tbody>${rows.map((r) => `<tr class="${r.mvp ? 'mvp-row' : ''} ${r.side === 'away' ? 'is-away' : ''}">
        ${columns.map(([key]) => `<td class="${key === 'pts' ? 'mvp-pts' : ''}">
          ${key === 'rtg' ? ratingPill(r.rtg) : escapeHtml(r[key] ?? '—')}${key === 'name' && r.mvp ? ' <b class="pro-mvp">MVP</b>' : ''}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>`;
  }

  function timeline() {
    const players = new Map([...data.homePlayers, ...data.homeBench, ...data.awayPlayers, ...data.awayBench]
      .map((p) => [p.playerId ?? p.id, p.nameCn || p.playerName || p.name]));
    return (report.timeline || []).map((ev) => {
      // A shooting foul and its free throws can share a clock with the field goal.
      const shot = ev.category === 'score' && ev.playerId != null
        ? data.shots.find((s) => s.made && s.playerId === ev.playerId && s.quarter === ev.quarter &&
          Math.abs(s.clock - (ev.clockSec ?? ev.clock)) < 1.5)
        : null;
      return { ...ev, playerName: ev.playerName || players.get(ev.playerId), xPts: ev.xPts ?? shot?.xPts };
    });
  }

  function renderBody() {
    const body = root.querySelector('#bc-body');
    if (!body || !report) return;
    const left = body.querySelector('.pro-table-wrap')?.scrollLeft || 0;
    switch (activeTab) {
      case 'momentum': body.innerHTML = renderMomentumHTML(data, names); break;
      case 'stats': body.innerHTML = renderGroupedFotMobStatsHTML(data, names); break;
      case 'shots': body.innerHTML = renderShotsHTML(data, names, shotSide, shotFilter, true); break;
      case 'timeline': body.innerHTML = renderEventsHTML(timeline(), eventFilter); break;
      case 'boxscore':
        body.innerHTML = renderBoxScore();
        body.querySelector('.pro-table-wrap').scrollLeft = left;
        break;
    }
    enhanceComicSelects(body);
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
    const solo = isClassic && !report.isOnline;
    const homeName = solo ? '我方' : report.onlineMeta?.homeClub || sb.homeName || sb.home?.nameCn || report.homeTeamName || '主队';
    const homeEn = solo ? 'PLAYER 01' : sb.homeEn || sb.home?.nameEn || 'HOME';
    const awayName = solo ? 'AI 教练' : report.onlineMeta?.awayClub || sb.awayName || sb.away?.nameCn || report.awayTeamName || '客队';
    const awayEn = solo ? 'CHALLENGER' : sb.awayEn || sb.away?.nameEn || 'AWAY';
    const { homePts: homeScore, awayPts: awayScore } = data;
    names = { homeName, awayName };
    const quarters = sb.quarters || report.quarters || [];
    const mvp = report.mvp || {};
    const star = getShiyanPlayer(mvp.playerId ?? mvp.id);
    const hero = star?.art || normalizeAssetUrl(mvp.banner || mvp.bannerArt) || '/assets/mvp-banner.webp';

    root.innerHTML = `
      <div class="section-header-row">
        <div>
          <h1 class="extruded-wordmark section-heading">BROADCAST REPORT // 赛后数据播报</h1>
        </div>
        <div class="match-select-bar">
          ${
            history.length
              ? `<select id="analytics-match-select" class="comic-select" aria-label="选择历史比赛战报"
                  data-select-variant="ink" data-select-badge="战报" data-select-tone="accent"
                  data-select-menu-title="MATCH ARCHIVE · 历史赛后战报">
                  ${history
                    .map((m) => {
                      const mid = m.id || m.matchId;
                      const label = `${m.homeTeamName || m.homeName || '主'} ${m.homeScore ?? ''} - ${m.awayScore ?? ''} ${m.awayTeamName || m.awayName || '客'}`;
                      return `<option value="${escapeHtml(mid)}" ${String(mid) === String(selectedMatchId) ? 'selected' : ''}
                        data-meta="${escapeHtml(m.label || `DAY ${m.day ?? '-'}`)}"
                        data-sub="${escapeHtml(m.venueName || 'LNSY 赛场')} · 终场技术统计">${escapeHtml(label)}</option>`;
                    })
                    .join('')}
                </select>`
              : ''
          }
          ${report.isOnline ? '<button class="btn-racing" data-history>← 返回对战记录</button>' :
            isClassic ? '<button class="btn-racing" data-rematch>经典对战再来一局</button>' : ''}
          <span class="sticker-tag paper">终场 · FINAL</span>
        </div>
      </div>

      <div class="analytics-grid">
        <!-- Manga Leaderboard Hero Panel (MVP Banner) -->
        <div class="manga-leader-hero">
          ${star ? `<div class="mvp-spotlight" aria-hidden="true"
            style="--jersey:${star.kitPalette.primary};--trim:${star.kitPalette.secondary}">
            <b>#${star.jersey} ${escapeHtml(star.nameEn)}</b>
          </div>` : ''}
          <img src="${escapeHtml(hero)}" alt="全场最佳 ${escapeHtml(mvp.name || 'MVP')}" />
          <div class="stat-box">
            <span class="big-pts">${escapeHtml(mvp.pts ?? '—')}</span>
            <span class="pts-lbl">GAME MVP · PTS</span>
          </div>
          <div class="nameplate">
            <strong>${escapeHtml(mvp.headline || `${mvp.name || 'MVP'} · 全场最佳表现`)}</strong>
            <span>${escapeHtml(mvp.subline || `${mvp.reb ?? '—'} REB · ${mvp.ast ?? '—'} AST · RATING ${mvp.rating ?? mvp.rtg ?? '—'}`)}</span>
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
                            `<span style="${i === quarters.length - 1 ? 'color:var(--accent);' : ''}">${escapeHtml(q.label || `Q${i + 1}`)} ${Number(q.home ?? q.a ?? 0)}-${Number(q.away ?? q.b ?? 0)}</span>`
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
            ${tabs.map(([key, label]) => `<button class="bc-tab ${activeTab === key ? 'active' : ''}" data-bctab="${key}">${label}</button>`).join('')}
          </div>
          <div id="bc-body" class="bc-body"></div>
        </div>
      </div>
    `;
    renderBody();
    enhanceComicSelects(root);
  }

  root.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-history]')) ctx.navigate('online', { historyPage });
    if (ev.target.closest('[data-rematch]')) ctx.navigate('classic');
    const control = ev.target.closest('[data-bctab], [data-sort], [data-event-filter], [data-shot-side]');
    if (!control) return;
    const { bctab, sort, eventFilter: filter, shotSide: side } = control.dataset;
    if (bctab) {
      activeTab = bctab;
      root.querySelectorAll('.bc-tab').forEach((t) => t.classList.toggle('active', t === control));
    } else if (sort) {
      sortDir = sortKey === sort ? -sortDir : -1;
      sortKey = sort;
    } else if (filter) eventFilter = filter;
    else if (side) {
      shotSide = side;
      shotFilter = 'all';
    }
    renderBody();
  });
  root.addEventListener('change', (ev) => {
    if (ev.target.id === 'analytics-match-select') loadReport(ev.target.value);
    if (ev.target.id === 'shot-player') {
      shotFilter = ev.target.value;
      renderBody();
    }
  });

  function showError(err) {
    root.innerHTML = `<div class="ink-dock comic-status-card"><h2 class="display">加载赛后战报失败</h2><p>${escapeHtml(err.message)}</p></div>`;
  }

  function loadReport(id) {
    const current = ctx.isCurrent();
    selectedMatchId = id;
    shotSide = shotFilter = eventFilter = 'all';
    return api.swr(api.urls.report(id), (payload) => {
      if (!current() || selectedMatchId !== id) return;
      report = payload;
      data = normalizeLiveAnalytics(report);
      render();
    }, { maxAgeMs: 60000 }).catch((err) => {
      if (current() && selectedMatchId === id) showError(err);
    });
  }

  function mount(preferredMatchId = null) {
    activeTab = 'momentum';
    historyPage = preferredMatchId?.historyPage || 1;
    isClassic = Boolean(preferredMatchId?.isClassic);
    if (isClassic) {
      history = [];
      return loadReport(preferredMatchId.matchId);
    }
    let first = true;
    return ctx.watch(['history'], (result) => {
      history = Array.isArray(result) ? result : result?.matches || [];
      const exists = history.some((m) => String(m.id ?? m.matchId) === String(selectedMatchId));
      const id = (first && preferredMatchId) || (exists && selectedMatchId) || history[0]?.id || history[0]?.matchId;
      if (!id) {
        selectedMatchId = report = null;
        render();
      } else if (first || id !== selectedMatchId) loadReport(id);
      else if (report) render();
      first = false;
    }).catch(showError);
  }

  return { mount };
}
