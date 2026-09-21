import { Connection, PublicKey } from "@solana/web3.js";
import { DynamicBondingCurveClient } from "@meteora-ag/dynamic-bonding-curve-sdk";

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const connection = new Connection(RPC, "confirmed");

const POOL = new PublicKey("8SWjBS3k9nqtHn5Gr3bEZj2TPaSN3FAvWquqwWA3CBcQ");

const client = DynamicBondingCurveClient.create(connection, "confirmed");

const pool = await client.state.getPool(POOL);

if (!pool) {
  console.log("POOL NOT FOUND");
  process.exit(0);
}

function fmt(v) {
  if (v === null || v === undefined) return String(v);
  if (typeof v === "object" && typeof v.toString === "function") {
    try { return v.toString(); } catch { return JSON.stringify(v); }
  }
  return v;
}

console.log("=== pool root keys ===");
console.log(Object.keys(pool).join(","));
for (const k of Object.keys(pool)) {
  const v = pool[k];
  if (typeof v === "object" && v !== null) {
    console.log(`root.${k} keys=${Object.keys(v).join(",")}`);
    for (const ik of Object.keys(v)) {
      const iv = v[ik];
      if (typeof iv === "object" && iv !== null) {
        console.log(`    ${ik} keys=${Object.keys(iv).join(",")}`);
        for (const jk of Object.keys(iv)) console.log(`        ${jk} = ${fmt(iv[jk])}`);
      } else {
        console.log(`    ${ik} = ${fmt(iv)}`);
      }
    }
  } else {
    console.log(`root.${k} = ${fmt(v)}`);
  }
}

console.log("\n=== migration threshold ===");
try {
  const t = await client.state.getPoolMigrationQuoteThreshold(POOL);
  console.log("threshold lamports:", t?.toString());
} catch (e) {
  console.log("threshold error:", e?.message);
}

process.exit(0);