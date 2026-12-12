import { memo, ApiError } from './transport.js';
import { confidence, relevance, titles, unique } from './model.js';
import { validRef } from './catalog.js';

export function gameService(catalog, providers, clock=Date.now) {
  const cache = memo(500), artCache=memo(300);
  const sources = ['igdb','rawg'].filter(k=>providers[k]);
  const remember = (key,ttl,fn) => cache(key,ttl,fn);
  async function list(options) {
    options = {...options,q:(options.q || '').trim().toLowerCase()};
    const key=JSON.stringify(['exact-first-v1',sources,options]);
    return remember('list/'+key,30000,async () => {
      const cached=await catalog.searchCache(key);
      if (cached && cached.until>clock()) return cached;
      const exact=options.q && options.page===1 && !options.feature && !options.genre && !options.yearRange ? await catalog.exact(options.q) : [];
      const responses = await Promise.allSettled(sources.map(key=>providers[key].list(options)));
      const good=responses.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
      if (!good.length && cached) return {...cached,partial:true};
      if (!good.length && exact.length) return {games:exact,next:null,partial:true};
      if (!good.length) throw new ApiError(503,sources.length?'Game providers are temporarily unavailable':'Configure IGDB_CLIENT_ID and IGDB_CLIENT_SECRET or RAWG_API_KEY on the server');
      // Small batches limit transaction contention when popular series share an alias.
      const rows=good.flatMap(p=>p.games);
      // RAWG summaries omit companies. Hydrate at most two ambiguous hits per search window.
      if (options.q && providers.rawg?.identity) {
        const primary=rows.filter(g=>g.sources.includes('igdb'));
        const ambiguous=rows.filter(g=>g.sources[0]==='rawg' && !g.developers.length && primary.some(p=>{
          const score=confidence(p,g);
          return score>=55 && score<90 && (!p.releaseYear || !g.releaseYear || Math.abs(p.releaseYear-g.releaseYear)<=1);
        })).slice(0,2);
        await Promise.all(ambiguous.map(async g=>{
          const stored=await catalog.get(g.id);
          if (stored?.developers.length && stored.lastFetchedAt && clock()-stored.lastFetchedAt<86400000) return;
          const rich=await remember('identity/'+g.id,3600000,()=>providers.rawg.identity(g.externalIds.rawg[0])).catch(()=>null);
          if (rich) rows[rows.indexOf(g)]=rich;
        }));
      }
      const hydrated=[...exact];
      for (let i=0;i<rows.length;i+=5) hydrated.push(...await Promise.all(rows.slice(i,i+5).map(g=>catalog.ingest(g))));
      const redirects=new Map(hydrated.flatMap(g=>(g.aliases || []).map(a=>[a,g.id])));
      let games=[...new Map(hydrated.filter(g=>!redirects.has(g.id)).map(g=>[g.id,g])).values()];
      if (options.q) games.sort((a,b)=>relevance(b,options.q)-relevance(a,options.q) || a.title.localeCompare(b.title));
      else if (options.ordering?.includes('released') || options.ordering?.includes('name')) {
        const field=options.ordering.includes('name')?'title':'releaseDate';
        games.sort((a,b)=>(a[field] || '').localeCompare(b[field] || '')*(options.ordering.startsWith('-')?-1:1));
      } else if (options.ordering?.includes('rating') || options.ordering === '-metacritic') {
        const rating=g=>{const r=options.ordering === '-metacritic'?g.providerRatings.metacritic:g.providerRatings.igdb || g.providerRatings.rawg;return r?r.value/r.max:0;};
        games.sort((a,b)=>(rating(a)-rating(b))*(options.ordering.startsWith('-')?-1:1));
      }
      const page={games,next:good.some(p=>p.more)?options.page+1:null,partial:good.length !== sources.length};
      await catalog.cacheSearch(key,page,options.q ? 3600000 : 120000);
      return page;
    });
  }
  async function detail(ref) {
    if (!validRef(ref)) throw new ApiError(400,'Invalid game ID');
    return remember('detail/'+ref,60000,async () => {
      let game=await catalog.get(ref);
      const original=game;
      const match=String(ref).match(/^(?:cp_(igdb|rawg)_)?(\d+)$/);
      const ids=game?.externalIds || (match?{[match[1] || 'rawg']:[match[2]]}:{});
      if (!game && !match) throw new ApiError(404,'Game not found');
      let failure=false;
      for (const s of sources) {
        const id=ids[s]?.[0];
        if (!id || (game?.detailFetchedAt?.[s] && clock()-game.detailFetchedAt[s]<86400000)) continue;
        try {
          const row=await providers[s].detail(id);
          if (row) game=await catalog.ingest(row,{detail:true});
        } catch (e) { if (e.status !== 404) failure=true; }
      }
      if (!game) {
        if (failure || !sources.length || !sources.some(s=>ids[s]?.length)) throw new ApiError(503,'Game provider unavailable');
        throw new ApiError(404,'Game not found');
      }
      // Discover a counterpart only on detail. Resolve identity before using its fields.
      for (const s of sources.filter(s=>!game.externalIds[s]?.length && game.sources[0] !== 'manual')) {
        await remember('counterpart/'+game.id+'/'+s,3600000,async ()=>{
          const data=await providers[s].list({q:game.title,page:1,size:5});
          for (const candidate of data.games.filter(c=>titles(c).some(t=>titles(game).includes(t))).slice(0,2)) {
            let row=candidate;
            if (!candidate.developers.length) row=await providers[s].detail(candidate.externalIds[s][0]) || candidate;
            await catalog.ingest(row,{detail:row !== candidate});
          }
          return true;
        }).catch(()=>{failure=true;});
        game=await catalog.get(game.id);
      }
      return {...game,stale:failure && !!original};
    });
  }
  async function artwork(ref, coverOnly = false) {
    const game=await catalog.verifiedArtGame(ref);
    if (!game || !providers.steamGridDb) return null;
    return artCache('art/'+coverOnly+'/'+game.id+'/'+game.externalIds.steamGridDb.join(',')+'/'+game.externalIds.steam.join(','),3600000,()=>providers.steamGridDb(game,coverOnly));
  }
  return {list,detail,artwork,async related(ref) {
    const game=await catalog.get(ref);
    if (!game) return [];
    const refs=unique([...Object.values(game.relationships).flat(),...game.related]).slice(0,8);
    const rows=await Promise.all(refs.map(async id=>{
      const cached=await catalog.get(id);
      if (cached) return cached;
      const m=id.match(/^cp_(igdb|rawg)_(\d+)$/);
      if (!m || !providers[m[1]]) return null;
      return remember('related/'+id,3600000,async()=>catalog.ingest(await providers[m[1]].detail(m[2]))).catch(()=>null);
    }));
    return [...new Map(rows.filter(g=>g && g.id!==game.id).map(g=>[g.id,g])).values()];
  }};
}
