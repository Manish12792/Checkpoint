import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { getArtwork } from '../src/api/games.js';
import { artworkId, artworkState, catalogImages } from '../src/utils/artwork.js';
import { steamGridProvider } from '../server/providers/steamgrid.js';

const game = { id: 'cp_igdb_8', externalIds: { steamGridDb: ['42'], steam: [] } };
const art = (format, url) => ({ gameId: '42', assets: { [format]: [{ url }] } });

test('untagged playlist covers retry a 403 using the current account and never reuse protected results', async t => {
  const firebase = new URL('../src/config/firebase.js', import.meta.url).href;
  const hooks = registerHooks({load(url, context, next) {
    if (url !== firebase) return next(url, context);
    return {format:'module',shortCircuit:true,source:"export const auth={currentUser:{getIdToken:async()=> 'fixture'}}"};
  }});
  t.after(() => hooks.deregister());
  const calls=[];
  t.mock.method(globalThis,'fetch',async (_url,options) => {
    calls.push(options.headers?.Authorization);
    if (calls.length!==2) return new Response(null,{status:403});
    return Response.json(art('cover','verified-image'));
  });
  const result=await getArtwork('cp_igdb_1942',undefined,'cover');
  assert.equal(result.assets.cover[0].url,'verified-image');
  await assert.rejects(getArtwork('cp_igdb_1942',undefined,'cover'),{status:403});
  assert.deepEqual(calls,[undefined,'Bearer fixture','Bearer fixture']);
  assert.equal(artworkState('cover',{denied:true}).status,'unavailable');
});

test('catalog images stay hidden while either SteamGridDB lookup is pending', () => {
  const empty = { gameId: '42', assets: { cover: [] } };
  for (const kind of ['hero', 'cover']) {
    assert.equal(artworkState(kind, undefined).status, 'pending');
    assert.equal(artworkState(kind, empty).status, 'expand');
    assert.equal(artworkState(kind, empty, { partial: true }).status, 'unavailable');
    assert.equal(artworkState(kind, empty, empty).status, 'catalog');
    assert.equal(artworkState(kind, null).status, 'catalog');
    assert.equal(artworkState(kind, art(kind, 'primary')).asset.url, 'primary');
  }
});

test('use another SteamGridDB format before the catalog, including after a CDN error', () => {
  const cover = art('cover', 'cover-url');
  const hero = art('hero', 'hero-url');
  assert.equal(artworkState('cover', hero).asset.url, 'hero-url');
  assert.equal(artworkState('hero', cover).asset.url, 'cover-url');
  const failed = ['hero-url'];
  assert.equal(artworkState('hero', hero, undefined, failed).status, 'expand');
  const alternatives = { assets: { ...cover.assets, ...hero.assets, ...art('horizontal', 'wide').assets } };
  assert.equal(artworkState('hero', hero, alternatives, failed).asset.url, 'wide');
  assert.equal(artworkState('hero', hero, alternatives, [...failed, 'wide', 'cover-url']).status, 'catalog');
});

test('saved entries resolve by game ID, independent of their old image URL or activity ID', () => {
  const entry = { id: 'review-1', gameId: game.id, gameImage: 'saved-url' };
  assert.equal(artworkId(entry), game.id);
  assert.equal(artworkId(game), game.id);
  assert.equal(artworkId({ ...game, externalIds: { steam: [], steamGridDb: [] } }), game.id);
  assert.deepEqual(catalogImages(entry, 'cover'), ['saved-url']);
});

test('a catalog game without a Steam ID needs one verified title and year match', async () => {
  const entry = {title:'Fixture II', releaseYear:2011, allowArtSearch:true, externalIds:{steam:[],steamGridDb:[]}};
  const match = {id:42, name:'Fixture 2', verified:true, release_date:1303084800};
  const lookup = rows => steamGridProvider({STEAMGRIDDB_API_KEY:'fixture'}, {request:async path => ({
    success:true, data:path.includes('/search/autocomplete/') ? rows : []
  })})(entry, 'hero');
  assert.equal((await lookup([match])).gameId,'42');
  assert.equal(await lookup([match, {...match,id:43}]),null);
  assert.equal(await lookup([{...match,verified:false}]),null);
  assert.equal(await lookup([{...match,release_date:1234567890}]),null);
  assert.equal(await lookup([{...match,name:'Fixture 2 Remastered'}]),null);
});

test('a missing Steam app mapping does not hide another verified match', async () => {
  const provider = steamGridProvider({ STEAMGRIDDB_API_KEY: 'fixture' }, { request: async url => {
    if (url.endsWith('/games/steam/8')) throw Object.assign(new Error('Not found'), {status: 404});
    if (url.endsWith('/games/steam/9')) return {success: true, data: {id: 42, steam_appid: 9}};
    return {success: true, data: []};
  } });
  const result = await provider({externalIds: {steamGridDb: [], steam: ['8', '9']}}, 'hero');
  assert.equal(result.gameId, '42');
});

test('expanded lookup reuses the primary query and checks other sizes safely', async () => {
  const paths = [];
  const provider = steamGridProvider({ STEAMGRIDDB_API_KEY: 'fixture' }, { request: async url => {
    paths.push(url);
    if (!url.includes('/grids/') || url.includes('dimensions=')) return { success: true, data: [] };
    return { success: true, data: [
      { id: 1, nsfw: true, score: 100, url: 'https://cdn2.steamgriddb.com/unsafe' },
      { id: 2, nsfw: false, score: 10, url: 'https://cdn2.steamgriddb.com/grid' },
      { id: 3, nsfw: false, score: 1, url: 'https://cdn2.steamgriddb.com/next' },
    ] };
  } });
  const primary = await provider(game, true);
  assert.equal(paths.length, 1);
  const fallback = await provider(game, 'fallback');
  assert.equal(new Set(paths).size, paths.length);
  const {asset} = artworkState('cover', primary, fallback);
  assert.equal(asset.id, 2);
  assert.equal(artworkState('cover', primary, fallback, [asset.url]).asset.id, 3);
});
