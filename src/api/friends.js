import { AVATAR_COLORS } from '../utils/avatarColors.js';
import { formatRating } from '../utils/rating.js';
import { archiveView, resolveIds } from './gameIds';
import { db } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs,
  onSnapshot,
  setDoc,
  runTransaction,
  serverTimestamp,
  deleteDoc, 
  query, 
  limit,
  where
} from 'firebase/firestore';
import { fetchAllUserData, fetchUserCollection } from './db';

let lastFriendNetworkError = null;
export function getLastFriendNetworkError() {
  return lastFriendNetworkError;
}

// ============================================================================
// NO MORE FAKE ARCHIVISTS — Only real users from Firestore & Local Storage
// Automatically purges obsolete mock/dummy accounts from previous sessions
// ============================================================================
const DUMMY_UID_PREFIXES = ['CP-8849', 'CP-4102', 'CP-3310', 'CP-7741', 'arch-'];
const DUMMY_USERNAMES = ['alexvance_99', 'chronoarchivist', 'pixelpaladin', 'retrokitsune'];

function isDummyUser(u) {
  if (!u) return true;
  const uid = String(u.uid || u.id || '');
  const username = String(u.username || u.user || '').toLowerCase();
  if (DUMMY_UID_PREFIXES.some(prefix => uid.startsWith(prefix))) return true;
  if (DUMMY_USERNAMES.includes(username)) return true;
  return false;
}

// Clean local storage of old dummy or duplicate users
export function purgeDuplicateAndDummyAccounts() {
  try {
    const raw = localStorage.getItem('cp_all_registered_users');
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];

    const seenUids = new Set();
    const seenUsernames = new Set();
    const cleaned = [];

    for (const u of list) {
      if (!u || !u.uid) continue;
      if (isDummyUser(u)) continue;

      const normUsername = (u.username || '').toLowerCase();
      if (seenUids.has(u.uid) || (normUsername && seenUsernames.has(normUsername))) {
        continue;
      }

      seenUids.add(u.uid);
      if (normUsername) seenUsernames.add(normUsername);
      cleaned.push(toPublicUser(u));
    }

    localStorage.setItem('cp_all_registered_users', JSON.stringify(cleaned));
    return cleaned;
  } catch {
    return [];
  }
}

// Run cleanup immediately on module load
try {
  purgeDuplicateAndDummyAccounts();
} catch {}

// Helper: Local Storage getter/setter
function getLocal(key, defaultVal = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultVal;
  } catch {
    return defaultVal;
  }
}

