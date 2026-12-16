export type CellValue = string | number | null | undefined;
export type SheetRow = CellValue[];

export type TabKey = 'overdue' | 'credit' | 'leads' | 'active' | 'all' | 'last3' | 'last6';
export type ViewKey = 'main' | 'credit' | 'overdue' | 'leads';
export type SortDir = 'asc' | 'desc';
export type SortFieldType = 'text' | 'num' | 'date';

export interface SortState {
  col: string | null;
  dir: SortDir;
}

export interface SortFieldDef {
  col: string;
  label: string;
  type: SortFieldType;
}

export interface MainSelection {
  dealer: Set<string>;
  state: Set<string>;
  status: Set<string>;
  salesPerson: Set<string>;
}

export interface CreditSelection {
  outstanding: Set<string>;
  billingType: Set<string>;
  creditDays: Set<string>;
  salesPerson: Set<string>;
}

export interface LeadSelection {
  state: Set<string>;
  salesPerson: Set<string>;
  sc: Set<string>;
  status: Set<string>;
}

export interface ViewState<T> {
  search: string;
  from: string;
  to: string;
  preset: string;
  sort: SortState;
  sel: T;
}

export interface MainHistoryItem {
  date: CellValue;
  product: CellValue;
  partNo: CellValue;
  qty: CellValue;
  value: CellValue;
}

export interface MainDealer {
  name: string;
  mobile: string;
  region: string;
  state: string;
  salesPerson: string;
  activeStatus: string;
  totalAmount: number;
  lastBilling: Date | null;
  history: MainHistoryItem[];
}

export interface CreditHistoryItem {
  date: CellValue;
  invoiceNo: string;
  billingType: string;
  creditDays: string;
  dueDate: CellValue;
  billValue: number;
  gst: number;
  received: number;
  balance: number;
  reminderDates: CellValue;
  discountEnd: CellValue;
  daysOverdue: number;
}

export interface CreditDealer {
  name: string;
  mobile: string;
  region: string;
  state: string;
  salesPerson: string;
  totalBilling: number;
  discountValue: number;
  totalReceived: number;
  totalBalance: number;
  latestDueDate: Date | null;
  maxDays: number;
  history: CreditHistoryItem[];
}

export interface SheetDataResponse {
  main: SheetRow[];
  credit: SheetRow[];
  generatedAt?: string;
}

export type LeadBucket = 'interested' | 'noresp' | 'notint' | 'dealer' | 'followup' | 'other' | 'none';

export interface LeadHistoryEntry {
  dt: Date | null;
  when: string;
  status: string;
  remarks: string[];
  idx: number;
}

export interface HotLead {
  i: number;
  raw: SheetRow;
  sheetRow: number;
  id: string;
  dateObj: Date | null;
  dateTs: number;
  business: string;
  person: string;
  mobile: string;
  city: string;
  state: string;
  cityState: string;
  card: string;
  sc: string;
  scRemark: string;
  salesPerson: string;
  spMobile: string;
  markLink: string;
  history: LeadHistoryEntry[];
  latest: LeadHistoryEntry | null;
  latestTs: number;
  fuCount: number;
  latestStatus: string;
  bucket: LeadBucket;
  hay: string;
  digits: string;
}

export interface HotLeadsResponse {
  headers: string[];
  rows: SheetRow[];
  ssId?: string;
  gid?: number;
  generatedAt?: string;
}

export interface MobAppUser {
  name: string;
  type: string;
  maskedEmail: string;
}

export interface AuthSession {
  name: string;
  email: string;
  maskedEmail: string;
  type: string;
  loggedInAt: string;
}

export interface StateAssignmentRow {
  state: string;
  salesPerson: string;
  email: string;
  type: string;
}

export interface DistrictAssignmentRow {
  district: string;
  territory: string;
  salesPerson: string;
  email: string;
  state: string;
}

export interface TerritoryRulesResponse {
  stateWise: StateAssignmentRow[];
  districtWise: DistrictAssignmentRow[];
  generatedAt?: string;
}

