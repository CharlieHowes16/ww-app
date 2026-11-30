"use client";

import { useEffect } from "react";
import type { Pair } from "@/lib/books";
import { formatDayYear } from "@/lib/dates";
import { formatGbp, formatPct } from "@/lib/format";
import { Icon } from "./icons";
import { AttentionPill, roiTone, StatusPill } from "./ui";
import { useToast } from "./toast";

export function PairDrawer({ pair, onClose }: { pair: Pair | null; onClose: () => void }) {
  const toast = useToast();
  useEffect(() => {
    if (!pair) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pair, onClose]);

  if (!pair) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close details" className="absolute inset-0 bg-ink/30" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="pair-title"
        className="relative flex h-full w-full max-w-[440px] flex-col border-l border-line bg-surface shadow-[var(--shadow)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <div className="num text-[11px] font-medium tracking-[0.14em] text-muted">{pair.sku}</div>
            <h2 id="pair-title" className="mt-1 text-lg font-semibold leading-snug tracking-tight">{pair.item}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <StatusPill statusClass={pair.statusClass} status={pair.status} />
              {pair.needsAttention ? <AttentionPill reason={pair.attentionReason} /> : null}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line hover:bg-surface-2">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-2 gap-3">
            <Metric label="Buy cost" value={formatGbp(pair.cost)} />
            <Metric label="Estimated sale" value={formatGbp(pair.estimatedSale)} />
            <Metric label="Estimated profit" value={formatGbp(pair.estimatedProfit)} tone={pair.estimatedProfit != null && pair.estimatedProfit < 0 ? "text-bad" : "text-ink"} />
            <Metric label="Estimated ROI" value={formatPct(pair.estimatedRoi)} tone={roiTone(pair.estimatedRoi)} />
          </div>
          {pair.statusClass === "sold" ? (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Metric label="Actual sale" value={formatGbp(pair.actualRevenue)} />
              <Metric label="Actual profit" value={formatGbp(pair.actualProfit)} />
              <Metric label="Actual ROI" value={formatPct(pair.actualRoi)} tone={roiTone(pair.actualRoi)} />
              <Metric label="Sold on" value={pair.actualPlatform || "—"} plain />
            </div>
          ) : null}
          <dl className="mt-6 divide-y divide-line border-y border-line">
            <Row label="Days listed" value={pair.daysListed == null ? "—" : String(pair.daysListed)} />
            <Row label="Platform" value={pair.platform || "—"} />
            <Row label="Size" value={pair.size || "—"} />
            <Row label="Gender" value={pair.gender || "—"} />
            <Row label="Bought" value={formatDayYear(pair.purchaseDate) || "—"} />
            <Row label="Listed" value={formatDayYear(pair.listingDate) || "—"} />
            <Row label="Sale date" value={formatDayYear(pair.saleDate) || "—"} />
            <Row label="Listed price" value={formatGbp(pair.listedPrice)} />
            <Row label="Grade" value={pair.grade || "—"} />
            <Row label="Seller" value={pair.seller || "—"} />
            <Row label="Bought on" value={pair.boughtOn || "—"} />
          </dl>
          <div className="mt-5">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Notes</div>
            <p className="mt-2 text-sm leading-6 text-soft">{pair.notes || "No note on this pair."}</p>
          </div>
          {pair.attentionReason ? <p className="mt-4 text-sm text-bad">{pair.attentionReason}</p> : null}
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              className="h-9 rounded-lg border border-line px-3 text-sm hover:bg-surface-2"
              onClick={() => {
                void navigator.clipboard.writeText(pair.sku);
                toast.push(`Copied ${pair.sku}`);
              }}
            >
              Copy SKU
            </button>
            {pair.invoice ? (
              <a href={pair.invoice} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-sm hover:bg-surface-2">
                Invoice
              </a>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Metric({ label, value, tone = "text-ink", plain = false }: { label: string; value: string; tone?: string; plain?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-bg px-3 py-3">
      <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className={`mt-1 text-lg ${plain ? "" : "num"} ${tone}`}>{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="num text-right text-ink">{value}</dd>
    </div>
  );
}
