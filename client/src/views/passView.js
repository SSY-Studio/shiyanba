// ============================================================================
// COURT BOSS // VIEW 6: Coach Credential Pass & System Controls (Amber Safe)
// ============================================================================

import { LNSY_VENUES } from '@shared/basketball-constants.js';
import { api } from '../api/client.js';
import { escapeHtml, normalizeTeam, triggerComicPop } from './helpers.js';

export function createPassView(root, ctx) {
  let resetting = false;

  function render(state, roster) {
    const current = ctx.isCurrent();
    const me = ctx.getOnlineUser?.();
    const userTeamId = state.userTeamId || 'crimson_flame';
    const teamRaw = (state.teams || []).find((t) => t.id === userTeamId) || roster?.team;
    const team = normalizeTeam(teamRaw) || {
      nameCn: '赤焰飓风',
      wins: 38,
      losses: 10,
      coachName: '林 战',
      coachNameEn: 'LIN ZHAN',
    };
    const coachName = (me?.clubName && me.coachName) || team.coachName;
    const clubName = me?.clubName || team.nameCn;
    const onlineStats = me?.clubName && [
      me.points != null && `${me.points} PT`,
      me.rank > 0 && `#${me.rank}`,
    ].filter(Boolean).join(' · ');
    const totalGames = Math.max(1, team.wins + team.losses);
    const winPct = ((team.wins / totalGames) * 100).toFixed(1);
    const activeVenueId = roster?.tactics?.venueId || roster?.tactics?.venue_id || 'lnsy_j_east';
    const venues = Object.values(LNSY_VENUES);

    root.innerHTML = `
      <div class="section-header-row">
        <div>
          <h1 class="extruded-wordmark section-heading">COACH PASS // 执教档案与主场设置</h1>
        </div>
        <span class="sticker-tag red">AMBER 同色防撞规范 · 实时 SQLite 生涯战绩</span>
      </div>

      <div class="pass-layout">
        <!-- Left: Tilted -1.5deg Vintage Coach Credential Pass with Red Stamp & Eyecatch Strip -->
        <div class="vintage-pass paper-grain">
          <div class="red-stamp">${onlineStats ? '联机 · ' + escapeHtml(onlineStats) : 'A 级认证 · VERIFIED'}</div>
          <div class="pass-header">
            <div>
              <h2>全国校园联赛主帅证</h2>
              <div class="num" style="font-size:13px;letter-spacing:.12em;margin-top:4px;">HEAD COACH OFFICIAL CREDENTIAL</div>
            </div>
            <span>S${escapeHtml(state.season ?? 4)} · D${escapeHtml(state.day ?? 1)}</span>
          </div>

          <div class="pass-rows">
            <div class="pass-kv">
              <label>HEAD COACH · 主教练</label>
              <strong>${escapeHtml(coachName)}${me?.clubName ? '' : ' / ' + escapeHtml(team.coachNameEn)}</strong>
            </div>
            <div class="pass-kv">
              <label>FRANCHISE · 执教球队</label>
              <strong>${escapeHtml(clubName)}</strong>
            </div>
            <div class="pass-kv">
              <label>SEASON WIN% · 实时胜率</label>
              <strong class="num" style="font-size:24px;color:var(--red);">${winPct}%</strong>
            </div>
            <div class="pass-kv">
              <label>RECORD · 本季战绩</label>
              <strong class="num" style="font-size:24px;">${team.wins}W - ${team.losses}L</strong>
            </div>
            <div class="pass-kv">
              <label>OFF / DEF RTG · 攻防效率</label>
              <strong class="num" style="font-size:21px;">${Number(team.offRtg || 116).toFixed(1)} / ${Number(team.defRtg || 105).toFixed(1)}</strong>
            </div>
            <div class="pass-kv">
              <label>HOME COURT · 3D 主场</label>
              <strong style="font-size:16px;">${escapeHtml((LNSY_VENUES[activeVenueId] || LNSY_VENUES.lnsy_j_east).nameCn.split(' · ')[1] || 'J-East')}</strong>
            </div>
            <div class="pass-kv" style="grid-column:1/-1;">
              <label>PHILOSOPHY · 执教铁律</label>
              <strong style="font-size:16px;">「最后两分钟不是靠运气，是靠平时画烂的三百张战术板！」</strong>
            </div>
          </div>

          <div class="pass-eyecatch-footer">
            <div class="eyecatch-strip">
              <img src="/assets/coach-eyecatch.webp" alt="${escapeHtml(coachName)}主帅眼神横条特写" />
            </div>
          </div>
        </div>

        <!-- Right: Anchored Dark Ink Dock (Same-Hue Safe: Yellow CTAs stay inside --ink) -->
        <div style="display:flex;flex-direction:column;gap:16px;">
          <!-- LNSY Venue Selector -->
          <div class="ink-dock" style="padding:18px;">
            <div class="dock-head" style="padding:0 0 11px;margin-bottom:12px;">
              <h2 class="dock-title">LNSY 校园 3D 主场切换</h2>
              <span class="dock-sub">REAL CAMPUS COURTS</span>
            </div>
            <div class="venue-picker-grid">
              ${venues
                .map(
                  (v) => `
                  <button class="venue-btn ${v.id === activeVenueId ? 'active' : ''}" data-pass-venue="${escapeHtml(v.id)}">
                    <strong>${escapeHtml(v.nameCn.split(' · ')[0])}</strong>
                    <span>${escapeHtml(v.nameCn.split(' · ')[1] || v.siteKey)}</span>
                  </button>`
                )
                .join('')}
            </div>
            <div style="margin-top:9px;font-size:13px;color:var(--ink-muted);">
              ${escapeHtml((LNSY_VENUES[activeVenueId] || LNSY_VENUES.lnsy_j_east).desc)}
            </div>
          </div>

          <!-- 6-Theme Swatch Preview -->
          <div class="ink-dock" style="padding:18px;">
            <div class="dock-head" style="padding:0 0 11px;margin-bottom:12px;">
              <h2 class="dock-title">一页一主色 · 六大孔版主题实时试色</h2>
              <span class="dock-sub">60 / 30 / 10 VINTAGE SPOT-INK</span>
            </div>

            <div class="swatch-grid">
              <button class="swatch-chip" data-preview-theme="crimson">
                <div class="swatch-color" style="background:linear-gradient(135deg,#b81f24,#ef4a2a 60%,#ff6a35);"></div>
                <div class="swatch-info"><strong>热血绯红 · 大厅</strong><code>#b81f24</code></div>
              </button>
              <button class="swatch-chip" data-preview-theme="emerald">
                <div class="swatch-color" style="background:linear-gradient(135deg,#0f6b53,#18936a 60%,#22a578);"></div>
                <div class="swatch-info"><strong>球场翡翠 · 战术</strong><code>#0f6b53</code></div>
              </button>
              <button class="swatch-chip" data-preview-theme="cobalt">
                <div class="swatch-color" style="background:linear-gradient(135deg,#1646a8,#2f86e8 60%,#4796ee);"></div>
                <div class="swatch-info"><strong>王牌钴蓝 · 卡库</strong><code>#1646a8</code></div>
              </button>
              <button class="swatch-chip" data-preview-theme="indigo">
                <div class="swatch-color" style="background:linear-gradient(135deg,#101a4d,#27378a 60%,#2f419b);"></div>
                <div class="swatch-info"><strong>夜赛靛青 · 播报</strong><code>#101a4d</code></div>
              </button>
              <button class="swatch-chip" data-preview-theme="amber">
                <div class="swatch-color" style="background:linear-gradient(135deg,#c97a12,#f3ae2b 60%,#ffc04a);"></div>
                <div class="swatch-info"><strong>复古琥珀 · 档案</strong><code>#c97a12</code></div>
              </button>
              <button class="swatch-chip" data-preview-theme="slate">
                <div class="swatch-color" style="background:linear-gradient(135deg,#33415f,#52648c 60%,#5d7099);"></div>
                <div class="swatch-info"><strong>工装板岩 · 交易</strong><code>#33415f</code></div>
              </button>
            </div>

            <div style="margin-top:14px;padding-top:12px;border-top:2px solid var(--ink-row);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
              <div style="font-size:13px;color:var(--ink-muted);">需要重新开档？一键重置 SQLite 赛季数据库与全部交易记录。</div>
              <button id="pass-reset-season-btn" class="btn-danger" ${resetting ? 'disabled' : ''}>
                ${resetting ? '⏳ 正在重置赛季...' : '↺ 重置新赛季 (RESET DB)'}
              </button>
            </div>
          </div>

          <!-- Poster Cover Empty State Showcase -->
          <div class="poster-empty-demo">
            <h3 class="extruded-wordmark gold">CHAMPIONSHIP ARCHIVE!!</h3>
            <div class="poster-empty-banner">海报封面式空状态范例 · 本赛季冠军奖杯虚位以待，率队赢下季后赛解锁总冠军横幅！</div>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-pass-venue]').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        const venueId = btn.dataset.passVenue;
        const rect = ev.currentTarget.getBoundingClientRect();
        try {
          await api.updateTactics({
            venueId,
            plateMode: LNSY_VENUES[venueId]?.defaultPlate || 'dusk',
          });
          triggerComicPop(`主场已切换: ${LNSY_VENUES[venueId].siteKey}`, rect);
          if (current()) await mount();
        } catch (err) {
          triggerComicPop(err.message, rect, 'red');
        }
      });
    });

    root.querySelectorAll('[data-preview-theme]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        const th = btn.dataset.previewTheme;
        document.body.dataset.theme = th;
        triggerComicPop(`切换色调: ${th.toUpperCase()}`, ev.currentTarget.getBoundingClientRect());
      });
    });

    root.querySelector('#pass-reset-season-btn')?.addEventListener('click', async (ev) => {
      if (resetting) return;
      const rect = ev.currentTarget.getBoundingClientRect();
      resetting = true;
      render(state, roster);
      try {
        const fresh = await api.resetLeague();
        resetting = false;
        ctx.setLeagueState(fresh);
        triggerComicPop('全新赛季已重置!!', rect);
        if (current()) await mount();
      } catch (err) {
        resetting = false;
        triggerComicPop(`重置失败: ${err.message}`, rect, 'red');
        if (current()) render(state, roster);
      }
    });
  }

  async function mount() {
    try {
      await ctx.watch(['league', 'roster'], render);
    } catch (err) {
      root.innerHTML = `<div class="ink-dock comic-status-card"><h2 class="display" style="color:var(--accent);">加载执教档案失败</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  return { mount, unmount() {} };
}
