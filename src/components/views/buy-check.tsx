"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BUY_PRESETS,
  DEFAULT_FEES,
  VERDICT_META,
  buyAction,
  evaluateBuy,
  listedPriceGuide,
  parseFeeInput,
  parseFeePercent,
  presetSoldAverage,
  type BuyVerdict,
  type FeeSettings,
  type PresetId,
  type PriceGuide,
  type SoldComp,
} from "@/lib/buy-check";
import { formatGbp, formatPct, moneyRound, parseMoneyInput } from "@/lib/format";
import { useBooks } from "../books-context";
import { Icon } from "../icons";
import { cn } from "../ui";

const STORAGE_KEY = "ww-buy-check-v1";
const EMPTY_SALES: SoldComp[] = [];

const POSTAGE = [
  { label: "£2.99", value: "2.99" },
  { label: "£1.99", value: "1.99" },
  { label: "Free", value: "0" },
];

const TONE: Record<BuyVerdict, { card: string; badge: string; figure: string }> = {
  instant: { card: "border-accent/40 bg-accent-soft", badge: "bg-accent text-bg", figure: "text-accent" },
  target: { card: "border-accent/35 bg-accent-soft", badge: "bg-accent text-bg", figure: "text-accent" },
  offer: { card: "border-warn/40 bg-warn-soft", badge: "bg-warn text-bg", figure: "text-warn" },
  borderline: { card: "border-hot/40 bg-hot-soft", badge: "bg-hot text-bg", figure: "text-hot" },
  walk: { card: "border-bad/40 bg-bad-soft", badge: "bg-bad text-bg", figure: "text-bad" },
};

const fieldClass =
  "w-full rounded-xl border border-line bg-bg text-ink outline-none transition placeholder:text-muted focus:border-ink";

type Mode = "listed" | "allin";

type Draft = {
  preset: PresetId | "custom";
  mode: Mode;
  listed: string;
  sell: string;
  rate: string;
  fixed: string;
  shipping: string;
};

function isPreset(value: string): value is PresetId {
  return BUY_PRESETS.some((preset) => preset.id === value);
}

function readDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    if (parsed.mode !== "listed" && parsed.mode !== "allin") return null;
    if (typeof parsed.listed !== "string" || typeof parsed.sell !== "string") return null;
    if (typeof parsed.rate !== "string" || typeof parsed.fixed !== "string" || typeof parsed.shipping !== "string") return null;
    const preset = parsed.preset === "custom" || (typeof parsed.preset === "string" && isPreset(parsed.preset)) ? parsed.preset : "custom";
    return {
      preset,
      mode: parsed.mode,
      listed: parsed.listed,
      sell: parsed.sell,
      rate: parsed.rate,
      fixed: parsed.fixed,
      shipping: parsed.shipping,
    };
  } catch {
    return null;
  }
}

