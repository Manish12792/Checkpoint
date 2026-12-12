const numerals = new Map('i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi'.split(' ').map((s, i) => [s, String(i + 1)]));
export const unique = values => [...new Set(values.filter(v => v != null && v !== ''))];
export const normalize = (text = '') => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/ +/).map(x => numerals.get(x) || x).join(' ');
export const titles = g => unique([g.title, ...g.alternativeTitles].map(normalize));
export const numeric = id => /^[1-9]\d{0,14}$/.test(String(id));
export const internal = (source, id) => 'cp_' + source + '_' + id;
export const names = list => unique((list || []).map(x => x.name));
export function safeUrl(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && (!hosts || hosts.includes(url.hostname)) ? url.href : null;
  } catch { return null; }
}
const blankArtwork = () => ({ cover: null, hero: null, horizontal: null, logo: null, icon: null, screenshots: [] });
export function record(source, id, fields) {
  if (!numeric(id) || !fields.title?.trim()) return null;
  const game = {
    id: internal(source,id), title: '', alternativeTitles: [], slug: '', description: '', releaseDate: null,
    gameType: null, editionTitle: '', releaseDates: [], platforms: [], genres: [], developers: [], publishers: [], franchises: [], collections: [],
    gameModes: [], gameEngines: [], ageRatings: [], trailers: [], tags: [], stores: [], related: [],
    providerRatings: {}, relationships: {}, sources: [source], fieldSources: {},
    ...fields, externalIds: { igdb: [], rawg: [], steam: [], steamGridDb: [], ...fields.externalIds, [source]: [String(id)] },
    artwork: { ...blankArtwork(), ...fields.artwork }
  };
  game.coverSources = game.artwork.cover ? {[source]:game.artwork.cover} : {};
  game.normalizedTitle = normalize(game.title);
  game.releaseYear = Number(game.releaseDate?.slice(0,4)) || null;
  for (const [k,v] of Object.entries(game)) if (hasValue(v)) game.fieldSources[k] = source;
  for (const [k,v] of Object.entries(game.artwork)) if (hasValue(v)) game.fieldSources['artwork.'+k] = source;
  return game;
}
const hasValue = v => v != null && v !== '' && (typeof v !== 'object' || Object.keys(v).length > 0);
const union = (a,b) => [...new Map([...a,...b].map(v => [JSON.stringify(v),v])).values()];
export function combine(base, incoming) {
  const out = structuredClone(base);
  const protectedFields = new Set(['id','sources','fieldSources','coverSources','externalIds','artwork','providerRatings','relationships','createdAt','updatedAt','lastFetchedAt','detailFetchedAt','aliases']);
  function mergeField(target, k, value, path) {
    if (!hasValue(value)) return;
    const src = incoming.fieldSources[path] || incoming.sources[0];
    const preferred = !hasValue(target[k]) || src === 'igdb' || out.fieldSources[path] !== 'igdb';
    if (Array.isArray(value)) target[k] = (preferred ? union(value, target[k] || []) : union(target[k] || [], value)).slice(0,120);
    else if (preferred) target[k] = value;
    if (preferred) out.fieldSources[path] = src;
  }
  for (const [k,v] of Object.entries(incoming)) if (!protectedFields.has(k)) mergeField(out,k,v,k);
  for (const [k,v] of Object.entries(incoming.artwork)) mergeField(out.artwork,k,v,'artwork.'+k);
  for (const [k,v] of Object.entries(incoming.externalIds)) out.externalIds[k] = unique([...(out.externalIds[k] || []), ...v]);
  for (const [k,v] of Object.entries(incoming.relationships)) mergeField(out.relationships,k,v,'relationships.'+k);
  const covers = g => ({...(g.artwork.cover ? {[g.fieldSources['artwork.cover'] || g.sources[0]]:g.artwork.cover} : {}),...g.coverSources});
  out.coverSources = {...covers(base),...covers(incoming)};
  Object.assign(out.providerRatings, incoming.providerRatings);
  out.sources = unique([...base.sources,...incoming.sources]);
  out.alternativeTitles = unique([...out.alternativeTitles, base.title, incoming.title]).filter(t => t !== out.title);
  out.normalizedTitle = normalize(out.title);
  out.releaseYear = Number(out.releaseDate?.slice(0,4)) || null;
  return out;
}
const overlap = (a,b) => a.some(v => b.includes(v));
const edition = title => normalize(title).match(/\b(?:fes|portable|reload|golden|royal|strikers|remake|remastered?|definitive|ultimate|deluxe|complete|edition|part \d+|hd)\b/g)?.join(' ') || '';
export const thresholds = { high: 90, medium: 55 };
export function confidence(a,b) {
  const native = ['igdb','rawg'].some(p => overlap(a.externalIds[p],b.externalIds[p]));
  if (native) return 100;
  const verified = ['steam','gog'].some(p => overlap(a.externalIds[p] || [],b.externalIds[p] || []));
  const ambiguousNative = ['igdb','rawg'].some(p => a.externalIds[p].length && b.externalIds[p].length);
  const gap = a.releaseYear && b.releaseYear ? Math.abs(a.releaseYear-b.releaseYear) : null;
  const sameTitle = overlap(titles(a),titles(b));
  const supportedPort = a.releaseDates.some(r=>r.date === b.releaseDate) || b.releaseDates.some(r=>r.date === a.releaseDate);
  const [left,right] = [a,b].map(g=>normalize(g.title));
  const extraTitle = !sameTitle && (left.startsWith(right+' ') || right.startsWith(left+' '));
  const numbers = t => t.match(/\b\d+\b/g)?.join(' ') || '';
  const sequelConflict = !sameTitle && numbers(left) && numbers(right) && numbers(left)!==numbers(right);
  const versionConflict = (a.editionTitle || b.editionTitle) &&
    normalize(a.editionTitle || '') !== normalize(b.editionTitle || '') &&
    ![a,b].every(g=>normalize(g.title).includes(normalize(a.editionTitle || b.editionTitle)));

  if (ambiguousNative || extraTitle || sequelConflict || versionConflict || edition(a.title) !== edition(b.title) || (a.gameType && b.gameType && a.gameType !== b.gameType) ||
      (gap !== null && gap > 2 && !supportedPort) || a.related.includes(b.id) || b.related.includes(a.id)) return verified || sameTitle ? 55 : 0;
  if (verified) return 99;
  if (!sameTitle) return 0;
  const intersects = key => overlap(a[key].map(normalize), b[key].map(normalize));
  let score = 55 + (gap === 0 || supportedPort ? 17 : gap === 1 ? 9 : 0);
  if (intersects('developers')) score += 16;
  if (intersects('platforms')) score += 4;
  if (intersects('publishers')) score += 3;
  if (intersects('franchises')) score += 2;
  return Math.min(score,97);
}
export function relevance(game, query) {
  const q = normalize(query);
  if (normalize(game.title) === q) return 110;
  function score(t) {
    if (t === q) return 100;
    if (t.startsWith(q+' ')) return 85;
    if (t.includes(q)) return 70;
    if (q.split(' ').every(w => t.includes(w))) return 60;
    const grams = s => new Set(Array.from({length:Math.max(s.length-1,0)},(_,i) => s.slice(i,i+2)));
    const a=grams(t), b=grams(q);
    return 50 * [...b].filter(v => a.has(v)).length / Math.max(1,a.size,b.size);
  }
  return Math.max(...titles(game).map(score));
}
