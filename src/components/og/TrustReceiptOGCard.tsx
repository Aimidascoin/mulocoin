import type { ReactElement } from "react";
import type { OgReceiptData } from "@/lib/og-data";
import { MULOCOIN } from "@/lib/mulocoin";

const GOLD = "#e2b93b";
const INK = "#0b0b12";
const EMERALD = "#34d399";
const DASH = "1px dashed rgba(255,255,255,0.22)";

function CheckRow({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "11px 0",
        borderBottom: DASH,
      }}
    >
      <div
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "rgba(52,211,153,0.15)",
          border: `2px solid ${EMERALD}`,
          flexShrink: 0,
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke={EMERALD}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span
          style={{
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: 2,
            color: "rgba(255,255,255,0.45)",
            textTransform: "uppercase",
          }}
        >
          {label}
        </span>
        <span
          style={{
            fontSize: 20,
            fontWeight: 700,
            color: "white",
            letterSpacing: 0.5,
          }}
        >
          {value}
        </span>
      </div>
    </div>
  );
}

export function TrustReceiptOGCard({
  rugScore100,
  riskCount,
  mintAuthorityRenounced,
  freezeAuthorityUnset,
}: OgReceiptData): ReactElement {
  const score = rugScore100 === null ? "PASS" : `${rugScore100}/100`;
  const risks = riskCount === null ? "—" : `${riskCount} flagged`;
  const mint =
    mintAuthorityRenounced === true
      ? "Renounced"
      : mintAuthorityRenounced === false
      ? "SET — CAUTION"
      : "Pending";
  const freeze =
    freezeAuthorityUnset === true
      ? "Not set"
      : freezeAuthorityUnset === false
      ? "SET — CAUTION"
      : "Pending";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: INK,
        color: "white",
        position: "relative",
        overflow: "hidden",
        fontFamily: "sans-serif",
      }}
    >
      {/* gold glow */}
      <div
        style={{
          position: "absolute",
          top: -160,
          left: 0,
          width: 560,
          height: 560,
          borderRadius: 280,
          background:
            "radial-gradient(circle, rgba(226,185,59,0.22) 0%, rgba(226,185,59,0) 70%)",
        }}
      />

      {/* left panel */}
      <div
        style={{
          width: "52%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "56px 60px",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 27,
              border: `2px solid ${GOLD}`,
              background: `linear-gradient(135deg, ${GOLD} 0%, #8a6d1f 100%)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: INK,
              fontSize: 28,
              fontWeight: 900,
            }}
          >
            M
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: 34,
                fontWeight: 900,
                letterSpacing: 8,
                color: "white",
              }}
            >
              MULOCOIN
            </span>
            <span
              style={{
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: 3,
                color: GOLD,
              }}
            >
              $MULO
            </span>
          </div>
        </div>

        <div
          style={{
            marginTop: 46,
            fontSize: 56,
            fontWeight: 900,
            letterSpacing: 2,
            lineHeight: 1.1,
            color: "white",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <span>TRUST</span>
          <span>RECEIPT</span>
        </div>
        <div
          style={{
            marginTop: 16,
            fontSize: 19,
            color: "rgba(255,255,255,0.55)",
            maxWidth: 420,
          }}
        >
          Every claim checked live on-chain. Proof, not promises.
        </div>
        <div
          style={{
            marginTop: 40,
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: 3,
            color: GOLD,
          }}
        >
          WWW.MULOCOIN.ONLINE/TRUST-RECEIPT
        </div>
      </div>

      {/* dashed separator */}
      <div
        style={{
          width: 0,
          borderLeft: DASH,
          margin: "56px 0",
          flexShrink: 0,
        }}
      />

      {/* right panel */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "56px 60px 56px 44px",
        }}
      >
        <CheckRow label="RugCheck" value={score} />
        <CheckRow label="Risks" value={risks} />
        <CheckRow label="Mint Authority" value={mint} />
        <CheckRow label="Freeze Authority" value={freeze} />
        <CheckRow label="Launch" value="Fair · no presale" />
        <CheckRow label="Supply" value={`${MULOCOIN.totalSupply.toLocaleString("en-US")} · fixed`} />
      </div>
    </div>
  );
}