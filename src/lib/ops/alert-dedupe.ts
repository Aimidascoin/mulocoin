/** Pure, injectable deduplicator for operational alerts. */

export function createAlertDeduplicator(
  windowMs: number = 15 * 60 * 1000,
  now: () => number = Date.now
): (key: string) => boolean {
  const seen = new Map<string, number>();
  return (key: string): boolean => {
    const current = now();
    for (const [existingKey, expiresAt] of seen) {
      if (expiresAt <= current) seen.delete(existingKey);
    }
    const expiresAt = seen.get(key);
    if (expiresAt !== undefined && expiresAt > current) return false;
    seen.set(key, current + windowMs);
    return true;
  };
}
