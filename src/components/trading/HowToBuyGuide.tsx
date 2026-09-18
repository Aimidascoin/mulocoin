"use client";

import { useState } from "react";

interface Step {
  n: number;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    n: 1,
    title: "Connect your wallet",
    body: "Go to the official MuloCoin website — www.mulocoin.online — and click CONNECT WALLET. Choose your supported Solana wallet, such as Phantom, Solflare or another compatible wallet.",
  },
  {
    n: 2,
    title: "Approve the wallet connection",
    body: "Your wallet may open separately or display a connection request. Review the request and approve it to connect your wallet to MuloCoin.",
  },
  {
    n: 3,
    title: "Choose how much MULO to buy",
    body: "In the TRADE section, enter the amount of SOL you want to spend. The interface shows the MULO you are expected to receive at the current market and bonding-curve conditions. Review it carefully.",
  },
  {
    n: 4,
    title: "Click BUY MULO",
    body: "When you are happy with the amount, click BUY MULO. The transaction is then prepared for your connected wallet.",
  },
  {
    n: 5,
    title: "Review the transaction in your wallet",
    body: "Your wallet shows a transaction approval request with the SOL being spent, the MULO you are buying, network fees, and the destination. Only approve if everything looks correct.",
  },
  {
    n: 6,
    title: "Approve the purchase",
    body: "Click APPROVE, CONFIRM or the equivalent button in your wallet. Your wallet signs the transaction and submits it to the Solana network. Wait for it to complete.",
  },
  {
    n: 7,
    title: "Check your $MULO",
    body: "Once confirmed, verify your MULO balance in your wallet and the Portfolio/Trade section. Your purchase is recorded on-chain and verifiable on the Solana blockchain.",
  },
];

export function HowToBuyGuide() {
  const [open, setOpen] = useState(true);

  return (
    <div
      id="how-to-buy"
      className="rounded-2xl border border-emerald-400/30 bg-emerald-950/20 overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-4 px-5 py-3.5 text-left"
      >
        <span className="text-sm font-bold text-emerald-300 tracking-[0.18em]">
          HOW TO BUY $MULO
        </span>
        <span className="flex items-center gap-2 text-xs text-emerald-300/70">
          {open ? "Hide" : "Show"}
          <span
            aria-hidden
            className={`inline-block transition-transform ${open ? "rotate-180" : ""}`}
          >
            ▾
          </span>
        </span>
      </button>

      {open && (
        <div className="px-5 pb-5">
          <p className="text-[0.78rem] muted-text leading-relaxed max-w-3xl">
            Buying MULO is simple. Follow these steps carefully and always make
            sure you are using the official MuloCoin website.
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.n}
                className="rounded-xl border border-white/5 bg-white/[0.03] px-3.5 py-3"
              >
                <p className="text-[0.6rem] font-bold uppercase tracking-[0.22em] text-emerald-300">
                  Step {step.n}
                </p>
                <h4 className="mt-1 text-xs font-bold text-foreground">
                  {step.title}
                </h4>
                <p className="mt-1 text-[0.72rem] muted-text leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2.5 text-[0.72rem] leading-relaxed text-amber-200/90">
            IMPORTANT: Connecting your wallet does not give MuloCoin access to
            your private keys or seed phrase. Never give your seed phrase or
            private key to anyone.
          </div>
        </div>
      )}
    </div>
  );
}