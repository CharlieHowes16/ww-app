"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { unlistedHoldingLabel, type Pair } from "@/lib/books";
import { formatDayYear } from "@/lib/dates";
import { formatGbp, formatPct } from "@/lib/format";
import { Icon } from "./icons";
import { AttentionPill, DaysListed, roiTone, StatusPill } from "./ui";
import { useToast } from "./toast";

export function PairDrawer({ pair, onClose }: { pair: Pair | null; onClose: () => void }) {
  const toast = useToast();
  useEffect(() => {
    if (!pair) return;
    document.body.classList.add("ww-drawer");
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("ww-drawer");
      window.removeEventListener("keydown", onKey);
    };
  }, [pair, onClose]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!pair || !mounted) return null;
  const holding = unlistedHoldingLabel(pair.statusClass, pair.daysUnlisted);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-end md:items-stretch">
      <button type="button" aria-label="Close details" className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="pair-title"
        className="relative flex max-h-[min(92dvh,860px)] w-full flex-col rounded-t-[24px] border border-line bg-surface shadow-[var(--shadow)] md:h-full md:max-h-none md:max-w-[440px] md:rounded-none md:border-y-0 md:border-r-0"
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong md:hidden" />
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
        <div className="flex-1 overflow-y-auto px-5 pt-5 pb-[max(24px,env(safe-area-inset-bottom))]">
          <SplitBar cost={pair.cost} sale={pair.estimatedSale} />
          <div className="mt-4 grid grid-cols-2 gap-3">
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
            <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
              <dt className="text-muted">Days listed</dt>
              <dd><DaysListed days={pair.daysListed} warn={pair.statusClass !== "pending"} /></dd>
            </div>
            <Row label="Platform" value={pair.platform || "—"} />
            <Row label="Size" value={pair.size || "—"} />
            <Row label="Gender" value={pair.gender || "—"} />
            <Row label="Bought" value={formatDayYear(pair.purchaseDate) || "—"} />
            <Row label="Delivered" value={formatDayYear(pair.receivedDate) || "—"} />
            <Row label="Listed" value={formatDayYear(pair.listingDate) || "—"} />
            <Row label="Sale date" value={formatDayYear(pair.saleDate) || "—"} />
            <Row label="Listed price" value={formatGbp(pair.listedPrice)} />
            {pair.priceDrop.stage !== "none" ? <Row label={pair.priceDrop.stage === "dead" ? "Dead stock" : "Price drop"} value={pair.priceDrop.label.replace(/^Listed \d+ days — /, "")} /> : null}
            <Row label="Grade" value={pair.grade || "—"} />
            <Row label="Seller" value={pair.seller || "—"} />
            <Row label="Bought on" value={pair.boughtOn || "—"} />
          </dl>
          <div className="mt-5">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Notes</div>
            <p className="mt-2 text-sm leading-6 text-soft">{pair.notes || "No note on this pair."}</p>
          </div>
          {pair.attentionReason ? <p className="mt-4 text-sm text-bad">{pair.attentionReason}</p> : null}
          {pair.atHomeAlertLabel && pair.atHomeAlertLabel !== pair.attentionReason ? (
            <p className="mt-4 text-sm text-bad">{pair.atHomeAlertLabel}</p>
          ) : null}
          {holding && holding !== pair.attentionReason ? <p className="mt-4 text-sm text-muted">{holding}</p> : null}
          {pair.statusClass === "pending" ? (
            <p className="mt-5 text-sm text-muted">In transit. Listing waits until this pair is in hand.</p>
          ) : null}
          <div className={`${pair.statusClass === "pending" ? "mt-3" : "mt-5"} flex flex-wrap gap-2`}>
            {pair.statusClass !== "sold" && pair.statusClass !== "pending" && pair.statusClass !== "other" ? (
              <Link href={`/upload?sku=${encodeURIComponent(pair.sku)}`} className="inline-flex h-9 items-center rounded-lg bg-ink px-3 text-sm font-medium text-bg">
                Upload photos for this pair
              </Link>
            ) : null}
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
    </div>,
    document.body,
  );
}

function SplitBar({ cost, sale }: { cost: number | null; sale: number | null }) {
  const max = Math.max(cost || 0, sale || 0, 1);
  return (
    <div className="rounded-xl border border-line bg-bg px-3 py-3">
      <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Cost against estimated sale</div>
      <div className="mt-3 space-y-2">
        <Bar label="Buy cost" value={cost} width={((cost || 0) / max) * 100} fill="bg-ink" />
        <Bar label="Est. sale" value={sale} width={((sale || 0) / max) * 100} fill="bg-accent" />
      </div>
    </div>
  );
}

function Bar({ label, value, width, fill }: { label: string; value: number | null; width: number; fill: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>{label}</span>
        <span className="num text-ink">{formatGbp(value)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.max(value ? 4 : 0, width)}%` }} />
      </div>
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
