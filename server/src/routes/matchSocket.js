import { STATUS_CODES } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { WS_CLIENT_COMMANDS as commands, WS_SERVER_EVENTS as events } from '../../../shared/protocol.js';
import { fail } from '../db/store.js';
import { authenticate } from '../engine/onlineAuth.js';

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
  const wss=new WebSocketServer({
    noServer:true,maxPayload:64*1024,
    perMessageDeflate:{serverNoContextTakeover:true,threshold:1024,zlibDeflateOptions:{level:1}},
  });
  server.on('upgrade', (request, socket, head) => {
    const path = request.url.split('?', 1)[0];
    if (path === '/ws/online' && onlineHub) {
      const user = authenticate(db, request, onlineHub);
      if (!user) return reject(socket, 401);
      return wss.handleUpgrade(request, socket, head, ws => onlineHub.attachOnlineSocket(user, ws));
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
    wss.handleUpgrade(request, socket, head, ws => wss.emit('connection', ws, request, game, seatSide, online));
  });

  wss.on('connection', (ws, request, game, seatSide, online) => {
    function send(type,payload) {
      if (ws.readyState!==WebSocket.OPEN) return;
      if (ws.bufferedAmount>2**20 && type===events.SNAPSHOT && !game.completed) return;
      ws.send(JSON.stringify({type,payload}));
    }
    const listeners=new Map(Object.values(events).map(type=>[type,payload=>send(type,payload)]));
    const disposed=()=>ws.close(1001,'League reset');
    const error=()=>ws.close(1011,'Match interrupted');
    for (const [type,fn] of listeners) game.on(type,fn);
    game.on('disposed',disposed);
    game.on('matchError',error);
    ws.on('close',()=>{
      for (const [type,fn] of listeners) game.off(type,fn);
      game.off('disposed',disposed);
      game.off('matchError',error);
    });
    ws.on('error',()=>ws.terminate());
    ws.on('message',raw=>{
      try {
        const msg = JSON.parse(raw.toString('utf8'));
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
