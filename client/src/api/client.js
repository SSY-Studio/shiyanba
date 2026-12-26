// ============================================================================
// COURT BOSS // REST & WebSocket Full-Stack Client (shared/protocol.js)
// ============================================================================

import { API_ENDPOINTS, WS_SERVER_EVENTS, WS_CLIENT_COMMANDS } from '@shared/protocol.js';

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || `HTTP ${res.status} ${res.statusText}`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

const cache = new Map();
const inflight = new Map();
const urls = {
  league: API_ENDPOINTS.LEAGUE_STATE,
  catalog: API_ENDPOINTS.CATALOG_24,
  roster: API_ENDPOINTS.ROSTER_GET,
  market: API_ENDPOINTS.TRADE_MARKET,
  history: API_ENDPOINTS.MATCH_LIST,
  report: (id) => API_ENDPOINTS.MATCH_REPORT.replace(':matchId', encodeURIComponent(id)),
  scout: (id) => API_ENDPOINTS.SCOUT_OPPONENT.replace(':teamId', encodeURIComponent(id)),
};

function invalidate(...keys) {
  if (!keys.length) {
    cache.clear();
    inflight.clear();
  }
  for (const key of keys) {
    cache.delete(key);
    inflight.delete(key);
  }
}

function get(url, { force = false, maxAgeMs = 15000 } = {}) {
  const hit = cache.get(url);
  if (!force && hit && Date.now() - hit.ts < maxAgeMs) return Promise.resolve(hit.data);
  if (inflight.has(url)) return inflight.get(url);

  const pending = request(url).then((data) => {
    // A mutation can retire this GET while its response is still in transit.
    if (inflight.get(url) === pending) cache.set(url, { data, ts: Date.now() });
    return data;
  }).finally(() => {
    if (inflight.get(url) === pending) inflight.delete(url);
  });
  inflight.set(url, pending);
  return pending;
}

function swr(url, onUpdate, { maxAgeMs = 0 } = {}) {
  const hit = cache.get(url);
  if (hit) {
    onUpdate(hit.data);
    if (Date.now() - hit.ts < maxAgeMs) return Promise.resolve(hit.data);
  }
  const refresh = get(url, { force: true }).then((data) => {
    if (cache.get(url)?.data === data && (!hit || JSON.stringify(hit.data) !== JSON.stringify(data))) {
      onUpdate(data);
    }
    return data;
  });
  if (!hit) return refresh;
  refresh.catch(() => {}); // Keep a usable cached screen on transient network errors.
  return Promise.resolve(hit.data);
}

async function post(url, body, keys) {
  const data = await request(url, { method: 'POST', body: JSON.stringify(body) });
  if (keys && data?.success !== false) invalidate(...keys);
  return data;
}

const roomUrl = (endpoint, id) => endpoint.replace(':roomId', encodeURIComponent(id));
const roomAction = (endpoint) => (id, body = {}) => post(roomUrl(endpoint, id), body);
const rosterKeys = [urls.roster, urls.league, urls.catalog];
const tradeKeys = [...rosterKeys, urls.market];
const matchKeys = [urls.history, urls.league];

export function nextOpponent(state) {
  const game = state?.nextGame;
  const uid = state?.userTeamId || 'crimson_flame';
  return game?.opponent?.id || game?.opponentId ||
    (game?.homeTeamId === uid ? game?.awayTeamId : game?.homeTeamId) ||
    state?.teams?.find((team) => team.id !== uid)?.id;
}

const primary = {
  lobby: [urls.league], tactics: [urls.roster], cards: [urls.catalog, urls.roster],
  trade: [urls.market], pass: [urls.league, urls.roster], prematch: [urls.league, urls.roster], analytics: [urls.history],
};

export const api = {
  urls,
  getCached: (endpoint) => cache.get(endpoint)?.data,
  swr,
  async prefetchView(viewId) {
    const keys = primary[viewId] || [];
    await Promise.all(keys.map((key) => get(key)));
    if (viewId === 'prematch') {
      const id = nextOpponent(cache.get(urls.league)?.data);
      if (id) await get(urls.scout(id));
    }
    if (viewId === 'analytics') {
      const history = cache.get(urls.history)?.data;
      const first = (history?.matches || history)?.[0];
      if (first) await get(urls.report(first.id ?? first.matchId));
    }
  },
  getLeagueState: (options) => get(urls.league, options),
  getCatalog24: (options) => get(urls.catalog, options),
  createClassicRoom: (body = {}) => post(API_ENDPOINTS.CLASSIC_ROOMS, body),
  getClassicRoom: (id) => request(roomUrl(API_ENDPOINTS.CLASSIC_ROOM, id)),
  submitClassicRps: roomAction(API_ENDPOINTS.CLASSIC_RPS),
  updateClassicConfig: roomAction(API_ENDPOINTS.CLASSIC_CONFIG),
  pickClassicPlayer: roomAction(API_ENDPOINTS.CLASSIC_PICK),
  stepClassicAi: roomAction(API_ENDPOINTS.CLASSIC_AI_STEP),
  quickDraftClassic: roomAction(API_ENDPOINTS.CLASSIC_QUICK_DRAFT),
  updateClassicLineup: roomAction(API_ENDPOINTS.CLASSIC_LINEUP),
  startClassicMatch: roomAction(API_ENDPOINTS.CLASSIC_START_MATCH),
  getRoster: (options) => get(urls.roster, options),
  getTradeMarket: (options) => get(urls.market, options),
  getMatchHistory: (options) => get(urls.history, options),
  scoutOpponent: (id, options) => get(urls.scout(id), options),
  getMatchReport: (id, options) => get(urls.report(id), options),
  advanceDay: () => post(API_ENDPOINTS.LEAGUE_ADVANCE_DAY, {}, []),
  resetLeague: () => post(API_ENDPOINTS.LEAGUE_RESET, {}, []),
  updateLineup: (starterIds) => post(API_ENDPOINTS.ROSTER_LINEUP, { starterIds }, rosterKeys),
  updateTactics: (tactics) => post(API_ENDPOINTS.ROSTER_TACTICS, tactics, rosterKeys),
  evaluateTrade: (payload) => post(API_ENDPOINTS.TRADE_EVALUATE, payload),
  executeTrade: (payload) => post(API_ENDPOINTS.TRADE_EXECUTE, payload, tradeKeys),
  signFreeAgent: (payload) => post(API_ENDPOINTS.FREE_AGENT_SIGN, payload, tradeKeys),
  startMatch: (payload = {}) => post(API_ENDPOINTS.MATCH_START, payload, matchKeys),
  invalidateMatchCaches(id) {
    invalidate(...matchKeys, urls.catalog, urls.roster, urls.market, ...(id ? [urls.report(id)] : []));
  },
};

