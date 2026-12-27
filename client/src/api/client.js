// ============================================================================
// COURT BOSS // REST & WebSocket Full-Stack Client (shared/protocol.js)
// ============================================================================

import { API_ENDPOINTS, WATCH_LOBBY, WS_SERVER_EVENTS, WS_CLIENT_COMMANDS } from '@shared/protocol.js';
import { applySnapshotDelta } from '@shared/snapshotDelta.js';

export const ONLINE_TOKEN_KEY = 'court_boss_online_token';

export function getOnlineToken() {
  try {
    return localStorage.getItem(ONLINE_TOKEN_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function setOnlineToken(token) {
  const value = String(token ?? '').trim();
  try {
    if (value) localStorage.setItem(ONLINE_TOKEN_KEY, value);
    else localStorage.removeItem(ONLINE_TOKEN_KEY);
  } catch {
    if (value) throw new Error('浏览器无法保存登录信息，请允许本站使用本地存储。');
  }
}

export function clearOnlineToken() {
  setOnlineToken(null);
}

const ONLINE_ENDPOINTS = {
  REGISTER: API_ENDPOINTS.ONLINE_REGISTER ?? '/api/online/register',
  LOGIN: API_ENDPOINTS.ONLINE_LOGIN ?? '/api/online/login',
  LOGOUT: API_ENDPOINTS.ONLINE_LOGOUT ?? '/api/online/logout',
  ME: API_ENDPOINTS.ONLINE_ME ?? '/api/online/me',
  CLUB_PRESET: API_ENDPOINTS.ONLINE_CLUB_PRESET ?? '/api/online/club/preset',
  ADMIN_INVITES: API_ENDPOINTS.ONLINE_ADMIN_INVITES ?? '/api/online/admin/invites',
  ADMIN_INVITES_GEN: API_ENDPOINTS.ONLINE_ADMIN_INVITES_GEN ?? '/api/online/admin/invites/generate',
  LOBBY: API_ENDPOINTS.ONLINE_LOBBY ?? '/api/online/lobby',
  CHALLENGE: API_ENDPOINTS.ONLINE_CHALLENGE ?? '/api/online/challenge',
  CHALLENGE_RESPOND: API_ENDPOINTS.ONLINE_CHALLENGE_RESPOND ?? '/api/online/challenge/:challengeId/respond',
  ROOMS: API_ENDPOINTS.ONLINE_ROOMS ?? '/api/online/rooms/:roomId',
  ROOM_ACTION: API_ENDPOINTS.ONLINE_ROOM_ACTION ?? '/api/online/rooms/:roomId/action',
  LEADERBOARD: API_ENDPOINTS.ONLINE_LEADERBOARD ?? '/api/online/leaderboard',
  H2H: API_ENDPOINTS.ONLINE_H2H ?? '/api/online/h2h/:targetUserId',
  NOTICES_READ: API_ENDPOINTS.ONLINE_NOTICES_READ ?? '/api/online/notices/read',
};

async function request(path, options = {}) {
  const { headers: extraHeaders, ...restOptions } = options;
  const headers = { 'Content-Type': 'application/json', ...(extraHeaders || {}) };
  if (String(path).startsWith('/api/online') &&
      !Object.keys(headers).some((key) => key.toLowerCase() === 'authorization')) {
    const token = getOnlineToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...restOptions, headers });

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

function remember(url, data) {
  // Box scores include shot maps and event timelines. Keep only four full reports.
  if (data?.scoreboard) {
    cache.delete(url);
    const reports = [...cache].filter(([, entry]) => entry.data?.scoreboard);
    if (reports.length >= 4) cache.delete(reports[0][0]);
  }
  cache.set(url, { data, ts: Date.now() });
}

function get(url, { force = false, maxAgeMs = 15000 } = {}) {
  const hit = cache.get(url);
  if (!force && hit && Date.now() - hit.ts < maxAgeMs) return Promise.resolve(hit.data);
  if (inflight.has(url)) return inflight.get(url);

  const pending = request(url).then((data) => {
    // A mutation can retire this GET while its response is still in transit.
    if (inflight.get(url) === pending) remember(url, data);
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
  getOnlineToken,
  setOnlineToken,
  clearOnlineToken,
  onlineRegister: ({ clubName, coachName, password, inviteCode }) =>
    post(ONLINE_ENDPOINTS.REGISTER, { clubName, coachName, password, inviteCode }),
  onlineLogin: (body) => post(ONLINE_ENDPOINTS.LOGIN, body),
  onlineLogout: () => post(ONLINE_ENDPOINTS.LOGOUT, {}),
  onlineMe: () => request(ONLINE_ENDPOINTS.ME),
  onlineSavePreset: ({ coachName, tactics, wishIds }) =>
    post(ONLINE_ENDPOINTS.CLUB_PRESET, { coachName, tactics, wishIds }),
  onlineAdminInvites: () => request(ONLINE_ENDPOINTS.ADMIN_INVITES),
  onlineAdminGenerateInvites: () => post(ONLINE_ENDPOINTS.ADMIN_INVITES_GEN, {}),
  onlineLobby: () => request(ONLINE_ENDPOINTS.LOBBY),
  onlineChallenge: (body) => post(ONLINE_ENDPOINTS.CHALLENGE, body),
  onlineRespondChallenge: (challengeId, acceptOrBody) => post(
    ONLINE_ENDPOINTS.CHALLENGE_RESPOND.replace(':challengeId', encodeURIComponent(challengeId)),
    typeof acceptOrBody === 'object' ? acceptOrBody : { accept: Boolean(acceptOrBody) }),
  onlineGetRoom: (roomId) => request(roomUrl(ONLINE_ENDPOINTS.ROOMS, roomId)),
  onlineRoomAction: (id, body) => post(roomUrl(ONLINE_ENDPOINTS.ROOM_ACTION, id), { ...body, compact: true }),
  onlineLeaderboard: () => request(ONLINE_ENDPOINTS.LEADERBOARD),
  onlineHistory: (page = 1) => request(`${API_ENDPOINTS.ONLINE_HISTORY}?page=${page}`),
  onlineH2H: (targetUserId) => request(ONLINE_ENDPOINTS.H2H.replace(':targetUserId', encodeURIComponent(targetUserId))),
  onlineMarkNoticesRead: () => post(ONLINE_ENDPOINTS.NOTICES_READ, {}),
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
  cacheMatchReport(id, report) {
    const url = urls.report(id);
    inflight.delete(url);
    remember(url, report);
  },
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

const onlineEvents = new Map([
  ['lobby:update', 'onLobbyUpdate'],
  ['challenge:incoming', 'onChallengeIncoming'],
  ['challenge:resolved', 'onChallengeResolved'],
  ['room:update', 'onRoomUpdate'],
  ['room:match_start', 'onRoomMatchStart'],
  ['notice:new', 'onNoticeNew'],
]);

export function connectOnlineSocket(handlers = {}, { token = getOnlineToken(), presence = false } = {}) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${proto}//${window.location.host}/ws/online?compact=1&token=${encodeURIComponent(token)}` +
    (presence ? '&presence=1' : '');
  let ws, timer, lobby;
  let closed = false;
  let delay = 1000;

  function syncSubscription() {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: WATCH_LOBBY, payload: { watching: !!lobby } }));
    }
  }

  function connect() {
    ws = new WebSocket(url);
    ws.addEventListener('open', () => {
      if (closed) return;
      delay = 1000;
      if (lobby) syncSubscription();
      handlers.onOpen?.();
      lobby?.onOpen?.();
    });
    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (err) {
        handlers.onError?.(err);
        return;
      }
      const type = msg?.type ?? msg?.event;
      if (!type || closed) return;
      const payload = msg.payload ?? msg.data ?? msg;
      try {
        const handler = onlineEvents.get(type);
        if (handler) {
          handlers[handler]?.(payload);
          lobby?.[handler]?.(payload);
        }
      } finally {
        handlers.onEvent?.(type, payload);
      }
    });
    ws.addEventListener('error', (err) => handlers.onError?.(err));
    ws.addEventListener('close', (ev) => {
      if (closed) return;
      lobby?.onClose?.(ev);
      handlers.onClose?.(ev);
      if (closed || [4001, 4003, 4401, 4403].includes(ev.code)) return;
      timer = setTimeout(connect, delay);
      delay = Math.min(8000, delay * 2);
    });
  }
  connect();
  return {
    watchLobby(listener) {
      lobby = listener;
      syncSubscription();
      return () => {
        if (lobby !== listener) return;
        lobby = null;
        syncSubscription();
      };
    },
    send(type, data = {}) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type, ...data, payload: data }));
    },
    close() {
      closed = true;
      clearTimeout(timer);
      ws.close();
    },
    get readyState() { return ws.readyState; },
  };
}

