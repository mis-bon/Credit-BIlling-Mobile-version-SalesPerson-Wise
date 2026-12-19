import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {ArrowLeftRight, LogOut, Users} from 'lucide-react';
import {DetailSheet, FilterSheet, SortSheet, SwitchUserSheet} from './components/BottomSheets';
import {LoginPage} from './components/LoginPage';
import type {
  AuthSession,
  CreditDealer,
  CreditSelection,
  HotLead,
  HotLeadsResponse,
  LeadSelection,
  MainDealer,
  MainSelection,
  SheetDataResponse,
  SheetRow,
  SortState,
  TabKey,
  TerritoryRulesResponse,
  ViewKey,
  ViewState,
} from './types/dashboard';
import {
  buildUserTerritoryScope,
  fetchSwitchUsersClientFallback,
  fetchTerritoryRulesClientFallback,
  isDeveloperType,
  isRecordAllowedByTerritory,
  isSalesPersonType,
} from './utils/territory';
import {
  COMPANY_NAME,
  DEFAULT_TAB,
  HEADERS,
  LEADS_DEFAULT_SORT,
  OVERDUE_DEFAULT_SORT,
  SORT_FIELDS,
  applySort,
  buildAllLeads,
  buildCreditAgg,
  buildMainAgg,
  exportDashboardCSV,
  exportLeadsCSV,
  filterAndSortLeads,
  filterMainDealers,
  formatDate,
  getCreditOptions,
  getLeadsOptions,
  getMainOptions,
  hlAgo,
  hlBadgeClass,
  hlDigits,
  hlIsUrl,
  inr,
  inrCard,
  inrShort,
  sevClass,
  str,
  viewOf,
} from './utils/dashboard';

function createMainState(): ViewState<MainSelection> {
  return {
    search: '',
    from: '',
    to: '',
    preset: '',
    sort: {col: null, dir: 'asc'},
    sel: {dealer: new Set(), state: new Set(), status: new Set(), salesPerson: new Set()},
  };
}

function createCreditState(sort?: SortState): ViewState<CreditSelection> {
  return {
    search: '',
    from: '',
    to: '',
    preset: '',
    sort: sort || {col: null, dir: 'asc'},
    sel: {outstanding: new Set(), billingType: new Set(), creditDays: new Set(), salesPerson: new Set()},
  };
}

function createLeadsState(): ViewState<LeadSelection> {
  return {
    search: '',
    from: '',
    to: '',
    preset: '',
    sort: {...LEADS_DEFAULT_SORT},
    sel: {state: new Set(), salesPerson: new Set(), sc: new Set(), status: new Set()},
  };
}

function pruneSet(set: Set<string>, opts: string[]): Set<string> {
  let changed = false;
  const next = new Set(set);
  next.forEach(v => {
    if (!opts.includes(v)) {
      next.delete(v);
      changed = true;
    }
  });
  return changed ? next : set;
}

const COMPANY_LOGO_URL =
  'https://istibrmttwqwobvjepwh.supabase.co/storage/v1/object/public/Banner/Glossy%20Green%20Bull%20B%20Logo.png';

const NAV_PAGES: Array<{key: TabKey; icon: string; label: string; desc: string}> = [
  {key: 'overdue', icon: '⏰', label: 'Overdue', desc: 'Already past due — follow up now'},
  {key: 'credit', icon: '💳', label: 'Credit Billing', desc: 'Invoices, payments & outstanding'},
  {key: 'leads', icon: '🔥', label: 'Hot Leads Data', desc: 'Dealership enquiries & follow-up history'},
  {key: 'active', icon: '✅', label: 'Active Dealers', desc: 'Currently active dealers'},
  {key: 'all', icon: '🏢', label: 'All Dealers', desc: 'Complete dealer register'},
  {key: 'last3', icon: '🗓️', label: 'Last 3 Months', desc: 'Billing in last 3 months'},
  {key: 'last6', icon: '📆', label: 'Last 6 Months', desc: 'Billing in last 6 months'},
];

const AUTH_STORAGE_KEY = 'bonhoeffer_auth_user_v1';

