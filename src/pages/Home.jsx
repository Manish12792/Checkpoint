import { GameScore, MetacriticScore } from '../components/CatalogScores';
import CatalogFilters from '../components/CatalogFilters';
import ProfileAvatar from '../components/ProfileAvatar';
import GamePoster from '../components/GamePoster';
import {
  ArrowRight, BookmarkCheck, BookmarkPlus, EyeOff, Heart, LoaderCircle
} from 'lucide-react';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getTrendingGames, getTopRatedGames, getNewReleases } from '../api/games';
import { availableGenres, filterMatureGames } from '../utils/age';
import { getRecentCommunityReviews } from '../api/friends';
import GameCard from '../components/GameCard';
import StarRating from '../components/StarRating';
import './Home.css';

const FALLBACK_GENRES = [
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
  const genres = availableGenres(FALLBACK_GENRES,user);
  const [catalogError,setCatalogError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revealedSpoilers, setRevealedSpoilers] = useState({});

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

  // Prefer the top trending game when multiple shelves are available.
  const featuredGame = useMemo(() => {
    if (trending.length > 0) return trending[0];
    return topRated[0] || newReleases[0] || null;
  }, [trending, topRated, newReleases]);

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

  const synopsis = featuredGame?.description_raw?.trim() || '';
  const excerpt = synopsis.length > 155 ? synopsis.slice(0, 156).replace(/\s+\S*$/, '') : synopsis;
  const platforms = featuredGame?.platforms?.slice(0, 4).map(p => p.platform.name).join(', ');
  const metadata = [featuredGame?.developers?.[0]?.name, featuredGame?.publishers?.[0]?.name, platforms]
    .filter((value, i, values) => value && values.indexOf(value) === i);

  const featuredRating = featuredGame && getRating ? getRating(featuredGame.id) : 0;
  const featuredLiked = featuredGame && isLiked ? isLiked(featuredGame.id) : false;
  const featuredInPlaylist = featuredGame && isInPlaylist ? isInPlaylist(featuredGame.id) : false;
  const featuredStatus = featuredGame && getGameStatus ? getGameStatus(featuredGame.id) : null;

  return (
    <div className="stitch-home-page">
      <main>
        {!featuredGame && (
          <section className="journal-welcome stitch-hero-banner" aria-labelledby="journal-welcome-title">
            <div className="container">
              <h1 id="journal-welcome-title">Your game journal</h1>
              <p>Keep a backlog, record what you play, and revisit your reviews.</p>
              <Link className="journal-welcome-action" to={user ? '/profile' : '/onboarding'}>
                {user ? 'Open my journal' : 'Start a journal'} <ArrowRight size={16} aria-hidden="true" />
              </Link>
              {loading && <small role="status"><LoaderCircle size={14} aria-hidden="true" /> Loading game catalog…</small>}
            </div>
          </section>
        )}
        {featuredGame && (
          <section className="stitch-hero-banner" id="hero-banner">
            <GamePoster game={featuredGame} kind="hero" className="stitch-hero-backdrop" fetchPriority="high" alt="" />
            <div className="container stitch-hero-content">
              <div className="stitch-hero-info">
                <div className="stitch-hero-badge-row">
                  <span className="stitch-badge-spotlight">Spotlight</span>
                  {featuredGame.released && <span>{featuredGame.released.slice(0, 4)}</span>}
                  <MetacriticScore score={featuredGame.metacritic} spotlight />
                  <GameScore game={featuredGame} size={15} />
                </div>
                <h1 className="stitch-hero-title">
                  <Link to={'/game/' + featuredGame.id}>{featuredGame.name}</Link>
                </h1>
                {!!metadata.length && <p className="stitch-hero-meta">{metadata.join(' · ')}</p>}
                {synopsis && (
                  <p className="stitch-hero-synopsis">
                    <span>{excerpt}{excerpt.length < synopsis.length && '…'}</span>
                    <Link to={'/game/' + featuredGame.id}>Read more</Link>
                  </p>
                )}

                {/* Call to Actions & Personal Status Dock */}
                <div className="stitch-hero-actions-dock">
                  {/* Mark as Playing Button */}
                  <button
                    type="button"
                    className={`stitch-action-playing-btn ${featuredStatus === 'playing' ? 'stitch-action-playing-btn--active' : ''}`}
                    aria-pressed={featuredStatus === 'playing'}
                    onClick={() => handleSpotlightStatus('playing')}
                  >
                    <span>{featuredStatus === 'playing' ? 'Currently Playing' : 'Mark as Playing'}</span>
                  </button>

                  {/* Playlist action */}
                  <button
                    type="button"
                    className={`stitch-action-playlist-btn ${featuredInPlaylist || featuredStatus === 'want-to-play' ? 'stitch-action-playlist-btn--active' : ''}`}
                    aria-pressed={featuredInPlaylist || featuredStatus === 'want-to-play'}
                    onClick={handleSpotlightPlaylist}
                  >
                    {featuredInPlaylist || featuredStatus === 'want-to-play'
                      ? <BookmarkCheck size={18} aria-hidden="true" />
                      : <BookmarkPlus size={18} aria-hidden="true" />}
                    <span>{featuredInPlaylist || featuredStatus === 'want-to-play' ? 'In Playlist' : 'Add to Playlist'}</span>
                  </button>

                  {/* Quick Star Rating Scrub */}
                  <div className="stitch-hero-rating-scrub" role="group" aria-label="Your rating">
                    <StarRating
                      value={featuredRating}
                      onChange={handleSpotlightRating}
                      size="md"
                    />
                  </div>

                  {/* Like Heart Button */}
                  <button
                    type="button"
                    className={`stitch-hero-like-btn ${featuredLiked ? 'stitch-hero-like-btn--active' : ''}`}
                    onClick={handleSpotlightLike}
                    aria-pressed={featuredLiked}
                    title={featuredLiked ? "Unlike" : "Like"}
                  >
                    <Heart size={20} fill={featuredLiked ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        <div className="container">
          <CatalogFilters genres={genres} onChange={filters => navigate('/discover?' + new URLSearchParams(filters))} />
        </div>
        <div className="container stitch-layout-grid">
          <div className="stitch-catalog-col">
            {loading && !featuredGame && (
              <div className="stitch-cards-grid" aria-hidden="true">
                {[0, 1, 2, 3].map(i => <div key={i} className="skeleton" style={{aspectRatio: '3/4'}} />)}
              </div>
            )}
            {!loading && trending.length < 2 && !topRated.length && !newReleases.length && (
              <section className="catalog-empty">
                <h2>Explore the catalog</h2>
                <p role="status">{catalogError ? 'Game data is unavailable right now.' : 'There are no games to feature right now.'}</p>
                <Link to="/discover" className="stitch-shelf-explore">Browse games <ArrowRight size={14} /></Link>
              </section>
            )}
            {/* SHELF 1: TRENDING GAMES */}
            {trending.length > 1 && (
              <section className="stitch-shelf-section">
                <div className="stitch-shelf-header">
                  <div className="stitch-shelf-title-wrap">
                    <h2 className="stitch-shelf-title">Trending Games</h2>
                  </div>
                  <Link to="/discover?sort=popular" className="stitch-shelf-explore">
                    Explore All <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>

                {/* 4-Card Responsive Grid */}
                <div className="stitch-cards-grid trending-covers">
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
            )}

            {/* SHELF 2: TOP-RATED CLASSICS & MODERN HITS (Tabular Row) */}
            {topRated.length > 0 && (
              <section className="stitch-shelf-section">
                <div className="stitch-shelf-header">
                  <div className="stitch-shelf-title-wrap">
                    <h2 className="stitch-shelf-title">Top Rated</h2>
                  </div>
                  <Link to="/discover?sort=-rating" className="stitch-shelf-explore">
                    Explore All <ArrowRight size={14} aria-hidden="true" />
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
                          <span className="stitch-tabular-title" title={game.name}>{game.name}</span>
                        </div>
                        <div className="stitch-tabular-meta">
                          {[game.developers?.[0]?.name, game.released?.slice(0,4)].filter(Boolean).join(' · ')}
                        </div>
                        <div className="stitch-tabular-rating-row">
                          <GameScore game={game} />
                          <MetacriticScore score={game.metacritic} />
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* SHELF 3: NEW RELEASES & BACKLOG TARGETS */}
            {newReleases.length > 0 && (
              <section className="stitch-shelf-section">
                <div className="stitch-shelf-header">
                  <div className="stitch-shelf-title-wrap">
                    <h2 className="stitch-shelf-title">New Releases</h2>
                  </div>
                  <Link to="/discover?sort=-released" className="stitch-shelf-explore">
                    Explore All <ArrowRight size={14} aria-hidden="true" />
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
                        <span className="stitch-target-date-pill">
                          {game.released?.split('-')[1] ? `${new Date(game.released).toLocaleString('en', { month: 'short' })} ${game.released.split('-')[0]}` : 'Release date unknown'}
                        </span>
                      </div>
                      <div className="stitch-target-body">
                        <Link to={`/game/${game.id}`}>
                          <h3 className="stitch-target-title" title={game.name}>
                            {game.name}
                          </h3>
                        </Link>
                        <div className="stitch-target-meta">
                          {[game.genres?.[0]?.name, game.parent_platforms?.[0]?.platform.name].filter(Boolean).join(' · ')}
                        </div>
                        <button
                          type="button"
                          className={`stitch-target-action-btn ${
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
                          {isInPlaylist?.(game.id) ? <BookmarkCheck size={16} /> : <BookmarkPlus size={16} />}
                          <span>{isInPlaylist && isInPlaylist(game.id) ? 'In Backlog' : 'Want to Play'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* RIGHT 4-COLUMN SIDE RAIL: PERSONAL TRACKER & COMMUNITY REVIEWS */}
          <aside className="stitch-sidebar-col">
            {/* WIDGET 1: YOUR ACTIVE JOURNAL & BACKLOG */}
            <div className="stitch-sidebar-widget">
              <h3>Currently Playing</h3>
              {currentlyPlayingList.length > 0 ? (
                <ul className="playing-list">
                  {currentlyPlayingList.map(item => (
                    <li key={item.id}>
                      <Link to={'/game/' + item.id} className="stitch-active-game-row">
                        <GamePoster game={item} className="stitch-active-game-thumb" alt="" />
                        <div className="min-w-0">
                          <strong className="truncate">{item.gameName}</strong>
                          <small>Session in progress</small>
                        </div>
                        <span className="playing-status">Playing</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="stitch-empty-active-box">
                  <p>No games marked as playing yet.</p>
                  <Link to="/discover">Find a game to play <ArrowRight size={14} /></Link>
                </div>
              )}

              {/* Personal Backlog Summary Snapshot */}
              <div className="stitch-backlog-summary-grid">
                <div className="stitch-backlog-stat-box">
                  <div className="font-bold text-pure-white text-xs">
                    {userStats.wantToPlay || 0}
                  </div>
                  <div className="text-slate-gray text-[10px]">Want to Play</div>
                </div>
                <div className="stitch-backlog-stat-box">
                  <div className="font-bold text-status-played text-xs">
                    {userStats.played || 0}
                  </div>
                  <div className="text-slate-gray text-[10px]">Played</div>
                </div>
              </div>
              <Link to="/profile" className="stitch-open-journal-btn">
                Open Journal
              </Link>
            </div>

            {/* WIDGET 2: RECENT COMMUNITY REVIEWS TICKER */}
            <div ref={reviewWidget} className="stitch-sidebar-widget">
              <h3>Community Reviews</h3>
              <div className="stitch-review-ticker-list">
                {communityReviews === null ? <div className="skeleton" aria-label="Loading reviews" style={{height:64}} /> : recentJournalEntries.length === 0 ? (
                  <p className="text-xs text-slate-gray">No community reviews yet.</p>
                ) : recentJournalEntries.map(entry => (
                  <div key={entry.id} className="stitch-review-ticker-card">
                    {/* Left: Compact User Avatar Link */}
                    <Link
                      to={entry.uid ? `/user/${entry.uid}` : '/friends'}
                      className="stitch-review-pfp-box"
                      title={entry.user}
                    >
                      <ProfileAvatar uid={entry.uid} name={entry.user} saved={entry.avatar} initialClassName="stitch-review-pfp-initial" className="stitch-review-pfp-img" />
                    </Link>

                    {/* Right: Review Content Box */}
                    <div className="stitch-review-body-box">
                      {/* User name & Star rating */}
                      <div className="flex items-center justify-between gap-1">
                        <Link
                          to={entry.uid ? `/user/${entry.uid}` : '/friends'}
                          className="font-bold text-pure-white text-xs hover:text-accent truncate"
                        >
                          @{entry.user}
                        </Link>
                        <StarRating value={Number(entry.rating) || 0} size="sm" readOnly />
                      </div>

                      {/* Reviewing Game Title */}
                      <div className="text-slate-gray text-[10px] leading-snug truncate">
                        Reviewing: <Link to={`/game/${entry.gameId}`} className="text-pure-white font-bold hover:text-accent">{entry.gameName}</Link>
                      </div>

                      {/* Review Text / Spoiler */}
                      {entry.spoiler && !revealedSpoilers[entry.id] ? (
                        <button type="button"
                          className="stitch-spoiler-guard"
                          onClick={() => toggleSpoiler(entry.id)}
                        >
                          <span className="flex items-center gap-1 font-bold text-[10px]">
                            <EyeOff size={14} />
                            <span>Story Spoiler</span>
                          </span>
                          <span className="text-[7px]">REVEAL</span>
                        </button>
                      ) : (
                        <p className="text-[11px] text-slate-gray leading-relaxed line-clamp-3">
                          "{entry.text}"
                        </p>
                      )}

                      {/* Footer: Time & Likes */}
                      <div className="flex items-center justify-between text-slate-gray text-[9px] pt-1">
                        <span>{entry.time}</span>
                        <span className="flex items-center gap-1 text-accent font-bold">
                          <Heart size={13} fill="currentColor" />
                          <span>{entry.likes}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
