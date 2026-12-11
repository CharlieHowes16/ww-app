"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatWeekday } from "@/lib/dates";
import { BuildLabel } from "./app-update";
import { Icon } from "./icons";
import { Mark, Wordmark } from "./mark";
import { useBooks } from "./books-context";
import { RoiCalculator } from "./roi";
import { cn, ThemeToggle } from "./ui";

const NAV = [
  { href: "/", label: "Home", icon: "home" as const, group: "Overview" },
  { href: "/buy-check", label: "Buy Check", icon: "check" as const, group: "Overview" },
  { href: "/stock", label: "Stock", icon: "stock" as const, group: "Catalogue" },
  { href: "/at-home", label: "At home", icon: "home" as const, group: "Catalogue" },
  { href: "/sales", label: "Sales", icon: "sales" as const, group: "Catalogue" },
  { href: "/purchases", label: "Purchases", icon: "purchases" as const, group: "Catalogue" },
  { href: "/budget", label: "Budget", icon: "budget" as const, group: "Money" },
  { href: "/expenses", label: "Expenses", icon: "expenses" as const, group: "Money" },
  { href: "/books", label: "Books", icon: "books" as const, group: "Money" },
  { href: "/notes", label: "Notes", icon: "notes" as const, group: "Workspace" },
  { href: "/upload", label: "Upload", icon: "upload" as const, group: "Workspace" },
];

const TABS = [
  { href: "/", label: "Home", icon: "home" as const },
  { href: "/stock", label: "Stock", icon: "stock" as const },
  { href: "/at-home", label: "At home", icon: "home" as const },
  { href: "/upload", label: "Upload", icon: "upload" as const },
];

const MORE = [
  { href: "/buy-check", label: "Buy Check", icon: "check" as const, detail: "ROI before you buy on Vinted" },
  { href: "/notes", label: "Notes", icon: "notes" as const, detail: "The full list behind the Home to-do" },
  { href: "/sales", label: "Sales", icon: "sales" as const, detail: "What sold, and the profit" },
  { href: "/purchases", label: "Purchases", icon: "purchases" as const, detail: "Cost, estimate, seller" },
  { href: "/budget", label: "Budget", icon: "budget" as const, detail: "Sunday to Saturday" },
  { href: "/expenses", label: "Expenses", icon: "expenses" as const, detail: "Everything that is not stock" },
  { href: "/books", label: "Books", icon: "books" as const, detail: "Every tab in the sheet" },
];

const TITLES: Record<string, string> = {
  "/": "Home",
  "/buy-check": "Buy Check",
  "/stock": "Stock",
  "/at-home": "At home",
  "/sales": "Sales",
  "/purchases": "Purchases",
  "/budget": "Budget",
  "/expenses": "Expenses",
  "/books": "Books",
  "/notes": "Notes",
  "/upload": "Upload",
};

