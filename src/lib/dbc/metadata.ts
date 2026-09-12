/**
 * Server-side helpers for the token metadata JSON that gets baked into the
 * Metaplex metadata account at pool creation time (the `uri` field of
 * `createPoolWithFirstBuy`). The metadata is stored nowhere — it is served
 * on-the-fly by `app/api/dbc/metadata/route.ts` from the launch identity.
 */

export const TOKEN_NAME_MAX = 32;
export const TOKEN_SYMBOL_MAX = 10;
export const DEFAULT_METADATA_IMAGE = "/mulocoin-community-coin.jpg";

/**
 * Canonical descriptions for known launches. Long descriptions cannot ride in
 * the metadata URI (it would push the pool transaction over the 1232-byte wire
 * limit), so the launch identity is kept short on-chain and the full
 * description is resolved here when the metadata JSON is fetched.
 */
const LAUNCH_DESCRIPTIONS: Record<string, string> = {
  "mulo vault|muva":
    "Mulo Vault (MUVA) is MuloCoin's treasury and ecosystem token, launched through Meteora DBC with a fixed 1 billion token supply. MUVA uses a dynamic bonding curve with automatic migration at the configured market-cap threshold. Defined swap and creation fees contribute to the MuloCoin treasury, supporting continued ecosystem development and future initiatives.",
};

export function resolveLaunchDescription(tokenName: string, tokenSymbol: string) {
  const key = `${tokenName.trim().toLowerCase()}|${tokenSymbol.trim().toLowerCase()}`;
  return LAUNCH_DESCRIPTIONS[key];
}

export interface TokenMetadataInput {
  name: string;
  symbol: string;
  description?: string;
  image?: string;
  website?: string;
  twitter?: string;
  telegram?: string;
}

export function validateLaunchIdentity(input: {
  tokenName?: string | null;
  tokenSymbol?: string | null;
}): string | null {
  const name = (input.tokenName ?? "").trim();
  const symbol = (input.tokenSymbol ?? "").trim();
  if (!name) return "A token name is required.";
  if (name.length > TOKEN_NAME_MAX) {
    return `Token name must be ${TOKEN_NAME_MAX} characters or fewer (Metaplex limit).`;
  }
  if (!symbol) return "A token symbol is required.";
  if (symbol.length > TOKEN_SYMBOL_MAX) {
    return `Token symbol must be ${TOKEN_SYMBOL_MAX} characters or fewer.`;
  }
  if (!/^[A-Za-z0-9]+$/.test(symbol)) {
    return "Token symbol may only contain letters and numbers.";
  }
  return null;
}

/** Metaplex token-metadata JSON served from `/api/dbc/metadata`. */
export function buildTokenMetadata(input: TokenMetadataInput) {
  const name = input.name.trim();
  const symbol = input.symbol.trim();
  const description = (input.description ?? "").trim();
  const image = (input.image ?? DEFAULT_METADATA_IMAGE).trim();
  const website = (input.website ?? "").trim();
  const twitter = (input.twitter ?? "").trim();
  const telegram = (input.telegram ?? "").trim();

  return {
    name,
    symbol,
    description,
    image,
    external_url: website,
    twitter,
    telegram,
    website,
    seller_fee_basis_points: 0,
    attributes: [],
    extensions: { website, twitter, telegram },
    properties: {
      category: "community",
      creators: [],
      files: image ? [{ uri: image, type: "image/jpeg" }] : [],
    },
  };
}

/** Absolute URL for the on-the-fly metadata endpoint used as the launch URI. */
export function buildTokenMetadataUri(
  baseUrl: string,
  input: TokenMetadataInput
): string {
  const url = new URL("/api/dbc/metadata", baseUrl);
  url.searchParams.set("token_name", input.name.trim());
  url.searchParams.set("token_symbol", input.symbol.trim());
  if (input.description) url.searchParams.set("description", input.description.trim());
  if (input.image) url.searchParams.set("image", input.image.trim());
  if (input.website) url.searchParams.set("website", input.website.trim());
  if (input.twitter) url.searchParams.set("twitter", input.twitter.trim());
  if (input.telegram) url.searchParams.set("telegram", input.telegram.trim());
  return url.toString();
}

/** Derive a stable public origin for metadata URLs from an incoming request. */
export function getPublicBaseUrl(request: Request): string {
  const envBase =
    process.env.SITE_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envBase) return envBase.replace(/\/+$/, "");

  const proto = request.headers.get("x-forwarded-proto") || request.headers.get("proto");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (host) return `${proto === "http" ? "http" : "https"}://${host}`;

  return "https://www.mulocoin.online";
}

/** Cap + validate a first-buy amount in SOL (must be a positive number). */
export function validateBuyAmountSol(value: unknown): number | null {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 5) {
    return null;
  }
  return Math.round(amount * 1e9) / 1e9;
}

/** Convert a SOL amount to lamports for the SDK's `buyAmount` (BN input). */
export function solToLamportsNumber(sol: number): number {
  return Math.round(sol * 1e9);
}