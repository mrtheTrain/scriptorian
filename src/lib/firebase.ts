import { initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate, waitForPendingWrites, type Firestore } from "firebase/firestore";

const env = import.meta.env;

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

/** Reading works without Firebase; sign-in and personal study data need it. */
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export const app: FirebaseApp | null = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth: Auth | null = app ? getAuth(app) : null;
const emulated = import.meta.env.DEV && env.VITE_USE_EMULATORS === "true";
if (emulated && auth) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });

/**
 * A signed-in reader's data is kept on the device too, so notes and plans open and save without a connection
 * (Firestore sends the changes when there is one). Nothing is stored until something is read or written, and
 * signing out deletes it (`forgetSavedData`). Browsers without IndexedDB fall back to memory.
 */
function openStore(a: FirebaseApp): Firestore {
  const canKeep = typeof indexedDB !== "undefined";
  const store = initializeFirestore(a, canKeep ? { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) } : {});
  if (emulated) connectFirestoreEmulator(store, "127.0.0.1", 8085);
  return store;
}
/** The reader's database. It is opened anew after signing out, so use it by this name rather than keep a copy. */
export let db: Firestore | null = app ? openStore(app) : null;

/** Removes the copy of the reader's data kept on this device. False when another tab still has it open. */
export async function forgetSavedData(): Promise<boolean> {
  const old = db;
  if (!app || !old) return true;
  await terminate(old);
  const cleared = await clearIndexedDbPersistence(old).then(
    () => true,
    () => false,
  );
  db = openStore(app);
  return cleared;
}

/** Whether something saved on this device hasn't reached the reader's account yet (it is offline, perhaps). */
export async function hasUnsentChanges(wait = 2500): Promise<boolean> {
  if (!db) return false;
  return Promise.race([waitForPendingWrites(db).then(() => false, () => false), new Promise<boolean>((done) => setTimeout(() => done(true), wait))]);
}

/**
 * Waits for a write only briefly: it is already saved on the device, and offline its promise would wait for a
 * connection. A write the server refuses in that time still throws.
 */
export function soon(write: Promise<unknown>, wait = 1500): Promise<void> {
  write.catch(() => {}); // refused later on: Firestore puts the old value back
  return Promise.race([write.then(() => undefined), new Promise<void>((done) => setTimeout(done, wait))]);
}

/**
 * The study companion (Gemini through Firebase AI Logic) needs Firebase plus an App Check
 * site key (reCAPTCHA Enterprise), so nobody else can spend the project's free quota.
 */
export const isAskConfigured = Boolean(app && env.VITE_RECAPTCHA_SITE_KEY);