export function Shell({ children, initialCollapsed }: { children: React.ReactNode; initialCollapsed: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const books = useBooks();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [palette, setPalette] = useState(false);
  const [roi, setRoi] = useState(false);
  const [more, setMore] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("os-mac", /Mac|iPhone|iPad/.test(navigator.userAgent));
  }, []);

  useEffect(() => {
    document.title = `${TITLES[path] || "Wearwhile"} · Wearwhile`;
  }, [path]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette(true);
      } else if (event.key === "Escape") {
        setPalette(false);
        setRoi(false);
        setMore(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    document.documentElement.classList.toggle("sidebar-collapsed", next);
    document.cookie = `ww_sidebar=${next ? "collapsed" : "open"}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  const today = books.data?.books.today;
  const source = books.data?.source;
  const synced = books.data?.syncedAt;

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <aside className="sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line bg-surface md:flex">
        <div className="flex h-16 items-center px-4">
          <Wordmark />
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          {["Overview", "Catalogue", "Money", "Workspace"].map((group) => (
            <div key={group}>
              <div className="nav-label px-2 pb-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-muted">{group}</div>
              <div className="space-y-0.5">
                {NAV.filter((item) => item.group === group).map((item) => {
                  const active = path === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      className={cn(
                        "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm",
                        active ? "bg-ink text-bg" : "text-soft hover:bg-surface-2",
                      )}
                    >
                      <Icon name={item.icon} className="h-4 w-4 shrink-0" />
                      <span className="nav-label">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <BuildLabel className="nav-label px-2.5 pb-2 text-[11px] text-muted" />
          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted hover:bg-surface-2"
          >
            <Icon name="menu" className="h-4 w-4" />
            <span className="nav-label">Collapse</span>
          </button>
        </div>
      </aside>

      <div className="shell-main flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="flex h-14 items-center gap-2 px-4 md:gap-3 md:px-8">
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <Mark className="h-7 w-7" />
            <div className="text-[12px] font-semibold tracking-[0.16em]">WEARWHILE</div>
            <span className={cn("h-1.5 w-1.5 rounded-full", source === "live" ? "bg-accent" : source === "demo" ? "bg-warn" : "bg-muted")} aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={() => setPalette(true)}
            className="hidden h-9 min-w-[280px] items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-muted md:flex"
          >
            <Icon name="search" />
            <span className="flex-1 text-left">Search SKUs, pages, actions</span>
            <span className="kbd"><span className="key-mac">⌘K</span><span className="key-other">Ctrl K</span></span>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-soft sm:inline-flex">
              <span className={cn("h-1.5 w-1.5 rounded-full", source === "live" ? "bg-accent" : "bg-warn")} />
              {source === "live" ? "Live" : source === "demo" ? "Sample" : "Syncing"}
              {synced ? <Synced at={synced} /> : null}
            </span>
            <button
              type="button"
              onClick={books.refresh}
              aria-label="Refresh"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface hover:bg-surface-2"
            >
              <Icon name="refresh" className={`h-4 w-4 ${books.refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setPalette(true)}
              aria-label="Search"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface md:hidden"
            >
              <Icon name="search" />
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>
        <main className="flex-1 pb-28 md:pb-10">{children}</main>
      </div>

      <nav data-tabbar className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 6px)" }}>
        <div className="grid grid-cols-5 px-1 pt-1">
          {TABS.map((tab) => {
            const active = path === tab.href;
            return (
              <Link key={tab.href} href={tab.href} className={cn("flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-ink" : "text-muted")}>
                <span className={cn("flex h-7 w-11 items-center justify-center rounded-full", active ? "bg-ink text-bg" : "")}>
                  <Icon name={tab.icon} className="h-5 w-5" />
                </span>
                {tab.label}
              </Link>
            );
          })}
          <button type="button" onClick={() => setMore(true)} className={cn("flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", MORE.some((item) => item.href === path) ? "text-ink" : "text-muted")}>
            <span className={cn("flex h-7 w-11 items-center justify-center rounded-full", MORE.some((item) => item.href === path) ? "bg-ink text-bg" : "")}>
              <Icon name="menu" className="h-5 w-5" />
            </span>
            More
          </button>
        </div>
      </nav>

      {more ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" className="absolute inset-0 bg-ink/30" aria-label="Close menu" onClick={() => setMore(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[24px] border border-line bg-surface px-3 pt-3" style={{ paddingBottom: "max(env(safe-area-inset-bottom), 20px)" }}>
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
            <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">More</div>
            {MORE.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setMore(false)} className={cn("flex min-h-14 items-center gap-3 rounded-2xl px-3", path === item.href ? "bg-surface-2" : "hover:bg-surface-2")}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-bg text-ink">
                  <Icon name={item.icon} />
                </span>
                <span>
                  <span className="block text-sm font-medium">{item.label}</span>
                  <span className="block text-xs text-muted">{item.detail}</span>
                </span>
              </Link>
            ))}
            <BuildLabel className="px-3 pt-3 text-[11px] text-muted" />
          </div>
        </div>
      ) : null}

      {palette ? (
        <CommandPalette
          query={query}
          setQuery={setQuery}
          onClose={() => { setPalette(false); setQuery(""); }}
          onRefresh={() => { books.refresh(); setPalette(false); }}
          onRoi={() => { setPalette(false); setRoi(true); }}
          onNavigate={(href) => { setPalette(false); setQuery(""); router.push(href); }}
          skus={(books.data?.books.pairs || []).map((pair) => ({ sku: pair.sku, item: pair.item }))}
          today={today}
        />
      ) : null}

      {roi ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <button type="button" className="absolute inset-0 bg-ink/30" aria-label="Close calculator" onClick={() => setRoi(false)} />
          <div role="dialog" aria-modal="true" aria-label="Buy ROI calculator" className="relative m-3 w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow)]">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Buy ROI</h2>
                <p className="text-sm text-muted">Sale prices for 80% and 100%.</p>
              </div>
              <button type="button" onClick={() => setRoi(false)} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line">
                <Icon name="close" />
              </button>
            </div>
            <RoiCalculator />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Synced({ at }: { at: string }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    function tick() {
      const mins = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000));
      setLabel(mins < 1 ? "just now" : `${mins}m ago`);
    }
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, [at]);
  if (!label) return null;
  return <span className="text-muted">· {label}</span>;
}

