import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Loader2, X } from 'lucide-react';
import { getDiscoverFilteredGames } from '../api/games';
import { adultCategories, canViewMatureContent, isAdultCategory, availableGenres, filterMatureGames } from '../utils/age';
import MissingGame from '../components/MissingGame';
import GameCard from '../components/GameCard';
import './Discover.css';

const EXTENDED_GENRES = [
  { id: 4, name: 'Action', slug: 'action' },
  { id: 5, name: 'RPG', slug: 'role-playing-games-rpg' },
  { id: 51, name: 'Indie', slug: 'indie' },
  { id: 3, name: 'Adventure', slug: 'adventure' },
  { id: 2, name: 'Shooter', slug: 'shooter' },
  { id: 10, name: 'Strategy', slug: 'strategy' },
  { id: 40, name: 'Casual', slug: 'casual' },
  { id: 14, name: 'Simulation', slug: 'simulation' },
  { id: 1, name: 'Racing', slug: 'racing' },
  { id: 15, name: 'Sports', slug: 'sports' },
  { id: 6, name: 'Fighting', slug: 'fighting' },
  { id: 7, name: 'Puzzle', slug: 'puzzle' },
  { id: 83, name: 'Platformer', slug: 'platformer' },
  { id: 11, name: 'Arcade', slug: 'arcade' },
];

const FEATURE_OPTIONS = [
  { value: '', label: 'All Platforms & Features' },
  { value: 'platform:1', label: 'PC / Windows' },
  { value: 'platform:2', label: 'PlayStation 5 / 4' },
  { value: 'platform:3', label: 'Xbox Series / One' },
  { value: 'platform:7', label: 'Nintendo Switch' },
  { value: 'tag:full-controller-support', label: 'Full Controller Support' },
  { value: 'tag:singleplayer', label: 'Singleplayer Only' },
  { value: 'tag:multiplayer', label: 'Multiplayer & Online' },
  { value: 'tag:co-op', label: 'Co-op Gameplay' },
  { value: 'tag:open-world', label: 'Open World Exploration' },
  { value: 'tag:atmospheric', label: 'Atmospheric & Immersive' },
];

const YEAR_OPTIONS = [
  { value: '', label: 'All Release Years' },
  { value: '2026-01-01,2026-12-31', label: '2026 (Upcoming & Latest)' },
  { value: '2025-01-01,2025-12-31', label: '2025 Releases' },
  { value: '2024-01-01,2024-12-31', label: '2024 Releases' },
  { value: '2023-01-01,2023-12-31', label: '2023 Releases' },
  { value: '2020-01-01,2022-12-31', label: '2020 - 2022' },
  { value: '2010-01-01,2019-12-31', label: '2010 - 2019' },
  { value: '1980-01-01,2009-12-31', label: 'Classic (Pre-2010)' },
];

const SORT_OPTIONS = [
  { value: '-added', label: 'Trending & Most Popular' },
  { value: '-rating', label: 'Highest Rating (Descending)' },
  { value: 'rating', label: 'Lowest Rating (Ascending)' },
  { value: '-released', label: 'Newest Release First (Descending)' },
  { value: 'released', label: 'Oldest Release First (Ascending)' },
  { value: 'name', label: 'Title (A to Z)' },
  { value: '-name', label: 'Title (Z to A)' },
  { value: '-metacritic', label: 'Highest Metacritic Score' },
];

