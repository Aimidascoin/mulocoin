import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { DynamicBondingCurveClient } from "@meteora-ag/dynamic-bonding-curve-sdk";
import { getServerConnection } from "@/services/solana/server";
import { MUVA } from "@/lib/muva";
import { CREATOR_WALLET } from "@/lib/constants";
import { verifyAdminSignature } from "@/lib/security/admin-auth";

export const runtime = "nodejs";

const BLOCKHASH_TTL_MS = 90_000;

type RecoverAction = "withdraw-leftover" | "withdraw-migration-fee";

const ACTION_LABELS: Record<RecoverAction, string> = {
  "withdraw-leftover": "withdraw leftover (MUVA)",
  "withdraw-migration-fee": "withdraw creator migration fee",
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    address?: string;
    nonce?: string;
    signature?: string;
    action?: RecoverAction;
  } | null;

  if (!body?.address || !body?.nonce || !body?.signature) {
    return NextResponse.json(
      { success: false, error: "Missing credentials." },
      { status: 400 }
    );
  }
  if (body.action !== "withdraw-leftover" && body.action !== "withdraw-migration-fee") {
    return NextResponse.json(
      { success: false, error: "action must be withdraw-leftover or withdraw-migration-fee." },
      { status: 400 }
    );
  }

  const auth = verifyAdminSignature(
    body as { address: string; nonce: string; signature: string }
  );
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }
  if (body.address !== CREATOR_WALLET) {
    return NextResponse.json(
      { success: false, error: "Only the creator wallet may prepare recovery transactions." },
      { status: 403 }
    );
  }

  const wallet = new PublicKey(body.address);

  try {
    const connection = getServerConnection();
    const client = DynamicBondingCurveClient.create(connection, "confirmed");
    const pool = new PublicKey(MUVA.pool);

    let transaction;
    if (body.action === "withdraw-leftover") {
      transaction = await client.migration.withdrawLeftover({ payer: wallet, pool });
    } else {
      transaction = await client.creator.creatorWithdrawMigrationFee({
        pool,
        sender: wallet,
      });
    }

    transaction.feePayer = wallet;
    const { blockhash, lastValidBlockHeight } =
      await connection.getLatestBlockhash("confirmed");
    transaction.recentBlockhash = blockhash;

    return NextResponse.json({
      success: true,
      data: {
        action: body.action,
        description: `Prepare to ${ACTION_LABELS[body.action]}`,
        txBase64: transaction
          .serialize({ requireAllSignatures: false })
          .toString("base64"),
        blockhash,
        lastValidBlockHeight,
        expiresAt: Date.now() + BLOCKHASH_TTL_MS,
        signer: body.address,
        pool: MUVA.pool,
        notes:
          body.action === "withdraw-leftover"
            ? [
                "Transfers the remaining MUVA base reserve from the DBC vault to the leftover receiver's MUVA account.",
                "Sign with the leftover receiver (creator) wallet, then submit to broadcast.",
              ]
            : [
                "Claims the creator's slice of the MUVA migration fee.",
                "Only valid if the migration fee was not already withdrawn.",
              ],
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Recovery transaction failed to build: ${message}` },
      { status: 500 }
    );
  }
}