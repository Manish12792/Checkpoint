export function calculateAge(birthDateString) {
  if (!birthDateString) return 0;
  const birthDate = new Date(birthDateString);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

export function canViewMatureContent(user) {
  if (!user) return false;
  const age = calculateAge(user.birthDate);
  if (age < 18) return false;
  return user.showMatureContent === true;
}

export function filterMatureGames(games, user) {
  if (!games || !Array.isArray(games)) return [];
  if (canViewMatureContent(user)) return games;

  return games.filter((game) => {
    if (!game) return false;
    const esrb = game.esrb_rating;
    if (esrb && (esrb.id === 4 || esrb.id === 5 || esrb.slug === 'mature' || esrb.slug === 'adults-only')) {
      return false;
    }
    if (game.tags && Array.isArray(game.tags)) {
      const hasAdultTag = game.tags.some((t) =>
        ['nsfw', 'nudity', 'sexual-content', 'hentai', 'erotic', 'nsfw-content', 'adult'].includes(t.slug?.toLowerCase())
      );
      if (hasAdultTag) return false;
    }
    return true;
  });
}
