import { Connection, PublicKey, LAMPORTS_PER_SOL, Transaction } from "@solana/web3.js";
import * as splStakePool from "@solana/spl-stake-pool";
import { getAssociatedTokenAddress } from "@solana/spl-token";
import type {
  ProviderAdapter,
  LiquidStakingProviderInfo,
  LiquidDepositPrepareResult,
  LiquidExitPrepareResult,
} from "@/lib/liquid-staking/types";
import { getLiquidStakingRevenueConfig } from "@/lib/liquid-staking/revenue-config";
import {
  buildPlatformFeeInstructions,
  computePlatformFee,
  feeLamportsToSol,
} from "@/lib/liquid-staking/platform-fee";
import { buildReferralMemoInstruction } from "@/lib/liquid-staking/referral";

const JITO_PROGRAM_ID = "SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy";
const JITO_STAKE_POOL = "Jito4APyf642JPZPx3hGc6WWJ8zPKtRbRs4P815Awbb";
const JITO_MINT = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";
const JITO_DECIMALS = 9;

// Jito devnet uses different addresses (outdated pool, v0.6.4)
const JITO_DEVNET_POOL = "JitoY5pcAxWX6iyP2QdFwTznGb8A99PRCUCVVxB46WZ";
const JITO_DEVNET_MINT = "J1tos8mqbhdGcF3pgj4PCKyVjzWSURcpLZU7pPGHxSYi";

// web3.js otherwise retries a 429 five times with exponential backoff (~7.5s)
// before giving up. Fail fast to the caller instead of hanging the request.
const CONNECTION_CONFIG = {
  commitment: "confirmed",
  disableRetryOnRateLimit: true,
} as const;

function poolAddress(network: "mainnet-beta" | "devnet"): PublicKey {
  return new PublicKey(network === "devnet" ? JITO_DEVNET_POOL : JITO_STAKE_POOL);
}

function mintAddress(network: "mainnet-beta" | "devnet"): string {
  return network === "devnet" ? JITO_DEVNET_MINT : JITO_MINT;
}

function connectionFor(network: "mainnet-beta" | "devnet"): Connection {
  if (network === "devnet") {
    return new Connection("https://api.devnet.solana.com", CONNECTION_CONFIG);
  }
  const heliusKey = process.env.HELIUS_API_KEY?.trim();
  if (heliusKey) {
    return new Connection(`https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey)}`, CONNECTION_CONFIG);
  }
  const url = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
  return new Connection(url, CONNECTION_CONFIG);
}

function serializeTx(tx: Transaction): string {
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
}

/**
 * SPL stake-pool referrals are paid in pool tokens to a token account. We use
 * the configured wallet's JitoSOL ATA (it must already exist on-chain); an
 * invalid or missing config is ignored rather than breaking the deposit.
 */
async function jitoReferralTokenAccount(
  wallet: string | null,
  network: "mainnet-beta" | "devnet"
): Promise<PublicKey | null> {
  if (!wallet) return null;
  try {
    return await getAssociatedTokenAddress(
      new PublicKey(mintAddress(network)),
      new PublicKey(wallet)
    );
  } catch {
    return null;
  }
}

export class JitoAdapter implements ProviderAdapter {
  id = "jito";

  async getInfo(network: "mainnet-beta" | "devnet"): Promise<LiquidStakingProviderInfo> {
    return {
      id: "jito",
      name: "Jito",
      tokenSymbol: "JitoSOL",
      tokenMint: mintAddress(network),
      programId: JITO_PROGRAM_ID,
      network,
      status: "operational",
      rewardFeePct: 4,
      withdrawalFeePct: 0.1,
      instantUnstakeFeeRangePct: [0.03, 0.3],
      decimals: JITO_DECIMALS,
      website: "https://www.jito.network",
      docs: "https://www.jito.network/docs/jitosol/",
    };
  }

  async getExchangeRate(network: "mainnet-beta" | "devnet") {
    const connection = connectionFor(network);
    const pool = poolAddress(network);
    const stakePool = await splStakePool.getStakePoolAccount(connection, pool);
    const data = stakePool.account.data;
    // totalLamports / poolTokenSupply = SOL per JitoSOL
    const totalLamports = Number(data.totalLamports.toString());
    const poolTokenSupply = Number(data.poolTokenSupply.toString());
    const solPerJitoSol = poolTokenSupply > 0 ? totalLamports / poolTokenSupply : 1;
    const jitoSolPerSol = solPerJitoSol > 0 ? 1 / solPerJitoSol : 1;
    return { mSolPerSol: jitoSolPerSol, solPerMSol: solPerJitoSol, lastUpdated: Date.now() };
  }

