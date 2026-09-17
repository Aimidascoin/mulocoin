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
  capabilities: Pick<WalletCapabilities, "signMessage" | "signTransaction">,
  isMobile = false
): WalletOption[] {
  return wallets
    .map(({ adapter, readyState }) => {
      const optional = adapter as OptionalSigners;
      const usable =
        readyState === "Installed" || (readyState === "Loadable" && isMobile);
      return {
        name: adapter.name,
        icon: adapter.icon || null,
        url: adapter.url,
        readyState,
        available: usable,
        capabilities: {
          address: usable,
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

/** Picks the wallet the app should auto-connect to, or null to show the modal. */
export function pickAutoConnectOption(
  options: WalletOption[],
  isMobile: boolean
): WalletOption | null {
  const installed = options.filter(
    (option) => option.readyState === "Installed"
  );
  if (installed.length > 0) return installed[0];
  if (isMobile) {
    const loadable = options.filter(
      (option) => option.readyState === "Loadable"
    );
    if (loadable.length > 0) return loadable[0];
  }
  return null;
}

export interface MobileWalletLinks {
  scheme: string;
  https: string;
}

const MOBILE_OPEN_LINKS: Record<
  string,
  (currentUrl: string, origin: string) => MobileWalletLinks
> = {
  Phantom: (currentUrl, origin) => ({
    scheme: `phantom://ul/browse/${encodeURIComponent(currentUrl)}?ref=${encodeURIComponent(origin)}`,
    https: `https://phantom.app/ul/browse/${encodeURIComponent(currentUrl)}?ref=${encodeURIComponent(origin)}`,
  }),
  Solflare: (currentUrl, origin) => ({
    scheme: `solflare://ul/v1/browse/${encodeURIComponent(currentUrl)}?ref=${encodeURIComponent(origin)}`,
    https: `https://solflare.com/ul/v1/browse/${encodeURIComponent(currentUrl)}?ref=${encodeURIComponent(origin)}`,
  }),
};

/**
 * Mobile wallet apps can't be detected from a browser or WebView, so they are
 * launched straight through the wallet's native deep link. The custom scheme
 * (phantom://, solflare://) opens the installed app directly without ever
 * visiting the wallet website; the https link is the fallback (universal link
 * -> app, else the wallet's own open/download page). Returns null when a
 * wallet has no native mobile app.
 */
export function getMobileWalletOpenLinks(
  name: string,
  currentUrl: string,
  origin: string
): MobileWalletLinks | null {
  const build = MOBILE_OPEN_LINKS[name];
  return build ? build(currentUrl, origin) : null;
}

/**
 * Launches the wallet app via its custom scheme and reports whether the page
 * actually handed off (blur/visibility before the timeout). Resolves true when
 * the wallet app took over the screen; false when nothing did (app missing, or
 * the OS blocked the scheme) so the caller can offer a fallback link.
 */
export async function launchMobileWallet(
  links: MobileWalletLinks,
  win: HandoffListenerTarget & { location: { href: string } },
  doc: HandoffDocument | null,
  timeoutMs: number
): Promise<boolean> {
  const guard = createHandoffGuard(win, doc, timeoutMs);
  win.location.href = links.scheme;
  return guard.departed;
}

export interface HandoffListenerTarget {
  addEventListener(type: string, handler: () => void): unknown;
  removeEventListener(type: string, handler: () => void): unknown;
}

export interface HandoffDocument extends HandoffListenerTarget {
  visibilityState: string;
}

export interface HandoffGuard {
  departed: Promise<boolean>;
  left: boolean;
  dispose(): void;
}

/**
 * Watches for the page losing foreground focus — the signal that a mobile
 * wallet app opened. `departed` resolves true when the user was handed off to
 * the wallet, false when the timeout elapses without the app opening.
 */
export function createHandoffGuard(
  win: HandoffListenerTarget | null,
  doc: HandoffDocument | null,
  timeoutMs: number
): HandoffGuard {
  let done = false;
  let left = false;
  const box: { timer: ReturnType<typeof setTimeout> | null } = { timer: null };
  let resolveDeparted: (leftToWallet: boolean) => void = () => {};
  const departed = new Promise<boolean>((resolve) => {
    resolveDeparted = resolve;
  });

  const onBlur = () => finish(true);
  const onPageHide = () => finish(true);
  const onVisibility = () => {
    if (doc?.visibilityState === "hidden") finish(true);
  };

  const cleanup = () => {
    win?.removeEventListener("blur", onBlur);
    win?.removeEventListener("pagehide", onPageHide);
    doc?.removeEventListener("visibilitychange", onVisibility);
    if (box.timer) clearTimeout(box.timer);
  };

  function finish(leftToWallet: boolean) {
    if (done) return;
    done = true;
    if (leftToWallet) left = true;
    cleanup();
    resolveDeparted(leftToWallet);
  }

  win?.addEventListener("blur", onBlur);
  win?.addEventListener("pagehide", onPageHide);
  doc?.addEventListener("visibilitychange", onVisibility);
  box.timer = setTimeout(() => finish(false), timeoutMs);

  return {
    departed,
    get left() {
      return left;
    },
    dispose() {
      finish(false);
    },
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