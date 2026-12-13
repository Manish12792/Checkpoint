import { GameLists } from '../components/GameLists';

import {Gamepad2, Ghost, Swords} from 'lucide-react';

export default function ListsPage({user,onRequireAuth}) {
  return <main className="container lists-page">
    <header className="lists-page-header">
      <div>
        <h1 className="font-pixel">My Lists</h1>
        <p>Collect games by mood, genre, or what to play next.</p>
      </div>
      <div className="list-case-stack" aria-hidden="true">
        <span><Swords /></span><span><Ghost /></span><span><Gamepad2 /></span>
      </div>
    </header>
    {user?.uid
      ? <GameLists key={user.uid} uid={user.uid} manage />
      : <section className="custom-lists glass-card">
          <h2 className="font-pixel">Create your first list</h2>
          <p>Sign in to collect games in lists of your own.</p>
          <button type="button" className="btn btn--primary" onClick={onRequireAuth}>Sign in</button>
        </section>}
  </main>;
}