function formatEditable(value: number): string {
  const rounded = moneyRound(value);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function percentLabel(rate: number): string {
  const pct = Math.round(rate * 1000) / 10;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

export function BuyCheckView() {
  const { data, error } = useBooks();
  const sales = data?.books.sales ?? EMPTY_SALES;
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-3 px-4 py-4 md:px-8 md:py-8">
      <header>
        <h1 className="text-[26px] font-semibold tracking-tight">Buy Check</h1>
        <p className="mt-1 text-sm leading-6 text-muted">90%+ instant. 80%+ is the target. Under 60%, walk away.</p>
      </header>
      <BuyCheck sales={sales} />
      {error && !data ? <p className="text-xs text-muted">Sheets didn’t load. The conservative prices still work.</p> : null}
    </div>
  );
}

export function BuyCheck({ sales }: { sales: SoldComp[] }) {
  const [preset, setPreset] = useState<PresetId | "custom">("custom");
  const [mode, setMode] = useState<Mode>("listed");
  const [listed, setListed] = useState("");
  const [sell, setSell] = useState("");
  const [rate, setRate] = useState("5");
  const [fixed, setFixed] = useState("0.70");
  const [shipping, setShipping] = useState("2.99");
  const [feesOpen, setFeesOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const draft = readDraft();
    if (draft) {
      setPreset(draft.preset);
      setMode(draft.mode);
      setListed(draft.listed);
      setSell(draft.sell);
      setRate(draft.rate);
      setFixed(draft.fixed);
      setShipping(draft.shipping);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      const draft: Draft = { preset, mode, listed, sell, rate, fixed, shipping };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Private mode can refuse storage. The check still works for this visit.
    }
  }, [ready, preset, mode, listed, sell, rate, fixed, shipping]);

  const averages = useMemo(() => {
    const out = new Map<PresetId, { average: number; count: number }>();
    for (const item of BUY_PRESETS) {
      const average = presetSoldAverage(sales, item.id);
      if (average) out.set(item.id, average);
    }
    return out;
  }, [sales]);

  const amount = parseMoneyInput(listed);
  const sellPrice = parseMoneyInput(sell);
  const rateValue = parseFeePercent(rate);
  const fixedValue = parseFeeInput(fixed);
  const shippingValue = parseFeeInput(shipping);
  const feesReady = rateValue != null && fixedValue != null && shippingValue != null;
  const fees: FeeSettings | null = feesReady ? { rate: rateValue, fixed: fixedValue, shipping: shippingValue } : null;
  const result = amount && sellPrice && fees ? evaluateBuy({ mode, amount, sell: sellPrice, fees }) : null;
  const guide = sellPrice && fees ? listedPriceGuide(sellPrice, fees) : null;
  const selected = BUY_PRESETS.find((item) => item.id === preset) ?? null;
  const live = selected ? (averages.get(selected.id) ?? null) : null;
  const listedInvalid = listed.trim() !== "" && !amount;
  const sellInvalid = sell.trim() !== "" && !sellPrice;

  function choosePreset(id: PresetId) {
    const item = BUY_PRESETS.find((entry) => entry.id === id);
    if (!item) return;
    setPreset(id);
    setSell(String(item.sell));
  }

  return (
    <div className="flex flex-col gap-3">
      <section className="lift rounded-[22px] border border-line bg-surface p-4">
        <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Model</div>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Expected sell price presets">
          {BUY_PRESETS.map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => choosePreset(item.id)}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-full px-3 text-[13px] font-medium",
                  active ? "bg-ink text-bg" : "border border-line bg-bg text-soft",
                )}
              >
                {item.label}
                <span className={cn("num ml-1.5", active ? "opacity-70" : "text-muted")}>£{item.sell}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={preset === "custom"}
            onClick={() => setPreset("custom")}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full px-3 text-[13px] font-medium",
              preset === "custom" ? "bg-ink text-bg" : "border border-line bg-bg text-soft",
            )}
          >
            Custom
          </button>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
              {mode === "listed" ? "Listed price" : "All-in total"}
            </span>
          </div>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xl text-muted">£</span>
            <input
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              value={listed}
              onChange={(event) => setListed(event.target.value)}
              onFocus={(event) => event.currentTarget.select()}
              placeholder="0.00"
              aria-label={mode === "listed" ? "Listed price in pounds" : "All-in total in pounds"}
              className={cn(fieldClass, "num h-[72px] pr-12 pl-9 text-[32px] font-semibold tracking-tight")}
            />
            {listed ? (
              <button
                type="button"
                aria-label="Clear price"
                onClick={() => setListed("")}
                className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted"
              >
                <Icon name="close" />
              </button>
            ) : null}
          </div>
          <div role="radiogroup" aria-label="What the price includes" className="mt-2 grid grid-cols-2 rounded-full bg-bg p-1">
            <ModeButton selected={mode === "listed"} onClick={() => setMode("listed")}>
              Listed price
            </ModeButton>
            <ModeButton selected={mode === "allin"} onClick={() => setMode("allin")}>
              All-in total
            </ModeButton>
          </div>
          <p className="mt-2 text-xs text-muted">
            {listedInvalid
              ? "Enter a price in pounds."
              : mode === "listed"
                ? "Buyer protection and postage are added on."
                : "Fees stay out of this total. Max prices still use the settings below."}
          </p>
        </div>
      </section>

      <ResultCard
        result={result}
        guide={guide}
        mode={mode}
        listedAmount={mode === "listed" ? amount : null}
        sellPrice={sellPrice}
        feesReady={feesReady}
        hasSell={Boolean(sellPrice)}
      />

      <section className="lift rounded-[22px] border border-line bg-surface p-4">
        <div className="mb-1.5 flex items-end justify-between gap-3">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Expected sell</span>
          {live ? (
            <button
              type="button"
              onClick={() => setSell(formatEditable(live.average))}
              aria-label={`Use sheets average ${formatGbp(live.average)} from ${live.count} sold`}
              className={cn(
                "num inline-flex min-h-8 items-center rounded-full px-2.5 text-[11px] font-semibold",
                sellPrice === live.average ? "bg-ink text-bg" : "bg-bg text-soft",
              )}
            >
              Sheets {formatGbp(live.average)} · {live.count} sold
            </button>
          ) : null}
        </div>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">£</span>
          <input
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={sell}
            onChange={(event) => setSell(event.target.value)}
            onFocus={(event) => event.currentTarget.select()}
            placeholder="0.00"
            aria-label="Expected sell price in pounds"
            className={cn(fieldClass, "num h-14 pl-8 text-2xl font-semibold")}
          />
        </div>
        <p className="mt-2 text-xs text-muted">
            {sellInvalid
              ? "Enter a price in pounds."
              : selected
                ? live
                  ? `Conservative £${selected.sell}. Tap the sheets chip to use sold pairs instead.`
                  : `Conservative £${selected.sell} until the sheet has a sold pair.`
                : "Type the price you expect to sell it for."}
        </p>

        <FeeEditor
          rate={rate}
          fixed={fixed}
          shipping={shipping}
          open={feesOpen}
          onToggle={() => setFeesOpen((value) => !value)}
          onRate={setRate}
          onFixed={setFixed}
          onShipping={setShipping}
          onReset={() => {
            setRate("5");
            setFixed("0.70");
            setShipping(String(DEFAULT_FEES.shipping));
          }}
          rateValue={rateValue}
          fixedValue={fixedValue}
          shippingValue={shippingValue}
        />
      </section>
    </div>
  );
}