function setLocal(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function toPublicUser(user, uid = user?.uid) {
  if (!user || !uid) return null;
  return {
    uid,
    displayName: user.displayName || user.username || '',
    username: user.username || '',
    usernameLower: user.usernameLower || user.username?.toLowerCase() || '',
    avatarColor: user.avatarColor,
    avatar: user.avatar,
    pfp: user.pfp,
    createdAt: user.createdAt
  };
}

// ============================================================================
// SEARCH USERS BY USERNAME OR DISCOVER COMMUNITY
// ============================================================================
async function directoryProfiles(count, search = '') {
  const directory = await getDocs(query(collection(db, 'usernames'), limit(count)));
  const matches = directory.docs.map(entry => entry.data())
    .filter(user => user.uid && user.username?.toLowerCase().includes(search) && !isDummyUser(user));
  return Promise.all(matches.map(async entry => {
    try {
      const profile = await getDoc(doc(db, 'users', entry.uid));
      if (profile.exists()) return toPublicUser(profile.data(), entry.uid);
    } catch { /* Legacy mixed-visibility profiles expose only their directory entry. */ }
    return { uid: entry.uid, username: entry.username };
  }));
}

export async function searchArchivists(queryStr) {
  const q = (queryStr || '').trim().replace(/^@+/, '').toLowerCase();
  const resultsMap = new Map();

  // 1. Search local cached registered users (purging dummies)
  const localRegistered = purgeDuplicateAndDummyAccounts();
  localRegistered.forEach((u) => {
    if (u && u.uid && !isDummyUser(u)) {
      const matchUser = !q || (u.username && u.username.toLowerCase().includes(q));
      if (matchUser && !resultsMap.has(u.uid)) {
        resultsMap.set(u.uid, toPublicUser(u));
      }
    }
  });

  lastFriendNetworkError = null;
  try {
    const users = await directoryProfiles(100, q);
    users.forEach(user => resultsMap.set(user.uid, user));
  } catch (error) {
    lastFriendNetworkError = error.code || 'firestore-error';
  }

  // 3. Direct exact lookup via `usernames` collection if query is specific
  if (q) {
    try {
      const unameSnap = await getDoc(doc(db, 'usernames', q));
      if (unameSnap.exists()) {
        const unameData = unameSnap.data();
        const matchedUid = unameData?.uid;
        if (matchedUid && !resultsMap.has(matchedUid)) {
          let mergedUser = { uid: matchedUid, username: unameData.username || q };
          try {
            const userSnap = await getDoc(doc(db, 'users', matchedUid));
            if (userSnap.exists()) {
              mergedUser = toPublicUser(userSnap.data(), matchedUid);
            }
          } catch {}
          if (!isDummyUser(mergedUser)) {
            resultsMap.set(matchedUid, mergedUser);
          }
        }
      }
    } catch {}
  }

  return Array.from(resultsMap.values());
}

// Discover all genuine community members (excluding logged-in user)
export async function getCommunityDiscoverUsers(currentUid = null, maxCount = 50) {
  const allUsers = await searchArchivists('');
  return allUsers
    .filter(u => u.uid && u.uid !== currentUid && !isDummyUser(u))
    .slice(0, maxCount);
}

// ============================================================================
// GET ARCHIVIST PROFILE & FULL ARCHIVE (User ID lookup)
// ============================================================================
async function getArchivistProfileAndArchive(uid) {
  if (!uid) return null;
  const targetUid = uid.trim();

  let profile = null;

  // 1. Check local user cache
  const localUser = getLocal(`cp_user_${targetUid}`);
  if (localUser) {
    profile = toPublicUser(localUser, targetUid);
  }

  // 2. Check Firestore
  try {
    const docRef = doc(db, 'users', targetUid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      profile = toPublicUser({ ...(profile || {}), ...data }, targetUid);
    }
  } catch (e) {
    console.warn("Firestore getArchivistProfileAndArchive notice:", e);
  }

  // 3. Also try looking up by username (search through usernames collection)
  if (!profile) {
    try {
      const usernameSnapshot = await getDocs(query(
        collection(db, 'usernames'),
        where('uid', '==', targetUid),
        limit(1)
      ));
      const usernameData = usernameSnapshot.docs[0]?.data();
      if (usernameData) {
        profile = { uid: targetUid, username: usernameData.username || '' };
      } else {
        const usernameSnap = await getDoc(doc(db, 'usernames', targetUid.toLowerCase()));
        if (usernameSnap.exists()) {
          const realUid = usernameSnap.data().uid;
          const userSnap = await getDoc(doc(db, 'users', realUid));
          profile = userSnap.exists()
            ? toPublicUser(userSnap.data(), realUid)
            : { uid: realUid, username: usernameSnap.data().username || '' };
        }
      }
    } catch (e) {
      console.warn("Username lookup fallback notice:", e);
    }
  }

  if (!profile) return null;

  // Fetch their real archival logs from Firestore subcollections
  let reviews = profile.reviews || {};
  let ratings = profile.ratings || {};
  let statuses = profile.statuses || {};
  let topGames = profile.topGames || {};

  try {
    const userData = await fetchAllUserData(profile.uid || targetUid, {includePlaylist:false});
    if (userData) {
      if (userData.reviews && Object.keys(userData.reviews).length > 0) reviews = { ...reviews, ...userData.reviews };
      if (userData.ratings && Object.keys(userData.ratings).length > 0) ratings = { ...ratings, ...userData.ratings };
      if (userData.statuses && Object.keys(userData.statuses).length > 0) statuses = { ...statuses, ...userData.statuses };
      if (userData.topGames && Object.keys(userData.topGames).length > 0) topGames = { ...topGames, ...userData.topGames };
    }
  } catch (err) {
    console.warn("Could not fetch remote user subcollections:", err);
  }

  // Synthesize detailed chronological activity stream
  const activities = [];

  // Logged games / status
  Object.values(statuses).forEach((s) => {
    // Legacy bookmarks also wrote a status. Only play sessions belong here.
    if (s?.gameName && (s.status === 'playing' || s.status === 'played')) {
      activities.push({
        id: `act-status-${s.gameId}-${s.updatedAt || ''}`,
        type: 'status',
        status: s.status,
        gameId: s.gameId,
        gameName: s.gameName,
        gameImage: s.gameImage,
        timestamp: new Date(s.updatedAt || Date.now()),
        title: s.status === 'playing' ? 'Started Playing' : 'Completed Game'
      });
    }
  });

  // Reviews
  Object.values(reviews).forEach((r) => {
    if (r && r.gameName) {
      activities.push({
        id: `act-rev-${r.id || r.gameId}-${r.createdAt || ''}`,
        type: 'review',
        reviewId: r.id || 'legacy',
        reviewDocId: r.reviewDocId,
        spoiler: !!(r.spoiler || r.containsSpoilers),
        rating: r.rating,
        text: r.text || '',
        gameId: r.gameId,
        gameName: r.gameName,
        gameImage: r.gameImage,
        timestamp: new Date(r.createdAt || Date.now()),
        title: r.rating > 0 ? `Reviewed (${formatRating(r.rating)}/5)` : 'Reviewed'
      });
    }
  });

  // Fetch follower & following counts
  let followersCount = profile.followersCount || 0;
  let followingCount = profile.followingCount || 0;
  try {
    const targetId = profile.uid || targetUid;
    const [follSnap, ingSnap] = await Promise.all([
      getDocs(collection(db, `users/${targetId}/followers`)),
      getDocs(collection(db, `users/${targetId}/following`))
    ]);
    followersCount = follSnap.docs.filter(d => !isDummyUser({ uid: d.id, ...d.data() })).length;
    followingCount = ingSnap.docs.filter(d => !isDummyUser({ uid: d.id, ...d.data() })).length;
  } catch {}

  return {
    ...profile,
    followersCount,
    followingCount,
    reviews,
    ratings,
    statuses,
    topGames,
    activities
  };
}

// ============================================================================
// FOLLOW / UNFOLLOW SYSTEM
// ============================================================================
export async function getFollowing(currentUserId) {
  if (!currentUserId) return {};
  const localKey = `cp_${currentUserId}_following`;
  const localMap = getLocal(localKey, {});

  // Firestore sync (canonical source of truth when online)
  try {
    const collRef = collection(db, `users/${currentUserId}/following`);
    const snap = await getDocs(collRef);
    const freshMap = {};
    snap.forEach((d) => {
      const data = d.data();
      if (!isDummyUser({ uid: d.id, ...data })) {
        freshMap[d.id] = { ...data, uid: d.id };
      }
    });
    setLocal(localKey, freshMap);
    return freshMap;
  } catch {
    // Offline fallback: clean dummy users from local cache
    const cleaned = {};
    Object.entries(localMap).forEach(([k, v]) => {
      if (!isDummyUser({ uid: k, ...v })) cleaned[k] = v;
    });
    return cleaned;
  }
}

export async function getFollowers(currentUserId) {
  if (!currentUserId) return {};
  const localKey = `cp_${currentUserId}_followers`;
  const localMap = getLocal(localKey, {});

  try {
    const collRef = collection(db, `users/${currentUserId}/followers`);
    const snap = await getDocs(collRef);
    const freshMap = {};
    snap.forEach((d) => {
      const data = d.data();
      if (!isDummyUser({ uid: d.id, ...data })) {
        freshMap[d.id] = { ...data, uid: d.id };
      }
    });
    setLocal(localKey, freshMap);
    return freshMap;
  } catch {
    const cleaned = {};
    Object.entries(localMap).forEach(([k, v]) => {
      if (!isDummyUser({ uid: k, ...v })) cleaned[k] = v;
    });
    return cleaned;
  }
}

export async function toggleFollowUser(currentUser, targetUser) {
  if (!currentUser?.uid || !targetUser?.uid) return false;
  if (currentUser.uid === targetUser.uid) return false;

  const sender = currentUser.uid;
  const target = targetUser.uid;
  const following = doc(db, 'users', sender, 'following', target);
  const follower = doc(db, 'users', target, 'followers', sender);
  const receipt = doc(db, 'users', target, 'followReceipts', sender);
  return runTransaction(db, async tx => {
    if ((await tx.get(following)).exists()) {
      tx.delete(following);
      tx.delete(follower);
      return false;
    }
    const notified = (await tx.get(receipt)).exists();
    const row = user => ({
      uid: user.uid, username: user.username, avatar: user.avatar || user.pfp || '',
      followedAt: serverTimestamp()
    });
    tx.set(following, row(targetUser));
    tx.set(follower, row(currentUser));
    if (!notified) {
      tx.set(receipt, {at: serverTimestamp()});
      tx.set(doc(db, 'users', target, 'notifications', sender), {
        id: sender, createdAt: serverTimestamp(), read: false, type: 'follow',
        fromUid: sender, fromUsername: currentUser.username, fromAvatar: row(currentUser).avatar,
        title: 'New Follower', message: currentUser.username + ' started following your game archive!',
        link: '/user/' + sender
      });
    }
    return true;
  });
}

// ============================================================================
// NOTIFICATIONS SYSTEM
// ============================================================================
function isDummyNotification(n) {
  if (!n) return true;
  return isDummyUser({ uid: n.fromUid, username: n.fromUsername });
}

export async function getNotifications(uid) {
  if (!uid) return [];
  const localKey = `cp_${uid}_notifications`;
  let notifs = getLocal(localKey, []).filter(n => !isDummyNotification(n));
  setLocal(localKey, notifs);

  // Firestore sync
  try {
    const collRef = collection(db, `users/${uid}/notifications`);
    const snap = await getDocs(collRef);
    const remoteList = [];
    snap.forEach((d) => {
      const data = { ...d.data(), id: d.id };
      if (data.createdAt?.toDate) data.createdAt = data.createdAt.toDate().toISOString();
      if (!isDummyNotification(data)) {
        remoteList.push(data);
      }
    });

    if (remoteList.length > 0) {
      const map = new Map();
      notifs.forEach(n => map.set(n.id, n));
      remoteList.forEach(n => map.set(n.id, n));
      notifs = Array.from(map.values()).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setLocal(localKey, notifs);
    }
  } catch {}

  return notifs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function markNotificationAsRead(uid, notifId) {
  if (!uid || !notifId) return;
  const localKey = `cp_${uid}_notifications`;
  const existing = getLocal(localKey, []);
  const updated = existing.map(n => (n.id === notifId ? Object.assign({}, n, { read: true }) : n));
  setLocal(localKey, updated);

  try {
    await setDoc(doc(db, `users/${uid}/notifications`, notifId), { read: true }, { merge: true });
  } catch {}
}

export async function markAllNotificationsAsRead(uid) {
  if (!uid) return;
  const localKey = `cp_${uid}_notifications`;
  const existing = getLocal(localKey, []);
  const updated = existing.map(n => Object.assign({}, n, { read: true }));
  setLocal(localKey, updated);

  try {
    const promises = existing.filter(n => !n.read).map(n => 
      setDoc(doc(db, `users/${uid}/notifications`, n.id), { read: true }, { merge: true })
    );
    await Promise.all(promises);
  } catch {}
}

export async function clearAllNotifications(uid) {
  if (!uid) return;
  const localKey = `cp_${uid}_notifications`;
  setLocal(localKey, []);

  try {
    const collRef = collection(db, `users/${uid}/notifications`);
    const snap = await getDocs(collRef);
    await Promise.all(snap.docs.map(d => deleteDoc(doc(db, `users/${uid}/notifications`, d.id))));
  } catch {}
}

// ============================================================================
// AGGREGATE RECENT COMMUNITY REVIEWS (EXCLUDING CURRENT USER)
// ============================================================================
export async function getRecentCommunityReviews(currentUid = null, maxCount = 6) {
  const reviewsList = [];
  const processedUids = new Set();
  const registeredUsers = getLocal('cp_all_registered_users', []).filter(
    u => u && u.uid && u.uid !== currentUid && !isDummyUser(u)
  );

  const collectReviewsForUser = async (targetUid, fallbackMeta = {}) => {
    try {
      const archive = await fetchUserCollection(targetUid,'reviews');
      if (archive) {
        Object.entries(archive).forEach(([reviewDocId,r]) => {
          if (r && r.gameName) {
            reviewsList.push({
              id: r.id || `rev-${targetUid}-${r.gameId}`,
              uid: targetUid,
              user: fallbackMeta.username || 'Archivist',
              avatar: fallbackMeta.avatar || fallbackMeta.pfp || null,
              gameName: r.gameName,
              gameId: r.gameId,
              rating: r.rating || 0,
              text: r.text || '',
              time: r.createdAt ? new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Recently',
              rawTime: r.createdAt ? new Date(r.createdAt).getTime() : 0,
              reviewDocId,
              reviewId: r.id || 'legacy',
              spoiler: !!r.spoiler || !!r.containsSpoilers,
            });
          }
        });
      }
    } catch {}
  };

  // Collect from local cached users in parallel
  registeredUsers.forEach(u => processedUids.add(u.uid));
  await Promise.all(registeredUsers.map(u => collectReviewsForUser(u.uid, u)));

  // Also query Firestore users (up to 20 users) in parallel to pick up any other users' reviews
  try {
    const remoteTasks = [];
    (await directoryProfiles(20)).forEach(uData => {
      const uUid = uData.uid;
      if (!uUid || uUid === currentUid || processedUids.has(uUid) || isDummyUser({ ...uData, uid: uUid })) {
        return;
      }
      processedUids.add(uUid);
      remoteTasks.push(collectReviewsForUser(uUid, uData));
    });
    await Promise.all(remoteTasks);
  } catch {}

  // Sort by newest
  reviewsList.sort((a, b) => b.rawTime - a.rawTime);

  // Return only real community reviews (empty array if no other members have reviewed yet)
  return reviewsList.slice(0, maxCount);
}

// ============================================================================
// AGGREGATE FRIENDS ACTIVITY STREAM
// ============================================================================
// Playlist activity reflects current membership, including removals while viewing the feed.
export function watchProfile(uid, onProfile) {
  let active = true;
  let stop;
  let revision = 0;
  getArchivistProfileAndArchive(uid).then(profile => {
    if (!active) return;
    if (!profile) return onProfile(null);
    function publish(playlist) {
      const activities = [...profile.activities];
      for (const game of Object.values(playlist)) {
        if (!game.gameName) continue;
        activities.push({
          id: 'act-pl-'+game.gameId,
          type: 'playlist',
          gameId: game.gameId,
          gameName: game.gameName,
          gameImage: game.gameImage,
          timestamp: new Date(game.addedAt || 0),
          title: 'Added to Playlist'
        });
      }
      activities.sort((a,b) => b.timestamp - a.timestamp);
      onProfile({...profile,playlist,activities});
    }
    stop = onSnapshot(collection(db,'users',profile.uid,'playlist'), async snapshot => {
      const current = ++revision;
      const rows = Object.fromEntries(snapshot.docs.map(item => [item.id,item.data()]));
      await resolveIds(Object.entries(rows).map(([id,row]) => row.gameId ?? id)).catch(()=>{});
      if (active && current === revision) publish(archiveView(rows));
    }, () => {
      revision++;
      if (active) publish({});
    });
  }).catch(() => { if (active) onProfile(null); });
  return () => {
    active = false;
    stop?.();
  };
}

export function watchFriendsFeed(followingMap, onFeed) {
  const byFriend = new Map();
  const stops = Object.keys(followingMap || {}).filter(uid => !isDummyUser({uid})).map(uid =>
    watchProfile(uid, profile => {
      if (!profile) return;
      byFriend.set(profile.uid,profile.activities.map(activity => ({
        ...activity,
        userUid: profile.uid,
        username: profile.username,
        userAvatar: profile.avatar || profile.pfp || '',
        userAvatarColor: profile.avatarColor || AVATAR_COLORS[0]
      })));
      onFeed([...byFriend.values()].flat().sort((a,b) => b.timestamp - a.timestamp));
    })
  );
  return () => stops.forEach(stop => stop());
}
