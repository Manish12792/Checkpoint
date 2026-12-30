import {useEffect,useRef,useState} from 'react';
import {collection,doc,onSnapshot,query,limit,writeBatch,deleteDoc,setDoc} from 'firebase/firestore';
import {Share2, LibraryBig, ListPlus, Plus, ChevronDown, X} from 'lucide-react';
import ListGamePicker from './ListGamePicker';
import GamePoster from './GamePoster';
import {Link,useLocation,useParams} from 'react-router-dom';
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

function listEntry(game) {
  return {gameId:gameId(game.gameId || game.id),gameName:game.gameName || game.name,
    gameImage:game.artwork?.cover || game.gameImage || game.background_image || null};
}

function ShareList({uid,listId}) {
  const url=new URL('/lists/'+encodeURIComponent(uid)+'/'+encodeURIComponent(listId),window.location.origin).href;
  const [status,setStatus]=useState('');
  async function copy() {
    try {await navigator.clipboard.writeText(url);setStatus('copied');}
    catch {setStatus('manual');}
  }
  return <div className="list-share">
    <button type="button" className="list-action-button" onClick={copy}><Share2 size={16} aria-hidden="true"/> Share list</button>
    {status==='copied' && <span role="status">Link copied</span>}
    {status==='manual' && <input aria-label="Shareable list link" readOnly value={url} autoFocus onFocus={e=>e.target.select()}/>}
  </div>;
}

export function SharedListPage({user}) {
  const {uid,listId}=useParams();
  const {pathname}=useLocation();
  const valid=[uid,listId].every(id=>id && !id.includes('/') && id!=='.' && id!=='..');
  if (!valid) return <main className="container lists-page">Invalid list link.</main>;
  if (!user?.uid) return <main className="container lists-page"><h1>Shared game list</h1>
    <Link className="list-action-button" to="/onboarding" state={{sharedList:pathname}}>Sign in to view list</Link></main>;
  return <SharedList key={uid+'/'+listId} path={'users/'+uid+'/gameLists/'+listId}/>;
}

function SharedList({path}) {
  const [result,setResult]=useState(null);
  useEffect(()=>onSnapshot(doc(db,path),snap=>setResult(snap.exists()?{name:snap.data().name}:{error:'This list is unavailable.'}),
    error=>setResult({error:listError(error,'open this list')})),[path]);
  return <main className="container lists-page"><section className="custom-lists glass-card">
    {result?.name ? <><h1>{result.name}</h1><ListGames path={path+'/games'}/></>
      : <p role="status">{result?.error || 'Loading list...'}</p>}
  </section></main>;
}

function ListGames({path,owner,name,user,archive,picking,setPicking,destination,share}) {
  const {rows,loading,error,moreButton}=useRows(path);
  const [failure,setFailure]=useState('');
  return <div className="custom-list-items">
    {(owner || share) && <div className="list-tools">{owner && <button className="list-action-button" aria-haspopup="dialog" onClick={()=>setPicking(true)}><Plus size={16}/> Add game</button>}{share}</div>}
    {picking && <ListGamePicker destination={destination} name={name} user={user} archive={archive} rows={rows} onClose={()=>setPicking(false)}
      onAdd={game=>{const entry=listEntry(game);return setDoc(doc(db,path,entry.gameId),entry);}}/>}
    {loading ? 'Loading games...' : error || (!rows.length && 'No games yet.')}
    {!!rows.length && <div className="list-cover-grid">{rows.map(row=><div className="list-cover-card" key={row.id}>
      <Link to={'/game/'+row.id}><GamePoster game={row} sizes="104px" className="list-cover-image"/><span title={row.gameName}>{row.gameName}</span></Link>
      {owner && <button className="btn" aria-label={'Remove '+row.gameName} onClick={()=>deleteDoc(doc(db,path,row.id)).catch(()=>setFailure('Could not remove game.'))}>Remove</button>}
    </div>)}</div>}
    {moreButton}{failure && <p role="alert">{failure}</p>}
  </div>;
}

export function GameLists({uid,manage=false,filter="",game,onAdded,user,archive=[]}) {
  const path='users/'+uid+'/gameLists';
  const {rows,loading,error,retry,moreButton}=useRows(path);
  const [name,setName]=useState('');
  const [open,setOpen]=useState('');
  const [picking,setPicking]=useState(false);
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
        const entry=listEntry(game);
        batch.set(doc(ref,'games',entry.gameId),entry);
      }
      await batch.commit();
      setName('');
      if (onAdded) onAdded(list?.name || name.trim());
      else setOpen(ref.id);
    } catch (err) {setFailure(listError(err,'save this list'));}
    finally {pending.current=false;setBusy(false);}
  }
  const matches = rows.filter(row => row.name?.toLowerCase().includes(filter.trim().toLowerCase()));
  const profileView=!manage && !game;
  return <section className={'custom-lists glass-card'+(profileView ? ' profile-game-lists' : '')}>
    <h2>{game ? 'Add to list' : manage ? (!loading && !error && !rows.length ? 'Create your first list' : 'Create a list') : 'Game lists'}</h2>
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
    {!loading && !error && filter && !matches.length && <p>No matches in the loaded lists.</p>}
    {matches.map(list=><div key={list.id}>
      <button className="custom-list-choice" aria-expanded={game ? undefined : open===list.id} disabled={busy} onClick={()=>game ? save(list) : setOpen(open===list.id?'':list.id)}>
        {profileView && <span className="list-library-mark"><LibraryBig size={21} aria-hidden="true"/></span>}
        <span>{list.name}</span>
        {!game && <ChevronDown size={17} className="list-expand-icon" aria-hidden="true"/>}
        {game && <Plus size={16} aria-hidden="true"/>}</button>
      {!game && open===list.id && <ListGames key={list.id} path={path+'/'+list.id+'/games'} owner={manage} name={list.name} user={user} archive={archive}
        share={<ShareList uid={uid} listId={list.id}/>} picking={picking} setPicking={setPicking} destination={<div className="list-destination">
          <label>Destination list<select value={open} onChange={e=>setOpen(e.target.value)}>
            {rows.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>{moreButton}</div>} />}
    </div>)}
    {moreButton}{failure && <p role="alert">{failure}</p>}
  </section>;
}

export function AddToList({game,compact=false}) {
  const dialog=useRef(null);
  const [open,setOpen]=useState(false);
  const [notice,setNotice]=useState('');
  const uid=auth.currentUser?.uid;
  return <>
    <button type="button" className={compact?'stitch-card-dock-btn':'list-action-button'} aria-haspopup="dialog" aria-label="Add to list" title={notice || 'Add to list'}
      onClick={()=>{setOpen(true);dialog.current.showModal();}}>
      {compact ? <ListPlus size={16} aria-hidden="true" /> : <><ListPlus size={18}/> Add to list <ChevronDown size={14}/></>}
    </button>
    <dialog ref={dialog} className="custom-list-dialog" aria-label="Add game to list" onClose={()=>setOpen(false)}>
      <button className="list-dialog-close" aria-label="Close" onClick={()=>dialog.current.close()}><X size={18}/></button>
      {open && (uid ? <GameLists key={uid} uid={uid} manage game={game} onAdded={name=>{
        setNotice('Saved to '+name);dialog.current.close();
      }}/> : <Link to="/onboarding">Sign in to create and use lists</Link>)}
    </dialog>
    {notice && <span role="status" className="custom-list-saved">{notice}</span>}
  </>;
}
