import { moneyRound } from './format';

export const BUDGET_DEFAULTS = { base: 250, bonus: 50, every: 5 };

export type BudgetProgress = {
  sales: number;
  base: number;
  bonusEach: number;
  every: number;
  sets: number;
  bonus: number;
  budget: number;
  toward: number;
  untilNext: number;
};

/** £250 a week, plus £50 for every 5 sales in that same Thursday–Wednesday week. */
export function budgetForSales(salesCount: number, base = 250, bonus = 50, every = 5): BudgetProgress {
  const sales = Math.max(0, Math.floor(Number(salesCount) || 0));
  const step = every > 0 ? every : 5;
  const sets = Math.floor(sales / step);
  const toward = sales % step;
  const extra = sets * bonus;
  return {
    sales,
    base,
    bonusEach: bonus,
    every: step,
    sets,
    bonus: moneyRound(extra),
    budget: moneyRound(base + extra),
    toward,
    untilNext: toward === 0 ? step : step - toward,
  };
}
