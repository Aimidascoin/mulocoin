import { describe, expect, it } from "vitest";
import {
  applyBalanceFetch,
  INITIAL_BALANCE_STATE,
  isCurrentWallet,
  statusDuringFetch,
  type WalletBalanceSnapshot,
} from "./balance-state";

const PK = "7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG";
const OTHER_WALLET = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";

const mainnetReading: WalletBalanceSnapshot = {
  solBalance: 0.451727255,
  muloBalance: 4587720.877661,
  muvaBalance: 74139728.848345,
  network: "mainnet-beta",
};

describe("wallet balance state", () => {
  it("is loading before the first reading", () => {
    expect(INITIAL_BALANCE_STATE.status).toBe("loading");
    expect(statusDuringFetch(INITIAL_BALANCE_STATE, PK)).toBe("loading");
  });

  it("becomes ready after a successful mainnet reading", () => {
    const next = applyBalanceFetch(
      INITIAL_BALANCE_STATE,
      PK,
      { ok: true, snapshot: mainnetReading },
      1000
    );

    expect(next.status).toBe("ready");
    expect(next.data).toMatchObject({
      pk: PK,
      solBalance: 0.451727255,
      muloBalance: 4587720.877661,
      network: "mainnet-beta",
      updatedAt: 1000,
    });
  });

  it("does not flash loading during a background refresh", () => {
    const state = applyBalanceFetch(
      INITIAL_BALANCE_STATE,
      PK,
      { ok: true, snapshot: mainnetReading },
      1000
    );

    // A refresh is in flight — the status must stay ready, not flip to loading.
    expect(statusDuringFetch(state, PK)).toBe("ready");
  });

  it("keeps the last good balances when a refresh fails", () => {
    const state = applyBalanceFetch(
      INITIAL_BALANCE_STATE,
      PK,
      { ok: true, snapshot: mainnetReading },
      1000
    );
    const after = applyBalanceFetch(state, PK, { ok: false }, 2000);

    // The exact same state is preserved: balances AND lastUpdated stay put.
    expect(after).toBe(state);
    expect(after.data?.solBalance).toBe(0.451727255);
    expect(after.data?.updatedAt).toBe(1000);
    expect(statusDuringFetch(after, PK)).toBe("ready");
  });

  it("shows loading then error for a different wallet with no data", () => {
    const state = applyBalanceFetch(
      INITIAL_BALANCE_STATE,
      PK,
      { ok: true, snapshot: mainnetReading },
      1000
    );

    expect(isCurrentWallet(state, OTHER_WALLET)).toBe(false);
    expect(statusDuringFetch(state, OTHER_WALLET)).toBe("loading");

    const after = applyBalanceFetch(state, OTHER_WALLET, { ok: false }, 2000);
    expect(after.status).toBe("error");
    expect(after.data).toBeNull();
  });

  it("reports unavailable when a wallet genuinely has no balances", () => {
    const empty: WalletBalanceSnapshot = {
      solBalance: null,
      muloBalance: null,
      muvaBalance: null,
      network: "mainnet-beta",
    };
    const state = applyBalanceFetch(
      INITIAL_BALANCE_STATE,
      PK,
      { ok: true, snapshot: empty },
      1000
    );

    expect(state.status).toBe("unavailable");
    expect(state.data?.network).toBe("mainnet-beta");
  });

  it("preserves a real wrong-network reading", () => {
    const wrong: WalletBalanceSnapshot = {
      solBalance: 1,
      muloBalance: 0,
      muvaBalance: 0,
      network: "wrong-network",
    };
    const state = applyBalanceFetch(
      INITIAL_BALANCE_STATE,
      PK,
      { ok: true, snapshot: wrong },
      1000
    );

    expect(state.data?.network).toBe("wrong-network");
    expect(statusDuringFetch(state, PK)).toBe("ready");
  });
});
