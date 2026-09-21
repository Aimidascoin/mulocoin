import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { DynamicBondingCurveClient } from "@meteora-ag/dynamic-bonding-curve-sdk";
import { getServerConnection } from "@/services/solana/server";
import { MUVA } from "@/lib/muva";
import { fromBaseUnits } from "@/lib/formatting";
import { CREATOR_WALLET } from "@/lib/constants";

export const runtime = "nodejs";

export async function GET() {
  try {
    const connection = getServerConnection();
    const client = DynamicBondingCurveClient.create(connection, "confirmed");
    const pool = new PublicKey(MUVA.pool);

    const [poolState, configState, migrationThresholdLamports, baseBal, quoteBal] =
      await Promise.all([
        client.state.getPool(pool),
        client.state.getPoolConfig(MUVA.config),
        client.state.getPoolMigrationQuoteThreshold(pool).catch(() => null),
        connection
          .getTokenAccountBalance(new PublicKey(MUVA.baseVault))
          .then((r) => (r.value ? Number(r.value.uiAmount) : 0))
          .catch(() => 0),
        connection
          .getTokenAccountBalance(new PublicKey(MUVA.quoteVault))
          .then((r) => (r.value ? Number(r.value.uiAmount) : 0))
          .catch(() => 0),
      ]);

    const ps = poolState?.poolState;
    if (!ps) {
      return NextResponse.json(
        { success: false, error: "The MUVA pool is not available on-chain." },
        { status: 404 }
      );
    }

    const quoteReserveLamports = ps.quoteReserve
      ? Number(ps.quoteReserve.toString())
      : 0;
    const curveComplete =
      migrationThresholdLamports !== null &&
      quoteReserveLamports >= migrationThresholdLamports.toNumber();

    const toPubkey = (v: unknown): string | null => {
      try {
        if (!v) return null;
        if (typeof v === "string") return v;
        const pk = v as { toBase58?: () => string; toString?: () => string };
        return pk.toBase58?.() ?? pk.toString?.() ?? null;
      } catch {
        return null;
      }
    };

    const leftoverReceiver = toPubkey(configState?.leftoverReceiver);
    const feeClaimer = toPubkey(configState?.feeClaimer);
    const creator = toPubkey(ps.creator);

    const migrationFeeBase = ps.protocolMigrationBaseFeeAmount
      ? Number(ps.protocolMigrationBaseFeeAmount.toString())
      : 0;
    const migrationFeeQuote = ps.protocolMigrationQuoteFeeAmount
      ? Number(ps.protocolMigrationQuoteFeeAmount.toString())
      : 0;
    const tradingQuoteFees = ps.metrics?.totalTradingQuoteFee
      ? Number(ps.metrics.totalTradingQuoteFee.toString())
      : 0;

    const withdrawLeftoverReady = curveComplete && !ps.isWithdrawLeftover;
    const withdrawMigrationFeeReady = ps.migrationFeeWithdrawStatus === 0;

    return NextResponse.json({
      success: true,
      data: {
        addresses: {
          pool: MUVA.pool,
          config: MUVA.config,
          mint: MUVA.mint,
          baseVault: MUVA.baseVault,
          quoteVault: MUVA.quoteVault,
          creator,
          leftoverReceiver,
          feeClaimer,
        },
        state: {
          curveComplete,
          isMigrated: ps.isMigrated === 1,
          migrationProgress: ps.migrationProgress,
          hasSwap: ps.hasSwap === 1,
          isWithdrawLeftover: ps.isWithdrawLeftover === 1,
          isCreatorWithdrawSurplus: ps.isCreatorWithdrawSurplus === 1,
          isPartnerWithdrawSurplus: ps.isPartnerWithdrawSurplus === 1,
          migrationFeeWithdrawStatus: ps.migrationFeeWithdrawStatus,
          migrationThresholdSol:
            migrationThresholdLamports !== null
              ? migrationThresholdLamports.toNumber() / 10 ** MUVA.quoteDecimals
              : null,
          baseReserveMulo: baseBal,
          quoteReserveSol: quoteBal,
        },
        fees: {
          protocolMigrationBaseFeeMulo: fromBaseUnits(migrationFeeBase, MUVA.decimals),
          protocolMigrationQuoteFeeSol: fromBaseUnits(migrationFeeQuote, MUVA.quoteDecimals),
          totalTradingQuoteFeeSol: fromBaseUnits(tradingQuoteFees, MUVA.quoteDecimals),
        },
        actions: {
          withdrawLeftover: {
            available: withdrawLeftoverReady,
            signerIsReceiver: !!leftoverReceiver && leftoverReceiver === CREATOR_WALLET,
            withdrawsMulo: baseBal,
          },
          withdrawMigrationFee: {
            available: withdrawMigrationFeeReady,
            signerIsCreator: !!creator && creator === CREATOR_WALLET,
          },
        },
        checks: {
          walletIsCreatorAndReceiver:
            !!creator && creator === CREATOR_WALLET && !!leftoverReceiver && leftoverReceiver === CREATOR_WALLET,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Diagnostic failed: ${message}` },
      { status: 500 }
    );
  }
}