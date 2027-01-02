import {canViewMatureContent,hasExplicitTag,isAdultCategory,matchesAdultCategory} from '../src/utils/age.js';

async function requireAdultAccount(req,store,verified) {
  const token=req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
  if (!token) throw new ApiError(403,'Restricted catalogue');
  let account;
  try { account=verified || await store.auth.verifyIdToken(token,true); }
  catch { throw new ApiError(403,'Restricted catalogue'); }
  if (!canViewMatureContent(await store.get('users/'+account.uid+'/private/account')))
    throw new ApiError(403,'Restricted catalogue');
}

import { withTiming, timingHeader } from './timing.js';
import { ApiError } from './transport.js';
import { validRef } from './catalog.js';
import { communityFor } from './community.js';

function artSelection(kind) {
  if (kind==='cover') return true;
  return ['hero','detail','fallback'].includes(kind) ? kind : false;
}

function cardSummary(game) {
  const {id,title,aliases,externalIds,sources,providerRatings,platforms,ageRatings,genres,
    developers,publishers,releaseDate,tags,coverSources,artwork,description}=game;
  return {id,title,aliases,externalIds,sources,providerRatings,platforms,ageRatings,genres,
    developers,publishers,releaseDate,tags,coverSources,description:description?.slice(0,500),
    artwork:{cover:artwork.cover,hero:artwork.hero,screenshots:artwork.screenshots.slice(0,1)}};
}

const integer=(s,min,max) => /^\d+$/.test(s) && Number(s)>=min && Number(s)<=max;
export function listOptions(params) {
  const q=(params.get('q') || '').trim(), genre=params.get('genre') || '',feature=params.get('feature') || '',yearRange=params.get('years') || '';
  const page=params.get('page') || '1', size=params.get('size') || '16',ordering=params.get('ordering') || '-added';
  if (q.length>100 || Array.from(q).some(c=>c.charCodeAt(0)<32) || !integer(page,1,250) || !integer(size,1,40) ||
      (genre && !/^[a-z0-9-]{1,60}$/.test(genre)) ||
      (feature && !/^(platform:[1237]|tag:(full-controller-support|singleplayer|multiplayer|co-op|open-world|atmospheric))$/.test(feature)) ||
      (yearRange && (!/^\d{4}-\d\d-\d\d,\d{4}-\d\d-\d\d$/.test(yearRange) || !yearRange.split(',').every(s=>Number.isFinite(Date.parse(s))) || yearRange.slice(0,10)>yearRange.slice(11))) ||
      !['-added','-rating','rating','-released','released','name','-name','-metacritic'].includes(ordering)) throw new ApiError(400,'Invalid catalogue filters');
  return {q,genre,feature,yearRange,page:Number(page),size:Number(size),ordering};
}
export function handler({service,catalog,store,status,limit=100,clock=Date.now}) {
  const clients=new Map();
  let globalCount=0, reset=0;
  return (req,res)=>withTiming(async ()=>{
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    try {
      if (req.method!=='GET') throw new ApiError(405,'GET required');
      if (req.headers['sec-fetch-site']==='cross-site') throw new ApiError(403,'Cross-site access denied');
      if (req.url.length>6000) throw new ApiError(414,'Request too long');
      if (clock()>=reset) {clients.clear();globalCount=0;reset=clock()+60000;}
      const vercelIp = process.env.VERCEL === '1' && req.headers['x-vercel-forwarded-for'];
      const ip = typeof vercelIp === 'string' ? vercelIp.split(',')[0].trim() : req.socket.remoteAddress;
      const count = (clients.get(ip) || 0)+1;
      if (count>limit || ++globalCount>1200) {res.setHeader('Retry-After',String(Math.ceil((reset-clock())/1000)));throw new ApiError(429,'Too many catalogue requests');}
      clients.set(ip,count);
      const {pathname,searchParams}=new URL(req.url,'http://localhost');
      let result, publicCatalogue=false, artwork=false;
      if (pathname==='/api/catalog/status') result=status;
      else {
        if (!service) throw new ApiError(503,'Configure CATALOG_PROJECT_ID for catalogue storage');
        if (pathname==='/api/catalog/games') {
          const options=listOptions(searchParams);
          const adult=isAdultCategory(options.genre);
          if (adult) await requireAdultAccount(req,store);
          result=await service.list(options);
          result={...result,games:result.games.filter(game=>adult ? matchesAdultCategory(game,options.genre) : !hasExplicitTag(game))};
          publicCatalogue=!options.q && !result.partial;
          if (searchParams.get('view')==='cards') result={...result,games:result.games.map(cardSummary)};
        }
        else if (pathname==='/api/catalog/resolve') {
          const ids=[...new Set((searchParams.get('ids') || '').split(','))];
          if (ids.length>80 || !ids.every(validRef)) throw new ApiError(400,'Invalid game IDs');
          const games=await catalog.getMany(ids);
          result=Object.fromEntries(ids.map((id,i)=>[id,games[i]?.id || (/^\d+$/.test(id)?'cp_rawg_'+id:id)]));
        } else {
          const route=pathname.match(/^\/api\/catalog\/games\/([^/]+)(?:\/(artwork|related|community))?$/);
          if (!route || !validRef(route[1])) throw new ApiError(404,'Unknown catalogue route');
          const [,id,part]=route;
          const checkGame=game=>hasExplicitTag(game) ? requireAdultAccount(req,store) : undefined;
          publicCatalogue=!part;
          if (part==='community') {
            const token=req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
            if (!token) throw new ApiError(401,'Sign in to see community journals');
            let account;
            try {account=await store.auth.verifyIdToken(token,true);} catch {throw new ApiError(401,'Sign in again');}
            const game=await catalog.get(id);
            if (!game) throw new ApiError(404,'Game not found');
            if (hasExplicitTag(game)) await requireAdultAccount(req,store,account);
            result=await communityFor(store,game);
          } else if (part==='artwork') {
            result=await service.artwork(id,artSelection(searchParams.get('kind')),checkGame);
            artwork=!!result?.assets;
          }
          else if (part==='related') result=(await service.related(id,checkGame)).filter(game=>!hasExplicitTag(game));
          else {
            result=await service.detail(id);
            if (hasExplicitTag(result)) await requireAdultAccount(req,store);
          }
        }
      }
      const body=JSON.stringify(result);
      if ((publicCatalogue || artwork) && !result?.partial && !result?.stale && !('authorization' in req.headers) && !('cookie' in req.headers)) {
        res.setHeader('Vary','Sec-Fetch-Site, Authorization, Cookie');
        res.setHeader('Cache-Control',artwork ? 'private, max-age=1800' : 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
      }
      res.setHeader('Server-Timing',timingHeader());
      res.end(body);
    } catch (error) {
      res.setHeader('Server-Timing',timingHeader());
      res.statusCode=error instanceof ApiError ? error.status : 503;
      res.end(JSON.stringify({error:error instanceof ApiError ? error.message : 'Catalogue temporarily unavailable'}));
    }
  });
}
