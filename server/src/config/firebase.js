import admin from 'firebase-admin';

let firebaseAuth = null;
let attempted = false;

/**
 * Firebase is used only to verify "Sign in with Google" ID tokens.
 * Data lives in PostgreSQL (Neon) and files in Cloudflare R2.
 */
export function initFirebase() {
  if (!attempted) {
    attempted = true;
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    // Hosting dashboards differ: accept the key with or without surrounding quotes, and with \n written out.
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n');
    if (projectId && clientEmail && privateKey) {
      try {
        const app = admin.apps.length
          ? admin.app()
          : admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }), projectId });
        firebaseAuth = admin.auth(app);
      } catch {
        console.error('[Firebase] Google sign-in credentials could not be loaded.');
      }
    }
  }
  return { isFirebaseEnabled: Boolean(firebaseAuth), auth: firebaseAuth };
}
