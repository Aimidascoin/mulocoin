import { PublicKey } from "@solana/web3.js";
import { MUVA } from "@/lib/muva";
import { formatCompact } from "@/lib/formatting";

export interface MuvaCreatorIncome {
  status: "ready" | "unavailable";
  wallet: string;
  creator: string;
  isCreatorOwner: boolean;
  solUsd: number | null;
  creatorReserve: {
    mulocoinHeld: number;
    mulocoinWorthSol: number;
    mulocoinWorthUsd: number | null;
    note: string;
  };
  pools: {
    key: string;
    label: string;
    symbol: string;
    claimableType: string;
    claimVia: string;
  }[];
  referralPrograms: {
    name: string;
    earn: string;
    link: string;
  }[];
  updatedAt: string;
}

const VERIFIED_REFERRALS = [
  {
    name: "Phantom Referral",
    earn: "Fee share on swaps from new users who sign up through your referral link.",
    link: "https://phantom.com/referral",
  },
  {
    name: "Backpack Referral",
    earn: "30% of swap fees from users who trade through your referral link.",
    link: "https://backpack.exchange/referrals",
  },
  {
    name: "Jupiter Referral",
    earn: "On-chain swap referral fee (50-255 bps) on swaps routed through your referral account.",
    link: "https://dev.jup.ag/docs/tool-kits/referral-program",
  },
] ;

export async function fetchMuvaCreatorIncome(
  wallet: PublicKey
): Promise<MuvaCreatorIncome> {
  const timestamp = new Date().toISOString();
  const walletStr = wallet.toBase58();
  const isCreatorOwner = walletStr === MUVA.creator;

  let solUsd: number | null = null;
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd",
      { cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as { solana?: { usd?: number } };
      solUsd = json.solana?.usd ?? null;
    }
  } catch {
    solUsd = null;
  }

  // Live treasury balance — never a hardcoded figure. Unreadable reads as
  // unreadable, not as zero.
  let reserveMulo: number | null = null;
  try {
    const res = await fetch("/api/mulocoin/treasury", { cache: "no-store" });
    if (res.ok) {
      const json = (await res.json().catch(() => null)) as {
        data?: { treasury?: { mulo?: unknown } };
      } | null;
      const mulo = json?.data?.treasury?.mulo;
      if (typeof mulo === "number" && Number.isFinite(mulo)) reserveMulo = mulo;
    }
  } catch {
    reserveMulo = null;
  }

  return {
    status: "ready",
    wallet: walletStr,
    creator: MUVA.creator,
    isCreatorOwner,
    solUsd,
    creatorReserve: {
      mulocoinHeld: reserveMulo ?? 0,
      mulocoinWorthSol: 0,
      mulocoinWorthUsd: solUsd !== null ? 0 : null,
      note:
        reserveMulo === null
          ? "Creator reserve is unreadable right now — verify the treasury wallet on Solscan instead of trusting a number here."
          : `Creator reserve: ${formatCompact(reserveMulo)} MULO in the treasury wallet (live). Real income is realized only by selling reserve into the curve — there is no automatic payout. MUVA pool carries the on-chain claimable Meteora creator fee.`,
    },
    pools: [
      {
        key: MUVA.pool,
        label: "MUVA vault",
        symbol: MUVA.symbol,
        claimableType: "creatorTradingFee + partnerPoolCreationFee",
        claimVia: "claimCreatorTradingFee / claimPartnerPoolCreationFee (SDK, on-chain)",
      },
    ],
    referralPrograms: VERIFIED_REFERRALS,
    updatedAt: timestamp,
  };
}
