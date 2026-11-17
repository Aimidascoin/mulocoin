/**
 * Live delegation-readiness test.
 *
 * Skipped by default. Run explicitly:
 *
 *   PowerShell: $env:RUN_LIVE_TESTS="1"; npx vitest run src/services/validator-intelligence/delegation.integration.test.ts
 *   bash:       RUN_LIVE_TESTS=1 npx vitest run src/services/validator-intelligence/delegation.integration.test.ts
 *
 * It builds the exact stake-account creation + delegation transaction the
 * staking console builds, then *simulates* it against mainnet. Simulation is
 * read-only: nothing is signed by a real wallet and nothing is broadcast.
 *
 * This proves the transaction is structurally valid and executable. An actual
 * delegation still requires the user's own funded wallet to sign and send.
 */

import { beforeAll, describe, expect, it } from "vitest";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  StakeProgram,
  SystemProgram,
  Transaction,
  type Connection,
} from "@solana/web3.js";
import { getServerConnection, getServerRpcUrls } from "@/services/solana/server";
import { buildDelegationTransaction } from "@/lib/staking/delegation";

const live = process.env.RUN_LIVE_TESTS === "1";

interface LargestAccount {
  address: string;
  lamports: number;
}

interface SimulationResult {
  err: unknown;
  logs: string[] | null;
  unitsConsumed?: number;
}

async function jsonRpc<T>(
  url: string,
  method: string,
  params: unknown[] = [],
  timeoutMs = 20_000
): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  const json = (await res.json()) as { result?: T; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message ?? "RPC error");
  if (json.result === undefined) throw new Error("RPC returned no result");
  return json.result;
}

/**
 * Well-known, long-lived mainnet accounts owned by the System Program with a
 * large balance. Used only as a simulated fee payer: the transaction is never
 * signed by this account's keys (signature verification is disabled for the
 * simulation) and is never broadcast.
 */
const KNOWN_FUNDED_SYSTEM_ACCOUNTS = [
  "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9",
  "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  "GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE",
  "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS",
];

/**
 * Find a funded, system-owned account to use as the simulated fee payer.
 * `getLargestAccounts` is not implemented (or is extremely slow) on several
 * public RPCs, so a small verified list is used first and RPC discovery only
 * runs as a fallback.
 */
async function findFundedPayer(connection: Connection): Promise<PublicKey> {
  const knownInfos = await connection.getMultipleAccountsInfo(
    KNOWN_FUNDED_SYSTEM_ACCOUNTS.map((a) => new PublicKey(a))
  );
  for (let i = 0; i < knownInfos.length; i++) {
    const info = knownInfos[i];
    if (info && info.owner.equals(SystemProgram.programId) && info.lamports > 0) {
      return new PublicKey(KNOWN_FUNDED_SYSTEM_ACCOUNTS[i]);
    }
  }

  const candidates: string[] = [];
  for (const url of getServerRpcUrls()) {
    try {
      const result = await jsonRpc<{ value?: LargestAccount[] }>(
        url,
        "getLargestAccounts",
        [{}],
        10_000
      );
      for (const entry of result.value ?? []) {
        if (entry.lamports > LAMPORTS_PER_SOL) candidates.push(entry.address);
      }
    } catch {
      // Try the next endpoint.
    }
    if (candidates.length >= 5) break;
  }

  const unique = [...new Set(candidates)].slice(0, 30);
  if (unique.length === 0) {
    throw new Error("No funded account available for the simulation payer.");
  }

  const infos = await connection.getMultipleAccountsInfo(
    unique.map((a) => new PublicKey(a))
  );
  for (let i = 0; i < infos.length; i++) {
    const info = infos[i];
    if (info && info.owner.equals(SystemProgram.programId) && info.lamports > 0) {
      return new PublicKey(unique[i]);
    }
  }
  throw new Error("No funded system-owned account found for simulation.");
}

/**
 * Simulate a legacy transaction with signature verification disabled. The
 * legacy `Connection.simulateTransaction` overload only accepts config for
 * versioned transactions, so the raw RPC method is used here.
 */
async function simulate(tx: Transaction): Promise<SimulationResult> {
  const encoded = tx
    .serialize({ requireAllSignatures: false, verifySignatures: false })
    .toString("base64");
  const config = {
    encoding: "base64",
    sigVerify: false,
    replaceRecentBlockhash: true,
    commitment: "confirmed",
  };

  let lastError: unknown = null;
  for (const url of getServerRpcUrls()) {
    try {
      const result = await jsonRpc<{ value: SimulationResult }>(
        url,
        "simulateTransaction",
        [encoded, config],
        45_000
      );
      return result.value;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError ?? new Error("All RPC endpoints failed the simulation.");
}

function formatSimulation(result: SimulationResult): string {
  return `${JSON.stringify(result.err)}\n${(result.logs ?? []).join("\n")}`;
}

describe.skipIf(!live)("live delegation readiness (simulation only)", () => {
  let connection: Connection;
  let payer: PublicKey;

  beforeAll(async () => {
    connection = getServerConnection();
    payer = await findFundedPayer(connection);
  }, 180_000);

  it(
    "builds a valid createAccount + delegate transaction for a real validator",
    async () => {
      const { fetchLiveValidators } = await import("./data-source");
      const liveData = await fetchLiveValidators();
      const target = liveData.validators.find(
        (v) => !v.delinquent && v.epochVoteAccount && v.activatedStakeLamports > 0
      );
      expect(target).toBeTruthy();

      const amountLamports = Math.round(1 * LAMPORTS_PER_SOL);
      const rentExempt = await connection.getMinimumBalanceForRentExemption(
        StakeProgram.space
      );
      expect(rentExempt).toBeGreaterThan(0);

      // The exact builder the staking console ships.
      const { transaction: tx, stakeAccount } = buildDelegationTransaction({
        fromPubkey: payer,
        votePubkey: new PublicKey(target!.votePubkey),
        amountLamports,
        rentExemptLamports: rentExempt,
      });

      // Program and account wiring the wallet will be asked to approve.
      expect(tx.instructions).toHaveLength(3);
      expect(tx.instructions[0].programId.equals(SystemProgram.programId)).toBe(true);
      expect(tx.instructions[1].programId.equals(StakeProgram.programId)).toBe(true);
      expect(tx.instructions[2].programId.equals(StakeProgram.programId)).toBe(true);
      expect(
        tx.instructions[2].keys.some((k) =>
          k.pubkey.equals(new PublicKey(target!.votePubkey))
        )
      ).toBe(true);

      tx.feePayer = payer;
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      tx.partialSign(stakeAccount);

      const sim = await simulate(tx);
      if (sim.err) throw new Error(`Simulation failed: ${formatSimulation(sim)}`);
      expect(sim.err).toBeNull();
      expect((sim.logs ?? []).join("\n")).toMatch(/success/i);
    },
    240_000
  );

  it(
    "fails simulation when the vote account does not exist",
    async () => {
      const amountLamports = Math.round(1 * LAMPORTS_PER_SOL);
      const rentExempt = await connection.getMinimumBalanceForRentExemption(
        StakeProgram.space
      );
      const { transaction: tx, stakeAccount } = buildDelegationTransaction({
        fromPubkey: payer,
        votePubkey: Keypair.generate().publicKey,
        amountLamports,
        rentExemptLamports: rentExempt,
      });

      tx.feePayer = payer;
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      tx.partialSign(stakeAccount);

      const sim = await simulate(tx);
      expect(sim.err).not.toBeNull();
    },
    240_000
  );
});
