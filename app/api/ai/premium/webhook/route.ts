import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getPremiumWallet } from "@/lib/premium/auth";
import { isDiscordWebhookUrl } from "@/lib/premium/delivery";
import {
  hasUserWebhook,
  removeUserWebhook,
  sendWatchlistDigest,
  setUserWebhook,
} from "@/services/premium/alert-delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Per-wallet Discord webhook for watchlist alert delivery.
 * The URL is a secret: it is write-only here and never returned.
 */

function parseWallet(raw: string | null | unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    return new PublicKey(raw).toBase58();
  } catch {
    return null;
  }
}

function premiumRequired() {
  return NextResponse.json(
    {
      success: false,
      error: "SOLMINER Pro entitlement required for this wallet.",
      premiumRequired: true,
      data: null,
    },
    { status: 403 }
  );
}

function storageUnavailable() {
  return NextResponse.json(
    { success: false, error: "Webhook storage is unavailable.", data: null },
    { status: 503 }
  );
}

export async function GET(request: Request) {
  const address = parseWallet(new URL(request.url).searchParams.get("wallet"));
  if (!address) {
    return NextResponse.json(
      { success: false, error: "A valid wallet query param is required.", data: null },
      { status: 400 }
    );
  }
  if (getPremiumWallet(request) !== address) return premiumRequired();
  const configured = await hasUserWebhook(address).catch(() => false);
  return NextResponse.json({
    success: true,
    data: { wallet: address, configured },
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    wallet?: unknown;
    url?: unknown;
  } | null;
  const address = parseWallet(body?.wallet);
  if (!address) {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required.", data: null },
      { status: 400 }
    );
  }
  if (getPremiumWallet(request) !== address) return premiumRequired();

  const url = typeof body?.url === "string" ? body.url.trim() : "";
  if (!isDiscordWebhookUrl(url)) {
    return NextResponse.json(
      {
        success: false,
        error: "Invalid Discord webhook URL. Expected https://discord.com/api/webhooks/<id>/<token>.",
        data: null,
      },
      { status: 400 }
    );
  }
  const saved = await setUserWebhook(address, url).catch(() => false);
  if (!saved) return storageUnavailable();
  // Digest recent matching alerts immediately (best-effort: a failed
  // digest never fails the save).
  const digest = await sendWatchlistDigest(address).catch(() => ({
    sent: false,
    count: 0,
    status: null,
  }));
  return NextResponse.json({
    success: true,
    data: {
      wallet: address,
      configured: true,
      digestSent: digest.sent,
      digestCount: digest.count,
    },
  });
}

export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    wallet?: unknown;
  } | null;
  const address = parseWallet(body?.wallet);
  if (!address) {
    return NextResponse.json(
      { success: false, error: "A valid wallet address is required.", data: null },
      { status: 400 }
    );
  }
  if (getPremiumWallet(request) !== address) return premiumRequired();
  const removed = await removeUserWebhook(address).catch(() => false);
  if (!removed) return storageUnavailable();
  return NextResponse.json({
    success: true,
    data: { wallet: address, configured: false },
  });
}