export default function Discover({ user, toggleLike, isLiked, getRating, getGameStatus, isInPlaylist, onPlaylistToggle, onStatusChange }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const genres = availableGenres(EXTENDED_GENRES,user);
  const selectableGenres=canViewMatureContent(user) ? [...genres,...adultCategories] : genres;
  const initialGenre = selectableGenres.find(g=>g.slug===searchParams.get('genre'))?.slug || '';
  
  let initialSortParam = searchParams.get('sort') || '-added';
  if (initialSortParam === 'trending') initialSortParam = '-added';
  if (initialSortParam === 'top-rated') initialSortParam = '-rating';
  if (initialSortParam === 'new') initialSortParam = '-released';
  if (initialSortParam === 'popular') initialSortParam = '-added';

  const [query, setQuery] = useState(initialQuery);
  const [activeGenre, setActiveGenre] = useState(initialGenre);
  const [activeFeature, setActiveFeature] = useState(searchParams.get('feature') || '');
  const [activeYearRange, setActiveYearRange] = useState(searchParams.get('years') || '');
  const [activeSort, setActiveSort] = useState(initialSortParam);
  
  const activeRequest = useRef(null);
  const [error,setError] = useState(false);
  const [hiddenExact,setHiddenExact] = useState(false);
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);

  useEffect(() => {
    const controller = new AbortController();
    activeRequest.current = controller;
    setPage(1);
    setGames([]);
    setHiddenExact(false);
    setLoading(true);
    setLoadingMore(false);
    setHasMore(false);
    setError(false);
    const timer = setTimeout(async () => {
      try {
        const data = await getDiscoverFilteredGames({query, genre:activeGenre, feature:activeFeature,
          yearRange:activeYearRange, ordering:activeSort, page:1, pageSize:query.trim() ? 6 : 20, signal:controller.signal});
        if (!controller.signal.aborted) {
          const visible = filterMatureGames(data.results,user);
          setGames(visible);
          setHiddenExact(data.results.some(g => (g.name.toLowerCase() === query.trim().toLowerCase() || g.externalIds?.steam?.includes(query.trim().match(/store\.steampowered\.com\/app\/(\d+)/i)?.[1])) && !visible.includes(g)));
          setHasMore(!!data.next);
        }
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, query.trim() ? 350 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, activeGenre, activeFeature, activeYearRange, activeSort, user]);

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    const signal = activeRequest.current.signal;
    setLoadingMore(true);
    setError(false);
    try {
      const data = await getDiscoverFilteredGames({query, genre:activeGenre, feature:activeFeature,
        yearRange:activeYearRange, ordering:activeSort, page:page+1, pageSize:query.trim() ? 6 : 20, signal});
      if (!signal.aborted) {
        setGames(previous => [...new Map([...previous,...filterMatureGames(data.results,user)].map(g=>[g.id,g])).values()]);
        setHasMore(!!data.next);
        setPage(page+1);
      }
    } catch { if (!signal.aborted) setError(true); }
    finally { if (!signal.aborted) setLoadingMore(false); }
  }

  const handleSearch = (e) => {
    e.preventDefault();
    const qTrimmed = query.trim();
    setSearchParams(prev => {
      const p = new URLSearchParams(prev);
      if (qTrimmed) p.set('q', qTrimmed); else p.delete('q');
      return p;
    });
  };

  const updateFilters = (newGenre, newFeature, newYears, newSort) => {
    setActiveGenre(newGenre !== undefined ? newGenre : activeGenre);
    setActiveFeature(newFeature !== undefined ? newFeature : activeFeature);
    setActiveYearRange(newYears !== undefined ? newYears : activeYearRange);
    setActiveSort(newSort !== undefined ? newSort : activeSort);

    const nextGenre = newGenre !== undefined ? newGenre : activeGenre;
    const nextFeature = newFeature !== undefined ? newFeature : activeFeature;
    const nextYears = newYears !== undefined ? newYears : activeYearRange;
    const nextSort = newSort !== undefined ? newSort : activeSort;

    setSearchParams(prev => {
      const p = new URLSearchParams(prev);
      if (nextGenre) p.set('genre', nextGenre); else p.delete('genre');
      if (nextFeature) p.set('feature', nextFeature); else p.delete('feature');
      if (nextYears) p.set('years', nextYears); else p.delete('years');
      if (nextSort && nextSort !== '-added') p.set('sort', nextSort); else p.delete('sort');
      return p;
    });
  };

  const resetAllFilters = () => {
    setActiveGenre('');
    setActiveFeature('');
    setActiveYearRange('');
    setActiveSort('-added');
    setQuery('');
    setSearchParams({});
  };

  const activeFiltersCount = (activeGenre ? 1 : 0) + (activeFeature ? 1 : 0) + (activeYearRange ? 1 : 0) + (activeSort !== '-added' ? 1 : 0) + (query.trim() ? 1 : 0);

  const getGenreName = (slug) => selectableGenres.find(g => g.slug === slug)?.name || slug;
  const getFeatureName = (val) => FEATURE_OPTIONS.find(f => f.value === val)?.label || val;
  const getYearName = (val) => YEAR_OPTIONS.find(y => y.value === val)?.label || val;
  const getSortName = (val) => SORT_OPTIONS.find(s => s.value === val)?.label || val;

  return (
    <div className="stitch-discover-page">
      <div className="container">
        {/* Page Header */}
        <div className="stitch-discover-header">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 bg-arcade-crimson inline-block"></span>
            <span className="font-retro-badge text-[9px] text-slate-gray uppercase tracking-widest">
              CHECKPOINT CATALOG
            </span>
          </div>
          <h1 className="stitch-discover-title font-pixel">Discover Games</h1>
          <p className="stitch-discover-sub font-mono">
            Explore, search, and filter the game catalog
          </p>
        </div>

        {/* Search bar */}
        <form className="stitch-discover-search-form" onSubmit={handleSearch}>
          <Search size={18} className="stitch-discover-search-icon" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for any game title in the catalog..."
            className="stitch-discover-search-input font-body"
            id="discover-search"
          />
          {query && (
            <button
              type="button"
              className="stitch-discover-clear-btn"
              onClick={() => { setQuery(''); setSearchParams(prev => { const p = new URLSearchParams(prev); p.delete('q'); return p; }); }}
            >
              <X size={16} />
            </button>
          )}
          <button type="submit" className="stitch-discover-submit-btn font-pixel" id="discover-search-btn">
            Search
          </button>
        </form>

        {/* Multi-Filter Bar Strip */}
        <div className="stitch-filter-panel">
          <div className="stitch-filter-panel-top">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-arcade-crimson" />
              <span className="font-pixel text-pure-white text-sm font-bold">Catalog Filter & Sort Controls</span>
              {activeFiltersCount > 0 && (
                <span className="font-retro-badge text-[8px] bg-arcade-crimson text-white px-1.5 py-0.5 rounded">
                  {activeFiltersCount} Active
                </span>
              )}
            </div>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                className="stitch-reset-filters-btn font-mono text-xs"
                onClick={resetAllFilters}
              >
                <X size={14} /> Reset Filters
              </button>
            )}
          </div>

          <div className="stitch-filters-grid">
            {/* Genre Select */}
            <div className="stitch-filter-group">
              <label className="stitch-filter-label font-mono">Genre</label>
              <select
                className="stitch-filter-select font-pixel"
                value={isAdultCategory(activeGenre) ? '' : activeGenre}
                onChange={(e) => updateFilters(e.target.value, undefined, undefined, undefined)}
              >
                <option value="">All Genres</option>
                {genres.map((g) => (
                  <option key={g.id || g.slug} value={g.slug}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Controller & Platform Features */}
            <div className="stitch-filter-group">
              <label className="stitch-filter-label font-mono">Platform & Features</label>
              <select
                className="stitch-filter-select font-pixel"
                value={activeFeature}
                onChange={(e) => updateFilters(undefined, e.target.value, undefined, undefined)}
              >
                {FEATURE_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Release Year Select */}
            <div className="stitch-filter-group">
              <label className="stitch-filter-label font-mono">Release Year</label>
              <select
                className="stitch-filter-select font-pixel"
                value={activeYearRange}
                onChange={(e) => updateFilters(undefined, undefined, e.target.value, undefined)}
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y.value} value={y.value}>
                    {y.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort & Order Select */}
            <div className="stitch-filter-group">
              <label className="stitch-filter-label font-mono">Sort & Ordering</label>
              <select
                className="stitch-filter-select font-pixel"
                value={activeSort}
                onChange={(e) => updateFilters(undefined, undefined, undefined, e.target.value)}
              >
                {SORT_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {canViewMatureContent(user) && <details className="discover-adult-filters">
            <summary>Additional filters (18+)</summary>
            <label>Adult content category
              <select className="stitch-filter-select" value={isAdultCategory(activeGenre)?activeGenre:''}
                onChange={e=>updateFilters(e.target.value)}>
                <option value="">None selected</option>
                {adultCategories.map(category=><option key={category.slug} value={category.slug}>{category.name}</option>)}
              </select>
            </label>
          </details>}
        </div>

        {/* Active Filter Tags */}
        {activeFiltersCount > 0 && (
          <div className="stitch-active-tags-row">
            <span className="font-mono text-xs text-slate-gray">Active Filters:</span>
            {query.trim() && (
              <span className="stitch-active-tag font-mono">
                Keyword: "{query.trim()}"
                <button type="button" onClick={() => { setQuery(''); setSearchParams(prev => { const p = new URLSearchParams(prev); p.delete('q'); return p; }); }}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeGenre && (
              <span className="stitch-active-tag font-mono">
                Genre: {getGenreName(activeGenre)}
                <button type="button" onClick={() => updateFilters('', undefined, undefined, undefined)}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeFeature && (
              <span className="stitch-active-tag font-mono">
                {getFeatureName(activeFeature)}
                <button type="button" onClick={() => updateFilters(undefined, '', undefined, undefined)}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeYearRange && (
              <span className="stitch-active-tag font-mono">
                {getYearName(activeYearRange)}
                <button type="button" onClick={() => updateFilters(undefined, undefined, '', undefined)}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeSort !== '-added' && (
              <span className="stitch-active-tag font-mono">
                Sort: {getSortName(activeSort)}
                <button type="button" onClick={() => updateFilters(undefined, undefined, undefined, '-added')}>
                  <X size={12} />
                </button>
              </span>
            )}
          </div>
        )}

        {/* Results Count Bar */}
        <div className="stitch-results-bar">
          <span className="font-mono text-xs text-slate-gray">
            {loading ? 'Searching...' : `Showing ${games.length} catalog entries`}
          </span>
        </div>

        {error && games.length > 0 && <p role="alert">Could not load more games. Try again.</p>}
        {!loading && !error && !hiddenExact && query.trim() && !games.some(g=>g.name.toLowerCase()===query.trim().toLowerCase()) && (
          <div><p>Missing the game you meant? For a PC release, try its Steam store URL.</p>
            <MissingGame key={query} user={user} title={query.startsWith('http') ? '' : query}/>
          </div>
        )}
        {hiddenExact && <p role="status">Your mature-content settings hide the exact title you searched for. <a href="/settings">View settings</a></p>}
        {/* Main Discovery Game Grid */}
        {loading ? (
          <div className="stitch-discover-grid">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="stitch-card-skeleton">
                <div className="skeleton" style={{ aspectRatio: '3/4' }} />
                <div style={{ padding: '8px 10px' }}>
                  <div className="skeleton" style={{ height: 14, width: '80%', marginBottom: 6 }} />
                  <div className="skeleton" style={{ height: 10, width: '50%' }} />
                </div>
              </div>
            ))}
          </div>
        ) : games.length === 0 && !hiddenExact ? (
          <div className="stitch-empty-discover-state">
            <span className="material-symbols-outlined text-4xl text-slate-gray mb-2">search_off</span>
            <h3 className="font-pixel text-xl font-bold text-pure-white">{error ? 'Catalog temporarily unavailable' : 'No games match your criteria'}</h3>
            <p className="font-mono text-xs text-slate-gray mt-1">Try broadening your search keywords or resetting filters.</p>

            <button
              type="button"
              className="btn btn--secondary mt-4 font-pixel"
              onClick={resetAllFilters}
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <>
            <div className="stitch-discover-grid">
              {games.map((game) => (
                <GameCard compact
                  key={game.id}
                  game={game}
                  rating={getRating ? getRating(game.id) : 0}
                  isLiked={isLiked ? isLiked(game.id) : false}
                  status={getGameStatus(game.id)}
                  isInPlaylist={isInPlaylist(game.id)}
                  onPlaylistToggle={onPlaylistToggle}
                  onStatusChange={onStatusChange}
                  onLike={toggleLike}
                />
              ))}
            </div>

            {/* Load More Button */}
            {hasMore && (
              <div className="stitch-load-more-container">
                <button
                  type="button"
                  className="stitch-load-more-btn font-pixel"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      <span>Loading More Games...</span>
                    </>
                  ) : (
                    <>
                      <span>Load More Games</span>
                      <span className="material-symbols-outlined text-[16px]">expand_more</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
