"use client";

import { useMemo, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { useStandardWalletAdapters } from "@solana/wallet-standard-wallet-adapter-react";
import { RPC_URL } from "@/lib/constants";
import { WalletConnectionProvider } from "@/context/wallet/WalletConnectionProvider";

export function WalletProviders({ children }: { children: ReactNode }) {
  const endpoint = useMemo(() => RPC_URL, []);

  const wallets = useStandardWalletAdapters(
    useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter()], [])
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider
        wallets={wallets}
        autoConnect
        onError={(error) => {
          console.error("Wallet adapter error:", error);
        }}
      >
        <WalletConnectionProvider>{children}</WalletConnectionProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}