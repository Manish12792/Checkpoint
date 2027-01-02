import ReviewText from '../components/ReviewText';
import ReviewActions from '../components/ReviewActions';
import GamePoster from '../components/GamePoster';
import { ProfileHeader, ProfileTabs } from '../components/ProfileHeader';
import {PlayHistory} from '../components/PlayHistory';
import { GameLists } from '../components/GameLists';
import { completedGameRating, formatRating } from '../utils/rating.js';
import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { BookmarkPlus,
  Star,
  Bookmark, ArrowLeft, UserPlus, UserCheck
} from 'lucide-react';
import { watchProfile } from '../api/friends';
import StarRating from '../components/StarRating';
import './UserProfile.css';

function ProfileScore({game,profile}) {
  const rating=completedGameRating(game.gameId,profile.ratings,profile.reviews);
  if (!rating) return null;
  return <span className="profile-game-score" aria-label={profile.username+"'s rating: "+rating+" out of 5"}>
    <Star size={13} fill="currentColor" aria-hidden="true"/> {formatRating(rating)}
  </span>;
}

export default function UserProfile({
  currentUser,
  isFollowing,
  toggleFollow,
  isInPlaylist,
  addToPlaylist,
  onRequireAuth
}) {
  const { uid } = useParams();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [followingState, setFollowingState] = useState(false);

  useEffect(() => {
    setLoading(true);
    return watchProfile(uid, data => {
      setProfile(data);
      setLoading(false);
    });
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
    return Object.values(profile.topGames).sort((a, b) => a.slot - b.slot).map(game => ({
      ...game, rating: completedGameRating(game.gameId, profile.ratings, profile.reviews)
    }));
  }, [profile]);

  if (loading) {
    return (
      <div className="stitch-user-profile-loading">
        <div className="stitch-loading-spinner"></div>
        <p className="text-sm text-slate-gray mt-3">Loading profile...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="stitch-user-profile-error">
        <h2 className="text-xl text-pure-white">Archivist Not Found</h2>
        <p className="text-xs text-slate-gray mt-1">
          No gamer dossier exists for UID: <span className="text-accent font-bold">{uid}</span>
        </p>
        <Link to="/friends" className="btn btn--primary mt-4">
           Back to Friends Hub
        </Link>
      </div>
    );
  }

  const isOwnProfile = currentUser && currentUser.uid === profile.uid;

  return (
    <div className="stitch-user-profile-page">
      <div className="container profile-back">
        <Link to="/friends"><ArrowLeft size={15} /> Friends & Community</Link>
      </div>
      <ProfileHeader
        profile={profile}
        liveAvatar
        stats={[
          { label: 'Played', count: playedList.length },
          { label: 'Playing', count: playingList.length },
          { label: 'Reviews', count: reviewsList.length },
          { label: 'Playlist', count: playlistList.length },
          { label: 'Following', count: profile.followingCount || 0 },
          { label: 'Followers', count: profile.followersCount || 0 },
        ]}
      >
        {isOwnProfile ? (
          <Link to="/profile" className="profile-action">My Profile</Link>
        ) : (
          <button
            type="button"
            className={followingState ? 'profile-action' : 'profile-action profile-follow'}
            onClick={handleFollowClick}
            id="friend-profile-follow-btn"
          >
            {followingState ? <><UserCheck size={15} /> Following</> : <><UserPlus size={15} /> Follow</>}
          </button>
        )}
      </ProfileHeader>
      <div className="container profile-public-tabs">
        <ProfileTabs
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'activity', label: 'Activity' },
            { id: 'reviews', label: 'Reviews' },
            { id: 'playlist', label: 'Playlist' },
            { id: 'playing', label: 'Games' },
          ]}
          activeTab={activeTab}
          onChange={setActiveTab}
        />
      </div>

      <main className="container stitch-friend-content-canvas">
        {/* TAB 1: OVERVIEW & TOP 5 */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Top 5 Showcase */}
            <div className="stitch-friend-section-box">
              <div className="stitch-section-heading">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-pure-white">
                    Top Five Games
                  </h2>
                </div>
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
                        <GamePoster game={item} alt={item.gameName} />
                        <span className="stitch-top5-rank-badge">
                          #{index + 1}
                        </span>
                        {item.rating && (
                          <span className="stitch-top5-rating-badge">
                            <Star size={13} className="text-amber-rating" fill="currentColor" /> {formatRating(item.rating)}
                          </span>
                        )}
                      </div>
                      <div className="stitch-top5-info">
                        <h4 className="text-sm font-bold text-pure-white group-hover:text-accent truncate">
                          {item.gameName}
                        </h4>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="stitch-empty-notice">
                  <p className="text-xs text-slate-gray">No top 5 showcased yet.</p>
                </div>
              )}
            </div>

            {/* Currently Playing Spotlight */}
            {playingList.length > 0 && (
              <div className="stitch-friend-section-box">
                <div className="stitch-section-heading">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-pure-white">
                      Currently Playing
                    </h2>
                  </div>
                </div>
                <div className="stitch-playing-cards-grid">
                  {playingList.map((g) => (
                    <div key={g.gameId} className="stitch-playing-card">
                      <div className="stitch-playing-thumb">
                        <GamePoster game={g} alt={g.gameName} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/game/${g.gameId}`} className="font-bold text-pure-white hover:text-accent truncate block">
                          {g.gameName}
                        </Link>
                        <span className="text-[11px] text-slate-gray">
                          <ProfileScore game={g} profile={profile}/> Session in progress
                        </span>
                      </div>
                      <Link to={`/game/${g.gameId}`} className="stitch-card-link-btn">
                        View Game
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
                    <h2 className="text-lg font-bold text-pure-white">
                      Recent Reviews
                    </h2>
                  </div>
                  <button
                    type="button"
                    className="stitch-see-all-btn"
                    onClick={() => setActiveTab('reviews')}
                  >
                    View All ({reviewsList.length})
                  </button>
                </div>
                <div className="space-y-4">
                  {reviewsList.slice(0, 3).map((r) => (
                    <div key={r.id || r.gameId} className="stitch-friend-review-card">
                      <div className="stitch-friend-review-poster">
                        <GamePoster game={r} alt={r.gameName} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                          <Link to={`/game/${r.gameId}`} className="font-bold text-pure-white hover:text-accent">
                            {r.gameName}
                          </Link>
                          {r.rating > 0 && <StarRating value={Number(r.rating)} size="sm" readOnly />}
                        </div>
                        <ReviewText review={r} className="text-xs text-slate-gray line-clamp-2"/>
                        <div className="text-[10px] text-slate-gray mt-2">
                          Logged on {new Date(r.createdAt || Date.now()).toLocaleDateString()}
                        </div>
                        <ReviewActions review={r} owner={profile.uid} viewer={currentUser} onRequireAuth={onRequireAuth}/>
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
              <h2>Activity</h2>
            </div>

            {profile.activities && profile.activities.length > 0 ? (
              <div className="stitch-timeline">
                {profile.activities.map((act) => (
                  <div key={act.id} className="stitch-timeline-item">
                    <div className="stitch-timeline-dot"></div>
                    <div className="stitch-timeline-card">
                      <GamePoster game={act} sizes="36px" alt="" className="timeline-cover" />
                      <div className="timeline-content">
                        <div className="timeline-meta">
                          <span className={`stitch-activity-badge stitch-activity-badge--${act.type}`}>
                            {act.title}
                          </span>
                          <span>{new Date(act.timestamp).toLocaleDateString()}</span>
                        </div>
                        <Link to={`/game/${act.gameId}`} className="text-sm font-bold text-pure-white hover:text-accent">
                          {act.gameName}
                        </Link>
                        <ReviewText review={act} className="text-xs text-slate-gray line-clamp-2"/>
                        {act.type==='review' && <ReviewActions review={act} owner={profile.uid} viewer={currentUser} onRequireAuth={onRequireAuth}/>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="stitch-empty-notice">
                <p className="text-xs text-slate-gray">No activity logged yet.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REVIEWS */}
        {activeTab === 'reviews' && (
          <div className="stitch-friend-section-box">
            <div className="stitch-section-heading">
              <h2 className="text-lg font-bold text-pure-white">
                Game Critiques & Reviews ({reviewsList.length})
              </h2>
            </div>

            {reviewsList.length > 0 ? (
              <div className="space-y-4">
                {reviewsList.map((r) => (
                  <div key={r.id || r.gameId} className="stitch-critique-full-card">
                    <div className="stitch-critique-poster">
                      <GamePoster game={r} alt={r.gameName} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                        <Link to={`/game/${r.gameId}`} className="text-base font-bold text-pure-white hover:text-accent">
                          {r.gameName}
                        </Link>
                        {r.rating > 0 && <StarRating value={Number(r.rating)} size="sm" readOnly />}
                      </div>

                      <ReviewText review={r} className="text-xs leading-relaxed"/>
                      <ReviewActions review={r} owner={profile.uid} viewer={currentUser} onRequireAuth={onRequireAuth}/>
                      <div className="flex items-center justify-between text-[10px] text-slate-gray mt-4 pt-3 border-t border-surface-border">
                        <span>Logged on {new Date(r.createdAt || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                        <Link to={`/game/${r.gameId}`} className="text-accent hover:underline">
                          View Game
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="stitch-empty-notice">
                <p className="text-xs text-slate-gray">No reviews written yet.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PLAYLIST */}
        {activeTab === 'playlist' && (
          <div className="stitch-friend-section-box">
            <div className="stitch-section-heading">
              <h2 className="text-lg font-bold text-pure-white">
                Playlist ({playlistList.length})
              </h2>
            </div>

            {playlistList.length > 0 ? (
              <div className="stitch-playlist-grid">
                {playlistList.map((item) => {
                  const inMyPlaylist = isInPlaylist ? isInPlaylist(item.gameId) : false;

                  return (
                    <div key={item.gameId} className="stitch-playlist-item-card">
                      <div className="stitch-playlist-thumb">
                        <GamePoster game={item} alt={item.gameName} />
                      </div>
                      <div className="stitch-playlist-caption">
                        <Link to={`/game/${item.gameId}`} className="font-bold text-pure-white text-sm hover:text-accent block truncate">
                          {item.gameName}
                        </Link>
                        <div className="text-[10px] text-slate-gray mt-1">
                          <ProfileScore game={item} profile={profile}/> Added {new Date(item.addedAt || Date.now()).toLocaleDateString()}
                        </div>
                        <button
                          type="button"
                          className={`stitch-playlist-sync-btn mt-3 ${inMyPlaylist ? 'stitch-playlist-sync-btn--active' : ''}`}
                          aria-label={inMyPlaylist ? 'In your playlist' : 'Add to my playlist'}
                          aria-disabled={inMyPlaylist}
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
                          {inMyPlaylist ? <Bookmark size={16} fill="currentColor" /> : <><BookmarkPlus size={14} /> Add to My Playlist</>}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="stitch-empty-notice">
                <p className="text-xs text-slate-gray">No games in playlist yet.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: PLAYING / COMPLETED */}
        {activeTab === 'playing' && (
          <div className="space-y-6">
            <div className="stitch-friend-section-box">
              <div className="stitch-section-heading">
                <h2 className="text-lg font-bold text-status-playing">
                  Currently In Progress ({playingList.length})
                </h2>
              </div>
              {playingList.length > 0 ? (
                <div className="stitch-playing-cards-grid">
                  {playingList.map((g) => (
                    <div key={g.gameId} className="stitch-playing-card">
                      <div className="stitch-playing-thumb">
                        <GamePoster game={g} alt={g.gameName} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/game/${g.gameId}`} className="font-bold text-pure-white hover:text-accent truncate block">
                          {g.gameName}
                        </Link>
                        <ProfileScore game={g} profile={profile}/>
                        <span className="text-[10px] text-status-playing font-bold">STATUS: PLAYING</span>
                      </div>
                      <Link to={`/game/${g.gameId}`} className="stitch-card-link-btn">
                        View
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-gray">No games currently active.</p>
              )}
            </div>
            <div className="stitch-friend-section-box">
              <div className="stitch-section-heading">
                <h2 className="text-lg font-bold text-status-played">
                  Completed Games ({playedList.length})
                </h2>
              </div>
              {playedList.length > 0 ? (
                <div className="stitch-playing-cards-grid">
                  {playedList.map((g) => (
                    <div key={g.gameId} className="stitch-playing-card">
                      <div className="stitch-playing-thumb">
                        <GamePoster game={g} alt={g.gameName} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link to={`/game/${g.gameId}`} className="font-bold text-pure-white hover:text-accent truncate block">
                          {g.gameName}
                        </Link>
                        {g.rating !== null && <div className="flex items-center gap-1 text-amber-rating" aria-label={`${profile.username}'s rating: ${g.rating} out of 5`}>
                          <Star size={13} fill="currentColor" aria-hidden="true"/> {formatRating(g.rating)} / 5
                        </div>}
                        <span className="text-[10px] text-status-played font-bold">COMPLETED</span>
                      </div>
                      <Link to={`/game/${g.gameId}`} className="stitch-card-link-btn">
                        View
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-gray">No games completed yet.</p>
              )}
            </div>
          </div>
        )}
        {activeTab === 'activity' && currentUser?.uid && profile?.uid && <PlayHistory key={'history/'+ profile.uid} uid={profile.uid} />}
        {currentUser?.uid && profile?.uid && <GameLists key={'lists/'+ profile.uid} uid={profile.uid} />}
      </main>
    </div>
  );
}
