import { AddToList } from './GameLists';
import { memo } from 'react';
import GamePoster from './GamePoster';
import { Link } from 'react-router-dom';
import './GameCard.css';

function GameCard({
  game,
  rating,
  isLiked,
  onLike,
  status,
  onStatusChange,
  onPlaylistToggle,
  isInPlaylist,
  showRating = true
}) {
  const imageUrl = game.background_image || game.gameImage || null;
  const bookmarked = isInPlaylist ?? (status === 'want-to-play');
  const name = game.name || game.gameName;
  const id = game.id || game.gameId;
  const year = game.released?.split('-')[0];
  const developer = game.developers?.[0]?.name;
  const genres = game.genres?.map((g) => g.name || g).slice(0, 2);
  const displayRating = rating > 0 ? rating.toFixed(1) : (game.rating ? Number(game.rating).toFixed(1) : null);

  const getStatusBadge = () => {
    if (status === 'playing') {
      return <span className="font-retro-badge text-status-playing text-[8px] font-bold">Playing</span>;
    }
    if (status === 'played') {
      return <span className="font-retro-badge text-status-played text-[8px] font-bold">Played</span>;
    }
    if (status === 'want-to-play' || isInPlaylist) {
      return <span className="font-retro-badge text-arcade-crimson text-[8px] font-bold">Want</span>;
    }
    return null;
  };

  return (
    <div className="stitch-game-card group">
      {/* 3:4 Image Wrapper */}
      <div className="stitch-card-image-wrapper aspect-[3/4]">
        <Link to={`/game/${id}`} className="stitch-card-image-link">
          <GamePoster game={game} alt={name} className="stitch-card-image" loading="lazy" />
          <div className="stitch-card-scrim"></div>
        </Link>

        {/* Metacritic Pill Top-Right */}
        {game.metacritic ? (
          <div
            className={`stitch-card-metacritic font-retro-badge ${
              game.metacritic >= 75
                ? 'stitch-metacritic--high'
                : game.metacritic >= 50
                ? 'stitch-metacritic--med'
                : 'stitch-metacritic--low'
            }`}
            title={`Metacritic: ${game.metacritic}`}
          >
            {game.metacritic}
          </div>
        ) : null}

        {/* Year Pill Top-Left (if no Metacritic or alongside) */}
        {year && !game.metacritic && (
          <div className="stitch-card-year font-mono text-[9px]">
            {year}
          </div>
        )}

        {/* Hover Quick-Action Dock */}
        {(onLike || onStatusChange || onPlaylistToggle) && (
          <div className="stitch-card-action-dock">
            {/* Want / Playlist */}
            <button
              type="button"
              className={`stitch-card-dock-btn ${bookmarked ? 'stitch-card-dock-btn--active' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (onPlaylistToggle) onPlaylistToggle(id, game);
                else if (onStatusChange) onStatusChange(id, 'want-to-play', game);
              }}
              aria-pressed={bookmarked}
              title={bookmarked ? "In Playlist" : "Add to Playlist"}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M5 3h14v18l-7-4-7 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                <path className="stitch-bookmark-fill" d="M5 3h14v18l-7-4-7 4z" fill="currentColor" />
              </svg>
            </button>

            {/* Playing Status */}
            <button
              type="button"
              className={`stitch-card-dock-btn ${status === 'playing' ? 'stitch-card-dock-btn--playing' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (onStatusChange) onStatusChange(id, status === 'playing' ? '' : 'playing', game);
              }}
              aria-pressed={status === 'playing'}
              title={status === 'playing' ? "Remove from Currently Playing" : "Mark as Playing"}
            >
              <span className="material-symbols-outlined text-[15px]">sports_esports</span>
            </button>

            <AddToList compact game={game} />
            {/* Like Heart */}
            <button
              type="button"
              className={`stitch-card-dock-btn ${isLiked ? 'stitch-card-dock-btn--liked' : ''}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (onLike) onLike(id, name, imageUrl);
              }}
              aria-pressed={!!isLiked}
              title={isLiked ? "Unlike" : "Like"}
            >
              <span className="material-symbols-outlined text-[15px]" style={isLiked ? { fontVariationSettings: "'FILL' 1" } : {}}>
                {isLiked ? 'favorite' : 'favorite_border'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Card Info Details */}
      <div className="stitch-card-details">
        <div>
          <Link to={`/game/${id}`} className="stitch-card-title-link">
            <h3 className="stitch-card-title font-pixel" title={name}>
              {name}
            </h3>
          </Link>
          <div className="stitch-card-sub font-mono">
            {developer ? `${developer} • ` : ''}{genres && genres.length > 0 ? genres[0] : 'Game'}{year ? ` • ${year}` : ''}
          </div>
        </div>

        {/* Footer with Rating and Status */}
        <div className="stitch-card-footer">
          {displayRating && showRating ? (
            <div className="stitch-card-rating">
              <span className="material-symbols-outlined text-[13px] text-amber-rating" style={{ fontVariationSettings: "'FILL' 1" }}>
                star
              </span>
              <span className="font-retro-badge text-[9px]">{displayRating} {rating > 0 ? '· You' : '· ' + game.ratingSource}</span>
            </div>
          ) : (
            <div className="stitch-card-rating">
              <span className="font-mono text-[10px] text-slate-gray">Unrated</span>
            </div>
          )}

          {getStatusBadge()}
        </div>
      </div>
    </div>
  );
}

export default memo(GameCard);
