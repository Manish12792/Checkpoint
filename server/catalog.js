import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import { combine, confidence, numeric, thresholds, titles, unique, normalize } from './model.js';
export const digest = str => createHash('sha256').update(str).digest('hex').slice(0,32);
const mappings = game => Object.entries(game.externalIds).flatMap(([source,ids]) => ids.map(id => 'gameMappings/'+source+'_'+id));
const pairKey = (a,b) => 'gameMatchReviews/'+[a,b].sort().join('--');
const canonicalPath = id => 'catalogGames/'+id;
export const validRef = id => numeric(id) || /^cp_(?:(?:rawg|igdb)_[1-9]\d{0,14}|manual_[a-zA-Z0-9]{1,64})$/.test(id);
export async function lookup(store,ref) {
  let id = numeric(ref) ? 'cp_rawg_'+ref : ref;
  if (!validRef(id)) return null;
  for (let i=0;i<12;i++) {
    const doc = await store.get(canonicalPath(id));
    if (!doc?.redirect) return doc;
    id = doc.redirect;
  }
  throw new Error('Catalogue redirect depth exceeded');
}
async function readMany(store, paths) {
  if (!paths.length) return [];
  return store.getMany ? store.getMany(paths) : Promise.all(paths.map(path=>store.get(path)));
}
async function lookupMany(store, ids) {
  const distinct = unique(ids.filter(validRef));
  const byId = new Map();
  let pending = distinct;
  for (let depth=0; pending.length; depth++) {
    if (depth >= 12) throw new Error('Catalogue redirect depth exceeded');
    const docs = await readMany(store,pending.map(canonicalPath));
    pending.forEach((id,i)=>byId.set(id,docs[i]));
    pending = unique(docs.map(doc=>doc?.redirect)).filter(id=>!byId.has(id));
  }
  for (const id of distinct) {
    let doc = byId.get(id);
    for (let depth=0; doc?.redirect; depth++) {
      if (depth >= 12) throw new Error('Catalogue redirect depth exceeded');
      doc = byId.get(doc.redirect);
    }
    byId.set(id,doc);
  }
  return ids.map(id=>byId.get(id) ?? null);
}
export function catalogue(store, levels=thresholds, clock=Date.now) {
  return {
    get:id => lookup(store,id),
    getMany:refs => lookupMany(store,refs.map(ref=>numeric(ref) ? 'cp_rawg_'+ref : ref)),
    async exact(q) {
      const bucket=await store.get('gameTitleBuckets/'+digest(normalize(q)));
      return (await lookupMany(store,bucket?.ids || [])).filter(Boolean);
    },
    async searchCache(key) {
      const entry=await store.get('catalogSearch/'+digest(key));
      // Firestore TTL deletion is asynchronous. Enforce the stale window on read.
      const expires = entry?.expireAt?.toMillis?.() ?? Number(entry?.expireAt);
      if (!entry || (Number.isFinite(expires) ? expires : entry.until + 86400000) <= clock()) return null;
      return {until:entry.until, async load() {
        const games=(await lookupMany(store,entry.ids)).filter(Boolean);
        return {games:[...new Map(games.map(g=>[g.id,g])).values()],next:entry.next,partial:entry.partial,until:entry.until};
      }};
    },
    async cacheSearch(key,page,ttl=120000) {
      if (!page.games.length || !store.set) return;
      const until=clock()+(page.partial?30000:ttl);
      await store.set('catalogSearch/'+digest(key),{ids:page.games.map(g=>g.id),next:page.next,partial:page.partial,until,expireAt:new Date(clock()+86400000)});
    },
    async verifiedArtGame(ref) {
      const game=await lookup(store,ref);
      if (!game) return null;
      const steam=game.externalIds.steam;
      const mappings=await readMany(store,steam.map(id=>'gameMappings/steam_'+id));
      const otherIds=unique(mappings.filter(m=>m && !m.disputed && m.id!==game.id).map(m=>m.id));
      const owners=await lookupMany(store,otherIds);
      const verified=new Set([game.id,...otherIds.filter((_,i)=>owners[i]?.id===game.id)]);
      // A disputed or unverified Steam mapping must not be bypassed by title search.
      const allowArtSearch = !steam.length && game.sources.some(source => source === 'igdb' || source === 'rawg');
      return {...game,allowArtSearch,externalIds:{...game.externalIds,steam:steam.filter((_,i)=>{
        const mapping=mappings[i];
        return mapping && !mapping.disputed && verified.has(mapping.id);
      })}};
    },
    async ingest(incoming,{detail=false}={}) {
      if (!incoming) return null;
      return store.transaction(async tx => {
        // Reading absent deterministic documents also participates in transaction retries.
        const bucketKeys = titles(incoming).slice(0,8).map(t => 'gameTitleBuckets/'+digest(t));
        const mapKeys = mappings(incoming);
        const evidenceDocs = await readMany(tx,[...mapKeys,...bucketKeys]);
        const mapped = evidenceDocs.slice(0,mapKeys.length), buckets = evidenceDocs.slice(mapKeys.length);
        const candidates = unique([incoming.id,...mapped.map(m=>m?.id),...buckets.flatMap(b=>b?.ids || [])]);
        const loaded = await lookupMany(tx,candidates);
        const games = [...new Map(loaded.filter(Boolean).map(g=>[g.id,g])).values()];
        const own = games.find(g => ['rawg','igdb'].some(p => g.externalIds[p].some(id => incoming.externalIds[p].includes(id))));
        // Compare the incoming evidence with the existing native record as well.
        const evidence = own ? combine(own,incoming) : incoming;
        const others = games.filter(g=>g.id !== own?.id);
        const decisions = await readMany(tx,others.map(g=>pairKey(evidence.id,g.id)));
        const scores = others.map((game,i)=>({game,score:confidence(evidence,game),decision:decisions[i]}));
        const high = scores.filter(s => s.score >= levels.high && s.decision?.status !== 'separate');
        // Two plausible existing targets are ambiguous.
        const match = high.length === 1 ? high[0].game : null;
        const existing = [own,match].filter(Boolean).sort((a,b)=>a.createdAt-b.createdAt || a.id.localeCompare(b.id));
        const winner = existing[0];
        let result = winner || incoming;
        if (existing[1]) result = combine(result,existing[1]);
        if (winner) result = combine(result,incoming);
        result = {...result, id:winner?.id || incoming.id,createdAt:winner?.createdAt ?? clock()};
        result.aliases = unique([...existing.flatMap(g=>[g.id,...(g.aliases || [])]),incoming.id]).filter(v=>v !== result.id);
        // Skip equivalent list writes while the summary is fresh.
        if (own && !match && !detail && isDeepStrictEqual(result,own) && clock()-own.lastFetchedAt < 86400000) return own;
        result.updatedAt = result.lastFetchedAt = clock();
        if (detail) result.detailFetchedAt = {...(result.detailFetchedAt || {}),[incoming.sources[0]]:clock()};
        const mapByKey = new Map(mapKeys.map((k,i)=>[k,mapped[i]?.id]));
        const extra = existing[1] ? mappings(result).filter(k=>!mapByKey.has(k)) : [];
        const extraDocs = await readMany(tx,extra);
        extra.forEach((k,i)=>mapByKey.set(k,extraDocs[i]?.id));
        tx.set(canonicalPath(result.id),result);
        for (const id of unique([existing[1]?.id,incoming.id]).filter(id=>id !== result.id)) tx.set(canonicalPath(id),{redirect:result.id});
        for (const k of mappings(result)) {
          const owner = mapByKey.get(k);
          if (owner && owner !== result.id && !result.aliases.includes(owner)) {
            if (k.startsWith('gameMappings/steam_')) tx.set(k,{id:owner,disputed:true});
            continue;
          }
          if (owner === result.id) continue;
          if (!mapByKey.has(k) && !existing[1]) continue;
          tx.set(k,{id:result.id});
        }
        bucketKeys.forEach((k,i) => {
          const before=buckets[i]?.ids || [];
          const ids=unique([result.id,...before.filter(id=>!result.aliases.includes(id))]).slice(0,16);
          if (ids.join() !== before.join()) tx.set(k,{ids});
        });
        for (const s of scores) if (s.score >= levels.medium && s.game.id !== match?.id && !s.decision) {
          tx.set(pairKey(result.id,s.game.id),{ids:[result.id,s.game.id],confidence:s.score,status:'pending',createdAt:clock()});
        }
        return result;
      });
    },
    async decide(a,b,action) {
      if (!validRef(a) || !validRef(b) || !['merge','separate'].includes(action)) throw new Error('Invalid match decision');
      return store.transaction(async tx => {
        const [left,right] = await Promise.all([lookup(tx,a),lookup(tx,b)]);
        if (!left || !right) throw new Error('Unknown game');
        if (left.id === right.id) return left.id;
        if (action === 'merge') {
          const merged = combine(left,right);
          merged.aliases = unique([...(left.aliases || []),right.id,...(right.aliases || [])]);
          merged.updatedAt = clock();
          const keys=mappings(merged);
          const owners=await readMany(tx,keys);
          keys.forEach((k,i)=>{ if (!owners[i] || [left.id,...merged.aliases].includes(owners[i].id)) tx.set(k,{id:left.id}); });
          tx.set(canonicalPath(left.id),merged);
          for (const alias of merged.aliases) tx.set(canonicalPath(alias),{redirect:left.id});
        }
        tx.set(pairKey(left.id,right.id),{ids:[left.id,right.id],status:action === 'merge'?'merged':'separate',updatedAt:clock()});
        return left.id;
      });
    }
  };
}
