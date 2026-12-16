const SPREADSHEET_ID = '1an2eMicWAo9nSHfHYhqGHo5WWu9aQwAM_q87Ck8jfug';
const STATE_WISE_SHEET = 'Sales_Person_StateWise';
const DISTRICT_WISE_SHEET = 'Sales_Person_DistrictWise';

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

interface VercelRequestLike {
  method?: string;
}

interface VercelResponseLike {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => {
    json: (data: unknown) => void;
  };
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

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
    const stateWise: Array<{state: string; salesPerson: string; email: string; type: string}> = [];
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
    const districtWise: Array<{district: string; territory: string; salesPerson: string; email: string; state: string}> = [];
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
    res.status(200).json({
      stateWise,
      districtWise,
      generatedAt: formatGeneratedAt(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({error: message});
  }
}
