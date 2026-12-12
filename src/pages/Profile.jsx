import { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Gamepad2, Star, Heart, BookOpen, Clock, Settings,
  BarChart3, Share2, CheckCircle2, Copy, Check, Users
} from 'lucide-react';
import GameCard from '../components/GameCard';
import StarRating from '../components/StarRating';
import TopFiveShowcase from '../components/TopFiveShowcase';
import { calculateAge } from '../utils/age';
import './Profile.css';

function formatActivityTime(date) {
  if (!date || isNaN(date.getTime())) return 'Recently';
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return date.toLocaleDateString();
}

export default function Profile({
  user,
  reviews = {},
  getAllReviews,
  ratings = {},
  getAverageRating,
  likes = {},
  _playlist = {},
  getPlaylistItems,
  getStats,
  getGamesByStatus,
  topGames = {},
  setTopGame,
  removeTopGame,
  followingCount = 0,
  followersCount = 0
}) {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'overview';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [hoveredRating, setHoveredRating] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const allReviews = useMemo(() => (getAllReviews ? getAllReviews() : Object.values(reviews || {})), [reviews, getAllReviews]);
  const avgRating = useMemo(() => (getAverageRating ? getAverageRating() : '—'), [getAverageRating]);
  const stats = useMemo(() => (getStats ? getStats() : { played: 0, playing: 0, wantToPlay: 0 }), [getStats]);

  const ratingDistribution = useMemo(() => {
    const counts = { '0.5': 0, '1': 0, '1.5': 0, '2': 0, '2.5': 0, '3': 0, '3.5': 0, '4': 0, '4.5': 0, '5': 0 };
    const allVals = Object.values(ratings || {}).map(r => (r && typeof r.rating === 'number' ? r.rating : 0)).filter(v => v > 0);
    const total = allVals.length;

    allVals.forEach(val => {
      const step = String(Math.round(val * 2) / 2);
      if (counts[step] !== undefined) {
        counts[step]++;
      } else {
        counts['1']++;
      }
    });

    const maxCount = Math.max(...Object.values(counts), 1);

    const getStarString = (v) => {
      switch (v) {
        case '0.5': return '½★';
        case '1': return '★';
        case '1.5': return '★½';
        case '2': return '★★';
        case '2.5': return '★★½';
        case '3': return '★★★';
        case '3.5': return '★★★½';
        case '4': return '★★★★';
        case '4.5': return '★★★★½';
        case '5': return '★★★★★';
        default: return `${v}★`;
      }
    };

    const tiers = ['0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'].map(val => {
      const count = counts[val];
      const percentage = total ? Math.round((count / total) * 100) : 0;
      const heightPct = total && count > 0 ? Math.max((count / maxCount) * 100, 10) : 6;
      return {
        value: val,
        stars: getStarString(val),
        count,
        percentage,
        heightPct
      };
    });

    return { tiers, total };
  }, [ratings]);

  const playlistItems = useMemo(() => {
    const map = new Map();
    if (getPlaylistItems) {
      getPlaylistItems().forEach(item => {
        map.set(String(item.gameId), item);
      });
    }
    if (getGamesByStatus) {
      getGamesByStatus('want-to-play').forEach(item => {
        const idStr = String(item.gameId);
        if (idStr && !map.has(idStr)) {
          map.set(idStr, {
            gameId: idStr,
            gameName: item.gameName,
            gameImage: item.gameImage,
            addedAt: item.updatedAt
          });
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));
  }, [getPlaylistItems, getGamesByStatus]);

  const playingGames = useMemo(() => (getGamesByStatus ? getGamesByStatus('playing') : []), [getGamesByStatus]);
  const playedGames = useMemo(() => (getGamesByStatus ? getGamesByStatus('played') : []), [getGamesByStatus]);
  const likedGames = useMemo(() => Object.entries(likes).map(([id, data]) => ({ gameId: id, ...data })), [likes]);

  const libraryGames = useMemo(() => {
    const map = new Map();
    playedGames.forEach((g) => {
      const id = g.gameId || g.id;
      if (id && !map.has(String(id))) {
        map.set(String(id), { gameId: id, id, gameName: g.gameName, name: g.gameName, gameImage: g.gameImage, background_image: g.gameImage });
      }
    });
    playingGames.forEach((g) => {
      const id = g.gameId || g.id;
      if (id && !map.has(String(id))) {
        map.set(String(id), { gameId: id, id, gameName: g.gameName, name: g.gameName, gameImage: g.gameImage, background_image: g.gameImage });
      }
    });
    likedGames.forEach((g) => {
      const id = g.gameId || g.id;
      if (id && !map.has(String(id))) {
        map.set(String(id), { gameId: id, id, gameName: g.gameName, name: g.gameName, gameImage: g.gameImage, background_image: g.gameImage });
      }
    });
    playlistItems.forEach((g) => {
      const id = g.gameId || g.id;
      if (id && !map.has(String(id))) {
        map.set(String(id), { gameId: id, id, gameName: g.gameName, name: g.gameName, gameImage: g.gameImage, background_image: g.gameImage });
      }
    });
    allReviews.forEach((r) => {
      const id = r.gameId || r.id;
      if (id && !map.has(String(id))) {
        map.set(String(id), { gameId: id, id, gameName: r.gameName, name: r.gameName, gameImage: r.gameImage, background_image: r.gameImage, rating: r.rating });
      }
    });
    return Array.from(map.values());
  }, [playedGames, playingGames, likedGames, playlistItems, allReviews]);

  const recentActivities = useMemo(() => {
    const list = [];
    
    // Reviews
    Object.values(reviews || {}).forEach(r => {
      if (r && r.createdAt) {
        list.push({
          id: `rev-${r.id || r.gameId}-${r.createdAt}`,
          type: 'review',
          icon: Star,
          actionText: `Reviewed "${r.gameName}" ★ ${r.rating}`,
          detailText: r.text || '',
          gameId: r.gameId,
          gameName: r.gameName,
          gameImage: r.gameImage,
          timestamp: new Date(r.createdAt)
        });
      }
    });

    // Ratings
    Object.values(ratings || {}).forEach(r => {
      if (r && r.ratedAt) {
        if (!list.some(item => item.gameId === r.gameId && item.type === 'review' && Math.abs(item.timestamp - new Date(r.ratedAt)) < 5000)) {
          list.push({
            id: `rat-${r.gameId}-${r.ratedAt}`,
            type: 'rating',
            icon: Star,
            actionText: `Rated "${r.gameName}" ★ ${r.rating}`,
            detailText: '',
            gameId: r.gameId,
            gameName: r.gameName,
            gameImage: r.gameImage,
            timestamp: new Date(r.ratedAt)
          });
        }
      }
    });

    // Likes
    Object.values(likes || {}).forEach(l => {
      if (l && l.gameName) {
        list.push({
          id: `like-${l.gameId || l.gameName}`,
          type: 'like',
          icon: Heart,
          actionText: `Liked "${l.gameName}"`,
          detailText: '',
          gameId: l.gameId,
          gameName: l.gameName,
          gameImage: l.gameImage,
          timestamp: new Date(l.likedAt || Date.now())
        });
      }
    });

    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [reviews, ratings, likes]);

  const age = user ? (user.birthDate ? calculateAge(user.birthDate) : null) : null;

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (!user) {
    return (
      <div className="stitch-profile-page">
        <div className="container stitch-profile-empty">
          <Gamepad2 size={64} className="text-arcade-crimson mb-3" />
          <h3 className="font-pixel text-2xl text-pure-white">Sign In to View Your Archive</h3>
          <p className="font-mono text-xs text-slate-gray max-w-sm mt-2">
            Track your hours, write game critiques, compile your backlog, and view your personal rating histogram.
          </p>
          <Link to="/onboarding" className="btn btn--primary mt-4 font-pixel">
            Sign In / Create Account
          </Link>
        </div>
      </div>
    );
  }

  const TABS = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'activity', label: 'Activity Feed', icon: Clock },
    { id: 'reviews', label: `Reviews (${allReviews.length})`, icon: Star },
    { id: 'playlist', label: `Playlist (${playlistItems.length})`, icon: BookOpen },
    { id: 'liked', label: `Liked (${likedGames.length})`, icon: Heart },
    { id: 'playing', label: `Playing (${playingGames.length})`, icon: Gamepad2 },
    { id: 'played', label: `Completed (${playedGames.length})`, icon: CheckCircle2 },
  ];

  return (
    <div className="stitch-profile-page">
      {/* ============================================================
          PROFILE HEADER & USER ARCHIVAL STATUS
          ============================================================ */}
      <section className="stitch-profile-header-section">
        <div className="container">
          <div className="stitch-profile-header-inner">
            {/* User Info Cluster */}
            <div className="stitch-profile-info-cluster">
              <div className="stitch-profile-avatar-wrapper">
                <div className="stitch-profile-avatar">
                  {user.avatar || user.pfp || user.avatarUrl ? (
                    <img src={user.avatar || user.pfp || user.avatarUrl} alt={user.username} />
                  ) : (
                    <span className="font-pixel text-2xl text-pure-white">
                      {user.username?.[0]?.toUpperCase() || 'U'}
                    </span>
                  )}
                </div>
                <span className="stitch-profile-online-badge"></span>
              </div>

              <div className="stitch-profile-titles">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="stitch-profile-username font-pixel">
                    {user.username}
                  </h1>
                  {user.username && (
                    <button
                      type="button"
                      className="stitch-profile-uid-pill font-mono"
                      onClick={() => {
                        navigator.clipboard.writeText(user.username);
                        setCopiedUid(true);
                        setTimeout(() => setCopiedUid(false), 2000);
                      }}
                      title="Click to copy your username"
                    >
                      {copiedUid ? <Check size={12} className="text-status-played" /> : <Copy size={12} />}
                      <span>{copiedUid ? 'Copied!' : `@${user.username}`}</span>
                    </button>
                  )}
                </div>
                <div className="stitch-profile-tags font-mono">
                  <Link to="/friends" className="stitch-friends-stat-link">
                    <Users size={13} className="text-arcade-crimson" />
                    <span><b>{followersCount}</b> Followers</span>
                    <span>•</span>
                    <span><b>{followingCount}</b> Following</span>
                  </Link>
                  <div className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px] text-slate-gray">calendar_today</span>
                    <span>Joined {new Date(user.createdAt || Date.now()).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>
                  </div>
                  <div className="flex items-center gap-1 text-status-played font-semibold">
                    <span className="material-symbols-outlined text-[15px]">cloud_done</span>
                    <span>Firestore Synced</span>
                  </div>
                  {user.showMatureContent && (
                    <div className="flex items-center gap-1 text-arcade-crimson font-medium">
                      <span className="material-symbols-outlined text-[15px]">lock_open</span>
                      <span>18+ Unlocked</span>
                    </div>
                  )}
                  {age !== null && (
                    <span className="stitch-profile-age-badge font-mono">Age: {age}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Actions: Settings & Share */}
            <div className="stitch-profile-actions">
              <Link to="/settings" className="stitch-profile-action-btn font-pixel">
                <Settings size={16} />
                <span>Edit Profile & Settings</span>
              </Link>
              <button
                type="button"
                className="stitch-profile-icon-btn"
                onClick={handleShare}
                title="Share Archival Log"
              >
                <Share2 size={16} />
                {copiedLink && <span className="stitch-copied-tooltip font-mono">Copied!</span>}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          JOURNAL SUMMARY STATS & RATING HISTOGRAM
          ============================================================ */}
      <section className="stitch-summary-stats-section">
        <div className="container">
          <div className="stitch-summary-grid">
            {/* Numerical Key Metrics */}
            <div className="stitch-metrics-row">
              {/* Stat: Played */}
              <div className="stitch-metric-box">
                <div className="font-pixel text-3xl sm:text-4xl text-pure-white font-bold leading-none">
                  {stats.played || 0}
                </div>
                <div className="font-mono text-[11px] text-slate-gray uppercase tracking-wider mt-1.5 flex items-center justify-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-status-played">check_circle</span>
                  <span>Played</span>
                </div>
              </div>

              {/* Stat: Playing */}
              <div className="stitch-metric-box">
                <div className="font-pixel text-3xl sm:text-4xl text-status-playing font-bold leading-none">
                  {stats.playing || 0}
                </div>
                <div className="font-mono text-[11px] text-slate-gray uppercase tracking-wider mt-1.5 flex items-center justify-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-status-playing"></span>
                  <span>Playing</span>
                </div>
              </div>

              {/* Stat: Reviews */}
              <div className="stitch-metric-box">
                <div className="font-pixel text-3xl sm:text-4xl text-pure-white font-bold leading-none">
                  {allReviews.length}
                </div>
                <div className="font-mono text-[11px] text-slate-gray uppercase tracking-wider mt-1.5 flex items-center justify-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-slate-gray">rate_review</span>
                  <span>Reviews</span>
                </div>
              </div>

              {/* Stat: Liked */}
              <div className="stitch-metric-box">
                <div className="font-pixel text-3xl sm:text-4xl text-arcade-crimson font-bold leading-none">
                  {likedGames.length}
                </div>
                <div className="font-mono text-[11px] text-slate-gray uppercase tracking-wider mt-1.5 flex items-center justify-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-arcade-crimson">favorite</span>
                  <span>Liked</span>
                </div>
              </div>

              {/* Stat: Avg Rating */}
              <div className="stitch-metric-box">
                <div className="font-pixel text-3xl sm:text-4xl text-pure-white font-bold leading-none flex items-center justify-center">
                  <span>{avgRating}</span>
                  {avgRating !== '—' && <span className="font-mono text-xs text-slate-gray font-normal ml-0.5">/5</span>}
                </div>
                <div className="font-mono text-[11px] text-slate-gray uppercase tracking-wider mt-1.5 flex items-center justify-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-amber-rating">star</span>
                  <span>Avg Rating</span>
                </div>
              </div>
            </div>

            {/* Rating Distribution Histogram */}
            <div className="stitch-histogram-box">
              <div className="flex items-center justify-between mb-2">
                <span className="font-pixel text-xs text-pure-white uppercase font-bold tracking-wider">
                  Rating Spread ({ratingDistribution.total} Logs)
                </span>
                <div className="flex items-center gap-1 text-amber-rating font-mono text-xs font-semibold">
                  <span className="material-symbols-outlined text-[15px]" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                  <span>Weighted {avgRating}</span>
                </div>
              </div>

              {ratingDistribution.total === 0 ? (
                <div className="stitch-empty-histogram font-mono text-xs text-slate-gray py-4 text-center">
                  No ratings assigned yet. Rate games from ½★ to ★★★★★!
                </div>
              ) : (
                <div className="stitch-histogram-bars-wrapper">
                  {ratingDistribution.tiers.map((tier) => (
                    <div
                      key={tier.value}
                      className="stitch-histogram-col group relative"
                      onMouseEnter={() => setHoveredRating(tier)}
                      onMouseLeave={() => setHoveredRating(null)}
                    >
                      {hoveredRating?.value === tier.value && (
                        <div className="stitch-histogram-tooltip font-mono">
                          {tier.count} {tier.stars} ({tier.percentage}%)
                        </div>
                      )}
                      <div
                        className={`stitch-histogram-bar ${tier.count > 0 ? 'stitch-histogram-bar--filled' : ''}`}
                        style={{ height: `${tier.heightPct}%` }}
                      />
                      <span className="stitch-histogram-label font-mono text-[9px] text-slate-gray">
                        {tier.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          TABBED NAVIGATION & ARCHIVAL VIEWS
          ============================================================ */}
      <main className="container stitch-profile-main">
        {/* Tab Bar */}
        <div className="stitch-profile-tabs-bar">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`stitch-profile-tab font-pixel ${activeTab === tab.id ? 'stitch-profile-tab--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content Panels */}
        <div className="stitch-tab-content">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="stitch-overview-tab space-y-8">
              {/* Top 5 Favorite Games (Letterboxd Showcase) */}
              <TopFiveShowcase
                topGames={topGames}
                onSetTopGame={setTopGame}
                onRemoveTopGame={removeTopGame}
                libraryGames={libraryGames}
              />

              {/* Currently Playing Shelf */}
              {playingGames.length > 0 && (
                <section className="stitch-shelf-section">
                  <div className="stitch-shelf-header">
                    <div className="stitch-shelf-title-wrap">
                      <span className="stitch-shelf-indicator stitch-shelf-indicator--emerald"></span>
                      <h2 className="stitch-shelf-title font-pixel">Currently Playing</h2>
                    </div>
                  </div>
                  <div className="stitch-cards-grid">
                    {playingGames.map((item) => (
                      <GameCard
                        key={item.gameId}
                        game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                        status="playing"
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Recent Reviews Shelf */}
              {allReviews.length > 0 && (
                <section className="stitch-shelf-section">
                  <div className="stitch-shelf-header">
                    <div className="stitch-shelf-title-wrap">
                      <span className="stitch-shelf-indicator stitch-shelf-indicator--crimson"></span>
                      <h2 className="stitch-shelf-title font-pixel">Recent Reviews</h2>
                    </div>
                    <button
                      type="button"
                      className="font-pixel text-arcade-crimson text-xs font-bold hover:underline"
                      onClick={() => setActiveTab('reviews')}
                    >
                      View All Reviews →
                    </button>
                  </div>
                  <div className="stitch-user-reviews-list space-y-4">
                    {allReviews.slice(0, 3).map((rev) => (
                      <div key={rev.id || rev.gameId} className="stitch-journal-review-entry">
                        <div className="stitch-journal-review-header">
                          <Link to={`/game/${rev.gameId}`} className="font-pixel text-base text-pure-white font-bold hover:text-arcade-crimson">
                            {rev.gameName}
                          </Link>
                          <StarRating value={rev.rating} readOnly size="sm" />
                        </div>
                        {rev.text && (
                          <p className="font-body text-xs text-on-surface leading-relaxed mt-2">
                            "{rev.text}"
                          </p>
                        )}
                        <div className="font-mono text-[10px] text-slate-gray mt-2">
                          Logged on {new Date(rev.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Playlist Preview */}
              {playlistItems.length > 0 && (
                <section className="stitch-shelf-section">
                  <div className="stitch-shelf-header">
                    <div className="stitch-shelf-title-wrap">
                      <span className="stitch-shelf-indicator stitch-shelf-indicator--flame"></span>
                      <h2 className="stitch-shelf-title font-pixel">Backlog & Playlist</h2>
                    </div>
                    <button
                      type="button"
                      className="font-pixel text-arcade-crimson text-xs font-bold hover:underline"
                      onClick={() => setActiveTab('playlist')}
                    >
                      View Full Playlist →
                    </button>
                  </div>
                  <div className="stitch-cards-grid">
                    {playlistItems.slice(0, 4).map((item) => (
                      <GameCard
                        key={item.gameId}
                        game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                        isInPlaylist={true}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Fallback if user profile is brand new and has no top games */}
              {playingGames.length === 0 && allReviews.length === 0 && playlistItems.length === 0 && Object.keys(topGames || {}).length === 0 && (
                <div className="stitch-profile-starter-box">
                  <span className="material-symbols-outlined text-4xl text-arcade-crimson mb-2">sports_esports</span>
                  <h3 className="font-pixel text-xl font-bold text-pure-white">Your Gaming Journal is Ready</h3>
                  <p className="font-mono text-xs text-slate-gray max-w-sm mt-1">
                    Start cataloging games to populate your personal gaming library and rating histogram.
                  </p>
                  <Link to="/discover" className="btn btn--primary mt-4 font-pixel">
                    Explore Games to Log
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ACTIVITY FEED */}
          {activeTab === 'activity' && (
            <div className="stitch-activity-tab">
              {recentActivities.length === 0 ? (
                <div className="stitch-empty-tab-box">
                  <p className="font-mono text-xs text-slate-gray">No activity logged yet.</p>
                </div>
              ) : (
                <div className="stitch-activity-feed-list">
                  {recentActivities.map((act) => (
                    <Link
                      key={act.id}
                      to={act.gameId ? `/game/${act.gameId}` : '#'}
                      className="stitch-activity-msg"
                    >
                      <div className="stitch-activity-msg-thumb">
                        {act.gameImage ? (
                          <img src={act.gameImage} alt="" />
                        ) : (
                          <span className="stitch-activity-msg-placeholder">🎮</span>
                        )}
                      </div>
                      <div className="stitch-activity-msg-body">
                        <span className="stitch-activity-msg-action">
                          {act.type === 'review' && '📝 '}
                          {act.type === 'rating' && '⭐ '}
                          {act.type === 'like' && '❤️ '}
                          {act.actionText}
                        </span>
                        {act.detailText && (
                          <span className="stitch-activity-msg-detail">
                            "{act.detailText}"
                          </span>
                        )}
                      </div>
                      <span className="stitch-activity-msg-time">
                        {formatActivityTime(act.timestamp)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: REVIEWS */}
          {activeTab === 'reviews' && (
            <div className="stitch-reviews-tab space-y-4">
              {allReviews.length === 0 ? (
                <div className="stitch-empty-tab-box">
                  <span className="material-symbols-outlined text-3xl text-slate-gray mb-1">rate_review</span>
                  <p className="font-mono text-xs text-slate-gray">You haven't written any game reviews yet.</p>
                  <Link to="/discover" className="font-pixel text-arcade-crimson text-xs font-bold hover:underline mt-2">
                    Browse games to review →
                  </Link>
                </div>
              ) : (
                allReviews.map((rev) => (
                  <div key={rev.id || rev.gameId} className="stitch-journal-review-entry">
                    <div className="flex items-center justify-between border-b border-surface-border pb-2">
                      <Link to={`/game/${rev.gameId}`} className="font-pixel text-lg text-pure-white font-bold hover:text-arcade-crimson">
                        {rev.gameName}
                      </Link>
                      <div className="flex items-center gap-3">
                        <StarRating value={rev.rating} readOnly size="sm" />
                        <span className="font-mono text-slate-gray text-xs">
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    {rev.spoiler && (
                      <div className="stitch-spoiler-tag font-mono text-[10px] text-arcade-crimson mt-2">
                        ⚠️ Contains Story Spoilers
                      </div>
                    )}
                    {rev.text && (
                      <p className="font-body text-sm text-on-surface leading-relaxed my-3">
                        "{rev.text}"
                      </p>
                    )}
                    <div className="flex justify-end">
                      <Link to={`/game/${rev.gameId}`} className="font-pixel text-arcade-crimson text-xs font-bold hover:underline">
                        View Game Page →
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: PLAYLIST (WANT TO PLAY) */}
          {activeTab === 'playlist' && (
            <div className="stitch-playlist-tab">
              {playlistItems.length === 0 ? (
                <div className="stitch-empty-tab-box">
                  <span className="material-symbols-outlined text-3xl text-slate-gray mb-1">bookmark</span>
                  <p className="font-mono text-xs text-slate-gray">Your playlist backlog is currently empty.</p>
                  <Link to="/discover" className="font-pixel text-arcade-crimson text-xs font-bold hover:underline mt-2">
                    Add games to your playlist →
                  </Link>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {playlistItems.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      isInPlaylist={true}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: LIKED */}
          {activeTab === 'liked' && (
            <div className="stitch-liked-tab">
              {likedGames.length === 0 ? (
                <div className="stitch-empty-tab-box">
                  <span className="material-symbols-outlined text-3xl text-slate-gray mb-1">favorite_border</span>
                  <p className="font-mono text-xs text-slate-gray">No liked titles recorded.</p>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {likedGames.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      isLiked={true}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: PLAYING */}
          {activeTab === 'playing' && (
            <div className="stitch-playing-tab">
              {playingGames.length === 0 ? (
                <div className="stitch-empty-tab-box">
                  <span className="material-symbols-outlined text-3xl text-slate-gray mb-1">sports_esports</span>
                  <p className="font-mono text-xs text-slate-gray">No games currently active in your play queue.</p>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {playingGames.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      status="playing"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 7: PLAYED (COMPLETED) */}
          {activeTab === 'played' && (
            <div className="stitch-played-tab">
              {playedGames.length === 0 ? (
                <div className="stitch-empty-tab-box">
                  <span className="material-symbols-outlined text-3xl text-slate-gray mb-1">check_circle</span>
                  <p className="font-mono text-xs text-slate-gray">No games recorded as completed yet.</p>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {playedGames.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      status="played"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