export function connectMatchSocket(matchId, handlers = {}, { token } = {}) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const authToken = token ?? getOnlineToken();
  const url = `${proto}//${window.location.host}/ws/match/${encodeURIComponent(matchId)}?compact=1` +
    (authToken ? `&token=${encodeURIComponent(authToken)}` : '');
  let ws, retryTimer;
  let closed = false;
  let retries = 0;
  const queue = [];
  const pending = new Map();
  let controlId = 0;
  let recentUltimate;
  let snapshot;

  function dispatch(type, payload, acknowledged = 0) {
    if (pending.size && (type === WS_SERVER_EVENTS.SNAPSHOT || type === WS_SERVER_EVENTS.DELTA)) {
      const now = performance.now();
      for (const [field, request] of pending) {
        if (request.id <= acknowledged || request.until <= now) pending.delete(field);
      }
    }
    switch (type) {
      case WS_SERVER_EVENTS.SNAPSHOT:
        snapshot = payload;
        if (retries) {
          retries = 0;
          handlers.onRestored?.();
        }
        handlers.onSnapshot?.(snapshot);
        break;
      case WS_SERVER_EVENTS.DELTA:
        snapshot = applySnapshotDelta(snapshot, payload);
        handlers.onSnapshot?.(snapshot);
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
        pending.clear();
        closed = true;
        handlers.onFinal?.(payload);
        break;
      default:
        handlers.onUnknown?.(type, payload);
        break;
    }
  }

  function receive(ev) {
    if (closed) return;
    try {
      const msg = JSON.parse(ev.data);
      const type = msg.type || msg.event;
      const payload = msg.payload !== undefined ? msg.payload : (msg.data !== undefined ? msg.data : msg);
      if (type) dispatch(type, payload, msg.controlId);
    } catch (err) {
      console.warn('[WS] Failed to parse frame:', err);
    }
  }

  function connect() {
    snapshot = null;
    ws = new WebSocket(url);
    ws.addEventListener('open', () => {
      while (queue.length && ws.readyState === WebSocket.OPEN) ws.send(queue.shift());
      handlers.onOpen?.();
    });
    ws.addEventListener('message', receive);
    ws.addEventListener('error', err => handlers.onError?.(err));
    ws.addEventListener('close', ev => {
      pending.clear();
      handlers.onClose?.(ev);
      if (closed || ![1006, 1012, 1013].includes(ev.code)) return;
      // Commands that were valid before a disconnect may be stale after a new possession.
      queue.length = 0;
      if (retries >= 6) return handlers.onUnavailable?.();
      if (!retries) handlers.onReconnecting?.();
      retryTimer = setTimeout(connect, Math.min(4000, 300 * 2 ** retries));
      retries++;
    });
  }
  connect();

  function send(type, data = {}) {
    if (closed || retries) return;
    let id;
    if (type === WS_CLIENT_COMMANDS.SET_SPEED || type === WS_CLIENT_COMMANDS.SET_TACTICS) {
      id = ++controlId;
      const until = performance.now() + 2000;
      for (const [field, value] of Object.entries(data)) pending.set(field, { id, value, until });
    }
    const body = JSON.stringify({ type, ...data, payload: data, controlId: id });
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(body);
    } else if (ws.readyState === WebSocket.CONNECTING) {
      queue.push(body);
    }
  }

  return {
    send,
    pendingControl(field) {
      return pending.get(field)?.value;
    },
    setSpeed(speed) {
      send(WS_CLIENT_COMMANDS.SET_SPEED, { speed });
    },
    setTactics(tactics) {
      send(WS_CLIENT_COMMANDS.SET_TACTICS, tactics);
    },
    callTimeout() {
      send(WS_CLIENT_COMMANDS.CALL_TIMEOUT, {});
    },
    resumeMatch() {
      send(WS_CLIENT_COMMANDS.RESUME_MATCH ?? 'coach:resume', {});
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
      closed = true;
      clearTimeout(retryTimer);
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
