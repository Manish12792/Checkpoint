import GamePoster from './GamePoster';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { searchGames } from '../api/games';
import NotificationsMenu from './NotificationsMenu';
import './Navbar.css';

export default function Navbar({
  user,
  notifications = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
  onFollowBack,
  isFollowing
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError,setSearchError] = useState(false);
  const searchRef = useRef(null);
  const userMenuRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();
  const debounceRef = useRef(null);

  const isHomeActive = location.pathname === '/';
  const isDiscoverActive = location.pathname.startsWith('/discover');
  const isFriendsActive = location.pathname.startsWith('/friends') || location.pathname.startsWith('/user');
  const isPlaylistsActive = location.pathname === '/profile' && location.search.includes('tab=playlist');
  const isReviewsActive = location.pathname === '/profile' && location.search.includes('tab=reviews');
  const isProfileActive = location.pathname.startsWith('/profile') && !isPlaylistsActive && !isReviewsActive;

  const [isLightMode, setIsLightMode] = useState(false);

  useEffect(() => {
    setIsLightMode(document.documentElement.classList.contains('light-theme'));
  }, []);

  const toggleTheme = () => {
    if (isLightMode) {
      document.documentElement.classList.remove('light-theme');
      setIsLightMode(false);
      localStorage.setItem('cp_theme', 'dark');
    } else {
      document.documentElement.classList.add('light-theme');
      setIsLightMode(true);
      localStorage.setItem('cp_theme', 'light');
    }
  };

  // Debounced search using real RAWG API
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (query.trim().length < 2) {
      setResults([]);
      setShowResults(false);
      return;
    }

    const controller = new AbortController();
    setSearchError(false);
    setResults([]);
    setShowResults(true);
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await searchGames(query, 1, 6, controller.signal);
        if (controller.signal.aborted) return;
        setResults(data.results || []);
        setShowResults(true);
      } catch {
        if (!controller.signal.aborted) setSearchError(true);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => { controller.abort(); clearTimeout(debounceRef.current); };
  }, [query]);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowResults(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setShowUserMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleResultClick = (gameId) => {
    setQuery('');
    setShowResults(false);
    navigate(`/game/${gameId}`);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (query.trim()) {
      setShowResults(false);
      navigate(`/discover?q=${encodeURIComponent(query.trim())}`);
      setQuery('');
    }
  };

  const handleLogGameClick = () => {
    if (user) {
      navigate('/discover');
    } else {
      navigate('/onboarding');
    }
  };

  return (
    <header className="stitch-header">
      <div className="stitch-navbar-inner max-w-container mx-auto flex items-center justify-between">
        {/* Brand & Search Cluster */}
        <div className="stitch-nav-left">
          {/* Brand Logo */}
          <Link to="/" className="stitch-brand-logo" id="nav-logo" title="Checkpoint">
            <img
              src={isLightMode ? "/logo_light.svg" : "/logo_dark.svg"}
              alt="Checkpoint"
              className="stitch-brand-logo-img"
            />
          </Link>

          {/* Global Search Bar with Autocomplete */}
          <div className="stitch-search-container" ref={searchRef}>
            <form onSubmit={handleSearchSubmit} className="stitch-search-form">
              <span className="material-symbols-outlined stitch-search-icon">search</span>
              <input
                id="game-search-input"
                type="text"
                className="stitch-search-input"
                placeholder="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => results.length > 0 && setShowResults(true)}
              />
              {query && (
                <button
                  type="button"
                  className="stitch-search-clear"
                  onClick={() => { setQuery(''); setResults([]); setShowResults(false); }}
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              )}
            </form>

            {/* Autocomplete Dropdown Panel */}
            {showResults && (
              <div className="stitch-search-dropdown" id="search-dropdown">
                <div className="stitch-search-dropdown-header">
                  <span className="font-retro-badge text-[9px] text-slate-gray tracking-wider">CATALOG MATCHES</span>
                  <span className="font-mono text-slate-gray text-[10px]">ESC TO CLOSE</span>
                </div>

                <div className="stitch-search-results-list">
                  {searching ? (
                    <div className="stitch-search-empty">Searching the catalog...</div>
                  ) : results.length === 0 ? (
                    <div className="stitch-search-empty">{searchError ? 'Catalog temporarily unavailable' : 'No games found'}</div>
                  ) : (
                    results.map((game) => (
                      <button
                        key={game.id}
                        type="button"
                        className="stitch-search-result-item"
                        onClick={() => handleResultClick(game.id)}
                      >
                        <div className="stitch-search-result-thumb">
                          <GamePoster sizes="48px" game={game} alt={game.name} />
                        </div>
                        <div className="stitch-search-result-info">
                          <div className="stitch-search-result-name font-pixel">{game.name}</div>
                          <div className="stitch-search-result-meta font-mono">
                            {game.released?.split('-')[0] || 'TBA'}
                            {game.genres?.length > 0 && ` • ${game.genres[0].name}`}
                            {game.developers?.length > 0 && ` • ${game.developers[0].name}`}
                          </div>
                        </div>
                        {game.metacritic ? (
                          <span className={`metacritic-badge ${game.metacritic >= 75 ? 'metacritic-badge--high' : game.metacritic >= 50 ? 'metacritic-badge--med' : 'metacritic-badge--low'}`}>
                            {game.metacritic}
                          </span>
                        ) : null}
                      </button>
                    ))
                  )}
                </div>

                <div className="stitch-search-dropdown-footer">
                  <button
                    type="button"
                    className="stitch-search-view-all font-pixel"
                    onClick={() => {
                      setShowResults(false);
                      navigate(`/discover?q=${encodeURIComponent(query)}`);
                      setQuery('');
                    }}
                  >
                    View all search results in full Discovery catalog
                    <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="stitch-nav-links">
          <Link to="/" className={`stitch-nav-link ${isHomeActive ? 'stitch-nav-link--active' : ''}`} id="nav-home">
            Home
          </Link>
          <Link to="/discover" className={`stitch-nav-link ${isDiscoverActive ? 'stitch-nav-link--active' : ''}`} id="nav-discover">
            Discover
          </Link>
          <Link to="/friends" className={`stitch-nav-link ${isFriendsActive ? 'stitch-nav-link--active' : ''}`} id="nav-friends">
            Friends
          </Link>
          <Link to="/profile?tab=playlist" className={`stitch-nav-link ${isPlaylistsActive ? 'stitch-nav-link--active' : ''}`} id="nav-playlists">
            Playlists
          </Link>
          <Link to="/profile?tab=reviews" className={`stitch-nav-link ${isReviewsActive ? 'stitch-nav-link--active' : ''}`} id="nav-reviews">
            Reviews
          </Link>
        </nav>

        {/* Trailing Cluster: Theme, Notifications, Log Game, 18+ Badge, User Avatar */}
        <div className="stitch-nav-trailing">
          {/* Notifications Menu Popover */}
          <NotificationsMenu
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkRead={onMarkRead}
            onMarkAllRead={onMarkAllRead}
            onClearAll={onClearAll}
            onFollowBack={onFollowBack}
            isFollowing={isFollowing}
          />

          {/* Theme Switcher Button */}
          <button
            type="button"
            className="stitch-theme-btn"
            onClick={toggleTheme}
            title={isLightMode ? "Switch to Dark Mode" : "Switch to Light Mode"}
          >
            <span className="stitch-theme-text">{isLightMode ? 'Dark Mode' : 'Light Mode'}</span>
          </button>

          {/* LOG GAME Action Button */}
          <button
            type="button"
            className="stitch-log-btn"
            onClick={handleLogGameClick}
            id="nav-log-game"
          >
            <span className="material-symbols-outlined text-[16px]">add_box</span>
            <span>LOG GAME</span>
          </button>

          {/* Mature 18+ Toggle Badge */}
          {user?.showMatureContent && (
            <Link
              to="/settings"
              className="stitch-mature-badge"
              title="Mature 18+ content preference. Click to edit in settings."
            >
              <span className="stitch-mature-dot stitch-mature-dot--active"></span>
              <span className="font-retro-badge text-[8px]">18+</span>
            </Link>
          )}

          {/* User Profile Avatar */}
          {user ? (
            <div className="stitch-user-container" ref={userMenuRef}>
              <button
                type="button"
                className="stitch-user-avatar-btn"
                onClick={() => setShowUserMenu(!showUserMenu)}
                id="nav-user-menu"
                title={user.username}
              >
                <div className="stitch-avatar-circle">
                  {user.avatar || user.pfp || user.avatarUrl ? (
                    <img src={user.avatar || user.pfp || user.avatarUrl} alt={user.username} />
                  ) : (
                    <span className="font-pixel">{user.username?.[0]?.toUpperCase() || 'U'}</span>
                  )}
                </div>
                <span className="stitch-avatar-status-dot"></span>
              </button>

              {showUserMenu && (
                <div className="stitch-user-dropdown">
                  <div className="stitch-user-dropdown-header">
                    <div className="stitch-avatar-circle stitch-avatar-circle--lg">
                      {user.avatar || user.pfp || user.avatarUrl ? (
                        <img src={user.avatar || user.pfp || user.avatarUrl} alt={user.username} />
                      ) : (
                        <span className="font-pixel">{user.username?.[0]?.toUpperCase() || 'U'}</span>
                      )}
                    </div>
                    <div>
                      <div className="stitch-user-dropdown-name font-pixel">{user.username}</div>
                      <div className="stitch-user-dropdown-sub font-mono">Archivist</div>
                    </div>
                  </div>
                  <div className="stitch-dropdown-divider" />
                  <Link to="/profile" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <span className="material-symbols-outlined text-[18px]">person</span>
                    <span>My Profile</span>
                  </Link>
                  <Link to="/friends" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <span className="material-symbols-outlined text-[18px]">group</span>
                    <span>Friends & Community</span>
                  </Link>
                  <Link to="/profile?tab=playlist" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <span className="material-symbols-outlined text-[18px]">bookmark</span>
                    <span>My Playlist</span>
                  </Link>
                  <Link to="/settings" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <span className="material-symbols-outlined text-[18px]">settings</span>
                    <span>Settings</span>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <Link to="/onboarding" className="stitch-login-btn font-pixel" id="nav-signup">
              Sign In
            </Link>
          )}

          {/* Mobile Menu Hamburger */}
          <button
            type="button"
            className="stitch-mobile-toggle"
            onClick={() => setShowMobileMenu(!showMobileMenu)}
            aria-label="Toggle navigation menu"
          >
            <span className="material-symbols-outlined">{showMobileMenu ? 'close' : 'menu'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {showMobileMenu && (
        <div className="stitch-mobile-drawer">
          <Link to="/" className={`stitch-mobile-link ${isHomeActive ? 'stitch-mobile-link--active' : ''}`} onClick={() => setShowMobileMenu(false)}>
            Home
          </Link>
          <Link to="/discover" className={`stitch-mobile-link ${isDiscoverActive ? 'stitch-mobile-link--active' : ''}`} onClick={() => setShowMobileMenu(false)}>
            Discover
          </Link>
          <Link to="/friends" className={`stitch-mobile-link ${isFriendsActive ? 'stitch-mobile-link--active' : ''}`} onClick={() => setShowMobileMenu(false)}>
            Friends & Community
          </Link>
          <Link to="/profile?tab=playlist" className={`stitch-mobile-link ${isPlaylistsActive ? 'stitch-mobile-link--active' : ''}`} onClick={() => setShowMobileMenu(false)}>
            Playlists
          </Link>
          <Link to="/profile?tab=reviews" className={`stitch-mobile-link ${isReviewsActive ? 'stitch-mobile-link--active' : ''}`} onClick={() => setShowMobileMenu(false)}>
            Reviews
          </Link>
          {user ? (
            <>
              <Link to="/profile" className={`stitch-mobile-link ${isProfileActive ? 'stitch-mobile-link--active' : ''}`} onClick={() => setShowMobileMenu(false)}>
                My Profile
              </Link>
              <Link to="/settings" className="stitch-mobile-link" onClick={() => setShowMobileMenu(false)}>
                Settings
              </Link>
            </>
          ) : (
            <Link to="/onboarding" className="stitch-mobile-link" onClick={() => setShowMobileMenu(false)}>
              Sign In / Register
            </Link>
          )}
        </div>
      )}
    </header>
  );
}
