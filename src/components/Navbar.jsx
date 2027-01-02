import { MetacriticScore } from './CatalogScores';
import { filterMatureGames } from '../utils/age';
import CheckpointLogo from './CheckpointLogo';
import GamePoster from './GamePoster';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { searchGames } from '../api/games';
import NotificationsMenu from './NotificationsMenu';
import { ArrowRight, User, Users, Bookmark, Settings, Menu, Moon, Plus, Search, Sun, X } from 'lucide-react';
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
  const profileTab = new URLSearchParams(location.search).get('tab');
  const isPlaylistsActive = location.pathname === '/profile' && profileTab === 'playlist';
  const isReviewsActive = location.pathname === '/profile' && profileTab === 'reviews';
  const isProfileActive = location.pathname.startsWith('/profile') && !isPlaylistsActive && !isReviewsActive;

  const links = [
    ['Home', '/', isHomeActive],
    ['Discover', '/discover', isDiscoverActive],
    ['Lists', '/lists', location.pathname.startsWith('/lists')],
    ['Friends', '/friends', isFriendsActive],
    ['Playlists', '/profile?tab=playlist', isPlaylistsActive],
    ['Reviews', '/profile?tab=reviews', isReviewsActive],
  ];

  function navigationLinks(mobile = false) {
    const base = mobile ? 'stitch-mobile-link' : 'stitch-nav-link';
    return links.map(([label, to, active]) => (
      <Link key={to} to={to} id={mobile ? undefined : 'nav-' + label.toLowerCase()}
        aria-current={active ? 'page' : undefined} className={base}
        onClick={() => setShowMobileMenu(false)}>
        {label}
      </Link>
    ));
  }

  const [isLightMode, setIsLightMode] = useState(() => document.documentElement.classList.contains('light-theme'));

  const toggleTheme = () => {
    const light = !isLightMode;
    document.documentElement.classList.toggle('light-theme', light);
    setIsLightMode(light);
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--header').trim();
    try {
      localStorage.setItem('cp_theme', light ? 'light' : 'dark');
    } catch {
      // The current tab can still switch themes when storage is unavailable.
    }
  };

  // Debounced catalog suggestions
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
        setResults(filterMatureGames(data.results,user));
      } catch {
        if (!controller.signal.aborted) setSearchError(true);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => { controller.abort(); clearTimeout(debounceRef.current); };
  }, [query,user]);

  useEffect(() => {
    setShowMobileMenu(false);
    setShowUserMenu(false);
    setShowResults(false);
  }, [location]);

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
      <div className="container stitch-navbar-inner">
        {/* Brand & Search Cluster */}
        <div className="stitch-nav-left">
          {/* Brand Logo */}
          <Link to="/" className="stitch-brand-logo" id="nav-logo" title="Checkpoint" aria-label="Checkpoint home">
            <CheckpointLogo />
          </Link>

          {/* Global Search Bar with Autocomplete */}
          <div className="stitch-search-container" ref={searchRef}>
            <form onSubmit={handleSearchSubmit} className="stitch-search-form">
              <Search size={16} className="stitch-search-icon" aria-hidden="true" />
              <input
                id="game-search-input"
                type="text"
                className="stitch-search-input"
                placeholder="Search games, lists, users..."
                aria-label="Search games, lists, users..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={event => { if (event.key === "Escape") setShowResults(false); }}
                onFocus={() => query.trim().length >= 2 && setShowResults(true)}
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search" className="stitch-search-clear"
                  onClick={() => { setQuery(''); setResults([]); setShowResults(false); }}
                >
                  <X size={16} />
                </button>
              )}
            </form>

            {/* Autocomplete Dropdown Panel */}
            {showResults && (
              <div className="stitch-search-dropdown" id="search-dropdown">
                <div className="stitch-search-dropdown-header">
                  <span className="text-[9px] text-slate-gray tracking-wider">Games</span>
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
                          <div className="stitch-search-result-name">{game.name}</div>
                          <div className="stitch-search-result-meta">
                            {game.released?.split('-')[0] || 'TBA'}
                            {game.genres?.length > 0 && ` · ${game.genres[0].name}`}
                            {game.developers?.length > 0 && ` · ${game.developers[0].name}`}
                          </div>
                        </div>
                        <MetacriticScore score={game.metacritic} />
                      </button>
                    ))
                  )}
                </div>
                <div className="stitch-search-dropdown-footer">
                  {[['Games', '/discover'], ['My Lists', '/lists'], ['Users', '/friends']].map(([label, path]) => (
                    <Link key={path} to={path + '?q=' + encodeURIComponent(query.trim())}
                      onClick={() => { setShowResults(false); setQuery(''); }}>
                      {label} <ArrowRight size={14} />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="stitch-nav-links" aria-label="Main">{navigationLinks()}</nav>

        {/* Trailing Cluster: Theme, Notifications, Log Game, User Avatar */}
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
            {isLightMode ? <Moon size={19} aria-hidden="true" /> : <Sun size={19} aria-hidden="true" />}
          </button>

          {/* LOG GAME Action Button */}
          <button
            type="button"
            className="stitch-log-btn"
            onClick={handleLogGameClick}
            id="nav-log-game" aria-label="Log Game"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Log Game</span>
          </button>

          {/* User Profile Avatar */}
          {user ? (
            <div className="stitch-user-container" ref={userMenuRef}>
              <button
                type="button"
                className="stitch-user-avatar-btn"
                onClick={() => setShowUserMenu(!showUserMenu)}
                id="nav-user-menu" aria-expanded={showUserMenu}
                title={user.username}
              >
                <div className="stitch-avatar-circle">
                  {user.avatar || user.pfp || user.avatarUrl ? (
                    <img src={user.avatar || user.pfp || user.avatarUrl} alt={user.username} />
                  ) : (
                    <span>{user.username?.[0]?.toUpperCase() || 'U'}</span>
                  )}
                </div>
              </button>

              {showUserMenu && (
                <div className="stitch-user-dropdown">
                  <div className="stitch-user-dropdown-header">
                    <div className="stitch-avatar-circle stitch-avatar-circle--lg">
                      {user.avatar || user.pfp || user.avatarUrl ? (
                        <img src={user.avatar || user.pfp || user.avatarUrl} alt={user.username} />
                      ) : (
                        <span>{user.username?.[0]?.toUpperCase() || 'U'}</span>
                      )}
                    </div>
                    <div>
                      <div className="stitch-user-dropdown-name">{user.username}</div>
                      <div className="stitch-user-dropdown-sub">Archivist</div>
                    </div>
                  </div>
                  <div className="stitch-dropdown-divider" />
                  <Link to="/profile" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <User size={18} />
                    <span>My Profile</span>
                  </Link>
                  <Link to="/friends" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <Users size={18} />
                    <span>Friends & Community</span>
                  </Link>
                  <Link to="/profile?tab=playlist" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <Bookmark size={18} />
                    <span>My Playlist</span>
                  </Link>
                  <Link to="/settings" className="stitch-dropdown-item" onClick={() => setShowUserMenu(false)}>
                    <Settings size={18} />
                    <span>Settings</span>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <Link to="/onboarding" className="stitch-login-btn" id="nav-signup">
              Sign In
            </Link>
          )}

          {/* Mobile Menu Hamburger */}
          <button
            type="button"
            className="stitch-mobile-toggle"
            onClick={() => setShowMobileMenu(!showMobileMenu)}
            aria-expanded={showMobileMenu} aria-label="Toggle navigation menu"
          >
            {showMobileMenu ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {showMobileMenu && (
        <nav className="stitch-mobile-drawer" aria-label="Mobile">
          {navigationLinks(true)}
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
        </nav>
      )}
    </header>
  );
}
