import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { Resvg } from "@resvg/resvg-js";
import { MULOCOIN } from "@/lib/mulocoin";
import { MULO_MINT } from "@/lib/constants";
import { readBondingCurve } from "@/lib/trading/pumpfun/curve";
import { getServerConnection } from "@/services/solana/server";
import { fetchRecentTrades } from "@/services/trades/feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GOLD = "#D4AF37";
const BG_DARK = "#0b0b10";
const BG_CARD = "#12121a";
const TEXT_MUTED = "#8b8b96";
const TEXT_FG = "#f5f5f7";
const GREEN = "#34d399";

function escapeXml(value: string | number): string {
  return String(value).replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      case '"':
        return "&quot;";
      default:
        return c;
    }
  });
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "png" ? "png" : "svg";
    const [curve, trades] = await Promise.all([
      readBondingCurve(getServerConnection(), new PublicKey(MULO_MINT)),
      fetchRecentTrades(),
    ]);

    if (!curve.state) {
      return NextResponse.json(
        { success: false, error: "Bonding curve not found." },
        { status: 503 }
      );
    }

    const currentSol = Number(curve.state.virtualSolReserves) / 1e9;
    const targetSol = MULOCOIN.graduationTargetSol;
    const progressPct = Math.min(
      100,
      Math.max(0, (currentSol / targetSol) * 100)
    );
    const tradesCount = trades.trades.length;

    const width = 1080;
    const height = 480;
    const padX = 56;
    const barWidth = width - padX * 2;
    const barY = 268;
    const barHeight = 34;
    const fillWidth = Math.max(0, (progressPct / 100) * barWidth);

    const shortMint = `${MULOCOIN.mint.slice(0, 6)}...${MULOCOIN.mint.slice(-6)}`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${BG_CARD}"/>
      <stop offset="100%" stop-color="${BG_DARK}"/>
    </linearGradient>
    <linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${GOLD}"/>
      <stop offset="100%" stop-color="#f0d778"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" rx="28" fill="${BG_DARK}"/>
  <rect x="8" y="8" width="${width - 16}" height="${height - 16}" rx="22" fill="url(#bgGrad)" stroke="rgba(212,175,55,0.35)" stroke-width="2"/>

  <text x="${padX}" y="84" font-family="Arial, Helvetica, sans-serif" font-size="42" font-weight="bold" fill="${TEXT_FG}">MuloCoin <tspan fill="${GOLD}">$MULO</tspan></text>
  <text x="${padX}" y="128" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="${TEXT_MUTED}">Bonding curve progress&#160;&#8226;&#160;live on-chain</text>

  <rect x="${padX}" y="${barY}" width="${barWidth}" height="${barHeight}" rx="17" fill="#20202b"/>
  <rect x="${padX}" y="${barY}" width="${fillWidth}" height="${barHeight}" rx="17" fill="url(#goldGrad)"/>
  <text x="${padX + 20}" y="${barY + 24}" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="bold" fill="${BG_DARK}">${escapeXml(
      Number(progressPct.toFixed(1))
    )}%</text>
  <text x="${width - padX}" y="${barY + 24}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="bold" fill="${TEXT_FG}">${escapeXml(
      Number(currentSol.toFixed(2))
    )} / ${escapeXml(targetSol)} SOL</text>

  <text x="${padX}" y="372" font-family="Arial, Helvetica, sans-serif" font-size="24" fill="${TEXT_FG}">
    <tspan fill="${GREEN}">${formatCompact(tradesCount)}</tspan><tspan fill="${TEXT_MUTED}"> all-time trades&#160;&#160;&#8226;&#160;&#160;every trade visible since inception</tspan>
  </text>
  <text x="${padX}" y="416" font-family="Arial, Helvetica, sans-serif" font-size="20" fill="${TEXT_MUTED}">Contract: <tspan fill="${TEXT_FG}">${escapeXml(
      shortMint
    )}</tspan> &#160;&#8226;&#160; no presale &#160;&#8226;&#160; verify at mulocoin.online/verify</text>
</svg>`;

    if (format === "png") {
      try {
        const resvg = new Resvg(svg, {
          fitTo: { mode: "original" },
          background: "#0b0b10",
        });
        const pngBuffer = new Uint8Array(resvg.render().asPng());
        return new Response(pngBuffer, {
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          },
        });
      } catch (err) {
        console.error("progress-card resvg error:", err);
        const cause =
          err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        throw new Error(`PNG rasterization failed. ${cause}`);
      }
    }

    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Card generation failed.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 503 }
    );
  }
}