export function connectMatchSocket(matchId, handlers = {}) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${proto}//${window.location.host}/ws/match/${encodeURIComponent(matchId)}`;
  const ws = new WebSocket(url);
  const queue = [];
  let recentUltimate;

  function dispatch(type, payload) {
    switch (type) {
      case WS_SERVER_EVENTS.SNAPSHOT:
        handlers.onSnapshot?.(payload);
        break;
      case WS_SERVER_EVENTS.CALLOUT:
        handlers.onCallout?.(payload);
        break;
      case WS_SERVER_EVENTS.ULTIMATE:
        if (handlers.onUltimate) {
          recentUltimate = { playerId: payload.playerId, skillName: payload.skillName, at: performance.now() };
          handlers.onUltimate(payload);
        }
        break;
      case WS_SERVER_EVENTS.CUTIN:
        if (handlers.onUltimate && recentUltimate && performance.now() - recentUltimate.at <= 800 &&
            payload.playerId === recentUltimate.playerId && payload.skillName === recentUltimate.skillName) {
          recentUltimate = null;
          break;
        }
        handlers.onCutin?.(payload);
        break;
      case WS_SERVER_EVENTS.DARE_OFFER:
        handlers.onDareOffer?.(payload);
        break;
      case WS_SERVER_EVENTS.SHOT_EVENT:
        handlers.onShotEvent?.(payload);
        break;
      case WS_SERVER_EVENTS.FINAL:
        handlers.onFinal?.(payload);
        break;
      default:
        handlers.onUnknown?.(type, payload);
        break;
    }
  }

  ws.addEventListener('open', () => {
    while (queue.length && ws.readyState === WebSocket.OPEN) {
      ws.send(queue.shift());
    }
    handlers.onOpen?.();
  });

  ws.addEventListener('message', (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      const type = msg.type || msg.event;
      const payload = msg.payload !== undefined ? msg.payload : (msg.data !== undefined ? msg.data : msg);
      if (type) dispatch(type, payload);
    } catch (err) {
      console.warn('[WS] Failed to parse frame:', err);
    }
  });

  ws.addEventListener('close', (ev) => {
    handlers.onClose?.(ev);
  });

  ws.addEventListener('error', (err) => {
    handlers.onError?.(err);
  });

  function send(type, data = {}) {
    const body = JSON.stringify({ type, ...data, payload: data });
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(body);
    } else if (ws.readyState === WebSocket.CONNECTING) {
      queue.push(body);
    }
  }

  return {
    send,
    setSpeed(speed) {
      send(WS_CLIENT_COMMANDS.SET_SPEED, { speed });
    },
    setTactics(tactics) {
      send(WS_CLIENT_COMMANDS.SET_TACTICS, tactics);
    },
    callTimeout() {
      send(WS_CLIENT_COMMANDS.CALL_TIMEOUT, {});
    },
    substitute(outPlayerId, inPlayerId) {
      send(WS_CLIENT_COMMANDS.SUBSTITUTE, { outPlayerId, inPlayerId });
    },
    triggerSkill(playerId) {
      send(WS_CLIENT_COMMANDS.TRIGGER_SKILL, { playerId });
    },
    ultimateDone(ultEventId) {
      send(WS_CLIENT_COMMANDS.ULTIMATE_DONE, ultEventId ? { ultEventId } : {});
    },
    resolveDare(dareId, accept) {
      send(WS_CLIENT_COMMANDS.RESOLVE_DARE, { dareId, accept });
    },
    simToEnd() {
      send(WS_CLIENT_COMMANDS.SIM_TO_END, {});
    },
    setVenuePlate(plateMode) {
      send(WS_CLIENT_COMMANDS.SET_VENUE_PLATE, { plateMode });
    },
    close() {
      try {
        ws.close();
      } catch {
        // ignore
      }
    },
    get readyState() {
      return ws.readyState;
    },
  };
}
