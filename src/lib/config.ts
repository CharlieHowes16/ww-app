export type AppConfig = {
  password: string;
  sessionSecret: string;
  clientEmail: string;
  privateKey: string;
  spreadsheetId: string;
  vintedFolderId: string;
  ebayDepopFolderId: string;
  budgetBase: number;
  budgetBonus: number;
  budgetEvery: number;
};

function num(value: string | undefined, fallback: number): number {
  if (!value || !value.trim()) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function readConfig(): AppConfig {
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  return {
    password: process.env.WW_APP_PASSWORD || "",
    sessionSecret: process.env.WW_SESSION_SECRET || "",
    clientEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "",
    privateKey,
    spreadsheetId: process.env.WW_SPREADSHEET_ID || "",
    vintedFolderId: process.env.WW_VINTED_FOLDER_ID || "",
    ebayDepopFolderId: process.env.WW_EBAY_DEPOP_FOLDER_ID || "",
    budgetBase: num(process.env.WW_WEEKLY_BASE_GBP, 250),
    budgetBonus: num(process.env.WW_BONUS_PER_FIVE_GBP, 50),
    budgetEvery: num(process.env.WW_BONUS_EVERY_N, 5),
  };
}

export function googleReady(config = readConfig()): boolean {
  return Boolean(config.clientEmail && config.privateKey && config.spreadsheetId);
}

export function driveReady(config = readConfig()): boolean {
  return googleReady(config) && Boolean(config.vintedFolderId && config.ebayDepopFolderId);
}

export function passwordReady(config = readConfig()): boolean {
  return Boolean(config.password && config.sessionSecret);
}
