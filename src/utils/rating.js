export function formatRating(value) {
  const score = typeof value === 'string' && value.trim() ? Number(value) : value;
  return Number.isFinite(score) ? score.toFixed(1) : '—';
}
