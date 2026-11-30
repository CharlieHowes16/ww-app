"use client";

import { useState } from "react";
import type { WeekPoint } from "@/lib/books";
import { formatDay } from "@/lib/dates";
import { formatGbp } from "@/lib/format";
import type { RoiBucket } from "@/lib/pricing";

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
  const line = (key: "revenue" | "profit") =>
    data.map((week, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(week[key]).toFixed(1)}`).join(" ");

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
        {hover != null ? (
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={h - pad.b} stroke="var(--line-strong)" />
        ) : null}
        <path d={line("revenue")} fill="none" stroke="var(--ink)" strokeWidth="2" />
        <path d={line("profit")} fill="none" stroke="var(--accent)" strokeWidth="2" />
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
          <div className="text-muted">{formatDay(data[hover].start)}</div>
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
          <div className="text-muted">{formatDay(data[hover].start)}</div>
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

function EmptyChart({ label }: { label: string }) {
  return <div className="flex h-[220px] items-center justify-center text-sm text-muted">{label}</div>;
}
