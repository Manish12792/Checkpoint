import { ProfileHeader, ProfileTabs } from '../components/ProfileHeader';
import {PlayHistory} from '../components/PlayHistory';
import { GameLists } from '../components/GameLists';
import { completedGameRating, formatRating } from '../utils/rating.js';
import { useState, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, ImageOff, Star, StarHalf, Heart, TriangleAlert, BookOpen } from 'lucide-react';
import GameImage from '../components/GameImage';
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
  const [searchParams, setSearchParams] = useSearchParams();
  const profileMain = useRef(null);
  const [hoveredRating, setHoveredRating] = useState(null);

  const allReviews = useMemo(() => (getAllReviews ? getAllReviews() : Object.values(reviews || {})), [reviews, getAllReviews]);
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

    const tiers = ['0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'].map(val => {
      const count = counts[val];
      const percentage = total ? Math.round((count / total) * 100) : 0;
      const heightPct = total && count > 0 ? Math.max((count / maxCount) * 100, 10) : 6;
      return {
        value: val,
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
          icon: BookOpen,
          label: 'Reviewed',
          score: r.rating,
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
            label: 'Rated',
            score: r.rating,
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
          label: 'Liked',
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

  if (!user) {
    return (
      <div className="stitch-profile-page">
        <div className="container stitch-profile-empty">
          <h3 className="text-2xl text-pure-white">{searchParams.get('tab') === 'reviews' ? 'Your Reviews' : searchParams.get('tab') === 'playlist' ? 'Your Playlist' : 'Your Profile'}</h3>
          <p className="text-xs text-slate-gray max-w-sm mt-2">
            Sign in to track games, save your playlist, and write reviews.
          </p>
          <Link to="/onboarding" className="btn btn--primary mt-4">
            Sign In / Create Account
          </Link>
        </div>
      </div>
    );
  }

  const TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'activity', label: 'Activity' },
    { id: 'reviews', label: 'Reviews' },
    { id: 'playlist', label: 'Playlist' },
    { id: 'liked', label: 'Liked' },
    { id: 'playing', label: 'Playing' },
    { id: 'played', label: 'Completed' },
  ];
  const activeTab = TABS.find(tab => tab.id === searchParams.get('tab'))?.id ?? 'overview';

  const pageTitle = activeTab === 'playlist' ? 'My Playlist' : activeTab === 'reviews' ? 'My Reviews' : '';
  function setActiveTab(tab) {
    if (tab === activeTab) return;
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next);
  }

  return (
    <div className="stitch-profile-page">
      {pageTitle ? (
        <header className="container journal-header">
          <h1>{pageTitle}</h1>
          <Link to="/profile">View profile</Link>
        </header>
      ) : (
        <ProfileHeader
          profile={user}
          age={age}
          stats={[
            { label: 'Played', count: stats.played || 0, to: '/profile?tab=played' },
            { label: 'Playing', count: stats.playing || 0, to: '/profile?tab=playing' },
            { label: 'Reviews', count: allReviews.length, to: '/profile?tab=reviews' },
            { label: 'Liked', count: likedGames.length, to: '/profile?tab=liked' },
            { label: 'Following', count: followingCount, to: '/friends?tab=following' },
            { label: 'Followers', count: followersCount, to: '/friends?tab=followers' },
          ]}
        >
          <Link to="/settings" className="profile-action">Edit Profile</Link>
        </ProfileHeader>
      )}

      <main ref={profileMain} className="container stitch-profile-main" tabIndex={-1}>
        <ProfileTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />

        <div className="stitch-tab-content">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="stitch-overview-tab">
              <div className="profile-highlights">
                <TopFiveShowcase
                  user={user}
                  topGames={topGames}
                  onSetTopGame={setTopGame}
                  onRemoveTopGame={removeTopGame}
                  libraryGames={libraryGames}
                />
                <aside className="profile-sidebar">
                  <div className="stitch-histogram-box">
                    <div className="profile-sidebar-heading">
                      <h2 className="stitch-shelf-title">Rating spread</h2>
                      <span>{ratingDistribution.total} {ratingDistribution.total === 1 ? 'rating' : 'ratings'}</span>
                    </div>

                    {ratingDistribution.total === 0 ? (
                      <div className="stitch-empty-histogram text-xs text-slate-gray py-4 text-center">
                        Rate a game to see your rating distribution.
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
                              <div className="stitch-histogram-tooltip">
                                {tier.count} at
                                <span className="rating-spread-stars" role="img" aria-label={`${tier.value} stars`}>
                                  {Array.from({ length: Math.floor(tier.value) }, (_, index) => (
                                    <Star key={index} size={13} fill="currentColor" />
                                  ))}
                                  {tier.value % 1 !== 0 && <StarHalf size={13} fill="currentColor" />}
                                </span>
                                ({tier.percentage}%)
                              </div>
                            )}
                            <div
                              className={`stitch-histogram-bar ${tier.count > 0 ? 'stitch-histogram-bar--filled' : ''}`}
                              style={{ height: `${tier.heightPct}%` }}
                            />
                            <span className="stitch-histogram-label text-[9px] text-slate-gray">
                              {formatRating(tier.value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <section className="activity-preview">
                    <div className="profile-sidebar-heading">
                      <h2 className="stitch-shelf-title">Recent activity</h2>
                      {recentActivities.length > 0 && (
                        <button type="button" onClick={() => {
                          setActiveTab('activity');
                          profileMain.current.focus({ preventScroll: true });
                          profileMain.current.scrollIntoView({ block: 'start' });
                        }}>
                          Show more <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {recentActivities.length === 0 && <p>Your reviews, ratings and likes will appear here.</p>}
                    {recentActivities.slice(0, 4).map(activity => (
                      <Link key={activity.id} to={activity.gameId ? '/game/' + activity.gameId : '?tab=activity'}
                        className="activity-preview-row">
                        <GameImage src={activity.gameImage} thumbnail sizes="32px" className="activity-preview-cover" />
                        <span className="activity-preview-info">
                          <strong className="truncate">{activity.gameName}</strong>
                          <span>
                            <activity.icon size={12} aria-hidden="true" />
                            {activity.label}
                            {activity.score > 0 && <b>{formatRating(activity.score)}/5</b>}
                          </span>
                        </span>
                        <span>{formatActivityTime(activity.timestamp)}</span>
                      </Link>
                    ))}
                  </section>
                </aside>
                {/* Currently Playing Shelf */}
                {playingGames.length > 0 && (
                  <section className="stitch-shelf-section">
                    <div className="stitch-shelf-header">
                      <div className="stitch-shelf-title-wrap">
                        <h2 className="stitch-shelf-title">Currently Playing</h2>
                      </div>
                    </div>
                    <div className="stitch-cards-grid">
                      {playingGames.map((item) => (
                        <GameCard
                          key={item.gameId}
                          game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                          rating={completedGameRating(item.gameId, ratings, reviews)}
                          status="playing"
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>

              {/* Recent Reviews Shelf */}
              {allReviews.length > 0 && (
                <section className="stitch-shelf-section">
                  <div className="stitch-shelf-header">
                    <div className="stitch-shelf-title-wrap">
                      <h2 className="stitch-shelf-title">Recent Reviews</h2>
                    </div>
                    <button
                      type="button"
                      className="text-accent text-xs font-bold hover:underline"
                      onClick={() => setActiveTab('reviews')}
                    >
                      View All Reviews
                    </button>
                  </div>
                  <div className="stitch-user-reviews-list space-y-4">
                    {allReviews.slice(0, 3).map((rev) => (
                      <div key={rev.id || rev.gameId} className="stitch-journal-review-entry">
                        <GameImage src={rev.gameImage} alt="" loading="lazy" thumbnail sizes="80px" className="journal-review-cover" />
                        <div className="journal-review-content">
                          <div className="stitch-journal-review-header">
                            <Link to={`/game/${rev.gameId}`} className="text-base text-pure-white font-bold hover:text-accent">
                              {rev.gameName}
                            </Link>
                            <StarRating value={rev.rating} readOnly size="sm" />
                          </div>
                          {rev.text && (
                            <p className="text-xs text-on-surface leading-relaxed mt-2">
                              "{rev.text}"
                            </p>
                          )}
                          <div className="text-[10px] text-slate-gray mt-2">
                            Logged on {new Date(rev.createdAt).toLocaleDateString()}
                          </div>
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
                      <h2 className="stitch-shelf-title">Backlog & Playlist</h2>
                    </div>
                    <button
                      type="button"
                      className="text-accent text-xs font-bold hover:underline"
                      onClick={() => setActiveTab('playlist')}
                    >
                      View Full Playlist
                    </button>
                  </div>
                  <div className="stitch-cards-grid">
                    {playlistItems.slice(0, 4).map((item) => (
                      <GameCard
                        key={item.gameId}
                        game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                        rating={completedGameRating(item.gameId, ratings, reviews)}
                        isInPlaylist={true}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Fallback if user profile is brand new and has no top games */}
              {playingGames.length === 0 && allReviews.length === 0 && playlistItems.length === 0 && Object.keys(topGames || {}).length === 0 && (
                <div className="stitch-profile-starter-box">
                  <h3 className="text-xl font-bold text-pure-white">Your Gaming Journal is Ready</h3>
                  <p className="text-xs text-slate-gray max-w-sm mt-1">
                    Start cataloging games to populate your personal gaming library and rating histogram.
                  </p>
                  <Link to="/discover" className="btn btn--primary mt-4">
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
                  <p className="text-xs text-slate-gray">No activity logged yet.</p>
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
                          <span className="stitch-activity-msg-placeholder"><ImageOff size={19} aria-hidden="true" /></span>
                        )}
                      </div>
                      <div className="stitch-activity-msg-body">
                        <span className="stitch-activity-msg-action">
                          <act.icon className="profile-inline-icon" size={15} aria-hidden="true" />
                          {act.label} "{act.gameName}"
                          {act.score > 0 && ` · ${formatRating(act.score)}/5`}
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
                  <p className="text-xs text-slate-gray">You haven't written any game reviews yet.</p>
                  <Link to="/discover" className="text-accent text-xs font-bold hover:underline mt-2">
                    Browse games to review
                  </Link>
                </div>
              ) : (
                allReviews.map((rev) => (
                  <div key={rev.id || rev.gameId} className="stitch-journal-review-entry">
                    <GameImage src={rev.gameImage} alt="" loading="lazy" thumbnail sizes="80px" className="journal-review-cover" />
                    <div className="journal-review-content">
                      <div className="flex items-center justify-between border-b border-surface-border pb-2">
                        <Link to={`/game/${rev.gameId}`} className="text-lg text-pure-white font-bold hover:text-accent">
                          {rev.gameName}
                        </Link>
                        <div className="flex items-center gap-3">
                          <StarRating value={rev.rating} readOnly size="sm" />
                          <span className="text-slate-gray text-xs">
                            {new Date(rev.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      {rev.spoiler && (
                        <div className="stitch-spoiler-tag text-[10px] text-accent mt-2">
                          <TriangleAlert className="profile-inline-icon" size={15} aria-hidden="true" /> Contains Story Spoilers
                        </div>
                      )}
                      {rev.text && (
                        <p className="text-sm text-on-surface leading-relaxed my-3">
                          "{rev.text}"
                        </p>
                      )}
                      <div className="flex justify-end">
                        <Link to={`/game/${rev.gameId}`} className="text-accent text-xs font-bold hover:underline">
                          View Game Page
                        </Link>
                      </div>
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
                  <p className="text-xs text-slate-gray">Your playlist backlog is currently empty.</p>
                  <Link to="/discover" className="text-accent text-xs font-bold hover:underline mt-2">
                    Add games to your playlist
                  </Link>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {playlistItems.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      rating={completedGameRating(item.gameId, ratings, reviews)}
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
                  <p className="text-xs text-slate-gray">No liked titles recorded.</p>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {likedGames.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      rating={completedGameRating(item.gameId, ratings, reviews)}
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
                  <p className="text-xs text-slate-gray">No games currently active in your play queue.</p>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {playingGames.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      rating={completedGameRating(item.gameId, ratings, reviews)}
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
                  <p className="text-xs text-slate-gray">No games recorded as completed yet.</p>
                </div>
              ) : (
                <div className="stitch-cards-grid">
                  {playedGames.map((item) => (
                    <GameCard
                      key={item.gameId}
                      game={{ id: item.gameId, name: item.gameName, background_image: item.gameImage }}
                      rating={completedGameRating(item.gameId, ratings, reviews)}
                      status="played"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {user?.uid && <PlayHistory key={'history/'+ user.uid} uid={user.uid} />}
        {user?.uid && <GameLists key={'lists/'+ user.uid} uid={user.uid} />}
      </main>
    </div>
  );
}
