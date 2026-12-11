import { initializeApp } from '@firebase/app';
import { getAuth, GoogleAuthProvider } from '@firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const isFirebaseClientEnabled = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

let firebaseAuth = null;
let googleProvider = null;

if (isFirebaseClientEnabled) {
  const app = initializeApp(firebaseConfig);
  firebaseAuth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
}

export { firebaseAuth, googleProvider };
