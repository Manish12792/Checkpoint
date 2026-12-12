import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

export function firebaseStore(projectId) {
  if (!projectId) throw new Error('CATALOG_PROJECT_ID is required for catalogue storage');
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const options = { projectId };
  if (json) {
    try {
      const account = JSON.parse(json);
      if (account.project_id !== projectId) throw new Error();
      options.credential = cert(account);
    } catch {
      throw new Error('Invalid Firebase service account configuration for CATALOG_PROJECT_ID');
    }
  } else if (process.env.VERCEL === '1') {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is required on Vercel');
  }
  const app = getApps().find(a => a.name === 'catalog') || initializeApp(options,'catalog');
  const db = getFirestore(app);
  const data = snap => snap.exists ? snap.data() : null;
  return {
    getMany:async paths=>(await db.getAll(...paths.map(path=>db.doc(path)))).map(data),
    db, auth:getAuth(app), set:(path,value)=>db.doc(path).set(value), get:async path => data(await db.doc(path).get()),
    transaction:work => db.runTransaction(tx => work({
      getMany:async paths=>(await tx.getAll(...paths.map(path=>db.doc(path)))).map(data),
      get:async path => data(await tx.get(db.doc(path))),
      set:(path,value) => tx.set(db.doc(path),value)
    }))
  };
}
