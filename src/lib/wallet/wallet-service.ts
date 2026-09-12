import type { WalletReadyState } from "@solana/wallet-adapter-base";
import { EXPLORER_BASE_URL, NETWORK } from "@/lib/constants";

export interface WalletCapabilities {
  address: boolean;
  signMessage: boolean;
  signTransaction: boolean;
}

export interface WalletOption {
  name: string;
  icon: string | null;
  url: string;
  readyState: WalletReadyState;
  available: boolean;
  capabilities: WalletCapabilities;
}

interface DetectedWalletLike {
  adapter: {
    name: string;
    icon: string;
    url: string;
    signMessage?: unknown;
    signTransaction?: unknown;
  };
  readyState: WalletReadyState;
}

const ORDER: Record<string, number> = {
  Phantom: 0,
  Solflare: 1,
  Backpack: 2,
  Jupiter: 3,
  Coinbase: 4,
  Trust: 5,
  Ledger: 6,
};

export function isWalletOptionEquivalent(name: string): boolean {
  return ORDER[name] !== undefined;
}

export function getOrder(name: string): number {
  return ORDER[name] ?? 99;
}

type OptionalSigners = {
  signMessage?: unknown;
  signTransaction?: unknown;
};

export function detectWallets(
  wallets: DetectedWalletLike[],
  capabilities: Pick<WalletCapabilities, "signMessage" | "signTransaction">
): WalletOption[] {
  return wallets
    .map(({ adapter, readyState }) => {
      const optional = adapter as OptionalSigners;
      return {
        name: adapter.name,
        icon: adapter.icon || null,
        url: adapter.url,
        readyState,
        available: readyState === "Installed" || readyState === "Loadable",
        capabilities: {
          address: readyState === "Installed" || readyState === "Loadable",
          signMessage:
            capabilities.signMessage && optional.signMessage != null,
          signTransaction:
            capabilities.signTransaction && optional.signTransaction != null,
        },
      };
    })
    .filter((option, index, all) =>
      all.findIndex((other) => other.name === option.name) === index
    )
    .sort((a, b) => {
      const rankA = a.available ? 0 : 1;
      const rankB = b.available ? 0 : 1;
      if (rankA !== rankB) return rankA - rankB;
      return getOrder(a.name) - getOrder(b.name);
    });
}

export function getWalletCapabilities(
  adapter: { signMessage?: unknown; signTransaction?: unknown } | null
): Pick<WalletCapabilities, "signMessage" | "signTransaction"> {
  return {
    signMessage: Boolean(adapter && adapter.signMessage != null),
    signTransaction: Boolean(adapter && adapter.signTransaction != null),
  };
}

export function buildExplorerUrl(kind: "address" | "transaction", value: string): string {
  const segment = kind === "address" ? "address" : "tx";
  return `${EXPLORER_BASE_URL}/${segment}/${value}?cluster=${NETWORK}`;
}

const FRIENDLY_ERROR_MATCHERS: Array<[RegExp, string]> = [
  [
    /User rejected the request|User rejected|Rejected/g,
    "Wallet connection was cancelled.",
  ],
  [/not detected|not found|not installed|wallet not|not available/i,
    "This wallet is not available on this device.",
  ],
  [/unsupported|not supported/i,
    "This wallet is not currently supported.",
  ],
];

export function getFriendlyError(raw: unknown): string {
  const message = raw instanceof Error ? raw.message : String(raw);
  for (const [pattern, friendly] of FRIENDLY_ERROR_MATCHERS) {
    if (pattern.test(message)) return friendly;
  }
  return "Unable to connect to your wallet. Please try again.";
}

export function getConnectLabel(walletName: string): string {
  return `Connecting to ${walletName}...`;
}

export function getNetworkErrorLabel(): string {
  return "Please switch to Solana Mainnet.";
}

export function getBalanceErrorLabel(): string {
  return "Unable to retrieve your balance. Please try again.";
}