function readStoredAuth(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed && typeof parsed.name === 'string' && parsed.name.trim()) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [authUser, setAuthUser] = useState<AuthSession | null>(() => readStoredAuth());
  const [globalData, setGlobalData] = useState<SheetRow[]>([]);
  const [globalCreditData, setGlobalCreditData] = useState<SheetRow[]>([]);
  const [leadsRows, setLeadsRows] = useState<SheetRow[]>([]);
  const [leadsHeaders, setLeadsHeaders] = useState<string[]>([]);
  const [territoryRules, setTerritoryRules] = useState<TerritoryRulesResponse | null>(null);

  const [switchedUser, setSwitchedUser] = useState<AuthSession | null>(null);
  const [switchUsers, setSwitchUsers] = useState<AuthSession[]>([]);
  const [switchUsersLoading, setSwitchUsersLoading] = useState(false);
  const [switchUsersError, setSwitchUsersError] = useState<string | null>(null);

  const [currentTab, setCurrentTab] = useState<TabKey>(DEFAULT_TAB);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [territoryLoading, setTerritoryLoading] = useState(false);
  const [territoryError, setTerritoryError] = useState<string | null>(null);

  const [mainState, setMainState] = useState<ViewState<MainSelection>>(() => createMainState());
  const [creditState, setCreditState] = useState<ViewState<CreditSelection>>(() => createCreditState());
  const [overdueState, setOverdueState] = useState<ViewState<CreditSelection>>(() =>
    createCreditState({...OVERDUE_DEFAULT_SORT})
  );
  const [leadsState, setLeadsState] = useState<ViewState<LeadSelection>>(() => createLeadsState());

  const [searchInput, setSearchInput] = useState('');
  const [openSheet, setOpenSheet] = useState<'filter' | 'sort' | 'detail' | 'switchUser' | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [selectedMainDealer, setSelectedMainDealer] = useState<MainDealer | null>(null);
  const [selectedCreditDealer, setSelectedCreditDealer] = useState<CreditDealer | null>(null);
  const [selectedLead, setSelectedLead] = useState<HotLead | null>(null);

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [showFabTop, setShowFabTop] = useState(false);

  const appbarRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const navSwipeStartRef = useRef<{x: number; y: number} | null>(null);

  const view: ViewKey = viewOf(currentTab);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastVisible(false), 2600);
  }, []);

  const measureAppbar = useCallback(() => {
    requestAnimationFrame(() => {
      if (appbarRef.current) {
        document.body.style.setProperty('--appbar-h', `${appbarRef.current.offsetHeight}px`);
      }
    });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      let payload: (SheetDataResponse & {error?: string}) | null = null;
      try {
        const res = await fetch('/api/sheet-data');
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = (await res.json()) as SheetDataResponse & {error?: string};
          if (!res.ok) {
            throw new Error(json.error || `Request failed (${res.status})`);
          }
          payload = json;
        }
      } catch {
        payload = null;
      }

      if (!payload) {
        const fetchDirect = async (sheetName: string, maxCols: number, keyIdx: number): Promise<SheetRow[]> => {
          const url = `https://docs.google.com/spreadsheets/d/1an2eMicWAo9nSHfHYhqGHo5WWu9aQwAM_q87Ck8jfug/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}`;
          const r = await fetch(url);
          if (!r.ok) throw new Error(`Failed to fetch sheet "${sheetName}" (${r.status})`);
          const text = await r.text();
          const m = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
          if (!m) throw new Error(`Unexpected response format for "${sheetName}"`);
          const parsed = JSON.parse(m[1]) as {
            table?: {rows?: Array<{c?: Array<{v?: unknown} | null>}>};
          };
          const rows = parsed.table?.rows || [];
          const out: SheetRow[] = [];
          for (const row of rows) {
            const cells = row.c || [];
            const arr: SheetRow = [];
            for (let c = 0; c < Math.min(cells.length, maxCols); c++) {
              const v = cells[c]?.v;
              if (v == null) {
                arr.push('');
              } else if (typeof v === 'string') {
                const dm = v.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})(?:,\d+,\d+,\d+)?\)$/);
                arr.push(
                  dm
                    ? `${dm[1]}-${String(Number(dm[2]) + 1).padStart(2, '0')}-${String(Number(dm[3])).padStart(2, '0')}`
                    : v
                );
              } else if (typeof v === 'number') {
                arr.push(v);
              } else {
                arr.push(String(v));
              }
            }
            while (arr.length < maxCols) arr.push('');
            if (arr[keyIdx] === '' || arr[keyIdx] == null) continue;
            out.push(arr);
          }
          return out;
        };

        const [main, credit] = await Promise.all([
          fetchDirect('Sales Register From_2023', 20, 1),
          fetchDirect('Credit_System', 19, 2),
        ]);
        for (let i = 0; i < main.length; i++) {
          main[i][18] = main[i][18] == null ? '' : String(main[i][18]).trim();
          const lastBilling = main[i][19];
          if (typeof lastBilling === 'string') main[i][19] = lastBilling.trim();
        }
        for (let j = 0; j < credit.length; j++) {
          credit[j][18] = credit[j][18] == null ? '' : String(credit[j][18]).trim();
        }
        payload = {main, credit};
      }

      setGlobalData(payload.main || []);
      setGlobalCreditData(payload.credit || []);
      if (payload.generatedAt) {
        showToast(`Data updated: ${payload.generatedAt}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLoadError(`Error loading data: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadHotLeads = useCallback(
    async (notify = false) => {
      setLeadsLoading(true);
      setLeadsError(null);
      try {
        let payload: (HotLeadsResponse & {error?: string}) | null = null;
        try {
          const res = await fetch('/api/hot-leads');
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = (await res.json()) as HotLeadsResponse & {error?: string};
            if (!res.ok) {
              throw new Error(json.error || `Request failed (${res.status})`);
            }
            payload = json;
          }
        } catch {
          payload = null;
        }

        if (!payload) {
          const ssId = '10Ujm_LJJf-Jb5VWVcep1CoD1RVOJ1g2Y-3GpRnWY_x8';
          const url = `https://docs.google.com/spreadsheets/d/${ssId}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent('Pending_Leads_mobile_app')}`;
          const r = await fetch(url);
          if (!r.ok) throw new Error(`Failed to fetch Hot Leads sheet (${r.status})`);
          const text = await r.text();
          const m = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
          if (!m) throw new Error('Unexpected response format for Hot Leads sheet');
          const parsed = JSON.parse(m[1]) as {
            table?: {
              cols?: Array<{label?: string}>;
              rows?: Array<{c?: Array<{v?: unknown; f?: string} | null>}>;
            };
          };
          const headers = (parsed.table?.cols || []).slice(0, 15).map(c => (c.label || '').trim());
          const rows = parsed.table?.rows || [];
          const out: SheetRow[] = [];
          for (let i = 0; i < rows.length; i++) {
            const cells = rows[i].c || [];
            const arr: SheetRow = [];
            for (let c = 0; c < 15; c++) {
              const cell = cells[c];
              const v = cell?.v;
              if (v == null) {
                arr.push('');
              } else if (typeof v === 'string') {
                const dm = v.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})(?:,\d+,\d+,\d+)?\)$/);
                arr.push(
                  dm
                    ? `${dm[1]}-${String(Number(dm[2]) + 1).padStart(2, '0')}-${String(Number(dm[3])).padStart(2, '0')}`
                    : v
                );
              } else if (cell?.f) {
                arr.push(cell.f);
              } else {
                arr.push(String(v));
              }
            }
            if (!str(arr[0]) && !str(arr[2])) continue;
            arr.push(i + 2);
            out.push(arr);
          }
          payload = {headers, rows: out, ssId, gid: 0};
        }

        setLeadsHeaders(payload.headers || []);
        setLeadsRows(payload.rows || []);
        if (notify && payload.generatedAt) {
          showToast(`Hot Leads updated: ${payload.generatedAt}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setLeadsError(`Error loading Hot Leads: ${msg}`);
      } finally {
        setLeadsLoading(false);
      }
    },
    [showToast]
  );

  const loadTerritoryRules = useCallback(async () => {
    setTerritoryLoading(true);
    setTerritoryError(null);
    try {
      let payload: (TerritoryRulesResponse & {error?: string}) | null = null;
      try {
        const res = await fetch('/api/territory-rules');
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = (await res.json()) as TerritoryRulesResponse & {error?: string};
          if (!res.ok) {
            throw new Error(json.error || `Request failed (${res.status})`);
          }
          payload = json;
        }
      } catch (apiErr) {
        if (apiErr instanceof Error && !apiErr.message.includes('Unexpected token')) {
          throw apiErr;
        }
      }
      if (!payload) {
        payload = await fetchTerritoryRulesClientFallback();
      }
      setTerritoryRules(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTerritoryError(`Error loading Territory rules: ${msg}`);
    } finally {
      setTerritoryLoading(false);
    }
  }, []);

  const isDeveloper = isDeveloperType(authUser?.type);
  const effectiveUser = isDeveloper && switchedUser ? switchedUser : authUser;

  const loadSwitchUsers = useCallback(async () => {
    if (!authUser || !isDeveloperType(authUser.type)) return;
    setSwitchUsersLoading(true);
    setSwitchUsersError(null);
    try {
      let list: AuthSession[] | null = null;
      try {
        const res = await fetch(`/api/auth/switch-users?as=${encodeURIComponent(authUser.name)}`, {
          cache: 'no-store',
        });
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = (await res.json()) as {
            users?: Array<{name: string; email: string; maskedEmail: string; type: string}>;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(json.error || `Request failed (${res.status})`);
          }
          if (json.users) {
            const nowIso = new Date().toISOString();
            list = json.users.map(u => ({
              name: u.name,
              email: u.email,
              maskedEmail: u.maskedEmail,
              type: u.type,
              loggedInAt: nowIso,
            }));
          }
        }
      } catch (apiErr) {
        if (apiErr instanceof Error && !apiErr.message.includes('Unexpected token')) {
          throw apiErr;
        }
      }
      if (!list) {
        list = await fetchSwitchUsersClientFallback(authUser.name);
      }
      setSwitchUsers(list);
    } catch (err) {
      setSwitchUsersError(err instanceof Error ? err.message : 'Unable to load Mob_App_Users.');
    } finally {
      setSwitchUsersLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    if (!authUser) return;
    loadData();
    loadHotLeads(false);
    loadTerritoryRules();
    if (isDeveloperType(authUser.type)) {
      loadSwitchUsers();
    }
  }, [authUser, loadData, loadHotLeads, loadTerritoryRules, loadSwitchUsers]);

  useEffect(() => {
    document.body.classList.toggle('theme-overdue', Boolean(authUser) && view === 'overdue');
    document.body.classList.toggle('theme-leads', Boolean(authUser) && view === 'leads');
    if (authUser) {
      measureAppbar();
    }
  }, [authUser, view, measureAppbar]);

  const handleLoginSuccess = useCallback(
    (session: AuthSession) => {
      try {
        window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
      } catch {
        // ignore storage errors
      }
      setSwitchedUser(null);
      setAuthUser(session);
      showToast(`Welcome, ${session.name}!`);
    },
    [showToast]
  );

  const handleLogout = useCallback(() => {
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setNavOpen(false);
    setOpenSheet(null);
    setSwitchedUser(null);
    setSwitchUsers([]);
    setSwitchUsersError(null);
    setGlobalData([]);
    setGlobalCreditData([]);
    setLeadsRows([]);
    setTerritoryRules(null);
    setTerritoryError(null);
    setAuthUser(null);
  }, []);

  const handleSelectSwitchUser = useCallback(
    (target: AuthSession | null) => {
      setSwitchedUser(target);
      setSelectedMainDealer(null);
      setSelectedCreditDealer(null);
      setSelectedLead(null);
      setOpenSheet(null);
      setNavOpen(false);
      if (target) {
        showToast(`Previewing as ${target.name} (${target.type})`);
      } else if (authUser) {
        showToast(`Back to ${authUser.name} (${authUser.type})`);
      }
    },
    [authUser, showToast]
  );

  useEffect(() => {
    document.body.style.overflow = openSheet || navOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [openSheet, navOpen]);

  useEffect(() => {
    const onResize = () => measureAppbar();
    const onScroll = () => setShowFabTop(window.scrollY > 400);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, {passive: true});
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [measureAppbar]);

  const territoryScope = useMemo(
    () => buildUserTerritoryScope(effectiveUser, territoryRules),
    [effectiveUser, territoryRules]
  );

  const scopedMainData = useMemo(() => {
    if (territoryScope.unrestricted) return globalData;
    if (!territoryScope.ready) return [];
    return globalData.filter(r => isRecordAllowedByTerritory(territoryScope, r[4], r[3], r[5]));
  }, [globalData, territoryScope]);

  const scopedCreditData = useMemo(() => {
    if (territoryScope.unrestricted) return globalCreditData;
    if (!territoryScope.ready) return [];
    return globalCreditData.filter(r => isRecordAllowedByTerritory(territoryScope, r[12], r[11], r[13]));
  }, [globalCreditData, territoryScope]);

  const scopedLeadsRows = useMemo(() => {
    if (territoryScope.unrestricted) return leadsRows;
    if (!territoryScope.ready) return [];
    return leadsRows.filter(r => isRecordAllowedByTerritory(territoryScope, r[6], r[5], r[10]));
  }, [leadsRows, territoryScope]);

  const overdueData = useMemo(
    () => scopedCreditData.filter(r => str(r[18]).toLowerCase() === 'overdue'),
    [scopedCreditData]
  );

  const overdueCount = useMemo(
    () => new Set(overdueData.map(r => str(r[2])).filter(Boolean)).size,
    [overdueData]
  );

  const allLeads = useMemo(() => buildAllLeads(scopedLeadsRows), [scopedLeadsRows]);

  const navCounts = useMemo<Record<TabKey, number>>(() => {
    const creditDealersSet = new Set<string>();
    scopedCreditData.forEach(r => {
      const name = str(r[2]);
      if (name) creditDealersSet.add(name);
    });
    return {
      overdue: overdueCount,
      credit: creditDealersSet.size,
      leads: allLeads.length,
      active: buildMainAgg(scopedMainData, 'active', '', '').length,
      all: buildMainAgg(scopedMainData, 'all', '', '').length,
      last3: buildMainAgg(scopedMainData, 'last3', '', '').length,
      last6: buildMainAgg(scopedMainData, 'last6', '', '').length,
    };
  }, [overdueCount, scopedCreditData, allLeads.length, scopedMainData]);

  // Main dashboard aggregation & options
  const mainAgg = useMemo(
    () => buildMainAgg(scopedMainData, currentTab, mainState.from, mainState.to),
    [scopedMainData, currentTab, mainState.from, mainState.to]
  );

  const mainOptions = useMemo(() => getMainOptions(mainAgg), [mainAgg]);

  // Prune stale main selections when tab/date range changes
  useEffect(() => {
    setMainState(prev => {
      const d = pruneSet(prev.sel.dealer, mainOptions.dealer);
      const st = pruneSet(prev.sel.state, mainOptions.state);
      const sta = pruneSet(prev.sel.status, mainOptions.status);
      const sp = pruneSet(prev.sel.salesPerson, mainOptions.salesPerson);
      if (
        d === prev.sel.dealer &&
        st === prev.sel.state &&
        sta === prev.sel.status &&
        sp === prev.sel.salesPerson
      ) {
        return prev;
      }
      return {...prev, sel: {dealer: d, state: st, status: sta, salesPerson: sp}};
    });
  }, [mainOptions]);

  const mainList = useMemo(() => {
    const filtered = filterMainDealers(mainAgg, mainState);
    return applySort(filtered, mainState.sort, 'main');
  }, [mainAgg, mainState]);

  // Credit & Overdue options and aggregation
  const creditOptions = useMemo(
    () => getCreditOptions(view === 'overdue' ? overdueData : scopedCreditData),
    [view, overdueData, scopedCreditData]
  );

  useEffect(() => {
    if (view !== 'credit' && view !== 'overdue') return;
    const setter = view === 'overdue' ? setOverdueState : setCreditState;
    setter(prev => {
      const bt = pruneSet(prev.sel.billingType, creditOptions.billingType);
      const cd = pruneSet(prev.sel.creditDays, creditOptions.creditDays);
      const sp = pruneSet(prev.sel.salesPerson, creditOptions.salesPerson);
      if (bt === prev.sel.billingType && cd === prev.sel.creditDays && sp === prev.sel.salesPerson) {
        return prev;
      }
      return {...prev, sel: {...prev.sel, billingType: bt, creditDays: cd, salesPerson: sp}};
    });
  }, [view, creditOptions]);

  const activeCreditState = view === 'overdue' ? overdueState : creditState;

  const creditList = useMemo(() => {
    if (view !== 'credit' && view !== 'overdue') return [];
    const src = view === 'overdue' ? overdueData : scopedCreditData;
    const agg = buildCreditAgg(src, activeCreditState, view === 'overdue');
    return applySort(agg, activeCreditState.sort, view);
  }, [view, overdueData, scopedCreditData, activeCreditState]);

  // Hot Leads options and filtering/sorting
  const leadsOptions = useMemo(() => getLeadsOptions(allLeads), [allLeads]);

  useEffect(() => {
    setLeadsState(prev => {
      const st = pruneSet(prev.sel.state, leadsOptions.state);
      const sp = pruneSet(prev.sel.salesPerson, leadsOptions.salesPerson);
      const sc = pruneSet(prev.sel.sc, leadsOptions.sc);
      const sta = pruneSet(prev.sel.status, leadsOptions.status);
      if (
        st === prev.sel.state &&
        sp === prev.sel.salesPerson &&
        sc === prev.sel.sc &&
        sta === prev.sel.status
      ) {
        return prev;
      }
      return {...prev, sel: {state: st, salesPerson: sp, sc, status: sta}};
    });
  }, [leadsOptions]);

  const leadsList = useMemo(
    () => (view === 'leads' ? filterAndSortLeads(allLeads, leadsState) : []),
    [view, allLeads, leadsState]
  );

  const currentState =
    view === 'main' ? mainState : view === 'leads' ? leadsState : activeCreditState;
  const resultListLength =
    view === 'main' ? mainList.length : view === 'leads' ? leadsList.length : creditList.length;

  const activeFilterCount = useMemo(() => {
    let c = 0;
    Object.values(currentState.sel).forEach(set => {
      if ((set as Set<string>).size) c++;
    });
    if (currentState.from || currentState.to) c++;
    return c;
  }, [currentState]);

  const handleTabSelect = (tab: TabKey) => {
    setCurrentTab(tab);
    setNavOpen(false);
    if (viewOf(tab) === 'main') {
      setMainState(prev => ({
        ...prev,
        search: '',
        sel: {dealer: new Set(), state: new Set(), status: new Set(), salesPerson: new Set()},
      }));
      setSearchInput('');
    } else if (viewOf(tab) === 'leads') {
      setSearchInput(leadsState.search);
    } else {
      const nextSt = tab === 'overdue' ? overdueState : creditState;
      setSearchInput(nextSt.search);
    }
    window.scrollTo({top: 0});
  };

  const handleSearchChange = (val: string) => {
    setSearchInput(val);
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = window.setTimeout(() => {
      if (view === 'main') {
        setMainState(prev => ({...prev, search: val}));
      } else if (view === 'leads') {
        setLeadsState(prev => ({...prev, search: val}));
      } else if (view === 'overdue') {
        setOverdueState(prev => ({...prev, search: val}));
      } else {
        setCreditState(prev => ({...prev, search: val}));
      }
    }, 200);
  };

  const clearSearch = () => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    setSearchInput('');
    if (view === 'main') {
      setMainState(prev => ({...prev, search: ''}));
    } else if (view === 'leads') {
      setLeadsState(prev => ({...prev, search: ''}));
    } else if (view === 'overdue') {
      setOverdueState(prev => ({...prev, search: ''}));
    } else {
      setCreditState(prev => ({...prev, search: ''}));
    }
  };

  const resetFilters = () => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    setSearchInput('');
    if (view === 'main') {
      setMainState(createMainState());
    } else if (view === 'leads') {
      setLeadsState(createLeadsState());
    } else if (view === 'overdue') {
      setOverdueState(createCreditState({...OVERDUE_DEFAULT_SORT}));
    } else {
      setCreditState(createCreditState());
    }
  };

  const handleSelectSort = (col: string | null) => {
    const updateSort = (prevSort: SortState): SortState => {
      if (!col) return {col: null, dir: 'asc'};
      if (prevSort.col === col) return {col, dir: prevSort.dir === 'asc' ? 'desc' : 'asc'};
      const def = SORT_FIELDS[view].find(x => x.col === col);
      return {col, dir: def && def.type === 'text' ? 'asc' : 'desc'};
    };

    if (view === 'main') {
      setMainState(prev => ({...prev, sort: updateSort(prev.sort)}));
    } else if (view === 'leads') {
      setLeadsState(prev => ({...prev, sort: updateSort(prev.sort)}));
    } else if (view === 'overdue') {
      setOverdueState(prev => ({...prev, sort: updateSort(prev.sort)}));
    } else {
      setCreditState(prev => ({...prev, sort: updateSort(prev.sort)}));
    }
  };

  const handleExportCSV = () => {
    const ok =
      view === 'leads'
        ? exportLeadsCSV(leadsList, leadsHeaders)
        : exportDashboardCSV(currentTab, mainList, creditList);
    if (!ok) {
      showToast('No data to export for current filters.');
    }
  };

  // Compute stats cards
  const statItems = useMemo(() => {
    if (view === 'main') {
      let total = 0;
      let inv = 0;
      let active = 0;
      mainList.forEach(d => {
        total += d.totalAmount;
        inv += d.history.length;
        if (d.activeStatus === 'Active') active++;
      });
      const avg = mainList.length ? total / mainList.length : 0;
      return [
        {cls: 's-green', ic: '💰', lbl: 'Total Amount', val: inr(total)},
        {cls: 's-blue', ic: '🏢', lbl: 'Total Dealers', val: mainList.length},
        {cls: 's-orange', ic: '🧾', lbl: 'Total Invoices', val: inv},
        {cls: 's-purple', ic: '📈', lbl: 'Avg Deal Value', val: inrShort(avg), title: inr(avg)},
        {cls: 's-pink', ic: '✅', lbl: 'Active Dealers', val: active},
      ];
    }

    if (view === 'leads') {
      const now = Date.now();
      const WEEK = 7 * 86400000;
      let interested = 0;
      let noresp = 0;
      let stale = 0;
      let none = 0;
      leadsList.forEach(l => {
        if (l.bucket === 'interested') interested++;
        if (l.bucket === 'noresp') noresp++;
        if (l.bucket === 'none') none++;
        else if (l.latest && l.latest.dt && l.bucket !== 'notint' && now - l.latest.dt.getTime() > WEEK) stale++;
      });
      return [
        {cls: 's-blue', ic: '🔥', lbl: 'Total Leads', val: leadsList.length},
        {cls: 's-green', ic: '✅', lbl: 'Interested', val: interested},
        {cls: 's-orange', ic: '📵', lbl: 'Not Responding', val: noresp},
        {cls: 's-purple', ic: '⏰', lbl: 'No Update 7+ Days', val: stale},
        {cls: 's-pink', ic: '🆕', lbl: 'No Follow-up Yet', val: none},
      ];
    }

    let billed = 0;
    let rec = 0;
    let bal = 0;
    let inv = 0;
    creditList.forEach(d => {
      billed += d.totalBilling;
      rec += d.totalReceived;
      bal += d.totalBalance;
      inv += d.history.length;
    });

    if (view === 'overdue') {
      return [
        {cls: 's-red', ic: '🚨', lbl: 'Total Overdue Balance', val: inr(bal)},
        {cls: 's-blue', ic: '💰', lbl: 'Total Billed', val: inrShort(billed), title: inr(billed)},
        {cls: 's-green', ic: '✅', lbl: 'Received', val: inrShort(rec), title: inr(rec)},
        {cls: 's-orange', ic: '🧾', lbl: 'Overdue Invoices', val: inv},
        {cls: 's-dark', ic: '🏢', lbl: 'Overdue Dealers', val: creditList.length},
      ];
    }

    return [
      {cls: 's-blue', ic: '💰', lbl: 'Total Billed', val: inrShort(billed), title: inr(billed)},
      {cls: 's-green', ic: '✅', lbl: 'Amount Received', val: inrShort(rec), title: inr(rec)},
      {cls: 's-pink', ic: '⚠️', lbl: 'Outstanding', val: inrShort(bal), title: inr(bal)},
      {cls: 's-purple', ic: '🧾', lbl: 'Total Invoices', val: inv},
    ];
  }, [view, mainList, creditList, leadsList]);

  const headerInfo = HEADERS[view];
  const noun = view === 'leads' ? 'lead' : view === 'overdue' ? 'overdue dealer' : 'dealer';
  const activeSortField = currentState.sort.col
    ? SORT_FIELDS[view].find(x => x.col === currentState.sort.col)
    : null;
  const isSalesPerson = isSalesPersonType(effectiveUser?.type);
  const isOverlayLoading = (view === 'leads' ? leadsLoading : loading) || (isSalesPerson && territoryLoading);
  const activeError = (isSalesPerson ? territoryError : null) || (view === 'leads' ? leadsError : loadError);

  const statusBadge = (status: string) => {
    const s = str(status);
    if (!s) return <span className="badge-st st-neutral">-</span>;
    return (
      <span className={`badge-st ${s.toLowerCase() === 'active' ? 'st-active' : 'st-inactive'}`}>
        {s}
      </span>
    );
  };

  const currentPage = NAV_PAGES.find(p => p.key === currentTab) || NAV_PAGES[0];

  const handleRefresh = () => {
    loadTerritoryRules();
    if (isDeveloper) {
      loadSwitchUsers();
    }
    if (view === 'leads') {
      loadHotLeads(true);
    } else {
      loadData();
    }
  };

  if (!authUser) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <>
      <div id="loadingOverlay" className={isOverlayLoading ? 'show' : ''}>
        <div className="loading-box">
          <div className="loader-wrap">
            <div className="spinner" />
            <div className="loader-logo">
              {!logoFailed ? (
                <img
                  src={COMPANY_LOGO_URL}
                  alt="Bonhoeffer Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <span>{headerInfo.icon}</span>
              )}
            </div>
          </div>
          <div className="loading-text">{view === 'leads' ? 'Loading Hot Leads...' : 'Loading Data...'}</div>
          <div className="loading-sub">
            {view === 'leads' ? 'Fetching from Pending_Leads_mobile_app sheet' : 'Fetching records, please wait'}
          </div>
        </div>
      </div>

      <header className="appbar" id="appbar" ref={appbarRef}>
        <div className="appbar-row">
          <button
            type="button"
            className={`icon-btn ${navOpen ? 'nav-open' : ''}`}
            onClick={() => setNavOpen(prev => !prev)}
            title="Pages Menu"
            aria-label="Pages Menu"
            aria-expanded={navOpen}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="4" y1="6" x2="20" y2="6" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="18" x2="20" y2="18" />
            </svg>
            {overdueCount > 0 && <span className="nav-dot-count">{overdueCount}</span>}
          </button>

          <div className="brand">
            <div className="brand-ic">
              {!logoFailed ? (
                <img
                  className="brand-logo"
                  src={COMPANY_LOGO_URL}
                  alt="Bonhoeffer Credit Billing Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                headerInfo.icon
              )}
            </div>
            <div style={{minWidth: 0}}>
              <div className="app-title">Bonhoeffer | Mechnova</div>
              <div className="app-sub">{`${currentPage.icon} ${currentPage.label} • ${currentPage.desc}`}</div>
            </div>
          </div>

          <div className="appbar-actions">
            {isDeveloper && (
              <button
                type="button"
                className={`icon-btn ${switchedUser ? 'switch-live' : ''}`}
                onClick={() => {
                  if (!switchUsers.length && !switchUsersLoading) {
                    loadSwitchUsers();
                  }
                  setOpenSheet('switchUser');
                }}
                title={switchedUser ? `Viewing as ${switchedUser.name} (Switch User)` : 'Switch User View'}
                aria-label="Switch User View"
              >
                <Users size={19} strokeWidth={2.3} />
                {switchedUser && <span className="switch-active-dot" aria-hidden="true" />}
              </button>
            )}
            <button type="button" className="icon-btn" onClick={handleRefresh} title="Refresh" aria-label="Refresh">
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 12a8 8 0 1 1-2.34-5.66" />
                <path d="M20 4v5h-5" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {navOpen && (
          <>
            <motion.div
              key="nav-backdrop"
              className="nav-backdrop"
              initial={{opacity: 0}}
              animate={{opacity: 1}}
              exit={{opacity: 0}}
              transition={{duration: 0.24, ease: 'easeOut'}}
              onClick={() => setNavOpen(false)}
            />
            <motion.aside
              key="nav-drawer"
              className="nav-drawer"
              aria-label="Pages Navigation"
              initial={{x: '-100%'}}
              animate={{x: 0}}
              exit={{x: '-100%'}}
              transition={{type: 'spring', stiffness: 320, damping: 32, mass: 0.9}}
              onTouchStart={e => {
                if (e.touches.length === 1) {
                  navSwipeStartRef.current = {x: e.touches[0].clientX, y: e.touches[0].clientY};
                }
              }}
              onTouchEnd={e => {
                const start = navSwipeStartRef.current;
                navSwipeStartRef.current = null;
                if (!start || e.changedTouches.length !== 1) return;
                const dx = e.changedTouches[0].clientX - start.x;
                const dy = Math.abs(e.changedTouches[0].clientY - start.y);
                if (dx < -64 && -dx > dy * 1.4) {
                  setNavOpen(false);
                }
              }}
            >
              <div className="nav-drawer-head">
                <div className="nav-drawer-brand">
                  <div className="nav-drawer-logo">
                    {!logoFailed ? (
                      <img
                        src={COMPANY_LOGO_URL}
                        alt="Bonhoeffer Credit Billing Logo"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span>{headerInfo.icon}</span>
                    )}
                  </div>
                  <div style={{minWidth: 0}}>
                    <div className="nav-drawer-title">Bonhoeffer | Mechnova</div>
                    <div className="nav-drawer-sub">{COMPANY_NAME}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="nav-drawer-close"
                  onClick={() => setNavOpen(false)}
                  aria-label="Close navigation"
                >
                  ✕
                </button>
              </div>

              <div className="nav-drawer-body">
                <div className="nav-menu-head">Pages</div>
                <div className="nav-group-list">
                  {NAV_PAGES.map((p, idx) => {
                    const isActive = currentTab === p.key;
                    const count = navCounts[p.key] ?? 0;
                    return (
                      <motion.button
                        key={p.key}
                        type="button"
                        className={`nav-item nav-tab-${p.key} ${isActive ? 'active' : ''}`}
                        onClick={() => handleTabSelect(p.key)}
                        initial={{opacity: 0, x: -24}}
                        animate={{opacity: 1, x: 0}}
                        transition={{
                          delay: 0.04 + idx * 0.035,
                          duration: 0.24,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="navActiveIndicator"
                            className="nav-active-bg"
                            transition={{type: 'spring', stiffness: 380, damping: 34}}
                          />
                        )}
                        <div className="nav-item-left">
                          <span className="nav-item-ic">{p.icon}</span>
                          <div className="nav-item-title">{p.label}</div>
                        </div>
                        <div className="nav-item-right">
                          {count > 0 && (
                            <span className={p.key === 'overdue' ? 'nav-item-count' : 'nav-item-badge num'}>
                              {count}
                            </span>
                          )}
                          {isActive ? (
                            <span className="nav-item-check" aria-hidden="true">
                              ✓
                            </span>
                          ) : (
                            <span className="nav-item-chevron" aria-hidden="true">
                              ›
                            </span>
                          )}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div className="nav-drawer-foot">
                <div className="nav-user-card">
                  <div className="nav-user-avatar">
                    {(effectiveUser?.name || authUser.name).slice(0, 1).toUpperCase()}
                  </div>
                  <div className="nav-user-meta">
                    <div className="nav-user-name">
                      {effectiveUser?.name || authUser.name}
                      {switchedUser ? ' (Preview)' : ''}
                    </div>
                    <div className="nav-user-sub">
                      {`${effectiveUser?.type || authUser.type} • ${effectiveUser?.maskedEmail || authUser.maskedEmail}`}
                    </div>
                    <div className="nav-user-scope" title={territoryScope.summaryLabel}>
                      {territoryScope.unrestricted ? '🌐 All States Access' : `📍 ${territoryScope.summaryLabel}`}
                    </div>
                  </div>
                </div>
                {isDeveloper && (
                  <div className="nav-switch-actions">
                    <button
                      type="button"
                      className="nav-switch-btn"
                      onClick={() => {
                        setNavOpen(false);
                        if (!switchUsers.length && !switchUsersLoading) {
                          loadSwitchUsers();
                        }
                        setOpenSheet('switchUser');
                      }}
                    >
                      <ArrowLeftRight size={15} />
                      <span>{switchedUser ? 'Change User View' : 'Switch User'}</span>
                    </button>
                    {switchedUser && (
                      <button
                        type="button"
                        className="nav-switch-reset-btn"
                        onClick={() => handleSelectSwitchUser(null)}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}
                <button type="button" className="nav-logout-btn" onClick={handleLogout}>
                  <LogOut size={16} />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main>
        {isDeveloper && switchedUser && (
          <div className="dev-preview-banner" role="status">
            <div className="dev-preview-copy">
              <div className="dev-preview-title">
                {`👁️ Previewing as ${switchedUser.name}`}
              </div>
              <div className="dev-preview-sub">
                {`${switchedUser.type} • ${territoryScope.unrestricted ? 'All States Access' : territoryScope.summaryLabel}`}
              </div>
            </div>
            <div className="dev-preview-actions">
              <button
                type="button"
                className="dev-preview-btn"
                onClick={() => setOpenSheet('switchUser')}
              >
                Switch
              </button>
              <button
                type="button"
                className="dev-preview-btn exit"
                onClick={() => handleSelectSwitchUser(null)}
              >
                Exit
              </button>
            </div>
          </div>
        )}

        <section className="stats" id="stats">
          {statItems.map((it, i) => {
            const odd = statItems.length % 2 === 1;
            return (
              <div
                key={it.lbl}
                className={`stat ${it.cls}${odd && i === 0 ? ' wide' : ''}`}
                title={it.title}
              >
                <div className="lbl">{it.lbl}</div>
                <div className="val">{String(it.val)}</div>
              </div>
            );
          })}
        </section>

        <div className="toolbar" id="toolbar">
          <div className="search">
            <span className="s-ic">🔍</span>
            <input
              id="searchInput"
              type="text"
              placeholder={
                view === 'main'
                  ? 'Search dealer, region, state...'
                  : view === 'leads'
                    ? 'Search business, mobile, city, remarks...'
                    : 'Search dealer, sales person, invoice...'
              }
              autoComplete="off"
              enterKeyHint="search"
              value={searchInput}
              onChange={e => handleSearchChange(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
            <button
              type="button"
              className={`s-clr ${searchInput ? 'show' : ''}`}
              onClick={clearSearch}
              aria-label="Clear"
            >
              ✕
            </button>
          </div>
          <button type="button" className="tb-btn" onClick={() => setOpenSheet('filter')} aria-label="Filter">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 5h18l-7 8v6l-4-2v-4z" />
            </svg>
            <span className="tb-label">Filter</span>
            <span className={`badge ${activeFilterCount > 0 ? 'show' : ''}`}>{activeFilterCount}</span>
          </button>
          <button type="button" className="tb-btn" onClick={() => setOpenSheet('sort')} aria-label="Sort">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />
            </svg>
            <span className="tb-label">Sort</span>
            <span className={`badge ${currentState.sort.col ? 'show' : ''}`}>•</span>
          </button>
          <button type="button" className="tb-btn" onClick={handleExportCSV} aria-label="Export CSV">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
            <span className="tb-label">CSV</span>
          </button>
        </div>

        <div className="result-bar">
          <span>
            <b>{resultListLength}</b> {`${noun}${resultListLength === 1 ? '' : 's'}`}
            {activeSortField &&
              ` • ${activeSortField.label} ${currentState.sort.dir === 'asc' ? '▲' : '▼'}`}
            {(currentState.from || currentState.to) &&
              ` • ${currentState.from ? formatDate(currentState.from) : '…'} → ${
                currentState.to ? formatDate(currentState.to) : '…'
              }`}
          </span>
          {(activeFilterCount > 0 || currentState.search) && (
            <button type="button" className="link-btn" onClick={resetFilters}>
              Reset all
            </button>
          )}
        </div>

        <section className="list" id="list">
          {activeError ? (
            <div className="empty">
              <div className="e-ic">⚠️</div>
              {activeError}
            </div>
          ) : view === 'main' ? (
            mainList.length ? (
              mainList.map((d, i) => (
                <div
                  key={d.name}
                  className="card"
                  onClick={() => {
                    setSelectedMainDealer(d);
                    setOpenSheet('detail');
                  }}
                >
                  <div className="card-top">
                    <div className="avatar num">{i + 1}</div>
                    <div className="card-head">
                      <div className="card-title">{d.name}</div>
                      <div className="card-meta">{`📍 ${d.region || '-'} • ${d.state || '-'}`}</div>
                      {d.mobile && <div className="card-meta num">{`📞 ${d.mobile}`}</div>}
                    </div>
                    {statusBadge(d.activeStatus)}
                  </div>
                  <div className="sp-line">{`👤 ${d.salesPerson || '-'}`}</div>
                  <div className="card-foot">
                    <div>
                      <div className="k">Total Amount</div>
                      <div className="v">{inrCard(d.totalAmount)}</div>
                    </div>
                    <div className="right">
                      <div className="k">Last Billing</div>
                      <div className="v sm">{d.lastBilling ? formatDate(d.lastBilling) : '-'}</div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty">
                <div className="e-ic">🔍</div>
                No data found for this criteria.
              </div>
            )
          ) : view === 'leads' ? (
            leadsList.length ? (
              leadsList.map((l, i) => {
                const lt = l.latest;
                const dateTxt = l.dateObj ? formatDate(l.dateObj) : str(l.raw[1]) || '-';
                const firstPhone = hlDigits(l.mobile);
                return (
                  <div
                    key={`${l.sheetRow}-${l.id}-${i}`}
                    className="card"
                    onClick={() => {
                      setSelectedLead(l);
                      setOpenSheet('detail');
                    }}
                  >
                    <div className="card-top">
                      <div className="avatar num">{i + 1}</div>
                      <div className="card-head">
                        <div className="card-title">{l.business || l.id || '-'}</div>
                        {l.person && l.person !== 'NA' && <div className="card-meta">{`🧑 ${l.person}`}</div>}
                        {l.mobile && <div className="card-meta hl-top-mobile num">{`📞 ${l.mobile}`}</div>}
                      </div>
                      {firstPhone && (
                        <a
                          className="hl-call-btn"
                          href={`tel:${firstPhone}`}
                          onClick={e => e.stopPropagation()}
                        >
                          📞 Call Now
                        </a>
                      )}
                    </div>

                    <div className="hl-card-rows">
                      <div className="hl-card-row hl-id-txt num">{`🆔 ${l.id || '-'}`}</div>
                      <div className="hl-card-row num">{`📅 ${dateTxt}`}</div>
                      {l.city && <div className="hl-card-row">{`📍 ${l.city}`}</div>}
                      {l.state && <div className="hl-card-row">{`🗺️ ${l.state}`}</div>}
                      {!l.city && !l.state && <div className="hl-card-row">📍 -</div>}
                    </div>

                    <div className="hl-sp-actions-row">
                      <div className="sp-line">{`👤 ${l.salesPerson || '-'}`}</div>
                      {hlIsUrl(l.card) && (
                        <a
                          className="hl-inline-btn"
                          href={l.card}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                        >
                          🪪 Visiting Card
                        </a>
                      )}
                      {hlIsUrl(l.markLink) && (
                        <a
                          className="hl-inline-btn hl-inline-btn-mark"
                          href={l.markLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                        >
                          ✎ Mark Status
                        </a>
                      )}
                    </div>

                    <div className="hl-latest-box">
                      {lt ? (
                        <>
                          <div className="hl-ll-date">
                            {`🕒 ${lt.when || 'Earlier note'}`}
                            {lt.dt ? ` (${hlAgo(lt.dt)})` : ''}
                          </div>
                          <div className="hl-ll-status">
                            <span className={`lead-status ${hlBadgeClass(l.latestStatus)}`}>{l.latestStatus}</span>
                          </div>
                          {lt.remarks.length > 0 && <div className="hl-ll-remark">{lt.remarks.join('\n')}</div>}
                        </>
                      ) : (
                        <>
                          <div className="hl-ll-date">No follow-up recorded yet</div>
                          <div className="hl-ll-status">
                            <span className={`lead-status ${hlBadgeClass(l.latestStatus)}`}>{l.latestStatus}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty">
                <div className="e-ic">🔥</div>
                No leads found for the selected filters.
              </div>
            )
          ) : creditList.length ? (
            creditList.map((d, i) => {
              const isOd = view === 'overdue';
              const sev = isOd ? sevClass(d.maxDays) : '';
              return (
                <div
                  key={d.name}
                  className={`card ${sev}`}
                  onClick={() => {
                    setSelectedCreditDealer(d);
                    setOpenSheet('detail');
                  }}
                >
                  <div className="card-top">
                    <div className="avatar num">{i + 1}</div>
                    <div className="card-head">
                      <div className="card-title">{d.name}</div>
                      <div className="card-meta">{`📍 ${d.region || '-'} • ${d.state || '-'}`}</div>
                      {d.mobile && <div className="card-meta num">{`📞 ${d.mobile}`}</div>}
                    </div>
                    {isOd ? (
                      <span className={`badge-st ${sev}`}>
                        {`🔥 ${d.maxDays} day${d.maxDays === 1 ? '' : 's'}`}
                      </span>
                    ) : d.totalBalance > 0 ? (
                      <span className="badge-st st-due">{`Due ${inrShort(d.totalBalance)}`}</span>
                    ) : (
                      <span className="badge-st st-paid">Paid</span>
                    )}
                  </div>
                  <div className="sp-line">{`👤 ${d.salesPerson || '-'}`}</div>
                  <div className="metrics">
                    <div className="metric">
                      <div className="k">Billing</div>
                      <div className="v">{inrCard(d.totalBilling)}</div>
                    </div>
                    <div className="metric">
                      <div className="k">GST</div>
                      <div className="v">{inrCard(d.discountValue)}</div>
                    </div>
                    <div className="metric bal">
                      <div className="k">{isOd ? 'Overdue' : 'Outstanding'}</div>
                      <div className="v">{inrCard(d.totalBalance)}</div>
                    </div>
                  </div>
                  <div className="card-foot">
                    <div>
                      <div className="k">Due Date</div>
                      <div className="v sm">{d.latestDueDate ? formatDate(d.latestDueDate) : '-'}</div>
                    </div>
                    <div className="right">
                      <div className="k">Invoices</div>
                      <div className="v sm">{d.history.length}</div>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty">
              <div className="e-ic">{view === 'overdue' ? '🎉' : '🔍'}</div>
              {view === 'overdue'
                ? 'No overdue records for the selected filters.'
                : 'No records found for the selected filters.'}
            </div>
          )}
        </section>
      </main>

      <div
        className={`backdrop ${openSheet ? 'show' : ''}`}
        id="backdrop"
        onClick={() => setOpenSheet(null)}
      />

      <FilterSheet
        open={openSheet === 'filter'}
        view={view}
        resultCount={resultListLength}
        mainState={mainState}
        creditState={creditState}
        overdueState={overdueState}
        leadsState={leadsState}
        mainOptions={mainOptions}
        creditOptions={creditOptions}
        leadsOptions={leadsOptions}
        onClose={() => setOpenSheet(null)}
        onReset={resetFilters}
        onUpdateMain={setMainState}
        onUpdateCredit={(targetView, updater) => {
          if (targetView === 'overdue') setOverdueState(updater);
          else setCreditState(updater);
        }}
        onUpdateLeads={setLeadsState}
      />

      <SortSheet
        open={openSheet === 'sort'}
        view={view}
        sort={currentState.sort}
        onSelectSort={handleSelectSort}
        onClose={() => setOpenSheet(null)}
      />

      <DetailSheet
        open={openSheet === 'detail'}
        view={view}
        mainDealer={selectedMainDealer}
        creditDealer={selectedCreditDealer}
        hotLead={selectedLead}
        leadsHeaders={leadsHeaders}
        onClose={() => setOpenSheet(null)}
      />

      {isDeveloper && authUser && (
        <SwitchUserSheet
          open={openSheet === 'switchUser'}
          developerUser={authUser}
          switchedUser={switchedUser}
          users={switchUsers}
          loading={switchUsersLoading}
          error={switchUsersError}
          territoryRules={territoryRules}
          onSelectUser={handleSelectSwitchUser}
          onRetry={loadSwitchUsers}
          onClose={() => setOpenSheet(null)}
        />
      )}

      <div className={`toast ${toastVisible ? 'show' : ''}`} id="toast">
        {toastMsg}
      </div>

      <button
        type="button"
        className={`fab-top ${showFabTop ? 'show' : ''}`}
        id="fabTop"
        onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
        aria-label="Back to top"
      >
        <span className="ar">
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 19V6M5 12l7-7 7 7" />
          </svg>
        </span>
        Back to Top
      </button>
    </>
  );
}
