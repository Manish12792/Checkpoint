import { AVATAR_COLORS } from '../utils/avatarColors.js';
import { archiveView, gameId, idVersion, resolveIds, subscribeIds } from '../api/gameIds';
import { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import { auth } from '../config/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { getUserProfile } from '../api/auth';
import { fetchUserCollection, saveUserData, removeUserData } from '../api/db';
import { 
  getFollowing, 
  getFollowers, 
  toggleFollowUser, 
  getNotifications, 
  markNotificationAsRead, 
  markAllNotificationsAsRead, 
  clearAllNotifications
} from '../api/friends';


export function useUser() {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setLoadingAuth(true);
        setUser(null);
        try {
          let profile = await getUserProfile(firebaseUser.uid);
          if (auth.currentUser?.uid !== firebaseUser.uid) return;
          if (!profile) {
            profile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              username: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Gamer',
              avatarColor: AVATAR_COLORS[0],
              createdAt: new Date().toISOString()
            };
          }
          setUser(profile);
        } catch (e) {
          if (auth.currentUser?.uid !== firebaseUser.uid) return;
          console.error("Failed to load user profile", e);
          const fallback = {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            username: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Gamer',
            avatarColor: AVATAR_COLORS[0],
            createdAt: new Date().toISOString()
          };
          setUser(fallback);
        }
      } else {
        setUser(null);
      }
      setLoadingAuth(false);
    });
    return () => unsubscribe();
  }, []);

  const saveUser = useCallback((userData) => {
    setUser(userData);
  }, []);

  return { user, saveUser, isLoggedIn: user !== null, loadingAuth };
}

function loadLocal(key, defaultVal = {}) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultVal;
  } catch {
    return defaultVal;
  }
}

