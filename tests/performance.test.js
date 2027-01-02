import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogue } from '../server/catalog.js';
import { gameService } from '../server/service.js';
import { handler,listOptions } from '../server/http.js';
import { steamGridProvider } from '../server/providers/steamgrid.js';
import { getCommunity,getPoster,searchGames } from '../src/api/games.js';
import { memoryStore,pair } from './fixtures.js';

const options=listOptions(new URLSearchParams({q:'fixture'}));
test('an expired home shelf paints from stored IDs before the provider finishes',async()=>{
  const gate=Promise.withResolvers(),saved=Promise.withResolvers();
  const [game]=pair('Example',2000);
  const cat={
    searchCache:async()=>({until:0,load:async()=>({games:[game]})}),
    ingest:async row=>row,cacheSearch:async()=>saved.resolve()
  };
  const svc=gameService(cat,{igdb:{list:()=>gate.promise}});
  const shelf=await svc.list(listOptions(new URLSearchParams()));
  assert.equal(shelf.stale,true);
  assert.equal(shelf.games[0].id,game.id);
  gate.resolve({games:[game],more:false});
  await saved.promise;
});
test('refreshing an expired page reads old rows only during a recoverable outage',async()=>{
  let now=100000, down=false, batches=0;
  const store=memoryStore();
  store.getMany=paths=>{batches++;return Promise.all(paths.map(store.get));};
  const cat=catalogue(store,undefined,()=>now);
  const [game]=pair('Example',2000);
  const providers={igdb:{list:async()=>{
    if (down) throw Error();
    return {games:[game],more:false};
  }}};
  const list=()=>gameService(cat,providers,()=>now).list(options);
  await list();
  now+=3600001;
  await list();
  assert.equal(batches,0);
  now+=3600001;
  down=true;
  const stale=await list();
  assert.equal(stale.partial,true);
  assert.equal(stale.games[0].id,game.id);
  assert.equal(batches,1);
  now+=86400000;
  await assert.rejects(list(),e=>e.status===503);
  assert.equal(batches,1);
});

test('legacy and canonical detail share a refresh, concurrent providers preserve identity during a failure',async()=>{
  const cat=catalogue(memoryStore());
  const [i,r]=pair('Fixture',2000);
  await cat.ingest(r);
  await cat.ingest(i);
  const gate=Promise.withResolvers();
  const started=Promise.withResolvers();
  let calls=0;
  const provider=row=>({detail:async()=>{
    if (++calls===2) started.resolve();
    await gate.promise;
    if (row===i) throw Error();
    return row;
  }});
  const svc=gameService(cat,{rawg:provider(r),igdb:provider(i)});
  const a=svc.detail(r.externalIds.rawg[0]), b=svc.detail(r.id);
  await started.promise;
  gate.resolve();
  const [left,right]=await Promise.all([a,b]);
  assert.equal(calls,2);
  assert.equal(left.stale,true);
  assert.equal(left.id,r.id);
  assert.deepEqual(left,right);
  assert.deepEqual((await cat.getMany([r.externalIds.rawg[0],i.id,r.id])).map(g=>g.id),[r.id,r.id,r.id]);
});

test('a completed counterpart miss survives cold instances and gets checked again after expiry',async()=>{
  let now=500000,calls=0;
  const cat=catalogue(memoryStore(),undefined,()=>now);
  const [g]=pair('Fixture',2000);
  await cat.ingest(g,{detail:true});
  const rawg={list:async()=>{calls++;return {games:[]};}};
  const detail=()=>gameService(cat,{rawg},()=>now).detail(g.id);
  await detail(); await detail();
  assert.equal(calls,1);
  now+=3600001;
  await detail();
  assert.equal(calls,2);
});

test('CDN headers are restricted to complete anonymous catalogue responses',async()=>{
  const [game]=pair('Fixture',2000);
  const service={list:async opts=>({games:[game],partial:opts.page===2}),detail:async()=>game,
    artwork:async (_,kind)=>({assets:{},partial:kind==='fallback'})};
  const run=handler({service,status:{},catalog:{}});
  async function call(path,headers={}) {
    const res={setHeader(k,v){this[k]=v;},end(body){this.body=JSON.parse(body);}};
    await run({method:'GET',url:'/api/catalog/'+path,socket:{remoteAddress:'fixture'},headers},res);
    return res;
  }
  const cards=await call('games?view=cards');
  assert.match(cards['Cache-Control'],/stale-while-revalidate/);
  assert.equal(cards.body.games[0].id,game.id);
  assert.equal('relationships' in cards.body.games[0],false);
  assert.match(cards['Server-Timing'],/^total;dur=[0-9.]+$/);
  assert.ok((await call('games')).body.games[0].relationships);
  const artPath='games/'+game.id+'/artwork';
  assert.equal((await call(artPath+'?kind=hero'))['Cache-Control'],'private, max-age=1800');
  assert.equal((await call(artPath+'?kind=fallback'))['Cache-Control'],'no-store');
  assert.equal((await call(artPath,{authorization:'Bearer fixture'}))['Cache-Control'],'no-store');
  for (const [path,headers] of [
    ['games?q=private'],['games?page=2'],['games',{cookie:'fixture'}],
    ['games/'+game.id,{authorization:'Bearer fixture'}],['games/'+game.id+'/community'],
    ['status'],['games?page=0']
  ]) assert.equal((await call(path,headers))['Cache-Control'],'no-store');
});

