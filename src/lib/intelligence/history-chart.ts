/**
 * Sparkline geometry for validator score history (pure logic).
 *
 * Maps time-ordered score points into an SVG coordinate box: x is linear
 * in timestamp (evenly spaced by index when all timestamps coincide), y is
 * inverted so higher scores render higher. Degenerate inputs (0/1 points,
 * flat scores) return safe coordinates instead of NaNs — the UI decides
 * separately whether there are enough points to draw a line at all.
 */

export interface ScorePoint {
  timestamp: number;
  score: number;
}

export function sparklinePoints(
  points: ReadonlyArray<ScorePoint>,
  width = 100,
  height = 32,
  padding = 2
): Array<{ x: number; y: number }> {
  const valid = points
    .filter((p) => Number.isFinite(p.timestamp) && Number.isFinite(p.score))
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp);
  if (valid.length === 0) return [];

  const scores = valid.map((p) => p.score);
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const t0 = valid[0].timestamp;
  const t1 = valid[valid.length - 1].timestamp;
  const innerW = Math.max(0, width - padding * 2);
  const innerH = Math.max(0, height - padding * 2);

  return valid.map((p, i) => {
    const x =
      t1 > t0
        ? padding + ((p.timestamp - t0) / (t1 - t0)) * innerW
        : valid.length > 1
          ? padding + (i / (valid.length - 1)) * innerW
          : padding + innerW / 2;
    const y =
      max > min
        ? padding + (1 - (p.score - min) / (max - min)) * innerH
        : height / 2;
    return { x, y };
  });
}

export function sparklineDomain(
  points: ReadonlyArray<ScorePoint>
): { min: number; max: number; count: number } | null {
  const valid = points.filter(
    (p) => Number.isFinite(p.timestamp) && Number.isFinite(p.score)
  );
  if (valid.length === 0) return null;
  const scores = valid.map((p) => p.score);
  return { min: Math.min(...scores), max: Math.max(...scores), count: valid.length };
}
