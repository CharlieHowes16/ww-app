"use client";

import { useMemo, useState } from "react";
import type { BooksPayload, Pair } from "@/lib/books";
import { formatDayYear, formatUk } from "@/lib/dates";
import { formatGbp, formatPct } from "@/lib/format";
import { useBooks } from "../books-context";
import { PairDrawer } from "../drawer";
import { Bone, inputClass, PageIntro, RoiPill } from "../ui";

export function SalesView() {
  const books = useBooks();
  return (
    <Ledger
      rows={books.data?.books.sales || []}
      loading={!books.data}
      error={books.error}
      onRetry={books.refresh}
      search={(row, q) => `${row.sku} ${row.item} ${row.platform}`.toLowerCase().includes(q)}
      pairFor={(row, data) => data.pairs.find((pair) => pair.sku === row.sku) || null}
      columns={[
        { key: "date", label: "Date", sort: (row) => row.date, render: (row) => formatDayYear(row.date) },
        { key: "sku", label: "SKU", sort: (row) => row.sku, render: (row) => row.sku },
        { key: "item", label: "Pair", sort: (row) => row.item, render: (row) => row.item },
        { key: "platform", label: "Platform", sort: (row) => row.platform, render: (row) => row.platform },
        { key: "revenue", label: "Revenue", align: "right", sort: (row) => row.revenue || 0, render: (row) => formatGbp(row.revenue) },
        { key: "cost", label: "Cost", align: "right", sort: (row) => row.cost || 0, render: (row) => formatGbp(row.cost) },
        { key: "profit", label: "Profit", align: "right", sort: (row) => row.profit || 0, render: (row) => formatGbp(row.profit) },
        { key: "roi", label: "ROI", align: "right", sort: (row) => row.roi || 0, render: (row) => <RoiPill ratio={row.roi} /> },
      ]}
      card={(row) => (
        <CardTitle sku={row.sku} title={row.item} meta={`${formatDayYear(row.date) || "No date"} · ${row.platform || "—"}`} values={[["Revenue", formatGbp(row.revenue)], ["Profit", formatGbp(row.profit)], ["ROI", formatPct(row.roi)]]} />
      )}
      title="Sales"
      detail="What sold, the profit, and the platform."
    />
  );
}

export function PurchasesView() {
  const { data, error, refresh } = useBooks();
  return (
    <Ledger
      rows={data?.books.purchases || []}
      loading={!data}
      error={error}
      onRetry={refresh}
      search={(row, q) => `${row.sku} ${row.product} ${row.seller} ${row.size}`.toLowerCase().includes(q)}
      pairFor={(row, data) => data.pairs.find((pair) => pair.sku === row.sku) || null}
      columns={[
        { key: "date", label: "Date", sort: (row) => row.date, render: (row) => formatDayYear(row.date) },
        { key: "sku", label: "SKU", sort: (row) => row.sku, render: (row) => row.sku },
        { key: "product", label: "Product", sort: (row) => row.product, render: (row) => row.product },
        { key: "size", label: "Size", sort: (row) => row.size, render: (row) => `${row.size}${row.gender ? ` · ${row.gender}` : ""}` },
        { key: "cost", label: "Cost", align: "right", sort: (row) => row.totalCost || 0, render: (row) => formatGbp(row.totalCost) },
        { key: "est", label: "Est. sale", align: "right", sort: (row) => row.revenueEst || 0, render: (row) => formatGbp(row.revenueEst) },
        { key: "profit", label: "Est. profit", align: "right", sort: (row) => row.profitEst || 0, render: (row) => formatGbp(row.profitEst) },
        { key: "roi", label: "Est. ROI", align: "right", sort: (row) => row.roiEst || 0, render: (row) => <RoiPill ratio={row.roiEst} /> },
      ]}
      card={(row) => (
        <CardTitle sku={row.sku} title={row.product} meta={`${row.size || "—"} · ${row.gender || "—"}`} values={[["Cost", formatGbp(row.totalCost)], ["Est. profit", formatGbp(row.profitEst)], ["ROI", formatPct(row.roiEst)]]} />
      )}
      title="Purchases"
      detail="Cost, the estimate, and who you bought from."
    />
  );
}

