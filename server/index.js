import { createServer } from 'node:http';
import { catalogHandler, status, warmHome } from './app.js';

const env=process.env;
const host=env.HOST || '127.0.0.1', port=Number(env.PORT || 8787);
createServer({requestTimeout:20000,headersTimeout:10000},catalogHandler).listen(port,host,()=>{
  console.log('Checkpoint catalogue listening on '+host+':'+port);
  if (status.missing.length) console.log('Unconfigured settings: '+status.missing.join(', '));
  warmHome().catch(()=>console.warn('Home artwork warmup deferred to the first request.'));
});
