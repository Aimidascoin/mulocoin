"use client";

import { useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/toast";
import { WalletModal } from "@/components/wallet/WalletModal";
import { CREATOR_WALLET, EXPLORER_BASE_URL } from "@/lib/constants";
import { buildMuloDbcTemplate, SOL_MINT } from "@/lib/dbc/template";
import { DBC_PROGRAM_ID } from "@/lib/dbc/types";
import { shortenAddress } from "@/lib/formatting";

type Step = "idle" | "preparing" | "signed" | "submitting" | "done";

interface PreparedData {
  serializedTxBase64: string;
  configAddress: string;
  programId: string;
  quoteMint: string;
  feeClaimer: string;
  leftoverReceiver: string;
  payer: string;
  template: {
    name: string;
    description: string;
    migrationQuoteThresholdSol: number;
    creatorTradingFeePercentage: number;
    poolCreationFeeSol: number;
    migrationFeePercentage: number;
    creatorMigrationFeePercentage: number;
    liquidity: {
      partnerPercentage: number;
      creatorPercentage: number;
      partnerPermanentLockedPercentage: number;
      creatorPermanentLockedPercentage: number;
    };
  };
  launch: {
    totalTokenSupply: number;
    percentageSupplyOnMigration: number;
    migrationQuoteThresholdSol: number;
    decimals: number;
    activationType: number;
  };
}

interface SubmitResult {
  status: string;
  signature: string;
  confirmed: boolean;
  slot: number | null;
  explorerUrl: string;
  note: string;
}

interface PreparedPoolData {
  serializedTxBase64: string;
  programId: string;
  configAddress: string;
  mintAddress: string;
  poolAddress: string;
  baseVault: string;
  quoteVault: string;
  quoteMint: string;
  payer: string;
  buyAmountSol: number;
  signers: string[];
  mustSignMint: boolean;
  metadataUri: string;
  expiryHint: string;
}

interface PoolResult extends SubmitResult {
  mintAddress?: string | null;
  configAddress?: string | null;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? "Unknown error.");
}

function mintStorageKey(configAddress: string): string {
  return `mulocoin.dbc.mint.${configAddress}`;
}

function recoverStoredMint(configAddress: string): { address: string; secretBase64: string } | null {
  try {
    const raw = localStorage.getItem(mintStorageKey(configAddress));
    if (!raw) return null;
    const keypair = Keypair.fromSecretKey(Buffer.from(raw, "base64"));
    return { address: keypair.publicKey.toBase58(), secretBase64: raw };
  } catch {
    return null;
  }
}

function configStorageKey(): string {
  return "mulocoin.dbc.config.v1";
}

function findConfigFromMintStorage(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith("mulocoin.dbc.mint.")) return key.slice("mulocoin.dbc.mint.".length);
    }
  } catch {
    // localStorage unavailable
  }
  return null;
}

function synthesizedPrepared(configAddress: string): PreparedData {
  const t = buildMuloDbcTemplate();
  return {
    serializedTxBase64: "",
    configAddress,
    programId: DBC_PROGRAM_ID,
    quoteMint: SOL_MINT,
    feeClaimer: CREATOR_WALLET,
    leftoverReceiver: CREATOR_WALLET,
    payer: "",
    template: {
      name: t.name,
      description: t.description,
      migrationQuoteThresholdSol: t.migrationQuoteThresholdSol,
      creatorTradingFeePercentage: t.creatorTradingFeePercentage,
      poolCreationFeeSol: t.poolCreationFeeSol,
      migrationFeePercentage: t.migrationFeePercentage,
      creatorMigrationFeePercentage: t.creatorMigrationFeePercentage,
      liquidity: t.liquidity,
    },
    launch: {
      totalTokenSupply: 1_000_000_000,
      percentageSupplyOnMigration: 10,
      migrationQuoteThresholdSol: 10,
      decimals: 6,
      activationType: 1,
    },
  };
}

function restoreStoredConfig(): { prepared: PreparedData; result: SubmitResult | null } | null {
  try {
    const raw = localStorage.getItem(configStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw) as { prepared?: PreparedData; result?: SubmitResult };
      if (parsed?.prepared?.configAddress && parsed?.result?.signature) {
        return { prepared: parsed.prepared, result: parsed.result };
      }
    }
    const mintConfig = findConfigFromMintStorage();
    if (mintConfig) return { prepared: synthesizedPrepared(mintConfig), result: null };
  } catch {
    // corrupted storage — fall back to idle
  }
  return null;
}

