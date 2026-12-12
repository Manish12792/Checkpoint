import { isDeepStrictEqual } from 'node:util';
import { digest, lookup, validRef } from '../server/catalog.js';

export const archives = ['reviews','ratings','likes','playlist','statuses','topGames'];
export async function planRecord(store,path,before) {
  const parts=path.split('/');
  if (parts.length!==4 || parts[0]!=='users' || !archives.includes(parts[2])) return {status:'out-of-scope'};
  const [,uid,collection,key]=parts, slots=collection==='topGames';
  const value=before.gameId ?? (slots?null:key);
  if (!validRef(String(value)) || (!slots && !validRef(key))) return {status:'invalid'};
  const resolve=async ref=>(await lookup(store,String(ref)))?.id || (/^\d+$/.test(ref)?'cp_rawg_'+ref:String(ref));
  const id=await resolve(value);
  if (!slots && key!==String(value) && await resolve(key)!==id) return {status:'conflicting-reference'};
  const dest=['users',uid,collection,slots?key:id].join('/');
  if (path===dest && before.gameId===id) return {status:'unchanged'};
  const after={...before,gameId:id};
  if (dest!==path) {
    const existing=await store.get(dest);
    if (existing) return {status:isDeepStrictEqual(existing,after)?'duplicate':'collision',dest};
  }
  return {status:'planned',dest,after};
}
export function journalPath(run,path) { return 'gameMigrationRuns/'+run+'/entries/'+digest(path); }
