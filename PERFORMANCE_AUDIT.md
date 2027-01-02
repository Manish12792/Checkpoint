# Checkpoint performance audit

The largest verified delays were in the rendering path. Home waited for its slowest shelf. Game Detail waited for optional SteamGridDB artwork after metadata arrived. A visible game card could show a skeleton throughout that artwork request even when its catalogue record already contained a cover.

## Local measurements

| Measurement | Baseline | Updated |
| --- | ---: | ---: |
| Home entry JavaScript, minified | 1,012.28 kB | 884.60 kB |
| Home entry JavaScript, gzip | 288.78 kB | 263.71 kB |
| Initial stylesheet, gzip | 18.11 kB | 18.11 kB |
| Median detail refresh, two synthetic providers | 93 ms | 45 ms |
| 16 synthetic list rows, uncompressed JSON | 17,278 bytes | 6,408 bytes |
| Same list, gzip | 806 bytes | 455 bytes |

The builds used the installed dependencies and production Vite configuration. The CSS asset retained the same content hash. Seven independent detail runs on each revision used a fresh in-memory Firestore double, a pre-merged game and two 40 ms provider delays. The list comparison used the full response and the opt-in card response on identical fixture records. Fixture descriptions, image counts and network timings differ from production.

A headless Chromium smoke check intercepted requests, served the local production build and supplied synthetic API data. It displayed the Home spotlight with both secondary shelves held open, displayed the detail title and catalogue cover with artwork held open, and rendered search cards on a direct Discover URL. This establishes rendering order. Production LCP, interaction latency, cache hit rate, cold starts and billing were outside the measurement environment.

## Findings and implementation

| Path | Root cause | Change |
| --- | --- | --- |
| Search and discovery | A stale ID page hydrated full Firestore documents before refreshing. Exact-title lookup delayed the start of independent provider searches. Full detail-only fields crossed the network for each card. | Hydrate cached IDs on a fresh hit or a recoverable outage. Overlap exact lookup and provider searches. The frontend requests a smaller card representation retaining identity, ratings, maturity fields, image fallbacks and attribution. Existing full API responses remain available. |
| Game details | Known IGDB and RAWG IDs refreshed sequentially. A cold instance repeated a completed unsuccessful counterpart search. | Fetch independent details together and apply evidence in the original order through existing transactions. Coalesce numeric and canonical RAWG requests. Record a completed empty counterpart lookup for one hour, keyed by canonical ID, provider, title and release year. |
| Resolve and related games | Up to 80 references or eight related games issued individual document requests. Multiple inputs could resolve to the same native key. | Batch distinct document paths, preserve input order and follow redirects. Related provider fallback runs only for missing records. Existing ingestion, moderation decisions and stable IDs govern all matches. |
| Artwork | Home heroes and details requested five asset types. Cards and details repeated Steam lookups. Mapping verification reread a canonical game even when its owner already matched. | Request only the hero on Home, cover and hero on details, and cover on cards. Reuse verified upstream Steam lookups, batch mapping reads, and retry failed asset kinds. The current artwork policy reserves space while SteamGridDB resolves and checks additional formats on a miss to prevent visible image swaps. |
| Search interaction | The three game-search surfaces already debounced by 300 ms and cancelled obsolete requests. Separate consumers still downloaded identical results. | Use 350 ms across all three. Coalesce identical public reads, cancel the transport when the last subscriber leaves, and retain successful results for 30 seconds in a bounded tab-local cache. Discover retains incremental loading, duplicate filtering and card skeletons. |
| Home and social data | Rendering waited for all three catalogue shelves. Every route loaded followed users' activity archives. Home's reviews widget scanned member reviews before it was near the viewport. | Publish shelves independently, load friends' activity on the Friends route and defer the Home review scan until the widget approaches the viewport. |
| Initial bundle and re-renders | All route modules loaded at startup. Unrelated store updates rebuilt six normalized archive views. | Split secondary route JavaScript, retain shared CSS in original order, memoize archive views by snapshot and alias version, and memoize game cards when their props are stable. |
| Images | Small search rows could receive the same IGDB cover as larger cards. | Use responsive IGDB cover variants with 48 px sizing hints in pickers, lazy cover loading and asynchronous decoding. Keep the full-size cover as fallback. The 3.88 MB and 1.05 MB wall JPEGs in public were unreferenced by the shipped React UI. |
| Function startup and upstream contention | The server eagerly imported Admin Auth. Queued provider calls could outlive their usefulness because only active fetch attempts timed out. | Load Admin Auth on the authenticated path. Use attempt timeouts of 4 s for OAuth, 4.5 s for IGDB, 5 s for RAWG and 3 s for SteamGridDB. Give each transport call a queue and retry budget of twice its attempt timeout plus one second. Retain provider pacing, cooldowns and retry limits. |

