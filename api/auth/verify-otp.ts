const SPREADSHEET_ID = '1an2eMicWAo9nSHfHYhqGHo5WWu9aQwAM_q87Ck8jfug';
const MOB_APP_USERS_SHEET = 'Mob_App_Users';
const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbw1AiNT68-6EyTe_uMORYUNuprohQo9aR3E9rswkg4WmAbes-LYvbOLn9RcsHd08o2blw/exec';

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

interface MobAppUserRow {
  name: string;
  email: string;
  type: string;
}

async function fetchMobAppUsers(): Promise<MobAppUserRow[]> {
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
}

async function callAppsScript(params: Record<string, string>): Promise<AppsScriptResponse> {
  const baseUrl = (process.env.APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL).trim();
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
    headers: {Accept: 'application/json,text/plain,*/*'},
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

interface VercelRequestLike {
  method?: string;
  body?: unknown;
}

interface VercelResponseLike {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => {
    json: (data: unknown) => void;
  };
}

function readJsonBody(body: unknown): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof body === 'object') {
    return body as Record<string, unknown>;
  }
  return {};
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method && req.method !== 'POST') {
    res.status(405).json({success: false, error: 'Method not allowed'});
    return;
  }

  try {
    const body = readJsonBody(req.body);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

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

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.status(200).json({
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
    res.status(500).json({success: false, error: message});
  }
}
