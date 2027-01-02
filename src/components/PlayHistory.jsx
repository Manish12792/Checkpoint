import {useEffect,useState} from 'react';
import {collection,limit,onSnapshot,orderBy,query} from 'firebase/firestore';
import {Link} from 'react-router-dom';
import ReviewText from './ReviewText';
import {db} from '../config/firebase';

export function PlayHistory({uid}) {
  const [count,setCount]=useState(20);
  const [rows,setRows]=useState(null);
  const [error,setError]=useState(false);
  useEffect(()=>onSnapshot(query(collection(db,'users',uid,'playLogs'),orderBy('loggedAt','desc'),limit(count+1)),
    snapshot=>{setError(false);setRows(snapshot.docs.map(d=>({...d.data({serverTimestamps:'estimate'}),id:d.id})));},
    ()=>setError(true)),[uid,count]);
  if (!error && !rows?.length) return null;
  return <section className="custom-lists glass-card">
    <h2>Play history</h2>
    {error ? <p role="alert">Could not load play history.</p> :
      rows.slice(0,count).map(row=><div key={row.id}>
        <div className="custom-list-row">
          <strong>{row.replay ? 'Previously played' : 'Played'}</strong>
          <Link to={'/game/'+row.gameId}>{row.gameName}</Link>
          <span>{row.loggedAt?.toDate().toLocaleDateString()}</span>
        </div>
        <ReviewText review={row}/>
      </div>)}
    {!error && rows?.length>count && <button className="btn" onClick={()=>setCount(n=>n+20)}>Show more plays</button>}
  </section>;
}
