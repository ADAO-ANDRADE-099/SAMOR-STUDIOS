import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  signingIn: false,
  authError: null,
  signInWithGoogle: async () => null,
  signOutUser: async () => {},
});

function isTransientOfflineError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('Could not reach Cloud Firestore backend')
  );
}

async function syncUserProfile(u: User, attempt = 0): Promise<void> {
  if (!u.emailVerified || !u.email) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  const userPath = `users/${u.uid}`;
  const ref = doc(db, 'users', u.uid);
  const safeName = (u.displayName || u.email.split('@')[0] || 'Creator').slice(0, 100);
  const safeEmail = u.email.slice(0, 200);
  const safePhoto = u.photoURL ? u.photoURL.slice(0, 500) : undefined;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: u.uid,
        displayName: safeName,
        email: safeEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        payload.photoURL = safePhoto;
      }
      await setDoc(ref, payload);
    } else {
      const patch: Record<string, unknown> = {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      };
      if (safePhoto) {
        patch.photoURL = safePhoto;
      }
      await updateDoc(ref, patch);
    }
  } catch (err) {
    if (isTransientOfflineError(err)) {
      if (attempt < 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        return syncUserProfile(u, attempt + 1);
      }
      console.warn('Firestore temporarily offline during profile sync; will retry when online.');
      return;
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await syncUserProfile(nextUser);
        } catch {
          // Error logged via handleFirestoreError
        }
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const handleOnline = () => {
      syncUserProfile(user).catch(() => {});
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [user]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await syncUserProfile(cred.user);
      }
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setAuthError(msg);
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        authError,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase() {
  return useContext(FirebaseContext);
}