function ModeButton({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn("h-9 rounded-full text-[13px] font-medium", selected ? "bg-ink text-bg" : "text-muted")}
    >
      {children}
    </button>
  );
}

function ResultCard({
  result,
  guide,
  mode,
  listedAmount,
  sellPrice,
  feesReady,
  hasSell,
}: {
  result: ReturnType<typeof evaluateBuy>;
  guide: PriceGuide | null;
  mode: Mode;
  listedAmount: number | null;
  sellPrice: number | null;
  feesReady: boolean;
  hasSell: boolean;
}) {
  const tone = result ? TONE[result.verdict] : null;
  const action = result ? buyAction(result) : null;
  return (
    <section
      aria-live="polite"
      data-verdict={result?.verdict ?? ""}
      className={cn("lift rounded-[22px] border p-4", tone ? tone.card : "border-line bg-surface")}
    >
      {result && tone && action ? (
        <>
          <div className="flex items-start justify-between gap-3">
            <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold", tone.badge)}>
              {VERDICT_META[result.verdict].label}
            </span>
            <div className="text-right">
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">ROI</div>
              <div data-testid="buy-roi" className={cn("num text-[32px] leading-none font-semibold tracking-tight", tone.figure)}>
                {formatPct(result.roi)}
              </div>
            </div>
          </div>
          <p data-testid="buy-action" className="mt-3 text-sm font-medium leading-6">
            {action}
          </p>
          {result.verdict === "walk" ? <p className="mt-1 text-xs font-medium text-bad">Never buy under 60%.</p> : null}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line/80 pt-3">
            <Figure label="Est. profit" value={formatGbp(result.profit)} testId="buy-profit" tone={result.profit < 0 ? "text-bad" : "text-ink"} />
            <Figure label="All-in cost" value={formatGbp(result.allIn)} testId="buy-allin" />
          </div>
          {mode === "listed" ? (
            <p className="num mt-2 text-xs text-muted">
              {formatGbp(listedAmount)} item + {formatGbp(result.fee)} protection + {formatGbp(result.shipping)} post
            </p>
          ) : (
            <p className="mt-2 text-xs text-muted">All-in total. Protection and postage are not added again.</p>
          )}
        </>
      ) : (
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Verdict</div>
          <p className="mt-1 text-sm text-soft">
            {!feesReady ? "Check the fee fields." : !hasSell ? "Pick a model, or type the price you expect to sell for." : "Enter the listed price."}
          </p>
        </div>
      )}
      <CheatStrip guide={guide} listed={listedAmount} sellPrice={sellPrice} />
    </section>
  );
}

function Figure({ label, value, testId, tone = "text-ink" }: { label: string; value: string; testId: string; tone?: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</div>
      <div data-testid={testId} className={cn("num mt-1 text-xl font-semibold tracking-tight", tone)}>
        {value}
      </div>
    </div>
  );
}

