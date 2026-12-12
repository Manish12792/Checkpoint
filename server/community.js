import { memo } from './transport.js';
const cached=memo(200);
export async function communityFor(store, game) {
  const ids=[...new Set([game.id,...(game.aliases || []),...game.externalIds.rawg.flatMap(id=>[id,Number(id)])])];
  return cached(JSON.stringify(ids),60000,async()=>{
    const groups={ratings:new Map(), reviews:new Map()};
    for (let i=0;i<ids.length;i+=30) {
      await Promise.all(Object.keys(groups).map(async name=>{
        const query=store.db.collectionGroup(name).where('gameId','in',ids.slice(i,i+30));
        for await (const snap of query.stream()) {
          const parts=snap.ref.path.split('/');
          if (parts.length!==4 || parts[0]!=='users') continue;
          const value=snap.data(), uid=parts[1], at=String(value.ratedAt || value.createdAt || '');
          if (groups[name].get(uid)?.at > at) continue;
          groups[name].set(uid,{uid,at,rating:value.rating,text:String(value.text || '').slice(0,4000),spoiler:!!(value.spoiler || value.containsSpoilers)});
        }
      }));
    }
    const ratings=[...groups.ratings.values()].map(v=>v.rating).filter(n=>Number.isFinite(n) && n>0 && n<=5);
    return {count:ratings.length,average:ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null,
      reviews:[...groups.reviews.values()].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,12)};
  });
}
