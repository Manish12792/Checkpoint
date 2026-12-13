import {gameId} from '../api/gameIds';
import { GameLists } from '../components/GameLists';

import {Gamepad2, Ghost, Swords} from 'lucide-react';

export default function ListsPage({user,onRequireAuth,statuses,likes,playlist,reviews}) {
  const archive=new Map();
  for (const collection of [statuses,likes,playlist,reviews]) {
    for (const [key,game] of Object.entries(collection || {})) {
      const id=gameId(game.gameId || key);
      if (game.gameName && !archive.has(id)) archive.set(id,{...game,id,gameId:id});
    }
  }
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
      ? <GameLists key={user.uid} uid={user.uid} user={user} archive={[...archive.values()]} manage />
      : <section className="custom-lists glass-card">
          <h2 className="font-pixel">Create your first list</h2>
          <p>Sign in to collect games in lists of your own.</p>
          <button type="button" className="btn btn--primary" onClick={onRequireAuth}>Sign in</button>
        </section>}
  </main>;
}
