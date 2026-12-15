/**
 * Deleting a reader's account: everything under users/{uid} in Firestore, then the Firebase
 * Auth account itself. Firebase only deletes an account that signed in recently, so the reader
 * signs in again first (which also makes sure it's really them); only then is anything deleted,
 * so a cancelled sign-in leaves everything as it was.
 */
import { GoogleAuthProvider, deleteUser, reauthenticateWithPopup, type User } from "firebase/auth";
import { collection, getDocs, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

/** Every collection a reader's data lives in (firestore.rules, users/{uid}/…). */
export const USER_COLLECTIONS = ["notes", "highlights", "settings", "reading", "lookups", "asks", "usage"] as const;

/** Deletes all of the reader's documents. Client SDKs can't list subcollections, hence the list. */
export async function deleteUserData(uid: string) {
  const store = db;
  if (!store) return;
  for (const name of USER_COLLECTIONS) {
    const snap = await getDocs(collection(store, "users", uid, name));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(store);
      for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
      await batch.commit();
    }
  }
}

/** Thrown when the reader closes the sign-in window: nothing was deleted. */
export class DeleteCancelled extends Error {}

/**
 * Signs the reader in again, deletes their data, then their account. Call it straight from a
 * click, so the browser lets the sign-in window open.
 */
export async function deleteAccount(user: User) {
  try {
    await reauthenticateWithPopup(user, new GoogleAuthProvider());
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (/popup-closed-by-user|cancelled-popup-request|user-cancelled/.test(code)) throw new DeleteCancelled();
    throw e;
  }
  await deleteUserData(user.uid);
  await deleteUser(user);
}
