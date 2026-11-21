import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GrowthChart } from "./GrowthChart";
import type { InceptionGrowth } from "@/lib/staking/inception-growth";

const NOW = 1_800_000_000_000;

const base: InceptionGrowth = {
  investedSol: 0.18,
  inceptionMs: NOW - 86_400_000,
  currentSol: 0.1802,
  growthSol: 0.0002,
  growthPct: 0.111111,
  measurable: true,
  points: [
    { t: NOW - 86_400_000, sol: 0.18, pct: 0 },
    { t: NOW, sol: 0.1802, pct: 0.111111 },
  ],
  windows: [],
};

describe("GrowthChart", () => {
  it("shows one growth percentage, the SOL amount, and a single SVG line", () => {
    const html = renderToStaticMarkup(<GrowthChart label="mSOL" growth={base} emptyLabel="No" />);
    expect(html).toContain("+0.111%");
    expect(html).toContain("+0.0002 SOL");
    expect(html).toContain("<svg");
    expect(html).toContain("<polyline");
    expect(html.match(/<svg/g)).toHaveLength(1);
  });

  it("uses green for growth and red for a decline", () => {
    const up = renderToStaticMarkup(<GrowthChart label="mSOL" growth={base} emptyLabel="No" />);
    expect(up).toContain("#34d399");
    expect(up).toContain("text-emerald-300");

    const down = renderToStaticMarkup(
      <GrowthChart
        label="JitoSOL"
        growth={{ ...base, growthPct: -0.2, growthSol: -0.0004 }}
        emptyLabel="No"
      />
    );
    expect(down).toContain("#fb7185");
    expect(down).toContain("text-rose-300");
    expect(down).toContain("-0.200%");
  });

  it("shows zero and no line when growth is not measurable", () => {
    const html = renderToStaticMarkup(
      <GrowthChart
        label="mSOL"
        growth={{ ...base, measurable: false, points: [], growthPct: 0, growthSol: 0 }}
        emptyLabel="No"
      />
    );
    expect(html).toContain("0.000%");
    expect(html).toContain("0 SOL");
    expect(html).not.toContain("<polyline");
    expect(html).toContain("Showing 0 until there is a real deposit");
  });

  it("shows only an empty state with no position", () => {
    const html = renderToStaticMarkup(
      <GrowthChart
        label="mSOL"
        growth={{ ...base, currentSol: 0 }}
        emptyLabel="No mSOL"
      />
    );
    expect(html).toContain("No mSOL");
    expect(html).not.toContain("<svg");
  });

  it("does not suggest depositing when the read is unavailable", () => {
    const html = renderToStaticMarkup(
      <GrowthChart
        label="Staked SOL"
        growth={{ ...base, currentSol: 0 }}
        emptyLabel="History unavailable — refresh to retry"
        emptySuffix=""
      />
    );
    expect(html).toContain("History unavailable — refresh to retry");
    expect(html).not.toContain("deposit to see your growth");
  });

  it("keeps the deposit hint for a genuine empty position", () => {
    const html = renderToStaticMarkup(
      <GrowthChart label="mSOL" growth={{ ...base, currentSol: 0 }} emptyLabel="No mSOL" />
    );
    expect(html).toContain("No mSOL — deposit to see your growth.");
  });

  it("never mentions APY or a projection", () => {
    const html = renderToStaticMarkup(<GrowthChart label="mSOL" growth={base} emptyLabel="No" />);
    expect(html.toLowerCase()).not.toContain("apy");
    expect(html.toLowerCase()).not.toContain("project");
  });
});
