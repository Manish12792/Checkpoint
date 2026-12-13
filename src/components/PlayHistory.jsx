import {useEffect,useRef,useState} from 'react';
import {collection,doc,getDocs,limit,onSnapshot,orderBy,query,serverTimestamp,setDoc,where} from 'firebase/firestore';
import {Link} from 'react-router-dom';
import {db} from '../config/firebase';

export function LogPlay({uid,game,playedBefore,onRequireAuth}) {
  const dialog=useRef(null);
  const saving=useRef(false);
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [previous,setPrevious]=useState(null);
  const [known,setKnown]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{
    if (!open || !uid || known || playedBefore) return;
    let active=true;
    getDocs(query(collection(db,'users',uid,'playLogs'),where('gameId','==',game.id),limit(1)))
      .then(s=>{if (active && !s.empty) setKnown(true);}).catch(()=>{});
    return ()=>{active=false;};
  },[open,uid,game.id,known,playedBefore]);
  const replay=previous ?? (known || playedBefore);
  async function save(event) {
    event.preventDefault();
    if (saving.current || !uid) return;
    saving.current=true;setBusy(true);setError('');
    try {
      await setDoc(doc(collection(db,'users',uid,'playLogs')),{
        gameId:game.id,gameName:game.name,gameImage:null,replay,loggedAt:serverTimestamp()
      });
      setKnown(true);
      setMessage(replay ? 'Replay logged' : 'Play logged');
      dialog.current.close();
    } catch {setError('Could not save this play. Please try again.');}
    finally {saving.current=false;setBusy(false);}
  }
  return <>
    <button className="stitch-detail-write-btn font-pixel" onClick={()=>{
      if (!onRequireAuth()) return;
      setPrevious(null);setError('');setMessage('');setOpen(true);dialog.current.showModal();
    }}>Log a play</button>
    {message && <span role="status">{message}</span>}
    <dialog ref={dialog} className="custom-list-dialog" aria-label="Log a play" onClose={()=>setOpen(false)}
      onCancel={e=>{if (busy) e.preventDefault();}}>
      <form className="custom-lists" onSubmit={save}>
        <h2 className="font-pixel">Log a play</h2><p>{game.name}</p>
        <label><input type="checkbox" checked={replay} onChange={e=>setPrevious(e.target.checked)} /> Previously played (replay)</label>
        {error && <p role="alert">{error}</p>}
        <button className="btn btn--primary" disabled={busy}>{busy ? 'Saving...' : 'Save play'}</button>
        <button type="button" className="btn" disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
      </form>
    </dialog>
  </>;
}

export function PlayHistory({uid}) {
  const [count,setCount]=useState(20);
  const [rows,setRows]=useState(null);
  const [error,setError]=useState(false);
  useEffect(()=>onSnapshot(query(collection(db,'users',uid,'playLogs'),orderBy('loggedAt','desc'),limit(count+1)),
    snapshot=>{setError(false);setRows(snapshot.docs.map(d=>({...d.data({serverTimestamps:'estimate'}),id:d.id})));},
    ()=>setError(true)),[uid,count]);
  return <section className="custom-lists glass-card">
    <h2 className="font-pixel">Play history</h2>
    {error ? <p role="alert">Could not load play history.</p> : !rows ? 'Loading plays...' : !rows.length ? 'No plays logged yet.' :
      rows.slice(0,count).map(row=><div className="custom-list-row" key={row.id}>
        <strong>{row.replay ? 'Replayed' : 'Played'}</strong>
        <Link to={'/game/'+row.gameId}>{row.gameName}</Link>
        <span>{row.loggedAt?.toDate().toLocaleDateString()}</span>
      </div>)}
    {!error && rows?.length>count && <button className="btn" onClick={()=>setCount(n=>n+20)}>Show more plays</button>}
  </section>;
}