function persistConfig(prepared: PreparedData, result: SubmitResult): void {
  try {
    localStorage.setItem(configStorageKey(), JSON.stringify({ prepared, result }));
  } catch {
    // storage unavailable — in-memory state still works for this session
  }
}

const TEMPLATE_ROW = "flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className={TEMPLATE_ROW}>
      <span className="muted-text">{label}</span>
      <span className="text-right font-semibold tabular-nums">{value}</span>
    </li>
  );
}

export function LaunchPageClient() {
  const { connected, publicKey, signTransaction } = useWallet();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(false);

  const [restored] = useState(() => restoreStoredConfig());
  const [step, setStep] = useState<Step>(restored ? "done" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedData | null>(restored?.prepared ?? null);
  const [result, setResult] = useState<SubmitResult | null>(restored?.result ?? null);

  const [tokenSupply, setTokenSupply] = useState("1,000,000,000");
  const [pctOnMigration, setPctOnMigration] = useState("10");
  const [threshold, setThreshold] = useState("10");

  const [mint, setMint] = useState<{ address: string; secretBase64: string } | null>(null);
  const [poolStep, setPoolStep] = useState<Step>("idle");
  const [poolError, setPoolError] = useState<string | null>(null);
  const [poolPrepared, setPoolPrepared] = useState<PreparedPoolData | null>(null);
  const [poolResult, setPoolResult] = useState<PoolResult | null>(null);
  const [tokenName, setTokenName] = useState("");
  const [tokenSymbol, setTokenSymbol] = useState("");
  const [tokenDescription, setTokenDescription] = useState("");
  const [buyAmount, setBuyAmount] = useState("0.1");
  const poolRetriedRef = useRef(false);

  const wallet = publicKey?.toBase58();
  const feeClaimer = CREATOR_WALLET;
  const configAddress = prepared?.configAddress ?? null;

  const storedMint = configAddress ? recoverStoredMint(configAddress) : null;
  const activeMint = mint ?? storedMint;

  async function handlePrepare() {
    if (!wallet) return;
    setError(null);
    setResult(null);
    setStep("preparing");
    try {
      const supply = Number(tokenSupply.replace(/,/g, ""));
      const pct = Number(pctOnMigration);
      const sol = Number(threshold);
      if (!(supply > 0) || !(pct > 0 && pct <= 100) || !(sol > 0)) {
        throw new Error("Check the launch parameters — supply, migration share and threshold must be valid numbers.");
      }
      const res = await fetch("/api/dbc/config/prepare", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet,
          totalTokenSupply: supply,
          percentageSupplyOnMigration: pct,
          migrationQuoteThresholdSol: sol,
          decimals: 6,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: PreparedData;
        error?: string;
      } | null;
      if (!json?.success || !json.data?.serializedTxBase64) {
        throw new Error(json?.error ?? "Transaction preparation failed.");
      }
      setPrepared(json.data);
      setStep("signed");
      notify({
        title: "Config prepared",
        message: "Transaction built. Review and sign it in your wallet.",
        variant: "info",
      });
    } catch (err) {
      setStep("idle");
      setError(errorMessage(err));
      notify({ title: "Preparation failed", message: errorMessage(err), variant: "error" });
    }
  }

  async function handleSignAndSubmit() {
    if (!prepared || !wallet) return;
    setError(null);
    setStep("submitting");
    try {
      if (typeof signTransaction !== "function") {
        throw new Error("Your wallet does not support transaction signing.");
      }
      const tx = Transaction.from(Buffer.from(prepared.serializedTxBase64, "base64"));
      const signed = await signTransaction(tx);
      const signedTxBase64 = signed.serialize().toString("base64");

      const res = await fetch("/api/dbc/config/submit", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedTxBase64, wallet }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: SubmitResult;
        error?: string;
      } | null;
      if (json?.success && json.data?.signature) {
        setResult(json.data);
        setStep("done");
        if (prepared) persistConfig(prepared, json.data);
        notify({
          title: "Config created",
          message: `Signature ${json.data.signature.slice(0, 10)}…`,
          variant: "success",
        });
        return;
      }
      throw new Error(json?.error ?? "The server rejected the signed transaction.");
    } catch (err) {
      setStep("signed");
      setError(errorMessage(err));
      notify({ title: "Sign / submit failed", message: errorMessage(err), variant: "error" });
    }
  }

  function handleGenerateMint() {
    if (!configAddress) return;
    setPoolError(null);
    try {
      const keypair = Keypair.generate();
      const secretBase64 = Buffer.from(keypair.secretKey).toString("base64");
      localStorage.setItem(mintStorageKey(configAddress), secretBase64);
      setMint({ address: keypair.publicKey.toBase58(), secretBase64 });
      setPoolResult(null);
      setPoolStep("idle");
      notify({
        title: "Mint key ready",
        message: "The mint keypair is stored in this browser tab and signs the pool transaction.",
        variant: "info",
      });
    } catch (err) {
      setPoolError(errorMessage(err));
    }
  }

  async function handlePreparePool() {
    if (!configAddress || !wallet || !activeMint) return;
    setPoolError(null);
    setPoolResult(null);
    setPoolStep("preparing");
    try {
      const name = tokenName.trim();
      const symbol = tokenSymbol.trim();
      const buy = Number(buyAmount);
      if (!name || !symbol) {
        throw new Error("Pick a token name and symbol.");
      }
      if (!(buy > 0 && buy <= 5)) {
        throw new Error("First-buy amount must be between 0 and 5 SOL.");
      }
const res = await fetch("/api/dbc/pool/prepare", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            configAddress,
            wallet,
            mintAddress: activeMint.address,
            tokenName: name,
            tokenSymbol: symbol,
            description: tokenDescription.trim() || undefined,
            buyAmountSol: buy,
          }),
        });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: PreparedPoolData;
        error?: string;
      } | null;
      if (!json?.success || !json.data?.serializedTxBase64) {
        throw new Error(json?.error ?? "Pool transaction preparation failed.");
      }
      setPoolPrepared(json.data);
      setPoolStep("signed");
      notify({
        title: "Pool transaction prepared",
        message: "Sign with the mint key and your wallet, then submit.",
        variant: "info",
      });
    } catch (err) {
      setPoolStep("idle");
      setPoolError(errorMessage(err));
      notify({ title: "Pool preparation failed", message: errorMessage(err), variant: "error" });
    }
  }

  async function handleSignAndSubmitPool() {
    if (!poolPrepared || !wallet || !activeMint) return;
    setPoolError(null);
    setPoolStep("submitting");
    try {
      if (typeof signTransaction !== "function") {
        throw new Error("Your wallet does not support transaction signing.");
      }
      const tx = Transaction.from(Buffer.from(poolPrepared.serializedTxBase64, "base64"));
      const mintKeypair = Keypair.fromSecretKey(Buffer.from(activeMint.secretBase64, "base64"));
      tx.setSigners(new PublicKey(wallet), mintKeypair.publicKey);
      const walletSigned = await signTransaction(tx);
      walletSigned.partialSign(mintKeypair);
      const signedTxBase64 = walletSigned.serialize().toString("base64");

      const res = await fetch("/api/dbc/pool/submit", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signedTxBase64,
          wallet,
          mintAddress: activeMint.address,
          configAddress,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        data?: PoolResult;
        error?: string;
      } | null;
      if (json?.success && json.data?.signature) {
        setPoolResult(json.data);
        setPoolStep("done");
        notify({
          title: "Pool created",
          message: `Token + pool live. Signature ${json.data.signature.slice(0, 10)}…`,
          variant: "success",
        });
        return;
      }
      throw new Error(json?.error ?? "The server rejected the signed transaction.");
    } catch (err) {
      const message = errorMessage(err);
      const isExpired = /blockhash/i.test(message);
      if (isExpired && !poolRetriedRef.current) {
        poolRetriedRef.current = true;
        setPoolStep("idle");
        setPoolError(
          "That transaction expired before it was sent (blockhashes last ~2 minutes). Re-preparing now with a fresh blockhash — so click \"Sign & Create Pool\" and approve in your wallet as soon as it lights up."
        );
        await handlePreparePool();
        return;
      }
      setPoolStep("signed");
      setPoolError(message);
      notify({ title: "Pool sign / submit failed", message, variant: "error" });
    }
  }

  return (
    <>
      <section className="glass-card p-6 md:p-8">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest">1 · Launch Template</h2>
            <p className="text-xs muted-text mt-1">
              Anti-sniper MuloCoin Standard curve — Solana SPL, SOL-quoted, DAMM v2 migration.
            </p>
          </div>
          <Badge variant="gold">Template · Game 2</Badge>
        </div>

        <ul className="mt-4 space-y-1">
          <Row label="Migration threshold" value={`${threshold} SOL`} />
          <Row label="Trading fee" value="2% → 0.25% (30 periods · ~10 min)" />
          <Row label="Dynamic fee guard" value="On" />
          <Row label="Creator trading-fee cut" value="5%" />
          <Row label="Pool creation fee" value="0.5 SOL" />
          <Row label="Migration fee" value="1% (50 / 50 partner · creator)" />
          <Row label="Liquidity split" value="Partner 90 · Creator 0 · Lock 10%" />
          <Row label="Fee claimer" value={shortenAddress(feeClaimer)} />
          <Row label="Collect output" value="SOL (Quote)" />
        </ul>
      </section>

      <section className="glass-card p-6 md:p-8">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest">2 · Pool Config</h2>
            <p className="text-xs muted-text mt-1">
              Create the DBC template config that every token launched through Game 2 shares.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setModalOpen(true)}>
            {wallet ? shortenAddress(wallet) : "Connect Wallet"}
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-[0.65rem] uppercase tracking-widest muted-text">Total supply</span>
            <input
              className="input-dark mt-1.5"
              inputMode="numeric"
              value={tokenSupply}
              onChange={(e) => setTokenSupply(e.target.value)}
              placeholder="1,000,000,000"
            />
          </label>
          <label className="block">
            <span className="text-[0.65rem] uppercase tracking-widest muted-text">Share sold at migration (%)</span>
            <input
              className="input-dark mt-1.5"
              inputMode="numeric"
              value={pctOnMigration}
              onChange={(e) => setPctOnMigration(e.target.value)}
              placeholder="10"
            />
          </label>
          <label className="block">
            <span className="text-[0.65rem] uppercase tracking-widest muted-text">Migration threshold (SOL)</span>
            <input
              className="input-dark mt-1.5"
              inputMode="numeric"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="10"
            />
          </label>
        </div>

        {!connected && (
          <p className="mt-4 text-xs muted-text">
            Connect a wallet to prepare the config transaction. The connected wallet pays rent + the pool creation fee.
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            variant="gold"
            disabled={!wallet || step === "preparing" || step === "submitting" || step === "signed"}
            onClick={() => void handlePrepare()}
          >
            {step === "signed" ? "Config Prepared — sign to submit" : "Prepare Config Transaction"}
          </Button>
          {step === "signed" && prepared && (
            <Button variant="danger" onClick={() => void handleSignAndSubmit()}>
              Sign & Create Config
            </Button>
          )}
          {(step === "preparing" || step === "submitting") && (
            <span className="text-xs muted-text">Building transaction on-chain…</span>
          )}
        </div>

        {error && (
          <p className="mt-4 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs font-semibold text-red-300 break-words">
            {error}
          </p>
        )}

        {step === "signed" && prepared && !result && (
          <p className="mt-4 text-[0.68rem] muted-text leading-relaxed">
            Config address <span className="font-mono text-foreground/80">{shortenAddress(prepared.configAddress)}</span> ·{" "}
            The transaction is valid for ~2 minutes (blockhash expiry). Sign and submit it with the wallet above.
            Once the config is live, move to the Mint & Pool step to launch a token on it.
          </p>
        )}
      </section>

      {step === "done" && result && (
        <section className="glass-card p-6 md:p-8">
          <div className="flex items-center gap-3">
            <Badge variant="green" pulse>Created</Badge>
            <h2 className="text-sm font-bold uppercase tracking-widest">Config live on-chain</h2>
          </div>
          <ul className="mt-4 space-y-1">
            {prepared && <Row label="Config address" value={prepared.configAddress} />}
            <Row label="Signature" value={`${result.signature.slice(0, 18)}…`} />
            <Row label="Network" value="solana mainnet-beta" />
            <Row label="Confirmations" value={result.confirmed ? `confirmed${result.slot ? ` · slot ${result.slot}` : ""}` : "pending"} />
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href={result.explorerUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost text-xs">
              View on Solana Explorer
            </a>
            <a
              href={`${EXPLORER_BASE_URL}/address/${prepared?.configAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost text-xs"
            >
              View Config Account
            </a>
          </div>
          <p className="mt-4 text-[0.68rem] muted-text leading-relaxed">{result.note}</p>
        </section>
      )}

      {step === "done" && prepared && (
        <>
          <section className="glass-card p-6 md:p-8">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-widest">3 · Mint Key</h2>
                <p className="text-xs muted-text mt-1">
                  The mint address is chosen here; the Meteora program creates the account and mints the full 1B supply
                  atomically inside the pool instruction.
                </p>
              </div>
              <Badge variant="gray">Offline signer</Badge>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                variant="gold"
                disabled={!!activeMint || poolStep === "submitting"}
                onClick={handleGenerateMint}
              >
                {activeMint ? "Mint key ready" : "Generate Mint Key"}
              </Button>
              {activeMint && (
                <>
                  <code className="rounded-lg bg-white/[0.04] border border-white/10 px-3 py-1.5 text-xs font-mono">
                    {shortenAddress(activeMint.address)}
                  </code>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void navigator.clipboard?.writeText(activeMint.address)}
                  >
                    Copy
                  </Button>
                </>
              )}
            </div>

            <p className="mt-4 text-[0.68rem] muted-text leading-relaxed">
              The mint keypair is generated in your browser and stored locally for this config (
              <span className="font-mono text-foreground/70">{mintStorageKey(prepared.configAddress)}</span>). It is not
              a funds key — after the pool launches, the mint authority is consumed on-chain and the keypair becomes
              useless. Do not clear this browser&apos;s storage before signing the pool transaction.
            </p>
          </section>

          <section className="glass-card p-6 md:p-8">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-widest">4 · Launch Pool</h2>
                <p className="text-xs muted-text mt-1">
                  One transaction creates the mint, metadata, vaults, mints supply into the curve, and executes your
                  first buy.
                </p>
              </div>
              <Badge variant="green">final step</Badge>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[0.65rem] uppercase tracking-widest muted-text">Token name</span>
                <input
                  className="input-dark mt-1.5"
                  maxLength={32}
                  value={tokenName}
                  onChange={(e) => setTokenName(e.target.value)}
                  placeholder="My Community Coin"
                />
              </label>
              <label className="block">
                <span className="text-[0.65rem] uppercase tracking-widest muted-text">Token symbol</span>
                <input
                  className="input-dark mt-1.5"
                  maxLength={10}
                  value={tokenSymbol}
                  onChange={(e) => setTokenSymbol(e.target.value.toUpperCase())}
                  placeholder="MCC"
                />
              </label>
              <label className="block md:col-span-2">
                <span className="text-[0.65rem] uppercase tracking-widest muted-text">Description</span>
                <textarea
                  className="input-dark mt-1.5 min-h-[72px] resize-y"
                  value={tokenDescription}
                  onChange={(e) => setTokenDescription(e.target.value)}
                  placeholder="What makes this token worth holding?"
                />
              </label>
              <label className="block">
                <span className="text-[0.65rem] uppercase tracking-widest muted-text">Your first buy (SOL)</span>
                <input
                  className="input-dark mt-1.5"
                  inputMode="decimal"
                  value={buyAmount}
                  onChange={(e) => setBuyAmount(e.target.value)}
                  placeholder="0.1"
                />
              </label>
              <div className="flex items-end">
                <p className="text-[0.68rem] muted-text leading-relaxed pb-1">
                  Total SOL needed ≈ 0.5 pool creation fee + mint/metadata rent + your first buy + tiny transaction fee.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                variant="gold"
                disabled={!activeMint || !wallet || poolStep === "preparing" || poolStep === "submitting" || poolStep === "signed"}
                onClick={() => void handlePreparePool()}
              >
                {poolStep === "signed" ? "Pool Prepared — sign to submit" : "Prepare Pool Transaction"}
              </Button>
              {poolStep === "signed" && poolPrepared && (
                <Button variant="danger" onClick={() => void handleSignAndSubmitPool()}>
                  Sign & Create Pool
                </Button>
              )}
              {(poolStep === "preparing" || poolStep === "submitting") && (
                <span className="text-xs muted-text">Building transaction on-chain…</span>
              )}
              {!activeMint && (
                <span className="text-xs muted-text">Generate the mint key first (Step 3).</span>
              )}
            </div>

            {poolError && (
              <p className="mt-4 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs font-semibold text-red-300 break-words">
                {poolError}
              </p>
            )}

            {poolStep === "signed" && poolPrepared && !poolResult && (
              <p className="mt-4 text-[0.68rem] muted-text leading-relaxed">
                Mint{" "}
                <span className="font-mono text-foreground/80">{shortenAddress(poolPrepared.mintAddress)}</span> · pool{" "}
                <span className="font-mono text-foreground/80">{shortenAddress(poolPrepared.poolAddress)}</span> · first
                buy {poolPrepared.buyAmountSol} SOL. The transaction is valid for ~2 minutes. Sign it with the mint key
                (automatic) and approve it in your wallet, then submit.
              </p>
            )}

            {poolStep === "done" && poolResult && poolPrepared && (
              <div className="mt-5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-4">
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                  Token + pool are live
                </p>
                <ul className="mt-3 space-y-1">
                  <Row label="Mint" value={poolPrepared.mintAddress} />
                  <Row label="Pool" value={poolPrepared.poolAddress} />
                  <Row label="Config" value={poolPrepared.configAddress} />
                  <Row label="Signature" value={`${poolResult.signature.slice(0, 18)}…`} />
                  <Row label="Confirmations" value={poolResult.confirmed ? "confirmed" : "pending"} />
                </ul>
                <div className="mt-4 flex flex-wrap gap-3">
                  <a href={poolResult.explorerUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost text-xs">
                    View Transaction
                  </a>
                  <a
                    href={`${EXPLORER_BASE_URL}/address/${poolPrepared.mintAddress}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost text-xs"
                  >
                    View Mint
                  </a>
                  <a
                    href={`${EXPLORER_BASE_URL}/address/${poolPrepared.poolAddress}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost text-xs"
                  >
                    View Pool
                  </a>
                </div>
                <p className="mt-4 text-[0.68rem] muted-text leading-relaxed">{poolResult.note}</p>
              </div>
            )}
          </section>
        </>
      )}

      <section className="rounded-2xl border border-white/5 bg-white/[0.02] px-6 md:px-10 py-8">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.35em] text-gold-strong">How Game 2 Works</p>
        <div className="mt-4 grid gap-4 text-xs muted-text leading-relaxed md:grid-cols-3">
          <p>
            <span className="text-foreground font-semibold">1 · Config.</span> The launchpad prepares a Meteora DBC
            config and signs the config keypair server-side. You approve the wallet (fee-payer) signature — the config
            is created on-chain.
          </p>
          <p>
            <span className="text-foreground font-semibold">2 · Mint & pool.</span> A single
            <span className="text-foreground"> createPoolWithFirstBuy</span> transaction mints your full supply into the
            curve, reads off the curve with your first buy, and opens trading. You sign with the mint key (local) and
            your wallet.
          </p>
          <p>
            <span className="text-foreground font-semibold">3 · Migration.</span> At the SOL threshold the pool migrates
            to a DAMM v2 pool on Meteora automatically. Part of the LP is permanently locked, and 1% of the migrated
            quote is paid as the migration fee.
          </p>
        </div>
        <p className="mt-5 text-[0.65rem] muted-text leading-relaxed max-w-4xl">
          The payer wallet only needs enough SOL to cover the pool-creation fee (0.5 SOL), mint/metadata rent, the first
          buy, and transaction fees. There is no Meteora partnership gate — the fee claimer (
          <span className="font-mono text-foreground/70">{shortenAddress(feeClaimer)}</span>) is simply where partner
          fees are sent. This dashboard only prepares, signs and broadcasts transactions; all on-chain behavior is
          governed by the Meteora DBC smart contract.
        </p>
      </section>

      <WalletModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}