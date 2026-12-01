/** Thursday-to-Wednesday budget weeks, and the 12th-to-11th bookkeeping month. */

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function londonToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function addIsoDays(iso: string, days: number): string {
  const dt = parseIso(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  if (!start || !end) return 0;
  const ms = parseIso(end).getTime() - parseIso(start).getTime();
  return Math.round(ms / 86400000);
}

/** Thursday is the first day of a Wearwhile week. */
export function weekStartThursday(iso: string): string {
  const dt = parseIso(iso);
  const delta = (dt.getUTCDay() - 4 + 7) % 7;
  return addIsoDays(iso, -delta);
}

export function monthWindow(iso: string): { start: string; end: string } {
  const [yearStr, monthStr, dayStr] = iso.split("-");
  let year = Number(yearStr);
  let month = Number(monthStr);
  const day = Number(dayStr);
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
  const end = addIsoDays(`${nextYear}-${pad2(nextMonth)}-12`, -1);
  return { start, end };
}

export function inclusiveDays(start: string, end: string): number {
  if (!start || !end || start > end) return 0;
  return daysBetween(start, end) + 1;
}

/** Google Sheets / Excel serial. Day 0 is 1899-12-30. */
export function serialToIso(serial: number): string {
  const utc = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000;
  return new Date(utc).toISOString().slice(0, 10);
}

export function asIso(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 20000 && value < 80000) {
    return serialToIso(value);
  }
  const s = String(value ?? "").trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const uk = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (uk) return `${uk[3]}-${pad2(Number(uk[2]))}-${pad2(Number(uk[1]))}`;
  return "";
}

export function formatDay(iso: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(parseIso(iso));
}

export function formatDayYear(iso: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseIso(iso));
}

export function formatWeekday(iso: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(parseIso(iso));
}

export function formatUk(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function inSpan(date: string, start: string, end: string): boolean {
  return Boolean(date && start && end && date >= start && date <= end);
}
