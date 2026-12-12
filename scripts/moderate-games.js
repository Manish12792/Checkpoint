import { parseArgs } from 'node:util';
import { firebaseStore } from '../server/storage.js';
import { catalogue, digest, lookup, validRef } from '../server/catalog.js';
import { record } from '../server/model.js';

const {positionals:[action,a,b],values}=parseArgs({allowPositionals:true,options:{project:{type:'string'}}});
if (!values.project || values.project!==process.env.CATALOG_PROJECT_ID) throw new Error('Pass --project matching CATALOG_PROJECT_ID');
const store=firebaseStore(values.project);
try {
  if (action==='queue') {
    for (const name of ['gameMatchReviews','gameRequests']) {
      const docs=await store.db.collection(name).where('status','==','pending').limit(100).get();
      for (const d of docs.docs) console.log(JSON.stringify({collection:name,id:d.id,...d.data()}));
    }
  } else if (['merge','separate'].includes(action)) {
    console.log(await catalogue(store).decide(a,b,action));
  } else if (['approve','reject'].includes(action) && /^[a-zA-Z0-9]{1,64}$/.test(a)) {
    await store.transaction(async tx=>{
      const path='gameRequests/'+a, request=await tx.get(path);
      if (request?.status!=='pending') throw new Error('A pending request is required');
      let id=null;
      if (action==='approve') {
        if (b==='new') {
          id='cp_manual_'+a;
          const game=record('manual',1,{title:request.title,gameType:null,platforms:request.platform?[request.platform]:[]});
          game.id=id;game.externalIds.manual=[a];game.releaseYear=request.year;
          game.createdAt=game.updatedAt=game.lastFetchedAt=Date.now();
          const key='gameTitleBuckets/'+digest(game.normalizedTitle), bucket=await tx.get(key);
          tx.set(key,{ids:[...new Set([id,...(bucket?.ids || [])])].slice(0,16)});
          tx.set('catalogGames/'+id,game);
        } else {
          if (!validRef(b)) throw new Error('Pass an existing canonical ID or new');
          const target=await lookup(tx,b);
          if (!target) throw new Error('Unknown target');
          id=target.id;
        }
      }
      tx.set(path,{...request,status:action==='approve'?'approved':'rejected',canonicalId:id,moderatedAt:Date.now()});
    });
  } else throw new Error('Use queue, merge, separate, approve or reject');
} finally { await store.db.terminate(); }
