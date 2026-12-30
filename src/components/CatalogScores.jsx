import { Star } from 'lucide-react';
import './CatalogScores.css';

export function GameScore({ game, personalRating, size = 13 }) {
  const personal = personalRating > 0;
  const value = personal ? personalRating : game.rating;
  if (value == null || !Number.isFinite(Number(value))) return null;
  const source = personal ? 'You' : game.ratingSource;
  return (
    <span className="catalog-score">
      <Star size={size} fill="currentColor" aria-hidden="true" />
      <strong>{Number(value).toFixed(1)}</strong>
      {source && <span>{source}</span>}
    </span>
  );
}

export function MetacriticScore({ score, spotlight = false }) {
  if (!score) return null;
  return (
    <span className={spotlight ? 'spotlight-metascore' : 'catalog-metascore'}>
      METACRITIC
      <strong className={'metacritic-badge' + (score >= 75 ? ' metacritic-badge--high' : '')}>
        {score}
      </strong>
    </span>
  );
}
