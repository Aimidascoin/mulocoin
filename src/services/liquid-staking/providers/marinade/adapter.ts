import { Connection, PublicKey, LAMPORTS_PER_SOL, type TransactionInstruction } from "@solana/web3.js";
import BN from "bn.js";
import { Marinade, MarinadeConfig } from "@marinade.finance/marinade-ts-sdk";
import type { ProviderAdapter, LiquidStakingProviderInfo, LiquidDepositPrepareResult, LiquidExitPrepareResult } from "@/lib/liquid-staking/types";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import {
  buildPlatformFeeInstructions,
  computePlatformFee,
  feeLamportsToSol,
} from "@/lib/liquid-staking/platform-fee";
import { buildReferralMemoInstruction } from "@/lib/liquid-staking/referral";

const MARINADE_PROGRAM_ID = "MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD";
const MSOL_MINT = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
const MSOL_DECIMALS = 9;

// web3.js otherwise retries a 429 five times with exponential backoff (~7.5s)
// before giving up. Fail fast to the caller instead of hanging the request.
const CONNECTION_CONFIG = {
  commitment: "confirmed",
  disableRetryOnRateLimit: true,
} as const;

function connectionFor(network: "mainnet-beta" | "devnet"): Connection {
  if (network === "devnet") {
    return new Connection("https://api.devnet.solana.com", CONNECTION_CONFIG);
  }
  // mainnet: prefer Helius, then configured RPC, then public
  const heliusKey = process.env.HELIUS_API_KEY?.trim();
  if (heliusKey) {
    return new Connection(`https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey)}`, CONNECTION_CONFIG);
  }
  const url =
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() ||
    process.env.SOLANA_RPC_URL?.trim() ||
    "https://api.mainnet-beta.solana.com";
  return new Connection(url, CONNECTION_CONFIG);
}

export class MarinadeAdapter implements ProviderAdapter {
  id = "marinade" as const;

  private marinade(
    network: "mainnet-beta" | "devnet",
    publicKey?: PublicKey,
    referralCode?: PublicKey | null
  ) {
    const connection = connectionFor(network);
    const config = new MarinadeConfig({
      connection,
      publicKey,
      ...(referralCode ? { referralCode } : {}),
    });
    return new Marinade(config);
  }

  async getInfo(network: "mainnet-beta" | "devnet"): Promise<LiquidStakingProviderInfo> {
    return {
      id: "marinade",
      name: "Marinade Finance",
      tokenSymbol: "mSOL",
      tokenMint: MSOL_MINT,
      programId: MARINADE_PROGRAM_ID,
      network,
      status: "operational",
      rewardFeePct: 0,
      withdrawalFeePct: 0.2,
      instantUnstakeFeeRangePct: [0.03, 1.5],
      decimals: MSOL_DECIMALS,
      website: "https://marinade.finance",
      docs: "https://docs.marinade.finance",
    };
  }

  async getExchangeRate(network: "mainnet-beta" | "devnet") {
    const marinade = this.marinade(network);
    const state = await marinade.getMarinadeState();
    // mSolPrice is SOL per 1 mSOL (appreciates over time)
    const solPerMSol = Number(state.mSolPrice);
    const mSolPerSol = solPerMSol > 0 ? 1 / solPerMSol : 1;
    return { mSolPerSol, solPerMSol, lastUpdated: Date.now() };
  }

  async getMinimumDepositSol(_network: "mainnet-beta" | "devnet"): Promise<number> {
    // No hard on-chain minimum; effective minimum driven by ATA rent + tx fee.
    // Return a conservative floor that covers ATA rent (~0.00204 SOL) + fees.
    return 0.01;
  }