  async getMinimumDepositSol(_network: "mainnet-beta" | "devnet"): Promise<number> {
    // No hard on-chain minimum for JitoSOL; conservative floor covering fees/rent.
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
    const connection = connectionFor(params.network);
    const walletPk = new PublicKey(params.wallet);
    const pool = poolAddress(params.network);
    const revenue = getLiquidStakingRevenueConfig();
    const referralTokenAccount = await jitoReferralTokenAccount(
      revenue.jitoReferralAccount,
      params.network
    );
    const { instructions, signers } = await splStakePool.depositSol(
      connection,
      pool,
      walletPk,
      params.amountLamports,
      undefined, // destination = wallet's own JitoSOL ATA
      referralTokenAccount ?? undefined
    );

    // The disclosed fee is appended to the SAME transaction. The user stakes
    // the full amount and signs one transaction; the fee is added on top. A
    // verified referrer is a carve-out of that same fee, plus a public memo.
    const referrer = params.referrer ?? null;
    const feeSplit = computePlatformFee(params.amountLamports, revenue, referrer);
    const feeInstructions = buildPlatformFeeInstructions({
      payer: walletPk,
      split: feeSplit,
      treasuryAddress: revenue.treasuryAddress,
      buybackAddress: revenue.buybackAddress,
    });
    const referralMemo = referrer && feeSplit.referrerLamports > 0
      ? [buildReferralMemoInstruction(referrer)]
      : [];

    const tx = new Transaction();
    tx.add(...instructions, ...feeInstructions, ...referralMemo);
    tx.feePayer = walletPk;
    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash;
    // The SPL stake pool deposit needs the ephemeral funding account to sign,
    // which the SDK returns as a local Keypair we can partial-sign here.
    for (const signer of signers ?? []) {
      tx.partialSign(signer);
    }

    const serialized = serializeTx(tx);
    const rate = await this.getExchangeRate(params.network);
    const estimatedTokenOutput = (params.amountLamports / LAMPORTS_PER_SOL) * rate.mSolPerSol;

    return {
      provider: "jito",
      transaction: serialized,
      signers: [], // fee payer (wallet) signs; pool-internal accounts are pre-signed
      estimatedTokenOutput,
      exchangeRate: rate.mSolPerSol,
      lastUpdated: Date.now(),
      platformFeeSol: feeLamportsToSol(feeSplit.totalLamports),
      buybackSol: feeLamportsToSol(feeSplit.buybackLamports),
      feeBps: feeSplit.enabled ? revenue.feeBps : 0,
      referralApplied: Boolean(referralTokenAccount),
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
    // searchTransactionHistory keeps older, already-settled deposits verifiable
    // once the signature is no longer in the recent-status cache.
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
    const mint = new PublicKey(mintAddress(params.network));
    const { getAssociatedTokenAddress, getAccount } = await import("@solana/spl-token");
    const ata = await getAssociatedTokenAddress(mint, walletPk);
    let balance = 0;
    try {
      const acc = await getAccount(connection, ata);
      balance = Number(acc.amount) / 10 ** JITO_DECIMALS;
    } catch {
      balance = 0;
    }
    const rate = await this.getExchangeRate(params.network);
    return { verified: true, tokenBalance: balance, exchangeRate: rate.mSolPerSol };
  }

  async getPosition(params: { network: "mainnet-beta" | "devnet"; wallet: string }) {
    const connection = connectionFor(params.network);
    const walletPk = new PublicKey(params.wallet);
    const mint = new PublicKey(mintAddress(params.network));
    const { getAssociatedTokenAddress, getAccount } = await import("@solana/spl-token");
    const ata = await getAssociatedTokenAddress(mint, walletPk);
    let balance = 0;
    try {
      const acc = await getAccount(connection, ata);
      balance = Number(acc.amount) / 10 ** JITO_DECIMALS;
    } catch {
      balance = 0;
    }
    const rate = await this.getExchangeRate(params.network);
    const solEquivalent = balance * rate.solPerMSol;
    return {
      wallet: params.wallet,
      provider: "jito" as const,
      tokenMint: mintAddress(params.network),
      tokenBalance: balance,
      tokenBalanceLamports: Math.round(balance * 10 ** JITO_DECIMALS),
      solPerToken: rate.solPerMSol,
      solEquivalent,
      usdEquivalent: null,
      initialDepositSol: null,
      stakingGainSol: null,
      lastUpdated: Date.now(),
    };
  }

  async getExitQuote(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    tokenAmount: number;
    method: "instant" | "delayed";
  }) {
    const rate = await this.getExchangeRate(params.network);
    const estimatedSolOutput = params.tokenAmount * rate.solPerMSol;
    const feePct = params.method === "instant" ? 0.3 : 0.1;
    const feeSol = estimatedSolOutput * (feePct / 100);
    return {
      provider: "jito" as const,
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

  async prepareExit(params: {
    network: "mainnet-beta" | "devnet";
    wallet: string;
    tokenAmount: number;
    method: "instant" | "delayed";
  }): Promise<LiquidExitPrepareResult> {
    if (!Number.isFinite(params.tokenAmount) || params.tokenAmount <= 0) {
      throw new Error("Token amount must be greater than zero.");
    }
    const connection = connectionFor(params.network);
    const walletPk = new PublicKey(params.wallet);
    const pool = poolAddress(params.network);

    const tx = new Transaction();
    if (params.method === "instant") {
      const { instructions, signers } = await splStakePool.withdrawSol(
        connection,
        pool,
        walletPk,
        walletPk, // solReceiver = same wallet
        params.tokenAmount,
        undefined // solWithdrawAuthority
      );
      tx.add(...instructions);
      for (const signer of signers ?? []) {
        tx.partialSign(signer);
      }
    } else {
      const { instructions, signers } = await splStakePool.withdrawStake(
        connection,
        pool,
        walletPk,
        params.tokenAmount,
        false, // useReserve
        undefined, // voteAccountAddress
        undefined, // stakeReceiver
        undefined, // poolTokenAccount
        undefined // validatorComparator
      );
      tx.add(...instructions);
      for (const signer of signers ?? []) {
        tx.partialSign(signer);
      }
    }

    tx.feePayer = walletPk;
    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    tx.recentBlockhash = blockhash;

    const serialized = serializeTx(tx);
    const rate = await this.getExchangeRate(params.network);
    const estimatedSolOutput = params.tokenAmount * rate.solPerMSol;

    return {
      provider: "jito" as const,
      method: params.method,
      transaction: serialized,
      signers: [], // pool-internal transfer authorities are pre-signed
      estimatedSolOutput,
      lastUpdated: Date.now(),
    };
  }
}
