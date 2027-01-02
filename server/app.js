import { firebaseStore } from './storage.js';
import { igdbProvider } from './providers/igdb.js';
import { rawgProvider } from './providers/rawg.js';
import { steamGridProvider } from './providers/steamgrid.js';
import { catalogue } from './catalog.js';
import { gameService } from './service.js';
import { handler, listOptions } from './http.js';
import { filterMatureGames, hasExplicitTag } from '../src/utils/age.js';

const env=process.env;
const providers={igdb:igdbProvider(env),rawg:rawgProvider(env),steamGridDb:steamGridProvider(env)};
const store=env.CATALOG_PROJECT_ID ? firebaseStore(env.CATALOG_PROJECT_ID) : null;
const catalog=store && catalogue(store);
const service=catalog && gameService(catalog,providers);
const status={storage:!!store, providers:Object.fromEntries(Object.entries(providers).map(([k,v])=>[k,!!v])),
  missing:['IGDB_CLIENT_ID','IGDB_CLIENT_SECRET','RAWG_API_KEY','STEAMGRIDDB_API_KEY','CATALOG_PROJECT_ID'].filter(k=>!env[k]?.trim())};
export const catalogHandler=handler({service,catalog,store,status});

// Only the long-running local server calls this, never a serverless cold start.
export async function warmHome() {
  if (!service || !providers.steamGridDb) return;
  const page = await service.list(listOptions(new URLSearchParams()));
  const games = page.games.filter(game => !hasExplicitTag(game));
  const guestGames = filterMatureGames(games);
  const featured = new Set([games[0], guestGames[0]]);
  await Promise.allSettled([...featured].filter(Boolean).map(game => service.artwork(game.id, 'hero')));
  // Warm only the first row, after the higher priority hero requests.
  const covers = new Set([...games.slice(1,5), ...guestGames.slice(1,5)]);
  await Promise.allSettled([...covers].map(game => service.artwork(game.id, true)));
}
export { status };
