import { formatRating } from '../utils/rating.js';
import { filterMatureGames } from '../utils/age';
import GamePoster from './GamePoster';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit2, Trash2, X, Search, Check, Loader2, Gamepad2 } from 'lucide-react';
import { searchGames } from '../api/games';
import './TopFiveShowcase.css';



export default function TopFiveShowcase({
  user,
  topGames = {},
  onSetTopGame,
  onRemoveTopGame,
  libraryGames = []
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState(0);
  const [activeTab, setActiveTab] = useState('search'); // 'search' | 'library'
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [notice, setNotice] = useState(null);
  const searchTimeoutRef = useRef(null);

  // Normalize topGames to array of 5 slots
  const slots = useMemo(() => {
    return [0, 1, 2, 3, 4].map(idx => {
      const entry = topGames[String(idx)] || topGames[idx] || null;
      return entry;
    });
  }, [topGames]);

  // Open modal targeted to a specific slot
  const handleOpenModal = (slotIndex = 0) => {
    setActiveSlot(slotIndex);
    setIsModalOpen(true);
    setNotice(null);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setQuery('');
    setSearchResults([]);
    setNotice(null);
  };

  // Debounced search
  useEffect(() => {
    if (!isModalOpen || activeTab !== 'search') return;

    if (!query.trim()) {
      setSearchResults([]);
      setLoadingSearch(false);
      return;
    }

    const controller = new AbortController();
    setLoadingSearch(true);
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const data = await searchGames(query.trim(), 1, 15, controller.signal);
        if (controller.signal.aborted) return;
        setSearchResults(filterMatureGames(data.results,user));
      } catch {
        if (!controller.signal.aborted) { setSearchResults([]); setNotice('Catalog temporarily unavailable'); }
      } finally {
        if (!controller.signal.aborted) setLoadingSearch(false);
      }
    }, 350);

    return () => {
      controller.abort();
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [query, isModalOpen, activeTab,user]);

  // Assign a game to active slot
  const handleSelectGame = (game) => {
    if (!onSetTopGame) return;

    onSetTopGame(activeSlot, game);

    const nextEmptyIndex = slots.findIndex((s, idx) => idx !== activeSlot && !s);
    if (nextEmptyIndex !== -1) {
      setNotice(`Added to #${activeSlot + 1}! Next: #${nextEmptyIndex + 1}`);
      setActiveSlot(nextEmptyIndex);
    } else {
      setNotice(`Saved to #${activeSlot + 1}! Top 5 complete!`);
    }

    setTimeout(() => setNotice(null), 2500);
  };

  // Check if a game is already in one of the slots
  const getAssignedSlot = (gameId) => {
    return slots.findIndex(s => s && String(s.gameId) === String(gameId));
  };

  return (
    <section className="top-five-section" aria-label="Favorite Games Showcase">
      {/* Header */}
      <div className="top-five-header stitch-shelf-header">
        <h2 className="stitch-shelf-title font-pixel">Top 5 games</h2>

        <button
          type="button"
          className="top-five-edit-btn font-pixel"
          onClick={() => handleOpenModal(0)}
          title="Edit Top 5 games"
        >
          <Edit2 size={13} />
          <span>Edit Top 5</span>
        </button>
      </div>

      {/* 5 Slots Grid */}
      <div className="top-five-grid">
        {slots.map((game, index) => {
          const rank = index + 1;

          if (game) {
            return (
              <div
                key={`slot-${index}`}
                className="top-five-card top-five-card--filled group"
              >
                {/* Rank Badge */}
                <span className="top-five-rank-badge">
                  #{rank}
                </span>

                {/* Quick Hover Actions */}
                <div className="top-five-hover-actions">
                  <button
                    type="button"
                    className="top-five-action-icon-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      handleOpenModal(index);
                    }}
                    title="Change game"
                  >
                    <Edit2 size={12} />
                  </button>
                  <button
                    type="button"
                    className="top-five-action-icon-btn top-five-action-icon-btn--danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      if (onRemoveTopGame) onRemoveTopGame(index);
                    }}
                    title="Remove from Top 5"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                {/* Cover Image */}
                {game.gameImage ? (
                  <img
                    src={game.gameImage}
                    alt={game.gameName}
                    className="top-five-cover-img"
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-600">
                    <Gamepad2 size={28} />
                  </div>
                )}

                {/* Scrim Overlay & Title Link */}
                <Link
                  to={`/game/${game.gameId}`}
                  className="top-five-card-scrim text-left"
                >
                  <div className="top-five-game-title" title={game.gameName}>
                    {game.gameName}
                  </div>
                  <div className="top-five-game-meta">
                    {game.released ? (
                      <span>{new Date(game.released).getFullYear() || ''}</span>
                    ) : <span>Top Pick</span>}
                    {game.rating > 0 && (
                      <span className="text-amber-400 font-bold">★ {game.rating.toFixed(1)}</span>
                    )}
                  </div>
                </Link>
              </div>
            );
          }

          // Empty Slot
          return (
            <button
              key={`empty-slot-${index}`}
              type="button"
              className="top-five-card top-five-card--empty"
              onClick={() => handleOpenModal(index)}
              title={`Click to add your #${rank} favorite game`}
            >
              <span className="top-five-rank-badge">
                #{rank}
              </span>
              <div className="top-five-empty-plus-icon">
                <Plus size={20} />
              </div>
              <span className="top-five-empty-label">
                Add Game #{rank}
              </span>
            </button>
          );
        })}
      </div>

      {/* ============================================================
          MODAL: Letterboxd-Style Top 5 Games Selector
          ============================================================ */}
      {isModalOpen && (
        <div className="top-five-modal-overlay" onClick={handleCloseModal}>
          <div
            className="top-five-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {/* Modal Header */}
            <div className="top-five-modal-header">
              <div>
                <h3 className="top-five-modal-title font-pixel">Top 5 games</h3>
                <p className="top-five-modal-desc">
                  Curate your 5 all-time favorite games to showcase on your profile.
                </p>
              </div>
              <button
                type="button"
                className="top-five-modal-close-btn"
                onClick={handleCloseModal}
              >
                <X size={20} />
              </button>
            </div>

            {/* Slot Preview Pills */}
            <div className="top-five-slot-selector">
              {slots.map((s, idx) => {
                const isActive = activeSlot === idx;
                return (
                  <div
                    key={`pill-${idx}`}
                    className={`top-five-slot-pill ${isActive ? 'top-five-slot-pill--active' : ''}`}
                    onClick={() => setActiveSlot(idx)}
                  >
                    <span className="top-five-slot-pill-num">#{idx + 1}</span>
                    <span className="top-five-slot-pill-name">
                      {s ? s.gameName : 'Empty'}
                    </span>
                    {s && (
                      <span
                        className="top-five-slot-pill-clear"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onRemoveTopGame) onRemoveTopGame(idx);
                        }}
                        title="Remove game"
                      >
                        <X size={12} />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Notification / Toast Banner */}
            {notice && (
              <div className="px-5 py-2 bg-emerald-950/80 border-b border-emerald-500/30 text-emerald-300 font-mono text-xs flex items-center gap-2">
                <Check size={14} />
                <span>{notice}</span>
              </div>
            )}

            {/* Search Input & Source Switcher */}
            <div className="top-five-search-wrapper">
              <div className="top-five-input-box">
                <Search size={16} className="top-five-input-icon" />
                <input
                  type="text"
                  className="top-five-search-input"
                  placeholder={`Search game for Slot #${activeSlot + 1}...`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                />
                {query && (
                  <button
                    type="button"
                    className="top-five-input-clear"
                    onClick={() => setQuery('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="top-five-source-tabs">
                <button
                  type="button"
                  className={`top-five-source-tab ${activeTab === 'search' ? 'top-five-source-tab--active' : ''}`}
                  onClick={() => setActiveTab('search')}
                >
                  Game Catalog
                </button>
                <button
                  type="button"
                  className={`top-five-source-tab ${activeTab === 'library' ? 'top-five-source-tab--active' : ''}`}
                  onClick={() => setActiveTab('library')}
                >
                  From Your Archive ({libraryGames.length})
                </button>
              </div>
            </div>

            {/* Results / List Body */}
            <div className="top-five-modal-body">
              {/* Tab 1: RAWG Search Tab */}
              {activeTab === 'search' && (
                <>
                  {loadingSearch ? (
                    <div className="top-five-empty-results flex items-center justify-center gap-2 py-8">
                      <Loader2 size={18} className="animate-spin text-arcade-crimson" />
                      <span>Searching database...</span>
                    </div>
                  ) : searchResults.length > 0 ? (
                    searchResults.map((game) => {
                      const assignedIdx = getAssignedSlot(game.id);
                      const isAssigned = assignedIdx !== -1;
                      return (
                        <div key={game.id} className="top-five-game-row">
                          <div className="top-five-game-row-thumb">
                            <GamePoster sizes="48px" game={game} alt={game.name} />
                          </div>
                          <div className="top-five-game-row-info">
                            <div className="top-five-game-row-title">{game.name}</div>
                            <div className="top-five-game-row-meta">
                              {game.released && <span>{new Date(game.released).getFullYear()}</span>}
                              {game.rating > 0 && <span className="text-amber-400">★ {game.rating.toFixed(1)}</span>}
                              {game.genres?.[0]?.name && <span>• {game.genres[0].name}</span>}
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`top-five-assign-btn ${isAssigned ? 'top-five-assign-btn--selected' : ''}`}
                            onClick={() => handleSelectGame(game)}
                          >
                            {isAssigned ? (
                              <>
                                <Check size={12} />
                                <span>#{assignedIdx + 1}</span>
                              </>
                            ) : (
                              <>
                                <Plus size={12} />
                                <span>Set as #{activeSlot + 1}</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })
                  ) : query.trim() ? (
                    <div className="top-five-empty-results">
                      No games found for "{query}". Try another title!
                    </div>
                  ) : (
                    <div className="top-five-empty-results">Search for a game to add to your top five.</div>
                  )}
                </>
              )}

              {/* Tab 2: From Your Archive */}
              {activeTab === 'library' && (
                <>
                  {libraryGames.length === 0 ? (
                    <div className="top-five-empty-results py-8">
                      <Gamepad2 size={32} className="mx-auto mb-2 opacity-50" />
                      <p>You haven't logged any games yet.</p>
                      <p className="text-[11px] mt-1 text-slate-400">
                        Switch to "Game Catalog" above to search and add any game!
                      </p>
                    </div>
                  ) : (
                    libraryGames.map((game) => {
                      const id = game.gameId || game.id;
                      const name = game.gameName || game.name;
                      const image = game.gameImage || game.background_image;
                      const assignedIdx = getAssignedSlot(id);
                      const isAssigned = assignedIdx !== -1;

                      return (
                        <div key={id} className="top-five-game-row">
                          <div className="top-five-game-row-thumb">
                            {image ? (
                              <img src={image} alt="" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-500">
                                <Gamepad2 size={20} />
                              </div>
                            )}
                          </div>
                          <div className="top-five-game-row-info">
                            <div className="top-five-game-row-title">{name}</div>
                            <div className="top-five-game-row-meta">
                              {game.rating > 0 && <span className="text-amber-400">★ {formatRating(game.rating)}</span>}
                              <span className="text-slate-400">From Archive</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`top-five-assign-btn ${isAssigned ? 'top-five-assign-btn--selected' : ''}`}
                            onClick={() => handleSelectGame({ id, name, background_image: image, rating: game.rating })}
                          >
                            {isAssigned ? (
                              <>
                                <Check size={12} />
                                <span>#{assignedIdx + 1}</span>
                              </>
                            ) : (
                              <>
                                <Plus size={12} />
                                <span>Set as #{activeSlot + 1}</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })
                  )}
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="top-five-modal-footer">
              <span className="font-mono text-xs text-slate-gray">
                Editing Slot #{activeSlot + 1}
              </span>
              <button
                type="button"
                className="top-five-modal-done-btn font-pixel"
                onClick={handleCloseModal}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
