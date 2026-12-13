import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Loader2, AlertTriangle, ExternalLink
} from 'lucide-react';
import { getGameDetails, getArtwork, getRelated, getCommunity } from '../api/games';
import { AddToList } from '../components/GameLists';
import GameImage from '../components/GameImage';
import { auth } from '../config/firebase';
import { hasExplicitTag, filterMatureGames } from '../utils/age';
import StarRating from '../components/StarRating';
import {LogPlay} from '../components/PlayHistory';
import ReviewModal from '../components/ReviewModal';
import GameCard from '../components/GameCard';
import './GameDetail.css';

export default function GameDetail({
  user,
  getRating, setRating,
  isLiked, toggleLike,
  getReview, addReview,
  isInPlaylist, addToPlaylist, removeFromPlaylist,
  getGameStatus, setGameStatus,
  onRequireAuth,
}) {
  const { id } = useParams();
  const [game, setGame] = useState(null);
  const navigate = useNavigate();
  const [art,setArt] = useState(undefined);
  const [community,setCommunity] = useState(null);
  const [error,setError] = useState('');
  const [similarGames,setSimilarGames] = useState([]);
  const screenshots = (game?.artwork?.screenshots || []).map(image=>({image}));
  const devTeam = [...(game?.developers || []).map(g=>({...g,role:'Developer'})), ...(game?.publishers || []).map(g=>({...g,role:'Publisher'}))];
  const stores = game?.stores || [];
  const [loading, setLoading] = useState(true);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [screenshotIndex, setScreenshotIndex] = useState(0);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [revealedSpoiler, setRevealedSpoiler] = useState(false);

  const userRating = getRating ? getRating((game?.id || id)) : 0;
  const userReview = getReview ? getReview((game?.id || id)) : null;
  const liked = isLiked ? isLiked((game?.id || id)) : false;
  const inPlaylist = isInPlaylist ? isInPlaylist((game?.id || id)) : false;
  const status = getGameStatus ? getGameStatus((game?.id || id)) : null;

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setGame(null);
    setArt(undefined);
    setCommunity(null);
    setSimilarGames([]);
    setLoading(true);
    setError('');
    setShowReviewModal(false);
    setShowFullDesc(false);
    setRevealedSpoiler(false);
    setScreenshotIndex(0);
    window.scrollTo(0,0);
    getGameDetails(id,signal,user).then(g=>{
      if (signal.aborted) return;
      if (id !== g.id) { navigate('/game/'+g.id,{replace:true}); return; }
      if (!filterMatureGames([g],user).length) { setGame({restricted:true}); return; }
      const mapped = g.externalIds.steam.length || g.externalIds.steamGridDb.length;
      setGame(g);
      if (mapped) {
        getArtwork(g.id,signal,'detail',hasExplicitTag(g)).then(asset=>{if (!signal.aborted) setArt(asset);})
          .catch(()=>{if (!signal.aborted) setArt(null);});
      } else setArt(null);
      getRelated(g.id,signal,hasExplicitTag(g)).then(rows=>{if (!signal.aborted) setSimilarGames(filterMatureGames(rows,user));}).catch(()=>{});
      if (auth.currentUser) auth.currentUser.getIdToken().then(token=>getCommunity(g.id,token,signal))
        .then(c=>{if (!signal.aborted) setCommunity(c);}).catch(()=>{if (!signal.aborted) setCommunity({unavailable:true});});
    }).catch(e=>{if (!signal.aborted) { if (e.status===403) setGame({restricted:true}); else setError(e.message); }})
      .finally(()=>{if (!signal.aborted) setLoading(false);});
    return ()=>controller.abort();
  }, [id,user,navigate]);

  if (loading || (game?.id && game.id !== id)) {
    return (
      <div className="stitch-detail-page">
        <div className="stitch-detail-loading">
          <Loader2 size={36} className="spin text-arcade-crimson" />
          <p className="font-pixel text-pure-white text-lg mt-3">Loading Archival Data...</p>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="stitch-detail-page">
        <div className="container stitch-detail-empty">
          <h3 className="font-pixel text-2xl text-pure-white">{error || 'Game not found in catalog'}</h3>
          <Link to="/discover" className="btn btn--primary mt-4">Browse Discover Catalog</Link>
        </div>
      </div>
    );
  }

  if (game.restricted) {
    return (
      <div className="stitch-detail-page">
        <div className="container stitch-detail-empty">
          <AlertTriangle size={48} className="text-arcade-crimson mb-3" />
          <h3 className="font-pixel text-2xl text-pure-white">Mature Content Restriction</h3>
          <p className="font-mono text-xs text-slate-gray max-w-md mt-2">
            This title contains mature 18+ content. You must be logged in with an account registered as 18 or older to view this archival page.
          </p>
          {!user ? (
            <Link to="/onboarding" className="btn btn--primary mt-4">Sign In / Create Account</Link>
          ) : (
            <Link to="/settings" className="btn btn--secondary mt-4">Update Age Preferences</Link>
          )}
        </div>
      </div>
    );
  }

  const description = game.description_raw || game.description || '';
  const trailerIds = [...new Set((game.trailers || []).map(url =>
    /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(url)?.[1]
  ).filter(Boolean))].slice(0,2);
  const facts = [
    ['Release date',game.released], ['Platforms',game.platforms.map(p=>p.platform.name).join(', ')],
    ['Genres',game.genres.map(g=>g.name).join(', ')], ['Franchise',game.franchises?.join(', ')],
    ['Game modes',game.gameModes?.join(', ')]
  ].filter(([,value])=>value);
  const shortDesc = description.length > 400 ? description.slice(0, 400) + '...' : description;

  const handleStatusChange = (statusValue) => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (!setGameStatus) return;
    if (status === statusValue) {
      setGameStatus((game?.id || id), '', game.name, game.background_image);
      if (statusValue === 'want-to-play' && removeFromPlaylist) {
        removeFromPlaylist((game?.id || id));
      }
      return;
    }
    setGameStatus((game?.id || id), statusValue, game.name, game.background_image);
    if (statusValue === 'want-to-play' && addToPlaylist) {
      addToPlaylist((game?.id || id), {
        gameName: game.name,
        gameImage: game.background_image,
        genres: game.genres?.map((g) => g.name) || [],
        platforms: game.platforms?.map((p) => p.platform.name) || [],
      });
    }
  };

  const handlePlaylistToggle = () => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (inPlaylist || status === 'want-to-play') {
      if (removeFromPlaylist) removeFromPlaylist((game?.id || id));
      if (status === 'want-to-play' && setGameStatus) {
        setGameStatus((game?.id || id), '', game.name, game.background_image);
      }
    } else {
      if (addToPlaylist) {
        addToPlaylist((game?.id || id), {
          gameName: game.name,
          gameImage: game.background_image,
          genres: game.genres?.map((g) => g.name) || [],
          platforms: game.platforms?.map((p) => p.platform.name) || [],
        });
      }
      if (setGameStatus) {
        setGameStatus((game?.id || id), 'want-to-play', game.name, game.background_image);
      }
    }
  };

  const handleReviewSubmit = (review) => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (addReview) addReview((game?.id || id), review);
  };

  return (
    <div className="stitch-detail-page">
      {/* ============================================================
          CINEMATIC BACKDROP & HERO
          ============================================================ */}
      <section className="stitch-detail-hero-section">
        {/* Key art panoramic backdrop */}
        <div className="stitch-detail-hero-bg">
          {(art?.assets?.hero?.[0] || game.hero) && (
            <GameImage className="stitch-detail-backdrop-image" style={{width:'100%',height:'100%',objectFit:'cover'}}
              src={art?.assets?.hero?.[0]?.url || game.hero} fallback={game.hero} alt="" />
          )}
          <div className="stitch-detail-scrim-top" />
          <div className="stitch-detail-scrim-bottom" />
        </div>

        {/* Content Container */}
        <div className="container stitch-detail-hero-inner">
          {/* Breadcrumbs */}
          <div className="stitch-detail-breadcrumbs font-mono">
            <Link to="/discover" className="stitch-crumb-link">Checkpoint Catalog</Link>
            <span>/</span>
            <Link to="/discover" className="stitch-crumb-link">Games</Link>
            <span>/</span>
            <span className="text-pure-white font-bold">{game.name}</span>
          </div>

          {/* Split Layout: 3:4 Cover Art + Meta Track */}
          <AddToList game={game} />
          <div className="stitch-detail-split">
            {/* Cover Art Box (3:4) */}
            <div className="stitch-detail-cover-col">
              <div className="stitch-detail-cover-wrapper aspect-[3/4]">
                {art === undefined && !game.background_image ? <div className="stitch-detail-cover-placeholder skeleton" aria-label="Loading cover"/> : (art?.assets?.cover?.[0] || game.background_image) ? (
                  <GameImage
                    src={art?.assets?.cover?.[0]?.url || game.background_image} fallback={[game.background_image,game.coverSources?.rawg]}
                    alt={game.name}
                    className="stitch-detail-cover-img"
                  />
                ) : (
                  <div className="stitch-detail-cover-placeholder">🎮</div>
                )}
                {/* Official Cover Badge */}
                <span className="stitch-detail-cover-badge font-mono">
                  {game.esrb_rating?.name || 'CATALOG ARCHIVE'}
                </span>
              </div>
            </div>

            {/* Meta Track (Title, Developer, Metacritic, Platforms) */}
            <div className="stitch-detail-meta-col">
              {/* Tags Row */}
              <div className="stitch-detail-tags-row font-mono">
                {game.genres?.slice(0, 4).map((g) => (
                  <Link
                    key={g.id}
                    to={`/discover?genre=${g.slug}`}
                    className="stitch-detail-tag font-mono"
                  >
                    {g.name}
                  </Link>
                ))}
              </div>

              {/* Game Title in Pixelated Gaming Style */}
              <h1 className="stitch-detail-title font-pixel">
                {game.name}
              </h1>

              {/* Developer, Year, Publisher Line */}
              <div className="stitch-detail-credits font-body">
                {game.developers?.length > 0 && (
                  <span>
                    By <strong className="font-pixel text-pure-white text-base">{game.developers[0].name}</strong>
                  </span>
                )}
                {game.released && (
                  <>
                    <span>•</span>
                    <span>Released <strong className="text-pure-white">{game.released}</strong></span>
                  </>
                )}
                {game.publishers?.length > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-slate-gray">{game.publishers[0].name}</span>
                  </>
                )}
              </div>

              {/* Key Metrics Row (Metacritic, Playtime, Platforms) */}
              <div className="stitch-detail-metrics-row">
                {game.metacritic ? (
                  <div className="stitch-detail-metric-item">
                    <div className={`stitch-detail-metascore-box font-pixel font-bold ${
                      game.metacritic >= 75 ? 'stitch-metacritic--high' : game.metacritic >= 50 ? 'stitch-metacritic--med' : 'stitch-metacritic--low'
                    }`}>
                      {game.metacritic}
                    </div>
                    <div className="flex flex-col">
                      <span className="font-mono text-[10px] font-bold text-slate-gray uppercase tracking-wider">Metascore</span>
                      <span className="text-pure-white font-pixel font-bold text-sm">
                        {game.metacritic >= 75 ? 'Universal Acclaim' : 'Mixed / Average'}
                      </span>
                    </div>
                  </div>
                ) : null}

                {game.playtime > 0 && (
                  <div className="stitch-detail-metric-item">
                    <div className="stitch-detail-icon-box">
                      <span className="material-symbols-outlined text-arcade-crimson text-[20px]">schedule</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-mono text-[10px] font-bold text-slate-gray uppercase tracking-wider">Avg Playtime</span>
                      <span className="text-pure-white font-mono font-bold text-sm">{game.playtime} hrs</span>
                    </div>
                  </div>
                )}

                {game.platforms?.length > 0 && (
                  <div className="stitch-detail-metric-item">
                    <div className="flex flex-col">
                      <span className="font-mono text-[10px] font-bold text-slate-gray uppercase tracking-wider mb-1">Available On</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {game.platforms.map((p) => (
                          <span key={p.platform.id} className="stitch-detail-platform-pill font-mono">
                            {p.platform.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          MAIN WORKSPACE
          ============================================================ */}
      <main className="container stitch-detail-main-workspace">
        {/* INTERACTIVE JOURNAL & TRACKING ACTION BOX */}
        <section className="stitch-tracking-box">
          <div className="stitch-tracking-top-accent" />
          <div className="stitch-tracking-content">
            {/* Status Selectors */}
            <div className="stitch-tracking-status-col">
              <div className="flex items-center gap-2">
                <span className="font-pixel font-bold text-xs uppercase tracking-wider text-slate-gray">Game Status</span>
              </div>
              <div className="stitch-status-buttons-row">
                {/* Playing */}
                <button
                  type="button"
                  className={`stitch-detail-status-btn font-pixel ${
                    status === 'playing' ? 'stitch-detail-status-btn--playing' : ''
                  }`}
                  onClick={() => handleStatusChange('playing')}
                >
                  <span>PLAYING</span>
                </button>

                {/* Played */}
                <button
                  type="button"
                  className={`stitch-detail-status-btn font-pixel ${
                    status === 'played' ? 'stitch-detail-status-btn--played' : ''
                  }`}
                  onClick={() => handleStatusChange('played')}
                >
                  <span>PLAYED</span>
                </button>

                {/* Clear status */}
                {status && (
                  <button
                    type="button"
                    className="stitch-clear-status-btn"
                    onClick={() => handleStatusChange(status)}
                    title="Clear status"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>
            </div>

            {/* Star Rating Scrubber */}
            <div className="stitch-tracking-rating-col">
              <div className="flex items-center justify-between gap-4">
                <span className="font-pixel font-bold text-xs uppercase tracking-wider text-slate-gray">
                  Your Rating: {userRating > 0 ? `${userRating.toFixed(1)} / 5.0` : 'Not Rated'}
                </span>
              </div>
              <div className="stitch-detail-stars-wrap">
                <StarRating
                  value={userRating}
                  onChange={(val) => {
                    if (onRequireAuth && !onRequireAuth()) return;
                    if (setRating) setRating((game?.id || id), val, game.name, game.background_image);
                  }}
                  size="lg"
                />
              </div>
            </div>

            {/* Actions: Like, Playlist, Write Review */}
            <div className="stitch-tracking-actions-col">
              {/* Like Heart Button */}
              <button
                type="button"
                className={`stitch-detail-like-btn font-pixel ${liked ? 'stitch-detail-like-btn--active' : ''}`}
                onClick={() => {
                  if (onRequireAuth && !onRequireAuth()) return;
                  if (toggleLike) toggleLike((game?.id || id), game.name, game.background_image);
                }}
              >
                <span
                  className="material-symbols-outlined text-[18px]"
                  style={liked ? { fontVariationSettings: "'FILL' 1" } : {}}
                >
                  {liked ? 'favorite' : 'favorite_border'}
                </span>
                <span>{liked ? 'LIKED' : 'LIKE'}</span>
              </button>

              {/* Add to Playlist */}
              <button
                type="button"
                className={`stitch-detail-playlist-btn font-pixel ${inPlaylist ? 'stitch-detail-playlist-btn--active' : ''}`}
                onClick={handlePlaylistToggle}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {inPlaylist ? 'bookmark_added' : 'bookmark_add'}
                </span>
                <span>{inPlaylist ? 'IN PLAYLIST' : '+ PLAYLIST'}</span>
              </button>

              <LogPlay key={(user?.uid || 'guest')+game.id} uid={user?.uid} game={game}
                playedBefore={status==='played' || !!userReview || userRating>0} onRequireAuth={onRequireAuth} />
              {/* Write / Edit Review Button */}
              <button
                type="button"
                className="stitch-detail-write-btn font-pixel"
                onClick={() => {
                  if (onRequireAuth && !onRequireAuth()) return;
                  setShowReviewModal(true);
                }}
              >
                <span className="material-symbols-outlined text-[18px]">rate_review</span>
                <span>{userReview ? 'EDIT REVIEW' : 'WRITE REVIEW'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* User's Review Card (If reviewed) */}
        {userReview && (
          <section className="stitch-user-review-card">
            <div className="flex items-center justify-between border-b border-surface-border pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-arcade-crimson text-[20px]">rate_review</span>
                <span className="font-pixel text-pure-white text-base font-bold">Your Journal Review</span>
              </div>
              <div className="flex items-center gap-3">
                <StarRating value={userReview.rating} readOnly size="sm" />
                <span className="font-mono text-slate-gray text-xs">
                  {new Date(userReview.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>

            {userReview.spoiler && !revealedSpoiler ? (
              <div
                className="stitch-spoiler-guard cursor-pointer my-3"
                onClick={() => setRevealedSpoiler(true)}
              >
                <span className="flex items-center gap-1 font-pixel font-bold text-xs">
                  <span className="material-symbols-outlined text-[14px]">visibility_off</span>
                  <span>Contains Spoilers (Click to reveal)</span>
                </span>
                <span className="font-retro-badge text-[8px]">REVEAL</span>
              </div>
            ) : (
              userReview.text && (
                <p className="font-body text-sm text-on-surface leading-relaxed my-3">
                  "{userReview.text}"
                </p>
              )
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                className="font-pixel text-arcade-crimson text-xs font-bold hover:underline"
                onClick={() => {
                  if (onRequireAuth && !onRequireAuth()) return;
                  setShowReviewModal(true);
                }}
              >
                Edit Review →
              </button>
            </div>
          </section>
        )}

        {community && <section className="stitch-synopsis-section">
          <h2 className="font-pixel">Checkpoint community</h2>
          {community.unavailable ? <p>Community journals are temporarily unavailable.</p> : <>
            <p>{community.count ? community.average.toFixed(1)+' / 5 from '+community.count+' ratings' : 'No community ratings yet'}</p>
            {community.reviews.filter(r=>r.uid!==user?.uid).map(r=><article key={r.uid}>
              <Link to={'/user/'+r.uid}>View reviewer</Link>
              {r.spoiler ? <details><summary>Show spoiler review</summary>{r.text}</details> : <p>{r.text}</p>}
            </article>)}
          </>}
        </section>}
        {art?.gameId && <p><a href={'https://www.steamgriddb.com/game/'+art.gameId}>Artwork on SteamGridDB</a> {Array.from(new Set(['cover','hero'].map(k=>art.assets[k]?.[0]?.author).filter(Boolean))).join(', ')}</p>}
        {/* Synopsis / Description */}
          <section className="stitch-synopsis-section">
            <div className="stitch-section-heading">
              <span className="w-2.5 h-2.5 bg-arcade-crimson inline-block"></span>
              <h2 className="font-pixel text-xl font-bold text-pure-white">About {game.name}</h2>
            </div>
            <div className="stitch-synopsis-body font-body">
              <p>{description ? (showFullDesc ? description : shortDesc) : 'A synopsis is currently unavailable.'}</p>
              {description.length > 400 && (
                <button
                  type="button"
                  className="stitch-desc-toggle font-pixel"
                  onClick={() => setShowFullDesc(!showFullDesc)}
                >
                  {showFullDesc ? 'Show Less ↑' : 'Read Full Synopsis ↓'}
                </button>
              )}
            </div>
            {facts.length > 0 && <dl className="game-detail-facts">
              {facts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>}
          </section>

        {trailerIds.length > 0 && <section className="stitch-synopsis-section">
          <div className="stitch-section-heading"><h2 className="font-pixel text-xl">Trailers</h2></div>
          <div className="game-detail-trailers">{trailerIds.map((id,index)=>
            <div key={id}>
              <iframe title={game.name+' trailer '+(index+1)} loading="lazy" allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin" src={'https://www.youtube-nocookie.com/embed/'+id} />
              <a href={'https://www.youtube.com/watch?v='+id} target="_blank" rel="noreferrer">
                Watch trailer {index+1} on YouTube
              </a>
            </div>
          )}</div>
        </section>}

        {/* Development Team / Cast & Crew */}
        {devTeam.length > 0 && (
          <section className="stitch-cast-section">
            <div className="stitch-section-heading">
              <span className="w-2.5 h-2.5 bg-status-played inline-block"></span>
              <h2 className="font-pixel text-xl font-bold text-pure-white">Creators & Development Team</h2>
              <span className="font-retro-badge text-slate-gray text-[9px] ml-2">{devTeam.length} KEY CREATORS</span>
            </div>
            <div className="stitch-cast-grid">
              {devTeam.slice(0, 8).map((member, idx) => (
                <div key={member.role + (member.id || idx)} className="stitch-cast-card">
                  <div className="stitch-cast-avatar">
                    {member.image ? (
                      <img src={member.image} alt={member.name} loading="lazy" />
                    ) : (
                      <span className="font-pixel">{member.name?.[0]?.toUpperCase() || '👤'}</span>
                    )}
                  </div>
                  <div className="stitch-cast-info">
                    <h4 className="stitch-cast-name font-pixel" title={member.name}>{member.name}</h4>
                    <span className="stitch-cast-role font-mono">{member.role || 'Game Developer'}</span>
                    {member.games_count > 0 && (
                      <span className="stitch-cast-count font-mono">{member.games_count} titles credited</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Screenshots Carousel */}
        {screenshots.length > 0 && (
          <section className="stitch-screenshots-section">
            <div className="stitch-section-heading">
              <span className="w-2.5 h-2.5 bg-tertiary inline-block"></span>
              <h2 className="font-pixel text-xl font-bold text-pure-white">Screenshots Gallery</h2>
              <span className="font-retro-badge text-slate-gray text-[9px] ml-2">16:9 IN-GAME CAPTURES</span>
            </div>
            <div className="stitch-screenshot-viewer">
              <GameImage
                src={screenshots[screenshotIndex]?.image}
                alt={`Screenshot ${screenshotIndex + 1}`}
                className="stitch-screenshot-main"
              />
              {screenshots.length > 1 && (
                <>
                  <button
                    type="button"
                    className="stitch-screenshot-nav-btn stitch-screenshot-prev"
                    onClick={() => setScreenshotIndex((prev) => (prev - 1 + screenshots.length) % screenshots.length)}
                  >
                    <ChevronLeft size={22} />
                  </button>
                  <button
                    type="button"
                    className="stitch-screenshot-nav-btn stitch-screenshot-next"
                    onClick={() => setScreenshotIndex((prev) => (prev + 1) % screenshots.length)}
                  >
                    <ChevronRight size={22} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnails row */}
            <div className="stitch-screenshot-thumbs custom-scrollbar">
              {screenshots.map((ss, i) => (
                <button
                  key={i}
                  type="button"
                  className={`stitch-screenshot-thumb ${i === screenshotIndex ? 'stitch-screenshot-thumb--active' : ''}`}
                  onClick={() => setScreenshotIndex(i)}
                >
                  <GameImage src={ss.image} alt={`Thumb ${i + 1}`} loading="lazy" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Stores / Where to Buy */}
        {stores.length > 0 && (
          <section className="stitch-stores-section">
            <div className="stitch-section-heading">
              <span className="w-2.5 h-2.5 bg-arcade-crimson inline-block"></span>
              <h2 className="font-pixel text-xl font-bold text-pure-white">Where to Buy</h2>
            </div>
            <div className="stitch-stores-grid">
              {stores.map((s) => (
                <a
                  key={s.url}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="stitch-store-card font-pixel"
                >
                  <span>{s.name || 'Digital Store'}</span>
                  <ExternalLink size={14} />
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Similar Games / Same Series */}
        {similarGames.length > 0 && (
          <section className="stitch-series-section">
            <div className="stitch-section-heading">
              <span className="w-2.5 h-2.5 bg-arcade-crimson inline-block"></span>
              <h2 className="font-pixel text-xl font-bold text-pure-white">Related games</h2>
            </div>
            <div className="stitch-cards-grid">
              {similarGames.slice(0, 4).map((g) => (
                <GameCard
                  key={g.id}
                  game={g}
                  rating={getRating ? getRating(g.id) : 0}
                  isLiked={isLiked ? isLiked(g.id) : false}
                  isInPlaylist={isInPlaylist?.(g.id)}
                  onPlaylistToggle={gameId=>isInPlaylist?.(gameId)
                    ? removeFromPlaylist?.(gameId)
                    : addToPlaylist?.(gameId,{gameName:g.name,gameImage:g.background_image || null})}
                  status={getGameStatus?.(g.id)}
                  onStatusChange={(gameId,next)=>setGameStatus?.(gameId,next,g.name,g.background_image || null)}
                  onLike={toggleLike}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Review Modal */}
      {showReviewModal && (
        <ReviewModal
          game={game}
          existingReview={userReview}
          userRating={userRating}
          onSubmit={handleReviewSubmit}
          onClose={() => setShowReviewModal(false)}
        />
      )}
    </div>
  );
}
