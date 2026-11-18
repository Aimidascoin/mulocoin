import { assertServerOnly } from "@/lib/server-safe";
import { Connection } from "@solana/web3.js";

assertServerOnly();

let connection: Connection | null = null;

export function getServerRpcUrls(): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();

  const configured = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim();
  if (configured) {
    urls.push(configured);
    seen.add(configured);
  }

  const heliusKey = process.env.HELIUS_API_KEY?.trim();
  const helius = heliusKey
    ? `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey)}`
    : null;
  if (helius && !seen.has(helius)) {
    urls.push(helius);
    seen.add(helius);
  }

  const fallback = "https://api.mainnet-beta.solana.com";
  if (!seen.has(fallback)) urls.push(fallback);

  const publicnode = "https://solana-rpc.publicnode.com";
  if (!seen.has(publicnode)) urls.push(publicnode);

  return urls;
}

const RPC_TIMEOUT_MS = 20_000;

let preferredUrl: string | null = null;

function orderUrls(urls: string[]): string[] {
  if (!preferredUrl) return urls;
  const idx = urls.indexOf(preferredUrl);
  if (idx <= 0) return urls;
  return [urls[idx], ...urls.slice(0, idx), ...urls.slice(idx + 1)];
}

/**
 * Some public RPCs answer HTTP 200 with a well-formed but empty payload instead
 * of erroring — `getSignaturesForAddress` against solana-rpc.publicnode.com
 * returns `result: []` for accounts that plainly have history. Treating "2xx"
 * as success pins the connection to that endpoint forever, so the caller sees
 * "no trades" instead of a transport failure. Judge the payload too.
 */
export async function rpcResultUnusable(response: Response): Promise<boolean> {
  let body: unknown;
  try {
    body = await response.clone().json();
  } catch {
    return false;
  }
  if (!body || typeof body !== "object") return false;

  const { error, result } = body as { error?: unknown; result?: unknown };
  if (error != null) return true;
  if (result === null || result === undefined) return true;
  if (Array.isArray(result) && result.length === 0) return true;
  return false;
}

export async function resilientFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const urls = orderUrls(getServerRpcUrls());
  let lastError: unknown = null;
  let lastResponse: Response | null = null;

  for (let pass = 0; pass < 3; pass++) {
    for (const url of urls) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), RPC_TIMEOUT_MS);
      try {
        const response = await fetch(
          new Request(url, init as RequestInit),
          { signal: controller.signal }
        );
        clearTimeout(timeout);

        if (response.ok && !(await rpcResultUnusable(response))) {
          preferredUrl = url;
          return response;
        }

        lastResponse = response;
        lastError = new Error(`RPC ${response.status} from ${url}`);
      } catch (err) {
        clearTimeout(timeout);
        lastError = err;
      }
    }
  }

  if (lastResponse) return lastResponse;
  throw lastError ?? new Error("All Solana RPC endpoints are unreachable.");
}

export function resetPreferredRpcUrl(): void {
  preferredUrl = null;
}

export function getServerConnection(): Connection {
  if (!connection) {
    connection = new Connection(getServerRpcUrls()[0], {
      commitment: "confirmed",
      fetch: resilientFetch,
      // web3.js otherwise retries a 429 five times with exponential backoff on
      // top of resilientFetch's own rotation, turning one rate limit into a
      // 45-100s request. Rotation is handled here, so fail fast instead.
      disableRetryOnRateLimit: true,
    });
  }
  return connection;
}