export function ExpensesView() {
  const { data, error, refresh } = useBooks();
  const [category, setCategory] = useState("All");
  const categories = useMemo(() => {
    const set = new Set((data?.books.expenses || []).map((row) => row.category).filter(Boolean));
    return ["All", ...set];
  }, [data]);
  const rows = (data?.books.expenses || []).filter((row) => category === "All" || row.category === category);
  const total = rows.reduce((sum, row) => sum + (row.cost || 0), 0);
  return (
    <div>
      <div className="mx-auto w-full max-w-[1120px] px-4 pt-5 md:px-8">
        <PageIntro title="Expenses" detail="Everything that is not a pair." />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {categories.map((item) => (
            <button key={item} type="button" onClick={() => setCategory(item)} className={`h-10 rounded-full px-3.5 text-[13px] font-medium ${category === item ? "bg-ink text-bg" : "border border-line bg-surface text-soft"}`}>{item}</button>
          ))}
          <span className="num ml-auto text-sm font-medium text-ink">{formatGbp(total)}</span>
        </div>
      </div>
      <Ledger
        rows={rows}
        loading={!data}
        error={error}
        onRetry={refresh}
        search={(row, q) => `${row.expense} ${row.category} ${row.notes}`.toLowerCase().includes(q)}
        columns={[
          { key: "date", label: "Date", sort: (row) => row.date, render: (row) => formatDayYear(row.date) },
          { key: "expense", label: "Expense", sort: (row) => row.expense, render: (row) => row.expense },
          { key: "category", label: "Category", sort: (row) => row.category, render: (row) => row.category },
          { key: "method", label: "Method", sort: (row) => row.paymentMethod, render: (row) => row.paymentMethod },
          { key: "notes", label: "Notes", sort: (row) => row.notes, render: (row) => row.notes },
          { key: "cost", label: "Cost", align: "right", sort: (row) => row.cost || 0, render: (row) => formatGbp(row.cost) },
        ]}
        card={(row) => <CardTitle title={row.expense} meta={row.category} values={[["Cost", formatGbp(row.cost)], ["Date", formatDayYear(row.date)], ["", ""]]} />}
      />
    </div>
  );
}

