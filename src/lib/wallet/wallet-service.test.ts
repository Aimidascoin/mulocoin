import { describe, expect, it, vi } from "vitest";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import {
  buildExplorerUrl,
  createHandoffGuard,
  detectWallets,
  getErrorName,
  getFriendlyError,
  getMobileWalletOpenLinks,
} from "@/lib/wallet/wallet-service";

function fakeWallet(name: string, readyState: WalletReadyState, opts: { signMessage?: boolean; signTransaction?: boolean } = {}) {
  return {
    adapter: {
      name,
      icon: `data:image/svg+xml;utf8,${name}`,
      url: `https://${name.toLowerCase()}.example/`,
      signMessage: opts.signMessage ? async () => new Uint8Array() : undefined,
      signTransaction: opts.signTransaction ? async () => ({}) : undefined,
    },
    readyState,
  };
}

describe("detectWallets", () => {
  it("ranks installed wallets before not-detected ones", () => {
    const wallets = [
      fakeWallet("Phantom", WalletReadyState.NotDetected),
      fakeWallet("Solflare", WalletReadyState.Installed),
    ];
    const options = detectWallets(wallets, { signMessage: true, signTransaction: true });
    expect(options[0].name).toBe("Solflare");
    expect(options[0].available).toBe(true);
    expect(options[1].name).toBe("Phantom");
    expect(options[1].available).toBe(false);
  });

  it("deduplicates wallets with the same name", () => {
    const wallets = [
      fakeWallet("Phantom", WalletReadyState.Installed),
      fakeWallet("Phantom", WalletReadyState.Installed),
    ];
    const options = detectWallets(wallets, { signMessage: false, signTransaction: false });
    expect(options).toHaveLength(1);
  });

  it("does not claim signing capability when the adapter lacks it", () => {
    const wallets = [fakeWallet("ReadOnly", WalletReadyState.Installed, { signMessage: false, signTransaction: false })];
    const options = detectWallets(wallets, { signMessage: true, signTransaction: true });
    expect(options[0].capabilities.signMessage).toBe(false);
    expect(options[0].capabilities.signTransaction).toBe(false);
  });

  it("keeps loadable wallets available on mobile (deeplink connect)", () => {
    const wallets = [fakeWallet("Mobile", WalletReadyState.Loadable)];
    const options = detectWallets(wallets, { signMessage: false, signTransaction: false }, true);
    expect(options[0].available).toBe(true);
  });

  it("does not offer a loadable wallet on desktop (would only open an install prompt)", () => {
    const wallets = [fakeWallet("Mobile", WalletReadyState.Loadable)];
    const options = detectWallets(wallets, { signMessage: false, signTransaction: false }, false);
    expect(options[0].available).toBe(false);
  });
});

