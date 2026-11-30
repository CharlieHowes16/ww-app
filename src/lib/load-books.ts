import { buildPayload } from './books';
import { authState, budgetSettings } from './config';
import { londonStamp, londonToday } from './dates';
import { buildDemoPayload } from './demo';
import { readSpreadsheet } from './google';
import type { BooksPayload } from './types';

type CacheEntry = { at: number; id: string; payload: BooksPayload };

let cache: CacheEntry | null = null;
const TTL_MS = 60_000;

export function clearBooksCache(): void {
  cache = null;
}

export async function loadBooks(fresh = false): Promise<BooksPayload> {
  const auth = authState();
  if (auth.mode === 'misconfigured') {
    throw new Error(auth.message);
  }
  if (auth.mode === 'demo') {
    return buildDemoPayload(londonToday());
  }
  const id = auth.google.spreadsheetId;
  if (!fresh && cache && cache.id === id && Date.now() - cache.at < TTL_MS) {
    return cache.payload;
  }
  const tabs = await readSpreadsheet(auth.google);
  const budget = budgetSettings();
  const payload = buildPayload(tabs, {
    today: londonToday(),
    budgetBase: budget.base,
    budgetBonus: budget.bonus,
    budgetEvery: budget.every,
  });
  payload.demo = false;
  payload.updatedLondon = londonStamp();
  payload.sheetUrl = `https://docs.google.com/spreadsheets/d/${id}/edit`;
  cache = { at: Date.now(), id, payload };
  return payload;
}