export function BudgetView() {
  const { data, error, refresh } = useBooks();
  if (!data) return <div className="p-8"><Bone className="h-40" /></div>;
  const week = data.books.thisWeek;
  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 py-5 md:px-8 md:py-8">
      <section className="lift rounded-[22px] border border-line bg-surface p-5 md:p-6">
        <h1 className="text-[26px] font-semibold tracking-tight">Weekly stock budget</h1>
        <p className="mt-1 max-w-xl text-sm text-muted">Sunday to Saturday, starting fresh each Sunday. £{data.books.rule.base} to start, plus £{data.books.rule.bonus} for every {data.books.rule.every} all-time sales. It does not reset with the week. Spending stops at £0. The month in the books runs from the 12th to the 11th.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <Stat label="This week" value={`${formatDayYear(week.start).replace(/\s\d{4}$/, "")} – ${formatDayYear(week.end)}`} />
          <Stat label="Spent" value={formatGbp(week.spend)} />
          <Stat label="Budget" value={formatGbp(week.budget)} />
          <Stat label="Left" value={week.left < 0 ? "£0" : formatGbp(week.left)} />
        </div>
        {week.left < 0 ? <p className="mt-3 text-sm text-bad">Hard stop. Over by {formatGbp(-week.left)}.</p> : null}
        <p className="mt-3 text-xs text-muted">
          Budget is {formatGbp(week.base, false)} plus {formatGbp(week.bonusEach, false)} for every {week.every} all-time sales. This week uses <span className="num">{week.tierSales}</span>.
        </p>
      </section>
      {error ? <p className="text-sm text-bad">{error} <button type="button" onClick={refresh}>Retry</button></p> : null}
      <Ledger
        bare
        rows={[...data.books.weeks].reverse()}
        loading={false}
        error={null}
        onRetry={refresh}
        search={(row, q) => `${row.start} ${formatUk(row.start)}`.includes(q)}
        columns={[
          { key: "start", label: "Week", sort: (row) => row.start, render: (row) => `${formatDayYear(row.start)} – ${formatDayYear(row.end)}` },
          { key: "sales", label: "Sales", align: "right", sort: (row) => row.sales, render: (row) => String(row.sales) },
          { key: "spend", label: "Spent", align: "right", sort: (row) => row.spend, render: (row) => formatGbp(row.spend) },
          { key: "budget", label: "Budget", align: "right", sort: (row) => row.budget, render: (row) => formatGbp(row.budget) },
          { key: "bonus", label: "Bonus", align: "right", sort: (row) => row.bonus, render: (row) => formatGbp(row.bonus) },
          { key: "left", label: "Left", align: "right", sort: (row) => row.left, render: (row) => formatGbp(row.left) },
          { key: "goal", label: "Sheet goal", align: "right", sort: (row) => row.sheetGoal || 0, render: (row) => formatGbp(row.sheetGoal) },
        ]}
        card={(row) => <CardTitle title={`${formatDayYear(row.start)} – ${formatDayYear(row.end)}`} meta={`${row.sales} sales`} values={[["Spent", formatGbp(row.spend)], ["Budget", formatGbp(row.budget)], ["Left", formatGbp(row.left)]]} />}
      />
    </div>
  );
}

