// ============================================================================
// COURT BOSS // Main Application Shell, Navigation & Full-Stack State Bridge
// ============================================================================

import './styles/tokens.css';
import './styles/components.css';
import './styles/views.css';
import './styles/match-hud.css';

import { api } from './api/client.js';
import { createLobbyView } from './views/lobbyView.js';
import { createPrematchView } from './views/prematchView.js';
import { createLiveMatchView } from './views/liveMatchView.js';
import { createTacticsView } from './views/tacticsView.js';
import { createCardsView, mountInspectModal } from './views/cardsView.js';
import { createTradeView } from './views/tradeView.js';
import { createAnalyticsView } from './views/analyticsView.js';
import { createPassView } from './views/passView.js';
import { normalizeTeam, triggerComicCutin, triggerComicPop } from './views/helpers.js';

const ROUTE_THEMES = {
  lobby: 'crimson',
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

  const inspectModal = mountInspectModal(document.querySelector('#inspect-modal'));
  const dareModal = mountGlobalDareModal(document.querySelector('#dare-modal'));

  let currentView = 'lobby';
  let leagueState = null;
  let rosterCache = null;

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
      leagueState = data;
      syncTopbar(data);
      return data;
    },
    async getRosterData(force = false) {
      if (!force && rosterCache) return rosterCache;
      rosterCache = await api.getRoster();
      return rosterCache;
    },
    invalidateRoster() {
      rosterCache = null;
    },
    inspectPlayer(player) {
      inspectModal.open(player);
    },
    openDareModal(payload, cb) {
      dareModal.open(payload, cb);
    },
    navigate(viewId, arg = null) {
      switchView(viewId, arg);
    },
    openPrematch(opponentId = null) {
      switchView('prematch', opponentId);
    },
    launchLiveMatch(matchOpts) {
      switchView('live', matchOpts);
    },
    exitLiveToLobby() {
      switchView('lobby');
    },
    exitLiveToAnalytics(matchId) {
      switchView('analytics', matchId);
    },
  };

  const views = {
    lobby: createLobbyView(document.querySelector('#view-lobby'), ctx),
    prematch: createPrematchView(document.querySelector('#view-prematch'), ctx),
    live: createLiveMatchView(document.querySelector('#view-live'), ctx),
    tactics: createTacticsView(document.querySelector('#view-tactics'), ctx),
    cards: createCardsView(document.querySelector('#view-cards'), ctx),
    trade: createTradeView(document.querySelector('#view-trade'), ctx),
    analytics: createAnalyticsView(document.querySelector('#view-analytics'), ctx),
    pass: createPassView(document.querySelector('#view-pass'), ctx),
  };

  async function switchView(nextViewId, arg = null) {
    if (views[currentView] && currentView !== nextViewId) {
      views[currentView].unmount?.();
    }
    currentView = nextViewId;

    navBtns.forEach((b) => b.classList.toggle('active', b.dataset.view === nextViewId));
    panels.forEach((p) => p.classList.toggle('active', p.dataset.view === nextViewId));
    document.body.dataset.theme = ROUTE_THEMES[nextViewId] || 'crimson';
    window.scrollTo({ top: 0, behavior: 'instant' });

    await views[nextViewId]?.mount(arg);
  }

  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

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
      inspectModal.close();
      dareModal.close();
    }
  });

  // Boot directly into Lobby with real SQLite league state
  switchView('lobby');
}

document.addEventListener('DOMContentLoaded', bootstrap);
