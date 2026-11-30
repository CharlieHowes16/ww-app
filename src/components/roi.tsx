"use client";

import { useState } from "react";
import { formatGbp, formatPct, parseMoneyInput } from "@/lib/format";
import { outcome, targetSalePrice } from "@/lib/pricing";
import { Field, inputClass } from "./ui";

export function RoiCalculator() {
  const [buy, setBuy] = useState("");
  const [sell, setSell] = useState("");
  const cost = parseMoneyInput(buy);
  const sale = parseMoneyInput(sell);
  const at80 = cost ? targetSalePrice(cost, 0.8) : null;
  const at100 = cost ? targetSalePrice(cost, 1) : null;
  const custom = cost && sale ? outcome(cost, sale) : null;
  const invalid = buy.trim() !== "" && !cost;

  return (
    <div>
      <Field label="Buy price" hint={invalid ? "Enter a price in pounds." : "Targets update as you type."}>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">£</span>
          <input
            inputMode="decimal"
            value={buy}
            onChange={(event) => setBuy(event.target.value)}
            placeholder="0.00"
            className={`${inputClass} num h-14 pl-8 text-2xl`}
            aria-label="Buy price in pounds"
          />
        </div>
      </Field>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Target label="80% ROI" value={at80} />
        <Target label="100% ROI" value={at100} />
      </div>
      <div className="mt-4">
        <Field label="Or a target sale">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">£</span>
            <input
              inputMode="decimal"
              value={sell}
              onChange={(event) => setSell(event.target.value)}
              placeholder="0.00"
              className={`${inputClass} num pl-8`}
              aria-label="Target sale price"
            />
          </div>
        </Field>
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Estimated profit</div>
            <div className={`num mt-1 text-xl ${custom && custom.profit < 0 ? "text-bad" : "text-ink"}`}>
              {custom ? formatGbp(custom.profit) : "—"}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Estimated ROI</div>
            <div className="num mt-1 text-xl text-accent">{custom ? formatPct(custom.roi) : "—"}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Target({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 px-3 py-3">
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className="num mt-1 text-xl text-ink">{value == null ? "—" : formatGbp(value)}</div>
      <div className="mt-0.5 text-xs text-muted">sell for</div>
    </div>
  );
}
