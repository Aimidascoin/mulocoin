import { assertServerOnly } from "@/lib/server-safe";

assertServerOnly();

export function getHeliusApiKey(): string {
  return process.env.HELIUS_API_KEY ?? "";
}

export function getHeliusRpcUrl(): string {
  const key = getHeliusApiKey();
  return key
    ? `https://mainnet.helius-rpc.com/?api-key=${key}`
    : "";
}

export async function heliusRpc<T = unknown>(
  method: string,
  params: Record<string, unknown>
): Promise<T> {
  const url = getHeliusRpcUrl();
  if (!url) {
    throw new Error("HELIUS_API_KEY is not configured on the server");
  }
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: `mulocoin-${method}`,
      method,
      params,
    }),
    cache: "no-store",
  });
  const data = (await response.json()) as {
    result?: T;
    error?: { message?: string };
  };
  if (!response.ok || data.error) {
    throw new Error(data.error?.message ?? `Helius ${method} failed`);
  }
  return data.result as T;
}