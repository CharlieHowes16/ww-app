'use client';

import { formatGbp, formatPct, formatUkDate } from '@/lib/format';
import { RoiCalculator } from './roi-calculator';
import { useBooks } from './providers';
import { WeekChart } from './week-chart';

export function HomeView() {
  const { data, error, loading, refresh } = useBooks();
  if (loading && !data) return <div><div className="skeleton" /><div className="skeleton" /></div>;
  if (error && !data) return <div className="error-card"><p>{error}</p><button className="btn" type="button" onClick={refresh}>Try again</button></div>;
  if (!data) return null;
  const week = data.thisWeek;
  const totals = data.totals;
  const spentPct = week.budget > 0 ? Math.min(100, (week.spend / week.budget) * 100) : 0;
  const over = week.spend > week.budget;
  const days = week.daysLeft <= 1 && data.today === week.end ? 'Last day of the week' : week.daysLeft === 1 ? '1 day left' : `${week.daysLeft} days left`;

  return (
    <div>
      <div className="split">
        <article className="week-hero">
          <p className="kicker">Stock budget · {formatUkDate(week.start)} – {formatUkDate(week.end)}</p>
          <p className="hero-num">{formatGbp(week.left)}</p>
          <p className="hero-sub">left of {formatGbp(week.budget)} · {days}</p>
          <div className={over ? 'meter over' : 'meter'} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(spentPct)} aria-label="Budget used">
            <span style={{ width: `${spentPct}%` }} />
          </div>
          <div className="dots" aria-hidden="true">
            {Array.from({ length: week.every }, (_, index) => <i key={index} className={index < week.toward ? 'on' : ''} />)}
          </div>
          <p className="rule">
            {week.sets > 0 ? `Includes a ${formatGbp(week.bonus)} bonus. ` : ''}
            {week.toward} of {week.every} sales toward the next {formatGbp(week.bonusEach)}. Spent {formatGbp(week.spend)} on {week.purchases} pairs.
            {week.sheetGoal != null && week.sheetGoal !== week.budget ? ` The sheet goal is still ${formatGbp(week.sheetGoal)}.` : ''}
          </p>
        </article>
        <article className="estimate-hero">
          <p className="kicker">Estimated profit in unsold stock</p>
          <p className="hero-num">{formatGbp(totals.estimatedProfitUnsold)}</p>
          <p className="roi-line">Average estimated ROI <strong>{formatPct(totals.averageEstimatedRoi)}</strong></p>
          <p>
            Excluding not-to-relist: <strong>{formatGbp(totals.estimatedProfitRelistable)}</strong>
            {' '}at <strong>{formatPct(totals.averageEstimatedRoiRelistable)}</strong>
            {totals.notToRelistCount ? ` · ${totals.notToRelistCount} marked` : ' · none marked'}
          </p>
          <p className="muted">
            Based on {totals.unsoldWithEstimate} of {totals.onHandCount} unsold pairs.
            {totals.unsoldMissingEstimate ? ` ${totals.unsoldMissingEstimate} still need a revenue estimate or listed price.` : ''}
          </p>
        </article>
      </div>

      <div className="stats">
        <article className="stat"><p>Revenue</p><strong>{formatGbp(totals.revenue)}</strong><span>{totals.salesCount} sales</span></article>
        <article className="stat"><p>Gross profit</p><strong className={totals.grossProfit < 0 ? 'down' : ''}>{formatGbp(totals.grossProfit)}</strong><span>{formatPct(totals.grossMargin, 0)} margin</span></article>
        <article className="stat"><p>Net profit</p><strong className={totals.netProfit < 0 ? 'down' : ''}>{formatGbp(totals.netProfit)}</strong><span>After {formatGbp(totals.expenses)} expenses</span></article>
        <article className="stat"><p>Actual ROI</p><strong>{formatPct(totals.roi)}</strong><span>Avg sale {formatGbp(totals.avgSell)}</span></article>
        <article className="stat"><p>Stock on hand</p><strong>{totals.onHandCount}</strong><span>{formatGbp(totals.onHandCost)} cost</span></article>
        <article className="stat"><p>Listed</p><strong>{totals.listedCount}</strong><span>{formatGbp(totals.listedCost)} · {formatGbp(totals.listedValue)} listed</span></article>
        <article className="stat"><p>Not listed</p><strong>{totals.notListedCount}</strong><span>{formatGbp(totals.notListedCost)}</span></article>
        <article className="stat"><p>This week</p><strong>{week.sales} sold</strong><span>{formatGbp(week.profit)} gross · avg {totals.avgDaysListed ?? '—'} days listed</span></article>
      </div>

      <section className="panel">
        <h2>Buy ROI calculator</h2>
        <RoiCalculator />
      </section>

      <section className="panel">
        <h2>Weekly revenue and profit</h2>
        <WeekChart weeks={data.weeks} />
      </section>

      <section className="panel">
        <h2>This month · {formatUkDate(data.thisMonth.start)} – {formatUkDate(data.thisMonth.end)}</h2>
        <div className="stats">
          <article className="stat"><p>Revenue</p><strong>{formatGbp(data.thisMonth.revenue)}</strong><span>{data.thisMonth.sales} sales</span></article>
          <article className="stat"><p>Stock spend</p><strong>{formatGbp(data.thisMonth.spend)}</strong><span>{data.thisMonth.purchases} bought</span></article>
          <article className="stat"><p>Expenses</p><strong>{formatGbp(data.thisMonth.expenses)}</strong></article>
          <article className="stat"><p>Net cashflow</p><strong className={data.thisMonth.netCashflow < 0 ? 'down' : 'up'}>{formatGbp(data.thisMonth.netCashflow)}</strong></article>
        </div>
      </section>
    </div>
  );
}
