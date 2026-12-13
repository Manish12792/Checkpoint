import {isAdultCategory} from '../../src/utils/age.js';
import { normalize, names, numeric, record, safeUrl, unique } from '../model.js';
import { transport } from '../transport.js';
const media = url => safeUrl(url,['media.rawg.io']);
export function fromRawg(g, shots = [], listings = []) {
  const stores = listings.map(s => ({ url:safeUrl(s.url),name:g.stores?.find(v => v.store?.id === s.store_id)?.store?.name || 'Store' })).filter(s => s.url);
  const steam = unique(stores.map(s => new URL(s.url)).filter(u => u.hostname === 'store.steampowered.com').map(u => u.pathname.match(/^\/app\/([1-9]\d*)(?:\/|$)/)?.[1]));
  return record('rawg',g.id,{
    title:g.name,slug:g.slug || '',alternativeTitles:g.alternative_names || [],description:g.description_raw || '',
    releaseDate:g.released || null, platforms:names((g.platforms || []).map(p => p.platform).filter(Boolean)),genres:names(g.genres),
    developers:names(g.developers),publishers:names(g.publishers),tags:(g.tags || []).map(t => t.slug).filter(Boolean),
    ageRatings:g.esrb_rating ? [{ board:'ESRB',rating:g.esrb_rating.name }] : [],
    artwork:{cover:media(g.background_image),hero:media(g.background_image_additional || g.background_image),
      screenshots:unique([...shots,...(g.short_screenshots || [])].map(x => media(x.image)))},
    externalIds:{steam},stores,providerRatings:{
      ...(g.rating > 0 ? {rawg:{value:g.rating,max:5,count:g.ratings_count || 0}} : {}),
      ...(g.metacritic ? {metacritic:{value:g.metacritic,max:100}} : {})
    }
  });
}
export function rawgProvider(env,{request=transport({interval:250,timeout:5000,metric:'rawg'})}={}) {
  if (!env.RAWG_API_KEY?.trim()) return null;
  const get = (path, params = {}) => {
    const url = new URL('https://api.rawg.io/api/'+path);
    url.search = new URLSearchParams({...params,key:env.RAWG_API_KEY});
    return request(url);
  };
  return {
    async list({q,page,size,genre,feature,yearRange,ordering}) {
      if (/^https?:\/\/store\.steampowered\.com\/app\//i.test(q)) return {games:[],more:false};
      const params = {page,page_size:size};
      if (q) params.search = q;
      else params.ordering = ordering || '-added';
      if (isAdultCategory(genre) || ['horror','survival','thriller'].includes(genre)) params.tags=genre;
      else if (genre) params.genres = genre;
      if (yearRange) params.dates = yearRange;
      if (feature) {
        const [type,value] = feature.split(':');
        if (type === 'platform') params.parent_platforms=value;
        else params.tags=[params.tags,value].filter(Boolean).join(',');
      }
      const data = await get('games',params);
      let rows = data.results;
      if (q && page === 1 && !rows.some(g => normalize(g.name) === normalize(q))) {
        const exact = await get('games',{...params,search_exact:true}).catch(()=>null);
        const matches = (exact?.results || []).filter(g => normalize(g.name) === normalize(q));
        rows = [...new Map([...matches,...rows].map(g => [g.id,g])).values()];
      }
      return {games:rows.map(g => fromRawg(g)).filter(Boolean),more:!!data.next};
    },
    async identity(id) { return numeric(id) ? fromRawg(await get('games/'+id)) : null; },
    async detail(id) {
      if (!numeric(id)) return null;
      const path='games/'+id;
      const game = await get(path);
      const extra = await Promise.allSettled([get(path+'/screenshots',{page_size:10}),get(path+'/stores',{page_size:20}),get(path+'/game-series',{page_size:6})]);
      const rows = i => extra[i].value?.results || [];
      const result = fromRawg(game,rows(0),rows(1));
      if (result) result.related = rows(2).filter(x => numeric(x.id)).map(x => 'cp_rawg_'+x.id);
      return result;
    }
  };
}
