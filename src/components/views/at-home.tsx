"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AT_HOME_FILTERS, daysInHandLabel, type AtHomeGroup, type Pair } from "@/lib/books";
import { useBooks } from "../books-context";
import { PairDrawer } from "../drawer";
import { Bone, PageIntro, StatusPill } from "../ui";

const NO_PAIRS: Pair[] = [];

const GROUPS: { id: AtHomeGroup; title: string; detail: string }[] = [
  { id: "photos", title: "Needs photos", detail: "In hand, not listed yet." },
  { id: "live", title: "Live at home", detail: "Listed, still in the house." },
  { id: "ship", title: "Sold — ship now", detail: "Sold, not dispatched or dropped off." },
];

export function AtHomeView() {
  const { data, loading, error, refresh } = useBooks();
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Pair | null>(null);

  const house = data?.books.atHome ?? NO_PAIRS;
  const counts = useMemo(() => {
    const next: Record<string, number> = {};
    for (const item of AT_HOME_FILTERS) next[item.id] = house.filter(item.match).length;
    return next;
  }, [house]);
  const photoAlerts = house.filter((pair) => pair.atHomeAlert === "photos").length;
  const shipAlerts = house.filter((pair) => pair.atHomeAlert === "ship").length;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rule = AT_HOME_FILTERS.find((item) => item.id === filter)?.match || AT_HOME_FILTERS[0].match;
    return house.filter(rule).filter((pair) => !needle || `${pair.sku} ${pair.item} ${pair.size} ${pair.status}`.toLowerCase().includes(needle));
  }, [filter, house, q]);

  if (error && !data) {
    return (
      <Wrap>
        <PageIntro title="At home" detail="The house list didn’t load." />
        <p className="text-sm text-muted">{error}</p>
        <button type="button" onClick={refresh} className="h-11 w-fit rounded-xl bg-ink px-4 text-sm text-bg">Try again</button>
      </Wrap>
    );
  }
  if (!data) {
    return (
      <Wrap>
        <Bone className="h-16 w-56" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <Bone key={index} className="h-20 rounded-[20px]" />)}
        </div>
        <Bone className="h-40 rounded-[22px]" />
      </Wrap>
    );
  }

  const grouped = filter === "all";

  return (
    <Wrap>
      <PageIntro
        title="At home"
        detail="Pairs in the house right now. Time in hand starts when a pair was delivered or collected, never when it was bought."
      />
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Summary label="At home" value={String(counts.all ?? 0)} detail={loading ? "Updating" : "Physically here"} />
        <Summary label="Needs photos" value={String(counts.photos ?? 0)} detail={photoAlerts ? `${photoAlerts} over 2 days` : "Not listed yet"} tone={photoAlerts ? "text-bad" : "text-ink"} />
        <Summary label="Live" value={String(counts.live ?? 0)} detail="Listed, still here" />
        <Summary label="Ship now" value={String(counts.ship ?? 0)} detail={shipAlerts ? `${shipAlerts} over 24h` : "Sold, not sent"} tone={shipAlerts ? "text-bad" : "text-ink"} />
      </section>
      <div className="flex flex-wrap gap-1.5">
        {AT_HOME_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium ${filter === item.id ? "bg-ink text-bg" : "border border-line bg-surface text-soft"}`}
          >
            {item.label}
            <span className={`num ${filter === item.id ? "text-bg/70" : "text-muted"}`}>{counts[item.id] ?? 0}</span>
          </button>
        ))}
      </div>
      <input
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="Search SKU, name, size"
        aria-label="Search pairs at home"
        className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-ink"
      />
      {grouped ? (
        GROUPS.map((group) => (
          <Group key={group.id} title={group.title} detail={group.detail} rows={rows.filter((pair) => pair.atHomeGroup === group.id)} onOpen={setOpen} />
        ))
      ) : (
        <Group title={AT_HOME_FILTERS.find((item) => item.id === filter)?.label || "At home"} detail="Matching pairs in the house." rows={rows} onOpen={setOpen} />
      )}
      <PairDrawer pair={open} onClose={() => setOpen(null)} />
    </Wrap>
  );
}

function Group({ title, detail, rows, onOpen }: { title: string; detail: string; rows: Pair[]; onOpen: (pair: Pair) => void }) {
  return (
    <section className="lift overflow-hidden rounded-[22px] border border-line bg-surface">
      <div className="px-4 py-3.5 md:px-5">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        <p className="mt-0.5 text-xs text-muted">{detail}</p>
      </div>
      <div className="border-t border-line">
        {rows.length ? rows.map((pair) => <HouseRow key={pair.sku} pair={pair} onOpen={() => onOpen(pair)} />) : (
          <p className="px-4 py-6 text-sm text-muted md:px-5">None in this group.</p>
        )}
      </div>
    </section>
  );
}

function HouseRow({ pair, onOpen }: { pair: Pair; onOpen: () => void }) {
  const alert = Boolean(pair.atHomeAlert);
  return (
    <div className={`flex items-stretch gap-2 border-b border-line px-4 py-3 last:border-0 md:px-5 ${alert ? "bg-bad-soft" : ""}`}>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-sm font-medium leading-snug">{pair.item}</span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              <span className="num">{pair.sku}</span>
              {pair.size ? <span>{pair.size}</span> : null}
              <StatusPill statusClass={pair.statusClass} status={pair.status} />
            </span>
          </span>
          <span className={`shrink-0 text-right text-xs font-medium ${alert ? "text-bad" : "text-soft"}`}>
            {daysInHandLabel(pair.daysInHand)}
          </span>
        </span>
        {pair.atHomeAlertLabel ? <span className="mt-2 block text-xs font-semibold text-bad">{pair.atHomeAlertLabel}</span> : null}
        {pair.atHomeGroup === "ship" && pair.daysSinceSale == null ? (
          <span className="mt-2 block text-xs text-muted">Sale date not recorded</span>
        ) : null}
      </button>
      {pair.atHomeGroup === "photos" ? (
        <Link href={`/upload?sku=${encodeURIComponent(pair.sku)}`} className="inline-flex h-10 shrink-0 items-center self-center rounded-lg bg-ink px-3 text-xs font-medium text-bg">
          Photos
        </Link>
      ) : null}
    </div>
  );
}

function Summary({ label, value, detail, tone = "text-ink" }: { label: string; value: string; detail: string; tone?: string }) {
  return (
    <article className="rounded-[20px] border border-line bg-surface px-4 py-3.5">
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className={`num mt-1.5 text-[26px] leading-none font-semibold tracking-tight ${tone}`}>{value}</div>
      <div className="mt-1.5 text-xs text-muted">{detail}</div>
    </article>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-3 px-4 py-5 md:px-8 md:py-8">{children}</div>;
}
