"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Pair, Sale } from "@/lib/books";
import { isActionableAttention } from "@/lib/books";
import { formatBudgetReset, formatDay, formatDayYear, formatWeekday } from "@/lib/dates";
import { formatGbp, formatPct } from "@/lib/format";
import { horizontalSwipe } from "@/lib/gesture";
import { allTimeNetProfit, periodOffsetLimit, periodSnapshot, type PeriodId, type PeriodSnapshot } from "@/lib/performance";
import { roiBuckets } from "@/lib/pricing";
import { useBooks } from "../books-context";
import { RoiChart, TrendChart } from "../charts";
import { PairDrawer } from "../drawer";
import { Icon } from "../icons";
import { RoiCalculator } from "../roi";
import { TodoList } from "../todo-list";
import { Bone, cn, roiTone, StatusPill } from "../ui";

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "all", label: "All time" },
];

export function HomeView() {
  const { data, loading, error, refresh } = useBooks();
  const [period, setPeriod] = useState<PeriodId>("all");
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<Pair | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  function choosePeriod(id: PeriodId) {
    setPeriod(id);
    setOffset(0);
  }

  if (error && !data) {
    return (
      <Frame>
        <div className="rounded-[22px] border border-line bg-surface p-8">
          <h1 className="text-lg font-semibold tracking-tight">The books didn’t load</h1>
          <p className="mt-2 text-sm leading-6 text-muted">{error}</p>
          <button type="button" onClick={refresh} className="mt-5 h-11 rounded-xl bg-ink px-4 text-sm font-medium text-bg">Try again</button>
        </div>
      </Frame>
    );
  }
  if (!data || (loading && !data.books)) return <HomeSkeleton />;

  const books = data.books;
  const limit = period === "all" ? 0 : periodOffsetLimit(books, period);
  const shown = Math.min(limit, Math.max(0, offset));
  const snapshot = periodSnapshot(books, period, shown);
  const canStep = period === "week" || period === "month";

  function earlier() {
    setOffset((current) => Math.min(limit, Math.max(0, current) + 1));
  }
  function later() {
    setOffset((current) => Math.max(0, Math.min(limit, current) - 1));
  }
  const allTime = allTimeNetProfit(books);
  const week = books.thisWeek;
  const pct = week.budget > 0 ? Math.min(100, (week.spend / week.budget) * 100) : 0;
  const over = week.spend > week.budget;
  const attention = books.pairs
    .filter((pair) => isActionableAttention(pair))
    .sort((a, b) => (b.daysListed ?? b.daysUnlisted ?? 0) - (a.daysListed ?? a.daysUnlisted ?? 0) || a.sku.localeCompare(b.sku));

  return (
    <Frame>
      <section
        className={`hero-panel relative overflow-hidden rounded-[24px] px-5 py-5 md:px-7 md:py-7 ${canStep ? "touch-pan-y" : ""}`}
        onPointerDown={(event) => {
          if (!canStep || event.pointerType === "mouse") return;
          if ((event.target as HTMLElement).closest("button, a, input, select")) return;
          swipe.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          if (!swipe.current) return;
          const move = horizontalSwipe(event.clientX - swipe.current.x, event.clientY - swipe.current.y);
          swipe.current = null;
          if (move === "prev" && shown < limit) earlier();
          if (move === "next" && shown > 0) later();
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(280px,440px)_minmax(0,1fr)]">
          <div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--hero-muted)]">Revenue</div>
              <PeriodHeading
                snapshot={snapshot}
                period={period}
                canBack={shown < limit}
                canForward={shown > 0}
                onBack={earlier}
                onForward={later}
              />
              <PeriodSwitch period={period} onChange={choosePeriod} className="mt-4 hidden w-full lg:flex" />
            </div>
            <div aria-live="polite">
              <div className="num mt-4 text-[36px] leading-none font-semibold tracking-[-0.04em] sm:text-[44px] md:text-[48px]">
                {formatGbp(snapshot.revenue)}
              </div>
              <div className="mt-4 border-t border-[var(--hero-line)] pt-3">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--hero-muted)]">Profit</div>
                <div className={`num mt-1 text-[clamp(22px,6vw,32px)] leading-none font-semibold tracking-tight ${snapshot.profit < 0 ? "text-[var(--hero-bad)]" : "text-[var(--hero-profit)]"}`}>
                  {formatGbp(snapshot.profit)}
                </div>
                {snapshot.deltaProfit != null ? (
                  <div className={`num mt-1 text-xs ${snapshot.deltaProfit < 0 ? "text-[var(--hero-bad)]" : "text-[var(--hero-muted)]"}`}>
                    {signedGbp(snapshot.deltaProfit)} {snapshot.compareLabel}
                  </div>
                ) : null}
              </div>
              <div className="mt-5 grid grid-cols-3 divide-x divide-[var(--hero-line)] border-y border-[var(--hero-line)]">
                <HeroStat label="Margin" value={formatPct(snapshot.margin)} />
                <HeroStat label="ROI" value={formatPct(snapshot.roi)} />
                <HeroStat label="Sales" value={String(snapshot.sales)} />
              </div>
            </div>
          </div>
          <div className="min-w-0">
            <TrendChart
              points={snapshot.points}
              empty={
                snapshot.undated > 0
                  ? "Those sales have no date, so there is nothing to plot yet."
                  : period === "week"
                    ? snapshot.title === "This week"
                      ? "No sales this week."
                      : `No sales in ${snapshot.caption}.`
                    : period === "month"
                      ? snapshot.title === "This month"
                        ? "No sales this month."
                        : `No sales in ${snapshot.caption}.`
                      : "No sales to chart yet."
              }
            />
            <PeriodSwitch period={period} onChange={choosePeriod} className="mt-4 flex lg:hidden" />
          </div>
        </div>
      </section>

      <section className="rounded-[22px] border border-line bg-surface px-4 py-4 md:px-5 md:py-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">All-time profit</h2>
            <div className={`num mt-2 text-[32px] leading-none font-semibold tracking-tight ${allTime.profit < 0 ? "text-bad" : "text-ink"}`}>
              {formatGbp(allTime.profit)}
            </div>
          </div>
          <p className="max-w-[180px] text-right text-xs leading-5 text-muted">
            {allTime.expenses > 0
              ? `${formatGbp(allTime.expenses)} of expenses taken off`
              : "No expenses on the books"}
          </p>
        </div>
        <p className="mt-3 text-sm leading-6 text-soft">Profit from every pair that sold, minus every expense, including startup.</p>
        <p className="num mt-1 text-xs text-muted">{formatGbp(allTime.tiedUp)} tied up in unsold stock, not counted</p>
      </section>

      <TodoList />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="Unsold profit"
          value={formatGbp(books.totals.estimatedProfit)}
          detail={`If ${books.totals.estimatedCount} unsold pairs sell at the estimate`}
          tone={books.totals.estimatedProfit < 0 ? "text-bad" : "text-accent"}
        />
        <Metric
          label="Est. ROI"
          value={formatPct(books.totals.estimatedRoi)}
          detail="Unsold pairs with an estimate"
          tone={roiTone(books.totals.estimatedRoi)}
        />
        <Metric
          label="On hand"
          value={String(books.totals.onHandCount)}
          detail={`${formatGbp(books.totals.onHandCost)} · ${books.totals.listedCount} listed`}
        />
        <Metric
          label="Not listed"
          value={String(books.totals.notListedCount)}
          detail={`${books.totals.pendingCount} pending · ${formatGbp(books.totals.pendingCost)}`}
        />
      </section>
      {books.totals.avgDaysToSell != null ? (
        <p className="px-1 text-sm text-muted">
          Sold pairs take <span className="num font-medium text-ink">{books.totals.avgDaysToSell}</span> days on average, from listing to sale.
        </p>
      ) : null}

      <Link href="/at-home" className="lift flex items-center justify-between gap-3 rounded-[22px] border border-line bg-surface px-4 py-3.5 md:px-5">
        <span>
          <span className="block text-sm font-semibold tracking-tight">At home</span>
          <span className="mt-0.5 block text-xs text-muted">
            <span className="num">{books.atHome.length}</span> {books.atHome.length === 1 ? "pair" : "pairs"} in the house
          </span>
        </span>
        <span className="text-right text-xs">
          {books.atHome.some((pair) => pair.atHomeAlert === "photos") ? <span className="block font-medium text-bad">Over 2 days — needs photos</span> : null}
          {books.atHome.some((pair) => pair.atHomeAlert === "ship") ? <span className="block font-medium text-bad">Sold &gt; 24h — ship now</span> : null}
          {books.atHome.every((pair) => !pair.atHomeAlert) ? <span className="text-muted">Open the house list</span> : null}
        </span>
      </Link>

      <section className="lift overflow-hidden rounded-[22px] border border-line bg-surface">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-5">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Needs attention</h2>
            <p className="mt-0.5 text-xs text-muted">Listed too long, sitting unlisted, or missing an estimate.</p>
          </div>
          <Link href="/stock?filter=attention" className="inline-flex h-9 items-center rounded-full px-3 text-xs font-medium text-soft hover:bg-surface-2">
            {attention.length ? <span className="num">{attention.length}</span> : "Stock"}
          </Link>
        </div>
        <div className="border-t border-line">
          {attention.length ? (
            attention.slice(0, 5).map((pair) => (
              <button
                key={pair.sku}
                type="button"
                onClick={() => setOpen(pair)}
                className="flex min-h-14 w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface-2 md:px-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{pair.item}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <span className="num">{pair.sku}</span>
                    <StatusPill statusClass={pair.statusClass} status={pair.status} />
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="num block text-sm">{formatGbp(pair.estimatedProfit)}</span>
                  <span className="mt-0.5 block text-xs text-bad">{pair.attentionReason}</span>
                </span>
              </button>
            ))
          ) : (
            <p className="px-4 py-8 text-sm text-muted md:px-5">All clear. Nothing in hand is waiting on you.</p>
          )}
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <Widget kicker="Ready to list" title="Highest estimated ROI" href="/stock?filter=not" empty="Nothing waiting to list.">
          {books.priorityToList.map((pair) => (
            <PairRow key={pair.sku} pair={pair} metric={formatPct(pair.estimatedRoi)} metricClass={roiTone(pair.estimatedRoi)} sub={formatGbp(pair.estimatedProfit)} onOpen={() => setOpen(pair)} />
          ))}
        </Widget>
        <Widget kicker="Slow movers" title="Listed 14 days or more" href="/stock?filter=listed" empty="Nothing has been listed that long." tone="bad">
          {books.slowMovers.filter((pair) => (pair.daysListed ?? 0) >= 14).map((pair) => (
            <PairRow key={pair.sku} pair={pair} metric={pair.daysListed == null ? "—" : `${pair.daysListed}d`} metricClass={pair.daysListed != null && pair.daysListed >= 14 ? "text-bad" : "text-ink"} sub={pair.platform || "Listed"} onOpen={() => setOpen(pair)} />
          ))}
        </Widget>
      </section>

      <section className="lift rounded-[22px] border border-line bg-surface p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Spending · Mon–Sun</div>
            <h2 className="mt-1 text-lg font-semibold tracking-tight">
              {formatDay(week.start)} – {formatDayYear(week.end)}
            </h2>
            <p className="mt-1 text-xs text-muted">{formatBudgetReset(week.end)}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${over ? "bg-bad-soft text-bad" : "bg-surface-2 text-soft"}`}>
              {week.daysLeft} {week.daysLeft === 1 ? "day" : "days"} left
            </span>
            <Link href="/budget" className="inline-flex h-9 items-center rounded-full px-3 text-xs font-medium text-soft hover:bg-surface-2">Budget</Link>
          </div>
        </div>
        <div className="mt-5 grid gap-5 md:grid-cols-[1.4fr_0.8fr] md:items-end">
          <div>
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Spent</div>
                <div className={`num mt-1 text-[32px] font-semibold tracking-tight ${over ? "text-bad" : "text-ink"}`}>{formatGbp(week.spend)}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Budget</div>
                <div className="num mt-1 text-xl text-soft">{formatGbp(week.budget)}</div>
              </div>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2" role="meter" aria-valuemin={0} aria-valuemax={week.budget} aria-valuenow={week.spend} aria-label="Weekly spend">
              <div className={`h-full rounded-full ${over ? "bg-bad" : "bg-accent"}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 flex justify-between gap-3 text-sm text-muted">
              <span className="num">{over ? "£0 left · Hard stop" : `${formatGbp(week.left)} left`}</span>
              <span className="text-right">{over ? `Over by ${formatGbp(week.spend - week.budget)}` : week.bonus > 0 ? `Includes ${formatGbp(week.bonus)} from all-time sales` : `${formatGbp(week.base)} base`}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-bg px-4 py-4">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">All-time sales to the next {formatGbp(week.bonusEach, false)}</div>
            <div className="mt-3 flex gap-2" aria-hidden="true">
              {Array.from({ length: week.every }, (_, index) => (
                <span key={index} className={`h-3 w-3 rounded-full ${index < week.toward ? "bg-accent" : "border border-line-strong bg-surface"}`} />
              ))}
            </div>
            <p className="mt-3 text-sm text-soft">
              <span className="num">{week.toward}</span> of <span className="num">{week.every}</span> · {week.untilNext} more {week.untilNext === 1 ? "sale" : "sales"}
            </p>
            <p className="mt-1 text-xs text-muted">
              <span className="num">{week.tierSales}</span> all-time {week.tierSales === 1 ? "sale" : "sales"} · {formatGbp(week.base, false)} + {formatGbp(week.bonusEach, false)} every {week.every}. {week.sales} sold this week.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="Latest sales" detail="Tap a sale to open the pair." href="/sales">
          {books.latestSales.length ? (
            <div className="divide-y divide-line">
              {books.latestSales.map((sale) => (
                <SaleRow
                  key={`${sale.sku}-${sale.date}-${sale.rowNumber}`}
                  sale={sale}
                  onOpen={() => {
                    const pair = books.pairs.find((item) => item.sku === sale.sku);
                    if (pair) setOpen(pair);
                  }}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No sales yet.</p>
          )}
        </Card>
        <Card className="xl:col-span-2" title="Buy ROI" detail="Type a cost. Sale prices update immediately.">
          <RoiCalculator />
          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">ROI spread</div>
            <RoiChart buckets={roiBuckets(books.pairs.filter((pair) => pair.statusClass !== "sold" && pair.statusClass !== "pending" && pair.statusClass !== "other").map((pair) => pair.estimatedRoi))} />
          </div>
        </Card>
      </section>

      {books.warnings.length ? <p className="text-sm text-warn">{books.warnings.join(" ")}</p> : null}
      <PairDrawer pair={open} onClose={() => setOpen(null)} />
      <p className="sr-only">{formatWeekday(books.today)}</p>
    </Frame>
  );
}

function PeriodHeading({
  snapshot,
  period,
  canBack,
  canForward,
  onBack,
  onForward,
}: {
  snapshot: PeriodSnapshot;
  period: PeriodId;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
}) {
  const stepped = period === "week" || period === "month";
  const noun = period === "month" ? "month" : "week";
  return (
    <div className="mt-1 flex items-center gap-1" aria-live="polite">
      {stepped ? <StepButton label={`Previous ${noun}`} disabled={!canBack} onClick={onBack} direction="back" /> : null}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium leading-tight tracking-tight text-[var(--hero-ink)]">{snapshot.caption}</div>
        {stepped && snapshot.title ? <div className="mt-0.5 text-[11px] text-[var(--hero-muted)]">{snapshot.title}</div> : null}
      </div>
      {stepped ? <StepButton label={`Next ${noun}`} disabled={!canForward} onClick={onForward} direction="forward" /> : null}
    </div>
  );
}

function StepButton({ label, disabled, onClick, direction }: { label: string; disabled: boolean; onClick: () => void; direction: "back" | "forward" }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--hero-muted)] transition hover:bg-white/10 hover:text-[var(--hero-ink)] disabled:pointer-events-none disabled:opacity-30"
    >
      <Icon name="chevron" className={`h-4 w-4 ${direction === "back" ? "rotate-180" : ""}`} />
    </button>
  );
}

