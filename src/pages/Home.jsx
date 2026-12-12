import GamePoster from '../components/GamePoster';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getTrendingGames, getTopRatedGames, getNewReleases } from '../api/games';
import { filterMatureGames } from '../utils/age';
import { getRecentCommunityReviews } from '../api/friends';
import GameCard from '../components/GameCard';
import StarRating from '../components/StarRating';
import './Home.css';

const FALLBACK_GENRES = [
  { id: 0, name: 'All Genres', slug: '' },
  { id: 4, name: 'Action', slug: 'action' },
  { id: 5, name: 'RPG', slug: 'role-playing-games-rpg' },
  { id: 3, name: 'Adventure', slug: 'adventure' },
  { id: 51, name: 'Indie', slug: 'indie' },
  { id: 2, name: 'Shooter', slug: 'shooter' },
  { id: 10, name: 'Strategy', slug: 'strategy' },
  { id: 83, name: 'Platformer', slug: 'platformer' },
];

export default function Home({
  user,
  _likes = {},
  toggleLike,
  isLiked,
  ratings = {},
  getRating,
  setRating,
  statuses = {},
  setGameStatus,
  getGameStatus,
  _playlist = {},
  addToPlaylist,
  removeFromPlaylist,
  isInPlaylist,
  _reviews = {},
  _getAllReviews,
  getStats,
  onRequireAuth,
}) {
  const navigate = useNavigate();
  const [trending, setTrending] = useState([]);
  const [topRated, setTopRated] = useState([]);
  const [newReleases, setNewReleases] = useState([]);
  const genres = FALLBACK_GENRES;
  const [catalogError,setCatalogError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revealedSpoilers, setRevealedSpoilers] = useState({});

  // Active filter states
  const [selectedGenre, setSelectedGenre] = useState('');
  const [selectedYear, setSelectedYear] = useState('all');
  const [selectedSort, setSelectedSort] = useState('popular');
  const [communityReviews, setCommunityReviews] = useState(null);
  const reviewWidget=useRef(null);

  // Fetch recent reviews from other community members (excluding logged in user)
  useEffect(() => {
    let isMounted = true;
    setCommunityReviews(null);
    async function loadCommunityReviews() {
      try {
        const entries = await getRecentCommunityReviews(user?.uid, 6);
        if (isMounted) {
          setCommunityReviews(entries);
        }
      } catch {
        if (isMounted) setCommunityReviews([]);
      }
    }
    const observer=window.IntersectionObserver && new IntersectionObserver(entries=>{
      if (entries.some(entry=>entry.isIntersecting)) {
        observer.disconnect();
        loadCommunityReviews();
      }
    },{rootMargin:'250px'});
    if (observer && reviewWidget.current) observer.observe(reviewWidget.current);
    else loadCommunityReviews();
    return () => { isMounted = false; observer?.disconnect(); };
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    async function fetchData() {
      setLoading(true);
      const publish = (setter) => data => {
        if (active) setter(filterMatureGames(data.results,user));
      };
      const results=await Promise.allSettled([
        getTrendingGames(1,16).then(publish(setTrending)),
        getTopRatedGames(1,10).then(publish(setTopRated)),
        getNewReleases(1,10).then(publish(setNewReleases))
      ]);
      if (active) {
        setCatalogError(results.every(r=>r.status==='rejected'));
        setLoading(false);
      }
    }
    fetchData();
    return () => { active = false; };
  }, [user]);

  // Featured Spotlight Game: Dynamically pick the #1 trending game (or top rated)
  const featuredGame = useMemo(() => {
    if (trending.length > 0) return trending[0];
    if (topRated.length > 0) return topRated[0];
    return null;
  }, [trending, topRated]);

  // User stats from store
  const userStats = useMemo(() => {
    if (getStats) return getStats();
    let played = 0;
    let playing = 0;
    let want = 0;
    Object.values(statuses).forEach(s => {
      if (s.status === 'played') played++;
      else if (s.status === 'playing') playing++;
      else if (s.status === 'want-to-play') want++;
    });
    return { played, playing, wantToPlay: want };
  }, [statuses, getStats]);

  // Currently playing items for the side rail widget
  const currentlyPlayingList = useMemo(() => {
    const list = [];
    Object.entries(statuses).forEach(([id, s]) => {
      if (s.status === 'playing') {
        list.push({ id: String(id), ...s });
      }
    });
    return list;
  }, [statuses]);

  // Recent community reviews to show in side rail (other members' reviews, not current user's)
  const recentJournalEntries = useMemo(() => {
    return communityReviews || [];
  }, [communityReviews]);

  // Handle Spotlight Quick Actions
  const handleSpotlightStatus = (statusType) => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (!featuredGame || !setGameStatus) return;
    const currentStatus = getGameStatus ? getGameStatus(featuredGame.id) : null;
    if (currentStatus === statusType) {
      setGameStatus(featuredGame.id, '', featuredGame.name, featuredGame.background_image);
      if (statusType === 'want-to-play' && removeFromPlaylist) {
        removeFromPlaylist(featuredGame.id);
      }
    } else {
      setGameStatus(featuredGame.id, statusType, featuredGame.name, featuredGame.background_image);
      if (statusType === 'want-to-play' && addToPlaylist) {
        addToPlaylist(featuredGame.id, {
          gameName: featuredGame.name,
          gameImage: featuredGame.background_image,
          genres: featuredGame.genres?.map(g => g.name) || [],
          platforms: featuredGame.parent_platforms?.map(p => p.platform.name) || [],
        });
      }
    }
  };

  const handleSpotlightPlaylist = () => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (!featuredGame) return;
    const inPl = isInPlaylist ? isInPlaylist(featuredGame.id) : false;
    if (inPl) {
      if (removeFromPlaylist) removeFromPlaylist(featuredGame.id);
      if (setGameStatus) setGameStatus(featuredGame.id, '', featuredGame.name, featuredGame.background_image);
    } else {
      if (addToPlaylist) {
        addToPlaylist(featuredGame.id, {
          gameName: featuredGame.name,
          gameImage: featuredGame.background_image,
          genres: featuredGame.genres?.map(g => g.name) || [],
          platforms: featuredGame.parent_platforms?.map(p => p.platform.name) || [],
        });
      }
      if (setGameStatus) setGameStatus(featuredGame.id, 'want-to-play', featuredGame.name, featuredGame.background_image);
    }
  };

  const handleSpotlightRating = (val) => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (!featuredGame || !setRating) return;
    setRating(featuredGame.id, val, featuredGame.name, featuredGame.background_image);
  };

  const handleSpotlightLike = () => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (!featuredGame || !toggleLike) return;
    toggleLike(featuredGame.id, featuredGame.name, featuredGame.background_image);
  };

  const toggleSpoiler = (id) => {
    setRevealedSpoilers(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleFilterChange = (genreSlug) => {
    setSelectedGenre(genreSlug);
    navigate(`/discover${genreSlug ? `?genre=${genreSlug}` : ''}`);
  };

  const handleYearChange = (e) => {
    const val = e.target.value;
    setSelectedYear(val);
    if (val !== 'all') {
      navigate(`/discover?years=${val}`);
    } else {
      navigate('/discover');
    }
  };

  const handleSortChange = (e) => {
    const val = e.target.value;
    setSelectedSort(val);
    navigate(`/discover?sort=${val}`);
  };

  const featuredRating = featuredGame && getRating ? getRating(featuredGame.id) : 0;
  const featuredLiked = featuredGame && isLiked ? isLiked(featuredGame.id) : false;
  const featuredInPlaylist = featuredGame && isInPlaylist ? isInPlaylist(featuredGame.id) : false;
  const featuredStatus = featuredGame && getGameStatus ? getGameStatus(featuredGame.id) : null;

  return (
    <div className="stitch-home-page">
      <main className="stitch-main-container">
        {/* ============================================================
            HERO SPOTLIGHT SECTION (Dynamic RAWG API Data)
            ============================================================ */}
        {loading && !featuredGame && (
          <div className="stitch-hero-loading-state font-pixel">
            <span className="material-symbols-outlined animate-spin text-2xl text-arcade-crimson">progress_activity</span>
            <span>LOADING GAME CATALOG...</span>
          </div>
        )}

        {catalogError && <p role="alert">The game catalog is temporarily unavailable.</p>}
        {featuredGame && (
          <section className="stitch-hero-banner" id="hero-banner">
            {/* Background Key Art Backdrop with Heavy Obsidian Gradient Scrim */}
            <GamePoster game={featuredGame} kind="hero" className="stitch-hero-backdrop" style={{width:"100%",height:"100%",objectFit:"cover"}} alt="" />
            <div className="stitch-hero-scrim-vertical" />
            <div className="stitch-hero-scrim-horizontal" />

            {/* Spotlight Content Track (Split Layout) */}
            <div className="stitch-hero-content">
              <div className="stitch-hero-info">
                {/* Category & Status Badge Row */}
                <div className="stitch-hero-badge-row">
                  <span className="stitch-badge-spotlight font-retro-badge">
                    Spotlight Release
                  </span>
                  {featuredGame.released && (
                    <span className="stitch-badge-date font-mono">
                      {featuredGame.released}
                    </span>
                  )}
                  {featuredGame.metacritic ? (
                    <div className="stitch-badge-metacritic">
                      <span className="font-retro-badge text-[8px]">METACRITIC</span>
                      <span className="font-retro-badge text-[9px] font-bold">{featuredGame.metacritic}</span>
                    </div>
                  ) : null}
                  {featuredGame.rating != null && <div className="stitch-badge-rawg font-retro-badge">
                    <span className="material-symbols-outlined text-[13px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                      star
                    </span>
                    <span>{featuredGame.rating.toFixed(1)} / 5 ({featuredGame.ratingSource})</span>
                  </div>}
                </div>

                {/* Hero Headline */}
                <div className="stitch-hero-headline-wrap">
                  <Link to={`/game/${featuredGame.id}`}>
                    <h1 className="stitch-hero-title font-pixel">
                      {featuredGame.name}
                    </h1>
                  </Link>
                  <div className="stitch-hero-meta font-mono">
                    <span className="font-semibold text-pure-white">
                      {featuredGame.developers?.[0]?.name || ''}
                    </span>
                    <span>•</span>
                    <span className="text-slate-gray">
                      {featuredGame.publishers?.[0]?.name || (featuredGame.genres?.[0]?.name || 'Video Game')}
                    </span>
                    {featuredGame.parent_platforms?.slice(0, 3).map(p => (
                      <span key={p.platform.id} className="stitch-platform-tag font-mono">
                        {p.platform.name}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Editorial Synopsis */}
                <p className="stitch-hero-synopsis">
                  {featuredGame.description_raw
                    ? featuredGame.description_raw.slice(0, 220) + '...'
                    : ''}
                </p>

                {/* Call to Actions & Personal Status Dock */}
                <div className="stitch-hero-actions-dock">
                  {/* Mark as Playing Button */}
                  <button
                    type="button"
                    className={`stitch-action-playing-btn ${featuredStatus === 'playing' ? 'stitch-action-playing-btn--active' : ''}`}
                    onClick={() => handleSpotlightStatus('playing')}
                  >
                    <span className="material-symbols-outlined text-[18px]">sports_esports</span>
                    <span>{featuredStatus === 'playing' ? 'Currently Playing' : 'Mark as Playing'}</span>
                  </button>

                  {/* + Playlist Action */}
                  <button
                    type="button"
                    className={`stitch-action-playlist-btn ${featuredInPlaylist || featuredStatus === 'want-to-play' ? 'stitch-action-playlist-btn--active' : ''}`}
                    onClick={handleSpotlightPlaylist}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {featuredInPlaylist || featuredStatus === 'want-to-play' ? 'bookmark_added' : 'bookmark_add'}
                    </span>
                    <span>{featuredInPlaylist || featuredStatus === 'want-to-play' ? 'In Playlist' : '+ Playlist'}</span>
                  </button>

                  {/* Quick Star Rating Scrub */}
                  <div className="stitch-hero-rating-scrub">
                    <span className="font-pixel text-slate-gray text-xs mr-1 font-semibold">Rate:</span>
                    <StarRating
                      value={featuredRating}
                      onChange={handleSpotlightRating}
                      size="sm"
                    />
                  </div>

                  {/* Like Heart Button */}
                  <button
                    type="button"
                    className={`stitch-hero-like-btn ${featuredLiked ? 'stitch-hero-like-btn--active' : ''}`}
                    onClick={handleSpotlightLike}
                    title={featuredLiked ? "Unlike" : "Like"}
                  >
                    <span
                      className="material-symbols-outlined text-[20px]"
                      style={featuredLiked ? { fontVariationSettings: "'FILL' 1" } : {}}
                    >
                      {featuredLiked ? 'favorite' : 'favorite_border'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="stitch-hero-community-pulse">
                <span className="font-retro-badge">Catalog sources</span>
                <p>{featuredGame.sources.map(s=>s.toUpperCase()).join(' · ')}</p>
              </div>
            </div>
          </section>
        )}

        {/* ============================================================
            FILTER & DISCOVERY CONTROL STRIP
            ============================================================ */}
        <section className="stitch-filter-strip">
          <div className="stitch-filter-inner">
            {/* Genre Quick Filter Buttons */}
            <div className="stitch-genre-filters custom-scrollbar">
              <span className="font-retro-badge text-slate-gray uppercase tracking-wider text-[9px] whitespace-nowrap self-center mr-1">
                Genre:
              </span>
              {genres.map(genre => (
                <button
                  key={genre.slug || 'all'}
                  type="button"
                  className={`stitch-genre-filter-btn font-pixel ${
                    selectedGenre === genre.slug ? 'stitch-genre-filter-btn--active' : ''
                  }`}
                  onClick={() => handleFilterChange(genre.slug)}
                >
                  {genre.name}
                </button>
              ))}
            </div>

            {/* Controls: Year Range & Sort Order */}
            <div className="stitch-filter-controls">
              {/* Release Year Select */}
              <div className="stitch-select-wrapper">
                <span className="material-symbols-outlined text-slate-gray text-[16px]">calendar_month</span>
                <span className="font-mono text-slate-gray text-xs">Year:</span>
                <select
                  value={selectedYear}
                  onChange={handleYearChange}
                  className="stitch-select font-pixel"
                >
                  <option value="all">All Years</option>
                  <option value="2024-01-01,2024-12-31">2024 Only</option>
                  <option value="2023-01-01,2023-12-31">2023</option>
                  <option value="2020-01-01,2022-12-31">2020 - 2022</option>
                  <option value="2010-01-01,2019-12-31">2010 - 2019</option>
                  <option value="1980-01-01,2009-12-31">Classics (Pre-2010)</option>
                </select>
              </div>

              {/* Sort Select */}
              <div className="stitch-select-wrapper">
                <span className="material-symbols-outlined text-slate-gray text-[16px]">sort</span>
                <span className="font-mono text-slate-gray text-xs">Sort:</span>
                <select
                  value={selectedSort}
                  onChange={handleSortChange}
                  className="stitch-select font-pixel"
                >
                  <option value="popular">Popularity / RAWG Trending</option>
                  <option value="-rating">Highest User Rating</option>
                  <option value="-metacritic">Highest Metacritic Score</option>
                  <option value="-released">Newest Release Date</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            CONTENT CANVAS: ASYMMETRIC GRID (8 COL CATALOG + 4 COL SIDE RAIL)
            ============================================================ */}
        <div className="stitch-layout-grid">
          {/* LEFT 8-COLUMN TRACK: CURATED GAME SHELVES */}
          <div className="stitch-catalog-col">
            {/* SHELF 1: TRENDING GAMES */}
            <section className="stitch-shelf-section">
              <div className="stitch-shelf-header">
                <div className="stitch-shelf-title-wrap">
                  <span className="stitch-shelf-indicator stitch-shelf-indicator--crimson"></span>
                  <h2 className="stitch-shelf-title font-pixel">Trending Games</h2>
                  <span className="stitch-shelf-badge font-retro-badge">GAME CATALOG</span>
                </div>
                <Link to="/discover?sort=popular" className="stitch-shelf-explore font-pixel">
                  Explore All <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </Link>
              </div>

              {/* 4-Card Responsive Grid */}
              <div className="stitch-cards-grid">
                {trending.slice(1, 5).map(game => (
                  <GameCard
                    key={game.id}
                    game={game}
                    rating={getRating ? getRating(game.id) : 0}
                    isLiked={isLiked ? isLiked(game.id) : false}
                    onLike={toggleLike}
                    status={getGameStatus ? getGameStatus(game.id) : null}
                    onStatusChange={(id, st) => setGameStatus && setGameStatus(id, st, game.name, game.background_image)}
                    isInPlaylist={isInPlaylist ? isInPlaylist(game.id) : false}
                    onPlaylistToggle={() => {
                      if (isInPlaylist && isInPlaylist(game.id)) {
                        if (removeFromPlaylist) removeFromPlaylist(game.id);
                      } else {
                        if (addToPlaylist) addToPlaylist(game.id, { gameName: game.name, gameImage: game.background_image });
                      }
                    }}
                  />
                ))}
              </div>
            </section>

            {/* SHELF 2: TOP-RATED CLASSICS & MODERN HITS (Tabular Row) */}
            <section className="stitch-shelf-section">
              <div className="stitch-shelf-header">
                <div className="stitch-shelf-title-wrap">
                  <span className="stitch-shelf-indicator stitch-shelf-indicator--emerald"></span>
                  <h2 className="stitch-shelf-title font-pixel">Top-Rated Classics & Modern Hits</h2>
                  <span className="stitch-shelf-badge font-retro-badge">METACRITIC 90+</span>
                </div>
                <Link to="/discover?sort=-metacritic" className="stitch-shelf-explore font-pixel">
                  Hall of Fame <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </Link>
              </div>

              {/* Tabular Dense Card Grid (2-column layout) */}
              <div className="stitch-tabular-grid">
                {topRated.slice(0, 4).map(game => (
                  <Link
                    key={game.id}
                    to={`/game/${game.id}`}
                    className="stitch-tabular-card group"
                  >
                    <div className="stitch-tabular-thumb">
                      <GamePoster game={game} alt={game.name} loading="lazy" />
                    </div>
                    <div className="stitch-tabular-info">
                      <div className="stitch-tabular-top">
                        <span className="stitch-tabular-title font-pixel">{game.name}</span>
                        {game.metacritic && (
                          <span className="metacritic-badge metacritic-badge--high">
                            {game.metacritic}
                          </span>
                        )}
                      </div>
                      <div className="stitch-tabular-meta font-mono">
                        {game.developers?.[0]?.name || ''} • {game.released?.split('-')[0] || ''}
                      </div>
                      <div className="stitch-tabular-rating-row">
                        {game.rating != null && <span>{game.rating.toFixed(1)} / 5 · {game.ratingSource} ({game.ratings_count} ratings)</span>}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            {/* SHELF 3: NEW RELEASES & BACKLOG TARGETS */}
            <section className="stitch-shelf-section">
              <div className="stitch-shelf-header">
                <div className="stitch-shelf-title-wrap">
                  <span className="stitch-shelf-indicator stitch-shelf-indicator--flame"></span>
                  <h2 className="stitch-shelf-title font-pixel">New Releases & Backlog Targets</h2>
                  <span className="stitch-shelf-badge font-retro-badge">CALENDAR WATCHLIST</span>
                </div>
                <Link to="/discover?sort=-released" className="stitch-shelf-explore font-pixel">
                  Release Radar <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </Link>
              </div>

              {/* 4-Card Responsive Grid */}
              <div className="stitch-cards-grid">
                {newReleases.slice(0, 4).map(game => (
                  <div key={game.id} className="stitch-backlog-target-card">
                    <div className="stitch-target-image-wrapper aspect-[3/4]">
                      <Link to={`/game/${game.id}`}>
                        <GamePoster game={game} alt={game.name} loading="lazy" />
                      </Link>
                      <span className="stitch-target-date-pill font-retro-badge">
                        {game.released?.split('-')[1] ? `${new Date(game.released).toLocaleString('en', { month: 'short' })} ${game.released.split('-')[0]}` : 'Release date unknown'}
                      </span>
                    </div>
                    <div className="stitch-target-body">
                      <Link to={`/game/${game.id}`}>
                        <h3 className="stitch-target-title font-pixel" title={game.name}>
                          {game.name}
                        </h3>
                      </Link>
                      <div className="stitch-target-meta font-mono">
                        {game.genres?.[0]?.name || ''} • {game.parent_platforms?.[0]?.platform.name || ''}
                      </div>
                      <button
                        type="button"
                        className={`stitch-target-action-btn font-pixel ${
                          isInPlaylist && isInPlaylist(game.id) ? 'stitch-target-action-btn--active' : ''
                        }`}
                        onClick={() => {
                          if (isInPlaylist && isInPlaylist(game.id)) {
                            if (removeFromPlaylist) removeFromPlaylist(game.id);
                          } else {
                            if (addToPlaylist) addToPlaylist(game.id, { gameName: game.name, gameImage: game.background_image });
                          }
                        }}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {isInPlaylist && isInPlaylist(game.id) ? 'bookmark_added' : 'bookmark_add'}
                        </span>
                        <span>{isInPlaylist && isInPlaylist(game.id) ? 'In Backlog' : 'Want to Play'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT 4-COLUMN SIDE RAIL: PERSONAL TRACKER & COMMUNITY REVIEWS */}
          <aside className="stitch-sidebar-col">
            {/* WIDGET 1: YOUR ACTIVE JOURNAL & BACKLOG */}
            <div className="stitch-sidebar-widget">
              <div className="stitch-widget-header">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-status-playing text-[18px]">sports_esports</span>
                  <h3 className="font-pixel text-lg font-bold text-pure-white">Currently Playing</h3>
                </div>
                <span className="font-retro-badge px-1.5 py-0.5 status-badge--playing rounded text-[8px]">
                  {currentlyPlayingList.length} ACTIVE
                </span>
              </div>

              {currentlyPlayingList.length > 0 ? (
                <div className="space-y-2">
                  {currentlyPlayingList.map(item => (
                    <div key={item.id} className="stitch-active-game-item">
                      <div className="stitch-active-game-row">
                        <div className="stitch-active-game-thumb">
                          {item.gameImage ? (
                            <img src={item.gameImage} alt={item.gameName} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs">🎮</div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <Link to={`/game/${item.id}`} className="font-pixel text-pure-white text-sm font-bold truncate block hover:text-arcade-crimson">
                            {item.gameName}
                          </Link>
                          <div className="font-mono text-slate-gray text-[10px]">Session in progress</div>
                        </div>
                        <Link to={`/game/${item.id}`} className="text-slate-gray hover:text-pure-white" title="Update journal">
                          <span className="material-symbols-outlined text-[16px]">edit_calendar</span>
                        </Link>
                      </div>
                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between font-mono text-[10px] text-slate-gray">
                          <span>Story Progress</span>
                          <span className="font-bold text-pure-white">Active</span>
                        </div>
                        <div className="w-full h-1.5 bg-surface-container rounded-full overflow-hidden">
                          <div className="h-full bg-status-playing rounded-full" style={{ width: '65%' }}></div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="stitch-empty-active-box">
                  <span className="material-symbols-outlined text-slate-gray text-2xl mb-1">sports_esports</span>
                  <p className="font-mono text-xs text-slate-gray">No games marked as playing yet.</p>
                  <Link to="/discover" className="font-pixel text-arcade-crimson text-xs font-bold hover:underline mt-1">
                    Find a game to play →
                  </Link>
                </div>
              )}

              {/* Personal Backlog Summary Snapshot */}
              <div className="stitch-backlog-summary-grid">
                <div className="stitch-backlog-stat-box">
                  <div className="font-retro-badge font-bold text-pure-white text-xs">
                    {userStats.wantToPlay || 0}
                  </div>
                  <div className="font-mono text-slate-gray text-[10px]">Want to Play</div>
                </div>
                <div className="stitch-backlog-stat-box">
                  <div className="font-retro-badge font-bold text-status-played text-xs">
                    {userStats.played || 0}
                  </div>
                  <div className="font-mono text-slate-gray text-[10px]">Played</div>
                </div>
                <div className="stitch-backlog-stat-box">
                  <div className="font-retro-badge font-bold text-amber-rating text-xs">
                    {ratings && Object.keys(ratings).length > 0
                      ? (Object.values(ratings).reduce((acc, curr) => acc + (curr?.rating || 0), 0) / Object.keys(ratings).length).toFixed(1)
                      : '—'}
                  </div>
                  <div className="font-mono text-slate-gray text-[10px]">Avg Rating</div>
                </div>
              </div>

              <Link to="/profile" className="stitch-open-journal-btn font-pixel">
                Open Full Game Journal & Library
              </Link>
            </div>

            {/* WIDGET 2: RECENT COMMUNITY REVIEWS TICKER */}
            <div ref={reviewWidget} className="stitch-sidebar-widget">
              <div className="stitch-widget-header">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-arcade-crimson text-[18px]">rate_review</span>
                  <h3 className="font-pixel text-lg font-bold text-pure-white">Community Reviews</h3>
                </div>
                <span className="font-retro-badge text-slate-gray text-[8px]">FEED</span>
              </div>

              <div className="stitch-review-ticker-list">
                {communityReviews === null ? <div className="skeleton" aria-label="Loading reviews" style={{height:64}} /> : recentJournalEntries.length === 0 ? (
                  <p className="font-mono text-xs text-slate-gray">No community reviews yet.</p>
                ) : recentJournalEntries.map(entry => (
                  <div key={entry.id} className="stitch-review-ticker-card">
                    {/* Left: Compact User Avatar Link */}
                    <Link
                      to={entry.uid ? `/user/${entry.uid}` : '/friends'}
                      className="stitch-review-pfp-box"
                      title={entry.user}
                    >
                      {entry.avatar ? (
                        <img src={entry.avatar} alt={entry.user} className="stitch-review-pfp-img" />
                      ) : (
                        <span className="stitch-review-pfp-initial font-pixel">
                          {(entry.user || 'A')[0].toUpperCase()}
                        </span>
                      )}
                    </Link>

                    {/* Right: Review Content Box */}
                    <div className="stitch-review-body-box">
                      {/* User name & Star rating */}
                      <div className="flex items-center justify-between gap-1">
                        <Link 
                          to={entry.uid ? `/user/${entry.uid}` : '/friends'} 
                          className="font-pixel font-bold text-pure-white text-xs hover:text-arcade-crimson truncate"
                        >
                          @{entry.user}
                        </Link>
                        <div className="flex text-amber-rating shrink-0">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <span
                              key={i}
                              className="material-symbols-outlined text-[11px]"
                              style={i < Math.floor(entry.rating) ? { fontVariationSettings: "'FILL' 1" } : {}}
                            >
                              {i < Math.floor(entry.rating) ? 'star' : i < entry.rating ? 'star_half' : 'star'}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Reviewing Game Title */}
                      <div className="font-mono text-slate-gray text-[10px] leading-snug truncate">
                        Reviewing: <Link to={`/game/${entry.gameId}`} className="font-pixel text-pure-white font-bold hover:text-arcade-crimson">{entry.gameName}</Link>
                      </div>

                      {/* Review Text / Spoiler */}
                      {entry.spoiler && !revealedSpoilers[entry.id] ? (
                        <div
                          className="stitch-spoiler-guard cursor-pointer"
                          onClick={() => toggleSpoiler(entry.id)}
                        >
                          <span className="flex items-center gap-1 font-pixel font-bold text-[10px]">
                            <span className="material-symbols-outlined text-[12px]">visibility_off</span>
                            <span>Story Spoiler</span>
                          </span>
                          <span className="font-retro-badge text-[7px]">REVEAL</span>
                        </div>
                      ) : (
                        <p className="font-body text-[11px] text-[#cccccc] leading-relaxed line-clamp-3">
                          "{entry.text}"
                        </p>
                      )}

                      {/* Footer: Time & Likes */}
                      <div className="flex items-center justify-between font-mono text-slate-gray text-[9px] pt-1">
                        <span>{entry.time}</span>
                        <span className="flex items-center gap-1 text-arcade-crimson font-bold">
                          <span className="material-symbols-outlined text-[11px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                            favorite
                          </span>
                          <span>{entry.likes}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* WIDGET 3: RAWG ATTRIBUTION CALLOUT */}
            <div className="stitch-rawg-callout">
              <div className="font-retro-badge text-[8px] text-slate-gray">CATALOG POWERED BY</div>
              <div className="font-pixel font-bold text-pure-white text-sm tracking-wider">
                IGDB · RAWG · SteamGridDB
              </div>
              <p className="font-mono text-slate-gray text-[10px]">
                Game metadata and artwork from the catalog providers.
              </p>
            </div>
          </aside>
        </div>
      </main>

      {/* ============================================================
          SHARED COMPONENT: FOOTER
          ============================================================ */}
      <footer className="stitch-footer">
        <div className="stitch-footer-inner max-w-container mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="space-y-1 text-center md:text-left">
            <div className="font-pixel text-xl font-bold text-pure-white flex items-center justify-center md:justify-start gap-2">
              <span className="w-3 h-3 bg-arcade-crimson inline-block"></span>
              CHECKPOINT
            </div>
            <p className="font-mono text-xs text-slate-gray">
              © 2024 Checkpoint. All rights reserved.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 font-mono text-xs">
            <Link to="/discover" className="text-slate-gray hover:text-arcade-crimson transition-colors">About</Link>
            <a href="https://rawg.io" target="_blank" rel="noopener noreferrer" className="text-slate-gray hover:text-arcade-crimson transition-colors">RAWG API Data</a>
            <Link to="/settings" className="text-slate-gray hover:text-arcade-crimson transition-colors">Privacy Policy</Link>
            <Link to="/settings" className="text-slate-gray hover:text-arcade-crimson transition-colors">Terms of Service</Link>
            <Link to="/settings" className="text-slate-gray hover:text-arcade-crimson transition-colors">Support</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
