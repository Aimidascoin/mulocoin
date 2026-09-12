import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/solana/balances", () => ({
  getSolBalance: vi.fn(),
  getMuloBalance: vi.fn(),
  getTokenBalance: vi.fn(),
}));

vi.mock("@/services/solana/connection", () => ({
  getConnection: vi.fn().mockReturnValue({
    getGenesisHash: vi.fn(),
  }),
}));

import { getSolBalance, getMuloBalance } from "@/services/solana/balances";
import { getConnection } from "@/services/solana/connection";
import {
  getPortfolioValue,
  getWalletSummary,
  verifyNetwork,
  type VerifiedPrices,
} from "@/lib/solana/balance-service";

const WALLET = "2u3LRs3fzgA75CfRpg3zSNmL5r5Ni4siu2gKpzqBpjet";

describe("balance-service", () => {
  beforeEach(() => {
    vi.mocked(getSolBalance).mockReset();
    vi.mocked(getMuloBalance).mockReset();
    vi.mocked(getConnection().getGenesisHash).mockReset();
  });

  describe("getPortfolioValue", () => {
    it("computes portfolio only when verified prices exist", async () => {
      vi.mocked(getSolBalance).mockResolvedValue(1.284);
      vi.mocked(getMuloBalance).mockResolvedValue(4250);
      const prices: VerifiedPrices = { solUsd: 150, muloUsd: 0.02 };
      const value = await getPortfolioValue(WALLET, prices);
      expect(value).toBeCloseTo(1.284 * 150 + 4250 * 0.02, 6);
    });

    it("returns null when no verified price is available", async () => {
      vi.mocked(getSolBalance).mockResolvedValue(1.284);
      vi.mocked(getMuloBalance).mockResolvedValue(4250);
      const prices: VerifiedPrices = { solUsd: null, muloUsd: null };
      expect(await getPortfolioValue(WALLET, prices)).toBeNull();
    });

    it("returns null gracefully when RPC fails", async () => {
      vi.mocked(getSolBalance).mockRejectedValue(new Error("RPC unreachable"));
      vi.mocked(getMuloBalance).mockResolvedValue(0);
      const prices: VerifiedPrices = { solUsd: 150, muloUsd: null };
      expect(await getPortfolioValue(WALLET, prices)).toBeNull();
    });
  });

  describe("verifyNetwork", () => {
    it("returns unknown when the genesis hash cannot be fetched", async () => {
      vi.mocked(getConnection().getGenesisHash).mockRejectedValue(new Error("timeout"));
      expect(await verifyNetwork()).toBe("unknown");
    });

    it("detects a wrong network from a non-mainnet genesis hash", async () => {
      vi.mocked(getConnection().getGenesisHash).mockResolvedValue(
        "Ethmb4vh1VL51GRWMFejZVdSNAaFRGhHqeeN5bqmEvCT"
      );
      expect(await verifyNetwork()).toBe("wrong-network");
    });
  });

  describe("getWalletSummary", () => {
    it("builds a summary with token balances and timestamp", async () => {
      vi.mocked(getSolBalance).mockResolvedValue(1.284);
      vi.mocked(getMuloBalance).mockResolvedValue(4250);
      vi.mocked(getConnection().getGenesisHash).mockResolvedValue(
        "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
      );
      const summary = await getWalletSummary(WALLET);
      expect(summary.address).toBe(WALLET);
      expect(summary.solBalance).toBe(1.284);
      expect(summary.muloBalance).toBe(4250);
      expect(summary.network).toBe("mainnet-beta");
      expect(summary.tokenBalances).toEqual([
        { mint: "native", symbol: "SOL", balance: 1.284 },
        { mint: "CrW8SUAiL7hvCTkKL4esWyTE5XiqANZZo5sW3GXQpump", symbol: "$MULO", balance: 4250 },
      ]);
      expect(summary.updatedAt).toBeGreaterThan(0);
    });

    it("reflects a missing MULO token account as zero, not an error", async () => {
      vi.mocked(getSolBalance).mockResolvedValue(1.284);
      vi.mocked(getMuloBalance).mockResolvedValue(0);
      vi.mocked(getConnection().getGenesisHash).mockResolvedValue(
        "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
      );
      const summary = await getWalletSummary(WALLET);
      expect(summary.muloBalance).toBe(0);
      expect(summary.tokenBalances.find((t) => t.symbol === "$MULO")?.balance).toBe(0);
    });
  });
});