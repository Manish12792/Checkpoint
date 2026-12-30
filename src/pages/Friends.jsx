import ProfileAvatar from '../components/ProfileAvatar';
import { formatRating } from '../utils/rating.js';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { X, ImageOff, ChevronRight,
  Search, Copy, Check, Star,
  UserPlus, UserCheck,
  AlertCircle
} from 'lucide-react';
import { getFriendsCombinedFeed, searchArchivists, getCommunityDiscoverUsers, getLastFriendNetworkError } from '../api/friends';
import StarRating from '../components/StarRating';
import './Friends.css';

export default function Friends({
  user,
  following = {},
  followers = {},
  toggleFollow,
  isFollowing,
  onRequireAuth
}) {
  const [params] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(params.get('q') || '');
  useEffect(() => { setSearchQuery(params.get('q') || ''); }, [params]);
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    const tab = params.get('tab');
    return tab === 'following' || tab === 'followers' ? tab : 'feed';
  });
  const [feedFilter, setFeedFilter] = useState('all'); // 'all' | 'status' | 'review' | 'playlist'
  const [copiedMyUsername, setCopiedMyUsername] = useState(false);
  const [copiedTargetUsername, setCopiedTargetUsername] = useState({});
  const [discoverUsers, setDiscoverUsers] = useState([]);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [networkError, setNetworkError] = useState(null);

  const [friendsFeed,setFriendsFeed]=useState([]);
  useEffect(()=>{
    let active=true;
    setFriendsFeed([]);
    getFriendsCombinedFeed(following).then(feed=>{if (active) setFriendsFeed(feed);});
    return ()=>{active=false;};
  },[following]);

  const debounceRef = useRef(null);

  // Load all community members on mount and whenever activeTab is 'discover'
  const loadDiscoverUsers = useCallback(async () => {
    setLoadingDiscover(true);
    try {
      const usersList = await getCommunityDiscoverUsers(user?.uid);
      setDiscoverUsers(usersList);
      setNetworkError(getLastFriendNetworkError());
    } catch (e) {
      console.warn("Could not load discover users:", e);
    } finally {
      setLoadingDiscover(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadDiscoverUsers();
  }, [loadDiscoverUsers]);

  // Debounced search for Username
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!searchQuery.trim()) {
      setSearchResults([]);
      setHasSearched(false);
      setSearching(false);
      return;
    }

    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const results = await searchArchivists(searchQuery);
        setNetworkError(getLastFriendNetworkError());
        // Filter out the current user from results
        const filtered = results.filter(u => u.uid !== user?.uid);
        setSearchResults(filtered);
        setHasSearched(true);
      } catch (err) {
        console.error("Search error:", err);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(debounceRef.current);
  }, [searchQuery, user?.uid]);

  const handleCopyMyUsername = () => {
    const myUsername = user?.username || 'Guest';
    navigator.clipboard.writeText(myUsername);
    setCopiedMyUsername(true);
    setTimeout(() => setCopiedMyUsername(false), 2000);
  };

  const handleCopyTargetUsername = (username) => {
    navigator.clipboard.writeText(username);
    setCopiedTargetUsername(prev => ({ ...prev, [username]: true }));
    setTimeout(() => {
      setCopiedTargetUsername(prev => ({ ...prev, [username]: false }));
    }, 2000);
  };

  const handleFollowToggle = async (targetUser) => {
    if (onRequireAuth && !onRequireAuth()) return;
    if (toggleFollow) {
      await toggleFollow(targetUser);
    }
  };

  const filteredFeed = useMemo(() => {
    if (feedFilter === 'all') return friendsFeed;
    return friendsFeed.filter(item => item.type === feedFilter);
  }, [friendsFeed, feedFilter]);

  const followingList = useMemo(() => {
    return Object.values(following);
  }, [following]);

  const followersList = useMemo(() => {
    return Object.values(followers);
  }, [followers]);

  return (
    <div className="stitch-friends-page">
      {/* ============================================================
          HERO & USERNAME SEARCH CLUSTER
          ============================================================ */}
      <section className="stitch-friends-hero">
        <div className="container">
          <div className="stitch-friends-hero-inner">
            <div className="stitch-friends-hero-left">
              <h1 className="stitch-friends-title">
                Friends
              </h1>
              <p className="stitch-friends-sub text-slate-gray">
                Find friends by username and follow their games and reviews.
              </p>
            </div>

            {/* My Username Card */}
            {user && <div className="stitch-my-uid-card">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-slate-gray text-[9px] uppercase tracking-wider">
                  Your Username
                </span>
              </div>
              <div className="stitch-my-uid-value">
                @{user?.username || 'Guest'}
              </div>
              <p className="text-[10px] text-slate-gray mt-1">
                Share your username with friends so they can search and follow your archive.
              </p>
              <button
                type="button"
                className="stitch-copy-uid-btn"
                onClick={handleCopyMyUsername}
              >
                {copiedMyUsername ? (
                  <>
                    <Check size={14} className="text-status-played" />
                    <span>Username Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    <span>Copy My Username</span>
                  </>
                )}
              </button>
            </div>}
          </div>

          {/* Username Search Input Bar */}
          <div className="stitch-friend-search-wrap">
            <div className="stitch-search-input-box">
              <Search className="friend-search-icon" aria-hidden="true" size={20} />
              <input
                id="friend-uid-search-input"
                type="text"
                className="stitch-friend-search-input"
                aria-label="Search for friends by username"
                placeholder="Search for friends by username..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="stitch-search-clear-btn"
                  onClick={() => setSearchQuery('')}
                  title="Clear search"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SEARCH RESULTS DISPLAY (When Query Active)
          ============================================================ */}
      {searchQuery.trim().length > 0 && (
        <section className="stitch-search-results-section">
          <div className="container">
            <div className="stitch-section-heading">
              <div className="flex items-center gap-2">
                <Search size={18} className="text-accent" />
                <h3 className="text-lg font-bold text-pure-white">
                  Search Results
                </h3>
                <span className="text-slate-gray text-[10px]">
                  {searchResults.length} MATCH{searchResults.length === 1 ? '' : 'ES'}
                </span>
              </div>
              <button
                type="button"
                className="stitch-close-search-btn"
                onClick={() => setSearchQuery('')}
              >
                Clear Search
              </button>
            </div>

            {searching ? (
              <div className="stitch-search-loading">
                <div className="stitch-loading-spinner"></div>
                <p className="text-xs text-slate-gray mt-2">Searching users...</p>
              </div>
            ) : searchResults.length === 0 && hasSearched ? (
              <div className="stitch-search-no-results">
                <AlertCircle size={32} className="text-slate-gray mb-2" />
                <h4 className="text-base text-pure-white">No Users Found</h4>
                <p className="text-xs text-slate-gray max-w-md mt-1">
                  No gamer matched &ldquo;{searchQuery}&rdquo;. Check the username or invite your friend to Checkpoint.
                </p>
                {networkError && (
                  <p className="text-[11px] text-accent max-w-md mt-2">
                    Firestore sync notice ({networkError}): Publish your updated firestore.rules in Firebase Console so accounts can search across devices.
                  </p>
                )}
              </div>
            ) : (
              <div className="stitch-results-grid">
                {searchResults.map((userItem) => {
                  const followingThisUser = isFollowing ? isFollowing(userItem.uid) : false;
                  const isSelf = user && user.uid === userItem.uid;

                  return (
                    <div key={userItem.uid} className="stitch-user-card">
                      <div className="stitch-user-card-header">
                        <Link to={`/user/${userItem.uid}`} className="stitch-user-card-avatar">
                          <ProfileAvatar uid={userItem.uid} name={userItem.username} saved={userItem.avatar || userItem.pfp} initialClassName="text-base" />
                        </Link>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Link to={`/user/${userItem.uid}`} className="font-bold text-pure-white hover:text-accent truncate">
                              {userItem.displayName || userItem.username}
                            </Link>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="stitch-uid-badge text-[10px]">
                              @{userItem.username}
                            </span>
                            <button
                              type="button"
                              className="stitch-copy-mini-btn"
                              onClick={() => handleCopyTargetUsername(userItem.username)}
                              title="Copy username"
                            >
                              {copiedTargetUsername[userItem.username] ? (
                                <Check size={11} className="text-status-played" />
                              ) : (
                                <Copy size={11} />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {userItem.bio && (
                        <p className="stitch-user-card-bio text-xs text-slate-gray line-clamp-2 mt-3">
                          {userItem.bio}
                        </p>
                      )}

                      <div className="stitch-user-card-footer mt-4 pt-3 border-t border-surface-border">
                        <Link to={`/user/${userItem.uid}`} className="stitch-card-dossier-btn">
                          View Profile
                        </Link>

                        {!isSelf && (
                          <button
                            type="button"
                            className={`stitch-card-follow-btn ${followingThisUser ? 'stitch-card-follow-btn--active' : ''}`}
                            onClick={() => handleFollowToggle(userItem)}
                          >
                            {followingThisUser ? (
                              <>
                                <UserCheck size={14} />
                                <span>Following</span>
                              </>
                            ) : (
                              <>
                                <UserPlus size={14} />
                                <span>Follow</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ============================================================
          MAIN NAVIGATION TABS
          ============================================================ */}
      <section className="stitch-friends-tabs-bar">
        <div className="container">
          <div className="stitch-tabs-flex">
            <button
              type="button"
              className={`stitch-main-tab-btn ${activeTab === 'feed' ? 'stitch-main-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('feed')}
            >
              <span>Activity</span>
              {friendsFeed.length > 0 && (
                <span className="stitch-tab-count">{friendsFeed.length}</span>
              )}
            </button>
            <button
              type="button"
              className={`stitch-main-tab-btn ${activeTab === 'discover' ? 'stitch-main-tab-btn--active' : ''}`}
              onClick={() => {
                setActiveTab('discover');
                loadDiscoverUsers();
              }}
            >
              <span>Find Friends</span>
              {discoverUsers.length > 0 && (
                <span className="stitch-tab-count">{discoverUsers.length}</span>
              )}
            </button>
            <button
              type="button"
              className={`stitch-main-tab-btn ${activeTab === 'following' ? 'stitch-main-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('following')}
            >
              <span>Following ({followingList.length})</span>
            </button>
            <button
              type="button"
              className={`stitch-main-tab-btn ${activeTab === 'followers' ? 'stitch-main-tab-btn--active' : ''}`}
              onClick={() => setActiveTab('followers')}
            >
              <span>Followers ({followersList.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* ============================================================
          TAB CONTENT
          ============================================================ */}
      <main className="container stitch-friends-canvas">
        {/* TAB 1: FRIENDS LIVE ACTIVITY FEED */}
        {activeTab === 'feed' && (
          <div className="stitch-feed-layout">
            <div className="stitch-feed-main">
              {/* Filter Strip */}
              <div className="stitch-feed-filter-bar">
                <span className="text-xs text-slate-gray flex items-center gap-1">
                  Activity
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    className={`stitch-pill-btn ${feedFilter === 'all' ? 'stitch-pill-btn--active' : ''}`}
                    onClick={() => setFeedFilter('all')}
                  >
                    All ({friendsFeed.length})
                  </button>
                  <button
                    type="button"
                    className={`stitch-pill-btn ${feedFilter === 'status' ? 'stitch-pill-btn--active' : ''}`}
                    onClick={() => setFeedFilter('status')}
                  >
                    Logged Games
                  </button>
                  <button
                    type="button"
                    className={`stitch-pill-btn ${feedFilter === 'review' ? 'stitch-pill-btn--active' : ''}`}
                    onClick={() => setFeedFilter('review')}
                  >
                    Reviews & Ratings
                  </button>
                  <button
                    type="button"
                    className={`stitch-pill-btn ${feedFilter === 'playlist' ? 'stitch-pill-btn--active' : ''}`}
                    onClick={() => setFeedFilter('playlist')}
                  >
                    Playlist Updates
                  </button>
                </div>
              </div>

              {/* Feed Stream Cards */}
              {filteredFeed.length === 0 ? (
                <div className="stitch-empty-feed-box">
                  <h3 className="text-base text-pure-white">No Friend Activity Yet</h3>
                  <p className="text-xs text-slate-gray max-w-sm mt-1">
                    Search for friends by username and follow them to see their gaming activity here.
                  </p>
                </div>
              ) : (
                <div className="stitch-feed-stream space-y-4">
                  {filteredFeed.map((activity) => (
                    <article key={activity.id} className="stitch-feed-card">
                      {/* Card Header: Friend identity & action */}
                      <div className="stitch-feed-header">
                        <Link to={`/user/${activity.userUid}`} className="stitch-feed-user-cluster">
                          <div className="stitch-feed-user-avatar">
                            <ProfileAvatar uid={activity.userUid} name={activity.username} saved={activity.userAvatar} initialClassName="text-xs" />
                          </div>
                          <div>
                            <div className="text-sm font-bold text-pure-white hover:text-accent">
                              {activity.username}
                            </div>
                            <div className="text-[10px] text-slate-gray">
                              @{activity.username}
                            </div>
                          </div>
                        </Link>
                        <div className="flex items-center gap-2">
                          <span className={`stitch-feed-badge ${
                            activity.type === 'review' ? 'stitch-feed-badge--review' :
                            activity.type === 'status' ? 'stitch-feed-badge--status' :
                            'stitch-feed-badge--playlist'
                          }`}>
                            {activity.title}
                          </span>
                          <span className="text-[10px] text-slate-gray">
                            {new Date(activity.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                      </div>

                      {/* Card Body: Game Poster + Title + Critique/Details */}
                      <div className="stitch-feed-body">
                        <Link to={`/game/${activity.gameId}`} className="stitch-feed-game-poster">
                          {activity.gameImage ? (
                            <img src={activity.gameImage} alt={activity.gameName} />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center"><ImageOff size={18} aria-hidden="true" /></div>
                          )}
                        </Link>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <Link to={`/game/${activity.gameId}`} className="text-base font-bold text-pure-white hover:text-accent block truncate">
                              {activity.gameName}
                            </Link>
                            {activity.rating && (
                              <div className="flex items-center gap-1.5">
                                <StarRating value={activity.rating} size="sm" readOnly />
                                <span className="text-amber-rating font-bold text-xs">{formatRating(activity.rating)}<Star size={13} className="text-amber-rating" fill="currentColor" /></span>
                              </div>
                            )}
                          </div>

                          {activity.text && (
                            <p className="text-xs text-pure-white/90 leading-relaxed mt-2 bg-surface-container/60 p-3 rounded border border-surface-border">
                              &ldquo;{activity.text}&rdquo;
                            </p>
                          )}

                          <div className="flex items-center justify-between mt-3 text-[11px] text-slate-gray">
                            <span>
                              {activity.type === 'status' && activity.status === 'playing' ? 'Currently playing' :
                               activity.type === 'status' && activity.status === 'played' ? 'Finished story campaign' :
                               activity.type === 'playlist' ? 'Added to personal playlist' : 'Personal critique published'}
                            </span>
                            <div className="flex items-center gap-2">
                              <Link to={`/user/${activity.userUid}`} className="text-slate-gray hover:text-pure-white">
                                View Profile
                              </Link>
                              <span>·</span>
                              <Link to={`/game/${activity.gameId}`} className="text-accent hover:underline">
                                View Game
                              </Link>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>

            {/* Sidebar Rail: Following Quick Glance */}
            <aside className="stitch-friends-side-rail">
              <div className="stitch-side-widget">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-bold text-pure-white">
                    Following ({followingList.length})
                  </h4>
                  <button
                    type="button"
                    className="stitch-side-link"
                    onClick={() => setActiveTab('following')}
                  >
                    View All
                  </button>
                </div>

                {followingList.length === 0 ? (
                  <p className="text-xs text-slate-gray">You haven&apos;t followed anyone yet.</p>
                ) : (
                  <div className="space-y-2">
                    {followingList.slice(0, 5).map((f) => (
                      <Link key={f.uid} to={`/user/${f.uid}`} className="stitch-side-friend-row">
                        <div className="stitch-side-friend-avatar text-xs">
                          <ProfileAvatar uid={f.uid} name={f.username} saved={f.avatar} className="w-full h-full object-cover" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-pure-white truncate">{f.username}</div>
                          <div className="text-[9px] text-slate-gray">@{f.username}</div>
                        </div>
                        <ChevronRight size={15} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Share Checkpoint Tip */}
              <div className="stitch-side-widget stitch-tip-widget">
                <div className="flex items-center gap-1.5 text-accent text-xs font-bold mb-1">
                  How it works
                </div>
                <p className="text-[11px] text-slate-gray leading-relaxed">
                  Every Checkpoint player has a unique username. Share your username with friends so they can search for you and follow your game archive!
                </p>
                <button
                  type="button"
                  className="stitch-copy-uid-mini mt-2"
                  onClick={handleCopyMyUsername}
                >
                  <Copy size={12} />
                  <span>{copiedMyUsername ? 'Copied!' : 'Copy My Username'}</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: DISCOVER COMMUNITY ARCHIVISTS */}
        {activeTab === 'discover' && (
          <div className="space-y-4">
            <div className="stitch-section-heading">
              <div>
                <h2 className="text-lg font-bold text-pure-white">
                  Discover Community Members
                </h2>
                <p className="text-xs text-slate-gray mt-1">
                  Connect with real Checkpoint players, inspect their game logs & reviews, and follow them.
                </p>
              </div>
              <button
                type="button"
                className="stitch-pill-btn text-xs"
                onClick={loadDiscoverUsers}
                disabled={loadingDiscover}
              >
                {loadingDiscover ? 'Refreshing...' : 'Refresh community'}
              </button>
            </div>

            {loadingDiscover ? (
              <div className="stitch-search-loading py-12">
                <div className="stitch-loading-spinner"></div>
                <p className="text-xs text-slate-gray mt-2">Scanning network for active players...</p>
              </div>
            ) : discoverUsers.length === 0 ? (
              <div className="stitch-empty-notice">
                <p className="text-pure-white">No other players found yet.</p>
                <p className="text-xs text-slate-gray mt-1">
                  Invite friends with your username @{user?.username || 'Gamer'} or register another account in a separate tab to test!
                </p>
              </div>
            ) : (
              <div className="stitch-results-grid">
                {discoverUsers.map((uItem) => {
                  const followingThis = isFollowing ? isFollowing(uItem.uid) : false;

                  return (
                    <div key={uItem.uid} className="stitch-user-card">
                      <div className="stitch-user-card-header">
                        <Link to={`/user/${uItem.uid}`} className="stitch-user-card-avatar">
                          <ProfileAvatar uid={uItem.uid} name={uItem.username} saved={uItem.avatar || uItem.pfp} initialClassName="text-sm" />
                        </Link>
                        <div className="flex-1 min-w-0">
                          <Link to={`/user/${uItem.uid}`} className="font-bold text-pure-white hover:text-accent block truncate">
                            {uItem.displayName || uItem.username}
                          </Link>
                          <div className="text-[10px] text-slate-gray mt-0.5">
                            @{uItem.username}
                          </div>
                        </div>
                      </div>
                      <div className="stitch-user-card-footer mt-4 pt-3 border-t border-surface-border">
                        <Link to={`/user/${uItem.uid}`} className="stitch-card-dossier-btn">
                          View Profile
                        </Link>
                        <button
                          type="button"
                          className={`stitch-card-follow-btn ${followingThis ? 'stitch-card-follow-btn--active' : ''}`}
                          onClick={() => handleFollowToggle(uItem)}
                        >
                          {followingThis ? (
                            <>
                              <UserCheck size={14} />
                              <span>Following</span>
                            </>
                          ) : (
                            <>
                              <UserPlus size={14} />
                              <span>Follow</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FOLLOWING LIST */}
        {activeTab === 'following' && (
          <div className="space-y-4">
            <div className="stitch-section-heading">
              <h2 className="text-lg font-bold text-pure-white">
                Archivists You Follow ({followingList.length})
              </h2>
            </div>

            {followingList.length === 0 ? (
              <div className="stitch-empty-notice">
                <p className="text-pure-white">You are not following any archivists yet.</p>
                <p className="text-xs text-slate-gray mt-1">Search for friends by username using the search bar above.</p>
              </div>
            ) : (
              <div className="stitch-results-grid">
                {followingList.map((f) => (
                  <div key={f.uid} className="stitch-user-card">
                    <div className="stitch-user-card-header">
                      <Link to={`/user/${f.uid}`} className="stitch-user-card-avatar">
                        <ProfileAvatar uid={f.uid} name={f.username} saved={f.avatar} />
                      </Link>
                      <div className="flex-1 min-w-0">
                        <Link to={`/user/${f.uid}`} className="font-bold text-pure-white hover:text-accent block truncate">
                          {f.username}
                        </Link>
                        <div className="text-[10px] text-slate-gray mt-0.5">
                          @{f.username}
                        </div>
                      </div>
                    </div>
                    <div className="stitch-user-card-footer mt-4 pt-3 border-t border-surface-border">
                      <Link to={`/user/${f.uid}`} className="stitch-card-dossier-btn">
                        View Profile
                      </Link>
                      <button
                        type="button"
                        className="stitch-card-follow-btn stitch-card-follow-btn--active"
                        onClick={() => handleFollowToggle(f)}
                      >
                        <UserCheck size={14} />
                        <span>Following</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FOLLOWERS LIST */}
        {activeTab === 'followers' && (
          <div className="space-y-4">
            <div className="stitch-section-heading">
              <h2 className="text-lg font-bold text-pure-white">
                Archivists Following You ({followersList.length})
              </h2>
            </div>

            {followersList.length === 0 ? (
              <div className="stitch-empty-notice">
                <p className="text-pure-white">No followers yet.</p>
                <p className="text-xs text-slate-gray mt-1">Share your username so friends can follow your journey!</p>
              </div>
            ) : (
              <div className="stitch-results-grid">
                {followersList.map((f) => {
                  const followingThis = isFollowing ? isFollowing(f.uid) : false;

                  return (
                    <div key={f.uid} className="stitch-user-card">
                      <div className="stitch-user-card-header">
                        <Link to={`/user/${f.uid}`} className="stitch-user-card-avatar">
                          <ProfileAvatar uid={f.uid} name={f.username} saved={f.avatar} />
                        </Link>
                        <div className="flex-1 min-w-0">
                          <Link to={`/user/${f.uid}`} className="font-bold text-pure-white hover:text-accent block truncate">
                            {f.username}
                          </Link>
                          <div className="text-[10px] text-slate-gray mt-0.5">
                            @{f.username}
                          </div>
                        </div>
                      </div>
                      <div className="stitch-user-card-footer mt-4 pt-3 border-t border-surface-border">
                        <Link to={`/user/${f.uid}`} className="stitch-card-dossier-btn">
                          View Profile
                        </Link>
                        <button
                          type="button"
                          className={`stitch-card-follow-btn ${followingThis ? 'stitch-card-follow-btn--active' : ''}`}
                          onClick={() => handleFollowToggle(f)}
                        >
                          {followingThis ? (
                            <>
                              <UserCheck size={14} />
                              <span>Following</span>
                            </>
                          ) : (
                            <>
                              <UserPlus size={14} />
                              <span>Follow Back</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
