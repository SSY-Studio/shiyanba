// ============================================================================
// COURT BOSS // Main Application Shell, Navigation & Full-Stack State Bridge
// ============================================================================

import './styles/tokens.css';
import './styles/components.css';
import './styles/views.css';

import { api, connectOnlineSocket, ONLINE_TOKEN_KEY, setOnlineToken, clearOnlineToken } from './api/client.js';
import { courtSfx } from './audio/courtSoundEngine.js';
import { createLobbyView, mountParallaxStage, warmLobbyCards } from './views/lobbyView.js';
import { escapeHtml, normalizeTeam, triggerComicCutin, triggerComicPop } from './views/coreHelpers.js';

const loaders = {
  classic: () => import('./views/classicView.js'),
  tactics: () => import('./views/tacticsView.js'),
  cards: () => import('./views/cardsView.js'),
  trade: () => import('./views/tradeView.js'),
  analytics: () => import('./views/analyticsView.js'),
  pass: () => import('./views/passView.js'),
  prematch: () => import('./views/prematchView.js'),
  live: () => import('./views/liveMatchView.js'),
};
const modules = new Map();
function load(id) {
  if (!modules.has(id)) {
    modules.set(id, loaders[id]().catch((err) => {
      modules.delete(id);
      throw err;
    }));
  }
  return modules.get(id);
}

function prefetch(id) {
  if (document.body.classList.contains('is-auth-gated')) return;
  if (id === 'live') load(id).then(view => view.preloadPlayerAssets()).catch(() => {});
  else if (loaders[id]) load(id).catch(() => {});
  api.prefetchView(id).catch(() => {});
}

function warmOnIntent(button, id) {
  const warm = () => prefetch(id);
  button?.addEventListener('pointerenter', warm);
  button?.addEventListener('focus', warm);
}

// A stationary pointer can keep :hover on a button after a programmatic switch.
function muteNavHover(btn, muted) {
  btn.style.setProperty('--accent', muted ? 'var(--paper)' : '');
  btn.style.setProperty('--ink-row', muted ? 'transparent' : '');
}

const ROUTE_THEMES = {
  lobby: 'crimson',
  classic: 'indigo',
  prematch: 'crimson',
  live: 'indigo',
  tactics: 'emerald',
  cards: 'cobalt',
  trade: 'slate',
  analytics: 'indigo',
  pass: 'amber',
};

function normalizeViewId(id) {
  return id === 'online' ? 'classic' : id;
}

function mountGlobalDareModal(modalEl) {
  let fuseEl = modalEl.querySelector('#dare-fuse');
  const clockEl = modalEl.querySelector('#dare-clock');
  const titleEl = modalEl.querySelector('#dare-title');
  const descEl = modalEl.querySelector('#dare-desc');
  const rewardEl = modalEl.querySelector('#dare-reward');
  const riskEl = modalEl.querySelector('#dare-risk');
  const acceptBtn = modalEl.querySelector('#dare-accept-btn');
  const declineBtn = modalEl.querySelector('#dare-decline-btn');

  let onDecision = null;
  let expireTimer = null;

  const close = () => {
    modalEl.classList.remove('open');
    if (expireTimer) {
      clearTimeout(expireTimer);
      expireTimer = null;
    }
    onDecision = null;
  };

  const open = (darePayload, cb) => {
    onDecision = cb;
    const dur = Math.max(5, Number(darePayload?.durationSec ?? 15));
    clockEl.textContent = darePayload?.clock || 'Q4 · CLUTCH TIMEOUT CHALLENGE';
    titleEl.textContent = darePayload?.title || '决胜暂停豪赌!!';
    descEl.textContent =
      darePayload?.description ||
      '对手已摆出双人包夹封死核心！是否下达【极限快打 + 底角冷箭绝杀】豪赌指令？';
    rewardEl.textContent = darePayload?.rewardText || '全队命中率与士气飙升 +15%';
    riskEl.textContent = darePayload?.riskText || '若失手则体能骤降并消耗关键暂停';

    const clone = fuseEl.cloneNode(true);
    clone.style.setProperty('--duration', `${dur}s`);
    fuseEl.parentNode.replaceChild(clone, fuseEl);
    fuseEl = clone;

    modalEl.classList.add('open');

    if (expireTimer) clearTimeout(expireTimer);
    expireTimer = setTimeout(() => {
      const fn = onDecision;
      close();
      fn?.(false);
    }, dur * 1000);
  };

  acceptBtn.addEventListener('click', () => {
    const fn = onDecision;
    close();
    triggerComicCutin({
      mainText: '孤注一掷 · 豪赌指令生效!!',
      kickerText: 'TIMEOUT DARE ACCEPTED // CLUTCH OVERDRIVE',
      side: 'home',
    });
    fn?.(true);
  });

  declineBtn.addEventListener('click', () => {
    const fn = onDecision;
    close();
    triggerComicPop('稳健控场部署!');
    fn?.(false);
  });

  return { open, close };
}

