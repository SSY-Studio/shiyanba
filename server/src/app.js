import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { openDatabase } from './db/database.js';
import { ClassicDraftEngine } from './engine/classicDraftEngine.js';
import { MatchManager } from './engine/matchEngine.js';
import { apiRoutes } from './routes/api.js';
import { matchSockets } from './routes/matchSocket.js';

export function createCourtBossServer({ dbPath, classicOptions }={}) {
  const db=openDatabase({dbPath});
  const matchManager=new MatchManager(db);
  const classic = new ClassicDraftEngine(matchManager, classicOptions);
  const cleanup = setInterval(() => classic.sweep(), 60000).unref();
  const app=express();
  app.use(cors());
  app.use(express.json({limit:'128kb'}));
  app.use(apiRoutes(db,matchManager,classic));
  app.use(['/api','/ws'],(req,res)=>res.status(404).json({error:'接口不存在'}));
  const dist=path.resolve(import.meta.dirname,'../../client/dist');
  const index=path.join(dist,'index.html');
  if (existsSync(index)) {
    app.use(express.static(dist));
    app.get('*',(req,res)=>res.sendFile(index));
  }
  app.use((err,req,res,next)=>{
    if (res.headersSent) return next(err);
    const status=err.status ?? 500;
    const message=status>=500?'服务器内部错误':err.type==='entity.parse.failed'?'无效的 JSON 请求体':err.message;
    if (status>=500) console.error(err);
    res.status(status).json({error:message,message,evaluation:err.evaluation});
  });
  const server=createServer(app);
  const wss=matchSockets(server,matchManager);
  let closing;
  function close() {
    if (!closing) {
      clearInterval(cleanup);
      matchManager.dispose();
      for (const ws of wss.clients) ws.terminate();
      closing=Promise.all([
        new Promise(resolve=>wss.close(resolve)),
        new Promise(resolve=>{
          if (!server.listening) return resolve();
          server.close(resolve);
          server.closeAllConnections();
        }),
      ]).then(()=>db.close());
    }
    return closing;
  }
  return {app,server,wss,db,matchManager,close};
}
