"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { STOCK_FILTERS, unlistedHoldingLabel, type Pair, type StatusClass } from "@/lib/books";
import { formatGbp } from "@/lib/format";
import { displayedMargin, isActualLoss, stockMarginLabels } from "@/lib/margin";
import { useBooks } from "../books-context";
import { PairDrawer } from "../drawer";
import { AttentionPill, Bone, DaysListed, EstimateTag, inputClass, MarkedAmount, PageIntro, RoiPill, StatusPill } from "../ui";

const SORTS: { id: string; label: string; value: (pair: Pair) => number | string }[] = [
  { id: "new", label: "Newest", value: (pair) => -(pair.purchaseDate ? Number(pair.purchaseDate.replaceAll("-", "")) : 0) },
  { id: "sku", label: "SKU", value: (pair) => pair.sku },
  { id: "profit", label: "Highest profit", value: (pair) => -(displayedMargin(pair).profit ?? -999999) },
  { id: "days", label: "Days listed", value: (pair) => -(pair.daysListed ?? -1) },
  { id: "roi", label: "Highest ROI", value: (pair) => -(displayedMargin(pair).roi ?? -999) },
];

export function StockView() {
  const { data, loading, error, refresh } = useBooks();
  const params = useSearchParams();
  const requested = params.get("filter");
  const [filter, setFilter] = useState(STOCK_FILTERS.some((item) => item.id === requested) ? requested || "all" : "all");
  const [sort, setSort] = useState("new");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Pair | null>(null);

  useEffect(() => {
    if (requested && STOCK_FILTERS.some((item) => item.id === requested)) setFilter(requested);
  }, [requested]);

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
      .filter((pair) => !needle || `${pair.sku} ${pair.item} ${pair.size} ${pair.platform} ${pair.gender} ${pair.notes}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const av = sorter.value(a);
        const bv = sorter.value(b);
        if (typeof av === "number" && typeof bv === "number") return av - bv;
        return String(av).localeCompare(String(bv));
      });
  }, [data, filter, q, sort]);

  if (error && !data) {
    return (
      <Wrap>
        <PageIntro title="Stock" detail="The catalogue didn’t load." />
        <p className="text-sm text-muted">{error}</p>
        <button type="button" onClick={refresh} className="h-11 w-fit rounded-xl bg-ink px-4 text-sm text-bg">Try again</button>
      </Wrap>
    );
  }
  if (!data) {
    return (
      <Wrap>
        <Bone className="h-16 w-48" />
        <Bone className="h-11" />
        <Bone className="h-11" />
        <div className="grid gap-2">
          {Array.from({ length: 5 }, (_, index) => <Bone key={index} className="h-28 rounded-[20px]" />)}
        </div>
      </Wrap>
    );
  }

  return (
    <Wrap>
      <PageIntro title="Stock" detail={`${counts.all ?? 0} pairs in the books. Search, filter, then open one for the full margin.`} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search SKU, name, size" className={inputClass} aria-label="Search stock" />
        <select value={sort} onChange={(event) => setSort(event.target.value)} className={`${inputClass} sm:max-w-[220px]`} aria-label="Sort stock">
          {SORTS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </div>
      <div className="chip-scroll -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {STOCK_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium ${filter === item.id ? "bg-ink text-bg" : "border border-line bg-surface text-soft"}`}
          >
            {item.label}
            <span className={`num ${filter === item.id ? "text-bg/70" : "text-muted"}`}>{counts[item.id] ?? 0}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted"><span className="num">{rows.length}</span> {rows.length === 1 ? "pair" : "pairs"}{loading ? " · updating" : ""}</p>
      <StockTable rows={rows} filter={filter} onOpen={setOpen} />
      <div className="grid gap-2.5 md:hidden">
        {rows.map((pair) => {
          const margin = displayedMargin(pair);
          const estimated = margin.kind === "estimate";
          return (
          <button key={pair.sku} type="button" onClick={() => setOpen(pair)} className="rounded-[20px] border border-line bg-surface p-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="num text-xs text-muted">{pair.sku}</span>
              <span className="flex flex-wrap justify-end gap-1"><StatusPill statusClass={pair.statusClass} status={pair.status} />{pair.needsAttention ? <AttentionPill reason={pair.attentionReason} /> : null}</span>
            </div>
            <div className="mt-1.5 font-medium leading-snug">{pair.item}</div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              {estimated ? <Mini label="Cost" value={formatGbp(pair.cost)} /> : <Mini label="Sold" value={formatGbp(margin.sale)} />}
              <Mini label={estimated ? "Est. profit" : "Profit"} value={formatGbp(margin.profit)} tone={isActualLoss(margin) ? "text-bad" : undefined} />
              <span>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-muted">{estimated ? "Est. ROI" : "ROI"}</span>
                <RoiPill ratio={margin.roi} />
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-2 text-xs text-muted">
              <PairAge pair={pair} />
              {pair.size ? <span>· {pair.size}</span> : null}
              {pair.platform ? <span className="truncate">· {pair.platform}</span> : null}
            </div>
            {pair.priceDrop.stage !== "none" ? <p className="mt-2 text-xs leading-5 text-bad">{pair.priceDrop.label}</p> : null}
          </button>
          );
        })}
        {rows.length === 0 ? <EmptyStock /> : null}
      </div>
      <PairDrawer pair={open} onClose={() => setOpen(null)} />
    </Wrap>
  );
}

