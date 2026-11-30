'use client';

import { useId, useState } from 'react';
import { formatGbp, formatPct } from '@/lib/format';
import { outcomeForSale, parsePounds, saleForRoi } from '@/lib/pricing';

export function RoiCalculator() {
  const id = useId();
  const [buyRaw, setBuyRaw] = useState('');
  const [sellRaw, setSellRaw] = useState('');
  const buy = parsePounds(buyRaw);
  const sell = parsePounds(sellRaw);
  const at80 = buy ? saleForRoi(buy, 0.8) : null;
  const at100 = buy ? saleForRoi(buy, 1) : null;
  const custom = buy && sell ? outcomeForSale(buy, sell) : null;

  return (
    <div className="calc-grid">
      <p className="note">80% ROI means the profit is 80% of the buy price, so the pair needs to sell for 1.8× what you paid. 100% ROI is 2× the buy. Same definition as the sheet: profit ÷ cost.</p>
      <div className="field">
        <label htmlFor={`${id}-buy`}>Buy price</label>
        <input id={`${id}-buy`} inputMode="decimal" placeholder="40" value={buyRaw} onChange={(event) => setBuyRaw(event.target.value)} />
      </div>
      <div className="calc-result"><span>Sell for 80% ROI</span><strong>{formatGbp(at80)}</strong></div>
      <div className="calc-result"><span>Sell for 100% ROI</span><strong>{formatGbp(at100)}</strong></div>
      <div className="field">
        <label htmlFor={`${id}-sell`}>Your target sale price</label>
        <input id={`${id}-sell`} inputMode="decimal" placeholder="90" value={sellRaw} onChange={(event) => setSellRaw(event.target.value)} />
      </div>
      <div className="calc-result">
        <span>Estimated profit</span>
        <strong className={custom && custom.profit < 0 ? 'down' : 'up'}>{formatGbp(custom?.profit ?? null)}</strong>
      </div>
      <div className="calc-result"><span>Estimated ROI</span><strong>{formatPct(custom?.roi ?? null)}</strong></div>
    </div>
  );
}