describe("createHandoffGuard", () => {
  function fakeTarget() {
    const map = new Map<string, () => void>();
    return {
      addEventListener: vi.fn((type: string, handler: () => void) => map.set(type, handler)),
      removeEventListener: vi.fn((type: string) => map.delete(type)),
      emit: (type: string) => map.get(type)?.(),
      size: () => map.size,
    };
  }

  it("resolves departed=true when the window blurs (wallet app opened)", async () => {
    vi.useFakeTimers();
    const win = fakeTarget();
    const doc = { ...fakeTarget(), visibilityState: "visible" };
    const guard = createHandoffGuard(win as never, doc as never, 5000);
    win.emit("blur");
    await expect(guard.departed).resolves.toBe(true);
    expect(guard.left).toBe(true);
    guard.dispose();
    vi.useRealTimers();
  });

  it("resolves departed=true when the document turns hidden", async () => {
    vi.useFakeTimers();
    const win = fakeTarget();
    const doc = { ...fakeTarget(), visibilityState: "hidden" };
    const guard = createHandoffGuard(win as never, doc as never, 5000);
    doc.emit("visibilitychange");
    await expect(guard.departed).resolves.toBe(true);
    guard.dispose();
    vi.useRealTimers();
  });

  it("resolves departed=false on timeout when no wallet app opens", async () => {
    vi.useFakeTimers();
    const win = fakeTarget();
    const doc = { ...fakeTarget(), visibilityState: "visible" };
    const guard = createHandoffGuard(win as never, doc as never, 2500);
    vi.advanceTimersByTime(2500);
    await expect(guard.departed).resolves.toBe(false);
    expect(guard.left).toBe(false);
    expect(win.removeEventListener).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("dispose resolves departed=false and removes its listeners", async () => {
    vi.useFakeTimers();
    const win = fakeTarget();
    const doc = { ...fakeTarget(), visibilityState: "visible" };
    const guard = createHandoffGuard(win as never, doc as never, 5000);
    const before = win.size();
    guard.dispose();
    await expect(guard.departed).resolves.toBe(false);
    expect(win.size()).toBe(0);
    expect(doc.size()).toBe(0);
    expect(before).toBeGreaterThan(0);
    vi.useRealTimers();
  });
});

describe("getMobileWalletOpenLinks", () => {
  const url = "https://www.mulocoin.online/?tab=pool";
  const origin = "https://www.mulocoin.online";

  it("builds the Phantom scheme link that opens the app directly", () => {
    const links = getMobileWalletOpenLinks("Phantom", url, origin)!;
    expect(links.scheme.startsWith("phantom://ul/browse/")).toBe(true);
    expect(links.scheme).toContain(encodeURIComponent(url));
    expect(links.scheme).toContain(`ref=${encodeURIComponent(origin)}`);
  });

  it("builds the Phantom https fallback link", () => {
    const links = getMobileWalletOpenLinks("Phantom", url, origin)!;
    expect(links.https.startsWith("https://phantom.app/ul/browse/")).toBe(true);
    expect(links.https).toContain(encodeURIComponent(url));
  });

  it("builds the Solflare scheme link that opens the app directly", () => {
    const links = getMobileWalletOpenLinks("Solflare", url, origin)!;
    expect(links.scheme.startsWith("solflare://ul/v1/browse/")).toBe(true);
    expect(links.scheme).toContain(encodeURIComponent(url));
    expect(links.https.startsWith("https://solflare.com/ul/v1/browse/")).toBe(true);
  });

  it("returns null for wallets without a mobile app", () => {
    expect(getMobileWalletOpenLinks("Ledger", url, origin)).toBeNull();
    expect(getMobileWalletOpenLinks("MetaMask", url, origin)).toBeNull();
  });
});

describe("buildExplorerUrl", () => {
  it("builds an address URL for mainnet", () => {
    expect(buildExplorerUrl("address", "7xKexample123")).toBe(
      "https://explorer.solana.com/address/7xKexample123?cluster=mainnet-beta"
    );
  });

  it("builds a transaction URL", () => {
    expect(buildExplorerUrl("transaction", "sig456")).toBe(
      "https://explorer.solana.com/tx/sig456?cluster=mainnet-beta"
    );
  });
});

describe("getFriendlyError", () => {
  it("maps user rejection to friendly copy", () => {
    expect(getFriendlyError(new Error("User rejected the request"))).toBe(
      "Wallet connection was cancelled."
    );
  });

  it("maps wallet-not-found to availability copy", () => {
    expect(getFriendlyError(new Error("wallet not installed"))).toBe(
      "This wallet is not available on this device."
    );
  });

  it("falls back to the raw error when it is real and unmapped", () => {
    expect(getFriendlyError(new Error("Some raw internal error: 0xdeadbeef"))).toBe(
      "Some raw internal error: 0xdeadbeef"
    );
  });

  it("labels typed wallet errors that carry no message", () => {
    const err = new Error();
    err.name = "WalletNotReadyError";
    expect(getFriendlyError(err)).toBe(
      "The wallet isn't installed on this device yet. Install it, then connect again."
    );
  });

  it("digs into the adapter wrapper to find the provider message", () => {
    const inner = new Error("User rejected the request in the wallet UI");
    const wrapper = new Error();
    (wrapper as unknown as { error: Error }).error = inner;
    expect(getFriendlyError(wrapper)).toBe("Wallet connection was cancelled.");
  });

  it("maps a wallet connection failure to actionable copy", () => {
    expect(getFriendlyError(new Error("Wallet connection failed"))).toBe(
      "Your wallet could not complete the connection request. Approve it in your wallet and try again."
    );
  });

  it("maps an overlapping wallet request to actionable copy", () => {
    expect(getFriendlyError(new Error("Connection request already in progress"))).toBe(
      "A connection request is already open. Approve or reject it in your wallet, then try again."
    );
  });

  it("maps typed WalletConnectionError even when it carries no message", () => {
    const err = new Error();
    err.name = "WalletConnectionError";
    expect(getFriendlyError(err)).toBe(
      "Your wallet could not complete the connection request. Approve it in your wallet and try again."
    );
    expect(getErrorName(err)).toBe("WalletConnectionError");
  });

  it("keeps a safe generic message when there is nothing to explain", () => {
    expect(getFriendlyError(new Error())).toBe(
      "Unable to connect to your wallet. Please try again."
    );
    expect(getFriendlyError(undefined)).toBe(
      "Unable to connect to your wallet. Please try again."
    );
    expect(getErrorName(undefined)).toBeNull();
  });
});