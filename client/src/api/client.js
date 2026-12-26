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

export const api = {
  // League & Season
  getLeagueState() {
    return request(API_ENDPOINTS.LEAGUE_STATE);
  },
  advanceDay() {
    return request(API_ENDPOINTS.LEAGUE_ADVANCE_DAY, { method: 'POST', body: '{}' });
  },
  resetLeague() {
    return request(API_ENDPOINTS.LEAGUE_RESET, { method: 'POST', body: '{}' });
  },

  // Roster & Tactics
  getRoster() {
    return request(API_ENDPOINTS.ROSTER_GET);
  },
  updateLineup(starterIds) {
    return request(API_ENDPOINTS.ROSTER_LINEUP, {
      method: 'POST',
      body: JSON.stringify({ starterIds }),
    });
  },
  updateTactics(tactics) {
    return request(API_ENDPOINTS.ROSTER_TACTICS, {
      method: 'POST',
      body: JSON.stringify(tactics),
    });
  },
  scoutOpponent(teamId) {
    const url = API_ENDPOINTS.SCOUT_OPPONENT.replace(':teamId', encodeURIComponent(teamId));
    return request(url);
  },

  // Trade Machine & Free Agency
  getTradeMarket() {
    return request(API_ENDPOINTS.TRADE_MARKET);
  },
  evaluateTrade(payload) {
    return request(API_ENDPOINTS.TRADE_EVALUATE, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  executeTrade(payload) {
    return request(API_ENDPOINTS.TRADE_EXECUTE, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  signFreeAgent(payload) {
    return request(API_ENDPOINTS.FREE_AGENT_SIGN, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Live Match & Post-Game Broadcast Report
  startMatch(payload = {}) {
    return request(API_ENDPOINTS.MATCH_START, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getMatchReport(matchId) {
    const url = API_ENDPOINTS.MATCH_REPORT.replace(':matchId', encodeURIComponent(matchId));
    return request(url);
  },
  getMatchHistory() {
    return request(API_ENDPOINTS.MATCH_LIST);
  },
};

export function connectMatchSocket(matchId, handlers = {}) {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${proto}//${window.location.host}/ws/match/${encodeURIComponent(matchId)}`;
  const ws = new WebSocket(url);
  const queue = [];

  function dispatch(type, payload) {
    switch (type) {
      case WS_SERVER_EVENTS.SNAPSHOT:
        handlers.onSnapshot?.(payload);
        break;
      case WS_SERVER_EVENTS.CALLOUT:
        handlers.onCallout?.(payload);
        break;
      case WS_SERVER_EVENTS.CUTIN:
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
