import { formatGbp, formatUkShort } from '@/lib/format';
import type { WeekRow } from '@/lib/types';

export function WeekChart({ weeks }: { weeks: WeekRow[] }) {
  const rows = weeks.slice(-8);
  if (!rows.length) return <p className="note">No weeks to chart yet.</p>;
  const max = Math.max(1, ...rows.flatMap((week) => [week.revenue, Math.max(0, week.profit)]));
  const width = 640;
  const height = 200;
  const slot = width / rows.length;
  const bar = Math.min(18, slot * 0.28);
  return (
    <div className="chart-scroll">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Weekly revenue and gross profit">
        {[0, 0.5, 1].map((step) => {
          const y = 16 + (1 - step) * 140;
          return <line key={step} className="grid" x1={0} x2={width} y1={y} y2={y} />;
        })}
        {rows.map((week, index) => {
          const x = index * slot + slot / 2;
          const revenueH = (week.revenue / max) * 140;
          const profitH = (Math.max(0, week.profit) / max) * 140;
          return (
            <g key={week.start}>
              <rect x={x - bar - 2} y={156 - revenueH} width={bar} height={revenueH} fill="#1c2430" rx={3} />
              <rect x={x + 2} y={156 - profitH} width={bar} height={profitH} fill="#8fd0c6" rx={3} />
              <text className="axis" x={x} y={176} textAnchor="middle">{formatUkShort(week.start)}</text>
            </g>
          );
        })}
      </svg>
      <p className="legend"><span><b style={{ background: '#1c2430' }} />Revenue</span><span><b style={{ background: '#8fd0c6' }} />Gross profit</span></p>
    </div>
  );
}
