import { NextResponse } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import { CREATOR_WALLET } from "@/lib/constants";
import { getPumpFunConfig } from "@/lib/pumpfun-config";
import { getServerConnection } from "@/services/solana/server";
import { readBondingCurve, buildPumpFunMarket } from "@/lib/trading/pumpfun/curve";
import { getMuloBalanceUi } from "@/lib/rewards/verify";
import {
  DAILY_POOL_CAP,
  QUESTS,
  WALLET_DAILY_CAP,
  utcDay,
} from "@/lib/rewards/quests";
import {
  getJson,
  getNumber,
  listRedemptionIds,
  readFeed,
  rewardKeys,
  rewardsConfigured,
  type RedemptionRecord,
} from "@/lib/rewards/store";
import { cdnCacheHeaders } from "@/lib/http-cache";

export const runtime = "nodejs";

/**
 * Public treasury transparency snapshot: what the creator/treasury wallet
 * holds (MULO + SOL), fee earnings, curve progress, and the rewards
 * program's live liability and payout feed. Everything is read live;
 * unavailable pieces report as such instead of guessing.
 */
export async function GET() {
  const connection = getServerConnection();
  const creator = new PublicKey(CREATOR_WALLET);
  const partner = new PublicKey(getPumpFunConfig().partnerAddress);
  const day = utcDay();

  const [treasuryMulo, treasurySol, partnerSol, curve, rewards] = await Promise.all([
    getMuloBalanceUi(creator).catch(() => null),
    connection.getBalance(creator).then((l) => l / LAMPORTS_PER_SOL).catch(() => null),
    connection.getBalance(partner).then((l) => l / LAMPORTS_PER_SOL).catch(() => null),
    readBondingCurve(connection, new PublicKey(MULO_MINT))
      .then((c) => {
        if (!c.state) return null;
        const market = buildPumpFunMarket(c.state, MULO_MINT, c.bondingCurve);
        return {
          currentSol: market.realSolReserves,
          targetSol: MULOCOIN.graduationTargetSol,
          progressPct: Math.min(100, (market.realSolReserves / MULOCOIN.graduationTargetSol) * 100),
        };
      })
      .catch(() => null),
    (async () => {
      if (!rewardsConfigured()) return { configured: false as const };
      try {
        const [poolUsed, issuedTotal, feed, redeemedBase, redeemIds] = await Promise.all([
          getNumber(rewardKeys.pool(day)),
          getNumber(rewardKeys.issuedTotal()),
          readFeed(20),
          getNumber(rewardKeys.redeemedTotal()),
          listRedemptionIds(100),
        ]);
        let pendingLiabilityMulo = 0;
        for (const rid of redeemIds) {
          const rec = await getJson<RedemptionRecord>(rewardKeys.redeem(rid)).catch(() => null);
          if (rec?.status === "pending") {
            pendingLiabilityMulo += Number(rec.muloBaseUnits) / 10 ** MULOCOIN.decimals;
          }
        }
        return {
          configured: true as const,
          day,
          poolUsed,
          poolCap: DAILY_POOL_CAP,
          walletCap: WALLET_DAILY_CAP,
          questCount: QUESTS.length,
          totalIssued: issuedTotal,
          payouts: feed,
          pendingLiabilityMulo,
          redeemedTotalMulo: redeemedBase / 10 ** MULOCOIN.decimals,
        };
      } catch {
        return { configured: false as const, degraded: true };
      }
    })(),
  ]);

  return NextResponse.json(
    {
      success: true,
      data: {
        treasury: {
          wallet: CREATOR_WALLET,
          mulo: treasuryMulo,
          muloPctSupply:
            treasuryMulo === null ? null : (treasuryMulo / MULOCOIN.totalSupply) * 100,
          sol: treasurySol,
        },
        feeEarnings: {
          wallet: partner.toBase58(),
          balanceSol: partnerSol,
        },
        curve,
        rewards,
        updatedAt: new Date().toISOString(),
      },
    },
    { headers: cdnCacheHeaders(60, { maxAge: 0 }) }
  );
}
