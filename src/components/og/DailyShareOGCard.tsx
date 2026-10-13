import type { ReactElement } from "react";
import type { OgDailyData } from "@/lib/og-data";

const GOLD = "#e2b93b";
const INK = "#0b0b12";
const EMERALD = "#34d399";
const DASH = "1px dashed rgba(255,255,255,0.22)";

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 14,
        padding: "13px 0",
        borderBottom: DASH,
      }}
    >
      <span
        style={{
          fontSize: 16,
          fontWeight: 700,
          letterSpacing: 2.5,
          color: "rgba(255,255,255,0.45)",
          textTransform: "uppercase",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: 24,
          fontWeight: 800,
          color: "white",
          letterSpacing: 0.5,
        }}
      >
        {value}
      </span>
    </div>
  );
}

export function DailyShareOGCard(data: OgDailyData): ReactElement {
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
          right: 0,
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
          width: "50%",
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
            <span style={{ fontSize: 30, fontWeight: 900, letterSpacing: 7, color: "white" }}>
              MULOCOIN
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: 3, color: GOLD }}>
              DAILY SNAPSHOT · {data.date.toUpperCase()}
            </span>
          </div>
        </div>

        <div style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 62, fontWeight: 900, letterSpacing: 1, color: "white" }}>
            {data.priceUsd}
          </span>
          <span style={{ fontSize: 24, fontWeight: 700, color: "rgba(255,255,255,0.6)" }}>
            {data.priceSol}
          </span>
        </div>

        {/* curve bar */}
        <div style={{ marginTop: 32 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: 2,
              color: "rgba(255,255,255,0.55)",
              marginBottom: 10,
            }}
          >
            <span>GRADUATION</span>
          </div>
          <div
            style={{
              width: "100%",
              height: 18,
              borderRadius: 9,
              background: "rgba(255,255,255,0.12)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${Math.max(data.curvePct, 1.5)}%`,
                height: "100%",
                borderRadius: 9,
                background: `linear-gradient(90deg, ${GOLD}, #f5d76e)`,
              }}
            />
          </div>
          <div style={{ marginTop: 10, fontSize: 17, fontWeight: 700, color: GOLD }}>
            {data.curveLabel}
          </div>
        </div>

        <div style={{ marginTop: 34, fontSize: 16, fontWeight: 700, letterSpacing: 3, color: GOLD }}>
          WWW.MULOCOIN.ONLINE
        </div>
      </div>

      {/* dashed separator */}
      <div style={{ width: 0, borderLeft: DASH, margin: "56px 0", flexShrink: 0 }} />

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
        <StatRow label="Holders" value={data.holders} />
        <StatRow label="Trades" value={data.trades} />
        <StatRow label="RugCheck" value={data.rugScore} />
        <div
          style={{
            marginTop: 26,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 16,
            color: EMERALD,
            fontWeight: 700,
            letterSpacing: 1,
          }}
        >
          <span>● LIVE ON-CHAIN · VERIFY BEFORE YOU TRUST</span>
        </div>
      </div>
    </div>
  );
}
