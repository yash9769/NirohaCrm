import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Local development/testing against the Firebase emulators (never set in production builds).
export const useEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';
export function pointAuthAtEmulator(a: Auth): void {
  if (useEmulator) connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
}
pointAuthAtEmulator(auth);
if (useEmulator) connectFirestoreEmulator(db, '127.0.0.1', 8080);
