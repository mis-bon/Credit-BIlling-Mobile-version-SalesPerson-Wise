import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SPREADSHEET_ID = '1an2eMicWAo9nSHfHYhqGHo5WWu9aQwAM_q87Ck8jfug';
const MAIN_GID = '1515063395'; // Sales Register From_2023
const CREDIT_GID = '806769477'; // Credit_System
const MAIN_COLS = 20;
const CREDIT_COLS = 19;

const HOT_LEADS_SS_ID = '1ylabmqWpF-6NKUdHO8DzUiviE88fvylJt4W6N6M_jUE';
const HOT_LEADS_SHEET = 'Master';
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

async function startServer() {
  const app = express();
  const port = 3000;
  const isProd = process.env.NODE_ENV === 'production';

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
