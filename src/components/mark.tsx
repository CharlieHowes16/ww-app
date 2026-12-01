import Image from "next/image";

export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <Image
      src="/brand/custom-mark.png"
      alt=""
      width={128}
      height={128}
      className={`ww-mark ${className}`}
    />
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
