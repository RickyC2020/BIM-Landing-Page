import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Monitor-mode App Check init: activates only when VITE_FIREBASE_APP_CHECK_SITE_KEY
// is configured so local/unconfigured builds continue working without disruption.
const appCheckSiteKey = String(
  import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY || '',
)
  .trim()
  .replace(/^["']|["']$/g, '');

const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1');

const appCheckGlobal = globalThis as typeof globalThis & {
  __bimAppCheckInitialized?: boolean;
  FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
};

if (
  typeof window !== 'undefined' &&
  appCheckSiteKey &&
  !appCheckGlobal.__bimAppCheckInitialized &&
  (!isLocalhost || import.meta.env.DEV)
) {
  try {
    if (import.meta.env.DEV) {
      // Allows registering a local debug token in Firebase Console → App Check.
      appCheckGlobal.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
    appCheckGlobal.__bimAppCheckInitialized = true;
  } catch {
    // Non-blocking in monitor mode (e.g., duplicate init during HMR).
  }
}

const auth = getAuth(app);
let db: ReturnType<typeof getFirestore>;
try {
  db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
} catch {
  db = getFirestore(app);
}
const storage = getStorage(app, 'gs://supermarket-receipt-bot.firebasestorage.app');
const functions = getFunctions(app, 'us-east4');

export { app, auth, db, storage, functions };
