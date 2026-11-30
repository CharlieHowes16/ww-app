/** Thursday–Wednesday weeks and 12th–11th months, in UTC date maths so BST does not shift a day. */

export function pad2(n: number | string): string {
  const text = String(n);
  return text.length < 2 ? `0${text}` : text;
}

export function addIsoDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** Days the pair has been listed. Open listings run through today. A sale date closes the count. */
export function computeDaysListed(listingDate: string, saleDate: string, today: string): number | null {
  if (!listingDate) return null;
  const closed = saleDate && saleDate.toUpperCase() !== 'N/A' ? saleDate : today;
  const days = daysBetween(listingDate, closed);
  if (days == null || days < 0) return null;
  return days;
}

export function weekStartThursday(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const sinceThursday = (date.getUTCDay() - 4 + 7) % 7;
  return addIsoDays(iso, -sinceThursday);
}

export function monthWindow(iso: string): { start: string; end: string } {
  let [year, month, day] = iso.split('-').map(Number);
  if (day < 12) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
  }
  const start = `${year}-${pad2(month)}-12`;
  let nextMonth = month + 1;
  let nextYear = year;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  return { start, end: addIsoDays(`${nextYear}-${pad2(nextMonth)}-12`, -1) };
}

export function inclusiveDays(start: string, end: string): number {
  if (!start || !end || start > end) return 0;
  const span = daysBetween(start, end);
  return span == null ? 0 : span + 1;
}

export function inSpan(date: string, start: string, end: string): boolean {
  return Boolean(date && start && end && date >= start && date <= end);
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/** Google Sheets serial dates use the 1899-12-30 epoch. */
export function serialToIso(serial: number): string {
  const whole = Math.floor(serial);
  const ms = Date.UTC(1899, 11, 30) + whole * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function asIso(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 20000 && value < 80000) {
    return serialToIso(value);
  }
  const text = String(value ?? '').trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const uk = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (uk) return `${uk[3]}-${pad2(uk[2])}-${pad2(uk[1])}`;
  const named = text.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  if (named) {
    const month = MONTHS[named[2].slice(0, 3).toLowerCase()];
    if (month) return `${named[3]}-${pad2(month)}-${pad2(named[1])}`;
  }
  return '';
}

export function londonToday(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function londonStamp(date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function londonIso(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}`;
}

export function enumerateWeeks(firstIso: string, lastIso: string): string[] {
  const weeks: string[] = [];
  let cursor = weekStartThursday(firstIso);
  const last = weekStartThursday(lastIso);
  let guard = 0;
  while (cursor <= last && guard < 120) {
    weeks.push(cursor);
    cursor = addIsoDays(cursor, 7);
    guard += 1;
  }
  return weeks.length > 80 ? weeks.slice(-80) : weeks;
}

export function enumerateMonths(firstIso: string, lastIso: string): { start: string; end: string }[] {
  const months: { start: string; end: string }[] = [];
  let cursor = monthWindow(firstIso).start;
  const last = monthWindow(lastIso).start;
  let guard = 0;
  while (cursor <= last && guard < 36) {
    const window = monthWindow(cursor);
    months.push(window);
    cursor = addIsoDays(window.end, 1);
    guard += 1;
  }
  return months;
}