function CheatStrip({ guide, listed, sellPrice }: { guide: PriceGuide | null; listed: number | null; sellPrice: number | null }) {
  const active = activeBand(listed, guide);
  const cells = [
    { key: "instant" as const, kicker: "90%", label: "Instant", value: guide?.instant ?? null },
    { key: "target" as const, kicker: "80%", label: "Target", value: guide?.target ?? null },
    { key: "hard" as const, kicker: "60%", label: "Hard max", value: guide?.hard ?? null },
  ];
  return (
    <div className="mt-4 border-t border-line/80 pt-3">
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
        {sellPrice ? `Max listed at a ${formatGbp(sellPrice)} sell` : "Max listed price"}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {cells.map((cell) => {
          const on = active === cell.key;
          const hard = cell.key === "hard";
          return (
            <div
              key={cell.key}
              data-testid={`max-${cell.key}`}
              className={cn(
                "rounded-xl border px-2 py-2",
                on ? "border-accent/40 bg-surface" : "border-transparent bg-surface/60",
              )}
            >
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{cell.kicker}</div>
              <div className={cn("num mt-0.5 text-sm font-semibold", hard ? "text-bad" : "text-ink")}>{formatGbp(cell.value)}</div>
              <div className="text-[11px] text-muted">{cell.label}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] leading-4 text-muted">Item price on Vinted, before buyer protection and postage.</p>
    </div>
  );
}

/** Highlight only a price that already clears Instant or Target. The 60% figure stays a ceiling, not a suggestion. */
function activeBand(listed: number | null, guide: PriceGuide | null): "instant" | "target" | null {
  if (listed == null || !guide) return null;
  if (guide.instant != null && listed <= guide.instant) return "instant";
  if (guide.target != null && listed <= guide.target) return "target";
  return null;
}

function FeeEditor({
  rate,
  fixed,
  shipping,
  open,
  onToggle,
  onRate,
  onFixed,
  onShipping,
  onReset,
  rateValue,
  fixedValue,
  shippingValue,
}: {
  rate: string;
  fixed: string;
  shipping: string;
  open: boolean;
  onToggle: () => void;
  onRate: (value: string) => void;
  onFixed: (value: string) => void;
  onShipping: (value: string) => void;
  onReset: () => void;
  rateValue: number | null;
  fixedValue: number | null;
  shippingValue: number | null;
}) {
  const protection =
    rateValue == null || fixedValue == null ? "Check the protection fields" : `${percentLabel(rateValue)} + ${formatGbp(fixedValue)}`;
  const edited = rate !== "5" || (fixed !== "0.70" && fixed !== "0.7") || shipping !== "2.99";
  return (
    <div className="mt-4 rounded-2xl border border-line bg-bg p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Postage</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {POSTAGE.map((option) => {
              const active = shippingValue != null && Number(option.value) === shippingValue;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onShipping(option.value)}
                  className={cn(
                    "h-8 rounded-full px-3 text-xs font-medium",
                    active ? "bg-ink text-bg" : "border border-line bg-surface text-soft",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
        <label className="block w-[108px] shrink-0">
          <span className="sr-only">Postage in pounds</span>
          <span className="relative block">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">£</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              value={shipping}
              onChange={(event) => onShipping(event.target.value)}
              aria-label="Postage in pounds"
              className={cn(fieldClass, "num h-11 bg-surface pl-7 text-base")}
            />
          </span>
        </label>
      </div>
      {shippingValue == null ? <p className="mt-2 text-xs text-bad">Enter postage in pounds, or 0.</p> : null}

      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Buyer protection</span>
          <span className="num mt-0.5 block text-sm">{protection}</span>
        </span>
        <span className="text-xs font-medium text-soft">{open ? "Hide" : "Edit"}</span>
      </button>
      {open ? (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Field label="Percent" hint={rateValue == null ? "Use 0 to 50." : undefined}>
            <span className="relative block">
              <input
                inputMode="decimal"
                autoComplete="off"
                value={rate}
                onChange={(event) => onRate(event.target.value)}
                aria-label="Buyer protection percent"
                className={cn(fieldClass, "num h-11 bg-surface pr-8 text-base")}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">%</span>
            </span>
          </Field>
          <Field label="Fixed fee" hint={fixedValue == null ? "Enter pounds, or 0." : undefined}>
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">£</span>
              <input
                inputMode="decimal"
                autoComplete="off"
                value={fixed}
                onChange={(event) => onFixed(event.target.value)}
                aria-label="Buyer protection fixed fee"
                className={cn(fieldClass, "num h-11 bg-surface pl-7 text-base")}
              />
            </span>
          </Field>
          {edited ? (
            <button type="button" onClick={onReset} className="col-span-2 h-10 rounded-xl border border-line bg-surface text-sm font-medium text-soft">
              Reset to 5% + £0.70 and £2.99
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}
