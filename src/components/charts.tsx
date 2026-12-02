"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { WeekPoint } from "@/lib/books";
import { formatDay, formatDayYear } from "@/lib/dates";
import { formatGbp } from "@/lib/format";
import type { TrendPoint } from "@/lib/performance";
import type { RoiBucket } from "@/lib/pricing";

function smooth(points: { x: number; y: number }[]): string {
  if (!points.length) return "";
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const mx = (a.x + b.x) / 2;
    d += ` C ${mx.toFixed(1)} ${a.y.toFixed(1)}, ${mx.toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
}

function niceMax(value: number): number {
  if (value <= 0) return 100;
  const pow = 10 ** Math.floor(Math.log10(value));
  const n = value / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * pow;
}

export function RevenueChart({ weeks }: { weeks: WeekPoint[] }) {
  const data = weeks.slice(-8);
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...data.flatMap((week) => [week.revenue, Math.max(0, week.profit)])));
  const w = 640;
  const h = 220;
  const pad = { l: 44, r: 12, t: 16, b: 28 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const x = (index: number) => pad.l + (data.length <= 1 ? innerW / 2 : (index / (data.length - 1)) * innerW);
  const y = (value: number) => pad.t + innerH - (Math.max(0, value) / max) * innerH;
  const series = (key: "revenue" | "profit") => data.map((week, index) => ({ x: x(index), y: y(week[key]) }));
  const line = (key: "revenue" | "profit") => smooth(series(key));
  const area = (key: "revenue" | "profit") => {
    const points = series(key);
    if (!points.length) return "";
    const base = y(0);
    return `${smooth(points)} L ${points[points.length - 1].x.toFixed(1)} ${base.toFixed(1)} L ${points[0].x.toFixed(1)} ${base.toFixed(1)} Z`;
  };

  if (!data.length) return <EmptyChart label="No weeks to chart yet." />;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[220px] w-full"
        role="img"
        aria-label="Revenue and profit by week"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const svg = event.currentTarget;
          const matrix = svg.getScreenCTM();
          if (!matrix) return;
          const point = svg.createSVGPoint();
          point.x = event.clientX;
          point.y = event.clientY;
          const loc = point.matrixTransform(matrix.inverse());
          let nearest = 0;
          let best = Infinity;
          data.forEach((_, index) => {
            const distance = Math.abs(loc.x - x(index));
            if (distance < best) {
              best = distance;
              nearest = index;
            }
          });
          setHover(nearest);
        }}
      >
        {[0, 0.5, 1].map((step) => {
          const value = max * step;
          const yy = y(value);
          return (
            <g key={step}>
              <line x1={pad.l} x2={w - pad.r} y1={yy} y2={yy} stroke="var(--line)" />
              <text x={pad.l - 8} y={yy + 4} textAnchor="end" fill="var(--muted)" fontSize="11" className="num">
                {value >= 1000 ? `${Math.round(value / 100) / 10}k` : Math.round(value)}
              </text>
            </g>
          );
        })}
        <defs>
          <linearGradient id="ww-rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--ink)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--ink)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ww-pro" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {hover != null ? (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={h - pad.b} stroke="var(--line-strong)" />
        ) : null}
        <path d={area("revenue")} fill="url(#ww-rev)" />
        <path d={area("profit")} fill="url(#ww-pro)" />
        <path d={line("revenue")} fill="none" stroke="var(--ink)" strokeWidth="2.25" />
        <path d={line("profit")} fill="none" stroke="var(--accent)" strokeWidth="2.25" />
        {data.map((week, index) => (
          <g key={week.start}>
            <rect
              x={x(index) - innerW / Math.max(data.length, 1) / 2}
              y={pad.t}
              width={innerW / Math.max(data.length, 1)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHover(index)}
            />
            <circle cx={x(index)} cy={y(week.revenue)} r={hover === index ? 4.5 : 3} fill="var(--ink)" />
            <circle cx={x(index)} cy={y(week.profit)} r={hover === index ? 4.5 : 3} fill="var(--accent)" />
            <text
              x={x(index)}
              y={h - 8}
              textAnchor={index === 0 ? "start" : index === data.length - 1 ? "end" : "middle"}
              fill="var(--muted)"
              fontSize="11"
            >
              {formatDay(week.start)}
            </text>
          </g>
        ))}
      </svg>
      {hover != null && data[hover] ? (
        <div
          className="pointer-events-none absolute top-2 z-10 w-40 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow)]"
          style={{ left: `clamp(8px, ${(hover / Math.max(data.length - 1, 1)) * 70}%, calc(100% - 168px))` }}
        >
          <div className="font-medium text-ink">{formatDayYear(data[hover].start)}</div>
          <div className="num mt-1 text-ink">Revenue {formatGbp(data[hover].revenue)}</div>
          <div className="num text-accent">Profit {formatGbp(data[hover].profit)}</div>
          <div className="num text-muted">{data[hover].sales} sales</div>
        </div>
      ) : null}
      <div className="mt-1 flex gap-4 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-ink" /> Revenue</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-accent" /> Profit</span>
      </div>
    </div>
  );
}

export function SpendChart({ weeks }: { weeks: WeekPoint[] }) {
  const data = weeks.slice(-8);
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...data.flatMap((week) => [week.spend, week.budget])));
  const w = 640;
  const h = 220;
  const pad = { l: 44, r: 12, t: 16, b: 28 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const slot = innerW / Math.max(data.length, 1);
  const y = (value: number) => pad.t + innerH - (value / max) * innerH;

  if (!data.length) return <EmptyChart label="No spend to chart yet." />;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[220px] w-full"
        role="img"
        aria-label="Weekly spend against budget"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const svg = event.currentTarget;
          const matrix = svg.getScreenCTM();
          if (!matrix || !data.length) return;
          const point = svg.createSVGPoint();
          point.x = event.clientX;
          point.y = event.clientY;
          const loc = point.matrixTransform(matrix.inverse());
          const index = Math.min(data.length - 1, Math.max(0, Math.floor((loc.x - pad.l) / slot)));
          setHover(index);
        }}
      >
        {[0, 0.5, 1].map((step) => {
          const value = max * step;
          const yy = y(value);
          return (
            <g key={step}>
              <line x1={pad.l} x2={w - pad.r} y1={yy} y2={yy} stroke="var(--line)" />
              <text x={pad.l - 8} y={yy + 4} textAnchor="end" fill="var(--muted)" fontSize="11" className="num">
                {Math.round(value)}
              </text>
            </g>
          );
        })}
        {data.map((week, index) => {
          const cx = pad.l + slot * index + slot / 2;
          const spendH = (week.spend / max) * innerH;
          const budgetH = (week.budget / max) * innerH;
          const over = week.spend > week.budget;
          return (
            <g key={week.start} onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)}>
              <rect x={cx - 16} y={y(week.budget)} width="14" height={budgetH} rx="3" fill="var(--surface-2)" stroke="var(--line-strong)" />
              <rect x={cx + 2} y={y(week.spend)} width="14" height={Math.max(spendH, 0)} rx="3" fill={over ? "var(--bad)" : "var(--ink)"} />
              <text
                x={cx}
                y={h - 8}
                textAnchor={index === 0 ? "start" : index === data.length - 1 ? "end" : "middle"}
                fill="var(--muted)"
                fontSize="11"
              >
                {formatDay(week.start)}
              </text>
            </g>
          );
        })}
      </svg>
      {hover != null && data[hover] ? (
        <div className="pointer-events-none absolute top-2 right-2 z-10 w-44 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow)]">
          <div className="font-medium text-ink">{formatDayYear(data[hover].start)}</div>
          <div className="num mt-1">Spent {formatGbp(data[hover].spend)}</div>
          <div className="num text-muted">Budget {formatGbp(data[hover].budget)}</div>
          <div className="num">{formatGbp(data[hover].left)} left</div>
        </div>
      ) : null}
      <div className="mt-1 flex gap-4 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm border border-line-strong bg-surface-2" /> Budget</span>
        <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-ink" /> Spent</span>
      </div>
    </div>
  );
}

export function RoiChart({ buckets }: { buckets: RoiBucket[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count));
  return (
    <div className="flex flex-col gap-2.5" role="img" aria-label="Estimated ROI distribution">
      {buckets.map((bucket, index) => (
        <button
          key={bucket.label}
          type="button"
          onMouseEnter={() => setHover(index)}
          onMouseLeave={() => setHover(null)}
          onFocus={() => setHover(index)}
          onBlur={() => setHover(null)}
          className="grid grid-cols-[88px_1fr_28px] items-center gap-3 text-left"
        >
          <span className="text-xs text-muted">{bucket.label}</span>
          <span className="relative h-2 overflow-hidden rounded-full bg-surface-2">
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-ink"
              style={{ width: `${(bucket.count / max) * 100}%`, opacity: hover == null || hover === index ? 1 : 0.35 }}
            />
          </span>
          <span className="num text-right text-xs text-ink">{bucket.count}</span>
        </button>
      ))}
      <p className="text-xs text-muted">
        {hover != null
          ? `${buckets[hover].count} unsold ${buckets[hover].count === 1 ? "pair" : "pairs"} at ${buckets[hover].label}`
          : "Unsold pairs with a sale estimate. Hover a row."}
      </p>
    </div>
  );
}

export function DashboardChart({ weeks }: { weeks: WeekPoint[] }) {
  const [mode, setMode] = useState<"result" | "spend">("result");
  return (
    <div>
      <div className="mb-3 inline-flex rounded-lg bg-surface-2 p-1">
        {(
          [
            ["result", "Revenue & profit"],
            ["spend", "Spend & budget"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`h-8 rounded-md px-3 text-xs font-medium ${mode === id ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "result" ? <RevenueChart weeks={weeks} /> : <SpendChart weeks={weeks} />}
    </div>
  );
}

