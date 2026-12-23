import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { auth, forgetSavedData } from "./firebase";
import { closeNotebook } from "./notebook";
import { startOver } from "./conversation";
import { forgetDrafts } from "./drafts";
import { forgetPractice } from "./practice";

/** Whose data this device keeps a copy of (src/lib/firebase.ts), so it can be removed even if signing out was interrupted. */
const KEPT = "scriptorian.kept";
const kept = {
  get: () => {
    try {
      return localStorage.getItem(KEPT);
    } catch {
      return null;
    }
  },
  set: (uid: string | null) => {
    try {
      if (uid) localStorage.setItem(KEPT, uid);
      else localStorage.removeItem(KEPT);
    } catch {
      // storage is off, and so is the copy
    }
  },
};

type AuthState = {
  user: User | null;
  /** False until Firebase has said whether someone is already signed in. */
  ready: boolean;
  available: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!auth);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, async (u) => {
      // Signed out (here or in another tab), or someone else signed in: nothing of the last reader's stays behind.
      const before = kept.get();
      if (before && before !== u?.uid) {
        setUser(null);
        closeNotebook();
        forgetDrafts();
        forgetPractice();
        startOver();
        if (await forgetSavedData().catch(() => false)) kept.set(null);
      }
      if (auth?.currentUser?.uid !== u?.uid) return; // signed in or out again meanwhile
      if (u) kept.set(u.uid);
      setUser(u);
      setReady(true);
    });
  }, []);

  const value: AuthState = {
    user,
    ready,
    available: Boolean(auth),
    signIn: async () => {
      if (auth) await signInWithPopup(auth, new GoogleAuthProvider());
    },
    signOut: async () => {
      if (auth) await signOut(auth);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
