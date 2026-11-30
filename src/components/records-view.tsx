'use client';

import { useMemo, useState } from 'react';
import { formatGbp, formatPct, formatUkDate } from '@/lib/format';
import type { ExpenseRow, PurchaseRow, WeekRow } from '@/lib/types';
import { useBooks } from './providers';

export function SalesView() {
  const { data, loading, error, refresh } = useBooks();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.sales || []).filter((row) => !q || `${row.sku} ${row.item} ${row.platform}`.toLowerCase().includes(q)).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [data, query]);
  if (loading && !data) return <div className="skeleton" />;
  if (error && !data) return <ErrorRetry message={error} onRetry={refresh} />;
  return (
    <div>
      <input className="search" aria-label="Search sales" placeholder="Search sales" value={query} onChange={(event) => setQuery(event.target.value)} style={{ display: 'block', width: '100%', minHeight: 48, borderRadius: 10, border: '1px solid #cfd5dc', padding: '10px 12px' }} />
      <p className="note">{rows.length} sales from Item Profits.</p>
      <div className="only-mobile">
        {rows.map((row) => (
          <article key={row.rowNumber} className="card">
            <div className="card-top"><span>{formatUkDate(row.date)}</span><strong className="up">{formatGbp(row.profit)}</strong></div>
            <h3>{row.item || row.sku}</h3>
            <p className="muted">{row.platform} · {row.sku} · ROI {formatPct(row.roi)}</p>
            <p>Revenue {formatGbp(row.revenue)} · cost {formatGbp(row.cost)}</p>
          </article>
        ))}
      </div>
      <Table
        headers={['Date', 'Item', 'Platform', 'Revenue', 'Cost', 'Profit', 'ROI']}
        rows={rows.map((row) => [formatUkDate(row.date), row.item, row.platform, formatGbp(row.revenue), formatGbp(row.cost), formatGbp(row.profit), formatPct(row.roi)])}
      />
    </div>
  );
}

export function PurchasesView() {
  const { data, loading, error, refresh } = useBooks();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.purchases || []).filter((row) => !q || `${row.sku} ${row.product} ${row.size} ${row.seller}`.toLowerCase().includes(q)).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [data, query]);
  if (loading && !data) return <div className="skeleton" />;
  if (error && !data) return <ErrorRetry message={error} onRetry={refresh} />;
  return (
    <div>
      <input aria-label="Search purchases" placeholder="Search purchases" value={query} onChange={(event) => setQuery(event.target.value)} style={{ display: 'block', width: '100%', minHeight: 48, borderRadius: 10, border: '1px solid #cfd5dc', padding: '10px 12px' }} />
      <p className="note">{rows.length} purchases. Estimated profit is revenue estimate minus total cost.</p>
      <div className="only-mobile">
        {rows.map((row) => <PurchaseCard key={row.rowNumber} row={row} />)}
      </div>
      <Table
        headers={['Date', 'SKU', 'Product', 'Size', 'Cost', 'Est. sale', 'Est. profit', 'Est. ROI']}
        rows={rows.map((row) => [formatUkDate(row.date), row.sku, row.product, row.size, formatGbp(row.totalCost), formatGbp(row.revenueEst), formatGbp(row.profitEst), formatPct(row.roiEst)])}
      />
    </div>
  );
}

