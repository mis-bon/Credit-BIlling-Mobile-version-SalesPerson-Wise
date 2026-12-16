import type {
  CellValue,
  CreditDealer,
  CreditSelection,
  HotLead,
  LeadBucket,
  LeadHistoryEntry,
  LeadSelection,
  MainDealer,
  MainSelection,
  SheetRow,
  SortFieldDef,
  SortState,
  TabKey,
  ViewKey,
  ViewState,
} from '../types/dashboard';

export const COMPANY_NAME = 'Bonhoeffer Machines Private Limited';
export const DEFAULT_TAB: TabKey = 'overdue';
export const MAIN_TABS: TabKey[] = ['active', 'all', 'last3', 'last6'];
export const OVERDUE_DEFAULT_SORT: SortState = {col: 'totalBalance', dir: 'desc'};
export const LEADS_DEFAULT_SORT: SortState = {col: 'dateObj', dir: 'desc'};
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const HEADERS: Record<ViewKey, {icon: string; title: string; subtitle: string}> = {
  main: {icon: '📊', title: 'Dealers Dashboard', subtitle: 'Billing register & dealer analytics'},
  credit: {icon: '💳', title: 'Credit Billing', subtitle: 'Invoices, payments & outstanding'},
  overdue: {icon: '⏰', title: 'Overdue Payments', subtitle: 'Already past due — follow up now'},
  leads: {icon: '🔥', title: 'Hot Leads Data', subtitle: 'Dealership enquiries & follow-up history'},
};

const MAIN_SORT_FIELDS: SortFieldDef[] = [
  {col: 'name', label: 'Business Name', type: 'text'},
  {col: 'region', label: 'Region', type: 'text'},
  {col: 'state', label: 'State', type: 'text'},
  {col: 'salesPerson', label: 'Sales Person', type: 'text'},
  {col: 'activeStatus', label: 'Active Status', type: 'text'},
  {col: 'totalAmount', label: 'Total Amount', type: 'num'},
  {col: 'lastBilling', label: 'Last Billing', type: 'date'},
];

const CREDIT_SORT_FIELDS: SortFieldDef[] = [
  {col: 'name', label: 'Business Name', type: 'text'},
  {col: 'region', label: 'Region', type: 'text'},
  {col: 'state', label: 'State', type: 'text'},
  {col: 'salesPerson', label: 'Sales Person', type: 'text'},
  {col: 'totalBilling', label: 'Total Billing', type: 'num'},
  {col: 'discountValue', label: 'GST Value', type: 'num'},
  {col: 'totalBalance', label: 'Outstanding Balance', type: 'num'},
  {col: 'latestDueDate', label: 'Due Date', type: 'date'},
];

const LEADS_SORT_FIELDS: SortFieldDef[] = [
  {col: 'id', label: 'Prospect ID', type: 'text'},
  {col: 'dateObj', label: 'Date', type: 'date'},
  {col: 'business', label: 'Business Name', type: 'text'},
  {col: 'cityState', label: 'City / State', type: 'text'},
  {col: 'salesPerson', label: 'Sales Person', type: 'text'},
  {col: 'sc', label: 'SC', type: 'text'},
  {col: 'latestTs', label: 'Latest Update', type: 'date'},
  {col: 'fuCount', label: 'Follow-ups', type: 'num'},
];

export const SORT_FIELDS: Record<ViewKey, SortFieldDef[]> = {
  main: MAIN_SORT_FIELDS,
  credit: CREDIT_SORT_FIELDS,
  overdue: [...CREDIT_SORT_FIELDS, {col: 'maxDays', label: 'Days Overdue', type: 'num'}],
  leads: LEADS_SORT_FIELDS,
};

export function viewOf(tab: TabKey): ViewKey {
  return MAIN_TABS.includes(tab) ? 'main' : (tab as ViewKey);
}

export function str(v: CellValue): string {
  return v == null ? '' : String(v).trim();
}

