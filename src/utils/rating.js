export function formatRating(value) {
  const score = typeof value === 'string' && value.trim() ? Number(value) : value;
  return Number.isFinite(score) ? score.toFixed(1) : '—';
}

export function completedGameRating(id, ratings, reviews) {
  const score = Number(ratings?.[id]?.rating ?? reviews?.[id]?.rating);
  return score > 0 && score <= 5 ? score : null;
}
