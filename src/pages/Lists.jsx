import { useSearchParams } from 'react-router-dom';
import {gameId} from '../api/gameIds';
import { GameLists } from '../components/GameLists';

export default function ListsPage({user,onRequireAuth,statuses,likes,playlist,reviews}) {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') || '';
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
        <h1>My Lists</h1>
        <p>Collect games by mood, genre, or what to play next.</p>
      </div>
    </header>
    {user?.uid && <input className="list-search" aria-label="Filter my lists" placeholder="Filter my lists" value={query}
      onChange={e => setParams(e.target.value ? {q:e.target.value} : {}, {replace:true})} />}
    {user?.uid
      ? <GameLists filter={query} key={user.uid} uid={user.uid} user={user} archive={[...archive.values()]} manage />
      : <section className="custom-lists glass-card">
          <h2>Create your first list</h2>
          <p>Sign in to collect games in lists of your own.</p>
          <button type="button" className="btn btn--primary" onClick={onRequireAuth}>Sign in</button>
        </section>}
  </main>;
}
