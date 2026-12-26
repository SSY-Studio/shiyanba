// ============================================================================
// COURT BOSS // Main Application Shell, Navigation & Full-Stack State Bridge
// ============================================================================

import './styles/tokens.css';
import './styles/components.css';
import './styles/views.css';

import { api } from './api/client.js';
import { createLobbyView } from './views/lobbyView.js';
import { normalizeTeam, triggerComicCutin, triggerComicPop } from './views/coreHelpers.js';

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
  if (loaders[id]) load(id).catch(() => {});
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

function bootstrap() {
  const navBtns = document.querySelectorAll('.nav-btn[data-view]');
  const panels = document.querySelectorAll('.view-panel[data-view]');
  const dayLabel = document.querySelector('#topbar-day-label');
  const recLabel = document.querySelector('#topbar-record-label');
  const liveCtaBtn = document.querySelector('#topbar-live-cta');
  const brandBtn = document.querySelector('#brand-home-btn');

  let inspectModal;
  const dareModal = mountGlobalDareModal(document.querySelector('#dare-modal'));

  let currentView = 'lobby';
  let leagueState = null;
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

  const ctx = {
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
    exitLiveToAnalytics(matchId, isClassic = false) {
      switchView('analytics', isClassic ? { matchId, isClassic } : matchId);
    },
  };

  const views = {
    lobby: createLobbyView(document.querySelector('#view-lobby'), ctx),
  };

  async function switchView(id, arg = null) {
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
      if (location.hash !== '#' + id) {
        const method = currentView === 'live' || !location.hash ? 'replaceState' : 'pushState';
        history[method](null, '', '#' + id);
      }
      activeToken = token;
      currentView = id;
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
      const warm = () => ['tactics', 'cards', 'trade', 'analytics', 'pass', 'prematch'].forEach(prefetch);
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
    const id = location.hash.slice(1);
    // An unqualified live URL has no running match to attach to.
    switchView(id !== 'live' && Object.hasOwn(ROUTE_THEMES, id) ? id : 'lobby');
  }
  window.addEventListener('hashchange', routeFromHash);
  routeFromHash();
  if (location.hash !== '#lobby') ctx.refreshLeagueState().catch(() => {});
}

document.addEventListener('DOMContentLoaded', bootstrap);
