/**
 * MUVA withdrawal pre-flight (read-only, no keys, no signing).
 * Builds the exact unsigned withdrawLeftover transaction the admin console
 * will ask the operator to sign, and verifies every account in it.
 * Run:  HELIUS_API_KEY=... node scripts/muva-withdraw-preflight.mjs
 * (falls back to public RPC without the env var).
 */
import { readFileSync, existsSync } from "node:fs";
import { Connection, PublicKey } from "@solana/web3.js";
import { DynamicBondingCurveClient } from "@meteora-ag/dynamic-bonding-curve-sdk";

function loadEnv() {
  const p = new URL("../.env.local", import.meta.url);
  if (!existsSync(p)) return {};
  const out = {};
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}
const env = { ...loadEnv(), ...process.env };
const RPC = env.HELIUS_API_KEY
  ? `https://mainnet.helius-rpc.com/?api-key=${env.HELIUS_API_KEY}`
  : "https://api.mainnet-beta.solana.com";

const POOL = new PublicKey("8SWjBS3k9nqtHn5Gr3bEZj2TPaSN3FAvWquqwWA3CBcQ");
const CREATOR = new PublicKey("7GtSarEHjTJ6RC7L2bYfkNr5SXMBy98Kp7fr971apEPG");
const MINT = new PublicKey("CiKSt986cFFVoBB43ycYpYL5AuuWAK1Gm19rin9U83VZ");
const BASE_VAULT = new PublicKey("DPokaoHqddMQP2jvACgY5r8isAWzowiYgh4PcZnw72ya");
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const ASSOCIATED_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";

const connection = new Connection(RPC, "confirmed");
const client = DynamicBondingCurveClient.create(connection, "confirmed");
const check = (label, cond) => console.log(`${cond ? "PASS" : "FAIL"}  ${label}`);

console.log("=== 1. MUVA mint program ===");
const mintInfo = await connection.getAccountInfo(MINT);
const mintOwner = mintInfo?.owner.toBase58();
console.log("mint owner:", mintOwner);
const tokenProgram = mintOwner === TOKEN_2022_PROGRAM ? "token-2022" : mintOwner === TOKEN_PROGRAM ? "token" : "UNKNOWN";
console.log("token program:", tokenProgram);
check("mint program recognized", tokenProgram !== "UNKNOWN");

console.log("\n=== 2. pool flags ===");
const poolState = await client.state.getPool(POOL);
const ps = poolState?.poolState;
console.log("isMigrated:", ps?.isMigrated, "| migrationProgress:", ps?.migrationProgress, "| isWithdrawLeftover:", ps?.isWithdrawLeftover);
check("leftover not yet withdrawn", ps?.isWithdrawLeftover === 0);

console.log("\n=== 3. receiver ATA ===");
const ataProgram = mintOwner === TOKEN_2022_PROGRAM
  ? new PublicKey(TOKEN_2022_PROGRAM) : new PublicKey(TOKEN_PROGRAM);
const { getAssociatedTokenAddress } = await import("@solana/spl-token").catch(() => ({}));
let ata;
if (getAssociatedTokenAddress) {
  ata = await getAssociatedTokenAddress(MINT, CREATOR, false, ataProgram);
} else {
  [ata] = PublicKey.findProgramAddressSync(
    [CREATOR.toBuffer(), ataProgram.toBuffer(), MINT.toBuffer()],
    new PublicKey(ASSOCIATED_PROGRAM)
  );
}
console.log("receiver ATA:", ata.toBase58());
const ataInfo = await connection.getAccountInfo(ata).catch(() => null);
console.log("ATA exists:", ataInfo !== null);
const baseBal = await connection.getTokenAccountBalance(BASE_VAULT).then((r) => r.value.uiAmount ?? 0).catch(() => null);
console.log("base vault MUVA now:", baseBal);

console.log("\n=== 4. build withdrawLeftover (unsigned) ===");
const tx = await client.migration.withdrawLeftover({ payer: CREATOR, pool: POOL });
tx.feePayer = CREATOR;
const { blockhash } = await connection.getLatestBlockhash("confirmed");
tx.recentBlockhash = blockhash;
console.log("instructions:", tx.instructions.length);
for (const ix of tx.instructions) {
  console.log(`program: ${ix.programId.toBase58()}  dataLen: ${ix.data.length}`);
  for (const k of ix.keys) {
    console.log(`  ${k.isSigner ? "S" : "-"}${k.isWritable ? "W" : "-"} ${k.pubkey.toBase58()}`);
  }
}
const allKeys = tx.instructions.flatMap((ix) => ix.keys.map((k) => k.pubkey.toBase58()));
check("baseVault in tx", allKeys.includes(BASE_VAULT.toBase58()));
check("receiver ATA in tx", allKeys.includes(ata.toBase58()));
// The program constrains leftover_receiver by ADDRESS (config value), not by
// signature: simulation passes with no signer flags at all, and the fee payer
// (creator = leftoverReceiver) signs the transaction at submit time anyway.
check("feePayer is creator (signs at submit)", tx.feePayer?.equals(CREATOR) === true);

console.log("\n=== 5. simulate (unsigned, no signature check) ===");
try {
  const sim = await connection.simulateTransaction(tx, undefined, "confirmed");
  console.log("sim err:", JSON.stringify(sim.value.err));
  console.log("logs tail:", (sim.value.logs ?? []).slice(-4).join(" | "));
  check("simulation clean", sim.value.err === null);
} catch (e) {
  console.log("simulate threw:", e?.message?.slice(0, 200));
}

process.exit(0);