function signedGbp(value: number): string {
  if (value > 0) return `+${formatGbp(value)}`;
  return formatGbp(value);
}

function PeriodSwitch({ period, onChange, className }: { period: PeriodId; onChange: (id: PeriodId) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="Period" className={cn("rounded-full bg-white/10 p-1", className)}>
      {PERIODS.map((item) => {
        const selected = period === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(item.id)}
            className={cn(
              "h-10 min-w-0 flex-1 basis-0 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors",
              selected ? "bg-[var(--hero-ink)] text-[#121316]" : "text-[var(--hero-muted)]",
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2 py-3 first:pl-0 last:pr-0">
      <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--hero-faint)]">{label}</div>
      <div className="num mt-1 text-lg font-semibold tracking-tight">{value}</div>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 py-4 md:gap-5 md:px-8 md:py-8">{children}</div>;
}

function Metric({ label, value, detail, tone = "text-ink" }: { label: string; value: string; detail: string; tone?: string }) {
  return (
    <article className="rounded-[20px] border border-line bg-surface px-4 py-4">
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className={`num mt-2 text-[26px] leading-none font-semibold tracking-tight ${tone}`}>{value}</div>
      <div className="mt-2 text-xs leading-5 text-muted">{detail}</div>
    </article>
  );
}

function Card({ title, detail, href, className = "", children }: { title: string; detail: string; href?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`lift rounded-[22px] border border-line bg-surface p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          <p className="mt-1 text-xs text-muted">{detail}</p>
        </div>
        {href ? <Link href={href} className="text-xs font-medium text-muted hover:text-ink">View</Link> : null}
      </div>
      {children}
    </section>
  );
}

function Widget({ title, kicker, tone = "good", href, empty, children }: { title: string; kicker?: string; tone?: "good" | "bad"; href: string; empty: string; children: React.ReactNode }) {
  const list = Array.isArray(children) ? children.filter(Boolean) : [children];
  const wash = tone === "bad" ? "bg-bad-soft text-bad" : "bg-accent-soft text-accent";
  return (
    <section className="lift overflow-hidden rounded-[22px] border border-line bg-surface">
      <div className="flex items-center justify-between px-4 py-3.5 md:px-5">
        <div>
          {kicker ? <div className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${wash}`}>{kicker}</div> : null}
          <h2 className="mt-1 text-sm font-semibold tracking-tight">{title}</h2>
        </div>
        <Link href={href} className="inline-flex h-9 items-center text-xs font-medium text-muted hover:text-ink">View</Link>
      </div>
      <div className="divide-y divide-line border-t border-line px-4 md:px-5">{list.length ? children : <p className="py-6 text-sm text-muted">{empty}</p>}</div>
    </section>
  );
}

function PairRow({ pair, metric, metricClass, sub, onOpen }: { pair: Pair; metric: string; metricClass: string; sub: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{pair.item}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
          <span className="num">{pair.sku}</span>
          <StatusPill statusClass={pair.statusClass} status={pair.status} />
        </span>
      </span>
      <span className="text-right">
        <span className={`num block text-sm ${metricClass}`}>{metric}</span>
        <span className="num block text-xs text-muted">{sub}</span>
      </span>
    </button>
  );
}

function SaleRow({ sale, onOpen }: { sale: Sale; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{sale.item}</span>
        <span className="text-xs text-muted">{formatDay(sale.date) || "No date"} · {sale.platform || "—"}</span>
      </span>
      <span className="text-right">
        <span className="num block text-sm">{formatGbp(sale.revenue)}</span>
        <span className={`num block text-xs ${roiTone(sale.roi)}`}>{formatGbp(sale.profit)}</span>
      </span>
    </button>
  );
}

function HomeSkeleton() {
  return (
    <Frame>
      <Bone className="h-[460px] rounded-[24px] md:h-[380px]" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <Bone key={index} className="h-[108px] rounded-[20px]" />)}
      </div>
      <Bone className="h-48 rounded-[22px]" />
      <Bone className="h-40 rounded-[22px]" />
    </Frame>
  );
}
