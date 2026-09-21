export function cdnCacheHeaders(
  sMaxAge: number,
  opts: { maxAge?: number; stale?: number } = {}
): Record<string, string> {
  const maxAge = opts.maxAge ?? sMaxAge;
  const stale = opts.stale ?? sMaxAge * 4;
  return {
    "Cache-Control": `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${stale}`,
  };
}