import {
  collection, getDocs, limit, orderBy, query, startAfter, type DocumentData, type OrderByDirection, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from './init';

export const PAGE = 100;
export interface Page<T> { items: T[]; cursor: QueryDocumentSnapshot<DocumentData> | null; done: boolean }

/** One page of a collection, newest/first first. Pass the previous page's cursor to get the next page ("Load more"). */
export async function fetchPage<T>(name: string, field: string, dir: OrderByDirection, cursor: Page<T>['cursor'] = null, size = PAGE): Promise<Page<T>> {
  const q = query(collection(db, name), orderBy(field, dir), ...(cursor ? [startAfter(cursor)] : []), limit(size));
  const s = await getDocs(q);
  return { items: s.docs.map((d) => ({ id: d.id, ...d.data() }) as T), cursor: s.docs[s.docs.length - 1] ?? cursor, done: s.docs.length < size };
}

/** Every record, for CSV export (page by page; capped so a mistake cannot read the whole database). */
export async function fetchAll<T>(name: string, field: string, dir: OrderByDirection, cap = 5000): Promise<T[]> {
  const out: T[] = []; let cursor: Page<T>['cursor'] = null;
  for (;;) {
    const p: Page<T> = await fetchPage<T>(name, field, dir, cursor, 500);
    out.push(...p.items); cursor = p.cursor;
    if (p.done || out.length >= cap) return out;
  }
}
