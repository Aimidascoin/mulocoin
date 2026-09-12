import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { BN } from "bn.js";
import {
  DynamicBondingCurveClient,
  deriveDbcPoolAddress,
  deriveDbcTokenVaultAddress,
} from "@meteora-ag/dynamic-bonding-curve-sdk";
import { getServerConnection } from "@/services/solana/server";
import { DBC_PROGRAM_ID } from "@/lib/dbc/types";
import { SOL_MINT } from "@/lib/dbc/template";
import {
  buildTokenMetadataUri,
  getPublicBaseUrl,
  solToLamportsNumber,
  validateBuyAmountSol,
  validateLaunchIdentity,
} from "@/lib/dbc/metadata";

export const runtime = "nodejs";

function isValidPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Build (but do not send) the `createPoolWithFirstBuy` transaction.
 *
 * The Meteora DBC program creates the mint account, Metaplex metadata, both
 * vaults and the pool in a single `initializeVirtualPoolWithSplToken`
 * instruction, and CPI-mints the full configured supply into the base vault.
 * The mint keypair is therefore only a SIGNER here (it authorises the initial
 * mint) — it never holds supply. The signed result needs BOTH the wallet
 * (payer + poolCreator + first buyer) and the mint keypair signatures.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    configAddress?: string;
    wallet?: string;
    mintAddress?: string;
    tokenName?: string;
    tokenSymbol?: string;
    description?: string;
    image?: string;
    buyAmountSol?: number;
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
  if (!body.configAddress || !isValidPubkey(body.configAddress)) {
    return NextResponse.json(
      { success: false, error: "A valid config address is required." },
      { status: 400 }
    );
  }
  if (!body.mintAddress || !isValidPubkey(body.mintAddress)) {
    return NextResponse.json(
      { success: false, error: "A valid mint address is required." },
      { status: 400 }
    );
  }

  const identityError = validateLaunchIdentity({
    tokenName: body.tokenName,
    tokenSymbol: body.tokenSymbol,
  });
  if (identityError) {
    return NextResponse.json(
      { success: false, error: identityError },
      { status: 400 }
    );
  }

  const buyAmountSol = validateBuyAmountSol(body.buyAmountSol ?? 0.1);
  if (buyAmountSol === null) {
    return NextResponse.json(
      { success: false, error: "buyAmountSol must be between 0.000000001 and 5 SOL." },
      { status: 400 }
    );
  }

  const wallet = new PublicKey(body.wallet);
  const configAddress = new PublicKey(body.configAddress);
  const baseMint = new PublicKey(body.mintAddress);

  try {
    const connection = getServerConnection();
    const client = DynamicBondingCurveClient.create(connection, "confirmed");

    const configState = await client.state.getPoolConfig(configAddress);
    if (!configState) {
      return NextResponse.json(
        {
          success: false,
          error:
            "This config does not exist on-chain yet. Create the config first (Step 2), then launch the pool.",
        },
        { status: 400 }
      );
    }

    const poolAddress = deriveDbcPoolAddress(
      new PublicKey(SOL_MINT),
      baseMint,
      configAddress
    );
    const existing = await client.state.getPool(poolAddress);
    if (existing) {
      return NextResponse.json(
        {
          success: false,
          error:
            `A pool already exists at ${poolAddress.toBase58()} for this mint + config. ` +
            "Launch another token or reuse that pool address.",
        },
        { status: 400 }
      );
    }

    const buyAmountLamports = solToLamportsNumber(buyAmountSol);

    const buildPoolTx = (uri: string) =>
      client.creator.createPoolWithFirstBuy({
        createPoolParam: {
          baseMint,
          config: configAddress,
          name: body.tokenName?.trim() ?? "",
          symbol: body.tokenSymbol?.trim() ?? "",
          uri,
          payer: wallet,
          poolCreator: wallet,
        },
        firstBuyParam: {
          buyer: wallet,
          buyAmount: new BN(buyAmountLamports),
          minimumAmountOut: new BN(0),
          referralTokenAccount: null,
        },
      });

    let metadataUri = buildTokenMetadataUri(getPublicBaseUrl(request), {
      name: body.tokenName ?? "",
      symbol: body.tokenSymbol ?? "",
      description: body.description,
      image: body.image,
    });
    const blockhash = (
      await connection.getLatestBlockhash("processed")
    ).blockhash;

    let transaction = await buildPoolTx(metadataUri);
    transaction.feePayer = wallet;
    transaction.recentBlockhash = blockhash;

    let serializedTxBase64: string;
    try {
      serializedTxBase64 = transaction
        .serialize({ requireAllSignatures: false })
        .toString("base64");
    } catch (err) {
      if (!/Transaction too large/i.test((err as Error)?.message ?? "")) throw err;
      // Long descriptions (and images) make the tx exceed the 1232-byte wire
      // limit, so retry with a short URI carrying only the token identity. The
      // full description is resolved when the metadata JSON is fetched.
      metadataUri = buildTokenMetadataUri(getPublicBaseUrl(request), {
        name: body.tokenName ?? "",
        symbol: body.tokenSymbol ?? "",
      });
      transaction = await buildPoolTx(metadataUri);
      transaction.feePayer = wallet;
      transaction.recentBlockhash = blockhash;
      serializedTxBase64 = transaction
        .serialize({ requireAllSignatures: false })
        .toString("base64");
    }

    return NextResponse.json({
      success: true,
      data: {
        serializedTxBase64,
        programId: DBC_PROGRAM_ID,
        configAddress: configAddress.toBase58(),
        mintAddress: baseMint.toBase58(),
        poolAddress: poolAddress.toBase58(),
        baseVault: deriveDbcTokenVaultAddress(poolAddress, baseMint).toBase58(),
        quoteVault: deriveDbcTokenVaultAddress(
          poolAddress,
          new PublicKey(SOL_MINT)
        ).toBase58(),
        quoteMint: SOL_MINT,
        payer: body.wallet,
        buyAmountSol,
        signers: ["wallet", "mint"],
        mustSignMint: true,
        metadataUri,
        expiryHint:
          "The prepared transaction must be signed and submitted promptly — the blockhash expires after ~2 minutes. Both the wallet AND the mint keypair sign it.",
      },
    });
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    console.log(`[dbc/pool/prepare] ERROR :: ${message}`);
    return NextResponse.json(
      { success: false, error: `Pool launch preparation failed: ${message}` },
      { status: 500 }
    );
  }
}