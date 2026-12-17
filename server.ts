import 'dotenv/config';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SPREADSHEET_ID = '1an2eMicWAo9nSHfHYhqGHo5WWu9aQwAM_q87Ck8jfug';
const MAIN_GID = '1515063395'; // Sales Register From_2023
const CREDIT_GID = '806769477'; // Credit_System
const MOB_APP_USERS_SHEET = 'Mob_App_Users';
const STATE_WISE_SHEET = 'Sales_Person_StateWise';
const DISTRICT_WISE_SHEET = 'Sales_Person_DistrictWise';
const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbw1AiNT68-6EyTe_uMORYUNuprohQo9aR3E9rswkg4WmAbes-LYvbOLn9RcsHd08o2blw/exec';
const MAIN_COLS = 20;
const CREDIT_COLS = 19;

const HOT_LEADS_SS_ID = '10Ujm_LJJf-Jb5VWVcep1CoD1RVOJ1g2Y-3GpRnWY_x8';
const HOT_LEADS_SHEET = 'Pending_Leads_mobile_app';
const HOT_LEADS_GID = 0;
const HOT_LEADS_COLS = 15; // A:O

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

type CellValue = string | number;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQ = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQ = true;
      } else if (ch === ',') {
        row.push(cur);
        cur = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(cur);
        rows.push(row);
        row = [];
        cur = '';
      } else if (ch === '\n') {
        row.push(cur);
        rows.push(row);
        row = [];
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

function normalizeSheetDate(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}`;
  }

  const dmyText = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2,4})$/);
  if (dmyText) {
    const monIdx = MONTHS.indexOf(dmyText[2].toLowerCase());
    if (monIdx >= 0) {
      let year = Number(dmyText[3]);
      if (year < 100) year += 2000;
      return `${year}-${pad2(monIdx + 1)}-${pad2(Number(dmyText[1]))}`;
    }
  }
  return s;
}

function normalizeCell(raw: string | undefined, colIdx: number, dateCols: Set<number>, numCols: Set<number>): CellValue {
  const val = raw == null ? '' : raw;
  if (dateCols.has(colIdx)) {
    return normalizeSheetDate(val);
  }
  if (numCols.has(colIdx)) {
    const cleaned = val.replace(/,/g, '').trim();
    if (!cleaned) return '';
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : val;
  }
  return val;
}

async function fetchSheetCsv(
  gid: string,
  sheetLabel: string,
  maxCols: number,
  keyIdx: number,
  dateCols: number[],
  numCols: number[]
): Promise<CellValue[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export?format=csv&gid=${gid}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'text/csv,text/plain,*/*',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch sheet "${sheetLabel}" (${response.status})`);
  }

  const csvText = await response.text();
  if (csvText.trimStart().startsWith('<')) {
    throw new Error(`Sheet "${sheetLabel}" is not publicly readable`);
  }

  const parsed = parseCSV(csvText);
  const dateSet = new Set(dateCols);
  const numSet = new Set(numCols);
  const out: CellValue[][] = [];

  for (let i = 1; i < parsed.length; i++) {
    const rawRow = parsed[i];
    if (!rawRow || rawRow.length === 0) continue;
    const keyVal = rawRow[keyIdx] == null ? '' : rawRow[keyIdx].trim();
    if (!keyVal) continue;

    const r: CellValue[] = [];
    for (let c = 0; c < maxCols; c++) {
      r.push(normalizeCell(rawRow[c], c, dateSet, numSet));
    }
    out.push(r);
  }

  return out;
}

async function fetchHotLeadsCsv() {
  const url = `https://docs.google.com/spreadsheets/d/${HOT_LEADS_SS_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(HOT_LEADS_SHEET)}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'text/csv,text/plain,*/*',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch Hot Leads sheet (${response.status})`);
  }

  const csvText = await response.text();
  if (csvText.trimStart().startsWith('<')) {
    throw new Error('Hot Leads sheet is not publicly readable');
  }

  const parsed = parseCSV(csvText);
  const headerRow = parsed[0] || [];
  const headers: string[] = [];
  for (let c = 0; c < HOT_LEADS_COLS; c++) {
    headers.push((headerRow[c] || '').trim());
  }

  const rows: CellValue[][] = [];
  for (let i = 1; i < parsed.length; i++) {
    const rawRow = parsed[i];
    if (!rawRow || rawRow.length === 0) continue;
    const idVal = rawRow[0] == null ? '' : rawRow[0].trim();
    const bizVal = rawRow[2] == null ? '' : rawRow[2].trim();
    if (!idVal && !bizVal) continue;

    const r: CellValue[] = [];
    for (let c = 0; c < HOT_LEADS_COLS; c++) {
      const val = rawRow[c] == null ? '' : rawRow[c];
      r.push(c === 1 ? normalizeSheetDate(val) : val);
    }
    r.push(i + 1); // index 15 = 1-based sheet row number
    rows.push(r);
  }

  return {
    headers,
    rows,
    ssId: HOT_LEADS_SS_ID,
    gid: HOT_LEADS_GID,
  };
}

