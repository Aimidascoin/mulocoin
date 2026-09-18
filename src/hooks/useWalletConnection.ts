"use client";

import { useWalletConnectionContext } from "@/context/wallet/WalletConnectionProvider";

export function useWalletConnection() {
  return useWalletConnectionContext();
}