function StockTable({ rows, filter, onOpen }: { rows: Pair[]; filter: string; onOpen: (pair: Pair) => void }) {
  const labels = stockMarginLabels(filter, rows);
  const headers = ["SKU", "Pair", "Status", "Days", "Cost", labels.sale, labels.profit, labels.roi];
  return (
    <div className="hidden overflow-x-auto rounded-[22px] border border-line bg-surface md:block">
      <table className="w-full text-sm">
        <thead className="bg-surface text-left text-[11px] uppercase tracking-[0.12em] text-muted">
          <tr className="border-b border-line">
            {headers.map((label, index) => (
              <th key={`${label}-${index}`} className={`px-3 py-3 font-medium ${index >= 3 ? "text-right" : ""}`}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((pair) => {
            const margin = displayedMargin(pair);
            const mark = labels.markEstimates && margin.kind === "estimate";
            return (
              <tr key={pair.sku} onClick={() => onOpen(pair)} className="cursor-pointer border-b border-line last:border-0 transition-colors hover:bg-surface-2">
                <td className="num px-3 py-3 text-muted">{pair.sku}</td>
                <td className="px-3 py-3">
                  <div className="font-medium">{pair.item}</div>
                  <div className="text-xs text-muted">{pair.size}{pair.platform ? ` · ${pair.platform}` : ""}</div>
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-1">
                    <StatusPill statusClass={pair.statusClass as StatusClass} status={pair.status} />
                    {pair.needsAttention ? <AttentionPill reason={pair.attentionReason} /> : null}
                    {pair.priceDrop.stage !== "none" ? <span className="mt-1 block max-w-[220px] text-[11px] leading-4 text-bad">{pair.priceDrop.label}</span> : null}
                  </div>
                </td>
                <td className="px-3 py-3.5 text-right"><PairAge pair={pair} /></td>
                <td className="num px-3 py-3.5 text-right">{formatGbp(pair.cost)}</td>
                <td className="num px-3 py-3.5 text-right"><MarkedAmount value={formatGbp(margin.sale)} mark={mark} /></td>
                <td className={`num px-3 py-3.5 text-right ${isActualLoss(margin) ? "text-bad" : ""}`}><MarkedAmount value={formatGbp(margin.profit)} mark={mark} /></td>
                <td className="px-3 py-3.5 text-right">
                  <span className="inline-flex items-center justify-end gap-1.5">
                    <RoiPill ratio={margin.roi} />
                    {mark ? <EstimateTag /> : null}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 ? <EmptyStock /> : null}
    </div>
  );
}

function EmptyStock() {
  return <p className="px-4 py-10 text-sm text-muted">No pairs match this search.</p>;
}

function PairAge({ pair }: { pair: Pair }) {
  if (pair.statusClass === "notListed") {
    const label = unlistedHoldingLabel(pair.statusClass, pair.daysUnlisted);
    const warn = pair.daysUnlisted != null && pair.daysUnlisted >= 7;
    return <span className={warn ? "text-xs font-medium text-bad" : "text-muted"}>{label}</span>;
  }
  if (pair.statusClass === "pending" && pair.daysListed == null) {
    return <span className="text-muted">In transit</span>;
  }
  return <DaysListed days={pair.daysListed} warn={pair.statusClass !== "pending"} />;
}

function Wrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-3 px-4 py-5 md:px-8 md:py-8">{children}</div>;
}

function Mini({ label, value, tone = "text-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <span>
      <span className="block text-[10px] uppercase tracking-[0.12em] text-muted">{label}</span>
      <span className={`num text-sm ${tone}`}>{value}</span>
    </span>
  );
}