function saveLocal(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function useArchive(user, collection, localName = collection) {
  const uid = user?.uid;
  const key = 'cp_' + (uid || 'guest') + '_' + localName;
  const slots = collection === 'topGames';
  const [snapshot, setSnapshot] = useState(() => ({key, rows:loadLocal(key)}));
  const latest = useRef(snapshot);
  const identityVersion = useSyncExternalStore(subscribeIds, idVersion);
  const rows = useMemo(()=>archiveView(snapshot.key === key ? snapshot.rows : {}, slots, collection),
    // archiveView also reads the external alias map identified by this version.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot,key,slots,identityVersion,collection]);
  useEffect(() => {
    let active = true;
    const initial = {key, rows:loadLocal(key)};
    latest.current = initial;
    setSnapshot(initial);
    if (uid) fetchUserCollection(uid,collection).then(async remote => {
      await resolveIds(Object.entries(remote).map(([id,r]) => r.gameId ?? id)).catch(()=>{});
      if (!active) return;
      const seenKey = key + '_synced_ids';
      const knownRemote = new Set(loadLocal(seenKey, []));
      const localOnly = Object.fromEntries(Object.entries(initial.rows).filter(([id])=>!knownRemote.has(id)));
      const merged = {...localOnly,...remote};
      saveLocal(seenKey,Object.keys(remote));
      // Preserve edits made while the initial Firestore read was in flight.
      const current = latest.current.rows;
      for (const id of new Set([...Object.keys(initial.rows), ...Object.keys(current)])) {
        if (initial.rows[id] !== current[id]) {
          if (current[id]) merged[id] = current[id]; else delete merged[id];
        }
      }
      latest.current = {key,rows:merged};
      saveLocal(key,merged);
      setSnapshot(latest.current);
    }).catch(()=>{});
    return () => { active=false; };
  }, [uid,key,collection]);

  function write(ref,data,batch) {
    if (!uid || latest.current.key !== key) {
      if (batch?.afterCommit) throw new Error('Account changed');
      return;
    }
    const id = slots ? String(ref) : gameId(ref);
    const next = {...latest.current.rows};
    const matches = slots ? [id] : Object.keys(next).filter(k=>gameId(next[k].gameId ?? k) === id);
    if (data) {
      const dest = matches.includes(id) ? id : matches[0] || id;
      next[dest] = {...data,gameId:gameId(slots ? data.gameId : id)};
      const entry = next[dest];
      saveUserData(uid,collection,dest,entry,batch?.batch ?? batch);
      if (batch?.afterCommit) {
        batch.afterCommit.push(() => {
          if (latest.current.key !== key) return;
          const rows = {...latest.current.rows,[dest]:entry};
          latest.current = {key,rows};
          setSnapshot(latest.current);
          saveLocal(key,rows);
        });
        return;
      }
    } else for (const k of matches) {
      delete next[k];
      removeUserData(uid,collection,k);
    }
    latest.current={key,rows:next};
    setSnapshot(latest.current);
    saveLocal(key,next);
  }
  return [rows,write];
}

const now = () => new Date().toISOString();
const newest = (rows,field) => Object.values(rows).sort((a,b)=>String(b[field]).localeCompare(String(a[field])));
export function useReviews(user) {
  const [reviews,write]=useArchive(user,'reviews');
  return {reviews,addReview:(id,r,batch)=>write(id,{...r,id:reviews[gameId(id)]?.id || 'review_'+gameId(id)+'_'+Date.now(),createdAt:now()},batch),
    removeReview:id=>write(id,null), getReview:id=>reviews[gameId(id)], getAllReviews:()=>newest(reviews,'createdAt')};
}
export function useRatings(user) {
  const [ratings,write]=useArchive(user,'ratings');
  const values=Object.values(ratings);
  return {ratings,setRating:(id,rating,gameName,gameImage,batch)=>write(id,rating ? {rating,gameName,gameImage,ratedAt:now()} : null,batch),
    removeRating:id=>write(id,null),getRating:id=>ratings[gameId(id)]?.rating || 0,
    getAverageRating:()=>values.length ? values.reduce((sum,r)=>sum+r.rating,0)/values.length : 0};
}
export function useLikes(user) {
  const [likes,write]=useArchive(user,'likes');
  return {likes,isLiked:id=>!!likes[gameId(id)],toggleLike:(id,gameName,gameImage)=>write(id,likes[gameId(id)]?null:{gameName,gameImage,likedAt:now()})};
}
export function usePlaylist(user) {
  const [playlist,write]=useArchive(user,'playlist');
  return {playlist,addToPlaylist:(id,data)=>write(id,{...data,addedAt:now()}),removeFromPlaylist:id=>write(id,null),
    isInPlaylist:id=>!!playlist[gameId(id)],getPlaylistItems:()=>newest(playlist,'addedAt')};
}
export function useGameStatus(user) {
  const [statuses,write]=useArchive(user,'statuses');
  const by=status=>newest(statuses,'updatedAt').filter(r=>r.status===status);
  return {statuses,setGameStatus:(id,status,gameName,gameImage,batch)=>write(id,status?{status,gameName,gameImage,updatedAt:now()}:null,batch),
    removeGameStatus:id=>write(id,null),getGameStatus:id=>statuses[gameId(id)]?.status,getGamesByStatus:by,
    getStats:()=>({playing:by('playing').length,played:by('played').length,wantToPlay:by('want-to-play').length,total:Object.keys(statuses).length})};
}
export function useTopGames(user) {
  const [topGames,write]=useArchive(user,'topGames','top_games');
  return {topGames,removeTopGame:slot=>write(slot,null),setTopGame:(slot,g)=>write(slot,{
    slot:Number(slot),gameId:gameId(g.id || g.gameId),gameName:g.name || g.gameName,gameImage:g.background_image || g.gameImage || '',
    rating:g.rating || 0,released:g.released || '',genres:g.genres || [],updatedAt:now()
  })};
}

export function useFriends(user) {
  const [following, setFollowing] = useState({});
  const [followers, setFollowers] = useState({});
  const [loadingFriends, setLoadingFriends] = useState(true);

  const loadFriendData = useCallback(async () => {
    const uid = user?.uid || 'guest';
    try {
      const [followingMap, followersMap] = await Promise.all([
        getFollowing(uid),
        getFollowers(uid)
      ]);
      setFollowing(followingMap || {});
      setFollowers(followersMap || {});

    } catch (err) {
      console.warn("Error loading friend data:", err);
    } finally {
      setLoadingFriends(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadFriendData();
  }, [loadFriendData]);

  const toggleFollow = useCallback(async (targetUser) => {
    const current = user || {
      uid: 'guest',
      username: 'Guest Archivist',
      avatar: ''
    };
    const nowFollowing = await toggleFollowUser(current, targetUser);
    await loadFriendData();
    return nowFollowing;
  }, [user, loadFriendData]);

  const isFollowing = useCallback((targetUid) => {
    if (!targetUid) return false;
    return !!following[targetUid];
  }, [following]);

  return {
    following,
    followers,
    followingCount: Object.keys(following).length,
    followersCount: Object.keys(followers).length,
    loadingFriends,
    toggleFollow,
    isFollowing,
    refreshFriends: loadFriendData
  };
}

export function useNotifications(user) {
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(true);

  const loadNotifs = useCallback(async () => {
    const uid = user?.uid || 'guest';
    try {
      const list = await getNotifications(uid);
      setNotifications(list || []);
    } catch (e) {
      console.warn("Error loading notifications:", e);
    } finally {
      setLoadingNotifs(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    loadNotifs();
  }, [loadNotifs]);

  const unreadCount = notifications.filter(n => !n.read).length;

  const markRead = useCallback(async (notifId) => {
    const uid = user?.uid || 'guest';
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, read: true } : n));
    await markNotificationAsRead(uid, notifId);
  }, [user?.uid]);

  const markAllRead = useCallback(async () => {
    const uid = user?.uid || 'guest';
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    await markAllNotificationsAsRead(uid);
  }, [user?.uid]);

  const clearAll = useCallback(async () => {
    const uid = user?.uid || 'guest';
    setNotifications([]);
    await clearAllNotifications(uid);
  }, [user?.uid]);

  return {
    notifications,
    unreadCount,
    loadingNotifs,
    markRead,
    markAllRead,
    clearAll,
    refreshNotifications: loadNotifs
  };
}
