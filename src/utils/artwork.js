// Saved records usually contain only a catalog ID and a legacy image URL.
// Ask the server to resolve those IDs, just as it does for full game records.
export function artworkId(game) {
  const id = game.gameId || game.id;
  return id ? String(id) : null;
}

const formats = {
  hero: ['hero', 'horizontal', 'grid', 'cover', 'logo', 'icon'],
  cover: ['cover', 'grid', 'horizontal', 'hero', 'logo', 'icon'],
};

function selectArtwork(art, kind, failed) {
  for (const format of formats[kind]) {
    const asset = art?.assets?.[format]?.find(item => item.url && !failed.includes(item.url));
    if (asset) return {...asset, format};
  }
  return null;
}

// Undefined is an outstanding request. Null means no verified match.
export function artworkState(kind, primary, alternates, failed = []) {
  if (primary === undefined) return { status: 'pending' };
  if (primary?.denied) return { status: 'unavailable' };
  if (primary === null) return { status: 'catalog' };
  const asset = selectArtwork(primary, kind, failed) || selectArtwork(alternates, kind, failed);
  if (asset) return { status: 'ready', asset };
  if (alternates === undefined) return { status: 'expand' };
  return { status: alternates?.partial ? 'unavailable' : 'catalog' };
}

export function catalogImages(game, kind) {
  return [
    kind === 'hero' && game.hero, game.artwork?.cover, game.background_image,
    game.gameImage, game.coverSources?.igdb, game.coverSources?.rawg,
    game.hero, game.artwork?.hero, game.artwork?.screenshots?.[0],
  ].filter(Boolean);
}
