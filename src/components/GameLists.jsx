import {useEffect,useRef,useState} from 'react';
import {collection,doc,onSnapshot,query,where,limit,updateDoc,writeBatch,deleteDoc,setDoc} from 'firebase/firestore';
import {ArrowLeft, Pencil, Search, Share2, LibraryBig, ListPlus, Plus, ChevronDown, X} from 'lucide-react';
import SortableCovers from './SortableCovers';
import ListGamePicker from './ListGamePicker';
import GamePoster from './GamePoster';
import {Link,useLocation,useNavigate,useParams} from 'react-router-dom';
import {auth,db} from '../config/firebase';
import {gameId} from '../api/gameIds';
import './GameLists.css';

function listError(error,action) {
  if (error.code === 'permission-denied') return 'Firebase denied access to game lists. The site administrator needs to check the deployed list rules.';
  if (error.code === 'unauthenticated') return 'Sign in again to access game lists.';
  if (error.code === 'unavailable') return 'Game lists are offline. Check your connection and retry.';
  return 'Could not '+action+' ('+(error.code || 'unknown error')+').';
}

function useRows(path,publicOnly=false,all=false) {
  const [attempt,setAttempt]=useState(0);
  const [count,setCount]=useState(20);
  const [result,setResult]=useState({rows:[],loading:true});
  useEffect(()=>onSnapshot(query(collection(db,path),...(publicOnly ? [where("visibility","==","public")] : []),...(all ? [] : [limit(count+1)])),snapshot=>{
    setResult({rows:(all ? snapshot.docs : snapshot.docs.slice(0,count)).map(d=>({...d.data(),id:d.id})),more:!all && snapshot.size>count});
  },err=>setResult({rows:[],error:listError(err,'load game lists')})),[path,count,attempt,publicOnly,all]);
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

export function SharedListPage({user,archive}) {
  const {uid,listId}=useParams();
  const {pathname}=useLocation();
  const valid=[uid,listId].every(id=>id && !id.includes('/') && id!=='.' && id!=='..');
  if (!valid) return <main className="container lists-page">Invalid list link.</main>;
  if (!user?.uid) return <main className="container lists-page"><h1>Shared game list</h1>
    <Link className="list-action-button" to="/onboarding" state={{sharedList:pathname}}>Sign in to view list</Link></main>;
  return <SharedList key={uid+'/'+listId} uid={uid} listId={listId} user={user} archive={archive} path={'users/'+uid+'/gameLists/'+listId}/>;
}

function SharedList({path,uid,listId,user,archive}) {
  const owner=user.uid===uid;
  const [picking,setPicking]=useState(false);
  const {state}=useLocation();
  const [result,setResult]=useState(null);
  useEffect(()=>onSnapshot(doc(db,path),snap=>setResult(snap.exists()?snap.data():{error:'This list is unavailable.'}),
    error=>setResult({error:listError(error,'open this list')})),[path]);
  const back=state?.fromLists || '/lists';
  return <main className="container lists-page list-detail">
    <Link className="list-back" to={back}><ArrowLeft size={16}/> My Lists</Link>
    {result?.name ? <>
      <header className="collection-header">
        <h1>{result.name}</h1>
        {owner && <EditList path={path} list={result}/>}
      </header>
      <div className="list-tools">
        {owner && <button className="list-action-button" aria-haspopup="dialog" onClick={()=>setPicking(true)}><Plus size={16}/> Add game</button>}
        {result.visibility==='public' && <ShareList uid={uid} listId={listId}/>}
      </div>
      {owner && picking && <GameDestination uid={uid} initialId={listId} name={result.name} user={user} archive={archive} onClose={()=>setPicking(false)}/>}
      <ListGames path={path+'/games'} list={result}/>
    </> : <p role="status">{result?.error || 'Loading list?'}</p>}
  </main>;
}

function GameDestination({uid,initialId,name,user,archive,onClose}) {
  const path='users/'+uid+'/gameLists';
  const {rows,moreButton}=useRows(path);
  const [id,setId]=useState(initialId);
  const target=rows.find(item=>item.id===id);
  const destination=<div className="list-destination">
    <label>Destination list<select value={id} onChange={e=>setId(e.target.value)}>
      {!rows.some(item=>item.id===initialId) && <option value={initialId}>{name}</option>}
      {rows.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>{moreButton}
  </div>;
  return <DestinationPicker key={id} path={path+'/'+id+'/games'} name={target?.name || name}
    destination={destination} user={user} archive={archive} onClose={onClose}/>;
}

function DestinationPicker({path,...props}) {
  const {rows}=useRows(path,false,true);
  return <ListGamePicker {...props} rows={rows} onAdd={game=>{
    const entry=listEntry(game);
    return setDoc(doc(db,path,entry.gameId),entry);
  }}/>;
}

function useListGames(path,list) {
  const result=useRows(path,false,true);
  const positions=new Map((list.order || []).map((id,index)=>[id,index]));
  const rows=[...result.rows].sort((a,b)=>(positions.get(a.id) ?? Infinity)-(positions.get(b.id) ?? Infinity));
  return {...result,rows};
}

function ListPreview({uid,list,manage}) {
  const path='users/'+uid+'/gameLists/'+list.id;
  const {rows,loading,error}=useListGames(path+'/games',list);
  const {pathname,search}=useLocation();
  return <article className="collection-file">
    <Link className="list-preview" to={'/lists/'+uid+'/'+list.id} state={manage ? {fromLists:pathname+search} : null}>
      <span className="preview-strip" aria-hidden="true">
        {rows.slice(0,5).map(row=><span key={row.id}><GamePoster game={row} sizes="80px" className="list-cover-image"/></span>)}
        {!rows.length && <span className="preview-empty"><LibraryBig size={24}/></span>}
      </span>
      <span className="preview-info">
        <strong>{list.name}</strong>
        <span>{loading ? 'Loading?' : error ? 'Preview unavailable' : rows.length+(rows.length===1?' game':' games')}
          {list.ranked && ' ? Ranked'}{manage && list.visibility!=='public' && ' ? Private'}
        </span>
      </span>
    </Link>
    {manage && <EditList path={path} list={list}/>}
  </article>;
}

function ListGames({path,list,editing}) {
  const {rows,loading,error,moreButton}=useListGames(path,list);
  const [failure,setFailure]=useState('');
  async function saveOrder(order) {
    setFailure('');
    try { await updateDoc(doc(db,path.slice(0,-6)),{order}); }
    catch { setFailure('Could not save the game order. Try again.'); }
  }
  async function removeGame(id) {
    setFailure('');
    try { await deleteDoc(doc(db,path,id)); }
    catch { setFailure('Could not remove game.'); }
  }
  return <div className="custom-list-items">
    {loading ? 'Loading games...' : error || (!rows.length && 'No games yet.')}
    {failure && <p role="alert">{failure}</p>}
    {!!rows.length && (editing
      ? <SortableCovers rows={rows} ranked={list.ranked} onReorder={saveOrder} onRemove={removeGame}/>
      : <div className="list-cover-grid">{rows.map((row,index)=><div className="list-cover-card" key={row.id}>
          <Link to={'/game/'+row.id} aria-label={(list.ranked ? (index+1)+'. ' : '')+row.gameName}>
            <GamePoster game={row} sizes="150px" className="list-cover-image"/>
            {list.ranked && <b className="list-rank" aria-hidden="true">{index+1}</b>}
          </Link>
        </div>)}</div>)}
    {moreButton}
  </div>;
}

function ListSettingsDialog({children,onDismiss,busy}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  return <dialog ref={dialog} className="custom-list-dialog list-settings-dialog"
    aria-label="Edit list" onCancel={event=>{event.preventDefault();if (!busy) onDismiss();}}>
    <header><h2>Edit list</h2><button type="button" aria-label="Close editor" disabled={busy} onClick={onDismiss}><X size={18}/></button></header>
    {children}
  </dialog>;
}

function ListOptions({ranked,setRanked,visibility,setVisibility}) {
  return <>
    <label>Order<select value={ranked?'ranked':'unranked'} onChange={e=>setRanked(e.target.value==='ranked')}><option value="unranked">Unranked</option><option value="ranked">Ranked</option></select></label>
    <label>Visibility<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="private">Private</option><option value="public">Public</option></select></label>
  </>;
}

function EditList({path,list}) {
  const [editing,setEditing]=useState(false);
  const [name,setName]=useState('');
  const [ranked,setRanked]=useState(false);
  const [visibility,setVisibility]=useState('private');
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState('');
  function beginEdit() {
    setName(list.name);
    setRanked(!!list.ranked);
    setVisibility(list.visibility || 'private');
    setFailure('');
    setEditing(true);
  }
  async function saveSettings(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await updateDoc(doc(db,path),{name:name.trim(),ranked,visibility});
      setEditing(false);
    } catch (err) { setFailure(listError(err,'update this list')); }
    finally { setBusy(false); }
  }
  return <>
    <button className="list-edit-trigger" aria-haspopup="dialog" aria-label={'Edit '+list.name} onClick={beginEdit}><Pencil size={14}/> Edit</button>
    {editing && <ListSettingsDialog busy={busy} onDismiss={()=>setEditing(false)}>
      <form className="collection-create" onSubmit={saveSettings}>
        <label>List name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label>
        <ListOptions ranked={ranked} setRanked={setRanked} visibility={visibility} setVisibility={setVisibility}/>
        <button className="btn btn--primary" disabled={busy || !name.trim()}>Save settings</button>
      </form>
      {failure && <p role="alert">{failure}</p>}
      <h3>Arrange games</h3>
      <ListGames list={{...list,ranked}} editing path={path+'/games'}/>
    </ListSettingsDialog>}
  </>;
}

export function GameLists({uid,manage=false,filter="",onFilterChange,game,onAdded}) {
  const path='users/'+uid+'/gameLists';
  const {rows,loading,error,retry,moreButton}=useRows(path,uid!==auth.currentUser?.uid);
  const navigate=useNavigate();
  const [ranked,setRanked]=useState(false);
  const [visibility,setVisibility]=useState('private');
  const [name,setName]=useState('');
  const [failure,setFailure]=useState('');
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const [creating,setCreating]=useState(false);
  const createTrigger=useRef(null);
  function closeCreator() {
    setCreating(false);
    setName('');
    createTrigger.current?.focus();
  }
  async function save(list) {
    if (pending.current || (!list && !name.trim())) return;
    pending.current=true;
    setBusy(true);setFailure('');
    try {
      const ref=list ? doc(db,path,list.id) : doc(collection(db,path));
      const batch=writeBatch(db);
      if (!list) batch.set(ref,{name:name.trim(),ranked,visibility});
      if (game) {
        const entry=listEntry(game);
        batch.set(doc(ref,'games',entry.gameId),entry);
      }
      await batch.commit();
      setName('');
      if (onAdded) onAdded(list?.name || name.trim());
      else navigate('/lists/'+uid+'/'+ref.id);
    } catch (err) {setFailure(listError(err,'save this list'));}
    finally {pending.current=false;setBusy(false);}
  }
  const matches = rows.filter(row => row.name?.toLowerCase().includes(filter.trim().toLowerCase()));
  const collectionView=!game;
  const title=manage ? 'My Lists' : 'Game lists';
  return <section className={collectionView ? 'custom-lists collection-library' : 'custom-lists glass-card'}>
    {collectionView ? <header className="collection-header">
      {manage ? <h1>{title}</h1> : <h2>{title}</h2>}
      {manage && <button type="button" ref={createTrigger} className="btn btn--primary" aria-expanded={creating}
        onClick={()=>creating ? closeCreator() : (setName(''),setVisibility('private'),setRanked(false),setCreating(true))}><Plus size={17}/> New list</button>}
    </header> : <><h2>Add to list</h2><p>{game.name || game.gameName}</p></>}
    {manage && (game || creating) && <form className="collection-create" onSubmit={e=>{e.preventDefault();save(null);}}>
      <input autoFocus={collectionView} aria-label="New list name" placeholder="New list name" maxLength={80} value={name} onChange={e=>setName(e.target.value)} />
      <ListOptions ranked={ranked} setRanked={setRanked} visibility={visibility} setVisibility={setVisibility}/>
      <button className="btn btn--primary" disabled={busy || !!error || !name.trim()}>{game ? 'Create and add' : 'Create list'}</button>
      {collectionView && <button type="button" className="btn" disabled={busy} onClick={closeCreator}>Cancel</button>}
    </form>}
    {collectionView && manage && (!!rows.length || filter) && <div className="collection-toolbar">
      <span>{rows.length}{moreButton ? '+' : ''} {rows.length===1 && !moreButton ? 'list' : 'lists'}</span>
      <label><Search size={16} aria-hidden="true"/><input type="search" aria-label="Filter my lists" placeholder="Find a list" value={filter} onChange={e=>onFilterChange(e.target.value)}/></label>
    </div>}
    {collectionView && !loading && !error && !rows.length && <p className="collection-empty">{manage ? 'Create your first list to start collecting games.' : 'No lists yet.'}</p>}
    {loading ? 'Loading lists...' : error ? <div className="list-load-error" role="status">
      <span>{error}</span><button type="button" className="btn" onClick={retry}>Retry</button>
    </div> : !rows.length && game && 'No lists yet.'}
    {!loading && !error && filter && !matches.length && <p>No matches in the loaded lists.</p>}
    <div className={collectionView ? "collection-grid" : "list-dialog-choices"}>
    {matches.map(list=>game
      ? <button key={list.id} className="custom-list-choice" disabled={busy} onClick={()=>save(list)}>
          <span>{list.name}</span><Plus size={16} aria-hidden="true"/>
        </button>
      : <ListPreview key={list.id} uid={uid} list={list} manage={manage}/>)}
    </div>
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
