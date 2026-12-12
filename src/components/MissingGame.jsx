import { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
export default function MissingGame({user,title}) {
  const [state,setState]=useState('');
  if (!user) return <p>Sign in to request a missing game.</p>;
  async function submit(event) {
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    setState('Submitting…');
    try {
      await addDoc(collection(db,'gameRequests'),{...fields,title:fields.title.trim(),year:fields.year?Number(fields.year):null,uid:user.uid,status:'pending',createdAt:serverTimestamp()});
      setState('Submitted for review');
    } catch {setState('Submission failed. Please try again.');}
  }
  return <details><summary>Request a missing game</summary>
    {state==='Submitted for review'?<p role="status">{state}</p>:<form onSubmit={submit} className="game-request">
      <label>Game title<input name="title" required defaultValue={title} maxLength={180}/></label>
      <label>Release year<input name="year" type="number" min="1950" max="2100"/></label>
      <label>Platform<input name="platform" maxLength={100}/></label>
      <label>Reference URL<input name="reference" type="url" pattern="https://.*" maxLength={500}/></label>
      <label>Additional information<textarea name="info" maxLength={1500}/></label>
      <button className="btn btn--secondary" disabled={state==='Submitting…'}>Submit for review</button>
      <span role="status">{state}</span>
    </form>}
  </details>;
}
