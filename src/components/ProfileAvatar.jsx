import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';

export default function ProfileAvatar({uid, saved, name, className, initialClassName}) {
  const [current, setCurrent] = useState(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), snapshot => {
      if (!snapshot.exists() && snapshot.metadata.fromCache) return;
      const profile = snapshot.data();
      setCurrent({uid, image: profile?.avatar ?? profile?.pfp ?? profile?.avatarUrl ?? ''});
    }, () => setCurrent(null));
  }, [uid]);

  const image = current && current.uid === uid ? current.image : saved;
  return image
    ? <img src={image} alt={name} className={className} />
    : <span className={initialClassName}>{name?.[0]?.toUpperCase() || 'U'}</span>;
}