function formatGeneratedAt(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find(p => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

interface MobAppUserRow {
  name: string;
  email: string;
  type: string;
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

async function fetchMobAppUsers(): Promise<MobAppUserRow[]> {
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(MOB_APP_USERS_SHEET)}`;
  const response = await fetch(url, {
    headers: {
      Accept: 'text/csv,text/plain,*/*',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch "${MOB_APP_USERS_SHEET}" (${response.status})`);
  }

  const csvText = await response.text();
  if (csvText.trimStart().startsWith('<')) {
    throw new Error(`Sheet "${MOB_APP_USERS_SHEET}" is not publicly readable`);
  }

  const parsed = parseCSV(csvText);
  const users: MobAppUserRow[] = [];
  for (let i = 1; i < parsed.length; i++) {
    const row = parsed[i];
    if (!row || row.length === 0) continue;
    const name = (row[0] || '').trim();
    const email = (row[1] || '').trim().toLowerCase();
    const type = (row[2] || 'User').trim();
    if (!name || !email) continue;
    users.push({name, email, type});
  }
  return users;
}

interface AppsScriptResponse {
  success?: boolean;
  verified?: boolean;
  message?: string;
  error?: string;
  email?: string;
}

function getAppsScriptUrl(): string {
  return (process.env.APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL).trim();
}

async function callAppsScript(params: Record<string, string>): Promise<AppsScriptResponse> {
  const baseUrl = getAppsScriptUrl();
  if (!baseUrl) {
    throw new Error('APPS_SCRIPT_URL is not configured on the server.');
  }

  const target = new URL(baseUrl);
  Object.entries(params).forEach(([k, v]) => {
    target.searchParams.set(k, v);
  });

  const response = await fetch(target.toString(), {
    method: 'GET',
    redirect: 'follow',
    headers: {
      Accept: 'application/json,text/plain,*/*',
    },
  });

  const rawText = await response.text();
  if (rawText.trimStart().startsWith('<')) {
    throw new Error(
      'Apps Script returned an HTML page instead of JSON. Ensure the Web App is deployed with "Who has access: Anyone".'
    );
  }

  try {
    return JSON.parse(rawText) as AppsScriptResponse;
  } catch {
    throw new Error(`Unexpected Apps Script response: ${rawText.slice(0, 140)}`);
  }
}

