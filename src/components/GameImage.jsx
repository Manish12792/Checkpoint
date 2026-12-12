import { useState } from 'react';
export default function GameImage({src,fallback,alt='',imageRef,...props}) {
  const [failed,setFailed]=useState([]);
  const url=[src,fallback].flat().find(x=>x && !failed.includes(x));
  if (!url) return <span ref={imageRef} className={props.className || 'stitch-card-placeholder'} role="img" aria-label={alt || 'Artwork unavailable'}>🎮</span>;
  return <img ref={imageRef} {...props} src={url} alt={alt} onError={()=>setFailed(prev=>[...prev,url])} />;
}
