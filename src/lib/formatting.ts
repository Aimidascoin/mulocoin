export function shortenAddress(address: string, chars = 4): string {
  if (!address) return "";
  if (address.length <= chars * 2 + 1) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export function formatNumber(
  value: number | null | undefined,
  digits = 2
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "--";
  }
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "--";
  }
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatUsd(
  value: number | null | undefined,
  opts: { compact?: boolean; sign?: boolean } = {}
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "--";
  }
  const abs = Math.abs(value);
  if (abs < 0.01 && abs > 0) {
    // Sub-cent values (e.g. MULO's price) must render micros, not blank.
    const digits = formatNumber(value, abs < 0.0001 ? 8 : abs < 0.001 ? 6 : 4).replace(
      /\.?0+$/,
      ""
    );
    const formatted = `$${digits}`;
    return opts.sign && value > 0 ? `+${formatted}` : formatted;
  }
  const formatted = opts.compact
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(value)
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: abs >= 100 ? 2 : 4,
      }).format(value);
  return opts.sign && value > 0 ? `+${formatted}` : formatted;
}

export function formatSol(
  value: number | null | undefined,
  opts: { compact?: boolean; sign?: boolean } = {}
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "--";
  }
  const formatted = opts.compact
    ? `${formatCompact(value)} SOL`
    : `${formatNumber(value, value >= 1000 ? 2 : 4)} SOL`;
  return opts.sign && value > 0 ? `+${formatted}` : formatted;
}

export function formatPercent(
  value: number | null | undefined,
  digits = 2
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "--";
  }
  return `${formatNumber(value, digits)}%`;
}

export function formatMulo(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "--";
  }
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${formatNumber(value / 1_000_000, 2)}M`;
  if (abs >= 1_000) return `${formatNumber(value / 1_000, 2)}K`;
  return formatNumber(value, 2);
}

export function formatSolShort(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "--";
  }
  const abs = Math.abs(value);
  let digits: number;
  if (abs >= 0.01) digits = 4;
  else if (abs >= 0.001) digits = 6;
  else if (abs >= 0.000001) digits = 9;
  else if (abs >= 1e-9) digits = 12;
  else digits = 15;
  let formatted = formatNumber(value, digits);
  if (formatted.includes(".")) {
    formatted = formatted.replace(/\.?0+$/, "");
  }
  return `${formatted} SOL`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function formatRelativeTime(timestamp: number | null): string {
  if (!timestamp) return "--";
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds} sec ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function fromBaseUnits(
  amount: number | bigint | null | undefined,
  decimals: number
): number {
  if (amount === null || amount === undefined) return 0;
  const value = typeof amount === "bigint" ? Number(amount) : amount;
  if (Number.isNaN(value)) return 0;
  return value / 10 ** decimals;
}

export function isSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}`;
}

export function explorerAccountUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}`;
}

export function explorerTokenUrl(mint: string): string {
  return `https://explorer.solana.com/address/${mint}`;
}