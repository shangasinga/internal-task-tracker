import * as admin from 'firebase-admin';

let initialized = false;

/** Idempotent Admin SDK init for all Cloud Functions. */
export function getAdmin(): typeof admin {
  if (!initialized) {
    admin.initializeApp();
    initialized = true;
  }
  return admin;
}

export function getDb(): admin.firestore.Firestore {
  return getAdmin().firestore();
}

export function getAuth(): admin.auth.Auth {
  return getAdmin().auth();
}

export { admin };
