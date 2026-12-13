import assert from 'node:assert/strict';
import { firebaseStore } from '../server/storage.js';
import {handler} from '../server/http.js';
import { catalogue } from '../server/catalog.js';
import { gameService } from '../server/service.js';
import { pair } from './fixtures.js';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs,
  getFirestore, limit, query, serverTimestamp, setDoc, writeBatch
} from 'firebase/firestore';

// Standalone integration test. Refuse any non-loopback endpoint.
const address = /^127\.0\.0\.1:(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.ok(address, 'Start the Firestore emulator for demo-checkpoint first');
const apps = [];
const suffix = randomUUID().slice(0,8);
function client(name) {
  const uid = name + suffix;
  const app = initializeApp({projectId:'demo-checkpoint',apiKey:'demo',appId:'demo'},uid);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db,'127.0.0.1',Number(address[1]),{mockUserToken:{sub:uid}});
  return {uid,db};
}
const alice = client('alice'), bob = client('bob');
const denied = operation => assert.rejects(operation, error => error.code === 'permission-denied');
async function register({uid,db}, name = uid) {
  const batch = writeBatch(db);
  batch.set(doc(db,'users',uid),{uid,username:name,usernameLower:name});
  batch.set(doc(db,'usernames',name),{uid,username:name,createdAt:new Date().toISOString()});
  await batch.commit();
}
try {
  await register(alice);
  await denied(register(bob,alice.uid));
  await register(bob);
  const {uid,db} = alice;
  await getDocs(query(collection(db,'usernames'),limit(10)));
  await getDoc(doc(bob.db,'users',uid));
  await denied(getDocs(query(collection(db,'users'),limit(10))));
  await setDoc(doc(db,'users',uid,'private','account'),{showMatureContent:false});
  await denied(getDoc(doc(bob.db,'users',uid,'private','account')));
  await denied(setDoc(doc(db,'catalogGames','cp_rawg_7'),{title:'fixture'}));
  const row={gameId:'cp_rawg_7',gameName:'Fixture',gameImage:'',rating:4.5,ratedAt:new Date().toISOString()};
  const rating = doc(db,'users',uid,'ratings',row.gameId);
  await setDoc(rating,row);
  await denied(setDoc(rating,{...row,rating:6}));
  await denied(setDoc(doc(bob.db,rating.path),row));
  const review=doc(db,'users',uid,'reviews',row.gameId);
  const {ratedAt,...metadata}=row;
  const validReview={...metadata,id:'fixture',text:'Review',spoiler:false,createdAt:ratedAt};
  await setDoc(review,validReview);
  await denied(setDoc(review,{...validReview,text:'x'.repeat(4001)}));
  await denied(setDoc(review,{...validReview,spoiler:'no'}));
  const status=doc(db,'users',uid,'statuses',row.gameId);
  const log={gameId:row.gameId,gameName:'Fixture',gameImage:null,status:'playing',updatedAt:ratedAt};
  await setDoc(status,log);
  await denied(setDoc(status,{...log,status:'unknown'}));
  const journal=writeBatch(db);
  journal.set(review,validReview);
  journal.set(rating,row);
  journal.set(status,{...log,status:'played'});
  await journal.commit();
  assert.equal((await getDoc(doc(bob.db,status.path))).data().status,'played');
  assert.equal((await getDoc(doc(bob.db,rating.path))).data().rating,4.5);
  const invalidJournal=writeBatch(db);
  invalidJournal.set(rating,{...row,rating:6});
  invalidJournal.set(status,log);
  await denied(invalidJournal.commit());
  assert.equal((await getDoc(status)).data().status,'played');
  const following=doc(db,'users',uid,'following',bob.uid);
  const follower=doc(db,'users',bob.uid,'followers',uid);
  const edge=id=>({uid:id,username:id,avatar:'',followedAt:serverTimestamp()});
  await denied(setDoc(following,edge(bob.uid)));
  const links=writeBatch(db);
  links.set(following,edge(bob.uid));
  links.set(follower,edge(uid));
  links.set(doc(db,'users',bob.uid,'followReceipts',uid),{at:serverTimestamp()});
  const notification=doc(db,'users',bob.uid,'notifications',uid);
  const notice={id:uid,fromUid:uid,fromUsername:uid,fromAvatar:'',type:'follow',
    read:false,createdAt:serverTimestamp(),title:'New Follower',
    message:uid+' started following your game archive!',link:'/user/'+uid};
  links.set(notification,notice);
  await links.commit();
  await denied(deleteDoc(following));
  await deleteDoc(doc(bob.db,notification.path));
  await denied(setDoc(notification,notice));
  const unlink=writeBatch(db);
  unlink.delete(following);
  unlink.delete(follower);
  await unlink.commit();
  async function requestGame() {
    const request=doc(collection(db,'gameRequests'));
    const batch=writeBatch(db);
    batch.set(doc(db,'requestLimits',uid),{id:request.id,at:serverTimestamp()});
    batch.set(request,{uid,title:'Fixture',platform:'',info:'',reference:'',year:null,status:'pending',createdAt:serverTimestamp()});
    await batch.commit();
  }
  await requestGame();
  await denied(requestGame());
  const listPath='users/'+uid+'/gameLists/favorites';
  const entryPath=listPath+'/games/'+row.gameId;
  const entry={gameId:row.gameId,gameName:row.gameName,gameImage:null};
  const createList=writeBatch(db);
  createList.set(doc(db,listPath),{name:'Favorites'});
  createList.set(doc(db,entryPath),entry);
  await createList.commit();
  await setDoc(doc(db,entryPath),entry);
  assert.equal((await getDocs(collection(bob.db,listPath+'/games'))).size,1);
  await denied(setDoc(doc(bob.db,listPath),{name:'Changed'}));
  await denied(deleteDoc(doc(bob.db,entryPath)));
  await deleteDoc(doc(db,entryPath));
  const plays='users/'+uid+'/playLogs';
  const play={...entry,replay:false,loggedAt:serverTimestamp()};
  await setDoc(doc(db,plays,'first'),play);
  await setDoc(doc(db,plays,'second'),{...play,replay:true});
  const history=await getDocs(collection(bob.db,plays));
  assert.equal(history.size,2);
  assert.equal(history.docs.filter(d=>d.data().replay).length,1);
  await denied(setDoc(doc(db,plays,'first'),{...play,replay:true}));
  await denied(setDoc(doc(bob.db,plays,'third'),play));
  const newHandle='player'+suffix;
  const rename=writeBatch(db);
  rename.update(doc(db,'users',uid),{displayName:'Player One',username:newHandle,usernameLower:newHandle});
  rename.set(doc(db,'usernames',newHandle),{uid,username:newHandle,createdAt:new Date().toISOString()});
  rename.delete(doc(db,'usernames',uid));
  await rename.commit();
  assert.equal((await getDoc(doc(bob.db,'users',uid))).data().displayName,'Player One');
  assert.equal((await getDoc(doc(db,'usernames',uid))).exists(),false);
  assert.equal((await getDoc(rating)).data().rating,4.5);
  await denied(register(bob,newHandle));
  // Exercise the Vercel Admin transport against the same loopback database.
  process.env.VERCEL = '1';
  const {privateKey} = generateKeyPairSync('rsa',{modulusLength:2048});
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    project_id:'demo-checkpoint',client_email:'fixture@example.invalid',
    private_key:privateKey.export({type:'pkcs8',format:'pem'})
  });
  const store = firebaseStore('demo-checkpoint');
  try {
    const cat = catalogue(store);
    const [game] = pair('Emulator fixture',2000);
    const svc = gameService(cat,{igdb:{list:async()=>({games:[game],more:false})}});
    const api=handler({catalog:cat,service:svc,store});
    async function request(route) {
      const res={setHeader(k,v){this[k]=v;},end(body){this.body=JSON.parse(body);}};
      await api({method:'GET',headers:{},socket:{},url:'/api/catalog/'+route},res);
      assert.equal(res.statusCode ?? 200,200);
      return res.body;
    }
    assert.equal((await request('games?view=cards&size=1')).games[0].id,game.id);
    assert.deepEqual(await request('resolve?ids='+game.id),{[game.id]:game.id});
    const options = {q:'',page:1,size:1};
    assert.equal((await svc.list(options)).games[0].id,game.id);
    assert.equal((await cat.getMany([game.id]))[0].id,game.id);
  } finally {
    await store.db.terminate();
  }
  console.log('Firestore authorization checks passed');
} finally {
  await Promise.all(apps.map(app=>deleteApp(app)));
}
