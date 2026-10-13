import { assertServerOnly } from "@/lib/server-safe";
import { createHash } from "node:crypto";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getAssociatedTokenAddress,
} from "@solana/spl-token";
import { getServerConnection } from "@/services/solana/server";
import { MULOCOIN } from "@/lib/mulocoin";

assertServerOnly();

export interface RedemptionPayout {
  transaction: Transaction;
  sourceAta: string;
  destAta: string;
  destCreated: boolean;
  sourceBalanceBaseUnits: bigint;
  messageHash: string;
}

/**
 * Builds the UNSIGNED treasury payout for a redemption: MULO (Token-2022)
 * from the treasury's best-funded token account to the user's associated
 * token account, creating the ATA first when the user has none. The
 * fee payer and transfer authority is the treasury wallet, so only the
 * operator can sign — the server never holds keys.
 */
export async function buildRedemptionPayout(input: {
  treasury: PublicKey;
  user: PublicKey;
  muloBaseUnits: bigint;
}): Promise<RedemptionPayout> {
  if (input.muloBaseUnits <= BigInt(0)) {
    throw new Error("Redemption amount must be positive.");
  }
  const connection = getServerConnection();
  const mint = new PublicKey(MULOCOIN.mint);

  const { value } = await connection.getTokenAccountsByOwner(input.treasury, {
    mint,
    programId: TOKEN_2022_PROGRAM_ID,
  });
  let source: { address: PublicKey; balance: bigint } | null = null;
  for (const entry of value) {
    const bal = await connection.getTokenAccountBalance(entry.pubkey).catch(() => null);
    const balance = BigInt(bal?.value?.amount ?? "0");
    if (!source || balance > source.balance) {
      source = { address: entry.pubkey, balance };
    }
  }
  if (!source || source.balance < input.muloBaseUnits) {
    throw new Error("Treasury MULO balance does not cover this redemption.");
  }

  const destAta = await getAssociatedTokenAddress(
    mint,
    input.user,
    false,
    TOKEN_2022_PROGRAM_ID
  );
  const destInfo = await connection.getAccountInfo(destAta).catch(() => null);

  const transaction = new Transaction();
  if (!destInfo) {
    transaction.add(
      createAssociatedTokenAccountInstruction(
        input.treasury,
        destAta,
        input.user,
        mint,
        TOKEN_2022_PROGRAM_ID
      )
    );
  }
  transaction.add(
    createTransferInstruction(
      source.address,
      destAta,
      input.treasury,
      input.muloBaseUnits,
      [],
      TOKEN_2022_PROGRAM_ID
    )
  );
  transaction.feePayer = input.treasury;
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  transaction.recentBlockhash = blockhash;

  const messageHash = createHash("sha256")
    .update(transaction.compileMessage().serialize())
    .digest("hex");

  return {
    transaction,
    sourceAta: source.address.toBase58(),
    destAta: destAta.toBase58(),
    destCreated: !destInfo,
    sourceBalanceBaseUnits: source.balance,
    messageHash,
  };
}

export function messageHashOf(transaction: Transaction): string {
  return createHash("sha256")
    .update(transaction.compileMessage().serialize())
    .digest("hex");
}
