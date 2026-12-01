"use client";

import Link from "next/link";
import { useState } from "react";
import type { Pair, Sale } from "@/lib/books";
import { formatDay, formatDayYear, formatWeekday } from "@/lib/dates";
import { formatGbp, formatPct } from "@/lib/format";
import { roiBuckets } from "@/lib/pricing";
import { useBooks } from "../books-context";
import { DashboardChart, RoiChart } from "../charts";
import { PairDrawer } from "../drawer";
import { RoiCalculator } from "../roi";
import { AttentionPill, Bone, roiTone, StatusPill } from "../ui";

export function HomeView() {
  const { data, loading, error, refresh } = useBooks();
  const [open, setOpen] = useState<Pair | null>(null);
  if (error && !data) {
    return (
      <Frame>
        <div className="rounded-2xl border border-line bg-surface p-8">
          <h1 className="text-lg font-semibold">The books didn’t load</h1>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <button type="button" onClick={refresh} className="mt-4 h-10 rounded-lg bg-ink px-4 text-sm text-bg">Try again</button>
        </div>
      </Frame>
    );
  }
  if (!data || (loading && !data.books)) return <HomeSkeleton />;
  const books = data.books;
  const week = books.thisWeek;
  const pct = week.budget > 0 ? Math.min(100, (week.spend / week.budget) * 100) : 0;
  const over = week.spend > week.budget;

  return (
    <Frame>
      <section className="lift relative overflow-hidden rounded-2xl border border-line bg-surface p-5 md:p-7">
        <div className="absolute inset-y-0 left-0 w-1 bg-accent" aria-hidden="true" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Weekly budget · Thu–Wed</div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-[28px]">
              {formatDay(week.start)} – {formatDayYear(week.end)}
            </h1>
          </div>
          <div className={`rounded-full px-3 py-1 text-xs font-medium ${over ? "bg-bad-soft text-bad" : "bg-accent-soft text-accent"}`}>{week.daysLeft} {week.daysLeft === 1 ? "day" : "days"} left</div>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-end">
          <div>
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Spent</div>
                <div className={`num mt-1 text-4xl font-semibold tracking-tight ${over ? "text-bad" : "text-ink"}`}>{formatGbp(week.spend)}</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Budget</div>
                <div className="num mt-1 text-2xl text-soft">{formatGbp(week.budget)}</div>
              </div>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2">
              <div className={`h-full rounded-full ${over ? "bg-bad" : "bg-accent"}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-sm text-muted">
              <span className="num">{formatGbp(week.left)} left</span>
              <span>{week.bonus > 0 ? `Includes ${formatGbp(week.bonus)} bonus` : "£250 base"}</span>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-bg px-4 py-4">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Sales to the next £50</div>
            <div className="mt-3 flex gap-2">
              {Array.from({ length: week.every }, (_, index) => (
                <span key={index} className={`h-3 w-3 rounded-full ${index < week.toward ? "bg-accent" : "border border-line-strong bg-surface"}`} />
              ))}
            </div>
            <p className="mt-3 text-sm text-soft">
              <span className="num">{week.toward}</span> of <span className="num">{week.every}</span> · {week.untilNext} more {week.untilNext === 1 ? "sale" : "sales"}
            </p>
            <p className="mt-1 text-xs text-muted">{week.sales} sold this week · £250 + £50 every 5 sales</p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-3">
        <Kpi featured icon="£" label="Estimated profit" value={formatGbp(books.totals.estimatedProfit)} detail={`Sitting in ${books.totals.estimatedCount} unsold pairs`} tone={books.totals.estimatedProfit < 0 ? "text-bad" : "text-accent"} />
        <Kpi featured icon="%" label="Estimated ROI" value={formatPct(books.totals.estimatedRoi)} detail="Average across unsold stock with an estimate" tone={roiTone(books.totals.estimatedRoi)} />
        <Kpi featured icon="£" label="Actual profit" value={formatGbp(books.totals.netProfit)} detail={`Net, after ${formatGbp(books.totals.expenses)} expenses`} tone={books.totals.netProfit < 0 ? "text-bad" : "text-accent"} />
      </section>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Revenue" value={formatGbp(books.totals.revenue)} detail={`${books.totals.salesCount} sales · avg ${formatGbp(books.totals.avgSell)}`} />
        <Kpi label="Gross profit" value={formatGbp(books.totals.grossProfit)} detail={`Margin ${formatPct(books.totals.grossMargin)}`} />
        <Kpi label="Actual ROI" value={formatPct(books.totals.roi)} detail="On cost of goods sold" tone={roiTone(books.totals.roi)} />
        <Kpi label="Stock on hand" value={String(books.totals.onHandCount)} detail={`${books.totals.listedCount} listed · ${books.totals.notListedCount} not listed · ${formatGbp(books.totals.onHandCost)} in hand · ${books.totals.pendingCount} pending · ${formatGbp(books.totals.pendingCost)}`} />
      </section>

      <p className="text-sm text-muted">
        This month {formatDay(books.thisMonth.start)} – {formatDayYear(books.thisMonth.end)} · revenue <span className="num text-ink">{formatGbp(books.thisMonth.revenue)}</span> · spend <span className="num text-ink">{formatGbp(books.thisMonth.spend)}</span> · net cashflow <span className="num text-ink">{formatGbp(books.thisMonth.netCashflow)}</span>
      </p>

      <section className="grid gap-3 xl:grid-cols-5">
        <Card className="xl:col-span-3" title="Performance" detail="Thursday to Wednesday. Hover a point for the exact figures.">
          <DashboardChart weeks={books.weeks} />
        </Card>
        <Card className="xl:col-span-2" title="Buy ROI" detail="Pick a cost or type one. Sale prices update immediately.">
          <RoiCalculator />
          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">ROI spread</div>
            <RoiChart buckets={roiBuckets(books.pairs.filter((pair) => pair.statusClass !== "sold").map((pair) => pair.estimatedRoi))} />
          </div>
        </Card>
      </section>

      <section className="grid gap-3 lg:grid-cols-3">
        <Widget tone="good" kicker="Ready to list" title="Highest estimated ROI" href="/stock" empty="Nothing waiting to list.">
          {books.priorityToList.map((pair) => (
            <PairRow key={pair.sku} pair={pair} metric={formatPct(pair.estimatedRoi)} metricClass={roiTone(pair.estimatedRoi)} sub={formatGbp(pair.estimatedProfit)} onOpen={() => setOpen(pair)} />
          ))}
        </Widget>
        <Widget tone="bad" kicker="Slow movers" title="Listed 14 days or more" href="/stock" empty="No listed pairs yet.">
          {books.slowMovers.map((pair) => (
            <PairRow key={pair.sku} pair={pair} metric={pair.daysListed == null ? "—" : `${pair.daysListed}d`} metricClass={pair.daysListed != null && pair.daysListed >= 14 ? "text-bad" : "text-ink"} sub={pair.attentionReason || pair.platform} onOpen={() => setOpen(pair)} />
          ))}
        </Widget>
        <Widget title="Latest sales" href="/sales" empty="No sales yet.">
          {books.latestSales.map((sale) => (
            <SaleRow key={`${sale.sku}-${sale.date}`} sale={sale} onOpen={() => {
              const pair = books.pairs.find((item) => item.sku === sale.sku);
              if (pair) setOpen(pair);
            }} />
          ))}
        </Widget>
      </section>
      {books.warnings.length ? <p className="text-sm text-warn">{books.warnings.join(" ")}</p> : null}
      <PairDrawer pair={open} onClose={() => setOpen(null)} />
      <p className="sr-only">{todayLabel(books.today)}</p>
    </Frame>
  );
}

function todayLabel(iso: string) {
  return formatWeekday(iso);
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-5 px-4 py-5 md:px-8 md:py-8">{children}</div>;
}

function Card({ title, detail, className = "", children }: { title: string; detail: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`lift rounded-2xl border border-line bg-surface p-5 ${className}`}>
      <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
      <p className="mt-1 mb-4 text-xs text-muted">{detail}</p>
      {children}
    </section>
  );
}

function Kpi({ label, value, detail, featured = false, tone = "text-ink", icon }: { label: string; value: string; detail: string; featured?: boolean; tone?: string; icon?: string }) {
  return (
    <article className={`rounded-2xl border border-line bg-surface p-4 md:p-5 ${featured ? "lift" : ""}`}>
      <div className="flex items-center gap-2">
        {icon ? <span className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-semibold ${featured ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted"}`}>{icon}</span> : null}
        <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</div>
      </div>
      <div className={`num mt-3 font-semibold leading-none tracking-tight ${featured ? "text-[34px]" : "text-[26px]"} ${tone}`}>{value}</div>
      <div className="mt-2 text-xs leading-5 text-muted">{detail}</div>
    </article>
  );
}