  async prepareDeposit(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    amountLamports: number;
    referrer?: string | null;
  }): Promise<LiquidDepositPrepareResult> {
    if (!Number.isFinite(params.amountLamports) || params.amountLamports <= 0) {
      throw new Error("Amount must be greater than zero.");
    }
    const walletPk = new PublicKey(params.wallet);
    const connection = connectionFor(params.network);
    const revenue = getLiquidStakingRevenueConfig();
    const referralCode = parseOptionalPubkey(revenue.marinadeReferralCode);
    const marinade = this.marinade(params.network, walletPk, referralCode);
    const { transaction } = await marinade.deposit(new BN(params.amountLamports));

    // The disclosed fee is a plain SOL transfer in the SAME transaction the
    // wallet signs. The wallet stakes the full amount; the fee is on top. A
    // verified referrer is a carve-out of that same fee, plus a public memo.
    const referrer = params.referrer ?? null;
    const feeSplit = computePlatformFee(params.amountLamports, revenue, referrer);
    const feeInstructions = buildPlatformFeeInstructions({
      payer: walletPk,
      split: feeSplit,
      treasuryAddress: revenue.treasuryAddress,
      buybackAddress: revenue.buybackAddress,
    });
    const extraInstructions: TransactionInstruction[] = [
      ...feeInstructions,
      ...(referrer && feeSplit.referrerLamports > 0
        ? [buildReferralMemoInstruction(referrer)]
        : []),
    ];
    if (extraInstructions.length > 0) {
      const withAdd = transaction as unknown as {
        add?: (...ix: TransactionInstruction[]) => unknown;
      };
      if (typeof withAdd.add !== "function") {
        throw new Error("Cannot add the disclosed platform fee to the Marinade transaction.");
      }
      withAdd.add(...extraInstructions);
    }

    // Ensure the transaction is signable: fee payer + recent blockhash.
    (transaction as { feePayer?: PublicKey }).feePayer = walletPk;
    if (!(transaction as { recentBlockhash?: string }).recentBlockhash) {
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      (transaction as { recentBlockhash?: string }).recentBlockhash = blockhash;
    }

    // Serialize the transaction to base64 for the client to sign.
    let serialized: string;
    if (typeof (transaction as { serialize?: (opts?: unknown) => Buffer }).serialize === "function") {
      const buf = (transaction as { serialize: (opts?: unknown) => Buffer }).serialize({
        requireAllSignatures: false,
        verifySignatures: false,
      });
      serialized = Buffer.from(buf).toString("base64");
    } else {
      throw new Error("Unsupported transaction type returned by Marinade SDK");
    }

    const { mSolPerSol } = await this.getExchangeRate(params.network);
    const estimatedTokenOutput = (params.amountLamports / LAMPORTS_PER_SOL) * mSolPerSol;

    return {
      provider: "marinade",
      transaction: serialized,
      signers: [],
      estimatedTokenOutput,
      exchangeRate: mSolPerSol,
      lastUpdated: Date.now(),
      platformFeeSol: feeLamportsToSol(feeSplit.totalLamports),
      buybackSol: feeLamportsToSol(feeSplit.buybackLamports),
      feeBps: feeSplit.enabled ? revenue.feeBps : 0,
      referralApplied: Boolean(referralCode),
      referrerAddress: feeSplit.referrerAddress,
      referrerSol: feeLamportsToSol(feeSplit.referrerLamports),
      referralFeeBps: feeSplit.enabled ? revenue.feeBps * revenue.referralShare : 0,
    };
  }

  async verifyDeposit(params: {
    network: "mainnet-beta" | "devnet";
    signature: string;
    wallet: string;
  }): Promise<{ verified: boolean; tokenBalance: number; exchangeRate: number }> {
    const connection = connectionFor(params.network);
    // Confirm the transaction
    // searchTransactionHistory matters for deposits verified after the tx has
    // dropped out of the recent-status cache — otherwise a settled deposit is
    // wrongly reported as "not confirmed".
    const status = await connection.getSignatureStatus(params.signature, {
      searchTransactionHistory: true,
    });
    const confirmed =
      status.value?.confirmationStatus === "confirmed" ||
      status.value?.confirmationStatus === "finalized";
    if (!confirmed || status.value?.err) {
      return { verified: false, tokenBalance: 0, exchangeRate: 0 };
    }

    const walletPk = new PublicKey(params.wallet);
    const ata = await findMSolAta(connection, walletPk);
    const balance = ata ? await getTokenBalance(connection, ata) : 0;
    const { solPerMSol, mSolPerSol } = await this.getExchangeRate(params.network).then((r) => ({
      solPerMSol: r.solPerMSol,
      mSolPerSol: r.mSolPerSol,
    }));
    void solPerMSol;
    return { verified: true, tokenBalance: balance, exchangeRate: mSolPerSol };
  }

  async getPosition(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
  }) {
    const connection = connectionFor(params.network);
    const walletPk = new PublicKey(params.wallet);
    const ata = await findMSolAta(connection, walletPk);
    const balance = ata ? await getTokenBalance(connection, ata) : 0;
    const { solPerMSol } = await this.getExchangeRate(params.network);
    const solEquivalent = balance * solPerMSol;
    return {
      wallet: params.wallet,
      provider: "marinade" as const,
      tokenMint: MSOL_MINT,
      tokenBalance: balance,
      tokenBalanceLamports: Math.round(balance * 10 ** MSOL_DECIMALS),
      solPerToken: solPerMSol,
      solEquivalent,
      usdEquivalent: null,
      initialDepositSol: null,
      stakingGainSol: null,
      lastUpdated: Date.now(),
    };
  }

  async prepareExit(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    tokenAmount: number;
    method: "instant" | "delayed";
  }): Promise<LiquidExitPrepareResult> {
    if (!Number.isFinite(params.tokenAmount) || params.tokenAmount <= 0) {
      throw new Error("Token amount must be greater than zero.");
    }
    const walletPk = new PublicKey(params.wallet);
    const connection = connectionFor(params.network);
    const marinade = this.marinade(params.network, walletPk);
    const amountLamports = Math.round(params.tokenAmount * 10 ** MSOL_DECIMALS);

    let tx: { serialize: (opts?: unknown) => Buffer };
    const extraSigners: string[] = [];
    let ticketKeypair: { secretKey: Uint8Array; publicKey: PublicKey } | null = null;

    if (params.method === "instant") {
      const res = await marinade.liquidUnstake(new (await import("bn.js")).default(amountLamports));
      tx = res.transaction as unknown as { serialize: (opts?: unknown) => Buffer };
    } else {
      const res = await marinade.orderUnstake(new (await import("bn.js")).default(amountLamports));
      tx = res.transaction as unknown as { serialize: (opts?: unknown) => Buffer };
      ticketKeypair = res.ticketAccountKeypair as { secretKey: Uint8Array; publicKey: PublicKey };
      if (ticketKeypair) extraSigners.push(ticketKeypair.publicKey.toBase58());
    }

    (tx as { feePayer?: PublicKey }).feePayer = walletPk;
    if (!(tx as { recentBlockhash?: string }).recentBlockhash) {
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      (tx as { recentBlockhash?: string }).recentBlockhash = blockhash;
    }

    // If there's a ticket keypair, partially sign with it now (its secret is
    // available) so the client only needs the user's wallet signature.
    if (ticketKeypair) {
      (tx as { partialSign?: (...s: unknown[]) => void }).partialSign?.(ticketKeypair as unknown);
    }

    const serialized = Buffer.from(
      (tx as { serialize: (opts?: unknown) => Buffer }).serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");

    const { solPerMSol } = await this.getExchangeRate(params.network);
    const estimatedSolOutput = params.tokenAmount * solPerMSol;

    return {
      provider: "marinade",
      method: params.method,
      transaction: serialized,
      signers: extraSigners,
      estimatedSolOutput,
      lastUpdated: Date.now(),
    };
  }

  async listDelayedTickets(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
  }): Promise<DelayedTicketDto[]> {
    const walletPk = new PublicKey(params.wallet);
    const marinade = this.marinade(params.network, walletPk);
    const tickets = await marinade.getDelayedUnstakeTickets(walletPk);
    return [...tickets.entries()]
      .map(([pubkey, ticket]) =>
        toDelayedTicketDto(
          pubkey.toBase58(),
          ticket as unknown as Parameters<typeof toDelayedTicketDto>[1]
        )
      )
      .sort((a, b) => (b.createdEpoch ?? 0) - (a.createdEpoch ?? 0));
  }

  async prepareExitClaim(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    ticket: string;
  }): Promise<LiquidExitPrepareResult> {
    const walletPk = new PublicKey(params.wallet);
    const ticketPk = new PublicKey(params.ticket);
    const connection = connectionFor(params.network);
    const marinade = this.marinade(params.network, walletPk);

    // Tickets are keyed by PublicKey object identity in the SDK map, so
    // match by base58 value — and only ever claim this wallet's tickets.
    const tickets = await marinade.getDelayedUnstakeTickets(walletPk);
    const ticketEntry = [...tickets.entries()].find(
      ([pubkey]) => pubkey.toBase58() === ticketPk.toBase58()
    );
    if (!ticketEntry) {
      throw new Error("Delayed unstake ticket not found for this wallet.");
    }
    const [, ticket] = ticketEntry;

    const res = await marinade.claim(ticketPk);
    const tx = res.transaction as unknown as {
      feePayer?: PublicKey;
      recentBlockhash?: string;
      serialize: (opts?: unknown) => Buffer;
    };
    tx.feePayer = walletPk;
    if (!tx.recentBlockhash) {
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
    }
    const serialized = Buffer.from(
      tx.serialize({ requireAllSignatures: false, verifySignatures: false })
    ).toString("base64");

    return {
      provider: "marinade",
      method: "delayed",
      transaction: serialized,
      signers: [],
      estimatedSolOutput: Number(ticket.lamportsAmount) / LAMPORTS_PER_SOL,
      lastUpdated: Date.now(),
    };
  }

  async getExitQuote(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    tokenAmount: number;
    method: "instant" | "delayed";
  }) {
    const { solPerMSol } = await this.getExchangeRate(params.network);
    const estimatedSolOutput = params.tokenAmount * solPerMSol;
    const feePct = params.method === "instant" ? 0.3 : 0.2;
    const feeSol = estimatedSolOutput * (feePct / 100);
    return {
      provider: "marinade" as const,
      method: params.method,
      inputTokenAmount: params.tokenAmount,
      estimatedSolOutput: estimatedSolOutput - feeSol,
      feePct,
      feeSol,
      slippagePct: params.method === "instant" ? 0.5 : 0,
      estimatedWaitEpochs: params.method === "instant" ? 0 : 2,
      lastUpdated: Date.now(),
    };
  }
}

