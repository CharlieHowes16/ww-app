export type StatusClass = 'listed' | 'notListed' | 'sold' | 'onHand' | 'other';
export type EstimateSource = 'purchase' | 'listed' | null;

export type InventoryRow = {
  rowNumber: number;
  sku: string;
  item: string;
  purchaseDate: string;
  listingDate: string;
  saleDate: string;
  cost: number | null;
  daysListed: number | null;
  listedPrice: number | null;
  status: string;
  platform: string;
  statusClass: StatusClass;
  notToRelist: boolean;
  size: string;
  gender: string;
  estimatedSale: number | null;
  estimatedProfit: number | null;
  estimatedRoi: number | null;
  estimateSource: EstimateSource;
};

export type SaleRow = {
  rowNumber: number;
  date: string;
  item: string;
  platform: string;
  revenue: number | null;
  cost: number | null;
  profit: number | null;
  roi: number | null;
  sku: string;
  size: string;
};

export type PurchaseRow = {
  rowNumber: number;
  date: string;
  type: string;
  product: string;
  size: string;
  gender: string;
  totalCost: number | null;
  revenueEst: number | null;
  profitEst: number | null;
  roiEst: number | null;
  grade: string;
  seller: string;
  boughtOn: string;
  invoice: string;
  sku: string;
};

export type ExpenseRow = {
  rowNumber: number;
  date: string;
  expense: string;
  category: string;
  cost: number | null;
  paymentMethod: string;
  notes: string;
};

export type WeekRow = {
  start: string;
  end: string;
  revenue: number;
  cost: number;
  profit: number;
  sales: number;
  spend: number;
  purchases: number;
  expenses: number;
  budget: number;
  bonus: number;
  base: number;
  left: number;
  sheetGoal: number | null;
  sheetLeft: number | null;
};

export type MonthRow = {
  start: string;
  end: string;
  revenue: number;
  cost: number;
  profit: number;
  sales: number;
  spend: number;
  purchases: number;
  expenses: number;
  netCashflow: number;
};

export type SheetView = {
  name: string;
  headers: string[];
  rows: string[][];
  total: number;
  truncated: boolean;
  missing: boolean;
};

export type BooksTotals = {
  revenue: number;
  costOfGoods: number;
  grossProfit: number;
  grossMargin: number | null;
  roi: number | null;
  netProfit: number;
  salesCount: number;
  avgSell: number | null;
  spend: number;
  purchaseCount: number;
  avgBuy: number | null;
  expenses: number;
  onHandCount: number;
  listedCount: number;
  notListedCount: number;
  soldCount: number;
  otherCount: number;
  onHandCost: number;
  listedCost: number;
  listedValue: number;
  notListedCost: number;
  avgDaysListed: number | null;
  estimatedProfitUnsold: number;
  estimatedProfitRelistable: number;
  averageEstimatedRoi: number | null;
  averageEstimatedRoiRelistable: number | null;
  unsoldWithEstimate: number;
  unsoldMissingEstimate: number;
  notToRelistCount: number;
};

export type BooksPayload = {
  ok: true;
  demo: boolean;
  today: string;
  updatedLondon: string;
  sheetUrl: string;
  warnings: string[];
  rule: { base: number; bonus: number; every: number; week: string; month: string };
  totals: BooksTotals;
  thisWeek: WeekRow & {
    sets: number;
    toward: number;
    untilNext: number;
    every: number;
    bonusEach: number;
    daysLeft: number;
  };
  thisMonth: MonthRow;
  weeks: WeekRow[];
  months: MonthRow[];
  inventory: InventoryRow[];
  sales: SaleRow[];
  purchases: PurchaseRow[];
  expenses: ExpenseRow[];
  topItems: { item: string; profit: number; revenue: number; count: number }[];
  sheets: SheetView[];
};

export type Note = {
  id: string;
  created: string;
  updated: string;
  category: string;
  text: string;
  done: boolean;
  rowNumber?: number;
};
