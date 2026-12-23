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
export const USER_COLLECTIONS = ["notes", "highlights", "connections", "settings", "reading", "lookups", "asks", "usage", "plans", "practice"] as const;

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

/** Firestore values as plain JSON: timestamps become ISO dates. */
export function plainData(v: unknown): unknown {
  if (v && typeof v === "object") {
    if (typeof (v as { toDate?: unknown }).toDate === "function") return (v as { toDate: () => Date }).toDate().toISOString();
    if (Array.isArray(v)) return v.map(plainData);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainData(x)]));
  }
  return v;
}

/** Everything the reader has stored, by collection and document id, for "Download my data". */
export async function exportUserData(uid: string, email?: string | null) {
  const store = db;
  const out: Record<string, Record<string, unknown>> = {};
  if (store)
    for (const name of USER_COLLECTIONS) {
      const snap = await getDocs(collection(store, "users", uid, name));
      if (!snap.empty) out[name] = Object.fromEntries(snap.docs.map((d) => [d.id, plainData(d.data())]));
    }
  return { app: "Scriptorian", exportedAt: new Date().toISOString(), account: email ?? undefined, data: out };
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
