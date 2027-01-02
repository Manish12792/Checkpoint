import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { igdbProvider } from '../server/providers/igdb.js';
import { rawgProvider, fromRawg } from '../server/providers/rawg.js';
import { steamGridProvider } from '../server/providers/steamgrid.js';
import { transport,ApiError } from '../server/transport.js';
import { pair } from './fixtures.js';

test('slow image responses overlap while starts stay spaced and bounded',async()=>{
  const gate=Promise.withResolvers(), started=Promise.withResolvers();
  let time=0;
  const starts=[];
  const run=transport({concurrency:2,interval:300,now:()=>time,wait:async ms=>{time+=ms;},
    fetcher:async()=>{
      starts.push(time);
      if (starts.length===2) started.resolve();
      await gate.promise;
      return Response.json({});
    }});
  const work=Promise.all(['a','b','c'].map(key=>run(key)));
  await started.promise;
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(starts,[0,300]);
  gate.resolve();
  await work;
  assert.deepEqual(starts,[0,300,600]);
});

test('missing credentials independently disable each provider',()=>{
  assert.equal(igdbProvider({IGDB_CLIENT_ID:randomUUID()}),null);
  assert.equal(rawgProvider({}),null);assert.equal(steamGridProvider({}),null);
});
test('Twitch token single-flight, runtime expiry, 401 renewal and 403 propagation',async()=>{
  const env={IGDB_CLIENT_ID:randomUUID(),IGDB_CLIENT_SECRET:randomUUID()};
  let time=0, issued=0, status=0;
  const provider=igdbProvider(env,{now:()=>time,oauth:async(url,options)=>{
    assert.equal(options.body.get('grant_type'),'client_credentials');issued++;
    return {access_token:randomUUID(),expires_in:100};
  },request:async()=>{
    if (status) {const code=status;status=0;throw new ApiError(code,'test');}
    return [{id:1,name:'Fixture'}];
  }});
  await Promise.all([provider.detail(1),provider.detail(1)]);assert.equal(issued,1);
  time=101000; await provider.detail(1);assert.equal(issued,2);
  status=401;await provider.detail(1);assert.equal(issued,3);
  status=403;await assert.rejects(provider.detail(1),e=>e.status===403);assert.equal(issued,3);
});
test('RAWG search imposes no platform, date or popularity filters by default',async()=>{
  let params;
  const provider=rawgProvider({RAWG_API_KEY:randomUUID()},{request:async url=>{params=url.searchParams;return {results:[],next:null};}});
  await provider.list({q:'Obscure console title',size:6,page:2});
  for (const k of ['ordering','dates','platforms','parent_platforms','metacritic','search_precise']) assert.equal(params.has(k),false);
  assert.equal(params.get('page'),'2');
  const g=fromRawg({id:1,name:'Fixture'},[],[{url:'https://store.steampowered.com/app/999/fixture'},{url:'https://example.org/app/100/'}]);
  assert.deepEqual(g.externalIds.steam,['999']);
});
test('artwork uses exact Steam lookup, refuses inconsistent mapping and excludes flagged or unknown content',async()=>{
  const [g]=pair('Fixture',null);let count=0, mismatch=true;
  const provider=steamGridProvider({STEAMGRIDDB_API_KEY:randomUUID()},{request:async url=>{
    count++;
    if (url.includes('games/steam/')) return {success:true,data:{id:42,steam_appid:mismatch?9:8}};
    assert.ok(url.includes('/game/42?nsfw=false'));return {success:true,data:[
      {nsfw:true,url:'https://cdn2.steamgriddb.com/unsafe'},{url:'https://cdn2.steamgriddb.com/unknown'},
      {id:6,score:2,nsfw:false,url:'https://cdn2.steamgriddb.com/other'},
      {id:3,score:8,nsfw:false,url:'https://cdn2.steamgriddb.com/safe',author:{name:'Fixture artist'}}]};
  }});
  assert.equal(await provider(g),null);assert.equal(count,0);
  g.externalIds.steam=['8'];assert.equal(await provider(g),null);assert.equal(count,1);
  mismatch=false;const art=await provider(g);assert.equal(art.gameId,'42');assert.equal(art.assets.cover.length,1);assert.equal(art.assets.cover[0].id,3);
  const beforeCover=count;
  const poster=await provider(g,true);
  assert.deepEqual(Object.keys(poster.assets),['cover']);
  assert.equal(count-beforeCover,0); // Both the verified Steam lookup and selected cover are reused.

});
test('rate limits, backoff, network failure, bounded retries and nonretryable permissions',async()=>{
  let time=0,calls=0;const delays=[];
  const run=transport({interval:0,now:()=>time,wait:async ms=>{delays.push(ms);time+=ms;},fetcher:async()=>{
    calls++;if(calls===1)return new Response(null,{status:429,headers:{'retry-after':'1'}});
    if(calls===2)return new Response(null,{status:503});
    return Response.json({ok:true});
  }});
  assert.deepEqual(await run('https://fixture.invalid'),{ok:true});assert.equal(calls,3);assert.ok(time>=1000);
  for (const code of [401,403,404,502]) {
    let n=0;const reject=transport({interval:0,wait:async()=>{},fetcher:async()=>{n++;if(code===502) throw Error();return new Response(null,{status:code});}});
    await assert.rejects(reject('https://fixture.invalid'),e=>e.status===code);
    assert.equal(n,code===502?3:1);
  }
});

test('RAWG retrieves the exact game when broad results only include DLC',async()=>{
  const calls=[];
  const provider=rawgProvider({RAWG_API_KEY:randomUUID()},{request:async url=>{
    const exact=url.searchParams.has('search_exact');
    calls.push(exact);
    return {results:[{id:exact?1:2,name:exact?'Example':'Example: DLC'}],next:null};
  }});
  const page=await provider.list({q:'example',page:1,size:6});
  assert.deepEqual(calls,[false,true]);
  assert.deepEqual(page.games.map(g=>g.title),['Example','Example: DLC']);
});

test('Steam URL finds only records with a matching Steam external identifier',async()=>{
  const provider=igdbProvider({IGDB_CLIENT_ID:randomUUID(),IGDB_CLIENT_SECRET:randomUUID()},{
    oauth:async()=>({access_token:randomUUID(),expires_in:100}),
    request:async()=>[1,5].map(source=>({id:source,name:'Fixture',external_games:[{external_game_source:source,uid:'123'}]}))
  });
  const result=await provider.list({q:'https://store.steampowered.com/app/123/game/',size:6,page:1});
  assert.equal(result.games.length,1);
  assert.deepEqual(result.games[0].externalIds.steam,['123']);
});
