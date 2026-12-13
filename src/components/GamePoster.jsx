import { useEffect, useRef, useState } from 'react';
import { getArtwork, getPoster } from '../api/games';
import {hasExplicitTag} from '../utils/age';
import GameImage from './GameImage';

export default function GamePoster({game,kind='cover',...props}) {
  const element = useRef(null);
  const [poster,setPoster] = useState(null);
  const id = game.id;
  const restricted=hasExplicitTag(game);
  const eligible = Boolean(game.externalIds?.steam?.length || game.externalIds?.steamGridDb?.length);
  useEffect(() => {
    if (!eligible || !element.current) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const art = kind==='hero' ? await getArtwork(id,controller.signal,'hero',restricted) : await getPoster(id,controller.signal,restricted);
        if (!controller.signal.aborted) setPoster({id,asset:art?.assets?.[kind]?.[0]});
      } catch { if (!controller.signal.aborted) setPoster({id,asset:null}); }
    };
    if (!window.IntersectionObserver) { load(); return () => controller.abort(); }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); load(); }
    });
    observer.observe(element.current);
    return () => { observer.disconnect(); controller.abort(); };
  },[id,eligible,kind,restricted]);
  if (eligible && poster?.id !== id && !(game.hero || game.artwork?.cover || game.background_image || game.gameImage || game.coverSources?.rawg)) return <span ref={element} className={(props.className || '')+' skeleton'} style={{display:'block',width:'100%',height:'100%'}} aria-label="Loading cover" />;
  const asset = poster?.id === id ? poster.asset : null;
  return <GameImage loading={kind==='hero' ? 'eager' : 'lazy'} thumbnail={kind==='cover'} {...props} imageRef={element} src={asset?.url}
    title={asset ? 'SteamGridDB artwork'+(asset.author?' by '+asset.author:'') : undefined}
    fallback={[kind==='hero' && game.hero,game.artwork?.cover,game.background_image,game.gameImage,game.coverSources?.rawg,game.hero]} />;
}
