export type GoogleConfig = {
  email: string;
  key: string;
  spreadsheetId: string;
  vintedFolderId: string;
  ebayDepopFolderId: string;
};

export type AuthState =
  | { mode: 'live'; password: string; secret: string; google: GoogleConfig; passwordIsDefault: false }
  | { mode: 'demo'; password: string; secret: string; passwordIsDefault: boolean }
  | { mode: 'misconfigured'; message: string };

function env(name: string): string {
  return String(process.env[name] || '').trim();
}

export function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n');
}

export function googleConfig(): GoogleConfig | null {
  const email = env('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const key = env('GOOGLE_PRIVATE_KEY');
  const spreadsheetId = env('WW_SPREADSHEET_ID');
  const vintedFolderId = env('WW_VINTED_FOLDER_ID');
  const ebayDepopFolderId = env('WW_EBAY_DEPOP_FOLDER_ID');
  if (!email || !key || !spreadsheetId || !vintedFolderId || !ebayDepopFolderId) return null;
  return {
    email,
    key: normalizePrivateKey(key),
    spreadsheetId,
    vintedFolderId,
    ebayDepopFolderId,
  };
}

export function budgetSettings(): { base: number; bonus: number; every: number } {
  const num = (name: string, fallback: number, min: number) => {
    const raw = env(name);
    if (!raw) return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < min) return fallback;
    return n;
  };
  return {
    base: num('WW_WEEKLY_BASE_GBP', 250, 0),
    bonus: num('WW_BUDGET_BONUS_GBP', 50, 0),
    every: num('WW_BUDGET_EVERY', 5, 1),
  };
}

const DEMO_PASSWORD = 'wearwhile';
const DEMO_SECRET = 'wearwhile-demo-session-not-for-production';

export function authState(): AuthState {
  const email = env('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const key = env('GOOGLE_PRIVATE_KEY');
  const spreadsheetId = env('WW_SPREADSHEET_ID');
  const vinted = env('WW_VINTED_FOLDER_ID');
  const ebay = env('WW_EBAY_DEPOP_FOLDER_ID');
  const anyGoogle = Boolean(email || key || spreadsheetId || vinted || ebay);
  const google = googleConfig();
  const password = env('WW_APP_PASSWORD');
  const secret = env('WW_SESSION_SECRET');
  const secretOk = secret.length >= 16;

  if (anyGoogle && !google) {
    return {
      mode: 'misconfigured',
      message: 'Google setup is incomplete. Add the service account email, private key, spreadsheet id, and both Drive folder ids, or clear all of them to use sample data.',
    };
  }
  if (google && (!password || !secretOk)) {
    return {
      mode: 'misconfigured',
      message: 'Live books stay locked until WW_APP_PASSWORD and WW_SESSION_SECRET (16 or more characters) are set.',
    };
  }
  if (google && password && secretOk) {
    return { mode: 'live', password, secret, google, passwordIsDefault: false };
  }
  return {
    mode: 'demo',
    password: password || DEMO_PASSWORD,
    secret: secretOk ? secret : DEMO_SECRET,
    passwordIsDefault: !password,
  };
}

export function sessionSecret(): string | null {
  const auth = authState();
  if (auth.mode === 'misconfigured') return null;
  return auth.secret;
}
