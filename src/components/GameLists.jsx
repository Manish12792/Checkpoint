import {useEffect,useRef,useState} from 'react';
import {collection,doc,onSnapshot,query,limit,writeBatch,deleteDoc} from 'firebase/firestore';
import {Link} from 'react-router-dom';
import {auth,db} from '../config/firebase';
import {gameId} from '../api/gameIds';
import './GameLists.css';

function listError(error,action) {
  if (error.code === 'permission-denied') return 'Firebase denied access to game lists. The site administrator needs to check the deployed list rules.';
  if (error.code === 'unauthenticated') return 'Sign in again to access game lists.';
  if (error.code === 'unavailable') return 'Game lists are offline. Check your connection and retry.';
  return 'Could not '+action+' ('+(error.code || 'unknown error')+').';
}

function useRows(path) {
  const [attempt,setAttempt]=useState(0);
  const [count,setCount]=useState(20);
  const [result,setResult]=useState({rows:[],loading:true});
  useEffect(()=>onSnapshot(query(collection(db,path),limit(count+1)),snapshot=>{
    setResult({rows:snapshot.docs.slice(0,count).map(d=>({...d.data(),id:d.id})),more:snapshot.size>count});
  },err=>setResult({rows:[],error:listError(err,'load game lists')})),[path,count,attempt]);
  return {...result,retry:()=>{setResult({rows:[],loading:true});setAttempt(n=>n+1);},moreButton:result.more && <button className="btn" onClick={()=>setCount(n=>n+20)}>Show more</button>};
}

function ListGames({path,owner}) {
  const {rows,loading,error,moreButton}=useRows(path);
  const [failure,setFailure]=useState('');
  return <div className="custom-list-items">
    {loading ? 'Loading games?' : error || (!rows.length && 'No games yet.')}
    {rows.map(row=><div className="custom-list-row" key={row.id}>
      <Link to={'/game/'+row.id}>{row.gameName}</Link>
      {owner && <button className="btn" aria-label={'Remove '+row.gameName} onClick={()=>deleteDoc(doc(db,path,row.id)).catch(()=>setFailure('Could not remove game.'))}>Remove</button>}
    </div>)}
    {moreButton}{failure && <p role="alert">{failure}</p>}
  </div>;
}

export function GameLists({uid,manage=false,game,onAdded}) {
  const path='users/'+uid+'/gameLists';
  const {rows,loading,error,retry,moreButton}=useRows(path);
  const [name,setName]=useState('');
  const [open,setOpen]=useState('');
  const [failure,setFailure]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  async function save(list) {
    if (pending.current || (!list && !name.trim())) return;
    pending.current=true;
    setBusy(true);setFailure('');
    try {
      const ref=list ? doc(db,path,list.id) : doc(collection(db,path));
      const batch=writeBatch(db);
      if (!list) batch.set(ref,{name:name.trim()});
      if (game) {
        const id=gameId(game.id || game.gameId);
        batch.set(doc(ref,'games',id),{gameId:id,gameName:game.name || game.gameName,gameImage:game.background_image || game.gameImage || null});
      }
      await batch.commit();
      setName('');
      if (onAdded) onAdded(list?.name || name.trim());
      else setOpen(ref.id);
    } catch (err) {setFailure(listError(err,'save this list'));}
    finally {pending.current=false;setBusy(false);}
  }
  return <section className="custom-lists glass-card">
    <h2 className="font-pixel">{game ? 'Add to list' : manage ? (!loading && !error && !rows.length ? 'Create your first list' : 'Create a list') : 'Game lists'}</h2>
    {game && <p>{game.name || game.gameName}</p>}
    {manage && !game && !loading && !error && !rows.length &&
      <p>No lists yet. Give your first list a name to get started.</p>}
    {manage && <form onSubmit={e=>{e.preventDefault();save(null);}}>
      <input aria-label="New list name" placeholder="New list name" maxLength={80} value={name} onChange={e=>setName(e.target.value)} />
      <button className="btn btn--primary" disabled={busy || !!error || !name.trim()}>{game ? 'Create and add' : 'Create list'}</button>
    </form>}
    {loading ? 'Loading lists...' : error ? <div className="list-load-error" role="status">
      <span>{error}</span><button type="button" className="btn" onClick={retry}>Retry</button>
    </div> : !rows.length && (!manage || game) && 'No lists yet.'}
    {rows.map(list=><div key={list.id}>
      <button className="custom-list-choice" aria-expanded={game ? undefined : open===list.id} disabled={busy} onClick={()=>game ? save(list) : setOpen(open===list.id?'':list.id)}>{list.name}</button>
      {!game && open===list.id && <ListGames key={list.id} path={path+'/'+list.id+'/games'} owner={manage} />}
    </div>)}
    {moreButton}{failure && <p role="alert">{failure}</p>}
    {manage && !game && rows.length > 0 && <Link to="/discover">Find games in Discover</Link>}
  </section>;
}

export function AddToList({game,compact=false}) {
  const dialog=useRef(null);
  const [open,setOpen]=useState(false);
  const [notice,setNotice]=useState('');
  const uid=auth.currentUser?.uid;
  return <>
    <button type="button" className={compact?'stitch-card-dock-btn':'btn'} aria-label="Add to list" title={notice || 'Add to list'}
      onClick={()=>{setOpen(true);dialog.current.showModal();}}>
      {compact ? <span className="material-symbols-outlined">playlist_add</span> : 'Add to list'}
    </button>
    <dialog ref={dialog} className="custom-list-dialog" aria-label="Add game to list" onClose={()=>setOpen(false)}>
      <button className="btn" onClick={()=>dialog.current.close()}>Close</button>
      {open && (uid ? <GameLists key={uid} uid={uid} manage game={game} onAdded={name=>{
        setNotice('Saved to '+name);dialog.current.close();
      }}/> : <Link to="/onboarding">Sign in to create and use lists</Link>)}
    </dialog>
    {notice && <span role="status" className="custom-list-saved">{notice}</span>}
  </>;
}
