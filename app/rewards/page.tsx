import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPageMetadata } from "@/lib/seo";
import { RewardsSection } from "@/components/rewards/RewardsSection";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  DAILY_POOL_CAP,
  QUESTS,
  REFERRAL_POINTS,
  WALLET_DAILY_CAP,
} from "@/lib/rewards/quests";

export const metadata: Metadata = buildPageMetadata({
  title: "Rewards — MuloCoin",
  description:
    "Exactly how MULO points work: three quests, daily caps, message-signature claims, a referral bonus and treasury redemption after graduation. No yield, no mining.",
  path: "/rewards",
});

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-[0.7rem] font-bold text-gold-strong">
        {n}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <div className="mt-1 muted-text text-xs leading-relaxed">{children}</div>
      </div>
    </li>
  );
}

export default function RewardsPage() {
  return (
    <div className="space-y-8 md:space-y-12">
      <RewardsSection />

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground">How rewards work</h2>
        <p className="mt-1 muted-text text-xs leading-relaxed">
          These are the configured rules, not a promise of payment. Points are a ledger
          record — not tokens, not transferable, and redeemable only after graduation.
          If the ledger is not connected in this deployment, claims stay closed and
          the terminal above says so.
        </p>

        <ol className="mt-5 space-y-5">
          <Step n={1} title="Complete a quest">
            <p>Three quests are defined. Each pays a fixed number of points:</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {QUESTS.map((quest) => (
                <div key={quest.id} className="rounded-xl border border-white/5 bg-black/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">{quest.title}</p>
                    <span className="text-xs font-bold text-gold-strong">+{quest.points}</span>
                  </div>
                  <p className="mt-1 text-[0.7rem] leading-relaxed muted-text">{quest.description}</p>
                  <p className="mt-2 text-[0.62rem] uppercase tracking-widest muted-text">
                    {quest.frequency === "daily" ? "Once per UTC day" : "Once ever"}
                    {" · "}
                    {quest.verify === "hold-mulo"
                      ? `on-chain balance ≥ ${(quest.minMulo ?? 0).toLocaleString()} MULO`
                      : quest.verify === "buy-tx"
                        ? "confirmed buy tx signature"
                        : "one click"}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-2">
              The buy proof is checked on-chain: your wallet must have paid for a
              confirmed, successful transaction that spent SOL and left you holding
              more MULO. Proofs older than 90 days or already used are rejected.
            </p>
          </Step>

          <Step n={2} title="Sign a message — never a transaction">
            <p>
              The site issues a one-time challenge and your wallet signs it. That is a
              message signature, not a transfer: no SOL or MULO leaves your wallet, no
              gas is paid, and no token approval is granted. A captured signature cannot
              be replayed.
            </p>
          </Step>

          <Step n={3} title="Points accrue inside hard caps">
            <p>
              One wallet can earn at most {WALLET_DAILY_CAP.toLocaleString()} points per UTC day,
              and the whole pool at most {DAILY_POOL_CAP.toLocaleString()} points per day. Daily
              quests reset at 00:00 UTC. The caps are enforced when the claim is written,
              so a full pool cannot be over-issued.
            </p>
          </Step>

          <Step n={4} title="Refer a friend (optional)">
            <p>
              Enter a wallet address on your first claim. When you make your
              first claim, that referrer receives +{REFERRAL_POINTS} points,
              subject to the same caps. The referrer is locked on your first
              claim and cannot be changed later.
            </p>
          </Step>

          <Step n={5} title="Redeem after graduation">
            <p>
              Redemption opens only when the pump.fun bonding curve reports complete. You
              sign another message to request your full point balance; the operator then
              sends MULO from the public treasury wallet and records the payout. One
              request per wallet at a time — if it is cancelled, your points are returned
              automatically. The live conversion rate appears in the Redemption box
              in the terminal above; this page promises no rate.
            </p>
          </Step>
        </ol>
      </GlassCard>

      <GlassCard>
        <h2 className="text-lg font-bold text-foreground">What this is not</h2>
        <ul className="mt-3 space-y-2 muted-text text-xs leading-relaxed">
          <li>• Not yield, staking rewards, mining, or a guaranteed return.</li>
          <li>• Not a token. Points cannot be transferred, sold or withdrawn before graduation.</li>
          <li>
            • Not an automatic on-chain claim: payout is sent by the operator from the
            treasury wallet, not minted or sent by this website.
          </li>
          <li>• If the ledger is not connected in this deployment, no points exist yet and claim buttons stay closed — the terminal above shows the live state.</li>
        </ul>
      </GlassCard>

      <p className="text-center text-[0.65rem] muted-text uppercase tracking-widest font-mono">
        points now · mulo after graduation · no yield · no mining
      </p>
    </div>
  );
}
