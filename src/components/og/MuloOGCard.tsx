import type { ReactElement } from "react";
import { formatCompact, shortenAddress } from "@/lib/formatting";
import { MULOCOIN } from "@/lib/mulocoin";

export interface OgCardData {
  rugScore100: number | null;
  riskCount: number | null;
}

const GOLD = "#e2b93b";
const GOLD_DIM = "#8a6d1f";
const INK = "#0b0b12";

function Chip({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        background: accent ? "rgba(226,185,59,0.16)" : "rgba(255,255,255,0.06)",
        border: accent ? `1px solid ${GOLD}` : "1px solid rgba(255,255,255,0.14)",
        borderRadius: 999,
        padding: "10px 20px",
      }}
    >
      <span
        style={{
          fontSize: 15,
          fontWeight: 600,
          letterSpacing: 2,
          color: accent ? GOLD : "rgba(255,255,255,0.42)",
          textTransform: "uppercase",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: 22,
          fontWeight: 700,
          color: "rgba(255,255,255,0.92)",
          letterSpacing: 1,
          textTransform: "uppercase",
        }}
      >
        {value}
      </span>
    </div>
  );
}

export function MuloOGCard({ rugScore100, riskCount }: OgCardData): ReactElement {
  const score = rugScore100 === null ? "--" : `${rugScore100}/100`;
  const risks = riskCount === null ? "--" : `${riskCount}`;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: INK,
        color: "white",
        position: "relative",
        overflow: "hidden",
        padding: "64px 72px",
        fontFamily: "sans-serif",
      }}
    >
      {/* gold corner glows */}
      <div
        style={{
          position: "absolute",
          top: -140,
          right: -140,
          width: 520,
          height: 520,
          borderRadius: 260,
          background: "radial-gradient(circle, rgba(226,185,59,0.28) 0%, rgba(226,185,59,0) 70%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: -180,
          left: -120,
          width: 460,
          height: 460,
          borderRadius: 230,
          background: "radial-gradient(circle, rgba(226,185,59,0.16) 0%, rgba(226,185,59,0) 70%)",
        }}
      />

      {/* top row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              border: `2px solid ${GOLD}`,
              background: `linear-gradient(135deg, ${GOLD} 0%, ${GOLD_DIM} 100%)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: INK,
              fontSize: 30,
              fontWeight: 900,
            }}
          >
            M
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
            }}
          >
            <span
              style={{
                fontSize: 42,
                fontWeight: 900,
                letterSpacing: 10,
                color: "white",
              }}
            >
              MULOCOIN
            </span>
            <span
              style={{
                fontSize: 20,
                fontWeight: 700,
                letterSpacing: 4,
                color: GOLD,
              }}
            >
              $MULO
            </span>
          </div>
        </div>
        <span
          style={{
            fontSize: 18,
            fontWeight: 600,
            letterSpacing: 3,
            color: "rgba(255,255,255,0.5)",
          }}
        >
          SOLANA · PUMP.FUN
        </span>
      </div>

      {/* tagline */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          position: "relative",
          marginTop: 72,
        }}
      >
        <span
          style={{
            fontSize: 64,
            fontWeight: 900,
            letterSpacing: 2,
            color: "white",
          }}
        >
          Gold in the digital age.
        </span>
        <span
          style={{
            fontSize: 26,
            color: "rgba(255,255,255,0.55)",
            maxWidth: 720,
          }}
        >
          A community-owned token, launched fair on Solana&apos;s bonding curve.
          Every claim verified on-chain.
        </span>
      </div>

      {/* trust chips */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
          position: "relative",
          marginTop: "auto",
        }}
      >
        <Chip label="RugCheck" value={score} accent />
        <Chip label="Risks" value={risks === "--" ? "--" : `${risks} flagged`} />
        <Chip label="Launch" value="Fair" />
        <Chip label="Mint" value={shortenAddress(MULOCOIN.mint)} />
      </div>

      {/* footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "relative",
          marginTop: 44,
          paddingTop: 24,
          borderTop: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        <span
          style={{
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 3,
            color: GOLD,
          }}
        >
          WWW.MULOCOIN.ONLINE
        </span>
        <span
          style={{
            fontSize: 17,
            color: "rgba(255,255,255,0.4)",
            fontFamily: "monospace",
          }}
        >
          {formatCompact(MULOCOIN.totalSupply)} total supply · 6 decimals
        </span>
      </div>
    </div>
  );
}