function createChallengeBanner(ctx) {
  const pending = new Map();
  const banner = document.createElement('aside');
  banner.className = 'site-challenge';
  banner.setAttribute('aria-live', 'polite');
  banner.innerHTML = `<strong></strong><button class="btn-racing">查看约战</button>
    <button class="btn-paper">拒绝</button>`;
  const [view, reject] = banner.querySelectorAll('button');
  view.onclick = () => ctx.navigate('online');
  reject.onclick = async () => {
    const id = pending.keys().next().value;
    if (!id) return;
    reject.disabled = true;
    try {
      await api.onlineRespondChallenge(id, false);
      pending.delete(id);
      render();
    } catch (err) {
      if (pending.has(id)) triggerComicPop(err.message, null, 'red');
    } finally {
      reject.disabled = false;
    }
  };

  function render() {
    const invite = pending.values().next().value;
    if (!invite || ctx.inOnlineView()) return banner.remove();
    banner.querySelector('strong').textContent = '⚡ ' + invite.challengerClub + ' 向你发起挑战！';
    if (!banner.isConnected) document.body.appendChild(banner);
  }

  return {
    render,
    clear() {
      pending.clear();
      banner.remove();
    },
    onChallengeIncoming(payload) {
      const challenge = payload.challenge ?? payload;
      if (!ctx.inOnlineView() && !pending.has(challenge.id)) courtSfx.challengeIncoming();
      pending.set(challenge.id, challenge);
      render();
    },
    onChallengeResolved({ challengeId }) {
      pending.delete(challengeId);
      render();
    },
  };
}

