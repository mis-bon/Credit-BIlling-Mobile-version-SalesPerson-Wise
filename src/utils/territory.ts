import type {
  AuthSession,
  CellValue,
  DistrictAssignmentRow,
  StateAssignmentRow,
  TerritoryRulesResponse,
} from '../types/dashboard';

export interface DistrictEntry {
  districtNorm: string;
  belongsToMe: boolean;
}

export interface UserTerritoryScope {
  unrestricted: boolean;
  ready: boolean;
  userNameNorm: string;
  userEmailNorm: string;
  fullStates: Set<string>;
  districtDividedStates: Set<string>;
  allDistrictsByState: Map<string, DistrictEntry[]>;
  summaryLabel: string;
}

export function isSalesPersonType(type: string | undefined): boolean {
  return String(type || '')
    .trim()
    .toLowerCase() === 'sales person';
}

export function isDeveloperType(type: string | undefined): boolean {
  return String(type || '')
    .trim()
    .toLowerCase() === 'developer';
}

export function normPlace(v: CellValue): string {
  return String(v ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp: number[] = Array.from({length: n + 1}, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function matchesPersonOrEmail(
  rowSalesPerson: string,
  rowEmail: string,
  userNameNorm: string,
  userEmailNorm: string
): boolean {
  const spNorm = normPlace(rowSalesPerson);
  const emNorm = String(rowEmail || '')
    .trim()
    .toLowerCase();
  if (userEmailNorm && emNorm && emNorm === userEmailNorm) return true;
  if (userNameNorm && spNorm && spNorm === userNameNorm) return true;
  return false;
}

export function buildUserTerritoryScope(
  authUser: AuthSession | null,
  rules: TerritoryRulesResponse | null
): UserTerritoryScope {
  const userNameNorm = normPlace(authUser?.name || '');
  const userEmailNorm = String(authUser?.email || '')
    .trim()
    .toLowerCase();

  if (!authUser || !isSalesPersonType(authUser.type)) {
    return {
      unrestricted: true,
      ready: true,
      userNameNorm,
      userEmailNorm,
      fullStates: new Set(),
      districtDividedStates: new Set(),
      allDistrictsByState: new Map(),
      summaryLabel: 'All States Access',
    };
  }

  if (!rules) {
    return {
      unrestricted: false,
      ready: false,
      userNameNorm,
      userEmailNorm,
      fullStates: new Set(),
      districtDividedStates: new Set(),
      allDistrictsByState: new Map(),
      summaryLabel: 'Loading territory...',
    };
  }

  const districtDividedStates = new Set<string>();
  const allDistrictsByState = new Map<string, DistrictEntry[]>();
  const myTerritories = new Set<string>();
  const myDistrictLabels: string[] = [];

  for (const row of rules.districtWise) {
    const stNorm = normPlace(row.state);
    const distNorm = normPlace(row.district);
    if (!stNorm || !distNorm) continue;

    districtDividedStates.add(stNorm);
    const belongsToMe = matchesPersonOrEmail(row.salesPerson, row.email, userNameNorm, userEmailNorm);
    if (belongsToMe) {
      if (row.territory) myTerritories.add(row.territory.trim());
      myDistrictLabels.push(row.district.trim());
    }

    const list = allDistrictsByState.get(stNorm) || [];
    list.push({districtNorm: distNorm, belongsToMe});
    allDistrictsByState.set(stNorm, list);
  }

  const fullStates = new Set<string>();
  const myFullStateLabels: string[] = [];

  for (const row of rules.stateWise) {
    const stNorm = normPlace(row.state);
    if (!stNorm) continue;
    const typeNorm = normPlace(row.type);
    if (typeNorm.includes('distr')) {
      districtDividedStates.add(stNorm);
      continue;
    }
    if (districtDividedStates.has(stNorm)) {
      continue;
    }
    if (matchesPersonOrEmail(row.salesPerson, row.email, userNameNorm, userEmailNorm)) {
      if (!fullStates.has(stNorm)) {
        fullStates.add(stNorm);
        myFullStateLabels.push(row.state.trim());
      }
    }
  }

  const parts: string[] = [];
  if (myFullStateLabels.length > 0) {
    parts.push(myFullStateLabels.join(', '));
  }
  if (myTerritories.size > 0) {
    parts.push(`${[...myTerritories].join(', ')} (${myDistrictLabels.length} districts)`);
  } else if (myDistrictLabels.length > 0) {
    parts.push(`${myDistrictLabels.length} districts`);
  }

  return {
    unrestricted: false,
    ready: true,
    userNameNorm,
    userEmailNorm,
    fullStates,
    districtDividedStates,
    allDistrictsByState,
    summaryLabel: parts.length > 0 ? parts.join(' • ') : 'No assigned territory',
  };
}

export function isRecordAllowedByTerritory(
  scope: UserTerritoryScope,
  recordState: CellValue,
  recordDistrict: CellValue,
  recordSalesPerson: CellValue
): boolean {
  if (scope.unrestricted) return true;
  if (!scope.ready) return false;

  const stNorm = normPlace(recordState);
  if (!stNorm) return false;

  if (scope.districtDividedStates.has(stNorm)) {
    const entries = scope.allDistrictsByState.get(stNorm) || [];
    const distNorm = normPlace(recordDistrict);

    if (distNorm) {
      // 1. Exact district match
      const exactMatches = entries.filter(e => e.districtNorm === distNorm);
      if (exactMatches.length > 0) {
        return exactMatches.some(e => e.belongsToMe);
      }

      // 2. Prefix / containment match (e.g., "lakhimpur" -> "lakhimpur kheri")
      if (distNorm.length >= 5) {
        const prefixMatches = entries.filter(
          e => e.districtNorm.startsWith(distNorm) || distNorm.startsWith(e.districtNorm)
        );
        if (prefixMatches.length > 0) {
          return prefixMatches.some(e => e.belongsToMe);
        }
      }

      // 3. Small typo match (edit distance <= 2 for district names >= 5 chars)
      if (distNorm.length >= 5) {
        let bestDist = 3;
        let bestMatches: DistrictEntry[] = [];
        for (const entry of entries) {
          const d = editDistance(distNorm, entry.districtNorm);
          if (d < bestDist) {
            bestDist = d;
            bestMatches = [entry];
          } else if (d === bestDist) {
            bestMatches.push(entry);
          }
        }
        if (bestDist <= 2 && bestMatches.length > 0) {
          return bestMatches.some(e => e.belongsToMe);
        }
      }
    }

    // 4. If district is blank or an unmapped town, fall back to row's Sales Person column
    const rowSpNorm = normPlace(recordSalesPerson);
    return Boolean(scope.userNameNorm && rowSpNorm && rowSpNorm === scope.userNameNorm);
  }

  return scope.fullStates.has(stNorm);
}

const SPREADSHEET_ID = '1an2eMicWAo9nSHfHYhqGHo5WWu9aQwAM_q87Ck8jfug';

export async function fetchTerritoryRulesClientFallback(): Promise<TerritoryRulesResponse> {
  const fetchGvizRows = async (sheetName: string): Promise<string[][]> => {
    const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}`;
    const txt = await (await fetch(url)).text();
    const m = txt.match(/setResponse\(([\s\S]+)\);?\s*$/);
    if (!m) throw new Error(`Unable to load "${sheetName}" from Google Sheets`);
    const json = JSON.parse(m[1]) as {
      table?: {rows?: Array<{c?: Array<{v?: unknown; f?: string} | null>}>};
    };
    const rows = json.table?.rows || [];
    return rows.map(row =>
      (row.c || []).map(cell => (cell ? String(cell.f ?? cell.v ?? '').trim() : ''))
    );
  };

  const [stateRows, distRows] = await Promise.all([
    fetchGvizRows('Sales_Person_StateWise'),
    fetchGvizRows('Sales_Person_DistrictWise'),
  ]);

  const stateWise: StateAssignmentRow[] = [];
  for (const row of stateRows) {
    const state = (row[0] || '').trim();
    if (!state) continue;
    stateWise.push({
      state,
      salesPerson: (row[1] || '').trim(),
      email: (row[2] || '').trim().toLowerCase(),
      type: (row[4] || '').trim(),
    });
  }

  const districtWise: DistrictAssignmentRow[] = [];
  for (const row of distRows) {
    const district = (row[0] || '').trim();
    const state = (row[5] || '').trim();
    if (!district || !state) continue;
    districtWise.push({
      district,
      territory: (row[1] || '').trim(),
      salesPerson: (row[2] || '').trim(),
      email: (row[3] || '').trim().toLowerCase(),
      state,
    });
  }

  return {stateWise, districtWise};
}

function maskEmailSimple(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

export async function fetchSwitchUsersClientFallback(developerName: string): Promise<AuthSession[]> {
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent('Mob_App_Users')}`;
  const txt = await (await fetch(url)).text();
  const m = txt.match(/setResponse\(([\s\S]+)\);?\s*$/);
  if (!m) throw new Error('Unable to load "Mob_App_Users" from Google Sheets');
  const json = JSON.parse(m[1]) as {
    table?: {rows?: Array<{c?: Array<{v?: unknown; f?: string} | null>}>};
  };
  const rows = json.table?.rows || [];
  const list: AuthSession[] = [];
  const nowIso = new Date().toISOString();
  for (const row of rows) {
    const cells = row.c || [];
    const name = String(cells[0]?.f ?? cells[0]?.v ?? '').trim();
    const email = String(cells[1]?.f ?? cells[1]?.v ?? '')
      .trim()
      .toLowerCase();
    const type = String(cells[2]?.f ?? cells[2]?.v ?? 'User').trim();
    if (!name || !email) continue;
    list.push({
      name,
      email,
      maskedEmail: maskEmailSimple(email),
      type,
      loggedInAt: nowIso,
    });
  }

  const requester = list.find(u => u.name.toLowerCase() === developerName.trim().toLowerCase());
  if (!requester || !isDeveloperType(requester.type)) {
    throw new Error('Only Developer accounts can switch user views.');
  }
  return list;
}
