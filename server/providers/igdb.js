import {isAdultCategory} from '../../src/utils/age.js';
import { normalize, names, numeric, internal, record, unique } from '../model.js';
import { ApiError, transport } from '../transport.js';

const fields = [
  'name','slug','summary','storyline','first_release_date','version_title','release_dates.date','release_dates.platform.name','alternative_names.name','game_localizations.name','platforms.name','genres.name',
  'involved_companies.company.name','involved_companies.developer','involved_companies.publisher','franchises.name','collections.name',
  'game_type.type','game_modes.name','game_engines.name','age_ratings.organization.name','age_ratings.rating_category.rating',
  'cover.image_id','artworks.image_id','screenshots.image_id','videos.video_id','parent_game','version_parent','remakes','remasters',
  'expanded_games','expansions','standalone_expansions','dlcs','ports','similar_games','external_games.uid','external_games.external_game_source',
  'total_rating','total_rating_count'
].join(',');
const img = (obj,size) => /^[\w-]+$/.test(obj?.image_id || '') ? 'https://images.igdb.com/igdb/image/upload/t_'+size+'/'+obj.image_id+'.jpg' : null;
const iso = seconds => seconds && Number.isFinite(seconds) ? new Date(seconds*1000).toISOString().slice(0,10) : null;
const refs = ids => (ids || []).filter(numeric).map(id => internal('igdb',id));
export function fromIgdb(g) {
  const companies = g.involved_companies || [];
  const relationships = {
    parentGameId: refs([g.parent_game || g.version_parent])[0] || null, remakeIds: refs(g.remakes), remasterIds: refs(g.remasters),
    editionIds: refs(g.expanded_games), expansionIds: refs([...(g.expansions || []), ...(g.standalone_expansions || [])]),
    dlcIds: refs(g.dlcs), portIds: refs(g.ports)
  };
  const external = source => unique((g.external_games || []).filter(x => x.external_game_source === source && numeric(x.uid)).map(x => String(x.uid)));
  return record('igdb',g.id,{
    title:g.name, slug:g.slug || '', alternativeTitles:unique([...names(g.alternative_names), ...names(g.game_localizations)]),
    editionTitle:g.version_title || '',releaseDates:(g.release_dates || []).filter(r=>r.date).map(r=>({date:iso(r.date),platform:r.platform?.name || ''})),
    description:g.summary || g.storyline || '', releaseDate:iso(g.first_release_date), platforms:names(g.platforms), genres:names(g.genres),
    developers:names(companies.filter(x => x.developer).map(x => x.company).filter(Boolean)),
    publishers:names(companies.filter(x => x.publisher).map(x => x.company).filter(Boolean)),
    gameType:g.game_type?.type || null, gameModes:names(g.game_modes), gameEngines:names(g.game_engines),
    franchises:names(g.franchises),collections:names(g.collections),
    ageRatings:(g.age_ratings || []).map(x => ({ board:x.organization?.name || '', rating:x.rating_category?.rating || '' })).filter(x => x.rating),
    artwork:{cover:img(g.cover,'cover_big'),hero:img(g.artworks?.[0],'1080p'),screenshots:unique((g.screenshots || []).map(x => img(x,'screenshot_big')))},
    trailers:(g.videos || []).filter(v => /^[\w-]{11}$/.test(v.video_id)).map(v => 'https://www.youtube.com/watch?v='+v.video_id),
    relationships,related:unique([...Object.values(relationships).flat(),...refs(g.similar_games)]),
    externalIds:{steam:external(1),gog:external(5)},
    providerRatings:g.total_rating != null ? { igdb:{value:g.total_rating,max:100,count:g.total_rating_count || 0} } : {}
  });
}
export function igdbProvider(env, { request = transport({interval:280,timeout:4500,metric:'igdb'}), oauth = transport({timeout:4000,metric:'oauth'}), now = Date.now } = {}) {
  const client = env.IGDB_CLIENT_ID, secret = env.IGDB_CLIENT_SECRET;
  if (!client?.trim() || !secret?.trim()) return null;
  let token, expires = 0, pending;
  async function access() {
    if (token && expires > now()) return token;
    if (!pending) pending = oauth('https://id.twitch.tv/oauth2/token', {
      method:'POST', body:new URLSearchParams({client_id:client,client_secret:secret,grant_type:'client_credentials'})
    }).then(data => {
      if (!data.access_token || !(data.expires_in > 0)) throw new ApiError(502,'Invalid OAuth response');
      expires = now() + data.expires_in*1000 - Math.min(60000,data.expires_in*100);
      return token = data.access_token;
    }).finally(() => {pending = null;});
    return pending;
  }
  async function games(body, retry = true) {
    const used = await access();
    try {
      const rows = await request('https://api.igdb.com/v4/games',{method:'POST',headers:{'Client-ID':client,Authorization:'Bearer '+used,'Content-Type':'text/plain'},body:'fields '+fields+'; '+body});
      return rows.map(fromIgdb).filter(Boolean);
    } catch (e) {
      if (retry && e.status === 401) { if (token === used) expires = 0; return games(body,false); }
      throw e;
    }
  }
  return {
    async list({q,page,size,yearRange,genre,feature,ordering}) {
      const where = [];
      const literal = v => JSON.stringify(v);
      if (yearRange) {
        const [from,to] = yearRange.split(',').map(s => Date.parse(s)/1000);
        where.push('first_release_date >= '+from,'first_release_date <= '+(to+86399));
      }
      if (isAdultCategory(genre)) return {games:[],more:false};
      if (genre) {
        const map = {'role-playing-games-rpg':'Role-playing (RPG)',simulation:'Simulator',platformer:'Platform',sports:'Sport'};
        const theme=['horror','survival','thriller'].includes(genre);
        where.push((theme ? 'themes.name ~ ' : 'genres.name ~ ')+literal(map[genre] || genre));
      }
      if (feature?.startsWith('platform:')) {
        const platforms = {1:'6',2:'7,8,9,38,46,48,167',3:'11,12,49,169',7:'4,18,19,20,21,24,33,37,41,130,508'};
        where.push('platforms = ('+platforms[feature.slice(9)]+')');
      }
      if (feature?.startsWith('tag:')) {
        const modes = {singleplayer:'Single player',multiplayer:'Multiplayer','co-op':'Co-operative'};
        const mode = modes[feature.slice(4)];
        if (!mode) return {games:[],more:false};
        where.push('game_modes.name = '+literal(mode));
      }
      const steamLink = q?.match(/^https?:\/\/store\.steampowered\.com\/app\/([1-9]\d{0,14})(?:[/?#].*)?$/i);
      if (steamLink) {
        if (page !== 1) return {games:[],more:false};
        const app = steamLink[1];
        const conditions = ['external_games.uid = '+literal(app), 'external_games.external_game_source = 1', ...where];
        const rows = await games('where '+conditions.join(' & ')+'; limit 50;');
        return {games:rows.filter(g=>g.externalIds.steam.includes(app)),more:false};
      }
      const order = {'-rating':'total_rating desc',rating:'total_rating asc','-released':'first_release_date desc',released:'first_release_date asc',name:'name asc','-name':'name desc','-metacritic':'aggregated_rating desc'};
      const clauses = [q && 'search '+literal(q),where.length && 'where '+where.join(' & '),!q && 'sort '+(order[ordering] || 'total_rating_count desc'),'limit '+size,'offset '+((page-1)*size)];
      let rows = await games(clauses.filter(Boolean).join('; ')+';');
      if (q && !rows.length) {
        const alias = '(alternative_names.name ~ *'+literal(q)+'* | game_localizations.name ~ *'+literal(q)+'*)';
        rows = await games('where '+[alias,...where].join(' & ')+'; limit '+size+'; offset '+((page-1)*size)+';');
      }
      const more = rows.length === size;
      if (q && page === 1 && !rows.some(g => normalize(g.title) === normalize(q))) {
        const exact = '(name ~ '+literal(q)+' | alternative_names.name ~ '+literal(q)+' | game_localizations.name ~ '+literal(q)+')';
        const matches = await games('where '+[exact,...where].join(' & ')+'; limit '+size+';').catch(()=>[]);
        rows = [...new Map([...matches,...rows].map(g => [g.id,g])).values()];
      }
      return {games:rows,more};
    },
    async detail(id) { if (!numeric(id)) return null; return (await games('where id = '+id+'; limit 1;'))[0] || null; }
  };
}
