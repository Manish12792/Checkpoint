import { registerIds } from './gameIds.js';
const root='/api/catalog/games';
async function read(path,signal,token) {
  const r=await fetch(path,{signal,credentials:token?'same-origin':'omit',headers:token?{Authorization:'Bearer '+token}:{}});
  if (!r.ok) { const error=new Error(r.status===404?'Game not found':'Catalogue temporarily unavailable'); error.status=r.status; throw error; }
  return r.json();
}
// Public catalogue only. Each subscriber can leave independently.
const active = new Map();
const recent = new Map();
async function publicRead(path,signal) {
  signal?.throwIfAborted();
  const cached=recent.get(path);
  if (cached && cached.until>Date.now()) return cached.value;
  let entry=active.get(path);
  if (!entry) {
    const controller=new AbortController();
    entry={controller, users:0};
    entry.promise=read(path,controller.signal).then(value=>{
      if (value && !value.partial && !value.stale && !controller.signal.aborted) {
        if (recent.size>=80) recent.delete(recent.keys().next().value);
        recent.set(path,{value,until:Date.now()+30000});
      }
      return value;
    }).finally(()=>{ if (active.get(path)===entry) active.delete(path); });
    active.set(path,entry);
  }
  entry.users++;
  return new Promise((resolve,reject)=>{
    const abort=()=>{
      if (--entry.users===0 && active.get(path)===entry) {
        active.delete(path);
        entry.controller.abort();
      }
      reject(signal.reason);
    };
    signal?.addEventListener('abort',abort,{once:true});
    entry.promise.then(resolve,reject).finally(()=>signal?.removeEventListener('abort',abort));
  });
}
const objects=values=>values.map(name=>({id:name,name,slug:name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'')}));
export function present(g) {
  registerIds([...g.externalIds.rawg,...(g.aliases || [])].map(a=>[a,g.id]));
  const score=g.providerRatings.igdb || g.providerRatings.rawg;
  const platforms=objects(g.platforms).map(platform=>({platform}));
  const esrb=g.ageRatings.find(r=>/esrb|entertainment software rating/i.test(r.board));
  const restricted=esrb && /^(m|ao|mature|adults only)\b/i.test(esrb.rating);
  return {...g,name:g.title,released:g.releaseDate,description_raw:g.description,
    background_image:g.artwork.cover || g.artwork.hero || null,hero:g.artwork.hero || g.artwork.screenshots[0] || g.artwork.cover,
    platforms,parent_platforms:platforms,genres:objects(g.genres),developers:objects(g.developers),publishers:objects(g.publishers),
    rating:score?score.value*5/score.max:null,ratingSource:g.providerRatings.igdb?'IGDB':'RAWG',ratings_count:score?.count,
    metacritic:g.providerRatings.metacritic?.value,esrb_rating:esrb?{name:esrb.rating,slug:restricted?'mature':''}:null,
    tags:g.tags.map(slug=>({slug}))};
}
export async function getDiscoverFilteredGames({query='',genre='',feature='',yearRange='',ordering='-added',page=1,pageSize=20,signal}) {
  const params=new URLSearchParams({view:'cards',q:query.trim().toLowerCase(),genre,feature,years:yearRange,ordering,page,size:pageSize});
  const data=await publicRead(root+'?'+params,signal);
  return {results:data.games.map(present),next:data.next,partial:data.partial};
}
export const searchGames=(query,page,pageSize,signal)=>getDiscoverFilteredGames({query,page,pageSize,signal});
export const getTrendingGames=(page,pageSize)=>getDiscoverFilteredGames({page,pageSize});
export const getTopRatedGames=(page,pageSize)=>getDiscoverFilteredGames({page,pageSize,ordering:'-rating'});
export const getNewReleases=(page,pageSize)=>getDiscoverFilteredGames({page,pageSize,ordering:'-released',yearRange:'1970-01-01,'+new Date().toISOString().slice(0,10)});
export const getGameDetails=async(id,signal)=>present(await publicRead(root+'/'+encodeURIComponent(id),signal));
export const getArtwork=(id,signal,kind='detail')=>publicRead(root+'/'+id+'/artwork?kind='+kind,signal);
export const getPoster=(id,signal)=>publicRead(root+'/'+id+'/artwork?kind=cover',signal);
export const getRelated=async(id,signal)=>(await publicRead(root+'/'+id+'/related',signal)).map(present);
export const getCommunity=(id,token,signal)=>read(root+'/'+id+'/community',signal,token);
