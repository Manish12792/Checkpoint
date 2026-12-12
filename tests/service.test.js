import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogue } from '../server/catalog.js';
import { gameService } from '../server/service.js';
import { handler,listOptions } from '../server/http.js';
import { pair,memoryStore } from './fixtures.js';
import { ApiError } from '../server/transport.js';

const options=(q='',page=1)=>listOptions(new URLSearchParams({q,page}));
test('combined search ranks exact aliases first, merges IDs, paginates, coalesces and persists its cache',async()=>{
  const catalog=catalogue(memoryStore());
  const [i,r]=pair('Persona 3',2006), [other]=pair('Persona 5',2016,2);
  i.alternativeTitles=['Regional name'];
  let lists=0,art=0;
  const providers={igdb:{list:async opts=>{lists++;return {games:opts.page===1?[other,i]:[],more:opts.page===1};}},
    rawg:{list:async opts=>{lists++;return {games:opts.page===1?[r]:[],more:false};}},steamGridDb:async()=>{art++;}};
  const service=gameService(catalog,providers);
  const [a,b]=await Promise.all([service.list(options('Regional name')),service.list(options('Regional name'))]);
  assert.deepEqual(a,b);assert.equal(lists,2);assert.equal(a.games.length,2);
  assert.equal(a.games[0].id,i.id);assert.equal(a.next,2);assert.equal(art,0);
  await gameService(catalog,providers).list(options('Regional name'));assert.equal(lists,2);
  const next=await service.list(options('Regional name',2));assert.equal(next.next,null);
});
test('numeric RAWG detail links reach IGDB metadata, preserve nonempty fields, and cache stale detail',async()=>{
  let time=1000000000, calls=0, down=false;
  const catalog=catalogue(memoryStore(),undefined,()=>time);
  const [i,r]=pair('Legacy game',1995);i.description='Primary';r.description='Supplement';r.artwork.hero='https://media.rawg.io/example.jpg';
  await catalog.ingest(i);await catalog.ingest(r);
  const provider=row=>({detail:async()=>{calls++;if(down)throw new ApiError(503,'down');return row;},list:async()=>({games:[],more:false})});
  const providers={igdb:provider(i),rawg:provider(r)},fresh=()=>gameService(catalog,providers,()=>time);
  const game=await fresh().detail('5001');assert.equal(game.id,i.id);assert.equal(game.description,'Primary');
  assert.equal(game.artwork.hero,r.artwork.hero);assert.equal(game.fieldSources.description,'igdb');assert.equal(calls,2);
  await fresh().detail(i.id);assert.equal(calls,2);
  time+=86400001;down=true;const stale=await fresh().detail(i.id);assert.ok(stale.stale);assert.equal(calls,4);
});
test('a failed metadata provider leaves successful results available and never fabricates rows',async()=>{
  const [,r]=pair('Fallback',null);
  const providers={igdb:{list:async()=>{throw Error();}},rawg:{list:async()=>({games:[r],more:false})}};
  const cat=catalogue(memoryStore()),svc=gameService(cat,providers);
  const page=await svc.list(options('Fallback'));assert.equal(page.partial,true);assert.equal(page.games[0].id,r.id);
  await assert.rejects(gameService(cat,{}).list(options('Something else')),e=>e.status===503);
  assert.deepEqual((await gameService(cat,{}).list(options('Fallback'))).games.map(g=>g.id),[r.id]);
});
test('API validates public inputs, gates journals, limits clients and keeps catalogue-only lookup offline',async()=>{
  const cat=catalogue(memoryStore());
  const run=handler({catalog:cat,service:{},status:{storage:true},limit:6});
  async function call(url,method='GET',headers={}) {
    const res={statusCode:200,setHeader(){},end(s){this.body=JSON.parse(s);}};
    await run({url,method,headers,socket:{remoteAddress:'fixture'}},res);return res;
  }
  assert.equal((await call('/api/catalog/games?page=0')).statusCode,400);
  assert.equal((await call('/api/catalog/games?feature=platform:99')).statusCode,400);
  assert.equal((await call('/api/catalog/games/123/community')).statusCode,401);
  assert.equal((await call('/api/catalog/status','POST')).statusCode,405);
  assert.equal((await call('/api/catalog/status','GET',{'sec-fetch-site':'cross-site'})).statusCode,403);
  assert.deepEqual((await call('/api/catalog/resolve?ids=12')).body,{'12':'cp_rawg_12'});
  await call('/api/catalog/status');await call('/api/catalog/status');
  assert.equal((await call('/api/catalog/status')).statusCode,429);
});

test('reopening a differently capitalized search reuses one batched page read after ten minutes',async()=>{
  let time=100000,calls=0,batches=0;
  const store=memoryStore();
  store.getMany=paths=>{batches++;return Promise.all(paths.map(store.get));};
  const catalog=catalogue(store,undefined,()=>time);
  const provider={list:async()=>{calls++;return {games:[pair('Persona',1996)[0],pair('Persona 3',2006,2)[0]],more:false};}};
  const service=()=>gameService(catalog,{igdb:provider},()=>time);
  await service().list(options('Persona'));
  time+=600000;
  const page=await service().list(options('PERSONA'));
  assert.equal(page.games.length,2);
  assert.equal(calls,1);
  assert.equal(batches,1);
});

test('the typed title outranks a DLC alias, prefix and related games',async()=>{
  const [base]=pair('Persona 3 Reload',2024,10);
  const [pack]=pair('Persona 3 Reload: DLC Pack',2024,11);
  pack.alternativeTitles=[base.title];
  const [related]=pair('Revelations: Persona',1996,12);
  const providers={igdb:{list:async()=>({games:[pack,related,base],more:false})}};
  const page=await gameService(catalogue(memoryStore()),providers).list(options('persona 3 reload'));
  assert.deepEqual(page.games.map(g=>g.title),[base.title,pack.title,related.title]);
});

test('community checks the caller before Admin reads and exposes only journal fields', async () => {
  const verified = [];
  const catalog = {get:async id => ({id,externalIds:{rawg:[]}})};
  const query = {
    where(){return this;}, select(){return this;}, limit(){return this;},
    async *stream() {
      yield {ref:{path:'users/member/reviews/cp_rawg_7'},data:()=>({
        rating:4.5,text:'Fixture review',email:'private fixture',createdAt:'2026-01-01'
      })};
    }
  };
  const store = {db:{collectionGroup:()=>query}, auth:{async verifyIdToken(token,checkRevoked) {
    assert.equal(checkRevoked,true);
    verified.push(token);
    if (token !== 'fixture-valid') throw new Error('invalid fixture');
    return {uid:'reader'};
  }}};
  const run = handler({service:{},catalog,store,status:{}});
  async function call(path, token) {
    const res = {statusCode:200,setHeader(){},end(s){this.body=JSON.parse(s);}};
    await run({url:path,method:'GET',socket:{remoteAddress:'fixture'},headers:{authorization:'Bearer '+token}},res);
    return res;
  }
  const route='/api/catalog/games/cp_rawg_7/community';
  assert.equal((await call(route,'fixture-invalid')).statusCode,401);
  const allowed=await call(route,'fixture-valid');
  assert.equal(allowed.statusCode,200);
  assert.equal(allowed.body.reviews[0].text,'Fixture review');
  assert.equal('email' in allowed.body.reviews[0],false);
  assert.deepEqual(verified,['fixture-invalid','fixture-valid']);
  for (const path of ['approve','merge','migrate','private/account']) {
    assert.equal((await call('/api/catalog/'+path,'fixture-valid')).statusCode,404);
  }
});