async function startServer() {
  const app = express();
  const port = 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json());

  app.get('/api/auth/users', async (_req, res) => {
    try {
      const users = await fetchMobAppUsers();
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({
        users: users.map(u => ({
          name: u.name,
          type: u.type,
          maskedEmail: maskEmail(u.email),
        })),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error fetching Mob_App_Users:', message);
      res.status(500).json({error: message});
    }
  });

  app.get('/api/auth/switch-users', async (req, res) => {
    try {
      const asName = typeof req.query?.as === 'string' ? req.query.as.trim() : '';
      if (!asName) {
        res.status(400).json({error: 'Developer name is required.'});
        return;
      }

      const users = await fetchMobAppUsers();
      const requester = users.find(u => u.name.toLowerCase() === asName.toLowerCase());
      if (!requester || requester.type.trim().toLowerCase() !== 'developer') {
        res.status(403).json({error: 'Only Developer accounts can switch user views.'});
        return;
      }

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({
        users: users.map(u => ({
          name: u.name,
          email: u.email,
          maskedEmail: maskEmail(u.email),
          type: u.type,
        })),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error fetching switch users:', message);
      res.status(500).json({error: message});
    }
  });

  app.post('/api/auth/send-otp', async (req, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      if (!name) {
        res.status(400).json({success: false, error: 'Please select a user name.'});
        return;
      }

      const users = await fetchMobAppUsers();
      const user = users.find(u => u.name.toLowerCase() === name.toLowerCase());
      if (!user) {
        res.status(404).json({success: false, error: 'Selected user was not found in Mob_App_Users.'});
        return;
      }

      if (!getAppsScriptUrl()) {
        res.status(503).json({
          success: false,
          error: 'APPS_SCRIPT_URL is not configured on the server. Add your Google Apps Script Web App URL to environment variables.',
        });
        return;
      }

      const result = await callAppsScript({
        action: 'sendOtp',
        email: user.email,
      });

      if (!result.success) {
        res.status(400).json({
          success: false,
          error: result.error || 'Apps Script could not send OTP.',
        });
        return;
      }

      res.json({
        success: true,
        name: user.name,
        type: user.type,
        maskedEmail: maskEmail(user.email),
        message: `6-digit OTP sent to ${maskEmail(user.email)}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error sending OTP:', message);
      res.status(500).json({success: false, error: message});
    }
  });

  app.post('/api/auth/verify-otp', async (req, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

      if (!name) {
        res.status(400).json({success: false, error: 'Please select a user name.'});
        return;
      }
      if (!/^\d{6}$/.test(otp)) {
        res.status(400).json({success: false, error: 'Please enter a valid 6-digit OTP.'});
        return;
      }

      const users = await fetchMobAppUsers();
      const user = users.find(u => u.name.toLowerCase() === name.toLowerCase());
      if (!user) {
        res.status(404).json({success: false, error: 'Selected user was not found in Mob_App_Users.'});
        return;
      }

      if (!getAppsScriptUrl()) {
        res.status(503).json({
          success: false,
          error: 'APPS_SCRIPT_URL is not configured on the server.',
        });
        return;
      }

      const result = await callAppsScript({
        action: 'verifyOtp',
        email: user.email,
        otp,
      });

      if (!result.success || result.verified === false) {
        res.status(401).json({
          success: false,
          error: result.error || 'Invalid or expired OTP.',
        });
        return;
      }

      res.json({
        success: true,
        user: {
          name: user.name,
          email: user.email,
          maskedEmail: maskEmail(user.email),
          type: user.type,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error verifying OTP:', message);
      res.status(500).json({success: false, error: message});
    }
  });

  app.get('/api/sheet-data', async (_req, res) => {
    try {
      const [main, credit] = await Promise.all([
        fetchSheetCsv(MAIN_GID, 'Sales Register From_2023', MAIN_COLS, 1, [0, 19], [10, 11, 12, 13, 14]),
        fetchSheetCsv(CREDIT_GID, 'Credit_System', CREDIT_COLS, 2, [0], [5, 7, 8, 9, 10]),
      ]);

      for (let i = 0; i < main.length; i++) {
        main[i][18] = main[i][18] == null ? '' : String(main[i][18]).trim();
        const lastBilling = main[i][19];
        if (typeof lastBilling === 'string') {
          main[i][19] = lastBilling.trim();
        }
      }
      for (let j = 0; j < credit.length; j++) {
        credit[j][18] = credit[j][18] == null ? '' : String(credit[j][18]).trim();
      }

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({
        main,
        credit,
        generatedAt: formatGeneratedAt(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error fetching sheet data:', message);
      res.status(500).json({error: message});
    }
  });

  app.get('/api/hot-leads', async (_req, res) => {
    try {
      const payload = await fetchHotLeadsCsv();
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({
        ...payload,
        generatedAt: formatGeneratedAt(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error fetching hot leads data:', message);
      res.status(500).json({error: message});
    }
  });

  app.get('/api/territory-rules', async (_req, res) => {
    try {
      const [stateRes, distRes] = await Promise.all([
        fetch(
          `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(STATE_WISE_SHEET)}`,
          {headers: {Accept: 'text/csv,text/plain,*/*'}}
        ),
        fetch(
          `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(DISTRICT_WISE_SHEET)}`,
          {headers: {Accept: 'text/csv,text/plain,*/*'}}
        ),
      ]);

      if (!stateRes.ok) throw new Error(`Failed to fetch "${STATE_WISE_SHEET}" (${stateRes.status})`);
      if (!distRes.ok) throw new Error(`Failed to fetch "${DISTRICT_WISE_SHEET}" (${distRes.status})`);

      const [stateCsv, distCsv] = await Promise.all([stateRes.text(), distRes.text()]);
      if (stateCsv.trimStart().startsWith('<')) {
        throw new Error(`Sheet "${STATE_WISE_SHEET}" is not publicly readable`);
      }
      if (distCsv.trimStart().startsWith('<')) {
        throw new Error(`Sheet "${DISTRICT_WISE_SHEET}" is not publicly readable`);
      }

      const parsedState = parseCSV(stateCsv);
      const stateWise = [];
      for (let i = 1; i < parsedState.length; i++) {
        const row = parsedState[i];
        if (!row || row.length === 0) continue;
        const state = (row[0] || '').trim();
        const salesPerson = (row[1] || '').trim();
        const email = (row[2] || '').trim().toLowerCase();
        const type = (row[4] || '').trim();
        if (!state) continue;
        stateWise.push({state, salesPerson, email, type});
      }

      const parsedDist = parseCSV(distCsv);
      const districtWise = [];
      for (let i = 1; i < parsedDist.length; i++) {
        const row = parsedDist[i];
        if (!row || row.length === 0) continue;
        const district = (row[0] || '').trim();
        const territory = (row[1] || '').trim();
        const salesPerson = (row[2] || '').trim();
        const email = (row[3] || '').trim().toLowerCase();
        const state = (row[5] || '').trim();
        if (!district || !state) continue;
        districtWise.push({district, territory, salesPerson, email, state});
      }

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({
        stateWise,
        districtWise,
        generatedAt: formatGeneratedAt(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error fetching territory rules:', message);
      res.status(500).json({error: message});
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Bonhoeffer Credit Billing running on http://localhost:${port}`);
  });
}

startServer();
