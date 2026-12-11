import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../firebase/init';
import type { UserProfile } from '../../domain/types';
import { resetUsersCache } from '../../firebase/data';

interface AuthState {
  loading: boolean;
  user: User | null;
  /** null = signed in but no active profile (stranger or deactivated) */
  profile: UserProfile | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    resetUsersCache(); // a different person may be signing in: never reuse the previous directory
    setUser(u);
    if (!u) { setProfile(null); setLoading(false); return; }
    try {
      const snap = await getDoc(doc(db, 'users', u.uid));
      const p = snap.exists() ? (snap.data() as UserProfile) : null;
      setProfile(p && p.active ? p : null);
    } catch { setProfile(null); }
    setLoading(false);
  }), []);

  const value: AuthState = {
    loading, user, profile,
    login: async (e, p) => { await signInWithEmailAndPassword(auth, e, p); },
    logout: () => signOut(auth),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
