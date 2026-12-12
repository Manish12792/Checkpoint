import { firebaseStore } from './storage.js';
import { igdbProvider } from './providers/igdb.js';
import { rawgProvider } from './providers/rawg.js';
import { steamGridProvider } from './providers/steamgrid.js';
import { catalogue } from './catalog.js';
import { gameService } from './service.js';
import { handler } from './http.js';

const env=process.env;
const providers={igdb:igdbProvider(env),rawg:rawgProvider(env),steamGridDb:steamGridProvider(env)};
const store=env.CATALOG_PROJECT_ID ? firebaseStore(env.CATALOG_PROJECT_ID) : null;
const catalog=store && catalogue(store);
const service=catalog && gameService(catalog,providers);
const status={storage:!!store, providers:Object.fromEntries(Object.entries(providers).map(([k,v])=>[k,!!v])),
  missing:['IGDB_CLIENT_ID','IGDB_CLIENT_SECRET','RAWG_API_KEY','STEAMGRIDDB_API_KEY','CATALOG_PROJECT_ID'].filter(k=>!env[k]?.trim())};
export const catalogHandler=handler({service,catalog,store,status});
export { status };