function EmptyChart({ label }: { label: string }) {
  return <div className="flex h-[220px] items-center justify-center text-sm text-muted">{label}</div>;
}

const HERO_CREAM = "#F4F1EA";
const HERO_GREEN = "#3DDC97";
const HERO_BAD = "#FF8D84";

export function TrendChart({ points, empty }: { points: TrendPoint[]; empty: string }) {
  const gradientId = useId().replace(/:/g, "");
  const signal = points.some((point) => point.revenue !== 0 || point.profit !== 0 || point.sales > 0);
  const initial = useMemo(() => {
    for (let index = points.length - 1; index >= 0; index -= 1) {
      const point = points[index];
      if (point && (point.sales > 0 || point.revenue !== 0 || point.profit !== 0)) return index;
    }
    return points.length ? points.length - 1 : null;
  }, [points]);
  const [active, setActive] = useState<number | null>(initial);
  useEffect(() => setActive(initial), [initial]);

  if (!points.length || !signal) {
    return (
      <div className="flex h-[168px] flex-col items-center justify-center rounded-2xl border border-[var(--hero-line)] bg-white/[0.03] px-4 text-center">
        <p className="text-sm text-[var(--hero-muted)]">{empty}</p>
        {points.length > 1 && points.length <= 8 ? (
          <div className="mt-4 grid w-full text-[10px] uppercase tracking-[0.12em] text-[var(--hero-faint)]" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
            {points.map((point) => (
              <span key={point.key} className="text-center">{point.label}</span>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  const selected = active != null ? points[active] : null;
  const dense = points.length > 14;
  return (
    <div>
      <div className="relative">
        {dense ? (
          <AreaTrend points={points} active={active} setActive={setActive} gradientId={gradientId} />
        ) : (
          <BarTrend points={points} active={active} setActive={setActive} />
        )}
      </div>
      <ChartLabels points={points} active={active} onPick={setActive} />
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--hero-faint)]">
            {selected ? selected.label : "Trend"}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            <span className="num text-[var(--hero-ink)]">Revenue {formatGbp(selected?.revenue ?? 0)}</span>
            <span className="num" style={{ color: (selected?.profit ?? 0) < 0 ? HERO_BAD : HERO_GREEN }}>
              Profit {formatGbp(selected?.profit ?? 0)}
            </span>
          </div>
          {selected ? <div className="num mt-0.5 text-xs text-[var(--hero-muted)]">{selected.sales} {selected.sales === 1 ? "sale" : "sales"}</div> : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-[10px] uppercase tracking-[0.12em] text-[var(--hero-muted)]">
          <span className="inline-flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full" style={{ background: HERO_CREAM }} /> Revenue</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full" style={{ background: HERO_GREEN }} /> Profit</span>
        </div>
      </div>
    </div>
  );
}

function ChartLabels({
  points,
  active,
  onPick,
}: {
  points: TrendPoint[];
  active: number | null;
  onPick: (index: number) => void;
}) {
  const sparse = points.length <= 8;
  return (
    <div
      className="mt-1.5 grid text-[10px] text-[var(--hero-faint)]"
      style={{ gridTemplateColumns: sparse ? `repeat(${points.length}, minmax(0, 1fr))` : "1fr 1fr 1fr" }}
    >
      {sparse
        ? points.map((point, index) => (
            <button
              key={point.key}
              type="button"
              onClick={() => onPick(index)}
              className={`truncate px-0.5 text-center ${index === active ? "text-[var(--hero-ink)]" : ""}`}
            >
              {point.label}
            </button>
          ))
        : [0, Math.floor((points.length - 1) / 2), points.length - 1].map((index) => (
            <button
              key={points[index]?.key || index}
              type="button"
              onClick={() => onPick(index)}
              className={`truncate px-0.5 ${index === 0 ? "text-left" : index === points.length - 1 ? "text-right" : "text-center"} ${index === active ? "text-[var(--hero-ink)]" : ""}`}
            >
              {points[index]?.label}
            </button>
          ))}
    </div>
  );
}

function indexFromPointer(event: React.PointerEvent<SVGSVGElement>, centers: number[], width: number) {
  const rect = event.currentTarget.getBoundingClientRect();
  if (!rect.width || !centers.length) return 0;
  const x = ((event.clientX - rect.left) / rect.width) * width;
  let nearest = 0;
  let best = Infinity;
  centers.forEach((center, index) => {
    const distance = Math.abs(center - x);
    if (distance < best) {
      best = distance;
      nearest = index;
    }
  });
  return nearest;
}

function BarTrend({
  points,
  active,
  setActive,
}: {
  points: TrendPoint[];
  active: number | null;
  setActive: (index: number) => void;
}) {
  const w = 360;
  const h = 148;
  const pad = { l: 2, r: 2, t: 12, b: 6 };
  const innerH = h - pad.t - pad.b;
  const slot = (w - pad.l - pad.r) / points.length;
  const low = Math.min(0, ...points.map((point) => point.profit));
  const high = Math.max(1, ...points.flatMap((point) => [point.revenue, point.profit]));
  const top = niceMax(Math.max(high, Math.abs(low)));
  const rangeMin = low < 0 ? -top : 0;
  const span = top - rangeMin || 1;
  const yOf = (value: number) => pad.t + innerH - ((value - rangeMin) / span) * innerH;
  const barW = Math.max(3, Math.min(11, slot * 0.26));
  const centers = points.map((_, index) => pad.l + slot * index + slot / 2);
  const zero = yOf(0);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-[148px] w-full"
      role="img"
      aria-label="Revenue and profit"
      onPointerDown={(event) => setActive(indexFromPointer(event, centers, w))}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" || event.buttons > 0) setActive(indexFromPointer(event, centers, w));
      }}
    >
      <line x1={pad.l} x2={w - pad.r} y1={zero} y2={zero} stroke="rgba(244,241,234,0.16)" />
      {points.map((point, index) => {
        const cx = centers[index] ?? 0;
        const revTop = yOf(point.revenue);
        const proTop = yOf(point.profit);
        return (
          <g key={point.key}>
            {point.revenue === 0 && point.profit === 0 ? (
              <rect x={cx - 5} y={zero - 1} width={10} height={2} rx={1} fill="rgba(244,241,234,0.28)" />
            ) : null}
            {point.revenue !== 0 ? (
              <rect x={cx - barW - 1.5} y={Math.min(revTop, zero)} width={barW} height={Math.max(Math.abs(revTop - zero), 2)} rx={2} fill={HERO_CREAM} />
            ) : null}
            {point.profit !== 0 ? (
              <rect
                x={cx + 1.5}
                y={Math.min(proTop, zero)}
                width={barW}
                height={Math.max(Math.abs(proTop - zero), 2)}
                rx={2}
                fill={point.profit < 0 ? HERO_BAD : HERO_GREEN}
              />
            ) : null}
            {active === index ? <rect x={cx - 7} y={h - 3.5} width={14} height={2} rx={1} fill={HERO_CREAM} /> : null}
          </g>
        );
      })}
    </svg>
  );
}

function AreaTrend({
  points,
  active,
  setActive,
  gradientId,
}: {
  points: TrendPoint[];
  active: number | null;
  setActive: (index: number) => void;
  gradientId: string;
}) {
  const w = 360;
  const h = 148;
  const pad = { l: 4, r: 4, t: 12, b: 8 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const peak = Math.max(1, ...points.flatMap((point) => [point.revenue, Math.max(0, point.profit)]));
  const top = niceMax(peak);
  const x = (index: number) => pad.l + (points.length <= 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
  const y = (value: number) => pad.t + innerH - (Math.max(0, value) / top) * innerH;
  const centers = points.map((_, index) => x(index));
  const series = (key: "revenue" | "profit") => points.map((point, index) => ({ x: x(index), y: y(point[key]) }));
  const line = (key: "revenue" | "profit") => smooth(series(key));
  const area = (key: "revenue" | "profit") => {
    const path = series(key);
    if (!path.length) return "";
    const base = y(0);
    return `${smooth(path)} L ${path[path.length - 1].x.toFixed(1)} ${base.toFixed(1)} L ${path[0].x.toFixed(1)} ${base.toFixed(1)} Z`;
  };
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-[148px] w-full"
      role="img"
      aria-label="Revenue and profit over time"
      onPointerDown={(event) => setActive(indexFromPointer(event, centers, w))}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" || event.buttons > 0) setActive(indexFromPointer(event, centers, w));
      }}
    >
      <defs>
        <linearGradient id={`${gradientId}-rev`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={HERO_CREAM} stopOpacity="0.28" />
          <stop offset="100%" stopColor={HERO_CREAM} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${gradientId}-pro`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={HERO_GREEN} stopOpacity="0.35" />
          <stop offset="100%" stopColor={HERO_GREEN} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.5, 1].map((step) => (
        <line key={step} x1={pad.l} x2={w - pad.r} y1={y(top * step)} y2={y(top * step)} stroke="rgba(244,241,234,0.08)" />
      ))}
      <path d={area("revenue")} fill={`url(#${gradientId}-rev)`} />
      <path d={area("profit")} fill={`url(#${gradientId}-pro)`} />
      <path d={line("revenue")} fill="none" stroke={HERO_CREAM} strokeWidth="2" />
      <path d={line("profit")} fill="none" stroke={HERO_GREEN} strokeWidth="2" />
      {active != null && points[active] ? (
        <line x1={x(active)} x2={x(active)} y1={pad.t} y2={h - pad.b} stroke="rgba(244,241,234,0.28)" />
      ) : null}
      {points.map((point, index) => (
        <g key={point.key}>
          <circle cx={x(index)} cy={y(point.revenue)} r={active === index ? 3.5 : 2} fill={HERO_CREAM} />
          <circle cx={x(index)} cy={y(Math.max(0, point.profit))} r={active === index ? 3.5 : 2} fill={point.profit < 0 ? HERO_BAD : HERO_GREEN} />
        </g>
      ))}
    </svg>
  );
}