// --- helpers ---

export interface DelayedTicketDto {
  ticket: string;
  amountSol: number;
  createdEpoch: number | null;
  due: boolean | null;
  dueDateIso: string | null;
}

/** Map an SDK TicketAccount (BN fields) to a plain serializable DTO. */
export function toDelayedTicketDto(
  pubkey: string,
  ticket: {
    lamportsAmount: { toNumber(): number };
    createdEpoch: { toNumber(): number };
    ticketDue?: boolean;
    ticketDueDate?: Date | string;
  }
): DelayedTicketDto {
  return {
    ticket: pubkey,
    amountSol: ticket.lamportsAmount.toNumber() / LAMPORTS_PER_SOL,
    createdEpoch: ticket.createdEpoch ? ticket.createdEpoch.toNumber() : null,
    due: ticket.ticketDue ?? null,
    dueDateIso:
      ticket.ticketDueDate instanceof Date
        ? ticket.ticketDueDate.toISOString()
        : typeof ticket.ticketDueDate === "string"
          ? ticket.ticketDueDate
          : null,
  };
}

/** Invalid optional referral config is ignored, never allowed to break a deposit. */
function parseOptionalPubkey(value: string | null): PublicKey | null {
  if (!value) return null;
  try {
    return new PublicKey(value);
  } catch {
    return null;
  }
}

async function findMSolAta(connection: Connection, wallet: PublicKey): Promise<PublicKey | null> {
  const { getAssociatedTokenAddress } = await import("@solana/spl-token");
  const mint = new PublicKey(MSOL_MINT);
  return getAssociatedTokenAddress(mint, wallet);
}

async function getTokenBalance(connection: Connection, ata: PublicKey): Promise<number> {
  try {
    const { getAccount } = await import("@solana/spl-token");
    const acc = await getAccount(connection, ata);
    return Number(acc.amount) / 10 ** MSOL_DECIMALS;
  } catch {
    return 0;
  }
}
