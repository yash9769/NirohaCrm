import { collection, deleteField, doc, getDoc, getDocs, limit, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase/init';
import { clean } from '../../firebase/data';
import { fetchAll, fetchPage, type Page } from '../../firebase/paging';
import type { Customer, CustomerType, Lead } from '../../domain/types';

export interface Contact { name: string; phone?: string; email?: string; designation?: string }
export interface CustomerInput {
  type: CustomerType; name: string; companyName?: string; phone: string; email?: string; address?: string;
  city?: string; pincode?: string; gstin?: string; pan?: string; notes?: string; contacts?: Contact[];
}
export type CustomerDoc = Customer & { contacts?: Contact[] };
export const CUSTOMER_LIMIT = 300;

export const fetchCustomersPage = (cursor: Page<CustomerDoc>['cursor'] = null) => fetchPage<CustomerDoc>('customers', 'nameLower', 'asc', cursor);
export const fetchAllCustomers = () => fetchAll<CustomerDoc>('customers', 'nameLower', 'asc');
/** The quotation builder's customer picker still wants a simple first page. */
export async function fetchCustomers(): Promise<CustomerDoc[]> { return (await fetchCustomersPage()).items.filter((c) => !c.archived); }
export async function setCustomerArchived(id: string, archived: boolean): Promise<void> {
  await writeBatch(db).update(doc(db, 'customers', id), { archived, updatedAt: serverTimestamp() }).commit();
}
export async function fetchCustomer(id: string): Promise<CustomerDoc | null> {
  const s = await getDoc(doc(db, 'customers', id));
  return s.exists() ? ({ id: s.id, ...s.data() } as CustomerDoc) : null;
}
export async function fetchLeadsOfCustomer(customerId: string): Promise<Lead[]> {
  const s = await getDocs(query(collection(db, 'leads'), where('customerId', '==', customerId), limit(50)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }) as Lead);
}

function normalise(i: CustomerInput) {
  // Explicit pick: the form may hold a full Firestore doc (id, createdAt, ...) that must not be written back.
  return {
    type: i.type, name: i.name.trim(), nameLower: i.name.trim().toLowerCase(), phone: i.phone.trim(),
    companyName: i.type === 'company' ? i.companyName : undefined,
    email: i.email, address: i.address, city: i.city, pincode: i.pincode, notes: i.notes,
    gstin: i.gstin?.trim().toUpperCase() || undefined, pan: i.pan?.trim().toUpperCase() || undefined,
    contacts: (i.contacts ?? []).filter((c) => c.name.trim())
      .map((c) => clean({ ...c }) as unknown as Contact),
  };
}
export async function createCustomer(i: CustomerInput, uid: string): Promise<string> {
  const ref = doc(collection(db, 'customers'));
  await writeBatch(db).set(ref, {
    ...clean(normalise(i)), createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }).commit();
  return ref.id;
}
export async function updateCustomer(id: string, i: CustomerInput): Promise<void> {
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(normalise(i))) patch[k] = v === undefined || v === '' ? deleteField() : v;
  patch.updatedAt = serverTimestamp();
  await writeBatch(db).update(doc(db, 'customers', id), patch).commit();
}
/** Create a customer from a lead and link the lead to it, atomically. */
export async function convertLead(lead: Lead, uid: string): Promise<string> {
  const ref = doc(collection(db, 'customers'));
  const b = writeBatch(db);
  b.set(ref, {
    ...clean(normalise({ type: lead.customerType, name: lead.name, companyName: lead.companyName, phone: lead.phone,
      email: lead.email, address: lead.address, city: lead.city })),
    createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  b.update(doc(db, 'leads', lead.id), { customerId: ref.id, updatedAt: serverTimestamp() });
  await b.commit();
  return ref.id;
}
