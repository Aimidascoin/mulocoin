"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMarketData } from "@/hooks/useMarketData";
import { formatPercent, formatNumber } from "@/lib/formatting";
import { Badge } from "@/components/ui/Badge";
import { WalletButton } from "@/components/wallet/WalletButton";
import { TokenLogo } from "@/components/ui/TokenLogo";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { FlashValue } from "@/components/ui/FlashValue";
import { MobileMenu } from "@/components/dashboard/MobileMenu";
import { DownloadAppButton } from "@/components/dashboard/DownloadAppButton";
import { MULOCOIN } from "@/lib/mulocoin";
import { ExternalIcon } from "@/components/ui/icons";


export function Header() {
  const { data: market } = useMarketData();
  const pathname = usePathname();
  const priceReady = market.status === "ready" && market.priceUsd !== null;
  const change = market.change24hPct;

  return (
    <header className="sticky top-0 z-20 border-b border-white/5 bg-[#060607]/85 backdrop-blur-md">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 px-4 md:px-8 h-16">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <TokenLogo size={34} />
            <div className="leading-tight">
              <div className="font-bold tracking-wide gold-gradient-text">
                MULOCOIN
              </div>
              <div className="text-[0.55rem] tracking-[0.3em] muted-text">
                $MULO · SOLANA
              </div>
              {priceReady && market.priceUsd !== null ? (
                <div className="text-[0.6rem] tabular-nums text-emerald-400">
                  ${formatNumber(market.priceUsd, 6)}
                </div>
              ) : (
                <div className="text-[0.6rem] muted-text">live price</div>
              )}
            </div>
          </Link>

          <div className="hidden lg:flex items-center gap-3">
            <div className="text-sm">
              <span className="muted-text mr-2">$MULO</span>
              <span className="font-bold tabular-nums">
                {priceReady && market.priceUsd !== null ? (
                  <FlashValue value={market.priceUsd}>
                    <AnimatedNumber
                      value={market.priceUsd}
                      format={(v) => `$${formatNumber(v, 6)}`}
                    />
                  </FlashValue>
                ) : (
                  <span className="text-xs font-semibold muted-text">
                    live price
                  </span>
                )}
              </span>
            </div>
            {priceReady && change !== null && (
              <span
                className={`text-xs tabular-nums font-semibold ${
                  change >= 0 ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {formatPercent(change)} ▲
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:block">
            <Badge variant="green" pulse>
              SOLANA MAINNET
            </Badge>
          </div>
          <a
            href={`https://solscan.io/account/${MULOCOIN.creatorWallet}`}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1 text-[0.65rem] font-semibold muted-text hover:text-gold-strong transition-colors"
          >
            Fees
            <ExternalIcon className="h-3 w-3" />
          </a>
          <div className="hidden md:block">
            <DownloadAppButton size="sm" />
          </div>
          <WalletButton />
          <MobileMenu pathname={pathname} />
        </div>
      </div>
    </header>
  );
}