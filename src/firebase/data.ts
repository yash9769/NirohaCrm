import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from './init';
import type { UserProfile } from '../domain/types';

/** Firestore rejects `undefined`; drop empty values before writing. */
export function clean<T extends Record<string, unknown>>(o: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));
}

export type UserMap = Record<string, UserProfile>;
let usersCache: Promise<UserMap> | null = null;
/** User directory (id -> profile), fetched once per page load to save reads. */
export function loadUsers(): Promise<UserMap> {
  usersCache ??= getDocs(collection(db, 'users')).then((s) => {
    const m: UserMap = {};
    s.forEach((d) => { m[d.id] = d.data() as UserProfile; });
    return m;
  });
  return usersCache;
}
/** Forget the cached directory (after sign-in/out, or when an admin adds or changes a user). */
export function resetUsersCache() { usersCache = null; }
export function useUsers(): UserMap {
  const [m, setM] = useState<UserMap>({});
  useEffect(() => { loadUsers().then(setM).catch(() => undefined); }, []);
  return m;
}

export function fmtDate(t?: { toDate(): Date } | null, withTime = true): string {
  if (!t) return '';
  return t.toDate().toLocaleString('en-IN', withTime
    ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' });
}
