import type { DataStatus, WalletState } from "@/types";

export interface WalletBalanceSnapshot {
  solBalance: number | null;
  /** SOL equivalent of the wallet's liquid-staked positions (mSOL + JitoSOL). */
  liquidStakedSol?: number | null;
  /** Native + liquid-staked SOL; null when a component could not be read. */
  totalSol?: number | null;
  marinadeStakedSol?: number | null;
  jitoStakedSol?: number | null;
  muloBalance: number | null;
  muvaBalance: number | null;
  network: WalletState["network"];
}

export interface WalletBalanceData extends WalletBalanceSnapshot {
  pk: string;
  updatedAt: number;
}

export type BalanceFetchResult =
  | { ok: true; snapshot: WalletBalanceSnapshot }
  | { ok: false };

export interface BalanceState {
  data: WalletBalanceData | null;
  status: DataStatus;
}

export const INITIAL_BALANCE_STATE: BalanceState = {
  data: null,
  status: "loading",
};

/** Balances always belong to one wallet; a different wallet's data is hidden. */
export function isCurrentWallet(state: BalanceState, pk: string | null): boolean {
  return Boolean(pk) && state.data?.pk === pk;
}

/**
 * The status shown while a request is in flight. A background refresh of a
 * wallet we already have readings for must stay "ready" — flipping to
 * "loading" is what made the dropdown show "Loading balance..." every 15s.
 */
export function statusDuringFetch(state: BalanceState, pk: string | null): DataStatus {
  return isCurrentWallet(state, pk) ? state.status : "loading";
}

/**
 * Apply one balance fetch result.
 *
 * - A successful reading always becomes the displayed data.
 * - A transient failure keeps the last good reading (stale-while-revalidate),
 *   so a failed background poll never makes the balances disappear.
 * - "error" is only used when we have never had a reading for this wallet.
 * - No USD values live here: they are derived from the live price feed, so a
 *   price tick never has to re-run a balance fetch.
 */
export function applyBalanceFetch(
  state: BalanceState,
  pk: string,
  result: BalanceFetchResult,
  now: number = Date.now()
): BalanceState {
  const hadDataForWallet = isCurrentWallet(state, pk);

  if (result.ok) {
    const hasBalances =
      result.snapshot.solBalance !== null || result.snapshot.muloBalance !== null;
    return {
      data: { pk, ...result.snapshot, updatedAt: now },
      status: hasBalances ? "ready" : "unavailable",
    };
  }

  if (hadDataForWallet) return state;
  return { data: null, status: "error" };
}
