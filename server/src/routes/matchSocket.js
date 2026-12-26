import { WebSocketServer,WebSocket } from 'ws';
import { WS_SERVER_EVENTS as events } from '../../../shared/protocol.js';

export function matchSockets(server,manager) {
  const wss=new WebSocketServer({
    noServer:true,maxPayload:64*1024,
    perMessageDeflate:{serverNoContextTakeover:true,threshold:1024,zlibDeflateOptions:{level:1}},
  });
  server.on('upgrade',(request,socket,head)=>{
    const route=/^\/ws\/match\/([a-zA-Z0-9_-]+)(?:\?.*)?$/.exec(request.url);
    const game=route && manager.get(route[1]);
    if (!game) {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    wss.handleUpgrade(request,socket,head,ws=>wss.emit('connection',ws,request,game));
  });

  wss.on('connection',(ws,request,game)=>{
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
        game.handleCommand(JSON.parse(raw.toString('utf8')));
      } catch (err) {
        send(events.CALLOUT,{id:'command_error',category:'error',headline:'指令未执行',side:'home',
          detail:err instanceof SyntaxError?'消息必须是有效的 JSON':err.status===400?err.message:'无法处理该指令'});
        send(events.SNAPSHOT,game.snapshot());
      }
    });
    send(events.SNAPSHOT,game.snapshot());
    if (game.completed) send(events.FINAL,game.final);
  });
  return wss;
}
