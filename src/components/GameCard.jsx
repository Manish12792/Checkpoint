import { GameScore, MetacriticScore } from './CatalogScores';
import { AddToList } from './GameLists';
import { memo } from 'react';
import { Play, Bookmark, Heart } from 'lucide-react';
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
  showRating = true,
  personalOnly = false
}) {
  const imageUrl = game.background_image || game.gameImage || null;
  const bookmarked = isInPlaylist ?? (status === 'want-to-play');
  const name = game.name || game.gameName;
  const id = game.id || game.gameId;
  const year = game.released?.split('-')[0];
  const genre = game.genres?.[0];
  const category = genre?.name || genre || game.developers?.[0]?.name;

  const getStatusBadge = () => {
    if (status === 'playing') {
      return <span className="text-status-playing font-bold">Playing</span>;
    }
    if (status === 'played') {
      return <span className="text-status-played font-bold">Played</span>;
    }
    if (status === 'want-to-play' || isInPlaylist) {
      return <span className="text-accent" role="img" aria-label="In playlist" title="In playlist">
        <Bookmark size={17} fill="currentColor" aria-hidden="true" />
      </span>;
    }
    return null;
  };

  const actions = (onLike || onStatusChange || onPlaylistToggle) && (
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
        <Bookmark size={16} fill={bookmarked ? "currentColor" : "none"} aria-hidden="true" />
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
        <Play size={16} aria-hidden="true" />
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
        <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className="stitch-game-card">
      {/* 3:4 Image Wrapper */}
      <div className="stitch-card-image-wrapper aspect-[3/4]">
        <Link to={`/game/${id}`} className="stitch-card-image-link">
          <GamePoster game={game} alt={name} className="stitch-card-image" loading="lazy" />
        </Link>

        {!personalOnly && <MetacriticScore score={game.metacritic} />}
        {actions}
      </div>

      <div className="stitch-card-body">
        <Link to={`/game/${id}`} className="stitch-card-title-link">
          <h3 className="stitch-card-title" title={name}>{name}</h3>
        </Link>
        {(category || year) && <div className="stitch-card-sub">
          {category && <span className="truncate" title={category}>{category}</span>}
          {year && <span>{category && ' · '}{year}</span>}
        </div>}
        <div className="stitch-card-footer">
          {showRating && (!personalOnly || rating > 0) && <GameScore game={game} personalRating={rating} showSource={!personalOnly} />}
          {getStatusBadge()}
        </div>
      </div>
    </div>
  );
}

export default memo(GameCard);
