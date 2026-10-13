import { NextResponse } from "next/server";
import { Resvg } from "@resvg/resvg-js";
import { fetchOgDaily } from "@/lib/og-data";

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

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "svg" ? "svg" : "png";
    const d = await fetchOgDaily();

    const width = 1200;
    const height = 630;
    const padX = 64;
    const barWidth = width - padX * 2;
    const barY = 330;
    const barHeight = 30;
    const fillWidth = Math.max(0, (Math.min(100, d.curvePct) / 100) * barWidth);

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
  <rect width="${width}" height="${height}" fill="${BG_DARK}"/>
  <rect x="8" y="8" width="${width - 16}" height="${height - 16}" rx="22" fill="url(#bgGrad)" stroke="rgba(212,175,55,0.35)" stroke-width="2"/>

  <text x="${padX}" y="92" font-family="Arial, Helvetica, sans-serif" font-size="40" font-weight="bold" fill="${TEXT_FG}">MuloCoin <tspan fill="${GOLD}">$MULO</tspan></text>
  <text x="${padX}" y="132" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="${TEXT_MUTED}">Daily snapshot &#160;&#8226;&#160; ${escapeXml(d.date)} &#160;&#8226;&#160; live on-chain</text>

  <text x="${padX}" y="222" font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="bold" fill="${TEXT_FG}">${escapeXml(d.priceUsd)}</text>
  <text x="${padX}" y="262" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="${TEXT_MUTED}">${escapeXml(d.priceSol)}</text>

  <rect x="${padX}" y="${barY}" width="${barWidth}" height="${barHeight}" rx="15" fill="#20202b"/>
  <rect x="${padX}" y="${barY}" width="${fillWidth}" height="${barHeight}" rx="15" fill="url(#goldGrad)"/>
  <text x="${padX}" y="${barY + 62}" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="bold" fill="${GOLD}">${escapeXml(d.curveLabel)}</text>

  <text x="${padX}" y="478" font-family="Arial, Helvetica, sans-serif" font-size="26" fill="${TEXT_FG}"><tspan fill="${GREEN}">${escapeXml(d.holders)}</tspan><tspan fill="${TEXT_MUTED}"> holders &#160;&#160;&#8226;&#160;&#160; </tspan><tspan fill="${GREEN}">${escapeXml(d.trades)}</tspan><tspan fill="${TEXT_MUTED}"> trades &#160;&#160;&#8226;&#160;&#160; RugCheck </tspan><tspan fill="${TEXT_FG}">${escapeXml(d.rugScore)}</tspan></text>
  <text x="${padX}" y="528" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="${TEXT_MUTED}">Verify everything live at mulocoin.online/verify &#160;&#8226;&#160; no deposits, no promises</text>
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
            "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          },
        });
      } catch (err) {
        console.error("share-card resvg error:", err);
        const cause = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        throw new Error(`PNG rasterization failed. ${cause}`);
      }
    }

    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Card generation failed.";
    return NextResponse.json({ success: false, error: message }, { status: 503 });
  }
}
