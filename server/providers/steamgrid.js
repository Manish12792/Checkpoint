import { normalize, numeric, safeUrl } from '../model.js';
import { memo, transport } from '../transport.js';
export function steamGridProvider(env,{request=transport({interval:300,timeout:3000,concurrency:4,metric:'steamgrid'})}={}) {
  if (!env.STEAMGRIDDB_API_KEY?.trim()) return null;
  const get = async path => {
    try {
      const result = await request('https://www.steamgriddb.com/api/v2/'+path,{headers:{Authorization:'Bearer '+env.STEAMGRIDDB_API_KEY}});
      if (!result.success) throw new Error('SteamGridDB lookup failed');
      return result.data;
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  };
  const selected = memo(2000);
  const steamIds = memo(500);
  const titleIds = memo(500);
  async function findByTitle(game) {
    const title = game.title.trim();
    const name = normalize(title);
    if (!name || !game.releaseYear || (game.editionTitle && !name.includes(normalize(game.editionTitle)))) return null;
    return titleIds(JSON.stringify([name,game.releaseYear]),3600000,async () => {
      const rows = await get('search/autocomplete/'+encodeURIComponent(title));
      const matches = (rows || []).filter(row => row.verified === true && numeric(row.id)
        && normalize(row.name) === name && row.release_date != null
        && new Date(row.release_date * 1000).getUTCFullYear() === game.releaseYear);
      return matches.length === 1 ? String(matches[0].id) : null;
    });
  }
  return async (game, coverOnly = false) => {
    let id = game.externalIds.steamGridDb[0];
    if (!id) {
      for (const app of game.externalIds.steam.filter(numeric)) {
        id = await steamIds(app, value=>value ? 3600000 : 0, async ()=>{
          const match = await get('games/steam/'+app);
          if (!numeric(match?.id) || (match.steam_appid != null && String(match.steam_appid) !== String(app))) return null;
          return String(match.id);
        });
        if (id) break;
      }
    }
    if (!id && game.allowArtSearch) id = await findByTitle(game);
    if (!numeric(id)) return null;
    const kinds = {cover:['grids','&dimensions=600x900,342x482,660x930'],horizontal:['grids','&dimensions=920x430,460x215'],hero:['heroes',''],logo:['logos','&mimes=image/png'],icon:['icons','']};
    // Broaden the search only when the preferred format is missing or broken.
    const requested = coverOnly === 'fallback' ? {...kinds,grid:['grids','']}
      : coverOnly === 'hero' ? {hero:kinds.hero}
      : coverOnly === 'detail' ? {cover:kinds.cover,hero:kinds.hero}
      : coverOnly ? {cover:kinds.cover} : kinds;
    let partial=false;
    const assets = await Promise.all(Object.entries(requested).map(async ([kind,[endpoint,params]]) => {
      const choices = await selected(id+'/'+kind,86400000,async()=>{
        const rows = await get(endpoint+'/game/'+id+'?nsfw=false&humor=false&epilepsy=false&types=static'+params);
        const usable = (rows || []).filter(x => x.nsfw === false && !x.humor && !x.epilepsy && safeUrl(x.url,['cdn2.steamgriddb.com','cdn.steamgriddb.com']));
        usable.sort((a,b)=>(b.score ?? 0)-(a.score ?? 0) || a.id-b.id);
        return usable.slice(0,3).map(x => ({id:x.id,url:x.url,author:x.author?.name || '',source:'steamGridDb'}));
      }).catch(()=>{partial=true; return [];});
      return [kind,coverOnly === 'fallback' ? choices : choices.slice(0,1)];
    }));
    return {gameId:id,assets:Object.fromEntries(assets),...(partial && {partial:true})};
  };
}
