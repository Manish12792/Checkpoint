import { numeric, safeUrl } from '../model.js';
import { memo, transport } from '../transport.js';
export function steamGridProvider(env,{request=transport({interval:300,timeout:3000,metric:'steamgrid'})}={}) {
  if (!env.STEAMGRIDDB_API_KEY?.trim()) return null;
  const get = async path => {
    const result = await request('https://www.steamgriddb.com/api/v2/'+path,{headers:{Authorization:'Bearer '+env.STEAMGRIDDB_API_KEY}});
    return result.success ? result.data : null;
  };
  const selected = memo(2000);
  const steamIds = memo(500);
  return async (game, coverOnly = false) => {
    let id = game.externalIds.steamGridDb[0];
    if (!id) {
      const app = game.externalIds.steam.find(numeric);
      if (!app) return null;
      id = await steamIds(app, value=>value ? 3600000 : 0, async ()=>{
        const match = await get('games/steam/'+app);
        if (!numeric(match?.id) || (match.steam_appid != null && String(match.steam_appid) !== app)) return null;
        return String(match.id);
      });
    }
    if (!numeric(id)) return null;
    const kinds = {cover:['grids','&dimensions=600x900,342x482,660x930'],horizontal:['grids','&dimensions=920x430,460x215'],hero:['heroes',''],logo:['logos','&mimes=image/png'],icon:['icons','']};
    const requested = coverOnly === 'hero' ? {hero:kinds.hero}
      : coverOnly === 'detail' ? {cover:kinds.cover,hero:kinds.hero}
      : coverOnly ? {cover:kinds.cover} : kinds;
    let partial=false;
    const assets = await Promise.all(Object.entries(requested).map(async ([kind,[endpoint,params]]) => {
      return selected(id+'/'+kind,86400000,async()=>{
      const rows = await get(endpoint+'/game/'+id+'?nsfw=false&humor=false&epilepsy=false&types=static'+params);
      const usable = (rows || []).filter(x => x.nsfw === false && !x.humor && !x.epilepsy && safeUrl(x.url,['cdn2.steamgriddb.com','cdn.steamgriddb.com']));
      usable.sort((a,b)=>(b.score ?? 0)-(a.score ?? 0) || a.id-b.id);
      return [kind,usable.slice(0,1).map(x => ({id:x.id,url:x.url,author:x.author?.name || '',source:'steamGridDb'}))];
      }).catch(()=>{partial=true; return [kind,[]];});
    }));
    return {gameId:id,assets:Object.fromEntries(assets),...(partial && {partial:true})};
  };
}
