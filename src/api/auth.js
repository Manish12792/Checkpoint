import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  setPersistence, 
  browserLocalPersistence, 
  browserSessionPersistence,
  updateProfile,
  deleteUser
} from 'firebase/auth';
import { auth, db } from '../config/firebase';
import { doc, getDoc, setDoc, updateDoc, runTransaction, deleteField } from 'firebase/firestore';

const PUBLIC_PROFILE_FIELDS = ['username', 'usernameLower', 'avatarColor', 'avatar', 'pfp', 'createdAt'];
const PRIVATE_PROFILE_FIELDS = ['email', 'birthDate', 'showMatureContent'];

function selectFields(data, fields) {
  return Object.fromEntries(fields
    .filter((field) => data[field] !== undefined)
    .map((field) => [field, data[field]]));
}

function getLocalUserProfile(uid) {
  try {
    const raw = localStorage.getItem(`cp_user_${uid}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveLocalUserProfile(uid, data) {
  try {
    const publicData = {uid, ...selectFields(data, PUBLIC_PROFILE_FIELDS)};
    localStorage.setItem(`cp_user_${uid}`, JSON.stringify(publicData));
    const allRaw = localStorage.getItem('cp_all_registered_users');
    let all = allRaw ? JSON.parse(allRaw) : [];
    all = all.map(profile => ({uid:profile.uid,...selectFields(profile,PUBLIC_PROFILE_FIELDS)}));
    const idx = all.findIndex(u => u.uid === uid);
    if (idx >= 0) {
      all[idx] = publicData;
    } else {
      all.push(publicData);
    }
    localStorage.setItem('cp_all_registered_users', JSON.stringify(all));
  } catch {}
}

export function formatAuthError(error) {
  if (!error) return 'An unexpected error occurred.';
  const code = error.code || '';
  const message = error.message || '';

  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || message.includes('auth/invalid-credential')) {
    return 'Invalid email or password. Please check your credentials.';
  }
  if (code === 'auth/user-not-found') {
    return 'No account found with this email. Please sign up first.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please log in.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed login attempts. Please try again later.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network connection issue. Please check your internet connection.';
  }
  return message.replace(/^Firebase:\s*/, '').replace(/\s*\(auth\/[^)]+\)\.?$/, '');
}

// ============================================================================
// USERNAME UNIQUENESS CHECK
// ============================================================================
export async function checkUsernameAvailability(username) {
  if (!username || username.trim().length < 3) {
    return { available: false, reason: 'Username must be at least 3 characters' };
  }

  const cleaned = username.trim().toLowerCase();

  // Check local cache first
  try {
    const allRaw = localStorage.getItem('cp_all_registered_users');
    const all = allRaw ? JSON.parse(allRaw) : [];
    const localMatch = all.find(u => u.username && u.username.toLowerCase() === cleaned);
    if (localMatch) {
      return { available: false, reason: 'This username is already taken' };
    }
  } catch {}

  // Check Firestore `usernames` collection (canonical source of truth)
  try {
    const usernameDocRef = doc(db, 'usernames', cleaned);
    const docSnap = await getDoc(usernameDocRef);
    if (docSnap.exists()) {
      return { available: false, reason: 'This username is already taken' };
    }
  } catch (err) {
    console.warn("Firestore username check failed (may be offline):", err);
    // If Firestore is unavailable, we still allow registration
    // The setDoc for the username will fail at registration if there's a conflict
  }

  return { available: true, reason: '' };
}

async function syncUserDocToFirestore(uid, data) {
  if (!uid || !data) return;
  const payload = { ...data, uid };
  if (payload.username && !payload.usernameLower) payload.usernameLower = payload.username.trim().toLowerCase();

  const syncProfile = async (profileData) => {
    const publicData = { ...selectFields(profileData, PUBLIC_PROFILE_FIELDS), uid };
    const privateData = selectFields(profileData, PRIVATE_PROFILE_FIELDS);
    const userRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'account');
    const usernameRef = publicData.usernameLower ? doc(db, 'usernames', publicData.usernameLower) : null;

    await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const oldUsername = userSnap.data()?.usernameLower;
      const usernameSnap = usernameRef ? await transaction.get(usernameRef) : null;
      const oldUsernameRef = oldUsername && oldUsername !== publicData.usernameLower
        ? doc(db, 'usernames', oldUsername)
        : null;
      const oldUsernameSnap = oldUsernameRef ? await transaction.get(oldUsernameRef) : null;

      if (usernameSnap?.exists() && usernameSnap.data().uid !== uid) {
        throw new Error('This username is already taken.');
      }

      const legacyPrivate = selectFields(userSnap.data() || {}, PRIVATE_PROFILE_FIELDS);
      const currentPrivate = Object.keys(legacyPrivate).length ? (await transaction.get(privateRef)).data() : {};
      const accountPatch = {...legacyPrivate,...currentPrivate,...privateData};
      transaction.set(userRef, {
        ...publicData,
        email: deleteField(),
        birthDate: deleteField(),
        showMatureContent: deleteField()
      }, { merge: true });

      if (Object.keys(accountPatch).length > 0) {
        transaction.set(privateRef, accountPatch, { merge: true });
      }

      if (usernameRef) {
        transaction.set(usernameRef, {
          uid,
          username: publicData.username,
          createdAt: usernameSnap?.data()?.createdAt || publicData.createdAt || new Date().toISOString()
        }, { merge: true });
      }

      if (oldUsernameRef && oldUsernameSnap?.exists() && oldUsernameSnap.data().uid === uid) {
        transaction.delete(oldUsernameRef);
      }
    });
  };

  try {
    await syncProfile(payload);
  } catch (error) {
    const hasLargeAvatar = payload.avatar?.startsWith('data:') || payload.pfp?.startsWith('data:');
    if (!hasLargeAvatar) throw error;
    const compact = { ...payload };
    if (compact.avatar?.startsWith('data:')) compact.avatar = '';
    if (compact.pfp?.startsWith('data:')) compact.pfp = '';
    console.warn('Firestore user sync retrying without a large avatar:', error);
    await syncProfile(compact);
  }
}

async function readUserProfileFromFirestore(uid) {
  const userRef = doc(db, 'users', uid);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) return null;

  const publicData = userSnap.data();
  const privateSnap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
  const legacyPrivateData = selectFields(publicData, PRIVATE_PROFILE_FIELDS);
  const privateData = { ...legacyPrivateData, ...(privateSnap.exists() ? privateSnap.data() : {}) };
  const profile = { ...publicData, ...privateData };
  const needsMigration = Object.keys(legacyPrivateData).length > 0
    || !publicData.usernameLower;

  if (needsMigration) await syncUserDocToFirestore(uid, profile);
  return profile;
}

export async function registerUser(email, password, username, birthDate, showMatureContent, avatarColor, avatar = '') {
  try {
    // Double-check username availability before creating account
    const availCheck = await checkUsernameAvailability(username);
    if (!availCheck.available) {
      throw { code: 'username/already-taken', message: availCheck.reason };
    }

    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    try {
      await updateProfile(user, { displayName: username });
    } catch (e) {
      console.warn("Could not update auth display name:", e);
    }

    const userData = {
      uid: user.uid,
      email,
      username: username.trim(),
      usernameLower: username.trim().toLowerCase(),
      birthDate,
      showMatureContent,
      avatarColor,
      avatar: avatar || '',
      pfp: '',
      createdAt: new Date().toISOString()
    };

    try {
      await syncUserDocToFirestore(user.uid, userData);
    } catch (syncError) {
      await deleteUser(user).catch(() => {});
      throw syncError;
    }
    saveLocalUserProfile(user.uid, userData);
    return userData;
  } catch (error) {
    console.error("Error registering user:", error);
    throw error;
  }
}

export async function loginUser(email, password, rememberMe) {
  try {
    const persistenceType = rememberMe ? browserLocalPersistence : browserSessionPersistence;
    await setPersistence(auth, persistenceType);
    
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    let profileData = null;

    try {
      profileData = await readUserProfileFromFirestore(user.uid);
    } catch (firestoreError) {
      console.warn("Firestore error during login (using profile fallback):", firestoreError);
    }

    if (!profileData) {
      // Check local cache or synthesize profile from Firebase Auth user
      const cached = getLocalUserProfile(user.uid);
      profileData = cached || {
        uid: user.uid,
        email: user.email,
        username: user.displayName || user.email?.split('@')[0] || 'Gamer',
        birthDate: '',
        showMatureContent: false,
        avatarColor: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
        avatar: user.photoURL || '',
        pfp: user.photoURL || '',
        createdAt: new Date().toISOString()
      };

      // Best-effort sync to Firestore
      try {
        await syncUserDocToFirestore(user.uid, profileData);
      } catch (e) {
        console.warn("Silent failure syncing fallback user to Firestore:", e);
      }
    }

    saveLocalUserProfile(user.uid, profileData);
    return profileData;
  } catch (error) {
    console.error("Error logging in:", error);
    throw error;
  }
}

export async function logoutUser() {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Error logging out:", error);
    throw error;
  }
}

export async function getUserProfile(uid) {
  if (auth.currentUser?.uid !== uid) return null;
  try {
    const profile = await readUserProfileFromFirestore(uid);
    if (profile) {
      saveLocalUserProfile(uid, profile);
      return profile;
    }
  } catch (error) {
    console.warn("Error fetching user profile from Firestore:", error);
  }

  // Fallback to local cache
  const cached = getLocalUserProfile(uid);
  if (cached) {
    // Self-heal: if this is the signed-in user and their Firestore doc was missing, sync it now
    if (auth.currentUser && auth.currentUser.uid === uid) {
      const synced = {
        ...cached,
        uid,
        usernameLower: (cached.username || '').trim().toLowerCase()
      };
      syncUserDocToFirestore(uid, synced).catch(() => {});
      saveLocalUserProfile(uid, synced);
      return synced;
    }
    return cached;
  }

  // Fallback to auth.currentUser if available
  if (auth.currentUser && auth.currentUser.uid === uid) {
    const uname = auth.currentUser.displayName || auth.currentUser.email?.split('@')[0] || 'Gamer';
    const fallback = {
      uid: auth.currentUser.uid,
      email: auth.currentUser.email,
      username: uname,
      usernameLower: uname.trim().toLowerCase(),
      avatarColor: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
      avatar: auth.currentUser.photoURL || '',
      pfp: '',
      showMatureContent: false,
      createdAt: new Date().toISOString()
    };
    syncUserDocToFirestore(uid, fallback).catch(() => {});
    saveLocalUserProfile(uid, fallback);
    return fallback;
  }

  return null;
}

export async function updateUserProfile(uid, data) {
  const payload = { ...data };
  if (payload.username) {
    payload.username = payload.username.trim();
    payload.usernameLower = payload.username.toLowerCase();
  }

  if (payload.username) {
    await syncUserDocToFirestore(uid, payload);
  } else {
    const privateFields = selectFields(payload, PRIVATE_PROFILE_FIELDS);
    const publicFields = selectFields(payload, PUBLIC_PROFILE_FIELDS);
    if (Object.keys(privateFields).length) await setDoc(doc(db,'users',uid,'private','account'),privateFields,{merge:true});
    if (Object.keys(publicFields).length) await updateDoc(doc(db,'users',uid),publicFields);
  }

  const existing = getLocalUserProfile(uid) || {};
  const updated = { ...existing, ...payload };
  saveLocalUserProfile(uid, updated);
  return updated;
}
