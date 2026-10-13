import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import {
  DAILY_POOL_CAP,
  REFERRAL_POINTS,
  canAward,
  claimScope,
  questById,
  utcDay,
} from "@/lib/rewards/quests";
import {
  NONCE_EX_SECONDS,
  nonceSpentHash,
  verifyRewardsSignature,
} from "@/lib/rewards/auth";
import {
  decrBy,
  del,
  expire,
  getNumber,
  getString,
  incrBy,
  pushFeed,
  rewardKeys,
  rewardsConfigured,
  setNX,
} from "@/lib/rewards/store";
import { getMuloBalanceUi, verifyBuyTx } from "@/lib/rewards/verify";

export const runtime = "nodejs";

const DAY_SECONDS = 24 * 60 * 60;

interface ClaimBody {
  address?: string;
  nonce?: string;
  signature?: string;
  questId?: string;
  /** Buy-tx signature for buy-tx quests. */
  proof?: string;
  /** Referrer wallet for first-ever claims. */
  referrer?: string;
}

function badRequest(error: string) {
  return NextResponse.json({ success: false, error }, { status: 400 });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as ClaimBody | null;
  if (!body?.address || !body?.nonce || !body?.signature || !body?.questId) {
    return badRequest("address, nonce, signature and questId are required.");
  }
  const address: string = body.address;

  let wallet: PublicKey;
  try {
    wallet = new PublicKey(address);
  } catch {
    return badRequest("Invalid wallet address.");
  }

  const auth = verifyRewardsSignature({
    address: address,
    nonce: body.nonce,
    signature: body.signature,
  });
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.reason }, { status: 403 });
  }

  const quest = questById(body.questId);
  if (!quest) return badRequest("Unknown quest.");

  if (!rewardsConfigured()) {
    return NextResponse.json(
      { success: false, status: "not-configured", error: "Rewards open soon." },
      { status: 503 }
    );
  }

  try {
    // Global single-use for the challenge (replay of a captured claim fails here).
    const nonceWon = await setNX(rewardKeys.nonce(nonceSpentHash(body.nonce)), "1", NONCE_EX_SECONDS);
    if (!nonceWon) {
      return NextResponse.json(
        { success: false, error: "Challenge already used. Request a new one." },
        { status: 409 }
      );
    }

    // Quest-specific verification before touching the ledger.
    if (quest.verify === "hold-mulo") {
      const balanceMulo = await getMuloBalanceUi(wallet);
      if (balanceMulo < (quest.minMulo ?? 0)) {
        return NextResponse.json(
          {
            success: false,
            error: `Hold at least ${(quest.minMulo ?? 0).toLocaleString()} MULO to claim (found ${Math.floor(balanceMulo).toLocaleString()}).`,
          },
          { status: 422 }
        );
      }
    }
    if (quest.verify === "buy-tx") {
      if (!body.proof) return badRequest("A buy transaction signature (proof) is required.");
      const proof = await verifyBuyTx(wallet, body.proof.trim());
      if (!proof.ok) {
        return NextResponse.json({ success: false, error: proof.reason }, { status: 422 });
      }
      const proofWon = await setNX(rewardKeys.proof(body.proof.trim()), wallet.toBase58(), 90 * DAY_SECONDS);
      if (!proofWon) {
        const owner = await getString(rewardKeys.proof(body.proof.trim()));
        if (owner !== wallet.toBase58()) {
          return NextResponse.json(
            { success: false, error: "This proof was already used by another wallet." },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { success: false, error: "This proof was already submitted." },
          { status: 409 }
        );
      }
    }

    const day = utcDay();
    const scope = claimScope(quest, day);

    // Advisory cap check first (enforced again atomically at pool consume).
    const [earnedToday, poolUsed] = await Promise.all([
      getNumber(rewardKeys.earnedToday(address, day)),
      getNumber(rewardKeys.pool(day)),
    ]);
    const advisory = canAward({ questPoints: quest.points, walletEarnedToday: earnedToday, poolUsedToday: poolUsed });
    if (!advisory.ok) {
      return NextResponse.json({ success: false, error: advisory.reason }, { status: 409 });
    }

    // Claim the quest slot (idempotency). Released again if the pool is empty.
    const claimKey = rewardKeys.claim(address, quest.id, scope);
    const slotWon = await setNX(claimKey, day, quest.frequency === "daily" ? 2 * DAY_SECONDS : 365 * DAY_SECONDS);
    if (!slotWon) {
      return NextResponse.json(
        {
          success: false,
          error: quest.frequency === "daily" ? "Already claimed today." : "Already claimed.",
        },
        { status: 409 }
      );
    }

    // Enforced pool consume; release the slot when the pool is exhausted.
    const poolOk = await (async () => {
      const key = rewardKeys.pool(day);
      const used = await incrBy(key, quest.points);
      await expire(key, 2 * DAY_SECONDS);
      if (used > DAILY_POOL_CAP) {
        await decrBy(key, quest.points);
        return false;
      }
      return true;
    })();
    if (!poolOk) {
      await del(claimKey);
      return NextResponse.json(
        { success: false, error: `Today's rewards pool is exhausted (${DAILY_POOL_CAP.toLocaleString()} pts).` },
        { status: 409 }
      );
    }

    // Award.
    const [balance] = await Promise.all([
      incrBy(rewardKeys.balance(address), quest.points),
      (async () => {
        const earnedKey = rewardKeys.earnedToday(address, day);
        const n = await incrBy(earnedKey, quest.points);
        await expire(earnedKey, 2 * DAY_SECONDS);
        return n;
      })(),
    ]);

    // First-ever claim? Bind an optional referrer and pay them once.
    let referralAwarded = 0;
    const isFirst = await setNX(rewardKeys.everClaimed(address), day, 365 * DAY_SECONDS);
    if (isFirst && body.referrer) {
      try {
        const refWallet = new PublicKey(body.referrer);
        if (!refWallet.equals(wallet)) {
          const bound = await setNX(rewardKeys.referrerOf(address), refWallet.toBase58(), 365 * DAY_SECONDS);
          if (bound) {
            const [refEarned, refPool] = await Promise.all([
              getNumber(rewardKeys.earnedToday(refWallet.toBase58(), day)),
              getNumber(rewardKeys.pool(day)),
            ]);
            const refOk = canAward({
              questPoints: REFERRAL_POINTS,
              walletEarnedToday: refEarned,
              poolUsedToday: refPool,
            });
            if (refOk.ok) {
              const key = rewardKeys.pool(day);
              const used = await incrBy(key, REFERRAL_POINTS);
              if (used <= DAILY_POOL_CAP) {
                await incrBy(rewardKeys.balance(refWallet.toBase58()), REFERRAL_POINTS);
                referralAwarded = REFERRAL_POINTS;
              } else {
                await decrBy(key, REFERRAL_POINTS);
              }
            }
          }
        }
      } catch {
        // Invalid referrer address is ignored, never fatal.
      }
    }

    const [earnedNow, poolNow] = await Promise.all([
      getNumber(rewardKeys.earnedToday(address, day)),
      getNumber(rewardKeys.pool(day)),
    ]);

    // Public accounting: lifetime issuance + rolling payout feed (best effort).
    const now = Date.now();
    try {
      await incrBy(rewardKeys.issuedTotal(), quest.points + referralAwarded);
      await pushFeed({ wallet: address, quest: quest.id, points: quest.points, ts: now });
      if (referralAwarded > 0 && body.referrer) {
        await pushFeed({ wallet: body.referrer, quest: "referral", points: referralAwarded, ts: now });
      }
    } catch {
      // Accounting must never fail a paid claim.
    }

    return NextResponse.json({
      success: true,
      data: {
        questId: quest.id,
        points: quest.points,
        balance,
        earnedToday: earnedNow,
        poolUsed: poolNow,
        poolCap: DAILY_POOL_CAP,
        referralAwarded,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: `Claim failed: ${message}` },
      { status: 500 }
    );
  }
}
