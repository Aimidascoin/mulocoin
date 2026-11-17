import { describe, expect, it } from "vitest";
import { Connection, PublicKey } from "@solana/web3.js";
import { getLiquidStakingAdapter } from "@/services/liquid-staking";

const live = process.env.RUN_LIVE_TESTS === "1";

// Well-known funded mainnet System account used as a simulated fee payer.
const FUNDED_PAYER = "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9";

async function simulateBase64(txBase64: string, payer: string): Promise<{ err: unknown; logs: string[] | null }> {
  const urls = [
    process.env.HELIUS_API_KEY
      ? `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(process.env.HELIUS_API_KEY)}`
      : null,
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim(),
  ].filter(Boolean) as string[];
  let lastErr: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "simulateTransaction",
          params: [txBase64, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" }],
        }),
      });
      const json = (await res.json()) as { result?: { value: { err: unknown; logs: string[] | null } }; error?: { message: string } };
      console.log("url:", url.split("?")[0], "json.error:", json.error?.message, "result.err:", JSON.stringify(json.result?.value?.err));
      if (json.result?.value) return json.result.value;
      if (json.error) throw new Error(json.error.message);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("simulation failed");
}

describe.skipIf(!live)("liquid staking deposit — mainnet simulation", () => {
  it("simulates a marinade deposit for a funded payer", async () => {
    const adapter = getLiquidStakingAdapter("marinade");
    const result = await adapter.prepareDeposit({
      network: "mainnet-beta",
      wallet: FUNDED_PAYER,
      amountLamports: 100_000_000, // 0.1 SOL
    });
    const sim = await simulateBase64(result.transaction, FUNDED_PAYER);
    console.log("deposit sim err:", JSON.stringify(sim.err));
    console.log("deposit sim logs tail:", (sim.logs ?? []).slice(-8));
    if (sim.err) {
      throw new Error(`Deposit simulation failed: ${JSON.stringify(sim.err)}\n${(sim.logs ?? []).join("\n")}`);
    }
    expect(sim.err).toBeNull();
  }, 120_000);

  it("simulates an invalid (zero) amount is rejected by prepareDeposit", async () => {
    const adapter = getLiquidStakingAdapter("marinade");
    await expect(
      adapter.prepareDeposit({ network: "mainnet-beta", wallet: FUNDED_PAYER, amountLamports: 0 })
    ).rejects.toThrow();
  }, 120_000);

  it("simulates a jito (JitoSOL) deposit for a funded payer", async () => {
    const adapter = getLiquidStakingAdapter("jito");
    const result = await adapter.prepareDeposit({
      network: "mainnet-beta",
      wallet: FUNDED_PAYER,
      amountLamports: 100_000_000, // 0.1 SOL
    });
    const sim = await simulateBase64(result.transaction, FUNDED_PAYER);
    console.log("jito deposit sim err:", JSON.stringify(sim.err));
    console.log("jito deposit sim logs tail:", (sim.logs ?? []).slice(-8));
    if (sim.err) {
      throw new Error(`Jito deposit simulation failed: ${JSON.stringify(sim.err)}\n${(sim.logs ?? []).join("\n")}`);
    }
    expect(sim.err).toBeNull();
  }, 120_000);
});
