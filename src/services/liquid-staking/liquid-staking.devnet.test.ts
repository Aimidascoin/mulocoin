import { describe, expect, it } from "vitest";
import { Keypair } from "@solana/web3.js";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";

const live = process.env.RUN_DEVNET_TESTS === "1";

describe.skipIf(!live)("liquid staking (devnet)", () => {
  it("prepares a marinade deposit transaction", async () => {
    const wallet = Keypair.generate();
    const adapter = getLiquidStakingAdapter("marinade");
    const result = await adapter.prepareDeposit({
      network: "devnet",
      wallet: wallet.publicKey.toBase58(),
      amountLamports: 100_000_000, // 0.1 SOL
    });
    console.log("prepareDeposit result:", {
      provider: result.provider,
      txLen: result.transaction.length,
      estimatedTokenOutput: result.estimatedTokenOutput,
      exchangeRate: result.exchangeRate,
    });
    expect(result.provider).toBe("marinade");
    expect(result.transaction.length).toBeGreaterThan(100);
    expect(result.estimatedTokenOutput).toBeGreaterThan(0);
    expect(result.exchangeRate).toBeGreaterThan(0);
  }, 60_000);

  it("fetches provider info + exchange rate", async () => {
    const adapter = getLiquidStakingAdapter("marinade");
    const info = await adapter.getInfo("devnet");
    const rate = await adapter.getExchangeRate("devnet");
    console.log("info:", info.name, info.tokenSymbol, info.tokenMint);
    console.log("rate:", rate);
    expect(info.tokenMint).toBe("mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So");
    expect(info.programId).toBe("MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD");
    expect(rate.solPerMSol).toBeGreaterThan(1);
  }, 60_000);

  it("gets position (zero balance) for a fresh wallet", async () => {
    const wallet = Keypair.generate();
    const adapter = getLiquidStakingAdapter("marinade");
    const pos = await adapter.getPosition({ network: "devnet", wallet: wallet.publicKey.toBase58() });
    console.log("position:", pos.tokenBalance, pos.solEquivalent);
    expect(pos.tokenBalance).toBe(0);
  }, 60_000);

  it("exit quote", async () => {
    const wallet = Keypair.generate();
    const adapter = getLiquidStakingAdapter("marinade");
    const q = await adapter.getExitQuote({ network: "devnet", wallet: wallet.publicKey.toBase58(), tokenAmount: 0.1, method: "instant" });
    console.log("exit quote:", q);
    expect(q.estimatedSolOutput).toBeGreaterThan(0);
  }, 60_000);
});
