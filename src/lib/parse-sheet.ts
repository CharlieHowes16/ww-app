import { asIso } from './dates';

export type SheetTab = {
  values: unknown[][];
  display: string[][];
};

export type FieldType = 'text' | 'date' | 'money' | 'number' | 'ratio';

export type FieldSpec = {
  key: string;
  aliases: string[];
  type: FieldType;
};

export type TableSpec = {
  id: string;
  label: string;
  need: string[];
  also: string[];
  fields: FieldSpec[];
  keep: (row: ParsedRow) => boolean;
};

export type ParsedRow = Record<string, string | number | null> & { rowNumber: number };

export function normHeader(value: unknown): string {
  return String(value ?? '').replace(/\u00a0/g, ' ').trim().toLowerCase();
}

export function asNumber(value: unknown, display?: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  const source = display == null || display === '' ? value : display;
  let text = String(source ?? '').replace(/\u00a0/g, ' ').trim();
  if (!text || text === '—' || text === '-' || text.toLowerCase() === 'n/a') return null;
  const negative = /^\(.*\)$/.test(text) || text.startsWith('-') || text.startsWith('−');
  text = text.replace(/[£$,%\s]/g, '').replace(/[()−]/g, '');
  if (!text || text === '-') return null;
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  return negative ? -Math.abs(n) : n;
}

export function asRatio(value: unknown, display?: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const shown = String(display ?? '').trim();
  if (shown.endsWith('%')) {
    const pct = asNumber(shown.slice(0, -1), shown.slice(0, -1));
    return pct == null ? null : pct / 100;
  }
  return asNumber(value, display);
}

function castField(type: FieldType, value: unknown, display: unknown): string | number | null {
  if (type === 'text') return String(display == null ? '' : display).trim();
  if (type === 'date') return asIso(value) || asIso(display);
  if (type === 'ratio') return asRatio(value, display);
  return asNumber(value, display);
}

export function findTableHeader(display: string[][], spec: TableSpec): { rowIndex: number; columns: Record<string, number> } | null {
  const limit = Math.min(display.length, 15);
  let best: { rowIndex: number; columns: Record<string, number>; hits: number } | null = null;
  for (let r = 0; r < limit; r += 1) {
    const row = display[r] || [];
    const columns: Record<string, number> = {};
    let hits = 0;
    for (const field of spec.fields) {
      let idx = -1;
      for (const alias of field.aliases) {
        const wanted = normHeader(alias);
        idx = row.findIndex((cell) => normHeader(cell) === wanted);
        if (idx !== -1) break;
      }
      if (idx !== -1) {
        columns[field.key] = idx;
        hits += 1;
      }
    }
    const needOk = spec.need.every((key) => columns[key] != null);
    const alsoOk = !spec.also.length || spec.also.some((key) => columns[key] != null);
    if (needOk && alsoOk && (!best || hits > best.hits)) best = { rowIndex: r, columns, hits };
  }
  return best ? { rowIndex: best.rowIndex, columns: best.columns } : null;
}

export function readRecords(tab: SheetTab | undefined, spec: TableSpec): { records: ParsedRow[]; error?: string; missing?: boolean } {
  if (!tab || !tab.display?.length) return { records: [], missing: !tab };
  const found = findTableHeader(tab.display, spec);
  if (!found) return { records: [], error: `Could not find the header row on ${spec.label}.` };
  const records: ParsedRow[] = [];
  for (let r = found.rowIndex + 1; r < tab.display.length; r += 1) {
    const rec: ParsedRow = { rowNumber: r + 1 };
    for (const field of spec.fields) {
      const idx = found.columns[field.key];
      if (idx == null) {
        rec[field.key] = field.type === 'text' || field.type === 'date' ? '' : null;
        continue;
      }
      const value = tab.values[r] ? tab.values[r][idx] : '';
      const shown = tab.display[r] ? tab.display[r][idx] : '';
      rec[field.key] = castField(field.type, value, shown);
    }
    if (!spec.keep(rec)) continue;
    records.push(rec);
    if (records.length >= 2000) break;
  }
  return { records };
}

export function presentSheet(name: string, display: string[][] | undefined): {
  name: string;
  headers: string[];
  rows: string[][];
  total: number;
  truncated: boolean;
  missing: boolean;
} {
  const rows = (display || [])
    .map((row) =>
      (row || []).map((cell) => {
        const text = String(cell ?? '').trim();
        return text.length > 300 ? `${text.slice(0, 297)}...` : text;
      })
    )
    .filter((row) => row.some((cell) => cell !== ''));
  if (!rows.length) return { name, headers: [], rows: [], total: 0, truncated: false, missing: false };
  let lastCol = 0;
  for (const row of rows) {
    for (let i = row.length - 1; i >= 0; i -= 1) {
      if (row[i] !== '') {
        if (i + 1 > lastCol) lastCol = i + 1;
        break;
      }
    }
  }
  const trimmed = rows.map((row) => Array.from({ length: lastCol }, (_, i) => row[i] || ''));
  const body = trimmed.slice(1);
  const truncated = body.length > 160;
  return {
    name,
    headers: trimmed[0],
    rows: truncated ? body.slice(0, 160) : body,
    total: trimmed.length - 1,
    truncated,
    missing: false,
  };
}

export function sheetFrom(name: string, headers: string[], rows: string[][]) {
  return { name, headers, rows, total: rows.length, truncated: false, missing: false };
}
