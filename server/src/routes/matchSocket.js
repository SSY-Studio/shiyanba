import { STATUS_CODES } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { WS_CLIENT_COMMANDS as commands, WS_SERVER_EVENTS as events } from '../../../shared/protocol.js';
import { fail } from '../db/store.js';
import { authenticate, extractToken } from '../engine/onlineAuth.js';
import { snapshotDelta } from './snapshotDelta.js';

function reject(socket, status) {
  socket.end(`HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function matchSeat(game, hub, userId) {
  const side = hub?.resolveMatchSeatSide(game.matchId, userId);
  if (side) return side;
  const meta = game.onlineMeta;
  if (meta?.homeUserId === userId) return 'home';
  if (game.matchMode === 'online_pvp' && meta?.awayUserId === userId) return 'away';
  return null;
}

export function matchSockets(server, manager, { db, onlineHub } = {}) {
  // Both seats receive the same simulation event. Retain only the latest pair.
  const frames = new WeakMap();
  const wss=new WebSocketServer({
    noServer:true,maxPayload:64*1024,
    perMessageDeflate: {
      serverNoContextTakeover: true, serverMaxWindowBits: 13, threshold: 512,
      zlibDeflateOptions: { level: 1, memLevel: 5 },
    },
  });
  server.on('upgrade', (request, socket, head) => {
    const [path, query] = request.url.split('?', 2);
    const params = new URLSearchParams(query);
    const compact = params.get('compact') === '1';
    if (path === '/ws/online' && onlineHub) {
      const user = authenticate(db, request, onlineHub);
      if (!user) return reject(socket, 401);
      return wss.handleUpgrade(request, socket, head, ws => onlineHub.attachOnlineSocket(user, ws, compact,
        { watching: params.get('presence') !== '1', token: extractToken(request) }));
    }
    const route = /^\/ws\/match\/([a-zA-Z0-9_-]+)$/.exec(path);
    const game = route && manager.get(route[1]);
    if (!game) return reject(socket, 404);
    const online = Boolean(game.isOnline || game.onlineMeta || onlineHub?.getRoomByMatchId(route[1]));
    let seatSide = 'home';
    if (online) {
      const user = authenticate(db, request, onlineHub);
      if (!user) return reject(socket, 401);
      seatSide = matchSeat(game, onlineHub, user.id);
      if (!seatSide) return reject(socket, 403);
    }
    wss.handleUpgrade(request, socket, head, ws => wss.emit('connection', ws, request, game, seatSide, online, compact));
  });

  function encodeFrame(game, previous, current, controlId) {
    const cached = frames.get(game);
    if (!controlId && cached?.current === current && cached.previous === previous) return cached.message;
    const delta = snapshotDelta(previous, current);
    let message = null;
    if (!delta) message = JSON.stringify({ type: events.SNAPSHOT, payload: current, controlId });
    else if (controlId || Object.keys(delta.state).length || Object.keys(delta).length > 1) {
      message = JSON.stringify({ type: events.DELTA, payload: delta, controlId });
    }
    // Acknowledgements belong only to the socket that sent the command.
    if (!controlId) frames.set(game, { previous, current, message });
    return message;
  }

  wss.on('connection', (ws, request, game, seatSide, online, compact) => {
    let previous, controlId;
    function send(type,payload) {
      if (ws.readyState!==WebSocket.OPEN) return;
      if (type !== events.SNAPSHOT || game.completed) {
        if (game.completed) {
          frames.delete(game);
          previous = null;
        }
        ws.send(JSON.stringify({ type, payload }));
        return;
      }
      if (ws.bufferedAmount > 64 * 1024) {
        previous = null;
        return;
      }
      const message = previous ? encodeFrame(game, previous, payload, controlId) : JSON.stringify({ type, payload, controlId });
      controlId = undefined;
      if (compact) previous = payload;
      if (message) ws.send(message);
    }
    const listeners=new Map(Object.values(events).map(type=>[type,payload=>send(type,payload)]));
    const disposed=()=>ws.close(1001,'League reset');
    const error=()=>ws.close(1011,'Match interrupted');
    for (const [type,fn] of listeners) game.on(type,fn);
    game.on('disposed',disposed);
    game.on('matchError',error);
    ws.on('close',()=>{
      for (const [type,fn] of listeners) game.off(type,fn);
      if (!game.listenerCount(events.SNAPSHOT)) frames.delete(game);
      game.off('disposed',disposed);
      game.off('matchError',error);
    });
    ws.on('error',()=>ws.terminate());
    ws.on('message',raw=>{
      try {
        const msg = JSON.parse(raw.toString('utf8'));
        if (Number.isSafeInteger(msg?.controlId) && msg.controlId > 0) controlId = msg.controlId;
        const data = msg?.payload ?? msg?.data ?? msg;
        if (online && (msg?.type === commands.SIM_TO_END ||
            (msg?.type === commands.SET_SPEED && data.speed !== 1))) {
          fail('联机模式不支持倍速或跳过比赛');
        }
        game.handleCommand(msg, seatSide);
      } catch (err) {
        send(events.CALLOUT,{id:'command_error',category:'error',headline:'指令未执行',side:seatSide,
          detail:err instanceof SyntaxError?'消息必须是有效的 JSON':err.status===400?err.message:'无法处理该指令'});
        send(events.SNAPSHOT,game.snapshot());
      }
    });
    send(events.SNAPSHOT,game.snapshot());
    if (game.completed) send(events.FINAL,game.final);
  });
  return wss;
}
