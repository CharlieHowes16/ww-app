'use client';

import { useMemo, useState } from 'react';
import { useBooks } from './providers';

export function BooksView() {
  const { data, loading, error, refresh } = useBooks();
  const [name, setName] = useState('Inventory Tracker');
  const [query, setQuery] = useState('');
  const sheet = data?.sheets.find((item) => item.name === name) || data?.sheets[0];
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const body = sheet?.rows || [];
    if (!q) return body;
    return body.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)));
  }, [sheet, query]);

  if (loading && !data) return <div className="skeleton" />;
  if (error && !data) return <div className="error-card"><p>{error}</p><button className="btn" type="button" onClick={refresh}>Try again</button></div>;
  if (!data || !sheet) return null;

  return (
    <div>
      <div className="chips">
        {data.sheets.map((item) => (
          <button key={item.name} className={item.name === sheet.name ? 'chip-btn on' : 'chip-btn'} type="button" onClick={() => { setName(item.name); setQuery(''); }}>
            {item.name}
          </button>
        ))}
      </div>
      <input aria-label="Search this tab" placeholder={`Search ${sheet.name}`} value={query} onChange={(event) => setQuery(event.target.value)} style={{ display: 'block', width: '100%', minHeight: 48, margin: '12px 0', borderRadius: 10, border: '1px solid #cfd5dc', padding: '10px 12px' }} />
      {sheet.missing ? <p className="note">This tab is missing from the spreadsheet.</p> : null}
      <p className="note">{rows.length} of {sheet.total} rows{sheet.truncated ? '. Showing the first 160.' : ''}{data.sheetUrl ? '' : ''}</p>
      {data.sheetUrl ? <p><a href={data.sheetUrl} target="_blank" rel="noreferrer">Open the spreadsheet</a></p> : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{(sheet.headers || []).map((header, index) => <th key={`${header}-${index}`}>{header || ' '}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => {
                  const link = /^https?:\/\//i.test(cell);
                  return <td key={cellIndex} className={cell.length > 40 ? 'wrap' : ''}>{link ? <a href={cell} target="_blank" rel="noreferrer">Link</a> : cell}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