export function parseMobile(v: CellValue): string {
  const s = str(v);
  if (!s || s === '-') return '';
  const first = s.split(/[,/\n;]/)[0];
  const digits = first.replace(/\D+/g, '');
  if (digits.length >= 10) return digits.slice(0, 10);
  return first.replace(/\s+/g, '').slice(0, 10);
}

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseDate(v: CellValue | Date): Date | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  const s = String(v).trim();
  if (!s || s === '-') return null;

  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  }

  const dmyText = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})$/);
  if (dmyText) {
    const day = Number(dmyText[1]);
    const monIdx = MONTHS.findIndex(m => m.toLowerCase() === dmyText[2].toLowerCase());
    let year = Number(dmyText[3]);
    if (year < 100) year += 2000;
    if (monIdx >= 0) {
      return new Date(year, monIdx, day);
    }
  }

  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(v: CellValue | Date | null): string {
  const d = parseDate(v);
  if (!d || d.getFullYear() === 1970) return '-';
  return `${pad(d.getDate())}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

export function fmtMaybeDate(v: CellValue): string {
  const s = str(v);
  if (!s) return '-';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? formatDate(s) : s;
}

export function inr(n: number | string | null | undefined): string {
  let num = Number(n);
  if (!isFinite(num)) num = 0;
  return '₹' + num.toLocaleString('en-IN', {maximumFractionDigits: 0});
}

export function inrShort(n: number | string | null | undefined): string {
  const num = Number(n) || 0;
  const a = Math.abs(num);
  if (a >= 1e7) return '₹' + (num / 1e7).toFixed(2) + ' Cr';
  if (a >= 1e5) return '₹' + (num / 1e5).toFixed(2) + ' L';
  return inr(num);
}

export function inrCard(n: number | string | null | undefined): string {
  return Math.abs(Number(n) || 0) >= 1e7 ? inrShort(n) : inr(n);
}

export function inRange(v: CellValue, from: string, to: string): boolean {
  if (!from && !to) return true;
  const d = parseDate(v);
  if (!d) return false;
  const x = startOfDay(d);
  if (from) {
    const fd = parseDate(from);
    if (fd && x < fd) return false;
  }
  if (to) {
    const td = parseDate(to);
    if (td && x > td) return false;
  }
  return true;
}

export function daysOverdue(due: CellValue): number {
  const d = parseDate(due);
  if (!d) return 0;
  const diff = Math.round((startOfDay(new Date()).getTime() - startOfDay(d).getTime()) / 86400000);
  return diff > 0 ? diff : 0;
}

export function sevClass(days: number): string {
  return days >= 30 ? 'sev-high' : days >= 15 ? 'sev-mid' : 'sev-low';
}

export function initials(name: string): string {
  const w = String(name || '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!w.length) return '?';
  return ((w[0][0] || '') + (w.length > 1 ? w[1][0] : w[0][1] || '')).toUpperCase();
}

export function uniqSorted(arr: string[]): string[] {
  return [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
}

export function applyDatePreset(currentPreset: string, preset: string): {from: string; to: string; preset: string} {
  if (currentPreset === preset) {
    return {from: '', to: '', preset: ''};
  }
  const t = new Date();
  let f: Date;
  let to = new Date(t);
  const fyStart = t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1;
  if (preset === 'thisMonth') {
    f = new Date(t.getFullYear(), t.getMonth(), 1);
  } else if (preset === 'lastMonth') {
    f = new Date(t.getFullYear(), t.getMonth() - 1, 1);
    to = new Date(t.getFullYear(), t.getMonth(), 0);
  } else if (preset === 'last30') {
    f = new Date(t);
    f.setDate(f.getDate() - 29);
  } else if (preset === 'thisFY') {
    f = new Date(fyStart, 3, 1);
    to = new Date(fyStart + 1, 2, 31);
  } else if (preset === 'lastFY') {
    f = new Date(fyStart - 1, 3, 1);
    to = new Date(fyStart, 2, 31);
  } else {
    return {from: '', to: '', preset: ''};
  }
  return {from: toISO(f), to: toISO(to), preset};
}

export function applySort<T>(arr: T[], sort: SortState, view: ViewKey): T[] {
  if (!sort.col) return arr.slice();
  const f = SORT_FIELDS[view].find(x => x.col === sort.col);
  if (!f) return arr.slice();
  const mult = sort.dir === 'asc' ? 1 : -1;
  return arr.slice().sort((a, b) => {
    const recA = a as Record<string, unknown>;
    const recB = b as Record<string, unknown>;
    const vaRaw = recA[f.col];
    const vbRaw = recB[f.col];
    if (f.type === 'text') {
      return String(vaRaw || '').toLowerCase().localeCompare(String(vbRaw || '').toLowerCase()) * mult;
    }
    let va: number;
    let vb: number;
    if (f.type === 'date') {
      va = vaRaw instanceof Date ? vaRaw.getTime() : 0;
      vb = vbRaw instanceof Date ? vbRaw.getTime() : 0;
    } else {
      va = Number(vaRaw) || 0;
      vb = Number(vbRaw) || 0;
    }
    return (va - vb) * mult;
  });
}

export function buildMainAgg(globalData: SheetRow[], currentTab: TabKey, from: string, to: string): MainDealer[] {
  const today = new Date();
  const m3 = new Date(today.getFullYear(), today.getMonth() - 3, today.getDate());
  const m6 = new Date(today.getFullYear(), today.getMonth() - 6, today.getDate());
  const map: Record<string, MainDealer> = {};

  globalData.forEach(row => {
    const name = str(row[1]);
    if (!name) return;
    const status = str(row[18]);
    const rd = parseDate(row[0]);
    if (currentTab === 'active' && status !== 'Active') return;
    if (currentTab === 'last3' && !(rd && rd >= m3)) return;
    if (currentTab === 'last6' && !(rd && rd >= m6)) return;
    if (!inRange(row[0], from, to)) return;

    let d = map[name];
    const mobile = parseMobile(row[2]);
    if (!d) {
      d = map[name] = {
        name,
        mobile,
        region: str(row[3]),
        state: str(row[4]),
        salesPerson: str(row[5]),
        activeStatus: status,
        totalAmount: 0,
        lastBilling: null,
        history: [],
      };
    } else if (!d.mobile && mobile) {
      d.mobile = mobile;
    }
    d.totalAmount += Number(row[14]) || 0;
    const tb = parseDate(row[19]);
    if (tb && (!d.lastBilling || tb > d.lastBilling)) d.lastBilling = tb;
    d.history.push({
      date: row[0],
      product: row[8],
      partNo: row[16],
      qty: row[10],
      value: row[11],
    });
  });

  return Object.values(map);
}

export function getMainOptions(mainAgg: MainDealer[]) {
  const salesPersonCounts: Record<string, number> = {};
  mainAgg.forEach(d => {
    if (!d.salesPerson) return;
    salesPersonCounts[d.salesPerson] = (salesPersonCounts[d.salesPerson] || 0) + 1;
  });
  return {
    dealer: uniqSorted(mainAgg.map(d => d.name)),
    state: uniqSorted(mainAgg.map(d => d.state)),
    status: uniqSorted(mainAgg.map(d => d.activeStatus)),
    salesPerson: uniqSorted(mainAgg.map(d => d.salesPerson)),
    salesPersonCounts,
  };
}

export function filterMainDealers(mainAgg: MainDealer[], state: ViewState<MainSelection>): MainDealer[] {
  const q = state.search.trim().toLowerCase();
  return mainAgg.filter(d => {
    if (state.sel.dealer.size && !state.sel.dealer.has(d.name)) return false;
    if (state.sel.state.size && !state.sel.state.has(d.state)) return false;
    if (state.sel.status.size && !state.sel.status.has(d.activeStatus)) return false;
    if (state.sel.salesPerson.size && !state.sel.salesPerson.has(d.salesPerson)) return false;
    if (q) {
      const hay = `${d.name} ${d.mobile} ${d.region} ${d.state} ${d.salesPerson} ${d.activeStatus}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getCreditOptions(src: SheetRow[]) {
  const spDealers = new Map<string, Set<string>>();
  src.forEach(r => {
    const sp = str(r[13]);
    const dealer = str(r[2]);
    if (!sp || !dealer) return;
    let set = spDealers.get(sp);
    if (!set) {
      set = new Set<string>();
      spDealers.set(sp, set);
    }
    set.add(dealer);
  });
  const salesPersonCounts: Record<string, number> = {};
  spDealers.forEach((set, sp) => {
    salesPersonCounts[sp] = set.size;
  });

  return {
    billingType: uniqSorted(src.map(r => str(r[4]))),
    creditDays: [...new Set(src.map(r => str(r[5])).filter(Boolean))].sort((a, b) => Number(a) - Number(b)),
    salesPerson: uniqSorted(src.map(r => str(r[13]))),
    salesPersonCounts,
  };
}

export function buildCreditAgg(
  src: SheetRow[],
  state: ViewState<CreditSelection>,
  isOverdue: boolean
): CreditDealer[] {
  const q = state.search.trim().toLowerCase();
  const map: Record<string, CreditDealer> = {};

  src.forEach(row => {
    const name = str(row[2]);
    if (!name) return;
    if (!inRange(row[0], state.from, state.to)) return;
    const mobile = parseMobile(row[3]);
    if (
      q &&
      !(
        name.toLowerCase().includes(q) ||
        mobile.toLowerCase().includes(q) ||
        str(row[13]).toLowerCase().includes(q) ||
        str(row[1]).toLowerCase().includes(q)
      )
    ) {
      return;
    }
    if (state.sel.billingType.size && !state.sel.billingType.has(str(row[4]))) return;
    if (state.sel.creditDays.size && !state.sel.creditDays.has(str(row[5]))) return;
    if (state.sel.salesPerson.size && !state.sel.salesPerson.has(str(row[13]))) return;

    let d = map[name];
    if (!d) {
      d = map[name] = {
        name,
        mobile,
        region: str(row[11]),
        state: str(row[12]),
        salesPerson: str(row[13]),
        totalBilling: 0,
        discountValue: 0,
        totalReceived: 0,
        totalBalance: 0,
        latestDueDate: null,
        maxDays: 0,
        history: [],
      };
    } else if (!d.mobile && mobile) {
      d.mobile = mobile;
    }

    const bill = Number(row[7]) || 0;
    const gst = Number(row[8]) || 0;
    const rec = Number(row[9]) || 0;
    let bal = Number(row[10]) || 0;
    if (bal < 0) bal = 0;

    d.totalBilling += bill;
    d.discountValue += gst;
    d.totalReceived += rec;
    d.totalBalance += bal;

    const due = parseDate(row[6]);
    if (due && (!d.latestDueDate || due > d.latestDueDate)) d.latestDueDate = due;
    const od = daysOverdue(row[6]);
    if (isOverdue && od > d.maxDays) d.maxDays = od;

    d.history.push({
      date: row[0],
      invoiceNo: str(row[1]),
      billingType: str(row[4]),
      creditDays: str(row[5]),
      dueDate: row[6],
      billValue: bill,
      gst,
      received: rec,
      balance: bal,
      reminderDates: row[14],
      discountEnd: row[15],
      daysOverdue: od,
    });
  });

  let arr = Object.values(map);
  if (state.sel.outstanding.size === 1) {
    arr = state.sel.outstanding.has('has')
      ? arr.filter(d => d.totalBalance > 0)
      : arr.filter(d => d.totalBalance === 0);
  }
  return arr;
}

export function buildReminder(d: CreditDealer, hist: CreditDealer['history']): string {
  const MAX = 15;
  const lines = hist.slice(0, MAX).map(
    (h, i) =>
      `${i + 1}. Inv ${h.invoiceNo || '-'} dt ${formatDate(h.date)} | Due ${formatDate(h.dueDate)} | Bal ${inr(h.balance)}` +
      (h.daysOverdue > 0 ? ` (${h.daysOverdue} days overdue)` : '')
  );
  if (hist.length > MAX) lines.push(`...and ${hist.length - MAX} more invoice(s)`);
  return (
    `Dear Sir/Madam,\nGreetings from ${COMPANY_NAME}.\n\n` +
    `This is a gentle reminder that the following invoice(s) for *${d.name}* are overdue:\n\n` +
    lines.join('\n') +
    `\n\n*Total Overdue: ${inr(d.totalBalance)}*\n\n` +
    `Kindly arrange the payment at the earliest. Please ignore this message if payment has already been made.\n\nThank you.`
  );
}

function dateStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function csvCell(val: CellValue): string {
  let s = val == null ? '' : String(val);
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportDashboardCSV(
  currentTab: TabKey,
  mainList: MainDealer[],
  creditList: CreditDealer[]
): boolean {
  const v = viewOf(currentTab);
  const data = v === 'main' ? mainList : creditList;
  if (!data.length) return false;

  let rows: Array<Array<string | number>>;
  if (v === 'main') {
    rows = [['#', 'Business Name', 'Region', 'State', 'Sales Person', 'Active Status', 'Total Amount', 'Last Billing']];
    mainList.forEach((d, i) =>
      rows.push([
        i + 1,
        d.name,
        d.region,
        d.state,
        d.salesPerson,
        d.activeStatus,
        (Number(d.totalAmount) || 0).toFixed(2),
        d.lastBilling ? formatDate(d.lastBilling) : '',
      ])
    );
  } else {
    const head = [
      '#',
      'Business Name',
      'Region',
      'State',
      'Sales Person',
      'Total Billing',
      'GST Value',
      'Outstanding Balance',
      'Due Date',
    ];
    if (v === 'overdue') head.push('Max Days Overdue');
    rows = [head];
    creditList.forEach((d, i) => {
      const r: Array<string | number> = [
        i + 1,
        d.name,
        d.region,
        d.state,
        d.salesPerson,
        d.totalBilling.toFixed(2),
        d.discountValue.toFixed(2),
        d.totalBalance.toFixed(2),
        d.latestDueDate ? formatDate(d.latestDueDate) : '',
      ];
      if (v === 'overdue') r.push(d.maxDays);
      rows.push(r);
    });
  }

  const tagMap: Record<TabKey, string> = {
    active: 'Active_Dealers',
    all: 'All_Dealers',
    last3: 'Last_3_Months',
    last6: 'Last_6_Months',
    credit: 'Credit_Billing',
    overdue: 'Overdue',
    leads: 'Hot_Leads',
  };
  const filename = `${v === 'main' ? 'Dealers_' : ''}${tagMap[currentTab]}_${dateStamp()}.csv`;

  const csv = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 800);
  return true;
}

/* ================== HOT INCOMING LEADS ================== */
const HL_MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const HL_ENTRY_RE =
  /^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ](\d{4})\s+(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\s*[-\u2013\u2014:]\s*(.*)$/;
const HL_SEP_RE = /^[\s\-\u2013\u2014_=*.\u00b7\u2022]{3,}$/;

const HL_BUCKET_CLASS: Record<LeadBucket, string> = {
  interested: 'ls-green',
  noresp: 'ls-orange',
  notint: 'ls-red',
  dealer: 'ls-purple',
  followup: 'ls-blue',
  other: 'ls-grey',
  none: 'ls-grey',
};

function hlNorm(s: string): string {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|\s)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}

