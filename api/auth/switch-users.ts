const SPREADSHEET_ID = '1an2eMicWAo9nSHfHYhqGHo5WWu9aQwAM_q87Ck8jfug';
const MOB_APP_USERS_SHEET = 'Mob_App_Users';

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

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

interface VercelRequestLike {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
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
    const rawAs = req.query?.as;
    const asName = Array.isArray(rawAs) ? (rawAs[0] || '').trim() : String(rawAs || '').trim();
    if (!asName) {
      res.status(400).json({error: 'Developer name is required.'});
      return;
    }

    const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(MOB_APP_USERS_SHEET)}`;
    const response = await fetch(url, {
      headers: {Accept: 'text/csv,text/plain,*/*'},
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch "${MOB_APP_USERS_SHEET}" (${response.status})`);
    }

    const csvText = await response.text();
    if (csvText.trimStart().startsWith('<')) {
      throw new Error(`Sheet "${MOB_APP_USERS_SHEET}" is not publicly readable`);
    }

    const parsed = parseCSV(csvText);
    const users: Array<{name: string; email: string; maskedEmail: string; type: string}> = [];

    for (let i = 1; i < parsed.length; i++) {
      const row = parsed[i];
      if (!row || row.length === 0) continue;
      const name = (row[0] || '').trim();
      const email = (row[1] || '').trim().toLowerCase();
      const type = (row[2] || 'User').trim();
      if (!name || !email) continue;
      users.push({
        name,
        email,
        maskedEmail: maskEmail(email),
        type,
      });
    }

    const requester = users.find(u => u.name.toLowerCase() === asName.toLowerCase());
    if (!requester || requester.type.trim().toLowerCase() !== 'developer') {
      res.status(403).json({error: 'Only Developer accounts can switch user views.'});
      return;
    }

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json({users});
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({error: message});
  }
}
