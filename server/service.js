import { memo, ApiError } from './transport.js';
import { confidence, relevance, titles, unique } from './model.js';
import {isAdultCategory} from '../src/utils/age.js';
import { validRef } from './catalog.js';

export function gameService(catalog, providers, clock=Date.now) {
  const cache = memo(500), artCache=memo(300);
  const sources = ['igdb','rawg'].filter(k=>providers[k]);
  const remember = (key,ttl,fn) => cache(key,ttl,fn);
  async function list(options) {
    options = {...options,q:(options.q || '').trim().toLowerCase()};
    const adult=isAdultCategory(options.genre);
    const listSources=adult ? sources.filter(s=>s==='rawg') : sources;
    const key=JSON.stringify(['exact-first-v1',listSources,options]);
    const shelf = !options.q && !options.genre && !options.feature && options.page===1 &&
      ((options.size===16 && options.ordering==='-added' && !options.yearRange) ||
       (options.size===10 && options.ordering==='-rating' && !options.yearRange) ||
       (options.size===10 && options.ordering==='-released' && options.yearRange?.startsWith('1970-01-01,')));
    return remember('list/'+key,30000,async () => {
      const cached=await catalog.searchCache(key);
      if (cached && cached.until>clock()) return cached.load();
      // Use the previous shelf for this visit. Refresh for the next visit without
      // changing the featured game under the reader.
      if (shelf && cached) {
        const previous=await cached.load();
        if (previous.games.length) {
          remember('refresh/'+key,0,refresh).catch(()=>{ /* Retry on a later visit. */ });
          return {...previous,stale:true};
        }
      }
      return refresh(cached);
    });

    async function refresh(cached) {
      const hasExact=options.q && options.page===1 && !options.feature && !options.genre && !options.yearRange;
      const [exact,responses]=await Promise.all([
        hasExact ? catalog.exact(options.q) : [],
        Promise.allSettled(listSources.map(key=>providers[key].list(options)))
      ]);
      const good=responses.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
      if (!good.length && cached) return {...await cached.load(),partial:true};
      if (!good.length && exact.length) return {games:exact,next:null,partial:true};
      if (!good.length && adult) throw new ApiError(503,'Category provider temporarily unavailable');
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
      const page={games,next:good.some(p=>p.more)?options.page+1:null,partial:good.length !== listSources.length};
      await catalog.cacheSearch(key,page,options.q ? 3600000 : shelf ? 1800000 : 120000);
      return page;
    }
  }
  async function detail(ref) {
    if (!validRef(ref)) throw new ApiError(400,'Invalid game ID');
    const key=/^\d+$/.test(ref) ? 'cp_rawg_'+ref : ref;
    return remember('detail/'+key,game=>game.partial ? 5000 : 60000,async () => {
      let game=await catalog.get(ref);
      const original=game;
      const match=String(ref).match(/^(?:cp_(igdb|rawg)_)?(\d+)$/);
      const ids=game?.externalIds || (match?{[match[1] || 'rawg']:[match[2]]}:{});
      if (!game && !match) throw new ApiError(404,'Game not found');
      let failure=false;
      const needed = sources.filter(s => ids[s]?.length &&
        !(game?.detailFetchedAt?.[s] && clock()-game.detailFetchedAt[s]<86400000));
      const fetched = await Promise.allSettled(needed.map(s=>providers[s].detail(ids[s][0])));
      // Fetch concurrently, then apply identity evidence in the original provider order.
      for (const response of fetched) {
        if (response.status === 'rejected') {
          if (response.reason?.status !== 404) failure = true;
        } else if (response.value) {
          try { game = await catalog.ingest(response.value,{detail:true}); }
          catch { failure = true; }
        }
      }
      if (!game) {
        if (failure || !sources.length || !sources.some(s=>ids[s]?.length)) throw new ApiError(503,'Game provider unavailable');
        throw new ApiError(404,'Game not found');
      }
      // Discover a counterpart only on detail. Resolve identity before using its fields.
      for (const s of sources.filter(s=>!game.externalIds[s]?.length && game.sources[0] !== 'manual')) {
        const key=JSON.stringify(['counterpart-v1',game.id,s,game.title,game.releaseYear]);
        const changed=await remember(key,3600000,async ()=>{
          const checked=await catalog.searchCache(key);
          if (checked?.until>clock()) return false;
          const data=await providers[s].list({q:game.title,page:1,size:5});
          const candidates=data.games.filter(c=>titles(c).some(t=>titles(game).includes(t))).slice(0,2);
          if (!candidates.length) {
            await catalog.cacheSearch(key,{games:[game],next:null,partial:false},3600000);
            return false;
          }
          for (const candidate of candidates) {
            let row=candidate;
            if (!candidate.developers.length) row=await providers[s].detail(candidate.externalIds[s][0]) || candidate;
            await catalog.ingest(row,{detail:row !== candidate});
          }
          return true;
        }).catch(()=>{failure=true;});
        if (changed !== false) game=await catalog.get(game.id);
      }
      return {...game,stale:failure && !!original,...(failure && {partial:true})};
    });
  }
  async function artwork(ref, coverOnly = false, checkGame) {
    if (!providers.steamGridDb) return null;
    const game=await remember('verify-art/'+ref,0,()=>catalog.verifiedArtGame(ref));
    if (!game) return null;
    if (checkGame) await checkGame(game);
    const key = JSON.stringify([coverOnly,game.id,game.externalIds.steamGridDb,game.externalIds.steam,
      game.allowArtSearch && [game.title,game.releaseYear,game.editionTitle]]);
    return artCache(key,asset=>asset?.partial ? 0 : 3600000,()=>providers.steamGridDb(game,coverOnly));
  }
  return {list,detail,artwork,async related(ref,checkGame) {
    const game=await catalog.get(ref);
    if (!game) return [];
    if (checkGame) await checkGame(game);
    const refs=unique([...Object.values(game.relationships).flat(),...game.related]).filter(validRef).slice(0,8);
    const stored=await catalog.getMany(refs);
    const rows=await Promise.all(refs.map(async (id,index)=>{
      const cached=stored[index];
      if (cached) return cached;
      const m=id.match(/^cp_(igdb|rawg)_(\d+)$/);
      if (!m || !providers[m[1]]) return null;
      return remember('related/'+id,3600000,async()=>catalog.ingest(await providers[m[1]].detail(m[2]))).catch(()=>null);
    }));
    return [...new Map(rows.filter(g=>g && g.id!==game.id).map(g=>[g.id,g])).values()];
  }};
}
