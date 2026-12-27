import { createServer } from 'node:http';
import { existsSync, realpathSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { gzip } from 'node:zlib';
import cors from 'cors';
import express from 'express';
import { openDatabase } from './db/database.js';
import { ClassicDraftEngine } from './engine/classicDraftEngine.js';
import { MatchManager } from './engine/matchEngine.js';
import { OnlineHub } from './engine/onlineHub.js';
import { apiRoutes } from './routes/api.js';
import { matchSockets } from './routes/matchSocket.js';

function compressJson(req, res, next) {
  res.vary('Accept-Encoding');
  if (req.acceptsEncodings('gzip')) {
    // Express has already serialized res.json() when it calls send().
    const send = res.send.bind(res);
    res.send = body => {
      if (typeof body !== 'string' || !res.get('Content-Type')?.startsWith('application/json') ||
          res.get('Content-Encoding') || Buffer.byteLength(body) <= 1024) return send(body);
      gzip(body, { level: 1 }, (error, compressed) => {
        if (res.destroyed) return;
        if (error) return send(body);
        res.set('Content-Encoding', 'gzip');
        res.type('application/json; charset=utf-8');
        send(compressed);
      });
      return res;
    };
  }
  next();
}

function cacheStatic(res, relative) {
  res.vary('Accept-Encoding');
  if (relative === 'index.html') res.set('Cache-Control', 'no-cache');
  else if (/^(assets|models)\//.test(relative)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
}

async function safeFile(dist, relative) {
  try {
    const file = await realpath(path.join(dist, relative));
    const name = path.relative(dist, file);
    if (path.isAbsolute(name) || name.split(path.sep).includes('..')) {
      throw Object.assign(new Error('无效的文件路径'), { status: 403 });
    }
    return file;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function serveStatic(app, dist) {
  const serve = (fallback = false) => async (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method)) return next();
    try {
      const relative = fallback || req.path === '/' ? 'index.html' : decodeURIComponent(req.path).slice(1);
      if (/[\\:\0]/.test(relative) || relative.split('/').some(part => part.startsWith('.'))) {
        return res.sendStatus(403);
      }
      cacheStatic(res, relative);
      for (const [encoding, suffix] of [['br', '.br'], ['gzip', '.gz']]) {
        if (!req.acceptsEncodings(encoding)) continue;
        const file = await safeFile(dist, relative + suffix);
        if (!file || !(await stat(file)).isFile()) continue;
        res.type(path.extname(relative) || 'application/octet-stream');
        res.set('Content-Encoding', encoding);
        return res.sendFile(file);
      }
      const original = await safeFile(dist, relative);
      if (relative === 'index.html' && original) return res.sendFile(original);
      next();
    } catch (error) {
      if (error instanceof URIError) return res.sendStatus(400);
      next(error);
    }
  };
  app.use(serve());
  app.use(express.static(dist, { index: false }));
  app.get('*', serve(true));
}

export function createCourtBossServer({ dbPath, classicOptions, onlineOptions, staticDir } = {}) {
  const db=openDatabase({dbPath});
  const matchManager=new MatchManager(db);
  const classic = new ClassicDraftEngine(matchManager, classicOptions);
  const onlineHub = new OnlineHub(db, matchManager, onlineOptions);
  const cleanup = setInterval(() => {
    classic.sweep();
    onlineHub.sweep();
  }, 60000).unref();
  const app=express();
  app.use(cors());
  app.use('/api', compressJson);
  app.use(express.json({limit:'128kb'}));
  app.use(apiRoutes(db, matchManager, classic, onlineHub));
  app.use(['/api','/ws'],(req,res)=>res.status(404).json({error:'接口不存在'}));
  const dist = staticDir ?? path.resolve(import.meta.dirname, '../../client/dist');
  if (existsSync(path.join(dist, 'index.html'))) serveStatic(app, realpathSync(dist));
  app.use((err,req,res,next)=>{
    if (res.headersSent) return next(err);
    const status=err.status ?? 500;
    const message=status>=500?'服务器内部错误':err.type==='entity.parse.failed'?'无效的 JSON 请求体':err.message;
    if (status>=500) console.error(err);
    res.status(status).json({error:message,message,evaluation:err.evaluation});
  });
  const server=createServer(app);
  const wss = matchSockets(server, matchManager, { db, onlineHub });
  let closing;
  function close() {
    if (!closing) {
      clearInterval(cleanup);
      onlineHub.dispose();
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
  return { app, server, wss, db, matchManager, onlineHub, close };
}
