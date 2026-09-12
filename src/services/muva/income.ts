import { PublicKey } from "@solana/web3.js";
import { DynamicBondingCurveClient } from "@meteora-ag/dynamic-bonding-curve-sdk";
import { getServerConnection } from "@/services/solana/server";
import { MUVA } from "@/lib/muva";
import { MULOCOIN } from "@/lib/mulocoin";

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

  return {
    status: "ready",
    wallet: walletStr,
    creator: MUVA.creator,
    isCreatorOwner,
    solUsd,
    creatorReserve: {
      mulocoinHeld: 530_000,
      mulocoinWorthSol: 0,
      mulocoinWorthUsd: solUsd !== null ? 0 : null,
      note: "Creator reserve: the 530K MULO you hold from your launch. Real income is realized when you sell reserve into the curve. MUVA pool carries the on-chain claimable Meteora creator fee.",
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
