import GamePoster from './GamePoster';
import {useEffect,useRef,useState} from 'react';
import {collection,getDocs,limit,query,where} from 'firebase/firestore';
import {X} from 'lucide-react';
import {db} from '../config/firebase';
import StarRating from './StarRating';
import './ReviewModal.css';

export default function ReviewModal({game,uid,existingReview,userRating,playedBefore,editing,onSubmit,onClose}) {
  const dialog = useRef(null);
  const saving = useRef(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [previous,setPrevious] = useState(null);
  const [known,setKnown] = useState(playedBefore);
  const [rating,setRating] = useState(userRating || existingReview?.rating || 0);
  const [text,setText] = useState(editing ? existingReview.text : '');
  const [spoiler,setSpoiler] = useState(editing && !!(existingReview.spoiler || existingReview.containsSpoilers));

  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>node.close();
  },[]);

  useEffect(()=>{
    if (editing || playedBefore) return;
    let active=true;
    getDocs(query(collection(db,'users',uid,'playLogs'),where('gameId','==',game.id),limit(1)))
      .then(snapshot=>{if (active && !snapshot.empty) setKnown(true);}).catch(()=>{});
    return ()=>{active=false;};
  },[editing,playedBefore,uid,game.id]);

  async function save(event) {
    event.preventDefault();
    if (saving.current) return;
    saving.current=true;
    setBusy(true);
    setError('');
    const comment=text.trim();
    try {
      await onSubmit(game,{editing,previous:previous ?? known,rating,text:comment,spoiler:!!comment && spoiler});
      onClose(true);
    } catch {
      saving.current=false;
      setBusy(false);
      setError('Could not save. Your changes are still here. Please try again.');
    }
  }

  return <dialog ref={dialog} className="review-modal" aria-labelledby="review-editor-title"
    onCancel={event=>{event.preventDefault(); if (!busy) onClose();}}>
    <div className="review-modal-body">
      <header className="review-modal-header">
        <div className="review-modal-game">
          <GamePoster game={game} alt="" className="review-modal-game-img"/>
          <div>
            <h2 id="review-editor-title" className="review-modal-title">{editing ? 'Edit review' : 'Log a play'}</h2>
            <p className="review-modal-game-name">{game.name}</p>
          </div>
        </div>
        <button type="button" disabled={busy} aria-label="Close" className="review-modal-close" onClick={()=>onClose()}><X size={20}/></button>
      </header>
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          {!editing && <label className="review-modal-spoiler">
            <input type="checkbox" checked={previous ?? known} onChange={event=>setPrevious(event.target.checked)}/>
            Previously played
          </label>}
          <div className="review-modal-section">
            <span className="review-modal-label">Rating (optional)</span>
            <StarRating value={rating} onChange={setRating} size="lg"/>
          </div>
          <div className="review-modal-section">
            <label htmlFor="review-text" className="review-modal-label">{editing ? 'Review' : 'Comment (optional)'}</label>
            <textarea id="review-text" className="review-modal-textarea" rows={4} maxLength={4000}
              value={text} placeholder="What did you think?" onChange={event=>setText(event.target.value)}/>
            {!editing && <p className="review-modal-game-name">{existingReview
              ? 'A comment updates your public review. Leave it blank to keep your current review.'
              : 'Your comment will appear as a public review.'}</p>}
          </div>
          <label className="review-modal-spoiler">
            <input type="checkbox" checked={spoiler} onChange={event=>setSpoiler(event.target.checked)}/>
            Contains spoilers
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="review-modal-actions">
            <button type="button" className="btn btn--secondary" onClick={()=>onClose()}>Cancel</button>
            <button type="submit" className="btn btn--primary" disabled={busy || (editing && !text.trim() && !rating)}>
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Save play'}
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  </dialog>;
}
