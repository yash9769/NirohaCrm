import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase/init';

export interface CompanyProfile {
  name: string; address: string; phone: string; email: string; gstin: string; pan: string;
  bankName: string; bankAccount: string; bankIfsc: string; terms: string; gstEnabled: boolean;
}
export const BLANK_COMPANY: CompanyProfile = { name: 'Niroha Solar Solutions', address: '', phone: '', email: '', gstin: '', pan: '',
  bankName: '', bankAccount: '', bankIfsc: '', terms: '', gstEnabled: false };

let cache: Promise<CompanyProfile> | null = null;
export const loadCompany = () => (cache ??= getDoc(doc(db, 'settings', 'company'))
  .then((s) => ({ ...BLANK_COMPANY, ...(s.exists() ? (s.data() as Partial<CompanyProfile>) : {}) }))
  .catch(() => BLANK_COMPANY));
export function resetCompanyCache() { cache = null; }
export function useCompany(): CompanyProfile | null {
  const [c, setC] = useState<CompanyProfile | null>(null);
  useEffect(() => { loadCompany().then(setC); }, []);
  return c;
}
