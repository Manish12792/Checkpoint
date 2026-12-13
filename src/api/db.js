import { archiveView, resolveIds } from './gameIds';
import { db } from '../config/firebase';
import { doc, setDoc, collection, getDocs, deleteDoc, writeBatch } from 'firebase/firestore';

export function saveArchiveBatch(stage) {
  const batch = writeBatch(db);
  stage(batch);
  return batch.commit().catch(error => console.warn('Firestore journal save failed:', error));
}

export function saveUserData(uid, collectionName, docId, data, batch) {
  const docRef = doc(db, `users/${uid}/${collectionName}`, String(docId));
  if (batch) {
    batch.set(docRef, data, { merge: true });
    return;
  }
  return setDoc(docRef, data, { merge: true }).catch(error => {
    console.warn(`Firestore save to ${collectionName} failed:`, error);
  });
}

export async function removeUserData(uid, collectionName, docId) {
  try {
    const docRef = doc(db, `users/${uid}/${collectionName}`, String(docId));
    await deleteDoc(docRef);
  } catch (error) {
    console.warn(`Firestore remove from ${collectionName} failed:`, error);
  }
}

export async function fetchUserCollection(uid, collectionName) {
  try {
    const collRef = collection(db, `users/${uid}/${collectionName}`);
    const snapshot = await getDocs(collRef);
    const data = {};
    snapshot.forEach((docSnap) => {
      data[docSnap.id] = docSnap.data();
    });
    return data;
  } catch (error) {
    console.warn(`Firestore fetch ${collectionName} error:`, error);
    throw error;
  }
}

export async function fetchAllUserData(uid) {
  try {
    const [reviews, ratings, likes, playlist, statuses, topGames] = await Promise.all([
      fetchUserCollection(uid, 'reviews'),
      fetchUserCollection(uid, 'ratings'),
      fetchUserCollection(uid, 'likes'),
      fetchUserCollection(uid, 'playlist'),
      fetchUserCollection(uid, 'statuses'),
      fetchUserCollection(uid, 'topGames')
    ]);
    const raw = { reviews, ratings, likes, playlist, statuses, topGames };
    await resolveIds(Object.values(raw).flatMap(rows=>Object.entries(rows).map(([k,r])=>r.gameId ?? k))).catch(()=>{});
    return Object.fromEntries(Object.entries(raw).map(([name,rows])=>[name,archiveView(rows,name==='topGames')]));

  } catch (error) {
    console.warn("Firestore fetchAllUserData error:", error);
    return { reviews: {}, ratings: {}, likes: {}, playlist: {}, statuses: {}, topGames: {} };
  }
}
