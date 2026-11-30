type Name =
  | "home"
  | "stock"
  | "notes"
  | "upload"
  | "sales"
  | "purchases"
  | "budget"
  | "expenses"
  | "books"
  | "search"
  | "refresh"
  | "sun"
  | "moon"
  | "close"
  | "plus"
  | "pin"
  | "check"
  | "chevron"
  | "menu"
  | "arrow";

const paths: Record<Name, string> = {
  home: "M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4.5v-5h-5V21H5a1 1 0 0 1-1-1v-8.5Z",
  stock: "M4 7.5h16M4 12h16M4 16.5h10",
  notes: "M6 4.5h9l3 3V19.5H6v-15Z M14 4.5V8h4 M8.5 12h7 M8.5 15.5h5",
  upload: "M12 16V6M8 9.5 12 5.5l4 4 M6 19h12",
  sales: "M5 16.5 9 11l3 3 6-7 M5 19h14",
  purchases: "M6 7h12l-1 11H7L6 7Z M9 7V6a3 3 0 0 1 6 0v1",
  budget: "M5 8h14v9H5V8Z M5 11h14 M8 14h3",
  expenses: "M6 5h12v14H6V5Z M9 9h6 M9 12h6 M9 15h3",
  books: "M5 5.5h6.5V19H6.2A1.2 1.2 0 0 1 5 17.8V5.5Z M12.5 5.5H19V17.8a1.2 1.2 0 0 1-1.2 1.2H12.5V5.5Z",
  search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z M16.2 16.2 20 20",
  refresh: "M19 12a7 7 0 1 1-2-4.9L19 9 M19 5v4h-4",
  sun: "M12 16.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z M12 3.5V5 M12 19v1.5 M4.8 4.8l1.1 1.1 M18.1 18.1l1.1 1.1 M3.5 12H5 M19 12h1.5 M4.8 19.2l1.1-1.1 M18.1 5.9l1.1-1.1",
  moon: "M15 4.2A7.2 7.2 0 1 0 19.8 15 5.6 5.6 0 0 1 15 4.2Z",
  close: "M6 6l12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  pin: "M8 4h8l-1 6 3 3v1.5H6V13l3-3-1-6Z M12 14.5V20",
  check: "M5 12.5 9.5 17 19 7",
  chevron: "M9 6l6 6-6 6",
  menu: "M4 7h16M4 12h16M4 17h16",
  arrow: "M5 12h14M13 6l6 6-6 6",
};

export function Icon({ name, className = "h-4 w-4" }: { name: Name; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
