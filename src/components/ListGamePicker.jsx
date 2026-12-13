import {useEffect,useRef,useState} from 'react';
import {Check, Plus, Search, X} from 'lucide-react';
import {searchGames} from '../api/games';
import {gameId} from '../api/gameIds';
import {filterMatureGames} from '../utils/age';
import GamePoster from './GamePoster';
import './TopFiveShowcase.css';

export default function ListGamePicker({destination,name,user,archive,rows,onAdd,onClose}) {
  const dialog=useRef(null);
  const [source,setSource]=useState('catalog');
  const [query,setQuery]=useState('');
  const [results,setResults]=useState([]);
  const [status,setStatus]=useState('');
  const [pending,setPending]=useState('');
  const [saved,setSaved]=useState([]);
  const [failure,setFailure]=useState('');
  const term=query.trim();
  useEffect(()=>{dialog.current.showModal();},[]);
  useEffect(()=>{
    setResults([]);
    if (!term || source!=='catalog') {setStatus('');return;}
    const controller=new AbortController();
    setStatus('Searching…');
    const timer=setTimeout(async()=>{
      try {
        const page=await searchGames(term,1,15,controller.signal);
        if (!controller.signal.aborted) {
          setResults(filterMatureGames(page.results,user));
          setStatus('');
        }
      } catch {
        if (!controller.signal.aborted) setStatus('Game catalog temporarily unavailable.');
      }
    },350);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[source,term,user]);
  const games=source==='catalog' ? results : archive.filter(g=>g.gameName.toLowerCase().includes(term.toLowerCase()));
  async function select(game,id) {
    setPending(id);setFailure('');
    try {await onAdd(game);setSaved(prev=>[...prev,id]);}
    catch {setFailure('Could not add this game. Please try again.');}
    finally {setPending('');}
  }
  return <dialog className="top-five-modal list-picker" ref={dialog} aria-label={'Add games to '+name} onClose={onClose}>
    <header className="top-five-modal-header"><h3 className="top-five-modal-title">Add game</h3>
      <button className="top-five-modal-close-btn" aria-label="Close" onClick={()=>dialog.current.close()}><X size={18}/></button>
    </header>
    <div className="top-five-search-wrapper">
      {destination}
      <label className="list-game-search"><Search size={18} aria-hidden="true"/>
        <input autoFocus className="top-five-search-input" aria-label="Search games" placeholder="Search games…" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      <div className="top-five-source-tabs">{['catalog','archive'].map(tab=><button key={tab} aria-pressed={source===tab}
        className={'top-five-source-tab '+(source===tab?'top-five-source-tab--active':'')} onClick={()=>setSource(tab)}>
        {tab==='catalog'?'Game Catalog':'From Your Archive ('+archive.length+')'}</button>)}</div>
    </div>
    <div className="top-five-modal-body">
      {games.map(game=>{
        const id=gameId(game.gameId || game.id);
        const added=saved.includes(id) || rows.some(row=>gameId(row.id)===id);
        return <div className="top-five-game-row" key={id}>
          <div className="top-five-game-row-thumb"><GamePoster game={game} sizes="48px"/></div>
          <div className="top-five-game-row-info"><div className="top-five-game-row-title">{game.gameName || game.name}</div>
            <div className="top-five-game-row-meta">{[game.released?.slice(0,4),game.genres?.[0]?.name].filter(Boolean).join(' · ')}</div></div>
          <button className="top-five-assign-btn" disabled={added || !!pending} onClick={()=>select(game,id)}>
            {added?<Check size={14}/>:<Plus size={14}/>} {added?'Added':pending===id?'Adding…':'Add'}</button>
        </div>;
      })}
      {!games.length && <p className="top-five-empty-results" role="status">{source==='catalog' && status || (term?'No matching games.':source==='catalog'?'Search for a game to add.':'Your archive is empty.')}</p>}
      {failure && <p role="alert">{failure}</p>}
    </div>
    <footer className="top-five-modal-footer"><button className="top-five-modal-done-btn" onClick={()=>dialog.current.close()}>Done</button></footer>
  </dialog>;
}