## Cache and access boundaries

- Firestore remains authoritative for canonical records, redirects and search windows. Search freshness is one hour for text queries, two minutes for browse pages and 30 seconds for partial pages. Application reads enforce the stored one-day expiry even if physical TTL deletion lags. Successful refreshes skip the old result-document batch. A cache hit resolves redirects again when it hydrates IDs.
- Provider detail freshness remains one day per source. The existing Firebase Admin app and IGDB token single-flight renewal already worked within an instance. Firestore transactions continue to protect identity across instances. The new counterpart marker uses the existing hashed search-cache collection and contains a canonical ID and cache metadata.
- Complete anonymous browse and detail responses permit 30 seconds of shared freshness and 60 seconds of CDN stale-while-revalidate. Revalidation belongs to the CDN. Private journals, authenticated requests, cookie-bearing requests, text searches, status, resolution, artwork, related results, partial responses and errors use HTTP no-store. Community verification still checks token revocation before journal reads. [Vercel cache-control documentation](https://vercel.com/docs/caching/cache-control-headers)
- Provider credentials stay in the backend. Timing headers contain only fixed operation names and numeric durations. Inspect Server-Timing on an origin response for total duration, Firestore operations and provider work including queueing, retries and OAuth when applicable. Parallel stage totals can exceed wall time. A CDN hit can carry the timing of the response that populated it. Platform startup before the handler is outside these numbers.
- Search persistence stores IDs and expiration metadata. Artwork files are served from provider hosts. The audit did not inspect private provider agreements or change attribution, credentials or plan entitlements. [IGDB documentation](https://api-docs.igdb.com/index.html) and [RAWG API terms](https://rawg.io/tos_api)

## Verification and operational impact

The original 51 offline tests passed before editing. All 58 offline tests passed after editing, along with lint, the production build and the standalone Firestore authorization suite on a loopback demo emulator. Regression coverage includes partial provider failure, canonical identity under concurrent refresh, cross-instance cache reuse, expiry, request cancellation with multiple consumers, HTTP cache eligibility and partial artwork retries.

No new indexes, environment variables, packages or deployment settings are required. The existing optional Firestore TTL policy on catalogSearch.expireAt controls physical cleanup and associated deletes. Search validity no longer depends on cleanup timing. Rules, IAM, production resources and deployment were untouched.

**Expected cost effects.** Cache hits can avoid Function invocations and provider calls. Batching distinct Firestore documents reduces RPCs, while billing still depends on documents read. A cold counterpart lookup adds a cache-document read and a completed miss can add one small write per freshness interval. Rendering an early cover can transfer both that cover and its later replacement. Traffic-dependent costs and savings were not measured.

**Remaining limits.** The 884.60 kB minified entry still triggers Vite's 500 kB warning and includes the Firebase client SDK. Authentication initialization still gates initial routing. Home's visible reviews widget can still read a directory sample, individual profiles and their review archives. Each distinct visible eligible card can still request optional artwork. Search misses still perform identity transactions, ambiguous matches can require additional evidence, and redirect chains can require follow-up reads. First detail loads can still wait for metadata enrichment. Several sequential provider calls and Firestore work can together approach the function deadline. In-process queues, OAuth tokens, rate counters and single-flight work are instance-local. Multiple cold instances can refresh the same miss or consume provider quota concurrently. CDN behavior, user-specific journeys, full visual parity and production latency percentiles were not measured live.

## Modified files

- Backend catalogue and HTTP handling ? `server/catalog.js`, `server/service.js`, `server/http.js`, `server/storage.js`, `server/transport.js`, `server/timing.js`.
- Provider adapters ? `server/providers/igdb.js`, `server/providers/rawg.js`, `server/providers/steamgrid.js`.
- Frontend routing, data and state ? `src/App.jsx`, `src/api/games.js`, `src/store/useStore.js`.
- Components ? `src/components/GameCard.jsx`, `src/components/GameImage.jsx`, `src/components/GamePoster.jsx`, `src/components/Navbar.jsx`, `src/components/TopFiveShowcase.jsx`.
- Pages ? `src/pages/Discover.jsx`, `src/pages/Friends.jsx`, `src/pages/GameDetail.jsx`, `src/pages/Home.jsx`.
- Tests and report ? `tests/providers.test.js`, `tests/performance.test.js`, `PERFORMANCE_AUDIT.md`.
