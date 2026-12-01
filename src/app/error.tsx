"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <div className="max-w-md text-center">
        <h1 className="text-lg font-semibold">Something broke on this page</h1>
        <p className="mt-2 text-sm text-muted">The books are untouched. Try the page again.</p>
        <button type="button" onClick={reset} className="mt-4 h-10 rounded-lg bg-ink px-4 text-sm text-bg">Try again</button>
      </div>
    </main>
  );
}
