"use client";

import { useWalletConnection } from "@/hooks/useWalletConnection";
import { useCreatorVault } from "@/hooks/useCreatorVault";
import { usePrices } from "@/context/prices/PriceProvider";
import { useToast } from "@/components/ui/toast";
import { CREATOR_WALLET } from "@/lib/constants";
import { shortenAddress, formatSol, formatUsd } from "@/lib/formatting";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { CopyButton } from "@/components/ui/CopyButton";
import { CreatorEarningsCard } from "@/components/dashboard/CreatorEarningsCard";
import { BuybackVaultCard } from "@/components/dashboard/BuybackVaultCard";

export function CreatorPageClient() {
  const { walletState } = useWalletConnection();
  const { data: creatorVault } = useCreatorVault();
  const { prices } = usePrices();
  const { notify } = useToast();

  const isAuthorized =
    !!CREATOR_WALLET &&
    walletState.connected &&
    walletState.publicKey === CREATOR_WALLET;

  function handleWithdraw() {
    notify({
      title: "Withdrawal Unavailable",
      message:
        "Withdrawal requires a verified withdrawal instruction with wallet signature. This feature is not yet configured.",
      variant: "warning",
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        image={{
          src: "/branding/mulocoin-art-5.jpg",
          alt: "MuloCoin art",
          width: 322,
          height: 307,
        }}
        title="Creator Dashboard"
        subtitle="Earnings, buyback vault and creator settings for MuloCoin."
        right={
          isAuthorized ? (
            <Badge variant="green">Authorized Creator</Badge>
          ) : (
            <Badge variant="red">Restricted</Badge>
          )
        }
      />

      {!isAuthorized ? (
        <GlassCard>
          <EmptyState
            title="Creator Access Required"
            message={
              CREATOR_WALLET
                ? `This section is restricted to authorized MuloCoin administrators. Connect the creator wallet (${shortenAddress(CREATOR_WALLET)}) to continue. Currently connected: ${walletState.connected ? shortenAddress(walletState.publicKey ?? "") : "no wallet connected"}.`
                : "This section is restricted to authorized MuloCoin administrators. Connect the creator wallet to continue."
            }
          />
        </GlassCard>
      ) : (
        <>
          <div className="grid lg:grid-cols-2 gap-5">
            <CreatorEarningsCard />
            <BuybackVaultCard />
          </div>

          <GlassCard>
            <h3 className="text-sm font-bold uppercase tracking-widest mb-4">
              Withdraw Earnings
            </h3>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="muted-text text-[0.65rem] uppercase tracking-widest">
                  Withdrawable
                </p>
                <div className="flex flex-col items-end">
                  <p className="text-lg font-bold tabular-nums gold-text">
                    {creatorVault.balanceSol !== null
                      ? formatSol(creatorVault.balanceSol)
                      : "--"}
                  </p>
                  {creatorVault.balanceSol !== null && prices.solUsd !== null && (
                    <p className="text-xs muted-text tabular-nums">
                      ≈ {formatUsd(creatorVault.balanceSol * prices.solUsd)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <p className="muted-text text-[0.65rem] uppercase tracking-widest">
                  Destination
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono">
                    {shortenAddress(walletState.publicKey ?? "")}
                  </span>
                  {walletState.publicKey && (
                    <CopyButton value={walletState.publicKey} />
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-white/5">
                <Button
                  variant="gold"
                  disabled
                  onClick={handleWithdraw}
                  className="w-full"
                >
                  Withdraw Earnings
                </Button>
                <p className="text-[0.65rem] muted-text mt-2 text-center leading-relaxed">
                  Withdrawal requires a verified withdrawal instruction
                  and is unavailable until the integration is confirmed.
                </p>
              </div>
            </div>
          </GlassCard>
        </>
      )}
    </div>
  );
}