export function BooksView() {
  const { data, error, refresh } = useBooks();
  const [name, setName] = useState("Inventory Tracker");
  const [q, setQ] = useState("");
  if (!data) return <div className="p-8"><Bone className="h-64" /></div>;
  const sheet = data.books.sheets.find((item) => item.name === name) || data.books.sheets[0];
  const needle = q.trim().toLowerCase();
  const rows = (sheet?.rows || []).filter((row) => !needle || row.join(" ").toLowerCase().includes(needle));
  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 py-5 md:px-8 md:py-8">
      <PageIntro title="Books" detail="Every tab in WW Bookkeeping, as it was read." />
      <div className="chip-scroll -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {data.books.sheets.map((item) => (
          <button key={item.name} type="button" onClick={() => setName(item.name)} className={`h-10 shrink-0 rounded-full px-3.5 text-[13px] font-medium ${item.name === sheet?.name ? "bg-ink text-bg" : "border border-line bg-surface text-soft"}`}>
            {item.name}
          </button>
        ))}
      </div>
      <input value={q} onChange={(event) => setQ(event.target.value)} placeholder={`Search ${sheet?.name || "this tab"}`} className={inputClass} />
      {error ? <p className="text-sm text-bad">{error} <button type="button" onClick={refresh}>Retry</button></p> : null}
      {sheet?.missing ? <p className="text-sm text-muted">This tab is not in the sheet yet.</p> : null}
      <div className="overflow-x-auto rounded-[22px] border border-line bg-surface">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.12em] text-muted">
              {(sheet?.headers || []).map((header, index) => <th key={`${header}-${index}`} className="px-3 py-3 font-medium">{header}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-b border-line last:border-0">
                {row.map((cell, cellIndex) => <td key={cellIndex} className="num max-w-[280px] truncate px-3 py-2.5 align-top">{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {sheet && rows.length === 0 ? <p className="px-4 py-8 text-sm text-muted">Nothing in this tab matches.</p> : null}
      </div>
      {sheet?.truncated ? <p className="text-xs text-muted">Showing the first 160 rows.</p> : null}
    </div>
  );
}

type Column<T> = {
  key: string;
  label: string;
  align?: "right";
  sort: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
};

function Ledger<T>({
  rows,
  columns,
  search,
  card,
  pairFor,
  loading,
  error,
  onRetry,
  bare = false,
  title,
  detail,
}: {
  rows: T[];
  columns: Column<T>[];
  search: (row: T, q: string) => boolean;
  card: (row: T) => React.ReactNode;
  pairFor?: (row: T, data: BooksPayload) => Pair | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  bare?: boolean;
  title?: string;
  detail?: string;
}) {
  const books = useBooks();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(columns[0]?.key || "");
  const [dir, setDir] = useState<-1 | 1>(-1);
  const [open, setOpen] = useState<Pair | null>(null);
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const column = columns.find((item) => item.key === sort) || columns[0];
    return rows
      .filter((row) => !needle || search(row, needle))
      .sort((a, b) => {
        const av = column.sort(a);
        const bv = column.sort(b);
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
  }, [rows, q, sort, dir, columns, search]);

  const body = (
    <>
      {!bare && title ? <PageIntro title={title} detail={detail} /> : null}
      {!bare ? (
        <div className="flex gap-2">
          <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search" className={inputClass} aria-label={title ? `Search ${title.toLowerCase()}` : "Search"} />
        </div>
      ) : null}
      {error ? <p className="text-sm text-bad">{error} <button type="button" onClick={onRetry}>Retry</button></p> : null}
      {loading ? <Bone className="h-64" /> : null}
      <div className="hidden overflow-hidden rounded-[22px] border border-line bg-surface md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.12em] text-muted">
              {columns.map((column) => (
                <th key={column.key} className={`px-3 py-3 font-medium ${column.align === "right" ? "text-right" : ""}`}>
                  <button type="button" onClick={() => {
                    if (sort === column.key) setDir((current) => (current === 1 ? -1 : 1));
                    else { setSort(column.key); setDir(-1); }
                  }}>{column.label}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, index) => (
              <tr
                key={index}
                onClick={() => {
                  if (!pairFor || !books.data) return;
                  const pair = pairFor(row, books.data.books);
                  if (pair) setOpen(pair);
                }}
                className={`border-b border-line transition-colors last:border-0 ${pairFor ? "cursor-pointer hover:bg-surface-2" : ""}`}
              >
                {columns.map((column) => (
                  <td key={column.key} className={`num px-3 py-3.5 ${column.align === "right" ? "text-right" : ""}`}>{column.render(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && !loading ? <p className="px-4 py-10 text-sm text-muted">Nothing matches.</p> : null}
      </div>
      <div className="grid gap-2.5 md:hidden">
        {visible.map((row, index) => (
          <button key={index} type="button" onClick={() => {
            if (!pairFor || !books.data) return;
            const pair = pairFor(row, books.data.books);
            if (pair) setOpen(pair);
          }} className="min-h-14 rounded-[20px] border border-line bg-surface p-4 text-left">{card(row)}</button>
        ))}
        {visible.length === 0 && !loading ? <p className="py-8 text-sm text-muted">Nothing matches.</p> : null}
      </div>
      <PairDrawer pair={open} onClose={() => setOpen(null)} />
    </>
  );
  if (bare) return <div className="flex flex-col gap-3">{body}</div>;
  return <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 py-5 md:px-8 md:py-8">{body}</div>;
}

function CardTitle({ sku, title, meta, values }: { sku?: string; title: string; meta: string; values: string[][] }) {
  return (
    <span className="block">
      {sku ? <span className="num text-xs text-muted">{sku}</span> : null}
      <span className="mt-0.5 block font-medium">{title}</span>
      <span className="block text-xs text-muted">{meta}</span>
      <span className="mt-3 grid grid-cols-3 gap-2">
        {values.map(([label, value]) => (
          <span key={label || value}>
            <span className="block text-[10px] uppercase tracking-[0.12em] text-muted">{label}</span>
            <span className="num text-sm">{value}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-bg px-3 py-3">
      <div className="text-[11px] uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className="num mt-1 text-lg">{value}</div>
    </div>
  );
}
