// Single source of truth for the public learning hub, the sitemap and
// cross-links. Every entry must be a real, indexable route under /learn.
//
// Content rule: guides explain how staking works using live on-chain data and
// published provider settings. No APY, no projections, no invented numbers.

export type LearningCategory =
  | "Fundamentals"
  | "Liquid staking"
  | "Fees & exits"
  | "Safety"
  | "Records"
  | "Tokens & trading";

export interface LearningGuide {
  path: string;
  title: string;
  description: string;
  category: LearningCategory;
}

export const LEARN_HUB_PATH = "/learn";

/** ISO timestamps shared by Article structured data and the sitemap lastmod. */
export const LEARNING_PUBLISHED_AT = "2026-11-21T00:00:00Z";
export const LEARNING_MODIFIED_AT = "2026-11-30T00:00:00Z";

export const LEARNING_GUIDES: LearningGuide[] = [
  {
    path: "/learn/how-to-stake-sol",
    title: "How to stake SOL",
    description: "Connect a wallet, read the live quote and sign the transaction yourself — a plain, non-custodial walkthrough.",
    category: "Fundamentals",
  },
  {
    path: "/learn/solana-staking-epochs-explained",
    title: "Solana epochs and staking timing",
    description: "Why activation and deactivation take epochs, and how to read the timing shown before you sign.",
    category: "Fundamentals",
  },
  {
    path: "/learn/solana-validator-vs-stake-pool",
    title: "Validator vs stake pool on Solana",
    description: "The difference between a stake account delegated to a validator and a token issued by a stake pool.",
    category: "Fundamentals",
  },
  {
    path: "/learn/native-vs-liquid-staking-solana",
    title: "Native vs liquid staking on Solana",
    description: "Compare control, flexibility, exit timing and protocol risk without an APY chart.",
    category: "Fundamentals",
  },
  {
    path: "/learn/solana-staking-rewards-explained",
    title: "How Solana staking rewards work",
    description: "Where native rewards and liquid-staking exchange-rate changes come from, measured rather than projected.",
    category: "Fundamentals",
  },
  {
    path: "/learn/msol-vs-jitosol",
    title: "mSOL vs JitoSOL",
    description: "Compare the two liquid staking tokens using live mainnet pool rates and published provider settings.",
    category: "Liquid staking",
  },
  {
    path: "/learn/is-liquid-staking-safe",
    title: "Is liquid staking safe?",
    description: "The real risks — contracts, depegs, liquidity, validators and exit timing — stated plainly, with no promises.",
    category: "Liquid staking",
  },
  {
    path: "/learn/msol-depeg-risk",
    title: "mSOL depeg risk explained",
    description: "What a depeg means, how market price differs from the pool exchange rate, and what to check before exiting.",
    category: "Liquid staking",
  },
  {
    path: "/learn/jitosol-fees",
    title: "JitoSOL fees explained",
    description: "Read the published reward and exit settings behind JitoSOL instead of trusting a fee screenshot.",
    category: "Fees & exits",
  },
  {
    path: "/learn/how-to-unstake-sol",
    title: "How to unstake SOL",
    description: "Instant and delayed exits, what the quote shows, and why the exit transaction also needs your signature.",
    category: "Fees & exits",
  },
  {
    path: "/learn/is-staking-sol-safe",
    title: "Is staking SOL safe?",
    description: "Custody, validator performance, provider contracts, liquidity and withdrawal timing in plain English.",
    category: "Safety",
  },
  {
    path: "/learn/solana-wallet-safety-staking",
    title: "Wallet safety before you stake",
    description: "Check the site, protect the seed phrase and read the approval — habits that matter more than any APY.",
    category: "Safety",
  },
  {
    path: "/learn/solana-staking-tax-records",
    title: "Staking records and taxes",
    description: "Which real records to keep for deposits, rewards and exits. Jurisdiction rules vary; this is not tax advice.",
    category: "Records",
  },
  {
    path: "/learn/what-is-mulocoin",
    title: "What is MuloCoin?",
    description: "A plain answer about MULO, its Solana contract, the dashboard and what is — and is not — verified.",
    category: "Tokens & trading",
  },
  {
    path: "/learn/how-to-buy-mulo",
    title: "How to buy MULO",
    description: "Connect a wallet, read the live quote, check the fees and sign the transaction yourself. No custody, no shortcuts.",
    category: "Tokens & trading",
  },
  {
    path: "/learn/solana-bonding-curve-explained",
    title: "Solana bonding curves explained",
    description: "How a pump.fun bonding curve prices a new token, what the real progress number means and why it can change.",
    category: "Tokens & trading",
  },
  {
    path: "/learn/pumpfun-graduation-pumpswap",
    title: "Pump.fun graduation and PumpSwap",
    description: "What graduation means, what happens to liquidity, and how the MuloCoin trading route switches when it happens.",
    category: "Tokens & trading",
  },
  {
    path: "/learn/how-to-check-token-safety",
    title: "How to check a Solana token's safety",
    description: "A practical checklist: contract, mint and freeze authority, liquidity, holders, independent tools and honest limits.",
    category: "Safety",
  },
];

export const LEARNING_CATEGORIES: LearningCategory[] = [
  "Fundamentals",
  "Liquid staking",
  "Fees & exits",
  "Safety",
  "Records",
  "Tokens & trading",
];

export function guideCount(): number {
  return LEARNING_GUIDES.length;
}
