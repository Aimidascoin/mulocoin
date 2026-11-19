import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GrowthRow } from "./GrowthRow";
import { GROWTH_HORIZONS, type GrowthPoint } from "@/lib/staking/growth";

function makePoints(): GrowthPoint[] {
  return GROWTH_HORIZONS.map((h) => ({
    ...h,
    pct: 0,
    sol: 0,
    status: "pending" as const,
    needDays: h.id === "day" ? 1 : h.id === "week" ? 7 : h.id === "month" ? 31 : 365,
  }));
}

const funded = {
  label: "Jito (JitoSOL)",
  note: "4% reward fee",
  apyPct: 7.29,
  balanceSol: 0.09,
  investedSol: 0.09,
  sinceDays: 10,
  realGainSol: 0.0002,
  basisLooksStale: false,
  exitFeePct: 0.1,
  exitFeeSol: 0.00009,
  points: makePoints(),
  emptyLabel: "No Jito position yet",
};

describe("GrowthRow", () => {
  it("shows the live balance and measured bars, not a yearly forecast", () => {
    const html = renderToStaticMarkup(<GrowthRow {...funded} />);

    expect(html).toContain("Live balance 0.09 SOL");
    expect(html).toContain("measured changes only");
    expect(html).toContain("7.29% APY");
    expect(html).not.toContain("/ year");
    expect(html).toContain("role=\"img\"");
  });

  it("shows the saved deposit and the real gain since then", () => {
    const html = renderToStaticMarkup(<GrowthRow {...funded} />);

    expect(html).toContain("Invested 0.09 SOL 10.0 days ago");
    expect(html).toContain("+0.0002 SOL since deposit");
  });

  it("flags a deposit basis that does not match the live balance", () => {
    const html = renderToStaticMarkup(
      <GrowthRow
        {...funded}
        investedSol={0.18}
        realGainSol={-0.09}
        basisLooksStale={true}
      />
    );

    expect(html).toContain("Saved deposit amount doesn");
    expect(html).toContain("-0.09 SOL since deposit");
  });

  it("states when the measured gain already covers the exit fee", () => {
    const html = renderToStaticMarkup(<GrowthRow {...funded} />);

    expect(html).toContain("Exit fee 0.10% = 0.00009 SOL");
    expect(html).toContain("covered by real gain");
  });

  it("reports the real shortfall instead of forecasting days to break even", () => {
    const html = renderToStaticMarkup(
      <GrowthRow {...funded} realGainSol={0.00001} />
    );

    expect(html).toContain("not covered yet (short 0.00008 SOL)");
    expect(html).not.toContain("covered after");
  });

  it("says so when no deposit is found on-chain or locally instead of inventing one", () => {
    const html = renderToStaticMarkup(
      <GrowthRow {...funded} investedSol={null} realGainSol={null} sinceDays={null} />
    );

    expect(html).toContain("No deposit found on-chain or in this browser");
    expect(html).toContain("no measured gain to compare");
  });

  it("shows the real on-chain deposit with its date, amounts and signature", () => {
    const html = renderToStaticMarkup(
      <GrowthRow
        {...funded}
        investedSol={null}
        realGainSol={null}
        sinceDays={null}
        deposits={[
          {
            provider: "marinade",
            signature: "rYQ4BBvbx5KMo7NeRkmQko53mmdMLmpwCbXd6hGZ5d84zXogour8WmnWuJQMC9imAMQgULYTtTdu7XG2fxrznLA",
            slot: 471059926,
            blockTimeMs: Date.UTC(2026, 10, 18, 19, 58, 47),
            depositedSol: 0.09,
            tokensReceived: 0.063429815,
            mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
          },
        ]}
      />
    );

    expect(html).toContain("On-chain deposits");
    expect(html).toContain("0.09 SOL");
    expect(html).toContain("0.06343");
    expect(html).toContain("tx rYQ4BBvb");
    expect(html).toContain("explorer.solana.com");
    expect(html).toContain("Deposit verified on-chain");
  });

  it("renders an empty state for a zero position", () => {
    const html = renderToStaticMarkup(
      <GrowthRow {...funded} balanceSol={0} investedSol={null} realGainSol={null} sinceDays={null} />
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
        realGainSol={0}
        exitFeePct={0}
        exitFeeSol={null}
      />
    );

    expect(html).toContain("No protocol exit fee");
  });
});
