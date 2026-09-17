import { Connection, PublicKey } from "@solana/web3.js";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { DynamicBondingCurveClient } = require("@meteora-ag/dynamic-bonding-curve-sdk");

const RPC = process.env.MUVA_RPC || "https://api.mainnet-beta.solana.com";
const POOL = new PublicKey("8SWjBS3k9nqtHn5Gr3bEZj2TPaSN3FAvWquqwWA3CBcQ");

const connection = new Connection(RPC, "confirmed");
const client = DynamicBondingCurveClient.create(connection, "confirmed");

(async () => {
  try {
    const poolData = await client.state.getPool(POOL);
    console.log("=== MUVA DBC pool on-chain (mainnet) ===");
    console.log(JSON.stringify(poolData, (k, v) => (typeof v === "bigint" ? v.toString() + "n" : v), 2));
  } catch (e) {
    console.log("client.fetchPool threw:", e.message);
  }
})().catch((e) => { console.error(e); process.exit(1); });