function Widget({ title, kicker, tone = "neutral", href, empty, children }: { title: string; kicker?: string; tone?: "good" | "bad" | "neutral"; href: string; empty: string; children: React.ReactNode }) {
  const list = Array.isArray(children) ? children.filter(Boolean) : [children];
  const wash = tone === "good" ? "bg-accent-soft text-accent" : tone === "bad" ? "bg-bad-soft text-bad" : "bg-surface-2 text-muted";
  return (
    <section className="lift overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between px-4 py-3">
        <div>
          {kicker ? <div className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${wash}`}>{kicker}</div> : null}
          <h2 className="mt-1 text-sm font-semibold">{title}</h2>
        </div>
        <Link href={href} className="text-xs font-medium text-muted hover:text-ink">View</Link>
      </div>
      <div className="divide-y divide-line border-t border-line px-4">{list.length ? children : <p className="py-6 text-sm text-muted">{empty}</p>}</div>
    </section>
  );
}

function PairRow({ pair, metric, metricClass, sub, onOpen }: { pair: Pair; metric: string; metricClass: string; sub: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-surface-2">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{pair.item}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
          <span className="num">{pair.sku}</span>
          <StatusPill statusClass={pair.statusClass} />
          {pair.needsAttention ? <AttentionPill reason={pair.attentionReason} /> : null}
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
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 py-2.5 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{sale.item}</span>
        <span className="text-xs text-muted">{formatDay(sale.date)} · {sale.platform}</span>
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
      <Bone className="h-56 w-full rounded-2xl" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => <Bone key={index} className="h-28 rounded-2xl" />)}
      </div>
      <div className="grid gap-3 xl:grid-cols-5">
        <Bone className="h-72 xl:col-span-3" />
        <Bone className="h-72 xl:col-span-2" />
      </div>
    </Frame>
  );
}
