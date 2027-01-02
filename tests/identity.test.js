import test from 'node:test';
import assert from 'node:assert/strict';
import { families,memoryStore,pair } from './fixtures.js';
import { catalogue } from '../server/catalog.js';
import { confidence, normalize, relevance } from '../server/model.js';
import { fromIgdb } from '../server/providers/igdb.js';
import { planRecord } from '../scripts/migration.js';
import { archiveView, registerIds, resolveIds } from '../src/api/gameIds.js';

test('all requested originals and editions retain separate pages while their providers converge',async t=>{
  const catalog=catalogue(memoryStore()), winners=new Set();
  for (const [i,[name,year]] of families.entries()) await t.test(name+' ('+year+')',async()=>{
    const [igdb,rawg]=pair(name,year,i+1);
    const origin=await catalog.ingest(igdb);
    const merged=await catalog.ingest(rawg);
    assert.equal(merged.id,origin.id);
    assert.ok(!winners.has(merged.id)); winners.add(merged.id);
    assert.equal((await catalog.get(rawg.externalIds.rawg[0])).id,merged.id);
  });
});
test('regional titles, accents, punctuation, Roman numerals and confirmed platforms',async()=>{
  assert.equal(normalize('Pokémon—VII'),normalize('POKEMON 7'));
  const [a,b]=pair('Persona 3',2006);
  a.alternativeTitles=['Shin Megami Tensei: Persona III'];
  b.title='Shin Megami Tensei: Persona 3';
  b.platforms.push('Handheld fixture');
  assert.ok(confidence(a,b)>=90);
  assert.ok(relevance(a,b.title)>relevance(a,'Perso'));
  const catalog=catalogue(memoryStore());
  await catalog.ingest(b); const m=await catalog.ingest(a);
  assert.equal(m.title,'Persona 3');assert.ok(m.platforms.includes('Handheld fixture'));
});
test('missing dates and art never create a title-only match',async()=>{
  const [a,b]=pair('Unknown',null);
  const store=memoryStore(), catalog=catalogue(store);
  const x=await catalog.ingest(a), y=await catalog.ingest(b);
  assert.notEqual(x.id,y.id); assert.equal(x.artwork.cover,null);
  assert.ok([...store.docs].some(([k,v])=>k.startsWith('gameMatchReviews/') && v.status==='pending'));
  await catalog.decide(x.id,y.id,'separate');
  b.releaseYear=a.releaseYear=2001;
  await catalog.ingest(a);assert.equal((await catalog.ingest(b)).id,y.id);
  await catalog.decide(x.id,y.id,'merge');
  assert.equal((await catalog.get(y.id)).id,x.id);
});
test('concurrent discovery serializes across provider and Steam mapping documents',async()=>{
  const [a,b]=pair('Shared app',null);a.externalIds.steam=['4242'];b.externalIds.steam=['4242','4243'];
  const store=memoryStore(), catalog=catalogue(store);
  await Promise.all(Array.from({length:12},(_,i)=>catalog.ingest(i%2?a:b)));
  const x=await catalog.get(a.id),y=await catalog.get(b.id);
  assert.equal(x.id,y.id);assert.equal((await store.get('gameMappings/steam_4243')).id,x.id);
  assert.equal([...store.docs].filter(([p,v])=>p.startsWith('catalogGames/') && !v.redirect).length,1);
});
test('conflicting Steam edition evidence leaves a moderation record and blocks artwork',async()=>{
  const [a,b]=pair('Persona 3',2006);b.title+=' Reload';a.externalIds.steam=b.externalIds.steam=['39'];
  const catalog=catalogue(memoryStore());
  assert.notEqual((await catalog.ingest(a)).id,(await catalog.ingest(b)).id);
  assert.deepEqual((await catalog.verifiedArtGame(a.id)).externalIds.steam,[]);
  assert.deepEqual((await catalog.verifiedArtGame(b.id)).externalIds.steam,[]);
  assert.equal((await catalog.verifiedArtGame(a.id)).allowArtSearch,false);
  assert.equal((await catalog.verifiedArtGame(b.id)).allowArtSearch,false);
});
test('parent, remake, edition and expansion references survive normalization',()=>{
  const g=fromIgdb({id:70,name:'Fixture',parent_game:1,remakes:[2],expanded_games:[3],expansions:[4]});
  assert.equal(g.relationships.parentGameId,'cp_igdb_1');
  for (const [key,id] of [['remakeIds',2],['editionIds',3],['expansionIds',4]]) assert.deepEqual(g.relationships[key],['cp_igdb_'+id]);
});
test('legacy user reviews, ratings, logs and top five support migration dry-run, duplicates and reruns',async()=>{
  const store=memoryStore(), catalog=catalogue(store);const [i,r]=pair('Legacy',2001);
  await catalog.ingest(i);await catalog.ingest(r);
  registerIds([[r.externalIds.rawg[0],i.id]]);
  const old=Number(r.externalIds.rawg[0]);
  for (const name of ['reviews','ratings','statuses','playlist','likes','topGames']) {
    const slot=name==='topGames', key=slot?'0':String(old), path='users/u/'+name+'/'+key;
    const row={gameId:old,gameName:'Original saved name',text:'User words',rating:4,createdAt:'then'};
    store.set(path,row);
    const plan=await planRecord(store,path,row);
    assert.equal(plan.status,'planned');assert.deepEqual(await store.get(path),row);
    assert.deepEqual(plan.after,{...row,gameId:i.id}); assert.equal(plan.dest,'users/u/'+name+'/'+(slot?'0':i.id));
    assert.equal(archiveView({[key]:row},slot)[slot?'0':i.id].gameId,i.id);
    store.set(plan.dest,plan.after);
    assert.equal((await planRecord(store,plan.dest,plan.after)).status,'unchanged');
    if (!slot) {
      assert.equal((await planRecord(store,path,row)).status,'duplicate');
      store.set(plan.dest,{...plan.after,text:'Later edit'});assert.equal((await planRecord(store,path,row)).status,'collision');
    }
  }
  assert.equal((await planRecord(store,'users/u/notifications/1',{})).status,'out-of-scope');
});

test('overlapping archive loads share pending resolve requests with same-origin credentials',async t=>{
  const gate=Promise.withResolvers(),calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(options.credentials,'same-origin');
    calls.push(new URL(url,'http://localhost').searchParams.get('ids'));
    await gate.promise;
    return Response.json({});
  });
  const first=resolveIds(['11','12']);
  const second=resolveIds(['12','13']);
  gate.resolve();
  await Promise.all([first,second]);
  assert.deepEqual(calls,['11,12','13']);
  await resolveIds(['12']);
  assert.equal(calls.at(-1),'12');
});

test('a review keeps its discussion address when its game gets a canonical ID', () => {
  const reviews=archiveView({'875123':{id:'review-original',rating:4.5}},false,'reviews');
  assert.equal(reviews.cp_rawg_875123.reviewDocId,'875123');
  assert.equal(reviews.cp_rawg_875123.id,'review-original');
});
