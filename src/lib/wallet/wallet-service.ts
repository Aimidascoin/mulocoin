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
    /User rejected the request|User rejected|Request was rejected|rejected by the|denied the request|denied by the/i,
    "Wallet connection was cancelled.",
  ],
  [/not detected|not found|not installed|not ready|wallet not |isn't installed|not available|no wallet/i,
    "This wallet is not available on this device.",
  ],
  [/window was closed|closed the window|popup was blocked|popup blocked|blocked by your browser/i,
    "Your browser blocked or closed the wallet window. Allow popups, then try again.",
  ],
  [/timed out|timeout/i,
    "Connecting to your wallet timed out. Please try again.",
  ],
  [/seed phrase|create a wallet|new user|onboarding|onboard/i,
    "This device has no wallet set up yet — create or unlock one first.",
  ],
  [/unsupported|not supported|doesn't support/,
    "This wallet is not currently supported.",
  ],
];

type WalletErrorLike = {
  name?: string;
  message?: string;
  error?: unknown;
};

const ERROR_NAME_MESSAGES: Record<string, string> = {
  WalletNotReadyError: "The wallet isn't installed on this device yet. Install it, then connect again.",
  WalletWindowClosedError: "The wallet window closed before you approved. Try again.",
  WalletWindowBlockedError: "Your browser blocked the wallet window. Allow popups for this site, then try again.",
  WalletTimeoutError: "Connecting to your wallet timed out. Please try again.",
  WalletLoadError: "Your wallet couldn't be loaded on this device. Try again.",
  WalletConfigError: "This wallet isn't configured on this device. Set it up, then try again.",
  WalletAccountError: "Your wallet didn't return an account. Unlock it and try again.",
  WalletDisconnectedError: "Your wallet disconnected before the connect finished. Try again.",
  WalletPublicKeyError: "Your wallet didn't share its address. Unlock it and try again.",
  WalletKeypairError: "Your wallet couldn't complete the request. Try again.",
};

function deepErrorMessage(raw: unknown): string {
  const seen = new Set<object>();
  const genericNames = new Set([
    "Error",
    "TypeError",
    "RangeError",
    "ReferenceError",
    "EvalError",
    "SyntaxError",
    "URIError",
    "AggregateError",
  ]);
  let current: unknown = raw;
  while (typeof current === "object" && current !== null && !seen.has(current)) {
    seen.add(current);
    const candidate = current as WalletErrorLike;
    if (candidate.message && String(candidate.message).trim()) {
      return String(candidate.message).trim();
    }
    if (
      candidate.name &&
      !genericNames.has(candidate.name) &&
      String(candidate.name).trim()
    ) {
      return String(candidate.name).trim();
    }
    current = candidate.error;
  }
  const fallback = typeof raw === "string" ? raw : "";
  return fallback.trim();
}

export function getFriendlyError(raw: unknown): string {
  const message = deepErrorMessage(raw);

  for (const [pattern, friendly] of FRIENDLY_ERROR_MATCHERS) {
    if (pattern.test(message)) return friendly;
  }

  if (message && ERROR_NAME_MESSAGES[message]) {
    return ERROR_NAME_MESSAGES[message];
  }

  if (message) return message;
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