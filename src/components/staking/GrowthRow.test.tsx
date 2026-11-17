import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GrowthRow } from "./GrowthRow";
import { projectGrowth } from "@/lib/staking/growth";

const funded = {
  label: "Jito (JitoSOL)",
  note: "4% reward fee",
  apyPct: 7.29,
  balanceSol: 0.09,
  investedSol: 0.09,
  sinceDays: 10,
  exitFeePct: 0.1,
  exitFeeSol: 0.00009,
  breakEven: 5,
  points: projectGrowth({ netApyPct: 7.29, balanceSol: 0.09 }),
  emptyLabel: "No Jito position yet",
};

describe("GrowthRow", () => {
  it("charts the actual position in SOL, not a per-1-SOL hypothetical", () => {
    const html = renderToStaticMarkup(<GrowthRow {...funded} />);

    expect(html).toContain("Position 0.09 SOL");
    expect(html).toContain("0.006561"); // one-year profit on 0.09 SOL
    expect(html).toContain("+0.006561 SOL / year");
    expect(html).toContain("role=\"img\"");
  });

  it("shows the saved deposit and the gain since then", () => {
    const html = renderToStaticMarkup(<GrowthRow {...funded} />);

    expect(html).toContain("Invested 0.09 SOL 10.0 days ago");
    expect(html).toContain("since deposit");
  });

  it("states when yield has already covered the exit fee", () => {
    const html = renderToStaticMarkup(<GrowthRow {...funded} />);

    expect(html).toContain("Exit fee 0.10% = 0.00009 SOL");
    expect(html).toContain("already covered by yield");
  });

  it("counts down to break-even for a fresh deposit", () => {
    const html = renderToStaticMarkup(<GrowthRow {...funded} sinceDays={1} />);

    expect(html).toContain("covered after 5.0 days");
    expect(html).not.toContain("already covered by yield");
  });

  it("says so when there is no local cost basis instead of inventing one", () => {
    const html = renderToStaticMarkup(
      <GrowthRow {...funded} investedSol={null} sinceDays={null} />
    );

    expect(html).toContain("No local deposit record");
    expect(html).not.toContain("Invested 0.09 SOL");
  });

  it("renders an empty state for a zero position", () => {
    const html = renderToStaticMarkup(
      <GrowthRow
        {...funded}
        balanceSol={0}
        investedSol={null}
        sinceDays={null}
        points={projectGrowth({ netApyPct: 7.29, balanceSol: 0 })}
      />
    );

    expect(html).toContain("No Jito position yet");
    expect(html).toContain("Deposit to chart your own growth.");
    expect(html).not.toContain("role=\"img\"");
  });

  it("explains that native staking has no protocol exit fee", () => {
    const html = renderToStaticMarkup(
      <GrowthRow
        {...funded}
        label="Native"
        note="commission 5%"
        balanceSol={2}
        investedSol={2}
        exitFeePct={0}
        exitFeeSol={null}
        breakEven={null}
        points={projectGrowth({ netApyPct: 6.65, balanceSol: 2 })}
      />
    );

    expect(html).toContain("No protocol exit fee");
  });
});
