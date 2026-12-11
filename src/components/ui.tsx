import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { StatusClass } from "@/lib/books";
import { formatPct } from "@/lib/format";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function roiTone(ratio: number | null | undefined): string {
  if (ratio == null || !Number.isFinite(ratio)) return "text-muted";
  if (ratio < 0) return "text-bad";
  if (ratio < 0.4) return "text-warn";
  if (ratio >= 0.8) return "text-accent";
  return "text-ink";
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-ink text-bg hover:opacity-90",
    secondary: "border border-line bg-surface text-ink hover:bg-surface-2",
    ghost: "text-soft hover:bg-surface-2",
    danger: "border border-line bg-surface text-bad hover:bg-bad-soft",
  }[variant];
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        styles,
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-ink";

function closedLabel(status?: string): string {
  const raw = status?.trim() || "";
  if (/refund/i.test(raw)) return "Refunded";
  if (/cancel/i.test(raw)) return "Cancelled";
  return raw || "Closed";
}

export function StatusPill({ statusClass, status }: { statusClass: StatusClass; status?: string }) {
  const map: Record<StatusClass, { label: string; className: string }> = {
    listed: { label: "Listed", className: "bg-listed-soft text-listed" },
    notListed: { label: "Not listed", className: "bg-warn-soft text-warn" },
    pending: { label: "Pending", className: "bg-pending-soft text-pending" },
    sold: { label: "Sold", className: "bg-accent-soft text-accent" },
    onHand: { label: "On hand", className: "bg-info-soft text-info" },
    other: { label: closedLabel(status), className: "bg-surface-2 text-soft" },
  };
  const item = map[statusClass];
  const raw = status?.trim();
  const title = raw && raw.toLowerCase() !== item.label.toLowerCase() ? raw : undefined;
  return (
    <span title={title} className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium", item.className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {item.label}
    </span>
  );
}

export function EstimateTag() {
  return <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">est</span>;
}

export function MarkedAmount({ value, mark }: { value: string; mark?: boolean }) {
  return (
    <span className="inline-flex items-baseline justify-end gap-1 whitespace-nowrap">
      {value}
      {mark ? <EstimateTag /> : null}
    </span>
  );
}

export function RoiPill({ ratio }: { ratio: number | null | undefined }) {
  const known = ratio != null && Number.isFinite(ratio);
  const good = known && ratio >= 0.8;
  const width = known ? Math.max(8, Math.min(100, ratio * 50)) : 0;
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-surface-2 md:inline-block" aria-hidden="true">
        <span className={cn("block h-full rounded-full", good ? "bg-accent" : known ? "bg-warn" : "bg-line")} style={{ width: `${width}%` }} />
      </span>
      <span className={cn("num rounded-full px-2 py-0.5 text-xs font-semibold", good ? "bg-accent-soft text-accent" : known ? "bg-warn-soft text-warn" : "text-muted")}>
        {formatPct(ratio)}
      </span>
    </span>
  );
}

export function DaysListed({ days, warn = true }: { days: number | null | undefined; warn?: boolean }) {
  if (days == null) return <span className="text-muted">—</span>;
  if (warn && days >= 14) {
    return <span className="num inline-flex rounded-full bg-bad-soft px-2 py-0.5 text-xs font-semibold text-bad">{days}d</span>;
  }
  return <span className="num">{days}</span>;
}

export function AttentionPill({ reason }: { reason?: string }) {
  return (
    <span title={reason} className="inline-flex items-center rounded-full bg-bad-soft px-2 py-0.5 text-[11px] font-medium text-bad">
      Needs attention
    </span>
  );
}

export function Bone({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

export function PageIntro({ title, detail }: { title: string; detail?: string }) {
  return (
    <header>
      <h1 className="text-[26px] font-semibold tracking-tight">{title}</h1>
      {detail ? <p className="mt-1 max-w-xl text-sm leading-6 text-muted">{detail}</p> : null}
    </header>
  );
}

export function ThemeToggle({ initial = "light" }: { initial?: "light" | "dark" }) {
  function toggle() {
    const root = document.documentElement;
    const dark = !root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    document.cookie = `ww_theme=${dark ? "dark" : "light"}; Path=/; Max-Age=31536000; SameSite=Lax`;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#0E0F12" : "#F3F1EC");
    root.dispatchEvent(new CustomEvent("ww-theme", { detail: dark ? "dark" : "light" }));
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={initial === "dark" ? "Switch to light" : "Switch to dark"}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-surface-2"
    >
      <span className="hidden dark:inline-flex"><Sun /></span>
      <span className="inline-flex dark:hidden"><Moon /></span>
    </button>
  );
}

function Sun() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3.5v2M12 18.5v2M4.8 4.8l1.4 1.4M17.8 17.8l1.4 1.4M3.5 12h2M18.5 12h2M4.8 19.2l1.4-1.4M17.8 6.2l1.4-1.4" strokeLinecap="round" />
    </svg>
  );
}

function Moon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <path d="M15 4.2A7.2 7.2 0 1 0 19.8 15 5.6 5.6 0 0 1 15 4.2Z" strokeLinejoin="round" />
    </svg>
  );
}