function PurchaseCard({ row }: { row: PurchaseRow }) {
  return (
    <article className="card">
      <div className="card-top"><span className="sku-code">{row.sku}</span><span>{formatUkDate(row.date)}</span></div>
      <h3>{row.product}</h3>
      <p className="muted">{[row.size, row.gender, row.boughtOn].filter(Boolean).join(' · ')}</p>
      <div className="figures">
        <div><p>Cost</p><strong>{formatGbp(row.totalCost)}</strong></div>
        <div><p>Est. profit</p><strong>{formatGbp(row.profitEst)}</strong></div>
        <div><p>Est. ROI</p><strong>{formatPct(row.roiEst)}</strong></div>
      </div>
      {row.invoice && /^https?:\/\//i.test(row.invoice) ? <p><a href={row.invoice} target="_blank" rel="noreferrer">Invoice</a></p> : null}
    </article>
  );
}

export function ExpensesView() {
  const { data, loading, error, refresh } = useBooks();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.expenses || []).filter((row) => !q || `${row.expense} ${row.category} ${row.notes}`.toLowerCase().includes(q)).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [data, query]);
  if (loading && !data) return <div className="skeleton" />;
  if (error && !data) return <ErrorRetry message={error} onRetry={refresh} />;
  const month = data?.thisMonth;
  return (
    <div>
      <div className="stats">
        <article className="stat"><p>All expenses</p><strong>{formatGbp(data?.totals.expenses)}</strong></article>
        <article className="stat"><p>This month</p><strong>{formatGbp(month?.expenses)}</strong><span>{month ? `${formatUkDate(month.start)} – ${formatUkDate(month.end)}` : ''}</span></article>
      </div>
      <input aria-label="Search expenses" placeholder="Search expenses" value={query} onChange={(event) => setQuery(event.target.value)} style={{ display: 'block', width: '100%', minHeight: 48, marginTop: 12, borderRadius: 10, border: '1px solid #cfd5dc', padding: '10px 12px' }} />
      <div className="only-mobile">
        {rows.map((row) => <ExpenseCard key={row.rowNumber} row={row} />)}
      </div>
      <Table
        headers={['Date', 'Expense', 'Category', 'Cost', 'Method', 'Notes']}
        rows={rows.map((row) => [formatUkDate(row.date), row.expense, row.category, formatGbp(row.cost), row.paymentMethod, row.notes])}
      />
    </div>
  );
}

function ExpenseCard({ row }: { row: ExpenseRow }) {
  return (
    <article className="card">
      <div className="card-top"><h3>{row.expense}</h3><strong>{formatGbp(row.cost)}</strong></div>
      <p className="muted">{formatUkDate(row.date)} · {row.category} · {row.paymentMethod}</p>
      {row.notes ? <p>{row.notes}</p> : null}
    </article>
  );
}

export function BudgetView() {
  const { data, loading, error, refresh } = useBooks();
  if (loading && !data) return <div className="skeleton" />;
  if (!data) return error ? <ErrorRetry message={error} onRetry={refresh} /> : null;
  const weeks = data.weeks.slice().reverse();
  return (
    <div>
      <article className="week-hero">
        <p className="kicker">This week</p>
        <p className="hero-num">{formatGbp(data.thisWeek.left)} left</p>
        <p className="hero-sub">Budget {formatGbp(data.thisWeek.budget)} · spent {formatGbp(data.thisWeek.spend)} · {data.thisWeek.sales} sales</p>
        <p className="rule">£{data.rule.base} every Thursday to Wednesday, plus £{data.rule.bonus} for every {data.rule.every} sales in that same week.</p>
      </article>
      <div className="only-mobile">
        {weeks.map((week) => <WeekCard key={week.start} week={week} />)}
      </div>
      <Table
        headers={['Week', 'Sales', 'Budget', 'Spend', 'Left', 'Sheet goal']}
        rows={weeks.map((week) => [formatUkDate(week.start), String(week.sales), formatGbp(week.budget), formatGbp(week.spend), formatGbp(week.left), week.sheetGoal == null ? '—' : formatGbp(week.sheetGoal)])}
      />
    </div>
  );
}

function WeekCard({ week }: { week: WeekRow }) {
  return (
    <article className="card">
      <h3>{formatUkDate(week.start)} – {formatUkDate(week.end)}</h3>
      <p>{week.sales} sales · budget {formatGbp(week.budget)} · spent {formatGbp(week.spend)}</p>
      <p className={week.left < 0 ? 'down' : 'up'}>{formatGbp(week.left)} left</p>
    </article>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="only-desktop table-wrap">
      <table>
        <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex} className={cellIndex > 1 ? 'num' : ''}>{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

function ErrorRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="error-card"><p>{message}</p><button className="btn" type="button" onClick={onRetry}>Try again</button></div>;
}
