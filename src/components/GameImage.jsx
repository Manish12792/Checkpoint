import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import { artworkImageProps } from './artworkProtection';
export default function GameImage({src,fallback,alt='',imageRef,thumbnail,...props}) {
  const [failed,setFailed]=useState([]);
  const [failedVariant,setFailedVariant]=useState(null);
  const url=[src,fallback].flat().find(x=>x && !failed.includes(x));
  if (!url) return <span ref={imageRef} className={props.className || 'stitch-card-placeholder'} role="img" aria-label={alt || 'Artwork unavailable'}><ImageOff size={20} aria-hidden="true" /></span>;
  const responsive=thumbnail && failedVariant!==url && url.startsWith('https://images.igdb.com/igdb/image/upload/t_cover_big/');
  const srcSet=responsive ? url.replace('/t_cover_big/','/t_cover_small/')+' 90w, '+url+' 264w' : undefined;
  return <img decoding="async" srcSet={srcSet} sizes={responsive ? (props.sizes || '(max-width: 600px) 40vw, 180px') : undefined} ref={imageRef} {...props} {...artworkImageProps} src={url} alt={alt} onError={event=>{
    if (responsive && event.currentTarget.currentSrc!==url) setFailedVariant(url);
    else setFailed(prev=>[...prev,url]);
  }} />;
}
