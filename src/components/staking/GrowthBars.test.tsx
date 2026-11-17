import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GrowthBars } from "./GrowthBars";
import { projectGrowth } from "@/lib/staking/growth";

describe("GrowthBars", () => {
  it("shows the percentage growth as a label alongside the exact SOL profit by default", () => {
    const points = projectGrowth({ netApyPct: 7.29, balanceSol: 0.09 });
    const html = renderToStaticMarkup(<GrowthBars points={points} />);

    // The percentage is a visible label on the rising bar, not just in the tooltip.
    expect(html).toMatch(/font-semibold tabular-nums[^>]*>\+7\.29%</);
    // The exact SOL profit is still shown underneath it.
    expect(html).toContain("text-foreground/50");
    expect(html).toContain("0.006561"); // year on 0.09 SOL
  });

  it("can label only the actual SOL profit when asked", () => {
    const points = projectGrowth({ netApyPct: 7.29, balanceSol: 0.09 });
    const html = renderToStaticMarkup(<GrowthBars points={points} labelMode="sol" />);

    expect(html).toContain("0.00054675"); // month on 0.09 SOL
    expect(html).toContain("0.006561"); // year on 0.09 SOL
    // The percentage still rides along in the tooltip.
    expect(html).toContain("+7.29%");
  });

  it("renders a negative projection in red below the baseline", () => {
    const html = renderToStaticMarkup(
      <GrowthBars points={projectGrowth({ netApyPct: -7.29, balanceSol: 1 })} />
    );

    expect(html).toContain("from-rose-600");
    expect(html).not.toContain("from-emerald-600");
  });

  it("renders green for a positive projection", () => {
    const html = renderToStaticMarkup(
      <GrowthBars points={projectGrowth({ netApyPct: 7.29, balanceSol: 1 })} />
    );

    expect(html).toContain("from-emerald-600");
    expect(html).not.toContain("from-rose-600");
  });

  it("renders nothing for an empty series", () => {
    expect(renderToStaticMarkup(<GrowthBars points={[]} />)).toBe("");
  });
});