test('a card subscriber can cancel independently, retry errors, and reuse public results',async t=>{
  const gate=Promise.withResolvers();
  let calls=0, shared;
  t.mock.method(globalThis,'fetch',async (path,{signal,credentials})=>{
    assert.ok(path.startsWith('/api/catalog/games?'));
    assert.equal(credentials,'same-origin');
    calls++;
    shared=signal;
    if (calls===1) return new Response(null,{status:503});
    await gate.promise;
    return Response.json({games:[pair('Fixture',2000)[0]]});
  });
  await assert.rejects(searchGames('fixture',1,6));
  const controller=new AbortController();
  const first=searchGames('Fixture',1,6,controller.signal);
  const second=searchGames('fixture',1,6);
  controller.abort();
  await assert.rejects(first,{name:'AbortError'});
  assert.equal(shared.aborted,false);
  gate.resolve();
  assert.equal((await second).results.length,1);
  await searchGames('fixture',1,6);
  assert.equal(calls,2);
});

test('the last consumer cancels the transport and authenticated community requests bypass reuse',async t=>{
  let calls=0, shared;
  t.mock.method(globalThis,'fetch',async (_path,{signal})=>{
    calls++;
    if (calls>1) return Response.json({});
    shared=signal;
    await new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
  });
  const controller=new AbortController();
  const request=getPoster('cp_rawg_22',controller.signal);
  controller.abort();
  await assert.rejects(request,{name:'AbortError'});
  assert.ok(shared.aborted);
  await Promise.all([getCommunity('cp_rawg_22','fixture'),getCommunity('cp_rawg_22','fixture')]);
  assert.equal(calls,3);
});

test('detail art requests two asset types and retries only the failed kind',async()=>{
  const [game]=pair('Fixture',2000);
  game.externalIds.steamGridDb=['10'];
  let calls=0,down=true;
  const provider=steamGridProvider({STEAMGRIDDB_API_KEY:'fixture'},{request:async path=>{
    calls++;
    if (down && path.includes('/heroes/')) throw Error();
    return {success:true,data:[]};
  }});
  const service=gameService({verifiedArtGame:async()=>game},{steamGridDb:provider});
  assert.ok((await service.artwork(game.id,'detail')).partial);
  down=false;
  const next=await service.artwork(game.id,'detail');
  assert.deepEqual(Object.keys(next.assets),['cover','hero']);
  assert.equal(next.partial,undefined);
  assert.equal(calls,3);
});

test('resolve batches shared redirect targets once and preserves input order', async () => {
  const calls = [];
  const rows = {
    'catalogGames/cp_rawg_1': {redirect:'cp_igdb_3'},
    'catalogGames/cp_rawg_2': {redirect:'cp_igdb_3'},
    'catalogGames/cp_igdb_3': {id:'cp_igdb_3'}
  };
  const cat = catalogue({getMany:async paths => {
    calls.push(paths);
    return paths.map(path => rows[path]);
  }});
  const games = await cat.getMany(['1','2','1','4']);
  assert.deepEqual(games.map(g=>g?.id),['cp_igdb_3','cp_igdb_3','cp_igdb_3',undefined]);
  assert.deepEqual(calls,[['catalogGames/cp_rawg_1','catalogGames/cp_rawg_2','catalogGames/cp_rawg_4'],['catalogGames/cp_igdb_3']]);
});

test('adult category authorization precedes list reads and eligible responses stay private',async()=>{
  let profile=null,calls=0;
  const run=handler({service:{list:async()=>{
    calls++;
    return {games:[{tags:['hentai','18+']},{tags:['hentai']},{tags:['nudity','18+']}]};
  }},store:{auth:{verifyIdToken:async()=>({uid:'fixture'})},get:async path=>{
    assert.equal(path,'users/fixture/private/account');return profile;
  }}});
  async function call(headers) {
    const res={setHeader(k,v){this[k]=v;},end(body){this.body=JSON.parse(body);}};
    await run({headers,socket:{},method:'GET',url:'/api/catalog/games?genre=hentai'},res);
    return res;
  }
  assert.equal((await call({})).statusCode,403);
  const headers={authorization:'Bearer fixture'};
  for (profile of [{birthDate:'2020-01-01',showMatureContent:true},{birthDate:'1990-01-01',showMatureContent:false}])
    assert.equal((await call(headers)).statusCode,403);
  assert.equal(calls,0);
  profile={birthDate:'1990-01-01',showMatureContent:true};
  const res=await call(headers);
  assert.equal(res['Cache-Control'],'no-store');
  assert.deepEqual(res.body.games,[{tags:['hentai','18+']}]);
});

test('explicit game subroutes authorize before returning art, relationships or journal data',async()=>{
  const [game]=pair('Restricted fixture',2001);
  game.tags=['sexual-content'];
  const cat={get:async()=>game,verifiedArtGame:async()=>game};
  let upstream=0,verifications=0;
  const svc=gameService(cat,{steamGridDb:async()=>{upstream++;return {}; }});
  const store={get:async()=>({birthDate:'2020-01-01',showMatureContent:true}),auth:{
    verifyIdToken:async()=>{verifications++;return {uid:'test'};}
  }};
  const api=handler({service:svc,catalog:cat,store});
  for (const part of ['artwork','related','community']) {
    const res={setHeader(){},end(){}};
    await api({url:'/api/catalog/games/'+game.id+'/'+part,method:'GET',socket:{},headers:{authorization:'Bearer fixture'}},res);
    assert.equal(res.statusCode,403);
  }
  assert.equal(upstream,0);
  assert.equal(verifications,3);
});

test('an unavailable category provider cannot be masked by an unsupported provider',async()=>{
  let igdbCalls=0;
  const svc=gameService(catalogue(memoryStore()),{
    igdb:{list:async()=>{igdbCalls++;return {games:[],more:false};}},
    rawg:{list:async()=>{throw Error('fixture unavailable');}}
  });
  await assert.rejects(svc.list({...options,genre:'hentai'}),error=>error.status===503);
  assert.equal(igdbCalls,0);
});
