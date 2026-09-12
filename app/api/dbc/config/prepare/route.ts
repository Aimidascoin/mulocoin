import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { buildMuloDbcTemplate, SOL_MINT } from "@/lib/dbc/template";
import { buildPartnerConfigTransaction } from "@/lib/dbc/sdk-adapter";
import { validateTemplate } from "@/lib/dbc/economics";
import { DBC_PROGRAM_ID } from "@/lib/dbc/types";
import { CREATOR_WALLET } from "@/lib/constants";

export const runtime = "nodejs";

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

function sanitizeTemplate(template: ReturnType<typeof buildMuloDbcTemplate>) {
  return {
    name: template.name,
    description: template.description,
    quoteMint: template.quoteMint,
    tokenType: template.tokenType,
    decimals: template.decimals,
    migrationTarget: template.migrationTarget,
    migrationQuoteThresholdSol: template.migrationQuoteThresholdSol,
    fee: template.fee,
    collectFeeMode: template.collectFeeMode,
    creatorTradingFeePercentage: template.creatorTradingFeePercentage,
    poolCreationFeeSol: template.poolCreationFeeSol,
    migrationFeePercentage: template.migrationFeePercentage,
    creatorMigrationFeePercentage: template.creatorMigrationFeePercentage,
    liquidity: template.liquidity,
    enableFirstSwapWithMinFee: template.enableFirstSwapWithMinFee,
  };
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    wallet?: string;
    totalTokenSupply?: number;
    percentageSupplyOnMigration?: number;
    migrationQuoteThresholdSol?: number;
    decimals?: number;
    leftover?: number;
    activationType?: number;
    feeClaimer?: string;
    leftoverReceiver?: string;
  } | null;

  if (!body) {
    return NextResponse.json(
      { success: false, error: "Invalid request body." },
      { status: 400 }
    );
  }

  if (!body.wallet || !isValidPubkey(body.wallet)) {
    return NextResponse.json(
      { success: false, error: "A valid payer wallet address is required." },
      { status: 400 }
    );
  }

  const template = buildMuloDbcTemplate();
  const validationError = validateTemplate(template);
  if (validationError) {
    return NextResponse.json(
      { success: false, error: `Invalid launch template: ${validationError}` },
      { status: 500 }
    );
  }

  const decimals =
    typeof body.decimals === "number" ? body.decimals : template.decimals;
  if (!(decimals >= 6 && decimals <= 9)) {
    return NextResponse.json(
      { success: false, error: "decimals must be 6..9." },
      { status: 400 }
    );
  }

  const totalTokenSupply =
    typeof body.totalTokenSupply === "number"
      ? body.totalTokenSupply
      : 1_000_000_000;
  if (!(totalTokenSupply > 0 && totalTokenSupply <= 1e12)) {
    return NextResponse.json(
      { success: false, error: "totalTokenSupply must be between 1 and 1,000,000,000,000." },
      { status: 400 }
    );
  }

  const percentageSupplyOnMigration =
    typeof body.percentageSupplyOnMigration === "number"
      ? body.percentageSupplyOnMigration
      : 10;
  if (!(percentageSupplyOnMigration > 0 && percentageSupplyOnMigration <= 100)) {
    return NextResponse.json(
      { success: false, error: "percentageSupplyOnMigration must be 1..100." },
      { status: 400 }
    );
  }

  const migrationQuoteThresholdSol =
    typeof body.migrationQuoteThresholdSol === "number"
      ? body.migrationQuoteThresholdSol
      : template.migrationQuoteThresholdSol;
  if (!(migrationQuoteThresholdSol > 0 && migrationQuoteThresholdSol <= 10_000)) {
    return NextResponse.json(
      { success: false, error: "migrationQuoteThresholdSol must be between 0 and 10,000 SOL." },
      { status: 400 }
    );
  }

  const activationType = body.activationType ?? 1;
  if (activationType !== 0 && activationType !== 1) {
    return NextResponse.json(
      { success: false, error: "activationType must be 0 (slot) or 1 (timestamp)." },
      { status: 400 }
    );
  }

  const feeClaimer = body.feeClaimer || CREATOR_WALLET;
  const leftoverReceiver = body.leftoverReceiver || CREATOR_WALLET;
  if (!isValidPubkey(feeClaimer) || !isValidPubkey(leftoverReceiver)) {
    return NextResponse.json(
      { success: false, error: "feeClaimer and leftoverReceiver must be valid addresses." },
      { status: 400 }
    );
  }

  try {
    const { transaction, configKeypair, configAddress } =
      await buildPartnerConfigTransaction(
      template,
      {
        totalTokenSupply,
        percentageSupplyOnMigration,
        migrationQuoteThresholdSol,
        decimals,
        leftover: typeof body.leftover === "number" ? body.leftover : 0,
        activationType: activationType as 0 | 1,
      },
      {
        feeClaimer: new PublicKey(feeClaimer),
        leftoverReceiver: new PublicKey(leftoverReceiver),
        quoteMint: new PublicKey(SOL_MINT),
        payer: new PublicKey(body.wallet),
      }
    );

    // The config keypair is the config authority. Only the launchpad signs it;
    // the payer wallet approves the remaining (fee-payer) signature client-side.
    transaction.partialSign(configKeypair);
    const serializedTxBase64 = transaction
      .serialize({ requireAllSignatures: false })
      .toString("base64");

    return NextResponse.json({
      success: true,
      data: {
        serializedTxBase64,
        configAddress: configAddress.toBase58(),
        programId: DBC_PROGRAM_ID,
        quoteMint: SOL_MINT,
        feeClaimer,
        leftoverReceiver,
        payer: body.wallet,
        template: sanitizeTemplate(template),
        launch: {
          totalTokenSupply,
          percentageSupplyOnMigration,
          migrationQuoteThresholdSol,
          decimals,
          activationType,
        },
        expiryHint:
          "The prepared transaction must be signed and submitted promptly — the blockhash expires after ~2 minutes.",
      },
    });
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    console.log(`[dbc/prepare] ERROR :: ${message}`);
    return NextResponse.json(
      { success: false, error: `DBC launch preparation failed: ${message}` },
      { status: 500 }
    );
  }
}