function bootstrap() {
  courtSfx.attachGlobalUiListeners();
  const navBtns = document.querySelectorAll('.nav-btn[data-view]');
  const panels = document.querySelectorAll('.view-panel[data-view]');
  const dayLabel = document.querySelector('#topbar-day-label');
  const recLabel = document.querySelector('#topbar-record-label');
  const liveCtaBtn = document.querySelector('#topbar-live-cta');
  const brandBtn = document.querySelector('#brand-home-btn');
  const clubPill = document.querySelector('#topbar-club-pill');

  let inspectModal;
  const dareModal = mountGlobalDareModal(document.querySelector('#dare-modal'));

  const authCover = document.querySelector('#auth-cover');
  const userGroup = document.querySelector('#topbar-user-group');
  const logoutBtn = document.querySelector('#topbar-logout-btn');
  let authCoverActive = false;
  let stopCoverParallax = null;
  let appBooted = false;
  let currentView = null;
  let leagueState = null;
  let onlineUser = null;
  let navToken = 0;
  let activeToken = 0;
  let loadingView = false;
  let idleScheduled = false;

  function syncTopbar(state) {
    if (!state) return;
    const uid = state.userTeamId || 'crimson_flame';
    const our =
      (state.standings || []).find((t) => (t.id || t.teamId) === uid) ||
      (state.teams || []).find((t) => t.id === uid);
    const nt = normalizeTeam(our);
    if (dayLabel) dayLabel.textContent = `S${state.season ?? 4} · DAY ${state.day ?? 1}`;
    if (recLabel && nt) recLabel.textContent = `${nt.wins}W - ${nt.losses}L`;
  }

  function syncClubPill(user) {
    userGroup.hidden = clubPill.hidden = logoutBtn.hidden = !user;
    if (!user) {
      clubPill.replaceChildren();
      clubPill.title = '前往联机对战大厅';
      return;
    }
    const name = user.clubName ?? user.club_name ?? user.name ?? '俱乐部';
    const coach = user.coachName ?? user.coach_name;
    const isAdmin = Boolean(user.isAdmin ?? user.is_admin);
    const pts = Number(user.points ?? 0);
    const identity = `${isAdmin ? '★' : '●'} ${name}${coach ? ' · ' + coach : ''}`;
    clubPill.title = `${identity} ${pts}PT · 前往联机对战大厅`;
    clubPill.classList.toggle('is-admin', isAdmin);
    clubPill.innerHTML = `<span><span class="pill-name">${escapeHtml(identity)}</span> <b>${pts}PT</b></span>`;
  }

  function openAuthCover(message = '', retry = false) {
    courtSfx.setScene('auth');
    document.body.classList.add('is-auth-gated');
    document.body.dataset.theme = 'crimson';
    authCoverActive = true;
    authCover.innerHTML = `
      <div class="cover-stage">
        <div id="cover-layer-wordmark">
          <h1 class="extruded-wordmark">燃篮主帅<span>COURT BOSS '96</span></h1>
          <div class="cover-banner">LNSY 3D 校园篮球教练联机联赛</div>
          <div class="cover-issue">INVITE ONLY <b>// S4 ONLINE</b></div>
        </div>
        <div id="cover-layer-hero"><img src="/assets/coach-full.webp" fetchpriority="high" alt="燃篮主帅主教练"></div>
        <div id="cover-layer-prop"><img src="/assets/prop-ball.webp" alt="赛璐璐篮球"></div>
        <span class="sticker-tag">🔥 实名球队 · 真人实时 PvP · 离线 AI 守擂!!</span>
      </div>
      <section class="ink-dock auth-dock">
        <h2>主帅通道 <button type="button" class="sound-control" data-court-sound></button></h2>
        <nav class="para-tabs" aria-label="球队账号">
          <button type="button" class="para-tab" data-auth="login">球队登录</button>
          <button type="button" class="para-tab" data-auth="register">邀请码注册</button>
        </nav>
        <form></form>
      </section>`;
    authCover.hidden = false;
    courtSfx.syncButtons();
    window.scrollTo(0, 0);
    stopCoverParallax?.();
    stopCoverParallax = mountParallaxStage({
      wordmarkEl: authCover.querySelector('#cover-layer-wordmark'),
      heroEl: authCover.querySelector('#cover-layer-hero'),
      propEl: authCover.querySelector('#cover-layer-prop'),
      heroTilt: -2.4,
    });

    const tabs = authCover.querySelectorAll('[data-auth]');
    const form = authCover.querySelector('form');
    function showForm(mode) {
      if (form.dataset.mode === mode) return;
      const register = mode === 'register';
      const name = form.elements.clubName?.value ?? '';
      form.dataset.mode = mode;
      for (const tab of tabs) {
        const active = tab.dataset.auth === mode;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-pressed', String(active));
      }
      form.innerHTML = `
        ${register ? `
          <label>球队名<input name="clubName" required minlength="2" maxlength="16" autocomplete="username" placeholder="起一个响亮的球队名 (2-16字)"></label>
          <label>教练名<input name="coachName" required minlength="2" maxlength="16" autocomplete="nickname" placeholder="你的教练大名 (2-16字)"></label>
          <label>密码<input type="password" name="password" required minlength="4" maxlength="40" autocomplete="new-password" placeholder="设置登录密码 (至少4位)"></label>
          <label>邀请码<input name="inviteCode" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="输入管理员发放的邀请码 CB-XXXX-XXXX"></label>
          <p>凭球馆管理员发放的邀请码建队注册；球队名与教练名将同步展示在全站球馆与实时战报中。</p>` : `
          <label>球队名<input name="clubName" required autocomplete="username" placeholder="输入注册时的球队名"></label>
          <label>密码<input type="password" name="password" required autocomplete="current-password" placeholder="输入球队密码"></label>`}
        <p class="auth-error" role="alert" hidden></p>
        <button type="submit" class="btn-racing">${register ? '凭邀请码建队注册 →' : '登录球馆 →'}</button>`;
      form.elements.clubName.value = name;
    }
    function showError(text) {
      const strip = form.querySelector('.auth-error');
      strip.textContent = text;
      strip.hidden = !text;
    }
    function setBusy(busy) {
      form.setAttribute('aria-busy', String(busy));
      for (const button of authCover.querySelectorAll('button')) button.disabled = busy;
    }
    for (const tab of tabs) tab.onclick = () => showForm(tab.dataset.auth);
    showForm('login');
    showError(message);
    if (retry) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn-ink-outline';
      button.textContent = '重试恢复登录';
      button.onclick = () => {
        setBusy(true);
        restoreSession();
      };
      form.append(button);
    }
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (form.getAttribute('aria-busy') === 'true') return;
      const { clubName: name, coachName, password, inviteCode } = form.elements;
      const clubName = name.value.trim();
      showError('');
      setBusy(true);
      try {
        const res = form.dataset.mode === 'register'
          ? await api.onlineRegister({ clubName, coachName: coachName.value.trim(), password: password.value,
            inviteCode: inviteCode.value.trim().toUpperCase() })
          : await api.onlineLogin({ clubName, password: password.value });
        if (!res?.token || !res.user) throw new Error('登录信息不完整，请重试。');
        setOnlineToken(res.token);
        ctx.setOnlineUser(res.user);
        courtSfx.uiBig();
        unlockApp();
        triggerComicPop('欢迎执教 ' + res.user.clubName + '！');
      } catch (error) {
        showError(error instanceof TypeError ? '无法连接球馆，请检查网络后重试。' : error.message);
      } finally {
        setBusy(false);
      }
    };
  }

  function unlockApp() {
    if (appBooted || !ctx.getOnlineUser()) return;
    stopCoverParallax?.();
    stopCoverParallax = null;
    authCover.hidden = true;
    authCover.replaceChildren();
    authCoverActive = false;
    appBooted = true;
    ctx.presence = connectOnlineSocket({
      onChallengeIncoming: challenges.onChallengeIncoming,
      onChallengeResolved: challenges.onChallengeResolved,
      onClose({ code }) {
        challenges.clear();
        if ([4001, 4003, 4401, 4403].includes(code)) ctx.logoutOnline('登录已失效，请重新登录。');
      },
    }, { presence: true });
    document.body.classList.remove('is-auth-gated');
    routeFromHash();
    if (location.hash !== '#lobby') ctx.refreshLeagueState().catch(() => {});
  }

  async function restoreSession() {
    if (!api.getOnlineToken()) return openAuthCover();
    try {
      if (await ctx.refreshOnlineUser()) return unlockApp();
      openAuthCover('登录已失效，请重新登录。');
    } catch {
      openAuthCover('无法连接球馆，请重试或重新登录。', true);
    }
  }

  const ctx = {
    inOnlineView: () => currentView === 'classic',
    getOnlineUser: () => onlineUser,
    setOnlineUser(next) {
      onlineUser = next || null;
      syncClubPill(onlineUser);
    },
    logoutOnline(message = '') {
      ctx.presence?.close();
      ctx.presence = null;
      challenges.clear();
      api.onlineLogout().catch(() => {});
      clearOnlineToken();
      // Retire pending navigation, data callbacks and the current room before relocking.
      activeToken = ++navToken;
      loadingView = false;
      views[currentView]?.unmount?.();
      currentView = null;
      inspectModal?.close();
      dareModal.close();
      ctx.setOnlineUser(null);
      appBooted = false;
      idleScheduled = false;
      panels.forEach((panel) => panel.classList.remove('active'));
      openAuthCover(message);
    },
    async refreshOnlineUser() {
      const token = api.getOnlineToken();
      if (!token) {
        ctx.setOnlineUser(null);
        return null;
      }
      try {
        const res = await api.onlineMe();
        if (token === api.getOnlineToken()) ctx.setOnlineUser(res?.user || null);
        return onlineUser;
      } catch (err) {
        if (err.status !== 401 && err.status !== 403) throw err;
        if (token === api.getOnlineToken()) {
          clearOnlineToken();
          ctx.setOnlineUser(null);
        }
        return null;
      }
    },
    getLeagueState: () => leagueState,
    setLeagueState(next) {
      leagueState = next;
      syncTopbar(next);
    },
    async refreshLeagueState() {
      const data = await api.getLeagueState();
      if (api.getCached(api.urls.league) === data) ctx.setLeagueState(data);
      return data;
    },
    getRosterData: () => api.getRoster(),
    warmOnIntent,
    prefetch,
    // Keep the visible screen receiving data until the next module is ready.
    isCurrent({ cancelOnNavigate = false } = {}) {
      const token = activeToken;
      return () => activeToken === token && !(cancelOnNavigate && loadingView);
    },
    // Publish grouped inputs as soon as all are present, synchronously on a warm visit.
    watch(keys, paint) {
      const current = ctx.isCurrent();
      const values = new Map();
      return Promise.all(keys.map((key) => api.swr(api.urls[key], (data) => {
        if (!current()) return;
        if (key === 'league') ctx.setLeagueState(data);
        values.set(key, data);
        if (values.size === keys.length) paint(...keys.map((k) => values.get(k)));
      }))).catch((err) => {
        if (current()) throw err;
      });
    },
    async inspectPlayer(player) {
      const current = ctx.isCurrent({ cancelOnNavigate: true });
      try {
        const cards = await load('cards');
        if (!current()) return;
        inspectModal ??= cards.mountInspectModal(document.querySelector('#inspect-modal'), ctx);
        inspectModal.open(player);
      } catch (err) {
        triggerComicPop(err.message, null, 'red');
      }
    },
    closeDareModal: dareModal.close,
    openDareModal(payload, cb) {
      dareModal.open(payload, cb);
    },
    navigate(viewId, arg = null) {
      switchView(viewId, arg);
    },
    openPrematch(opponentId = null) {
      switchView('prematch', opponentId);
    },
    launchMatch(matchOpts) {
      return switchView('live', matchOpts);
    },
    launchLiveMatch(matchOpts) {
      switchView('live', matchOpts);
    },
    exitLiveToLobby() {
      switchView('lobby');
    },
    exitLiveToOnline() {
      switchView('classic');
    },
    exitLiveToAnalytics(matchId, isClassic = false) {
      switchView('analytics', isClassic ? { matchId, isClassic } : matchId);
    },
  };

  const challenges = createChallengeBanner(ctx);
  const views = {
    lobby: createLobbyView(document.querySelector('#view-lobby'), ctx),
  };

  async function switchView(rawId, arg = null) {
    if (!appBooted || authCoverActive || !onlineUser) return;
    const id = normalizeViewId(rawId);
    const token = ++navToken;
    try {
      if (!views[id]) {
        loadingView = true;
        const module = await load(id);
        if (token !== navToken) return;
        const name = id === 'live' ? 'LiveMatch' : id[0].toUpperCase() + id.slice(1);
        views[id] = module['create' + name + 'View'](document.querySelector('#view-' + id), ctx);
      }
      loadingView = false;
      inspectModal?.close();
      views[currentView]?.unmount?.();
      const targetHash = id === 'classic'
        ? (rawId === 'classic' && location.hash === '#classic' ? '#classic' : '#online') : '#' + id;
      if (location.hash !== targetHash) {
        const method = currentView === 'live' || !location.hash ? 'replaceState' : 'pushState';
        history[method](null, '', targetHash);
      }
      activeToken = token;
      currentView = id;
      challenges.render();
      courtSfx.setScene(id);
      courtSfx.syncButtons();
      navBtns.forEach((btn) => {
        const active = btn.dataset.view === id;
        btn.classList.toggle('active', active);
        if (!active && btn === document.activeElement) btn.blur();
        muteNavHover(btn, !active && btn.matches(':hover'));
      });
      panels.forEach((p) => p.classList.toggle('active', p.dataset.view === id));
      document.body.dataset.theme = ROUTE_THEMES[id];
      window.scrollTo({ top: 0, behavior: 'instant' });
      await views[id].mount(arg);
      if (token !== navToken || id !== 'lobby' || idleScheduled) return;
      idleScheduled = true;
      const warm = () => {
        if (currentView !== 'lobby' || navigator.connection?.saveData) return;
        for (const view of ['cards', 'classic']) load(view).catch(() => {});
      };
      if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 1800 });
      else setTimeout(warm, 900);
    } catch (err) {
      if (token === navToken) {
        loadingView = false;
        triggerComicPop('页面加载失败，请重试', null, 'red');
      }
      console.error(err);
    }
  }

  navBtns.forEach((btn) => {
    warmOnIntent(btn, btn.dataset.view);
    btn.addEventListener('pointerleave', () => muteNavHover(btn, false));
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  warmOnIntent(liveCtaBtn, 'prematch');
  warmOnIntent(clubPill, 'classic');
  clubPill.addEventListener('click', () => switchView('online'));
  logoutBtn.addEventListener('click', () => ctx.logoutOnline());

  brandBtn?.addEventListener('click', () => switchView('lobby'));
  brandBtn?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      switchView('lobby');
    }
  });

  liveCtaBtn?.addEventListener('click', () => {
    switchView('prematch');
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      inspectModal?.close();
      dareModal.close();
    }
  });

  function routeFromHash() {
    const raw = location.hash.slice(1);
    const id = normalizeViewId(raw);
    // An unqualified live URL has no running match to attach to.
    switchView(id !== 'live' && Object.hasOwn(ROUTE_THEMES, id) ? id : 'lobby');
  }
  window.addEventListener('hashchange', () => {
    if (!authCoverActive && ctx.getOnlineUser()) routeFromHash();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === ONLINE_TOKEN_KEY || (event.key === null && onlineUser)) location.reload();
  });
  window.addEventListener('pagehide', () => ctx.presence?.close());
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });
  restoreSession();
  if (!location.hash || location.hash === '#lobby') warmLobbyCards();
}

document.addEventListener('DOMContentLoaded', bootstrap);
