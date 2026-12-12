# Checkpoint API setup

Run commands from the Checkpoint project root in PowerShell. Use Node 22.17 or later on the supported Node 22 line, and npm. Install the locked dependencies with `npm ci`. The backend uses Firebase Admin, native fetch, and the Node HTTP server.

## Credentials

Create **server/.env** next to **server/.env.example**. Copy the example only if the destination does not exist. Enter the following values privately in your editor.

| Variable in server/.env | Value |
|---|---|
| RAWG_API_KEY | Your RAWG API key |
| IGDB_CLIENT_ID | Client ID from your Twitch developer application |
| IGDB_CLIENT_SECRET | Client secret generated for that Twitch application |
| STEAMGRIDDB_API_KEY | API key from your SteamGridDB account preferences |

Add `CATALOG_PROJECT_ID=your-project-id` to the same server file to enable Firestore. The server uses Google Application Default Credentials. Locally, configure ADC for the intended staging account or set GOOGLE_APPLICATION_CREDENTIALS to a protected file outside this repository. On a host, prefer an attached service identity. Grant Firestore data access only in the intended project. Admin bypasses Firestore client rules. Use a separate restricted operator identity for migration and moderation where possible.

Leave the root Firebase web configuration in place. Vite exposes only VITE_FIREBASE_ variables. Remove any obsolete VITE_RAWG_API_KEY yourself and rotate a key previously shipped to browsers. Rebuild before publishing any existing dist directory. Environment files are ignored by Git. Never put private keys in public/, browser variables, or source files. The backend obtains and renews Twitch application tokens automatically.

## Run locally

1. Run `npm test` for fixture-only tests. These require no accounts or environment files.
2. Run `npm run api` in one terminal and `npm run dev` in another. Vite proxies /api/catalog to 127.0.0.1:8787. Starting the API alone makes no provider request. Opening the app with configured keys can consume quota and write cache documents.
3. Inspect /api/catalog/status for missing variable names. The catalogue can use either metadata provider. SteamGridDB is optional.
4. For an isolated Firestore backend, start a Firestore emulator with the Firebase CLI, e.g. `firebase emulators:start --only firestore --project demo-checkpoint`, set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 and CATALOG_PROJECT_ID=demo-checkpoint for the Node process. The existing browser Firebase configuration independently selects its project. Use a dedicated staging Firebase web app for signed-in end-to-end tests. Pointing only the backend at an emulator does not redirect browser journal writes.
5. Run `npm run lint` and `npm run build` for release preparation. To verify without loading root environment files use `npm run build -- --mode offline --outDir <temporary-directory>`. Offline builds lack the Firebase web settings needed for normal use.

## Hosting, security and indexes

Serve the rebuilt dist folder on a static host with an SPA fallback to index.html. Route **/api/catalog/** to the Node process before the SPA fallback. Supply the four keys using your backend host's secret settings under the same names. Set HOST=0.0.0.0 and PORT as required inside a managed container. Terminate TLS at the ingress. Keep the backend origin private behind it. Public metadata uses bounded inputs and process-level IP/global limits. At a reverse proxy the socket IP may identify the proxy. Apply per-client throttling and a shared quota budget at ingress before scaling instances.

No Firebase Functions dependency or deployment is required. Running a Node service locally or on an existing Node host avoids a Functions upgrade. Deploying Firebase Functions requires Blaze. Hosting, Firestore operations, managed backups and TTL deletes can incur charges. [Firebase Functions setup](https://firebase.google.com/docs/functions/get-started) · [Firestore export and import](https://firebase.google.com/docs/firestore/manage-data/export-import)

Review firestore.rules and firestore.indexes.json against deployed configuration before authorizing any release. Catalogue records, redirects, match decisions, caches and migration journals are server-only by default. Owners retain their existing archive access. Signed-in users can create pending game requests. Only a privileged operator can approve them. Community endpoints verify Firebase ID tokens. Create ascending collection-group single-field indexes for ratings.gameId and reviews.gameId. No composite index is required by the new queries. Enable a TTL policy for catalogSearch.expireAt to clean up expired query documents. Compare existing project indexes before applying local definitions.

## Migration and rollback

1. Inventory the target schema and client versions. The runner handles users/{uid}/{reviews,ratings,likes,playlist,statuses,topGames}. Unknown custom collections and embedded legacy structures require inspection. LocalStorage is local to each browser. Keep an export of local-only archives if needed.
2. Take a dated backup of the entire database, including subcollections, and validate a restore into an isolated project. Managed export requires billing and a storage bucket. Use the Firestore console Import/Export workflow or `gcloud firestore export gs://YOUR-BUCKET/checkpoint-backup --project YOUR-PROJECT`. Restrict backup access.
3. On a restored staging copy, set CATALOG_PROJECT_ID and run `npm run migrate:games -- --project YOUR-PROJECT`. Default mode only reads the database. Inspect migration-reports/*.jsonl and the counts for collisions, duplicates, invalid IDs or inconsistent references. Numeric IDs with no discovered game use the deterministic RAWG compatibility ID.
4. After approval, quiesce archive writers and old clients. Repeat the dry run, then use `npm run migrate:games -- --project YOUR-PROJECT --apply`. Each transaction journals the original document, preserves its fields, updates its gameId, and moves a game-keyed document to its canonical path. Top-five slots retain their path. Occupied targets are skipped. Retain the run ID and report. Reruns skip completed entries. Validate counts, numeric URLs, review text, timestamps, ratings and slots against the backup before restoring writes.
5. Preview reversal with `npm run migrate:games -- --project YOUR-PROJECT --rollback RUN-ID`. Add --apply after reviewing the preview. Roll runs back newest first. Reversal checks the destination commit timestamp and whether the original path was recreated. Resolve skipped edits separately from backup. Journals can contain private user content and need restricted retention. Never restore over production without reviewing subsequent writes.

## Moderation

Run `npm run moderate:games -- --project YOUR-PROJECT queue` to inspect pending pairs and submissions. For a verified pair use the same prefix followed by `merge KEEP-ID OTHER-ID` or `separate ID-A ID-B`. Merge keeps redirects for old links. Verify the edition, year, developers and platform IDs before merging. Back up before a manual merge. For a request use `approve REQUEST-ID EXISTING-ID`, `approve REQUEST-ID new`, or `reject REQUEST-ID`. Approving a new manual game requires independent editorial verification. Only the title, supplied platform and year enter the new record.

## Authorized live verification

After credentials and a staging project are configured and live testing is approved, start both processes. Search Persona 3 and its editions, a console exclusive, an older game, and a regional title. Check its canonical URL, a legacy numeric URL, and the corresponding external mappings. Compare official release, company and image fields against provider pages. Open a detail with a verified Steam App ID and one without. Check image fallbacks and artist credit. Sign in with a staging user, log and review a game, reload its old URL, and inspect the profile, playlist and community page. Restart the API and repeat a cached search. Remove one staging provider setting and verify fallback. Never paste secrets or token-bearing request URLs into reports.

Check the applicable account agreement and rights before public release. IGDB documents caching and attribution. RAWG specifies linked attribution and plan-dependent use. SteamGridDB artwork is linked remotely and credited. Provider access does not grant blanket rights to redistribute image files. [IGDB documentation](https://api-docs.igdb.com/) · [RAWG API plans](https://rawg.io/apidocs) · [SteamGridDB API](https://www.steamgriddb.com/api/v2)
