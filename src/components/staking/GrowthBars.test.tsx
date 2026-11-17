import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GrowthBars } from "./GrowthBars";
import { GROWTH_HORIZONS, type GrowthPoint } from "@/lib/staking/growth";

function makePoints(overrides: Record<string, Partial<GrowthPoint>> = {}): GrowthPoint[] {
  return GROWTH_HORIZONS.map((h) => ({
    ...h,
    pct: 0,
    sol: 0,
    status: "real" as const,
    needDays: 0,
    ...(overrides[h.id] ?? {}),
  }));
}

describe("GrowthBars", () => {
  it("shows the measured percentage as a label alongside the exact SOL change", () => {
    const points = makePoints({ year: { pct: 7.29, sol: 0.006561 } });
    const html = renderToStaticMarkup(<GrowthBars points={points} />);

    expect(html).toMatch(/font-semibold tabular-nums[^>]*>\+7\.29%/);
    expect(html).toContain("text-foreground/50");
    expect(html).toContain("0.006561");
    expect(html).toContain("Real growth:");
    expect(html).not.toContain("Projected growth");
  });

  it("can label only the measured SOL change when asked", () => {
    const points = makePoints({ month: { pct: 0.582, sol: 0.0005235 }, year: { pct: 7.29, sol: 0.006561 } });
    const html = renderToStaticMarkup(<GrowthBars points={points} labelMode="sol" />);

    expect(html).toContain("0.0005235");
    expect(html).toContain("0.006561");
    expect(html).toContain("+7.29%");
  });

  it("renders a real decline in red below the baseline", () => {
    const points = makePoints({ day: { pct: -0.5, sol: -0.00045 } });
    const html = renderToStaticMarkup(<GrowthBars points={points} />);

    expect(html).toContain("from-rose-600");
    expect(html).not.toContain("from-emerald-600");
  });

  it("renders a real increase in green", () => {
    const html = renderToStaticMarkup(
      <GrowthBars points={makePoints({ day: { pct: 0.5, sol: 0.00045 } })} />
    );

    expect(html).toContain("from-emerald-600");
    expect(html).not.toContain("from-rose-600");
  });

  it("locks a horizon with no real history instead of drawing a projection", () => {
    const points = makePoints({
      day: { status: "pending", needDays: 1 },
      week: { status: "pending", needDays: 7 },
      month: { status: "pending", needDays: 31 },
      year: { status: "pending", needDays: 365 },
    });
    const html = renderToStaticMarkup(<GrowthBars points={points} />);

    expect(html).toContain("need 1d");
    expect(html).toContain("need 7d");
    expect(html).toContain("need 31d");
    expect(html).toContain("need 365d");
    expect(html).toContain("border-dashed");
    expect(html).not.toContain("from-emerald-600");
    expect(html).not.toContain("from-rose-600");
    expect(html).toContain("need 7 more days of snapshots");
  });

  it("renders nothing for an empty series", () => {
    expect(renderToStaticMarkup(<GrowthBars points={[]} />)).toBe("");
  });
});
