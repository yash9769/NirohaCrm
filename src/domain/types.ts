import type { Timestamp } from 'firebase/firestore';

export type Role = 'admin' | 'staff';
export interface UserProfile {
  email: string; displayName: string; role: Role; active: boolean;
}

export const STAGES = [
  'new_lead', 'contacted', 'site_visit', 'quotation_sent', 'negotiation', 'won', 'lost',
] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  new_lead: 'New Lead', contacted: 'Contacted', site_visit: 'Site Visit',
  quotation_sent: 'Quotation Sent', negotiation: 'Negotiation', won: 'Won', lost: 'Lost',
};

export type CustomerType = 'individual' | 'company';

export interface Lead {
  id: string;
  name: string; nameLower: string; phone: string; email?: string;
  customerType: CustomerType; companyName?: string;
  address?: string; city?: string; source?: string; systemSizeKw?: number; notes?: string;
  stage: Stage; assignedTo?: string; customerId?: string;
  nextFollowUpAt?: Timestamp | null; nextFollowUpNote?: string;
  lostReason?: string; wonValue?: number; wonAt?: Timestamp; archived?: boolean;
  createdBy: string; createdAt: Timestamp; updatedAt: Timestamp;
}

export const INTERACTION_TYPES = ['call', 'whatsapp', 'email', 'meeting', 'site_visit', 'note', 'stage_change', 'document'] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];
export interface Interaction {
  id: string; type: InteractionType; leadId?: string; customerId?: string; body?: string;
  fromStage?: Stage; toStage?: Stage; visitAt?: Timestamp; outcome?: string;
  createdBy: string; createdAt: Timestamp;
}

export interface Customer {
  id: string; type: CustomerType; name: string; nameLower: string; companyName?: string;
  phone: string; email?: string; address?: string; city?: string; pincode?: string;
  gstin?: string; pan?: string; notes?: string; archived?: boolean;
  createdBy: string; createdAt: Timestamp; updatedAt: Timestamp;
}

export interface Component {
  id: string; name: string; nameLower: string; category: string; unit: string;
  rate: number; hsn?: string; gstRate?: number; active: boolean; rev: number;
  createdAt: Timestamp; updatedAt: Timestamp;
}

export type QuoteStatus = 'draft' | 'issued' | 'accepted' | 'rejected' | 'cancelled';
export interface CustomerSnapshot {
  name: string; companyName?: string; phone?: string; email?: string; address?: string; gstin?: string;
}
export interface Quotation {
  id: string; status: QuoteStatus; number?: string; seq?: number; fy?: string;
  leadId?: string; customerId?: string; revisionOf?: string; revision: number;
  customerSnapshot: CustomerSnapshot;
  formula: import('../engine').FormulaRef;
  variables: Record<string, number | string>;
  lines: import('../engine').PricedLine[];
  totals: import('../engine').Totals;
  gst: { enabled: boolean; mode: 'intra' | 'inter' };
  hasOverride: boolean; overrideReason?: string;
  pricedAt: Timestamp; validUntil?: Timestamp; notes?: string; terms?: string; statusNote?: string;
  createdBy: string; createdAt: Timestamp; updatedAt: Timestamp; issuedAt?: Timestamp; issuedBy?: string;
}