function CommandPalette({
  query,
  setQuery,
  onClose,
  onRefresh,
  onRoi,
  onNavigate,
  skus,
  today,
}: {
  query: string;
  setQuery: (value: string) => void;
  onClose: () => void;
  onRefresh: () => void;
  onRoi: () => void;
  onNavigate: (href: string) => void;
  skus: { sku: string; item: string }[];
  today?: string;
}) {
  const [active, setActive] = useState(0);
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pages = NAV.map((item) => ({ id: item.href, label: item.label, hint: "Page", href: item.href, kind: "page" as const }));
    const actions = [
      { id: "roi", label: "ROI sale targets", hint: "Action", href: "", kind: "roi" as const },
      { id: "refresh", label: "Refresh books", hint: "Action", href: "", kind: "refresh" as const },
      { id: "note", label: "New note", hint: "Action", href: "/notes?compose=1", kind: "page" as const },
    ];
    const stock = q
      ? skus
          .filter((pair) => `${pair.sku} ${pair.item}`.toLowerCase().includes(q))
          .slice(0, 8)
          .map((pair) => ({ id: pair.sku, label: pair.item, hint: pair.sku, href: `/stock?sku=${pair.sku}`, kind: "page" as const }))
      : [];
    return [...actions, ...pages, ...stock].filter((item) => !q || `${item.label} ${item.hint}`.toLowerCase().includes(q));
  }, [query, skus]);

  useEffect(() => setActive(0), [query]);

  function choose(index: number) {
    const item = items[index];
    if (!item) return;
    if (item.kind === "roi") onRoi();
    else if (item.kind === "refresh") onRefresh();
    else onNavigate(item.href);
  }

  return (
    <div className="fixed inset-0 z-[60]">
      <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Close search" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="relative mx-auto mt-[max(12px,env(safe-area-inset-top))] w-[min(560px,calc(100%-16px))] overflow-hidden rounded-[22px] border border-line bg-surface shadow-[var(--shadow)] sm:mt-[10vh]">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Icon name="search" className="h-4 w-4 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((index) => Math.min(items.length - 1, index + 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) => Math.max(0, index - 1));
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(active);
              }
            }}
            placeholder="Jump to a SKU, page, or action"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {items.length === 0 ? <div className="px-3 py-6 text-sm text-muted">Nothing matches.</div> : null}
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(index)}
              className={cn("flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm", index === active ? "bg-surface-2" : "")}
            >
              <span>{item.label}</span>
              <span className="num text-xs text-muted">{item.hint}</span>
            </button>
          ))}
        </div>
        {today ? <div className="border-t border-line px-4 py-2 text-xs text-muted">{formatWeekday(today)}</div> : null}
      </div>
    </div>
  );
}
