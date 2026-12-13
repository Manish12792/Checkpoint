export function calculateAge(birthDateString) {
  if (!birthDateString) return 0;
  if (typeof birthDateString !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateString)) return 0;
  const birthDate = new Date(birthDateString+'T00:00:00');
  if (!Number.isFinite(birthDate.getTime()) || birthDate.getDate() !== Number(birthDateString.slice(-2))) return 0;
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

export const adultCategories = [
  {slug:'hentai',name:'Hentai'},
  {slug:'sexual-content',name:'Sexual content'},
  {slug:'nudity',name:'Nudity'},
  {slug:'erotic',name:'Erotic'}
];
export const isAdultCategory = slug => adultCategories.some(category=>category.slug===slug);
const tagNames = game => (game.tags || []).map(tag=>String(tag.slug || tag.name || tag).toLowerCase().replace(/[ _]+/g,'-'));
export const hasExplicitTag = game => tagNames(game).some(tag=>['18+','18-plus','18'].includes(tag) || /\b(nsfw|adult|adults|nudity|sexual|hentai|erotic|pornographic)\b/.test(tag));
export function matchesAdultCategory(game,slug) {
  const tags=tagNames(game);
  const adult=tags.some(tag=>['18+','18-plus','18','adults-only'].includes(tag)) ||
    (game.ageRatings || []).some(({rating})=>/\b(18|ao|adults only)\b/i.test(String(rating)));
  return adult && tags.includes(slug);
}

const extraGenres = ['Horror','Survival','Thriller'].map(name=>({
  id:name.toLowerCase(),slug:name.toLowerCase(),name
}));

export function availableGenres(base,user) {
  return canViewMatureContent(user) ? [...base,...extraGenres] : base;
}

export function filterMatureGames(games, user) {
  if (!games || !Array.isArray(games)) return [];
  if (canViewMatureContent(user)) return games;

  return games.filter((game) => {
    if (!game) return false;
    const title = (game.title || game.name || '').trim().toLowerCase();
    if (title === 'project sena') return false;
    if (hasExplicitTag(game)) return false;

    const ratings = [...(game.ageRatings || [])];
    if (game.esrb_rating) ratings.push({board:'ESRB',rating:game.esrb_rating.name || game.esrb_rating.slug});
    let classified = false;
    for (const {board,rating} of ratings) {
      const label = String(rating || '').trim().toLowerCase();
      if (/\b(18|adult|adults|mature|ao)\b/.test(label)) return false;
      if (/esrb|entertainment software rating/i.test(board)) {
        if (/^(m|ao)\b/.test(label)) return false;
        if (/^(ec|early childhood|e|everyone|e10|t|teen)\b/.test(label)) classified = true;
      }
      if (/pegi|pan european/i.test(board) && /^(pegi\s*)?(3|7|12|16)\+?$/.test(label)) classified = true;
    }
    return classified;
  });
}
