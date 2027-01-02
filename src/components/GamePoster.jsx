import { useEffect, useRef, useState } from 'react';
import { getArtwork } from '../api/games';
import { hasExplicitTag } from '../utils/age';
import { artworkId, artworkState, catalogImages } from '../utils/artwork';
import GameImage from './GameImage';
import { artworkImageProps } from './artworkProtection';

export default function GamePoster({ game, kind = 'cover', ...props }) {
  const id = artworkId(game);
  const restricted = hasExplicitTag(game);
  // A reused card must never paint the previous game's resolved URL.
  return <Poster key={JSON.stringify([id, kind, restricted])} game={game} id={id}
    kind={kind} restricted={restricted} {...props} />;
}

function Poster({ game, id, kind, restricted, detailArt, ...props }) {
  const element = useRef(null);
  const [primary, setPrimary] = useState();
  const [alternates, setAlternates] = useState();
  const [failed, setFailed] = useState([]);
  const eager = kind === 'hero' || props.loading === 'eager';
  const art = id ? (detailArt !== undefined ? detailArt : primary) : null;

  useEffect(() => {
    if (!id || detailArt !== undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const result = await getArtwork(id, signal, kind, restricted);
        if (!signal.aborted) setPrimary(result);
      } catch (error) {
        if (!signal.aborted) setPrimary({ partial: true, denied: error.status === 403 });
      }
    }
    let observer;
    if (eager || !window.IntersectionObserver || !element.current) load();
    else {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          observer.disconnect();
          load();
        }
      }, { rootMargin: '150px' });
      observer.observe(element.current);
    }
    return () => { controller.abort(); observer?.disconnect(); };
  }, [id, kind, restricted, eager, detailArt]);

  const { status, asset } = artworkState(kind, art, alternates, failed);
  useEffect(() => {
    if (status !== 'expand') return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const result = await getArtwork(id, signal, 'fallback', restricted);
        if (!signal.aborted) setAlternates(result);
      } catch {
        if (!signal.aborted) setAlternates({ partial: true });
      }
    }
    load();
    return () => controller.abort();
  }, [status, id, restricted]);

  if (status === 'pending' || status === 'expand') {
    return <span ref={element} className={`game-art-loading skeleton ${props.className || ''}`} aria-label="Loading artwork" />;
  }

  const loading = eager ? 'eager' : 'lazy';
  if (asset) {
    const contain = asset.format === 'logo' || asset.format === 'icon';
    return <img decoding="async" loading={loading} alt="" {...props} {...artworkImageProps} key={asset.url}
      style={contain ? {...props.style, objectFit: 'contain'} : props.style}
      src={asset.url} title={'SteamGridDB artwork' + (asset.author ? ' by ' + asset.author : '')}
      onError={() => setFailed(previous => [...previous, asset.url])} />;
  }

  // A failed lookup is not proof that SteamGridDB has no usable artwork.
  if (status === 'unavailable') return <GameImage {...props} />;
  return <GameImage loading={loading} thumbnail={kind === 'cover'} {...props} fallback={catalogImages(game, kind)} />;
}
