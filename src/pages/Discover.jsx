import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, ChevronDown, Loader2, X } from 'lucide-react';
import { getDiscoverFilteredGames } from '../api/games';
import { adultCategories, canViewMatureContent, isAdultCategory, availableGenres, filterMatureGames } from '../utils/age';
import MissingGame from '../components/MissingGame';
import { YEARS, SORTS } from '../utils/catalogFilters';
import CatalogFilters from '../components/CatalogFilters';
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
  const activeGenre = initialGenre;
  const activeFeature = searchParams.get('feature') || '';
  const activeYearRange = searchParams.get('years') || '';
  const activeSort = initialSortParam;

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
    setQuery('');
    setSearchParams({});
  };

  const activeFiltersCount = (activeGenre ? 1 : 0) + (activeFeature ? 1 : 0) + (activeYearRange ? 1 : 0) + (activeSort !== '-added' ? 1 : 0) + (query.trim() ? 1 : 0);

  const getGenreName = (slug) => selectableGenres.find(g => g.slug === slug)?.name || slug;
  const getFeatureName = (val) => FEATURE_OPTIONS.find(f => f.value === val)?.label || val;
  const getYearName = (val) => YEARS.find(([key]) => key === val)?.[1] || val;
  const getSortName = (val) => SORTS.find(([key]) => key === val)?.[1] || val;

  return (
    <div className="stitch-discover-page">
      <div className="container">
        {/* Page Header */}
        <div className="stitch-discover-header">
          <h1 className="stitch-discover-title">Discover Games</h1>
        </div>

        {/* Search bar */}
        <form className="stitch-discover-search-form" onSubmit={handleSearch}>
          <Search size={18} className="stitch-discover-search-icon" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search game catalog" placeholder="Game title or Steam URL"
            className="stitch-discover-search-input"
            id="discover-search"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search" className="stitch-discover-clear-btn"
              onClick={() => { setQuery(''); setSearchParams(prev => { const p = new URLSearchParams(prev); p.delete('q'); return p; }); }}
            >
              <X size={16} />
            </button>
          )}
          <button type="submit" className="stitch-discover-submit-btn" id="discover-search-btn">
            Search
          </button>
        </form>
        <CatalogFilters genres={genres} genre={activeGenre} years={activeYearRange} sort={activeSort}
          onChange={({genre, years, sort}) => updateFilters(genre, undefined, years, sort)} />
        <div className="discover-tools">
          <select aria-label="Platform and features" value={activeFeature}
            onChange={e => updateFilters(undefined, e.target.value)}>
            {FEATURE_OPTIONS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          {activeFiltersCount > 0 && <button type="button" onClick={resetAllFilters}>Reset filters</button>}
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
            <span className="text-xs text-slate-gray">Active Filters:</span>
            {query.trim() && (
              <span className="stitch-active-tag">
                Keyword: "{query.trim()}"
                <button type="button" onClick={() => { setQuery(''); setSearchParams(prev => { const p = new URLSearchParams(prev); p.delete('q'); return p; }); }}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeGenre && (
              <span className="stitch-active-tag">
                Genre: {getGenreName(activeGenre)}
                <button type="button" onClick={() => updateFilters('', undefined, undefined, undefined)}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeFeature && (
              <span className="stitch-active-tag">
                {getFeatureName(activeFeature)}
                <button type="button" onClick={() => updateFilters(undefined, '', undefined, undefined)}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeYearRange && (
              <span className="stitch-active-tag">
                {getYearName(activeYearRange)}
                <button type="button" onClick={() => updateFilters(undefined, undefined, '', undefined)}>
                  <X size={12} />
                </button>
              </span>
            )}
            {activeSort !== '-added' && (
              <span className="stitch-active-tag">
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
          <span className="text-xs text-slate-gray">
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
            <h3 className="text-xl font-bold text-pure-white">{error ? 'Catalog temporarily unavailable' : 'No games match your criteria'}</h3>
            <p className="text-xs text-slate-gray mt-1">Try broadening your search keywords or resetting filters.</p>
            <button
              type="button"
              className="btn btn--secondary mt-4"
              onClick={resetAllFilters}
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <>
            <div className="stitch-discover-grid">
              {games.map((game) => (
                <GameCard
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
                  className="stitch-load-more-btn"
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
                      <ChevronDown size={16} />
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
