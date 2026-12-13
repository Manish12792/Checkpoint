import {PlayHistory} from '../components/PlayHistory';
import { GameLists } from '../components/GameLists';
import { completedGameRating, formatRating } from '../utils/rating.js';
import { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
  Gamepad2, Star,
  CheckCircle2, Share2, Copy, Check, ArrowLeft,
  UserPlus, UserCheck, ShieldCheck
} from 'lucide-react';
import { getArchivistProfileAndArchive } from '../api/friends';
import StarRating from '../components/StarRating';
import './UserProfile.css';

export default function UserProfile({
  currentUser,
  isFollowing,
  toggleFollow,
  isInPlaylist,
  addToPlaylist,
  onRequireAuth
}) {
  const { uid } = useParams();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [followingState, setFollowingState] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState({});

  useEffect(() => {
    let active=true;
    async function loadData() {
      setLoading(true);
      try {
        const data = await getArchivistProfileAndArchive(uid);
        if (active) setProfile(data);
      } catch (err) {
        if (active) setProfile(null);
        console.error("Failed to load user profile:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadData();
    return ()=>{active=false;};
  }, [uid]);

  useEffect(() => {
    if (profile && isFollowing) {
      setFollowingState(isFollowing(profile.uid));
    }
  }, [profile, isFollowing]);

  const handleFollowClick = async () => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (!profile) return;
    const nowFollowing = await toggleFollow(profile);
    setFollowingState(nowFollowing);
  };

  const handleCopyUid = () => {
    if (!profile?.username) return;
    navigator.clipboard.writeText(profile.username);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const toggleSpoiler = (id) => {
    setRevealedSpoilers(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const reviewsList = useMemo(() => {
    if (!profile?.reviews) return [];
    return Object.values(profile.reviews).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [profile]);

  const playlistList = useMemo(() => {
    if (!profile?.playlist) return [];
    return Object.values(profile.playlist).sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
  }, [profile]);

  const playingList = useMemo(() => {
    if (!profile?.statuses) return [];
    return Object.values(profile.statuses).filter(s => s.status === 'playing');
  }, [profile]);

  const playedList = useMemo(() => {
    if (!profile?.statuses) return [];
    return Object.values(profile.statuses).filter(s => s.status === 'played').map(game => ({
      ...game, rating: completedGameRating(game.gameId, profile.ratings, profile.reviews)
    }));
  }, [profile]);

  const topGamesList = useMemo(() => {
    if (!profile?.topGames) return [];
    return Object.values(profile.topGames).sort((a, b) => a.slot - b.slot);
  }, [profile]);

  if (loading) {
    return (
      <div className="stitch-user-profile-loading">
        <div className="stitch-loading-spinner"></div>
        <p className="font-pixel text-sm text-slate-gray mt-3">Loading Archivist Dossier...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="stitch-user-profile-error">
        <Gamepad2 size={48} className="text-arcade-crimson mb-2" />
        <h2 className="font-pixel text-xl text-pure-white">Archivist Not Found</h2>
        <p className="font-mono text-xs text-slate-gray mt-1">
          No gamer dossier exists for UID: <span className="text-arcade-crimson font-bold">{uid}</span>
        </p>
        <Link to="/friends" className="btn btn--primary font-pixel mt-4">
          ← Back to Friends Hub
        </Link>
      </div>
    );
  }

  const isOwnProfile = currentUser && currentUser.uid === profile.uid;

  return (
    <div className="stitch-user-profile-page">
      {/* Top Breadcrumb Navigation */}
      <div className="stitch-profile-breadcrumb-bar">
        <div className="container flex items-center justify-between">
          <button 
            type="button" 
            className="stitch-back-btn font-pixel"
            onClick={() => navigate('/friends')}
          >
            <ArrowLeft size={16} />
            <span>Friends & Community</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="stitch-icon-pill-btn font-mono"
              onClick={handleCopyUid}
              title="Copy Unique UID"
            >
              {copiedUid ? <Check size={14} className="text-status-played" /> : <Copy size={14} />}
              <span>{copiedUid ? 'Copied UID!' : `@${profile.username}`}</span>
            </button>

            <button
              type="button"
              className="stitch-icon-pill-btn"
              onClick={handleShare}
              title="Share profile link"
            >
              {copiedLink ? <Check size={14} className="text-status-played" /> : <Share2 size={14} />}
              <span>{copiedLink ? 'Copied Link!' : 'Share'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Profile Header Dossier */}
      <section className="stitch-friend-header">
        <div className="container">
          <div className="stitch-friend-header-inner">
            {/* Avatar & User Details */}
            <div className="stitch-friend-meta-cluster">
              <div className="stitch-friend-avatar-wrap">
                <div className="stitch-friend-avatar">
                  {profile.avatar || profile.pfp ? (
                    <img src={profile.avatar || profile.pfp} alt={profile.username} />
                  ) : (
                    <span className="font-pixel text-3xl text-pure-white">
                      {profile.username?.[0]?.toUpperCase() || 'U'}
                    </span>
                  )}
                </div>
                <span className="stitch-friend-status-dot"></span>
              </div>

              <div className="stitch-friend-info">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="stitch-friend-username font-pixel">
                    {profile.displayName || profile.username}
                  </h1>
                  {profile.badge && (
                    <span className="stitch-friend-badge font-retro-badge">
                      <ShieldCheck size={12} className="inline mr-1" />
                      {profile.badge}
                    </span>
                  )}
                </div>

                <div className="stitch-friend-subline font-mono text-xs">
                  <span className="text-arcade-crimson font-bold">@{profile.username}</span>
                  <span>•</span>
                  <span>Joined {new Date(profile.createdAt || Date.now()).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>
                  {profile.verified && (
                    <>
                      <span>•</span>
                      <span className="text-status-played flex items-center gap-1 font-semibold">
                        <CheckCircle2 size={12} /> Verified Gamer
                      </span>
                    </>
                  )}
                </div>

                {profile.bio && (
                  <p className="stitch-friend-bio font-mono text-xs text-slate-gray mt-2">
                    {profile.bio}
                  </p>
                )}
              </div>
            </div>

            {/* Action Buttons: Follow / Unfollow */}
            <div className="stitch-friend-action-cluster">
              {!isOwnProfile ? (
                <button
                  type="button"
                  className={`stitch-friend-follow-btn font-pixel ${followingState ? 'stitch-friend-follow-btn--following' : ''}`}
                  onClick={handleFollowClick}
                  id="friend-profile-follow-btn"
                >
                  {followingState ? (
                    <>
                      <UserCheck size={16} />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus size={16} />
                      <span>Follow Archivist</span>
                    </>
                  )}
                </button>
              ) : (
                <Link to="/profile" className="btn btn--secondary font-pixel">
                  View My Own Profile
                </Link>
              )}
            </div>
          </div>

          {/* Metrics Ribbon */}
          <div className="stitch-friend-metrics-bar">
            <div className="stitch-metric-item">
              <span className="stitch-metric-val font-pixel">{playedList.length}</span>
              <span className="stitch-metric-lbl font-mono">Completed</span>
            </div>
            <div className="stitch-metric-item">
              <span className="stitch-metric-val font-pixel text-status-playing">{playingList.length}</span>
              <span className="stitch-metric-lbl font-mono">Playing Now</span>
            </div>
            <div className="stitch-metric-item">
              <span className="stitch-metric-val font-pixel text-amber-rating">{reviewsList.length}</span>
              <span className="stitch-metric-lbl font-mono">Critiques</span>
            </div>
            <div className="stitch-metric-item">
              <span className="stitch-metric-val font-pixel">{playlistList.length}</span>
              <span className="stitch-metric-lbl font-mono">In Backlog</span>
            </div>
            <div className="stitch-metric-item">
              <span className="stitch-metric-val font-pixel">{profile.followersCount || 0}</span>
              <span className="stitch-metric-lbl font-mono">Followers</span>
            </div>
          </div>
        </div>
      </section>

      {/* Tabs Navigation */}
      <section className="stitch-friend-tabs-nav">
        <div className="container">
          <div className="stitch-tabs-scroll-wrap">
            <button
              type="button"
              className={`stitch-tab-btn font-pixel ${activeTab === 'overview' ? 'stitch-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('overview')}
            >
              Overview & Top 5
            </button>
            <button
              type="button"
              className={`stitch-tab-btn font-pixel ${activeTab === 'activity' ? 'stitch-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('activity')}
            >
              Recent Activity ({profile.activities?.length || 0})
            </button>
            <button
              type="button"
              className={`stitch-tab-btn font-pixel ${activeTab === 'reviews' ? 'stitch-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('reviews')}
            >
              Critiques & Reviews ({reviewsList.length})
            </button>
            <button
              type="button"
              className={`stitch-tab-btn font-pixel ${activeTab === 'playlist' ? 'stitch-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('playlist')}
            >
              Playlist & Backlog ({playlistList.length})
            </button>
            <button
              type="button"
              className={`stitch-tab-btn font-pixel ${activeTab === 'playing' ? 'stitch-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('playing')}
            >
              Currently Playing ({playingList.length})
            </button>
          </div>
        </div>
      </section>

      {/* Tab Content Canvas */}
      <main className="container stitch-friend-content-canvas">
        {/* TAB 1: OVERVIEW & TOP 5 */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Top 5 Showcase */}
            <div className="stitch-friend-section-box">
              <div className="stitch-section-heading">
                <div className="flex items-center gap-2">
                  <Star className="text-amber-rating" size={20} />
                  <h2 className="font-pixel text-lg font-bold text-pure-white">
                    {profile.username}&apos;s Favorite Hall of Fame
                  </h2>
                </div>
                <span className="font-retro-badge text-slate-gray">TOP 5 GAMES</span>
              </div>

              {topGamesList.length > 0 ? (
                <div className="stitch-friend-top5-grid">
                  {topGamesList.map((item, index) => (
                    <Link 
                      key={item.gameId || index}
                      to={`/game/${item.gameId}`}
                      className="stitch-friend-top5-card group"
                    >
                      <div className="stitch-top5-poster">
                        {item.gameImage ? (
                          <img src={item.gameImage} alt={item.gameName} />
                        ) : (
                          <div className="stitch-top5-fallback">🎮</div>
                        )}
                        <span className="stitch-top5-rank-badge font-retro-badge">
                          #{index + 1}
                        </span>
                        {item.rating && (
                          <span className="stitch-top5-rating-badge font-mono">
                            ★ {formatRating(item.rating)}
                          </span>
                        )}
                      </div>
                      <div className="stitch-top5-info">
                        <h4 className="font-pixel text-sm font-bold text-pure-white group-hover:text-arcade-crimson truncate">
                          {item.gameName}
                        </h4>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="stitch-empty-notice">
                  <p className="font-mono text-xs text-slate-gray">No top 5 showcased yet.</p>
                </div>
              )}
            </div>

            {/* Currently Playing Spotlight */}
            {playingList.length > 0 && (
              <div className="stitch-friend-section-box">
                <div className="stitch-section-heading">
                  <div className="flex items-center gap-2">
                    <Gamepad2 className="text-status-playing" size={20} />
                    <h2 className="font-pixel text-lg font-bold text-pure-white">
                      Active Sessions & Playing
                    </h2>
                  </div>
                  <span className="font-retro-badge text-status-playing bg-status-playing/10 px-2 py-0.5 rounded">
                    LIVE
                  </span>
                </div>

                <div className="stitch-playing-cards-grid">
                  {playingList.map((g) => (
                    <div key={g.gameId} className="stitch-playing-card">
                      <div className="stitch-playing-thumb">
                        {g.gameImage ? (
                          <img src={g.gameImage} alt={g.gameName} />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">🎮</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/game/${g.gameId}`} className="font-pixel font-bold text-pure-white hover:text-arcade-crimson truncate block">
                          {g.gameName}
                        </Link>
                        <span className="font-mono text-[11px] text-slate-gray">
                          Logged as Playing
                        </span>
                      </div>
                      <Link to={`/game/${g.gameId}`} className="stitch-card-link-btn font-pixel">
                        View Game →
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Reviews Preview */}
            {reviewsList.length > 0 && (
              <div className="stitch-friend-section-box">
                <div className="stitch-section-heading">
                  <div className="flex items-center gap-2">
                    <Star className="text-arcade-crimson" size={20} />
                    <h2 className="font-pixel text-lg font-bold text-pure-white">
                      Latest Critiques & Logged Reviews
                    </h2>
                  </div>
                  <button 
                    type="button" 
                    className="stitch-see-all-btn font-pixel"
                    onClick={() => setActiveTab('reviews')}
                  >
                    View All ({reviewsList.length}) →
                  </button>
                </div>

                <div className="space-y-4">
                  {reviewsList.slice(0, 3).map((r) => (
                    <div key={r.id || r.gameId} className="stitch-friend-review-card">
                      <div className="stitch-friend-review-poster">
                        {r.gameImage ? (
                          <img src={r.gameImage} alt={r.gameName} />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">🎮</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                          <Link to={`/game/${r.gameId}`} className="font-pixel font-bold text-pure-white hover:text-arcade-crimson">
                            {r.gameName}
                          </Link>
                          <StarRating value={r.rating || 0} size="sm" readOnly />
                        </div>
                        <p className="font-mono text-xs text-slate-gray line-clamp-2 mt-1">
                          {r.text}
                        </p>
                        <div className="font-mono text-[10px] text-slate-gray mt-2">
                          Logged on {new Date(r.createdAt || Date.now()).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FULL RECENT ACTIVITY */}
        {activeTab === 'activity' && (
          <div className="stitch-friend-section-box">
            <div className="stitch-section-heading">
              <h2 className="font-pixel text-lg font-bold text-pure-white">
                Archival Activity Timeline
              </h2>
              <span className="font-mono text-xs text-slate-gray">CHRONOLOGICAL FEED</span>
            </div>

            {profile.activities && profile.activities.length > 0 ? (
              <div className="stitch-timeline">
                {profile.activities.map((act) => (
                  <div key={act.id} className="stitch-timeline-item">
                    <div className="stitch-timeline-dot"></div>
                    <div className="stitch-timeline-card">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`stitch-activity-badge font-retro-badge ${
                            act.type === 'review' ? 'stitch-activity-badge--review' :
                            act.type === 'status' ? 'stitch-activity-badge--status' :
                            'stitch-activity-badge--playlist'
                          }`}>
                            {act.title}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-gray">
                          {new Date(act.timestamp).toLocaleDateString()}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        {act.gameImage && (
                          <div className="w-12 h-12 rounded overflow-hidden flex-shrink-0 bg-surface-card">
                            <img src={act.gameImage} alt={act.gameName} className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <Link to={`/game/${act.gameId}`} className="font-pixel text-sm font-bold text-pure-white hover:text-arcade-crimson block truncate">
                            {act.gameName}
                          </Link>
                          {act.text && (
                            <p className="font-mono text-xs text-slate-gray mt-1 line-clamp-2">
                              &ldquo;{act.text}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="stitch-empty-notice">
                <p className="font-mono text-xs text-slate-gray">No activity logged yet.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REVIEWS */}
        {activeTab === 'reviews' && (
          <div className="stitch-friend-section-box">
            <div className="stitch-section-heading">
              <h2 className="font-pixel text-lg font-bold text-pure-white">
                Game Critiques & Reviews ({reviewsList.length})
              </h2>
            </div>

            {reviewsList.length > 0 ? (
              <div className="space-y-4">
                {reviewsList.map((r) => (
                  <div key={r.id || r.gameId} className="stitch-critique-full-card">
                    <div className="stitch-critique-poster">
                      {r.gameImage ? (
                        <img src={r.gameImage} alt={r.gameName} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">🎮</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                        <Link to={`/game/${r.gameId}`} className="font-pixel text-base font-bold text-pure-white hover:text-arcade-crimson">
                          {r.gameName}
                        </Link>
                        <div className="flex items-center gap-2">
                          <StarRating value={r.rating || 0} size="sm" readOnly />
                          <span className="font-mono text-amber-rating font-bold text-xs">{formatRating(r.rating)}★</span>
                        </div>
                      </div>

                      {r.containsSpoilers && !revealedSpoilers[r.id || r.gameId] ? (
                        <div 
                          className="stitch-spoiler-banner cursor-pointer"
                          onClick={() => toggleSpoiler(r.id || r.gameId)}
                        >
                          <span className="material-symbols-outlined text-[16px]">visibility_off</span>
                          <span>Review contains spoilers. Click to reveal critique.</span>
                        </div>
                      ) : (
                        <p className="font-mono text-xs text-pure-white/90 leading-relaxed whitespace-pre-wrap">
                          {r.text}
                        </p>
                      )}

                      <div className="flex items-center justify-between font-mono text-[10px] text-slate-gray mt-4 pt-3 border-t border-surface-border">
                        <span>Logged on {new Date(r.createdAt || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                        <Link to={`/game/${r.gameId}`} className="text-arcade-crimson hover:underline font-pixel">
                          View Game Dossier →
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="stitch-empty-notice">
                <p className="font-mono text-xs text-slate-gray">No reviews written yet.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PLAYLIST */}
        {activeTab === 'playlist' && (
          <div className="stitch-friend-section-box">
            <div className="stitch-section-heading">
              <h2 className="font-pixel text-lg font-bold text-pure-white">
                Playlist & Queued Backlog ({playlistList.length})
              </h2>
            </div>

            {playlistList.length > 0 ? (
              <div className="stitch-playlist-grid">
                {playlistList.map((item) => {
                  const inMyPlaylist = isInPlaylist ? isInPlaylist(item.gameId) : false;

                  return (
                    <div key={item.gameId} className="stitch-playlist-item-card">
                      <div className="stitch-playlist-thumb">
                        {item.gameImage ? (
                          <img src={item.gameImage} alt={item.gameName} />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">🎮</div>
                        )}
                      </div>
                      <div className="stitch-playlist-caption">
                        <Link to={`/game/${item.gameId}`} className="font-pixel font-bold text-pure-white text-sm hover:text-arcade-crimson block truncate">
                          {item.gameName}
                        </Link>
                        <div className="font-mono text-[10px] text-slate-gray mt-1">
                          Added {new Date(item.addedAt || Date.now()).toLocaleDateString()}
                        </div>
                        <button
                          type="button"
                          className={`stitch-playlist-sync-btn font-pixel mt-3 ${inMyPlaylist ? 'stitch-playlist-sync-btn--active' : ''}`}
                          onClick={() => {
                            if (inMyPlaylist) return;
                            if (onRequireAuth && !onRequireAuth()) return;
                            if (addToPlaylist) {
                              addToPlaylist(item.gameId, {
                                gameName: item.gameName,
                                gameImage: item.gameImage
                              });
                            }
                          }}
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {inMyPlaylist ? 'check' : 'bookmark_add'}
                          </span>
                          <span>{inMyPlaylist ? 'In Your Playlist' : 'Add to My Playlist'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="stitch-empty-notice">
                <p className="font-mono text-xs text-slate-gray">No games in playlist yet.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: PLAYING / COMPLETED */}
        {activeTab === 'playing' && (
          <div className="space-y-6">
            <div className="stitch-friend-section-box">
              <div className="stitch-section-heading">
                <h2 className="font-pixel text-lg font-bold text-status-playing">
                  Currently In Progress ({playingList.length})
                </h2>
              </div>
              {playingList.length > 0 ? (
                <div className="stitch-playing-cards-grid">
                  {playingList.map((g) => (
                    <div key={g.gameId} className="stitch-playing-card">
                      <div className="stitch-playing-thumb">
                        {g.gameImage ? <img src={g.gameImage} alt={g.gameName} /> : <div>🎮</div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/game/${g.gameId}`} className="font-pixel font-bold text-pure-white hover:text-arcade-crimson truncate block">
                          {g.gameName}
                        </Link>
                        <span className="font-mono text-[10px] text-status-playing font-bold">STATUS: PLAYING</span>
                      </div>
                      <Link to={`/game/${g.gameId}`} className="stitch-card-link-btn font-pixel">
                        View →
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-mono text-xs text-slate-gray">No games currently active.</p>
              )}
            </div>

            <div className="stitch-friend-section-box">
              <div className="stitch-section-heading">
                <h2 className="font-pixel text-lg font-bold text-status-played">
                  Completed Games ({playedList.length})
                </h2>
              </div>
              {playedList.length > 0 ? (
                <div className="stitch-playing-cards-grid">
                  {playedList.map((g) => (
                    <div key={g.gameId} className="stitch-playing-card">
                      <div className="stitch-playing-thumb">
                        {g.gameImage ? <img src={g.gameImage} alt={g.gameName} /> : <div>🎮</div>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/game/${g.gameId}`} className="font-pixel font-bold text-pure-white hover:text-arcade-crimson truncate block">
                          {g.gameName}
                        </Link>
                        {g.rating !== null && <div className="flex items-center gap-1 text-amber-rating" aria-label={`${profile.username}'s rating: ${g.rating} out of 5`}>
                          <Star size={13} fill="currentColor" aria-hidden="true"/> {formatRating(g.rating)} / 5
                        </div>}
                        <span className="font-mono text-[10px] text-status-played font-bold">COMPLETED</span>
                      </div>
                      <Link to={`/game/${g.gameId}`} className="stitch-card-link-btn font-pixel">
                        View →
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-mono text-xs text-slate-gray">No games completed yet.</p>
              )}
            </div>
          </div>
        )}
        {currentUser?.uid && profile?.uid && <PlayHistory key={'history/'+ profile.uid} uid={profile.uid} />}
        {currentUser?.uid && profile?.uid && <GameLists key={'lists/'+ profile.uid} uid={profile.uid} />}
      </main>
    </div>
  );
}
