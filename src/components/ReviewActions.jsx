import {useEffect, useId, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {Heart, MessageCircle, Trash2} from 'lucide-react';
import {addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc} from 'firebase/firestore';
import {db} from '../config/firebase';
import './ReviewActions.css';

export default function ReviewActions({review, owner, viewer, onRequireAuth}) {
  const key = review.reviewDocId ?? review.gameId;
  const thread = review.reviewId ?? review.id ?? 'legacy';
  if (!owner || !key || [owner,key,thread].some(value => String(value).includes('/'))) return null;
  const path = 'users/'+owner+'/reviews/'+key+'/threads/'+thread;
  return <Discussion key={path+'/'+viewer?.uid} path={path} owner={owner} viewer={viewer} onRequireAuth={onRequireAuth}/>;
}

function Discussion({path,owner,viewer,onRequireAuth}) {
  const root = useRef(null);
  const editor = useRef(null);
  const panel = useId();
  const [open,setOpen] = useState(false);
  const [visible,setVisible] = useState(false);
  const [likes,setLikes] = useState(null);
  const [comments,setComments] = useState([]);
  const [shown,setShown] = useState(5);
  const [draft,setDraft] = useState('');
  const [pending,setPending] = useState('');
  const [confirmId,setConfirmId] = useState(null);
  const [error,setError] = useState('');
  const [unavailable,setUnavailable] = useState(false);
  const uid = viewer?.uid;
  const liked = likes?.has(uid) || false;
  const subscribed = !!uid && (visible || open || !window.IntersectionObserver);

  useEffect(()=>{
    if (!uid || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting), {rootMargin:'250px'});
    observer.observe(root.current);
    return ()=>observer.disconnect();
  },[uid]);

  useEffect(()=>{
    if (!subscribed) return;
    const failed = ()=>setUnavailable(true);
    const stopLikes = onSnapshot(collection(db,path,'likes'),snapshot=>{
      setLikes(new Set(snapshot.docs.map(item=>item.id)));
    },failed);
    const stopComments = onSnapshot(query(collection(db,path,'comments'),orderBy('createdAt')),snapshot=>{
      setComments(snapshot.docs.map(item=>({...item.data(),id:item.id})));
    },failed);
    return ()=>{stopLikes(); stopComments();};
  },[path,subscribed]);

  async function change(action,write) {
    if (!uid) return onRequireAuth?.();
    if (pending) return;
    setError('');
    setPending(action);
    try { await write(); }
    catch { setError('Could not '+action+'. Please try again.'); }
    finally { setPending(''); }
  }

  function toggleLike() {
    change('update like',()=>{
      const ref = doc(db,path,'likes',uid);
      return liked ? deleteDoc(ref) : setDoc(ref,{createdAt:serverTimestamp()});
    });
  }

  function submit(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    change('post comment',async()=>{
      await addDoc(collection(db,path,'comments'),{
        authorId:uid, username:viewer.username, text, createdAt:serverTimestamp()
      });
      setDraft('');
    });
  }

  function toggleComments() {
    if (!uid) return onRequireAuth?.();
    setOpen(!open);
    setConfirmId(null);
    if (!open) requestAnimationFrame(()=>editor.current?.focus({preventScroll:true}));
  }

  if (unavailable) return <p className="discussion-error" role="status">This discussion is unavailable.</p>;
  return <div className="review-discussion" ref={root}>
    <div className="discussion-toolbar">
      <button type="button" aria-pressed={liked} onClick={toggleLike} disabled={!!pending || (!!uid && !likes)}
        aria-label={liked ? 'Unlike review' : likes?.size ? 'Like review' : 'Like comment'}>
        <Heart size={15} fill={liked ? 'currentColor' : 'none'} aria-hidden="true"/>
        {likes?.size ? likes.size+(likes.size===1?' like':' likes') : 'Like comment'}
      </button>
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={toggleComments}>
        <MessageCircle size={15} aria-hidden="true"/>
        {comments.length ? comments.length+(comments.length===1?' comment':' comments') : 'Add a comment'}
      </button>
    </div>
    {open && <div className="discussion-panel" id={panel}>
      {comments.length>shown && <button type="button" className="discussion-earlier" onClick={()=>setShown(shown+10)}>Show earlier comments</button>}
      {comments.slice(-shown).map(comment=><div className="discussion-comment" key={comment.id}>
        <div className="discussion-byline">
          <Link to={'/user/'+comment.authorId}>@{comment.username}</Link>
          {comment.createdAt && <time dateTime={comment.createdAt.toDate().toISOString()}>{comment.createdAt.toDate().toLocaleDateString()}</time>}
          {(uid===comment.authorId || uid===owner) && (confirmId===comment.id
            ? <span className="discussion-delete">
                <button type="button" disabled={!!pending} onClick={()=>change('delete comment',()=>deleteDoc(doc(db,path,'comments',comment.id)))}>Delete</button>
                <button type="button" onClick={()=>setConfirmId(null)}>Cancel</button>
              </span>
            : <button type="button" aria-label={'Delete comment by '+comment.username} onClick={()=>setConfirmId(comment.id)}><Trash2 size={14}/></button>)}
        </div>
        <p>{comment.text}</p>
      </div>)}
      <form onSubmit={submit}>
        <textarea ref={editor} rows={2} maxLength={1000} placeholder="Add a comment" aria-label="Add a comment"
          value={draft} readOnly={pending==='post comment'} onChange={event=>setDraft(event.target.value)}/>
        <button className="btn btn--primary btn--sm" disabled={!draft.trim() || !!pending}>{pending==='post comment'?'Posting…':'Post comment'}</button>
      </form>
    </div>}
    {error && <p className="discussion-error" role="alert">{error}</p>}
  </div>;
}
