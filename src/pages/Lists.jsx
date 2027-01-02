import { useParams, useSearchParams } from 'react-router-dom';
import {gameId} from '../api/gameIds';
import { GameLists, SharedListPage } from '../components/GameLists';

export default function ListsPage({user,onRequireAuth,statuses,likes,playlist,reviews}) {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') || '';
  const {listId}=useParams();
  if (!listId) return <ListIndex user={user} onRequireAuth={onRequireAuth} query={query} setParams={setParams}/>;
  const archive=new Map();
  for (const collection of [statuses,likes,playlist,reviews]) {
    for (const [key,game] of Object.entries(collection || {})) {
      const id=gameId(game.gameId || key);
      if (game.gameName && !archive.has(id)) archive.set(id,{...game,id,gameId:id});
    }
  }
  return <SharedListPage user={user} archive={[...archive.values()]}/>;
}

function ListIndex({user,onRequireAuth,query,setParams}) {
  return <main className="container lists-page">
    {!user?.uid && <header className="lists-page-header">
      <div>
        <h1>My Lists</h1>
        <p>Collect games by mood, genre, or what to play next.</p>
      </div>
    </header>}
    {user?.uid
      ? <GameLists filter={query} onFilterChange={value => setParams(value ? {q:value} : {}, {replace:true})} key={user.uid} uid={user.uid} manage />
      : <section className="custom-lists glass-card">
          <h2>Create your first list</h2>
          <p>Sign in to collect games in lists of your own.</p>
          <button type="button" className="btn btn--primary" onClick={onRequireAuth}>Sign in</button>
        </section>}
  </main>;
}
