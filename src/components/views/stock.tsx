"use client";

import { useMemo, useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { STOCK_FILTERS, type Pair, type StatusClass } from "@/lib/books";
import { formatGbp } from "@/lib/format";
import { useBooks } from "../books-context";
import { PairDrawer } from "../drawer";
import { AttentionPill, Bone, DaysListed, inputClass, RoiPill, StatusPill } from "../ui";

const SORTS: { id: string; label: string; value: (pair: Pair) => number | string }[] = [
  { id: "roi", label: "Highest estimated ROI", value: (pair) => -(pair.estimatedRoi ?? -999) },
  { id: "profit", label: "Highest estimated profit", value: (pair) => -(pair.estimatedProfit ?? -999999) },
  { id: "days", label: "Longest listed", value: (pair) => -(pair.daysListed ?? -1) },
  { id: "sku", label: "SKU", value: (pair) => pair.sku },
];

export function StockView() {
  const { data, loading, error, refresh } = useBooks();
  const params = useSearchParams();
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("roi");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Pair | null>(null);

  useEffect(() => {
    const sku = params.get("sku");
    if (!sku || !data) return;
    const pair = data.books.pairs.find((item) => item.sku === sku);
    if (pair) setOpen(pair);
  }, [params, data]);

  const counts = useMemo(() => {
    const pairs = data?.books.pairs || [];
    const next: Record<string, number> = {};
    for (const item of STOCK_FILTERS) next[item.id] = pairs.filter(item.match).length;
    return next;
  }, [data]);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    const rule = STOCK_FILTERS.find((item) => item.id === filter)?.match || STOCK_FILTERS[0].match;
    const sorter = SORTS.find((item) => item.id === sort) || SORTS[0];
    return data.books.pairs
      .filter(rule)
      .filter((pair) => !needle || `${pair.sku} ${pair.item} ${pair.size} ${pair.platform} ${pair.gender}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const av = sorter.value(a);
        const bv = sorter.value(b);
        if (typeof av === "number" && typeof bv === "number") return av - bv;
        return String(av).localeCompare(String(bv));
      });
  }, [data, filter, q, sort]);

  if (error && !data) {
    return <Wrap><p className="text-sm text-muted">{error}</p><button type="button" onClick={refresh} className="mt-3 h-10 rounded-lg bg-ink px-4 text-sm text-bg">Try again</button></Wrap>;
  }
  if (!data) return <Wrap><Bone className="h-12" /><Bone className="mt-3 h-80" /></Wrap>;

  return (
    <Wrap>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex gap-1.5 overflow-x-auto">
          {STOCK_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium ${filter === item.id ? "bg-ink text-bg" : "border border-line bg-surface text-soft"}`}
            >
              {item.label}
              <span className={`num ${filter === item.id ? "text-bg/70" : "text-muted"}`}>{counts[item.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row md:w-auto md:justify-end">
          <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search SKU, name, size" className={`${inputClass} w-full md:max-w-xs`} />
          <select value={sort} onChange={(event) => setSort(event.target.value)} className={`${inputClass} w-full sm:max-w-[240px]`} aria-label="Sort stock">
            {SORTS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>
      </div>
      <p className="text-xs text-muted"><span className="num">{rows.length}</span> {rows.length === 1 ? "pair" : "pairs"}{loading ? " · updating" : ""}</p>
      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
        <table className="w-full text-sm">
          <thead className="bg-surface text-left text-[11px] uppercase tracking-[0.12em] text-muted">
            <tr className="border-b border-line">
              {["SKU", "Pair", "Status", "Days", "Cost", "Est. sale", "Est. profit", "Est. ROI"].map((label, index) => (
                <th key={label} className={`px-3 py-3 font-medium ${index >= 3 ? "text-right" : ""}`}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((pair) => (
              <tr key={pair.sku} onClick={() => setOpen(pair)} className="cursor-pointer border-b border-line last:border-0 transition-colors hover:bg-surface-2">
                <td className="num px-3 py-3 text-muted">{pair.sku}</td>
                <td className="px-3 py-3">
                  <div className="font-medium">{pair.item}</div>
                  <div className="text-xs text-muted">{pair.size}{pair.platform ? ` · ${pair.platform}` : ""}</div>
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-1">
                    <StatusPill statusClass={pair.statusClass as StatusClass} />
                    {pair.needsAttention ? <AttentionPill reason={pair.attentionReason} /> : null}
                  </div>
                </td>
                <td className="px-3 py-3.5 text-right"><DaysListed days={pair.daysListed} warn={pair.statusClass !== "pending"} /></td>
                <td className="num px-3 py-3.5 text-right">{formatGbp(pair.cost)}</td>
                <td className="num px-3 py-3.5 text-right">{formatGbp(pair.estimatedSale)}</td>
                <td className="num px-3 py-3.5 text-right">{formatGbp(pair.estimatedProfit)}</td>
                <td className="px-3 py-3.5 text-right"><RoiPill ratio={pair.estimatedRoi} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="px-4 py-10 text-sm text-muted">No pairs match.</p> : null}
      </div>
      <div className="grid gap-2 md:hidden">
        {rows.map((pair) => (
          <button key={pair.sku} type="button" onClick={() => setOpen(pair)} className="rounded-2xl border border-line bg-surface p-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="num text-xs text-muted">{pair.sku}</span>
              <span className="flex gap-1"><StatusPill statusClass={pair.statusClass} />{pair.needsAttention ? <AttentionPill /> : null}</span>
            </div>
            <div className="mt-1 font-medium">{pair.item}</div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <Mini label="Cost" value={formatGbp(pair.cost)} />
              <Mini label="Est. profit" value={formatGbp(pair.estimatedProfit)} />
              <span>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted">Est. ROI</span>
                <RoiPill ratio={pair.estimatedRoi} />
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-muted">
              {pair.statusClass === "pending" && pair.daysListed == null ? (
                <span>In transit</span>
              ) : pair.daysListed != null ? (
                <DaysListed days={pair.daysListed} warn={pair.statusClass !== "pending"} />
              ) : (
                <span>Not listed yet</span>
              )}
              {pair.size ? <span>· {pair.size}</span> : null}
            </div>
          </button>
        ))}
        {rows.length === 0 ? <p className="py-8 text-sm text-muted">No pairs match.</p> : null}
      </div>
      <PairDrawer pair={open} onClose={() => setOpen(null)} />
    </Wrap>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 py-5 md:px-8 md:py-8">{children}</div>;
}

function Mini({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <span>
      <span className="block text-[10px] uppercase tracking-[0.12em] text-muted">{label}</span>
      <span className={`num text-sm text-ink ${className}`}>{value}</span>
    </span>
  );
}
