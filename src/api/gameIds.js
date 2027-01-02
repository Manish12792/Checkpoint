const aliases=new Map(), listeners=new Set();
let version=0;
export const subscribeIds=fn=>{listeners.add(fn);return ()=>listeners.delete(fn);};
export const idVersion=()=>version;
export function gameId(ref) {
  let id=String(ref);
  if (/^[1-9]\d*$/.test(id)) id='cp_rawg_'+id;
  for (let i=0;i<12 && aliases.has(id);i++) id=aliases.get(id);
  return id;
}
export function registerIds(entries) {
  let changed=false;
  for (const [a,b] of entries) {
    const key=/^\d+$/.test(a)?'cp_rawg_'+a:a;
    if (key && b && key!==b && aliases.get(key)!==b) {aliases.set(key,b);changed=true;}
  }
  if (changed) {version++;listeners.forEach(fn=>fn());}
}
const resolving=new Map();
export async function resolveIds(ids) {
  const unique=[...new Set(ids.map(String))].filter(id=>/^(?:\d+|cp_(?:(?:igdb|rawg)_\d+|manual_[\w]+))$/.test(id));
  for (let i=0;i<unique.length;i+=80) {
    const chunk=unique.slice(i,i+80);
    const pending=new Set(chunk.map(id=>resolving.get(id)).filter(Boolean));
    const missing=chunk.filter(id=>!resolving.has(id));
    if (missing.length) {
      const path='/api/catalog/resolve?'+new URLSearchParams({ids:missing.join(',')});
      const request=fetch(path,{credentials:'same-origin'}).then(async response=>{
        if (!response.ok) return false;
        registerIds(Object.entries(await response.json()));
        return true;
      }).finally(()=>missing.forEach(id=>resolving.delete(id)));
      missing.forEach(id=>resolving.set(id,request));
      pending.add(request);
    }
    if ((await Promise.all(pending)).includes(false)) return;
  }
}
export function archiveView(rows,slots=false,collectionName) {
  const result={};
  for (const [key,row] of Object.entries(rows)) {
    if (!row) continue;
    const id=gameId(row.gameId ?? key), dest=slots?key:id;
    const at=r=>String(r?.updatedAt || r?.createdAt || r?.ratedAt || r?.likedAt || r?.addedAt || '');
    if (!result[dest] || at(row)>=at(result[dest])) {
      result[dest]={...row,gameId:id};
      // Older reviews may still live under a pre-migration game ID.
      if (collectionName==='reviews') result[dest].reviewDocId=key;
    }
  }
  return result;
}
