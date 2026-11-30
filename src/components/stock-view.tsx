'use client';

import { useMemo, useState } from 'react';
import { formatGbp, formatPct } from '@/lib/format';
import { filterStock, isSlowListed, sortStock, type StockFilter, type StockSort } from '@/lib/stock-view';
import type { InventoryRow } from '@/lib/types';
import { useBooks } from './providers';

const FILTERS: { id: StockFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'onHand', label: 'On hand' },
  { id: 'listed', label: 'Listed' },
  { id: 'notListed', label: 'Not listed' },
  { id: 'sold', label: 'Sold' },
];

export function StockView() {
  const { data, error, loading, refresh } = useBooks();
  const [filter, setFilter] = useState<StockFilter>('all');
  const [sort, setSort] = useState<StockSort>('roi');
  const [query, setQuery] = useState('');
  const rows = useMemo(() => sortStock(filterStock(data?.inventory || [], filter, query), sort), [data, filter, query, sort]);

  if (loading && !data) return <div className="skeleton" />;
  if (error && !data) return <div className="error-card"><p>{error}</p><button className="btn" type="button" onClick={refresh}>Try again</button></div>;

  return (
    <div>
      <div className="chips" role="tablist" aria-label="Stock filter">
        {FILTERS.map((item) => (
          <button key={item.id} className={filter === item.id ? 'chip-btn on' : 'chip-btn'} type="button" onClick={() => setFilter(item.id)}>{item.label}</button>
        ))}
      </div>
      <div className="toolbar">
        <input aria-label="Search stock" placeholder="Search SKU, pair, size" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label="Sort stock" value={sort} onChange={(event) => setSort(event.target.value as StockSort)}>
          <option value="roi">Highest estimated ROI</option>
          <option value="profit">Highest estimated profit</option>
          <option value="days">Longest listed</option>
          <option value="sku">SKU</option>
        </select>
      </div>
      <p className="note">{rows.length} pair{rows.length === 1 ? '' : 's'}. Estimated sale comes from Purchases revenue estimate, or the listed price when that cell is empty.</p>
      {rows.length === 0 ? <p className="note">Nothing matches.</p> : null}
      <div className="only-mobile">
        {rows.map((row) => <StockCard key={`${row.sku}-${row.rowNumber}`} row={row} />)}
      </div>
      <div className="only-desktop table-wrap">
        <table>
          <thead>
            <tr>
              <th>SKU</th><th>Pair</th><th>Status</th><th className="num">Days listed</th>
              <th className="num">Cost</th><th className="num">Est. sale</th><th className="num">Est. profit</th><th className="num">Est. ROI</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.sku}-${row.rowNumber}`}>
                <td className="sku-code">{row.sku}</td>
                <td className="wrap">{row.item}<div className="muted">{[row.size, row.gender, row.platform].filter(Boolean).join(' · ')}</div></td>
                <td><Status row={row} /></td>
                <td className="num">{row.statusClass === 'listed' || row.statusClass === 'sold' ? row.daysListed ?? '—' : '—'}</td>
                <td className="num">{formatGbp(row.cost)}</td>
                <td className="num">{formatGbp(row.estimatedSale)}{row.estimateSource === 'listed' ? ' *' : ''}</td>
                <td className={`num ${row.estimatedProfit != null && row.estimatedProfit < 0 ? 'down' : ''}`}>{formatGbp(row.estimatedProfit)}</td>
                <td className="num">{formatPct(row.estimatedRoi)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Status({ row }: { row: InventoryRow }) {
  const label = row.statusClass === 'listed' ? 'Listed' : row.statusClass === 'notListed' ? 'Not listed' : row.statusClass === 'sold' ? 'Sold' : row.status || 'Other';
  return (
    <span className="inline">
      <span className={`badge badge-${row.statusClass}`}>{label}</span>
      {isSlowListed(row) ? <span className="badge badge-slow">{row.daysListed}d listed</span> : null}
      {row.notToRelist ? <span className="badge badge-relist">No relist</span> : null}
    </span>
  );
}

function StockCard({ row }: { row: InventoryRow }) {
  return (
    <article className="card">
      <div className="card-top">
        <span className="sku-code">{row.sku}</span>
        <Status row={row} />
      </div>
      <h3>{row.item}</h3>
      <p className="muted">{[row.size, row.gender, row.platform].filter(Boolean).join(' · ') || '—'}</p>
      {row.statusClass === 'listed' ? <p className="muted">{row.daysListed ?? '—'} days listed</p> : null}
      <div className="figures">
        <div><p>Est. sale</p><strong>{formatGbp(row.estimatedSale)}</strong></div>
        <div><p>Est. profit</p><strong className={row.estimatedProfit != null && row.estimatedProfit < 0 ? 'down' : 'up'}>{formatGbp(row.estimatedProfit)}</strong></div>
        <div><p>Est. ROI</p><strong>{formatPct(row.estimatedRoi)}</strong></div>
      </div>
      <p className="muted">Cost {formatGbp(row.cost)}{row.estimateSource === 'listed' ? ' · sale is the listed price' : ''}</p>
    </article>
  );
}
