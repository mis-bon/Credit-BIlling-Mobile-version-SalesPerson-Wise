const HOT_LEADS_SS_ID = '10Ujm_LJJf-Jb5VWVcep1CoD1RVOJ1g2Y-3GpRnWY_x8';
const HOT_LEADS_SHEET = 'Pending_Leads_mobile_app';
const HOT_LEADS_GID = 0;
const HOT_LEADS_COLS = 15;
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

async function fetchHotLeads() {
  const url = `https://docs.google.com/spreadsheets/d/${HOT_LEADS_SS_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(HOT_LEADS_SHEET)}`;
  const response = await fetch(url, {
    headers: {Accept: 'text/csv,text/plain,*/*'},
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
    generatedAt: formatGeneratedAt(),
  };
}

interface VercelResponseLike {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => {
    json: (data: unknown) => void;
  };
}

export default async function handler(_req: unknown, res: VercelResponseLike) {
  try {
    const payload = await fetchHotLeads();
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({error: message});
  }
}
