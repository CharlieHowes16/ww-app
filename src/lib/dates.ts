/** Monday-to-Sunday weeks in Europe/London, and the 12th-to-11th bookkeeping month. */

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

/**
 * Sunday on or before this date.
 * The sample catalogue is anchored here so preview dates stay put.
 * Budget and revenue weeks use weekStartMonday.
 */
export function weekStartSunday(iso: string): string {
  const dt = parseIso(iso);
  const delta = dt.getUTCDay();
  return addIsoDays(iso, -delta);
}

/**
 * Monday 00:00 Europe/London opens a Wearwhile week.
 * Sunday 23:59 closes it. Pass a London calendar date from londonToday.
 */
export function weekStartMonday(iso: string): string {
  const day = parseIso(iso).getUTCDay();
  const delta = day === 0 ? 6 : day - 1;
  return addIsoDays(iso, -delta);
}

/** The next week opens the morning after weekEnd, at 00:00 UK time. */
export function formatBudgetReset(weekEnd: string): string {
  const next = addIsoDays(weekEnd, 1);
  if (!next) return "";
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(parseIso(next));
  return `Resets ${weekday} ${formatDayYear(next)}, 00:00 UK time`;
}

/** Calendar month containing iso. The bookkeeping month is monthWindow, 12th to 11th. */
export function calendarMonthWindow(iso: string): { start: string; end: string } {
  const dt = parseIso(iso);
  const year = dt.getUTCFullYear();
  const month = dt.getUTCMonth();
  const start = `${year}-${pad2(month + 1)}-01`;
  const end = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
  return { start, end };
}

/** Move by whole calendar months. Day-of-month overflow lands on that month's first day. */
export function shiftMonth(iso: string, delta: number): { start: string; end: string } {
  const dt = parseIso(calendarMonthWindow(iso).start);
  dt.setUTCMonth(dt.getUTCMonth() + delta);
  return calendarMonthWindow(dt.toISOString().slice(0, 10));
}

/** `7–13 Dec`, `30 Nov–6 Dec`, or a single `1 Nov`. */
export function formatSpan(start: string, end: string): string {
  if (!start) return "";
  if (!end || start === end) return formatDay(start);
  const a = parseIso(start);
  const b = parseIso(end);
  const sameMonth = a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth();
  if (sameMonth) return `${a.getUTCDate()}\u2013${formatDay(end)}`;
  return `${formatDay(start)}\u2013${formatDay(end)}`;
}

/** Week range. Adds a year when the week leaves the current year, or both years when it crosses 1 Jan. */
export function formatWeekRange(start: string, end: string, today: string): string {
  const startYear = Number(start.slice(0, 4));
  const endYear = Number(end.slice(0, 4));
  if (startYear !== endYear) return `${formatDayYear(start)}\u2013${formatDayYear(end)}`;
  const span = formatSpan(start, end);
  if (startYear !== Number(today.slice(0, 4))) return `${span} ${startYear}`;
  return span;
}

export function formatMonthLabel(iso: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(parseIso(iso));
}

/** Monday–Sunday weeks clipped to a calendar month, so December can read 1–6 Dec, 7–13 Dec, … */
export function monthWeekRanges(start: string, end: string): { start: string; end: string; label: string }[] {
  const ranges: { start: string; end: string; label: string }[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor && end && cursor <= end && guard < 8) {
    const weekEnd = addIsoDays(weekStartMonday(cursor), 6);
    const to = weekEnd > end ? end : weekEnd;
    ranges.push({ start: cursor, end: to, label: formatSpan(cursor, to) });
    cursor = addIsoDays(to, 1);
    guard += 1;
  }
  return ranges;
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
