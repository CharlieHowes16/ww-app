/** Short id baked in at build time. The phone compares it with /api/version. */
export function appBuild(): string {
  const value = (process.env.NEXT_PUBLIC_WW_BUILD || "local").trim();
  return value.slice(0, 12) || "local";
}
