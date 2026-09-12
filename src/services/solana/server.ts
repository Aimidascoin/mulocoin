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

async function resilientFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const urls = getServerRpcUrls();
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

        if (response.ok) return response;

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

export function getServerConnection(): Connection {
  if (!connection) {
    connection = new Connection(getServerRpcUrls()[0], {
      commitment: "confirmed",
      fetch: resilientFetch,
    });
  }
  return connection;
}