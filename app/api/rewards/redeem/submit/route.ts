import { NextResponse } from "next/server";
import { Transaction } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  decodeTransferInstruction,
} from "@solana/spl-token";
import { CREATOR_WALLET, EXPLORER_BASE_URL } from "@/lib/constants";
import { verifyAdminSignature } from "@/lib/security/admin-auth";
import { getServerConnection } from "@/services/solana/server";
import { messageHashOf } from "@/lib/rewards/payout";
import { recordAudit } from "@/services/audit/audit-log";
import {
  del,
  getJson,
  incrBy,
  rewardKeys,
  rewardsConfigured,
  setJson,
  type RedemptionRecord,
} from "@/lib/rewards/store";

export const runtime = "nodejs";

const CONFIRM_POLL_MS = 500;
const CONFIRM_BUDGET_MS = 10_000;
const YEAR_SECONDS = 365 * 24 * 60 * 60;

/** The signed tx must be exactly the prepared payout — no substitutions. */
function verifyPayoutTx(tx: Transaction, record: RedemptionRecord): string | null {
  if (messageHashOf(tx) !== record.messageHash) {
    return "The signed transaction does not match the prepared payout.";
  }
  const ixs = tx.instructions;
  if (ixs.length < 1 || ixs.length > 2) {
    return "Unexpected instruction count in the payout transaction.";
  }
  const last = ixs[ixs.length - 1];
  if (!last.programId.equals(TOKEN_2022_PROGRAM_ID)) {
    return "Payout must use the Token-2022 program.";
  }
  if (ixs.length === 2 && !ixs[0].programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID)) {
    return "Unexpected first instruction in the payout transaction.";
  }
  let amount: bigint;
  let destination: string;
  let source: string;
  let owner: string;
  try {
    const decoded = decodeTransferInstruction(last);
    amount = decoded.data.amount;
    destination = decoded.keys.destination.pubkey.toBase58();
    source = decoded.keys.source.pubkey.toBase58();
    owner = decoded.keys.owner.pubkey.toBase58();
  } catch {
    return "Payout transfer instruction is malformed.";
  }
  if (amount !== BigInt(record.muloBaseUnits)) return "Payout amount mismatch.";
  if (destination !== record.destAta) return "Payout destination mismatch.";
  if (source !== record.sourceAta) return "Payout source mismatch.";
  if (owner !== CREATOR_WALLET) return "Payout authority must be the treasury wallet.";
  return null;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
    id?: string;
    signedTxBase64?: string;
  } | null;
  if (!body?.address || !body?.nonce || !body?.signature || !body?.id || typeof body?.signedTxBase64 !== "string") {
    return NextResponse.json({ success: false, error: "Missing credentials, redemption id or signed transaction." }, { status: 400 });
  }
  const auth = verifyAdminSignature(
    body as { address: string; nonce: string; signature: string }
  );
  if (!auth.ok) {
    await recordAudit({
      action: "rewards.redeem.submit",
      actor: body.address,
      status: "denied",
      detail: auth.reason,
      request,
    });
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }
  if (body.address !== CREATOR_WALLET) {
    return NextResponse.json({ success: false, error: "Only the creator wallet may pay redemptions." }, { status: 403 });
  }
  if (!rewardsConfigured()) {
    return NextResponse.json(
      { success: false, status: "not-configured", error: "Rewards ledger is not configured." },
      { status: 503 }
    );
  }

  let tx: Transaction;
  try {
    tx = Transaction.from(Buffer.from(body.signedTxBase64, "base64"));
  } catch {
    return NextResponse.json({ success: false, error: "The signed transaction could not be parsed." }, { status: 400 });
  }
  if (tx.feePayer?.toBase58() !== CREATOR_WALLET || body.address !== CREATOR_WALLET) {
    return NextResponse.json({ success: false, error: "The payout must be paid by the treasury wallet." }, { status: 400 });
  }
  const signed = tx.signatures.some(
    (s) => s.publicKey.toBase58() === CREATOR_WALLET && s.signature !== null
  );
  if (!signed) {
    return NextResponse.json({ success: false, error: "The treasury signature is missing." }, { status: 400 });
  }

  try {
    const record = await getJson<RedemptionRecord>(rewardKeys.redeem(body.id));
    if (!record) {
      return NextResponse.json({ success: false, error: "Redemption not found." }, { status: 404 });
    }
    if (record.status !== "pending") {
      return NextResponse.json(
        { success: false, error: `Redemption is already ${record.status}.` },
        { status: 409 }
      );
    }
    const mismatch = verifyPayoutTx(tx, record);
    if (mismatch) {
      return NextResponse.json({ success: false, error: mismatch }, { status: 400 });
    }

    const connection = getServerConnection();
    const signature = await connection.sendRawTransaction(Buffer.from(body.signedTxBase64, "base64"), {
      preflightCommitment: "confirmed",
      maxRetries: 2,
    });
    const confirmation = await waitForConfirmation(signature);
    const explorerUrl = `${EXPLORER_BASE_URL}/tx/${signature}`;

    if (confirmation.err) {
      return NextResponse.json(
        {
          success: false,
          error: `The payout failed on-chain: ${confirmation.err}. The redemption stays pending — retry with a fresh build.`,
          data: { signature, explorerUrl },
        },
        { status: 400 }
      );
    }

    record.status = "paid";
    record.paidSig = signature;
    await setJson(rewardKeys.redeem(record.id), record, YEAR_SECONDS);
    await del(rewardKeys.redeemOpen(record.wallet));
    await incrBy(rewardKeys.redeemedTotal(), Number(record.muloBaseUnits));

    await recordAudit({
      action: "rewards.redeem.submit",
      actor: body.address,
      status: "success",
      detail: `${record.id} → ${signature}`,
      request,
    });

    return NextResponse.json({
      success: true,
      data: { id: record.id, status: "paid", signature, explorerUrl, confirmed: confirmation.confirmed },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Broadcast failed: ${message.slice(0, 240)}` },
      { status: 400 }
    );
  }
}

async function waitForConfirmation(signature: string): Promise<{ confirmed: boolean; err: string | null }> {
  const connection = getServerConnection();
  const deadline = Date.now() + CONFIRM_BUDGET_MS;
  while (Date.now() < deadline) {
    try {
      const status = await connection.getSignatureStatus(signature, { searchTransactionHistory: false });
      const value = status?.value;
      if (value?.err) return { confirmed: true, err: JSON.stringify(value.err).slice(0, 200) };
      if (value?.confirmationStatus === "confirmed" || value?.confirmationStatus === "finalized") {
        return { confirmed: true, err: null };
      }
    } catch {
      // Keep polling until the budget runs out.
    }
    await new Promise((r) => setTimeout(r, CONFIRM_POLL_MS));
  }
  return { confirmed: false, err: null };
}
