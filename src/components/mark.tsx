export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#14151A" />
      <g
        fill="none"
        stroke="#F4F1EA"
        strokeWidth="1.75"
        strokeLinecap="butt"
        strokeLinejoin="miter"
        strokeMiterlimit={2}
      >
        <polyline points="4.4,9.3 6.8,23.3 9.3,13.8 11.7,23.3 14.1,9.3" />
        <polyline points="17.9,9.3 20.3,23.3 22.8,13.8 25.2,23.3 27.6,9.3" />
      </g>
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <Mark className="h-8 w-8 shrink-0" />
      <div className="brand-word min-w-0">
        <div className="text-[13px] font-semibold leading-none tracking-[0.18em] text-ink">WEARWHILE</div>
        <div className="mt-1 text-[11px] leading-none text-muted">Books</div>
      </div>
    </div>
  );
}
