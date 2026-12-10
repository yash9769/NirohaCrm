import { collection, getDocs, limit, orderBy, query, where, type DocumentData, type Query } from 'firebase/firestore';
import { db } from '../../firebase/init';
import type { Lead, Quotation } from '../../domain/types';
import type { CustomerDoc } from '../customers/api';

export interface SearchResults { leads: Lead[]; customers: CustomerDoc[]; quotations: Quotation[] }

const END = '';
/** "starts with" query on one field (Firestore has no "contains"); each uses the automatic single-field index. */
const prefix = (name: string, field: string, v: string): Query<DocumentData> =>
  query(collection(db, name), where(field, '>=', v), where(field, '<=', v + END), orderBy(field), limit(15));
const title = (t: string) => t.replace(/(^|\s)(\S)/g, (_, a: string, b: string) => a + b.toUpperCase());

async function run<T>(qs: Query<DocumentData>[]): Promise<T[]> {
  const snaps = await Promise.all(qs.map((q) => getDocs(q).catch(() => null)));
  const seen = new Map<string, T>();
  for (const s of snaps) s?.docs.forEach((d) => seen.set(d.id, { id: d.id, ...d.data() } as T));
  return [...seen.values()];
}

/** Finds records whose name, phone, company or quotation number STARTS with what was typed. */
export async function searchAll(raw: string): Promise<SearchResults> {
  const t = raw.trim();
  if (t.length < 2) return { leads: [], customers: [], quotations: [] };
  const lower = t.toLowerCase();
  const [leads, customers, quotations] = await Promise.all([
    run<Lead>([prefix('leads', 'nameLower', lower), prefix('leads', 'phone', t), prefix('leads', 'companyName', t), prefix('leads', 'companyName', title(t))]),
    run<CustomerDoc>([prefix('customers', 'nameLower', lower), prefix('customers', 'phone', t), prefix('customers', 'companyName', t), prefix('customers', 'companyName', title(t))]),
    run<Quotation>([prefix('quotations', 'number', t.toUpperCase()), prefix('quotations', 'customerSnapshot.name', t), prefix('quotations', 'customerSnapshot.name', title(t))]),
  ]);
  return { leads, customers, quotations };
}
