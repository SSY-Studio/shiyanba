// ============================================================================
// COURT BOSS // VIEW 4: NBA CBA Trade Machine & Free Agency Desk (Slate)
// ============================================================================

import { CBA_RULES } from '@shared/basketball-constants.js';
import { api } from '../api/client.js';
import { enhanceComicSelects } from './comicSelect.js';
import { escapeHtml, formatSalary, normalizePlayer, normalizeTeam, triggerComicPop } from './helpers.js';

export function createTradeView(root, ctx) {
  let tab = 'trade'; // 'trade' | 'fa'
  let market = null;
  let partnerId = null;

  let sendPlayerIds = new Set();
  let receivePlayerIds = new Set();
  let sendPickIds = new Set();
  let receivePickIds = new Set();

  let evaluation = null;
  let evaluating = false;
  let executing = false;
  let stampBanner = null; // { kind: 'approved' | 'rejected', text: string }
  let waiveTargetId = '';

  function getUserTeamObj() {
    return market?.userTeam || market?.user_team || {};
  }

  function getOtherTeams() {
    return market?.otherTeams || market?.other_teams || [];
  }

  function getPartnerTeam() {
    const others = getOtherTeams();
    return others.find((t) => t.id === partnerId) || others[0] || null;
  }

  function getTeamPlayers(teamObj) {
    return (teamObj?.players || teamObj?.roster || []).map(normalizePlayer);
  }

  function getTeamPicks(teamId) {
    const all = market?.draftPicks || market?.draft_picks || [];
    const fromAll = all.filter((pk) => (pk.ownerTeamId || pk.owner_team_id || pk.teamId) === teamId);
    if (fromAll.length) return fromAll;
    const u = getUserTeamObj();
    if (u.id === teamId && Array.isArray(u.picks)) return u.picks;
    const p = getOtherTeams().find((t) => t.id === teamId);
    if (p && Array.isArray(p.picks)) return p.picks;
    return [];
  }

  function payrollOf(players) {
    return players.reduce((s, p) => s + Number(p.salary || 0), 0);
  }

  function clearPackage() {
    sendPlayerIds.clear();
    receivePlayerIds.clear();
    sendPickIds.clear();
    receivePickIds.clear();
    evaluation = null;
  }

  async function runEvaluate() {
    const partner = getPartnerTeam();
    if (!partner) return;
    if (!sendPlayerIds.size && !receivePlayerIds.size && !sendPickIds.size && !receivePickIds.size) {
      evaluation = null;
      render();
      return;
    }
    evaluating = true;
    render();
    try {
      evaluation = await api.evaluateTrade({
        partnerTeamId: partner.id,
        sendPlayerIds: [...sendPlayerIds],
        receivePlayerIds: [...receivePlayerIds],
        sendPickIds: [...sendPickIds],
        receivePickIds: [...receivePickIds],
      });
    } catch (err) {
      evaluation = {
        legal: false,
        capErrors: [err.message],
        aiAccepted: false,
        aiScore: 0,
        aiReason: err.message,
      };
    } finally {
      evaluating = false;
      render();
    }
  }

  function showStamp(kind, text) {
    stampBanner = { kind, text };
    render();
    setTimeout(() => {
      stampBanner = null;
      render();
    }, 2200);
  }

  function renderCbaBar(label, payroll, capRules) {
    const cap = Number(capRules.salaryCap ?? CBA_RULES.salaryCap);
    const tax = Number(capRules.luxuryTax ?? CBA_RULES.luxuryTax);
    const apron = Number(capRules.firstApron ?? CBA_RULES.firstApron);
    const pct = Math.min(100, (payroll / (apron * 1.12)) * 100);
    const cls = payroll > tax ? 'over-tax' : payroll > cap ? 'over-cap' : '';
    const status =
      payroll > apron
        ? '超出第一土豪线 (100% 薪资匹配)'
        : payroll > tax
        ? '奢侈税区间 ($170M+)'
        : payroll > cap
        ? '软工资帽上 (125%+$0.25M)'
        : '帽下空间充足';
    return `
      <div style="margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;font-size:12px;">
          <strong class="display" style="font-size:14px;">${escapeHtml(label)}</strong>
          <span class="num" style="font-size:14px;color:${payroll > tax ? 'var(--red)' : 'var(--blue)'};">${formatSalary(payroll)} / $${cap}M CAP</span>
        </div>
        <div class="cba-cap-bar">
          <div class="cba-cap-fill ${cls}" style="width:${pct.toFixed(1)}%;"></div>
        </div>
        <div style="font-size:11px;opacity:0.8;">${status}</div>
      </div>
    `;
  }

  function renderTradeTab() {
    const userObj = getUserTeamObj();
    const userTeam = normalizeTeam(userObj);
    const userPlayers = getTeamPlayers(userObj);
    const userPicks = getTeamPicks(userTeam.id);

    const others = getOtherTeams();
    const partnerObj = getPartnerTeam();
    const partnerTeam = normalizeTeam(partnerObj);
    const partnerPlayers = getTeamPlayers(partnerObj);
    const partnerPicks = getTeamPicks(partnerTeam?.id);

    const capRules = market?.cbaRules || CBA_RULES;

    const outPlayers = userPlayers.filter((p) => sendPlayerIds.has(p.id));
    const inPlayers = partnerPlayers.filter((p) => receivePlayerIds.has(p.id));
    const outSalary = payrollOf(outPlayers);
    const inSalary = payrollOf(inPlayers);

    const curUserPayroll = payrollOf(userPlayers);
    const curPartnerPayroll = payrollOf(partnerPlayers);
    const afterUserPayroll = evaluation?.userPayrollAfter ?? curUserPayroll - outSalary + inSalary;
    const afterPartnerPayroll = evaluation?.partnerPayrollAfter ?? curPartnerPayroll - inSalary + outSalary;

    const maxAllowedIn =
      curUserPayroll > (capRules.firstApron ?? CBA_RULES.firstApron)
        ? outSalary
        : outSalary * (capRules.tradeMatchPct ?? CBA_RULES.tradeMatchPct) + (capRules.tradeMatchBuffer ?? CBA_RULES.tradeMatchBuffer);

    const aiScore = Math.max(0, Math.min(100, Math.round(Number(evaluation?.aiScore ?? 50))));
    const capErrors = evaluation?.capErrors || [];
    const hasOffer = sendPlayerIds.size > 0 || receivePlayerIds.size > 0 || sendPickIds.size > 0 || receivePickIds.size > 0;
    const canExecute = Boolean(evaluation && evaluation.legal && evaluation.aiAccepted && !executing);

    return `
      <div class="trade-layout">
        <!-- Col 1: Our Team Assets -->
        <div class="ink-dock" style="padding:16px;">
          <div class="dock-head" style="padding:0 0 10px;margin-bottom:10px;">
            <h2 class="dock-title">${escapeHtml(userTeam.nameCn)} · 筹码清单</h2>
            <span class="dock-sub">${formatSalary(curUserPayroll)} · ${userPlayers.length}人</span>
          </div>

          <div class="trade-roster-list">
            ${userPlayers
              .map(
                (p) => `
                <button class="trade-asset-chip ${sendPlayerIds.has(p.id) ? 'selected' : ''}" data-send-player="${escapeHtml(p.id)}">
                  <span class="asset-ovr">${p.ovr}</span>
                  <div>
                    <strong class="display" style="font-size:15.5px;">#${p.num} ${escapeHtml(p.nameCn)}</strong>
                    <div style="font-size:11px;opacity:0.78;">${escapeHtml(p.pos)} · ${p.age}岁 · POT ${p.potential}</div>
                  </div>
                  <span class="asset-sal">${formatSalary(p.salary)}</span>
                  <span class="num" style="font-size:11px;opacity:.7;">${p.contractYears}Y</span>
                </button>`
              )
              .join('')}
          </div>

          <div style="margin-top:12px;padding-top:10px;border-top:2px solid var(--ink-row);">
            <div class="num" style="font-size:12px;color:var(--accent);letter-spacing:0.08em;">我方选秀权 DRAFT PICKS</div>
            <div class="pick-chip-grid">
              ${
                userPicks.length
                  ? userPicks
                      .map((pk) => {
                        const lbl = pk.label || `${pk.year} R${pk.round} (${pk.originTeamName || pk.originTeamId || '自有'})`;
                        return `<button class="pick-chip ${sendPickIds.has(pk.id) ? 'selected' : ''}" data-send-pick="${escapeHtml(pk.id)}">${escapeHtml(lbl)}</button>`;
                      })
                      .join('')
                  : '<span style="font-size:12px;color:var(--ink-muted);">暂无可交易选秀权</span>'
              }
            </div>
          </div>
        </div>

        <!-- Col 2: Vintage Cream CBA Proposal Ledger -->
        <div class="print-sheet trade-ledger paper-grain">
          ${
            stampBanner
              ? `<div class="trade-comic-stamp ${stampBanner.kind}">${escapeHtml(stampBanner.text)}</div>`
              : ''
          }
          <div class="trade-ledger-title">
            <h2>CBA 交易提案单</h2>
            <span class="num" style="font-size:13px;color:var(--red);">125% + $0.25M RULE</span>
          </div>

          <!-- Package Summary -->
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
            <div style="background:var(--paper-bright);border:2.5px solid var(--ink);padding:8px;">
              <div class="num" style="font-size:11px;color:var(--red);">送出 OUTGOING (${formatSalary(outSalary)})</div>
              <div style="margin-top:4px;font-size:12.5px;min-height:42px;">
                ${
                  outPlayers.length || sendPickIds.size
                    ? [
                        ...outPlayers.map((p) => `<div>• ${escapeHtml(p.nameCn)} (${p.ovr} · ${formatSalary(p.salary)})</div>`),
                        ...[...sendPickIds].map((id) => {
                          const pk = userPicks.find((x) => x.id === id);
                          return `<div>• 🎫 ${escapeHtml(pk?.label || `${pk?.year || ''} R${pk?.round || ''}`)}</div>`;
                        }),
                      ].join('')
                    : '<span style="opacity:0.55;">点击左侧球员或选秀权加入提案</span>'
                }
              </div>
            </div>
            <div style="background:var(--paper-bright);border:2.5px solid var(--ink);padding:8px;">
              <div class="num" style="font-size:11px;color:var(--blue);">换回 INCOMING (${formatSalary(inSalary)})</div>
              <div style="margin-top:4px;font-size:12.5px;min-height:42px;">
                ${
                  inPlayers.length || receivePickIds.size
                    ? [
                        ...inPlayers.map((p) => `<div>• ${escapeHtml(p.nameCn)} (${p.ovr} · ${formatSalary(p.salary)})</div>`),
                        ...[...receivePickIds].map((id) => {
                          const pk = partnerPicks.find((x) => x.id === id);
                          return `<div>• 🎫 ${escapeHtml(pk?.label || `${pk?.year || ''} R${pk?.round || ''}`)}</div>`;
                        }),
                      ].join('')
                    : '<span style="opacity:0.55;">点击右侧对手筹码加入提案</span>'
                }
              </div>
            </div>
          </div>

          <!-- CBA Cap & Tax Validators -->
          <div style="border-top:3px solid var(--ink);padding-top:10px;margin-bottom:10px;">
            ${renderCbaBar('我方交易后总薪资', afterUserPayroll, capRules)}
            ${renderCbaBar(`${partnerTeam?.nameCn || '对方'} 交易后总薪资`, afterPartnerPayroll, capRules)}
            <div style="font-size:12px;background:var(--paper-bright);border:2px solid var(--ink);padding:6px 8px;">
              <strong>薪资匹配上限：</strong>
              送出 ${formatSalary(outSalary)} → 最多可匹配接收 <span class="num" style="color:var(--blue);">${formatSalary(maxAllowedIn)}</span>
              ${
                capErrors.length
                  ? `<div style="color:var(--red);margin-top:4px;font-weight:700;">✖ ${capErrors.map(escapeHtml).join('；')}</div>`
                  : hasOffer && evaluation?.legal
                  ? `<div style="color:var(--green);margin-top:4px;font-weight:700;">✔ 符合 NBA CBA 工资帽、土豪线与 8-15 人名额规定！</div>`
                  : ''
              }
            </div>
          </div>

          <!-- AI GM Interest Meter & Quote -->
          <div style="border-top:3px solid var(--ink);padding-top:10px;margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;">
              <strong class="display" style="font-size:16px;">对方总经理评估 AI GM</strong>
              <span class="num" style="font-size:16px;color:${evaluation?.aiAccepted ? 'var(--green)' : 'var(--red)'};">
                ${evaluating ? '评估中...' : hasOffer && evaluation ? `${aiScore}/100 · ${evaluation.aiAccepted ? '愿意成交' : '拒绝提案'}` : '等待报价'}
              </span>
            </div>
            <div class="gm-meter-track">
              <div class="gm-meter-fill" style="width:${hasOffer && evaluation ? aiScore : 0}%;"></div>
            </div>
            <div style="margin-top:7px;background:var(--ink);color:var(--paper);padding:8px 10px;font-size:12.5px;line-height:1.45;border-left:5px solid var(--accent);">
              “${escapeHtml(
                evaluating
                  ? '正在核算球员即战力、年龄潜力曲线与选秀权价值...'
                  : evaluation?.aiReason || `请挑选双方筹码，${partnerTeam?.nameCn || '对方'} 总经理将实时报价回应。`
              )}”
            </div>
          </div>

          <!-- Action Buttons -->
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button id="trade-execute-btn" class="btn-racing" style="width:100%;font-size:20px;padding:12px 20px 13px 46px;" ${canExecute ? '' : 'disabled'}>
              ${executing ? '正在签署联盟备案...' : '签字成交 · 提交联盟审批!!'}
            </button>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              ${
                evaluation?.counterOffer
                  ? `<button id="trade-counter-btn" class="btn-paper" style="background:var(--accent);">💡 采纳对方反报价</button>`
                  : `<button id="trade-eval-btn" class="btn-paper" ${hasOffer ? '' : 'disabled'}>⚖ 重新评估提案</button>`
              }
              <button id="trade-clear-btn" class="btn-paper">↺ 清空谈判桌</button>
            </div>
          </div>
        </div>

        <!-- Col 3: Partner Team Selector & Assets -->
        <div class="ink-dock" style="padding:16px;">
          <div class="dock-head" style="padding:0 0 10px;margin-bottom:10px;flex-wrap:wrap;">
            <h2 class="dock-title">交易对象球队</h2>
            <select id="trade-partner-select" class="comic-select" aria-label="切换交易对象"
              data-select-variant="ink" data-select-badge="球队" data-select-tone="blue"
              data-select-menu-title="TRADE PARTNER · 切换交易对象">
              ${others
                .map((t) => {
                  const nt = normalizeTeam(t);
                  const need = t.teamNeed || t.team_need || t.strategy || '争冠补强';
                  return `<option value="${escapeHtml(nt.id)}" ${nt.id === partnerTeam?.id ? 'selected' : ''}
                    data-meta="${nt.wins}W-${nt.losses}L"
                    data-sub="薪资 ${formatSalary(payrollOf(getTeamPlayers(t)))} · ${escapeHtml(need)}">${escapeHtml(nt.nameCn)}</option>`;
                })
                .join('')}
            </select>
          </div>

          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
            <span>总薪资: <b class="num" style="color:var(--accent);">${formatSalary(curPartnerPayroll)}</b></span>
            <span>球队需求: <b style="color:var(--paper);">${escapeHtml(partnerObj?.teamNeed || partnerObj?.team_need || partnerObj?.strategy || '争冠补强')}</b></span>
          </div>

          <div class="trade-roster-list">
            ${partnerPlayers
              .map(
                (p) => `
                <button class="trade-asset-chip ${receivePlayerIds.has(p.id) ? 'selected' : ''}" data-recv-player="${escapeHtml(p.id)}">
                  <span class="asset-ovr">${p.ovr}</span>
                  <div>
                    <strong class="display" style="font-size:15.5px;">#${p.num} ${escapeHtml(p.nameCn)}</strong>
                    <div style="font-size:11px;opacity:0.78;">${escapeHtml(p.pos)} · ${p.age}岁 · POT ${p.potential}</div>
                  </div>
                  <span class="asset-sal">${formatSalary(p.salary)}</span>
                  <span class="num" style="font-size:11px;opacity:.7;">${p.contractYears}Y</span>
                </button>`
              )
              .join('')}
          </div>

          <div style="margin-top:12px;padding-top:10px;border-top:2px solid var(--ink-row);">
            <div class="num" style="font-size:12px;color:var(--accent);letter-spacing:0.08em;">对方选秀权 DRAFT PICKS</div>
            <div class="pick-chip-grid">
              ${
                partnerPicks.length
                  ? partnerPicks
                      .map((pk) => {
                        const lbl = pk.label || `${pk.year} R${pk.round} (${pk.originTeamName || pk.originTeamId || ''})`;
                        return `<button class="pick-chip ${receivePickIds.has(pk.id) ? 'selected' : ''}" data-recv-pick="${escapeHtml(pk.id)}">${escapeHtml(lbl)}</button>`;
                      })
                      .join('')
                  : '<span style="font-size:12px;color:var(--ink-muted);">暂无可交易选秀权</span>'
              }
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderFreeAgencyTab() {
    const freeAgents = (market?.freeAgents || market?.free_agents || []).map(normalizePlayer);
    const userPlayers = getTeamPlayers(getUserTeamObj());
    const userBench = userPlayers.filter((p) => !p.isStarter);

    return `
      <div class="ink-dock" style="padding:14px 18px;margin-bottom:16px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <strong class="display" style="font-size:20px;color:var(--accent);">自由球员签约厅 // FREE AGENCY WIRE</strong>
          <div style="font-size:13px;color:var(--ink-muted);">球队当前大名单 ${userPlayers.length} / ${CBA_RULES.maxRosterSize} 人；满员时可选择裁掉一名替补直接签约。</div>
        </div>
        <div class="waive-slot">
          <select id="fa-waive-select" class="comic-select" aria-label="可选裁员名额"
            data-select-variant="ink" data-select-badge="裁员" data-select-tone="red"
            data-select-menu-title="WAIVE SLOT · 可选裁员名额">
            <option value="" data-meta="保留阵容" data-sub="名单未满 ${CBA_RULES.maxRosterSize} 人可直接签约">不裁员（直接签约）</option>
            ${userBench
              .map(
                (p) =>
                  `<option value="${escapeHtml(p.id)}" ${waiveTargetId === p.id ? 'selected' : ''}
                    data-meta="${escapeHtml(p.pos)} · ${formatSalary(p.salary)}"
                    data-sub="OVR ${p.ovr} · ${p.age}岁 · 合同 ${p.contractYears}年">#${escapeHtml(p.num)} ${escapeHtml(p.nameCn)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      ${
        freeAgents.length
          ? `<div class="fa-grid">
              ${freeAgents
                .map(
                  (p) => `
                  <div class="fa-card">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                      <div>
                        <span class="num" style="background:var(--accent);color:var(--ink);padding:2px 7px;font-size:12px;">${escapeHtml(p.pos)}</span>
                        <strong class="display" style="font-size:21px;margin-left:6px;">${escapeHtml(p.nameCn)}</strong>
                        <div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">${p.age}岁 · 潜力 ${p.potential} · 特技【${escapeHtml(p.trait)}】</div>
                      </div>
                      <div class="num" style="font-size:32px;line-height:0.9;color:var(--accent);">${p.ovr}</div>
                    </div>
                    <div class="card-stat-strip" style="border-top-color:var(--ink-row);">
                      ${p.stats.map((s) => `<div class="card-stat-cell"><strong>${s.val}</strong><span>${escapeHtml(s.key)}</span></div>`).join('')}
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px;">
                      <span class="num" style="font-size:16px;color:var(--paper);">要价 ${formatSalary(p.salary)}</span>
                      <button class="btn-paper" data-sign-fa="${escapeHtml(p.id)}" style="padding:7px 13px;font-size:14.5px;">✍ 立即签约</button>
                    </div>
                  </div>`
                )
                .join('')}
            </div>`
          : `<div class="poster-empty-demo"><h3 class="extruded-wordmark gold">FREE AGENCY CLEARED!!</h3><div class="poster-empty-banner">当前自由市场已无待签球员，请推进赛季日历刷新球探名单</div></div>`
      }
    `;
  }

  function render() {
    if (!market) return;
    root.innerHTML = `
      <div class="section-header-row">
        <div>
          <h1 class="extruded-wordmark section-heading">TRADE DESK // NBA 交易与自由市场</h1>
        </div>
        <div class="para-tabs">
          <button class="para-tab ${tab === 'trade' ? 'active' : ''}" data-trade-tab="trade">NBA CBA 交易谈判桌</button>
          <button class="para-tab ${tab === 'fa' ? 'active' : ''}" data-trade-tab="fa">自由球员签约厅 (${(market.freeAgents || market.free_agents || []).length})</button>
        </div>
      </div>
      ${tab === 'trade' ? renderTradeTab() : renderFreeAgencyTab()}
    `;

    root.querySelectorAll('[data-trade-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.tradeTab;
        render();
      });
    });

    if (tab === 'trade') {
      root.querySelector('#trade-partner-select')?.addEventListener('change', (ev) => {
        partnerId = ev.target.value;
        receivePlayerIds.clear();
        receivePickIds.clear();
        evaluation = null;
        runEvaluate();
      });

      root.querySelectorAll('[data-send-player]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.sendPlayer;
          if (sendPlayerIds.has(id)) sendPlayerIds.delete(id);
          else sendPlayerIds.add(id);
          runEvaluate();
        });
      });

      root.querySelectorAll('[data-recv-player]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.recvPlayer;
          if (receivePlayerIds.has(id)) receivePlayerIds.delete(id);
          else receivePlayerIds.add(id);
          runEvaluate();
        });
      });

      root.querySelectorAll('[data-send-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.sendPick;
          if (sendPickIds.has(id)) sendPickIds.delete(id);
          else sendPickIds.add(id);
          runEvaluate();
        });
      });

      root.querySelectorAll('[data-recv-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.recvPick;
          if (receivePickIds.has(id)) receivePickIds.delete(id);
          else receivePickIds.add(id);
          runEvaluate();
        });
      });

      root.querySelector('#trade-eval-btn')?.addEventListener('click', () => runEvaluate());
      root.querySelector('#trade-clear-btn')?.addEventListener('click', () => {
        clearPackage();
        render();
      });

      root.querySelector('#trade-counter-btn')?.addEventListener('click', () => {
        const co = evaluation?.counterOffer;
        if (!co) return;
        sendPlayerIds = new Set(co.sendPlayerIds || [...sendPlayerIds]);
        receivePlayerIds = new Set(co.receivePlayerIds || [...receivePlayerIds]);
        sendPickIds = new Set(co.sendPickIds || [...sendPickIds]);
        receivePickIds = new Set(co.receivePickIds || [...receivePickIds]);
        runEvaluate();
      });

      root.querySelector('#trade-execute-btn')?.addEventListener('click', async (ev) => {
        const partner = getPartnerTeam();
        if (!partner || executing) return;
        const rect = ev.currentTarget.getBoundingClientRect();
        executing = true;
        render();
        try {
          const res = await api.executeTrade({
            partnerTeamId: partner.id,
            sendPlayerIds: [...sendPlayerIds],
            receivePlayerIds: [...receivePlayerIds],
            sendPickIds: [...sendPickIds],
            receivePickIds: [...receivePickIds],
          });
          executing = false;
          if (res?.success !== false) {
            clearPackage();
            market = await api.getTradeMarket();
            ctx.refreshLeagueState().catch(() => {});
            showStamp('approved', '交易达成!!');
            triggerComicPop('重磅官宣 · 交易生效!!', rect);
          } else {
            showStamp('rejected', '报价遭拒!');
          }
        } catch (err) {
          executing = false;
          showStamp('rejected', '报价遭拒!');
          triggerComicPop(err.message, rect, 'red');
        }
      });
    } else {
      root.querySelector('#fa-waive-select')?.addEventListener('change', (ev) => {
        waiveTargetId = ev.target.value;
      });
      root.querySelectorAll('[data-sign-fa]').forEach((btn) => {
        btn.addEventListener('click', async (ev) => {
          const rect = ev.currentTarget.getBoundingClientRect();
          const playerId = btn.dataset.signFa;
          try {
            await api.signFreeAgent({
              playerId,
              waivePlayerId: waiveTargetId || undefined,
            });
            waiveTargetId = '';
            market = await api.getTradeMarket();
            ctx.refreshLeagueState().catch(() => {});
            triggerComicPop('自由球员签约成功!!', rect);
            render();
          } catch (err) {
            triggerComicPop(err.message, rect, 'red');
          }
        });
      });
    }
    enhanceComicSelects(root);
  }

  async function mount(target) {
    try {
      await ctx.watch(['market'], (data) => {
        market = data;
        const others = getOtherTeams();
        if (target) {
          const partner = others.find((team) => team.id === target.teamId);
          if (partner && getTeamPlayers(partner).some((p) => p.id === target.playerId)) {
            tab = 'trade';
            if (partnerId !== partner.id) {
              receivePlayerIds.clear();
              receivePickIds.clear();
            }
            partnerId = partner.id;
            receivePlayerIds.add(target.playerId);
            evaluation = stampBanner = null;
            target = null;
          }
        }
        if (!partnerId && others.length) partnerId = others[0].id;
        render();
      });
    } catch (err) {
      root.innerHTML = `<div class="ink-dock comic-status-card"><h2 class="display" style="color:var(--accent);">加载交易市场失败</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
  }

  return { mount, unmount() {} };
}
