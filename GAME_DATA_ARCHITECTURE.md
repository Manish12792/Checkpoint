# Checkpoint game data architecture

React calls the same-origin /api/catalog service. Firebase Authentication remains the user identity system. The Node backend uses Twitch application authentication for IGDB, RAWG for supplementary discovery and metadata, and SteamGridDB for lazy detail artwork. The old browser RAWG adapter returned shuffled fixtures on errors, accepted numeric IDs throughout personal archives and supplied popularity-biased search defaults. There was no production backend configuration. The old detail page made five independent browser provider calls. Home also showed fabricated counts. The new frontend adapts normalized records to the existing cards and layouts.

## Canonical records

catalogGames/{id} stores a full record or a redirect. A deterministic cp_igdb_N or cp_rawg_N seed becomes a stable public ID. Approved manual entries use cp_manual_REQUESTID. Provider numbers remain strings within externalIds. A merged game retains its existing identity and aliases.

| Fields | Contents |
|---|---|
| id, aliases, title, normalizedTitle, slug, alternativeTitles | Checkpoint identity and regional names |
| externalIds | Arrays of IGDB, RAWG, Steam, SteamGridDB and available additional identifiers |
| description, releaseDate, releaseYear, releaseDates, gameType, editionTitle | Text, original date, platform release evidence and edition |
| platforms, genres, developers, publishers, collections, franchises, gameModes, gameEngines, ageRatings | Normalized metadata |
| artwork, trailers, stores | Remote cover, hero, horizontal image, logo, icon, screenshots and media links |
| relationships, related | Parent, remake, remaster, edition, DLC, port, expansion and related game references resolvable through redirects |
| sources, fieldSources, providerRatings | Source provenance and provider-specific scores with original scales |
| createdAt, updatedAt, lastFetchedAt, detailFetchedAt | Millisecond timestamps and per-provider detail freshness |

IGDB wins populated scalar metadata. Empty values cannot erase useful fields. Arrays retain supplementary values. Artwork variants carry source, artist and asset ID in the separate lazy artwork response. Selection can later reference an asset ID. Checkpoint ratings and reviews stay in user subcollections. Signed-in community summaries use those documents and collapse historical aliases per user.

## Identity resolution

Transactions read deterministic provider mappings, candidate title buckets and game records before writing. A native provider ID receives the highest confidence. A compatible verified store ID supplies strong evidence. Case, punctuation, diacritics, spacing and common Roman numerals are normalized across primary and alternate titles. Metadata scoring checks years, release dates, developers, publishers, platforms and franchises. Conflicting editions, related-but-distinct records and distant original years block automatic merging unless applicable port evidence resolves the year discrepancy.

The default automatic threshold is 90 and review starts at 55, configurable through the catalogue constructor. A single eligible high-confidence candidate can merge. Multiple plausible targets or medium confidence produce separate records and gameMatchReviews entries. Explicit separate decisions veto the automatic candidate. Matching works across concurrent requests by reading missing mapping and bucket documents inside the same Firestore transaction. A disputed Steam mapping suppresses artwork resolution. Conflicting or incomplete data can still leave duplicates. A moderator can merge with redirects after verification.

## Requests and caches

GET /api/catalog/games accepts q, genre, feature, years, ordering, page and size. Each provider supplies its own window of up to size games. The combined result can exceed size. Rankings favor exact titles and aliases over prefixes, substrings and spelling similarity. Search suggestions and Discover debounce and cancel stale requests. Provider ordering can change between pages. Filters specific to RAWG tags can limit IGDB coverage.

Detail, artwork, related and authenticated community requests use /api/catalog/games/{id} and its named subroutes. /api/catalog/resolve accepts batches of legacy references and only reads stored identity. Search windows have short in-process and Firestore ID-list caches. Details refresh daily per provider. Confirmed identities persist. The art lookup is separate and cached for an hour. It uses a verified Steam mapping or a curated SteamGridDB ID and filters flagged assets. Provider queues serialize upstream starts, bound queued work, apply timeouts, retry transient failures and honor rate cooldowns. OAuth caches a single in-flight token and renews on expiry or a 401.

### Artwork priority

Home, game details, saved games and activity entries wait for SteamGridDB before loading any catalog image. For a catalog game without Steam IDs or a curated SteamGridDB ID, the server accepts a single verified SteamGridDB title and release year match. Disputed Steam IDs cannot take this path. A title match is used only for artwork and never merges catalog records.

The first request selects the appropriate hero or cover. When it is missing or fails to load, the client requests additional safe, static SteamGridDB choices with `kind=fallback`. Other catalog sources are used only after a miss or when the available images cannot load. An incomplete lookup with no usable result leaves the placeholder in place. Screenshots in the gameplay gallery remain separate.

## Workspace and change inventory

The existing design reference directories, public assets, Firebase account configuration and unrelated screens remain in their existing locations. The source tree for this change is below.

```text
Checkpoint/
  API_SETUP.md                 GAME_DATA_ARCHITECTURE.md
  .gitignore                   vite.config.js
  package.json                 package-lock.json
  firebase.json                firestore.rules                firestore.indexes.json
  server/
    .env.example               index.js                       http.js
    catalog.js                 model.js                       service.js
    storage.js                 transport.js                   community.js
    providers/                 igdb.js, rawg.js, steamgrid.js
  scripts/                     migration.js, migrate-games.js, moderate-games.js
  tests/                       offline.js, fixtures.js, identity.test.js, providers.test.js, service.test.js
  src/
    App.jsx                    index.css
    api/                       games.js, gameIds.js, db.js, friends.js
    store/                     useStore.js
    components/                GameImage.jsx, MissingGame.jsx, GameCard.jsx, Navbar.jsx, TopFiveShowcase.jsx
    pages/                     Discover.jsx, GameDetail.jsx, Home.jsx, Profile.jsx, UserProfile.jsx
```

The server, scripts, tests, guides, index specification, frontend game adapters, GameImage and MissingGame are new. Other listed application/configuration files were modified. The old src/api/rawg.js and src/api/mockData.js were removed. Existing authentication, profile, social and journal collections were not migrated during development.

## Verification and operational limits

Fixture tests exercise 30 distinct games, concurrency with optimistic transaction retries, approvals of uncertain pairs, archive migration planning, provider normalization and failures, pagination, caches, OAuth, content flags, input validation and legacy URLs. Production rules, indexes, IAM, actual upstream payloads, billing and CDN rights require staging verification. The repository has no configured TypeScript checking script. Per-process quotas need coordinated ingress controls with multiple replicas. Community aggregation reads matching records on a cache miss and will need incremental counters for very popular titles. Existing stored mock-derived user entries cannot reliably be distinguished from genuine logs by title. The migration preserves them for owner review.
