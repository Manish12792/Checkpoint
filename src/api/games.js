import { registerIds } from './gameIds.js';
const root='/api/catalog/games';
async function read(path,signal,token) {
  const r=await fetch(path,{signal,headers:token?{Authorization:'Bearer '+token}:{}});
  if (!r.ok) { const error=new Error(r.status===404?'Game not found':'Catalogue temporarily unavailable'); error.status=r.status; throw error; }
  return r.json();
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
  const params=new URLSearchParams({q:query,genre,feature,years:yearRange,ordering,page,size:pageSize});
  const data=await read(root+'?'+params,signal);
  return {results:data.games.map(present),next:data.next,partial:data.partial};
}
export const searchGames=(query,page,pageSize,signal)=>getDiscoverFilteredGames({query,page,pageSize,signal});
export const getTrendingGames=(page,pageSize)=>getDiscoverFilteredGames({page,pageSize});
export const getTopRatedGames=(page,pageSize)=>getDiscoverFilteredGames({page,pageSize,ordering:'-rating'});
export const getNewReleases=(page,pageSize)=>getDiscoverFilteredGames({page,pageSize,ordering:'-released',yearRange:'1970-01-01,'+new Date().toISOString().slice(0,10)});
export const getGameDetails=async(id,signal)=>present(await read(root+'/'+encodeURIComponent(id),signal));
export const getArtwork=(id,signal)=>read(root+'/'+id+'/artwork',signal);
export const getPoster=(id,signal)=>read(root+'/'+id+'/artwork?kind=cover',signal);
export const getRelated=async(id,signal)=>(await read(root+'/'+id+'/related',signal)).map(present);
export const getCommunity=(id,token,signal)=>read(root+'/'+id+'/community',signal,token);