function hlCap(m: string): string {
  return m.charAt(0).toUpperCase() + m.slice(1, 3).toLowerCase();
}

export function hlIsUrl(v: CellValue): boolean {
  const s = String(v || '').trim().toLowerCase();
  return s.startsWith('http:') || s.startsWith('https:');
}

export function hlDigits(m: CellValue): string {
  const first = String(m || '').split('/')[0];
  let d = first.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length >= 10 ? d : '';
}

export function hlAgo(dt: Date | null): string {
  if (!dt) return '';
  const days = Math.floor((Date.now() - dt.getTime()) / 86400000);
  if (days < 0) return '';
  if (days === 0) return 'today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
}

export function parseLeadDate(v: CellValue): Date | null {
  const s = String(v || '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[A-Za-z]*[-/ ](\d{4})/);
  if (m && HL_MONTHS[m[2].toLowerCase()] != null) {
    return new Date(+m[3], HL_MONTHS[m[2].toLowerCase()], +m[1]);
  }
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  return null;
}

export function hlBucket(s: string): LeadBucket {
  const t = String(s || '').toLowerCase().trim();
  if (!t) return 'other';
  if (t === '(no follow-up)') return 'none';
  if (/not\s*interest/.test(t)) return 'notint';
  if (/interest|order|confirm|convert/.test(t)) return 'interested';
  if (/not\s*pick|not\s*reach|not\s*connect|no\s*reply|no\s*answer|switch|busy|unreach/.test(t)) return 'noresp';
  if (/dealer|already/.test(t)) return 'dealer';
  if (/call\s*back|later|follow|meeting|visit/.test(t)) return 'followup';
  return 'other';
}

export function hlBadgeClass(status: string): string {
  return HL_BUCKET_CLASS[hlBucket(status)] || 'ls-grey';
}

export function parseLeadHistory(raw: CellValue): LeadHistoryEntry[] {
  const lines = String(raw || '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const out: LeadHistoryEntry[] = [];
  let cur: LeadHistoryEntry | null = null;
  lines.forEach(line => {
    const t = line.trim();
    if (!t) return;
    if (HL_SEP_RE.test(t)) {
      cur = null;
      return;
    }
    const m = t.match(HL_ENTRY_RE);
    if (m) {
      let h = +m[4];
      const ap = (m[6] || '').toUpperCase();
      if (ap === 'PM' && h < 12) h += 12;
      if (ap === 'AM' && h === 12) h = 0;
      const mon = HL_MONTHS[m[2].toLowerCase()];
      cur = {
        dt: mon == null ? null : new Date(+m[3], mon, +m[1], h, +m[5]),
        when: `${m[1].padStart(2, '0')}-${hlCap(m[2])}-${m[3]} ${m[4].padStart(2, '0')}:${m[5]}${ap ? ' ' + ap : ''}`,
        status: hlNorm(m[7]),
        remarks: [],
        idx: out.length,
      };
      out.push(cur);
    } else {
      if (!cur) {
        cur = {dt: null, when: '', status: '', remarks: [], idx: out.length};
        out.push(cur);
      }
      cur.remarks.push(t);
    }
  });
  return out;
}

function hlSortDesc(list: LeadHistoryEntry[]): LeadHistoryEntry[] {
  return list.slice().sort((a, b) => {
    if (a.dt && b.dt) return b.dt.getTime() - a.dt.getTime() || b.idx - a.idx;
    if (a.dt) return -1;
    if (b.dt) return 1;
    return a.idx - b.idx;
  });
}

export function buildAllLeads(rows: SheetRow[]): HotLead[] {
  return rows.map((r, i) => {
    const all = parseLeadHistory(r[14]);
    const history = hlSortDesc(all);
    const hasDated = all.some(e => !!e.dt);
    const latest = hasDated ? history[0] : all.length ? all[all.length - 1] : null;
    const mobile = str(r[4]);
    const spMobile = str(r[11]);
    const dateObj = parseLeadDate(r[1]);
    const city = str(r[5]);
    const state = str(r[6]);
    return {
      i,
      raw: r,
      sheetRow: Number(r[15]) || i + 2,
      id: str(r[0]),
      dateObj,
      dateTs: dateObj ? dateObj.getTime() : 0,
      business: str(r[2]),
      person: str(r[3]),
      mobile,
      city,
      state,
      cityState: `${state} ${city}`.trim(),
      card: str(r[7]),
      sc: str(r[8]),
      scRemark: str(r[9]),
      salesPerson: str(r[10]),
      spMobile,
      markLink: str(r[12]),
      history,
      latest,
      latestTs: latest && latest.dt ? latest.dt.getTime() : 0,
      fuCount: history.length,
      latestStatus: latest ? latest.status || '(No Status)' : '(No Follow-up)',
      bucket: latest ? hlBucket(latest.status) : 'none',
      hay: [r[0], r[2], r[3], r[4], r[5], r[6], r[8], r[9], r[10], r[14]].join(' ').toLowerCase(),
      digits: `${mobile} ${spMobile}`.replace(/\D/g, ''),
    };
  });
}

export function getLeadsOptions(leads: HotLead[]) {
  const salesPersonCounts: Record<string, number> = {};
  leads.forEach(l => {
    if (!l.salesPerson) return;
    salesPersonCounts[l.salesPerson] = (salesPersonCounts[l.salesPerson] || 0) + 1;
  });
  return {
    state: uniqSorted(leads.map(l => l.state)),
    salesPerson: uniqSorted(leads.map(l => l.salesPerson)),
    salesPersonCounts,
    sc: uniqSorted(leads.map(l => l.sc)),
    status: uniqSorted(leads.map(l => l.latestStatus)),
  };
}

export function filterAndSortLeads(leads: HotLead[], state: ViewState<LeadSelection>): HotLead[] {
  const q = state.search.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const fromDate = state.from ? parseDate(state.from) : null;
  const toDate = state.to ? parseDate(state.to) : null;

  const filtered = leads.filter(l => {
    if (fromDate || toDate) {
      if (!l.dateObj) return false;
      const x = startOfDay(l.dateObj);
      if (fromDate && x < fromDate) return false;
      if (toDate && x > toDate) return false;
    }
    if (state.sel.state.size && !state.sel.state.has(l.state)) return false;
    if (state.sel.salesPerson.size && !state.sel.salesPerson.has(l.salesPerson)) return false;
    if (state.sel.sc.size && !state.sel.sc.has(l.sc)) return false;
    if (state.sel.status.size && !state.sel.status.has(l.latestStatus)) return false;
    if (q && !l.hay.includes(q) && !(qDigits.length >= 4 && l.digits.includes(qDigits))) return false;
    return true;
  });

  if (!state.sort.col) return filtered;
  const f = LEADS_SORT_FIELDS.find(x => x.col === state.sort.col);
  if (!f) return filtered;
  const mult = state.sort.dir === 'asc' ? 1 : -1;

  return filtered.slice().sort((a, b) => {
    let cmp = 0;
    if (f.col === 'dateObj') {
      cmp = a.dateTs - b.dateTs;
    } else if (f.col === 'latestTs') {
      cmp = a.latestTs - b.latestTs;
    } else if (f.col === 'fuCount') {
      cmp = a.fuCount - b.fuCount;
    } else {
      const va = String((a as unknown as Record<string, unknown>)[f.col] || '');
      const vb = String((b as unknown as Record<string, unknown>)[f.col] || '');
      cmp = va.localeCompare(vb, undefined, {numeric: true, sensitivity: 'base'});
    }
    return (cmp || a.sheetRow - b.sheetRow) * mult;
  });
}

export function exportLeadsCSV(leads: HotLead[], headers: string[]): boolean {
  if (!leads.length) return false;
  const h = (c: number) => headers[c] || `Column ${String.fromCharCode(65 + c)}`;
  const rows: Array<Array<string | number>> = [
    [
      '#',
      h(0),
      h(1),
      h(2),
      h(3),
      h(4),
      h(5),
      h(6),
      h(10),
      h(8),
      h(9),
      'Latest Status',
      'Last Update',
      'Latest Remark',
      'Follow-ups',
      'Full History (Newest First)',
    ],
  ];

  leads.forEach((l, n) => {
    const lt = l.latest;
    const fullHistory = l.history
      .map(e => [e.when, e.status].filter(Boolean).join(' - ') + (e.remarks.length ? '\n' + e.remarks.join('\n') : ''))
      .join('\n\n');
    rows.push([
      n + 1,
      l.id,
      l.dateObj ? formatDate(l.dateObj) : str(l.raw[1]),
      l.business,
      l.person,
      l.mobile,
      l.city,
      l.state,
      l.salesPerson,
      l.sc,
      l.scRemark,
      lt ? lt.status : '',
      lt ? lt.when : '',
      lt ? lt.remarks.join(' | ') : '',
      l.history.length,
      fullHistory,
    ]);
  });

  const filename = `Hot_Leads_${dateStamp()}.csv`;
  const csv = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 800);
  return true;
}

