"use client";

import { useState } from "react";
import { formatGbp, formatPct, parseMoneyInput } from "@/lib/format";
import { outcome, targetSalePrice } from "@/lib/pricing";
import { Field, inputClass } from "./ui";

const PRESETS = [15, 20, 25, 30];

export function RoiCalculator() {
  const [buy, setBuy] = useState("");
  const [sell, setSell] = useState("");
  const cost = parseMoneyInput(buy);
  const sale = parseMoneyInput(sell);
  const at80 = cost ? targetSalePrice(cost, 0.8) : null;
  const at100 = cost ? targetSalePrice(cost, 1) : null;
  const custom = cost && sale ? outcome(cost, sale) : null;
  const invalid = buy.trim() !== "" && !cost;
  const customTone = !custom ? "text-muted" : custom.roi >= 0.8 ? "text-accent" : "text-warn";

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
      <div className="mt-3 flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => {
          const active = cost === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => setBuy(String(preset))}
              className={`num h-8 rounded-full px-3 text-xs font-medium ${active ? "bg-ink text-bg" : "border border-line bg-surface text-soft hover:bg-surface-2"}`}
            >
              £{preset}
            </button>
          );
        })}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Target label="80% ROI" value={at80} tone="good" />
        <Target label="100% ROI" value={at100} tone="good" />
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
            <div className={`num mt-1 text-xl ${customTone}`}>{custom ? formatPct(custom.roi) : "—"}</div>
            {custom ? <div className={`mt-1 text-[11px] font-medium ${customTone}`}>{custom.roi >= 0.8 ? "At or above 80%" : "Below the 80% line"}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function Target({ label, value, tone }: { label: string; value: number | null; tone?: "good" }) {
  return (
    <div className={`rounded-xl border px-3 py-3 ${tone === "good" && value != null ? "border-accent/30 bg-accent-soft" : "border-line bg-surface-2"}`}>
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className={`num mt-1 text-xl ${tone === "good" && value != null ? "text-accent" : "text-ink"}`}>{value == null ? "—" : formatGbp(value)}</div>
      <div className="mt-0.5 text-xs text-muted">sell for</div>
    </div>
  );
}
