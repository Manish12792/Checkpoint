import { ApiError, memo } from './transport.js';
const cached=memo(200);
export async function communityFor(store, game) {
  const ids=[...new Set([game.id,...(game.aliases || []),...game.externalIds.rawg.flatMap(id=>[id,Number(id)])])];
  return cached(JSON.stringify(ids),60000,async()=>{
    let remaining = 2000;
    const groups={ratings:new Map(), reviews:new Map()};
    for (let i=0;i<ids.length;i+=30) {
      await Promise.all(Object.keys(groups).map(async name=>{
        const query=store.db.collectionGroup(name).where('gameId','in',ids.slice(i,i+30)).select('gameId','id','rating','text','spoiler','containsSpoilers','createdAt','ratedAt').limit(remaining+1);
        for await (const snap of query.stream()) {
          if (--remaining < 0) throw new ApiError(503,'Community summary exceeds the read budget');
          const parts=snap.ref.path.split('/');
          if (parts.length!==4 || parts[0]!=='users') continue;
          const value=snap.data(), uid=parts[1], at=String(value.ratedAt || value.createdAt || '');
          if (groups[name].get(uid)?.at > at) continue;
          groups[name].set(uid,{uid,at,reviewDocId:parts[3],reviewId:value.id,rating:Number.isFinite(value.rating) && value.rating >= 0.5 && value.rating <= 5 ? value.rating : null,text:typeof value.text === 'string' ? value.text.slice(0,4000) : '',spoiler:!!(value.spoiler || value.containsSpoilers)});
        }
      }));
    }
    const ratings=[...groups.ratings.values()].map(v=>v.rating).filter(n=>Number.isFinite(n) && n>0 && n<=5);
    return {count:ratings.length,average:ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null,
      reviews:[...groups.reviews.values()].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,12)};
  });
}
