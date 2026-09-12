import { describe, expect, it } from "vitest";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import {
  buildExplorerUrl,
  detectWallets,
  getFriendlyError,
  getWalletCapabilities,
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

  it("keeps loadable wallets available", () => {
    const wallets = [fakeWallet("Mobile", WalletReadyState.Loadable)];
    const options = detectWallets(wallets, { signMessage: false, signTransaction: false });
    expect(options[0].available).toBe(true);
  });
});

describe("getWalletCapabilities", () => {
  it("reports capabilities from adapter methods", () => {
    const caps = getWalletCapabilities({
      signMessage: async () => new Uint8Array(),
      signTransaction: async () => ({}),
    });
    expect(caps).toEqual({ signMessage: true, signTransaction: true });
  });

  it("reports none for an adapter without signer methods", () => {
    expect(getWalletCapabilities(null)).toEqual({ signMessage: false, signTransaction: false });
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

  it("falls back to a safe generic message", () => {
    expect(getFriendlyError(new Error("Some raw internal error: 0xdeadbeef"))).toBe(
      "Unable to connect to your wallet. Please try again."
    );
  });
});