import { createCourtBossServer } from './app.js';

const {server,close}=createCourtBossServer();
const port=Number(process.env.PORT || 3001);
server.listen(port,'0.0.0.0',()=>{
  console.log(`COURT BOSS // 燃篮主帅 · http://localhost:${server.address().port}`);
});
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{
  await close();
});
