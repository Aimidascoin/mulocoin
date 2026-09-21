"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  createSeriesMarkers,
  ColorType,
  CandlestickSeries,
  HistogramSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type MouseEventParams,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { DEMO_MODE } from "@/lib/constants";
import { demoCandles } from "@/lib/demo";
import { formatNumber } from "@/lib/formatting";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { usePrices } from "@/context/prices/PriceProvider";

const INTERVALS = [
  { id: "1m", sec: 60 },
  { id: "5m", sec: 300 },
  { id: "15m", sec: 900 },
  { id: "1H", sec: 3600 },
  { id: "4H", sec: 14400 },
  { id: "1D", sec: 86400 },
  { id: "1W", sec: 604800 },
] as const;

type IntervalId = (typeof INTERVALS)[number]["id"];

interface SeriesRefs {
  candle: ISeriesApi<"Candlestick">;
  volume: ISeriesApi<"Histogram">;
}

interface CandleTick {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  buys?: number;
  sells?: number;
}

const UP_FILL = "rgba(16,185,129,0.55)";
const DOWN_FILL = "rgba(248,113,113,0.55)";
const FLAT_FILL = "rgba(156,163,175,0.45)";
const UP_BORDER = "#34d399";
const DOWN_BORDER = "#f87171";
const FLAT_BORDER = "#9ca3af";
const UP_WICK = "#10b981";
const DOWN_WICK = "#ef4444";

function candleSign(c: CandleTick | undefined): "up" | "down" | "flat" {
  if (!c) return "flat";
  if (c.close > c.open) return "up";
  if (c.close < c.open) return "down";
  const buys = c.buys ?? 0;
  const sells = c.sells ?? 0;
  if (buys > sells) return "up";
  if (sells > buys) return "down";
  return "flat";
}

function fmtNum(v: number | null | undefined, smallPrecision = 10): string {
  if (v == null || Number.isNaN(v) || !Number.isFinite(v)) return "—";
  if (v === 0) return "0";
  const abs = Math.abs(v);
  const digits = abs < 0.01 ? smallPrecision : abs < 1 ? 6 : abs < 10 ? 4 : 2;
  return v.toFixed(digits).replace(/\.?0+$/, "");
}

function fmtChangePct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  return `${v >= 0 ? "+" : ""}${Math.abs(v).toFixed(2)}%`;
}

export function CandleChartCard() {
  const { prices } = usePrices();
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRefs = useRef<SeriesRefs | null>(null);
  const priceLineRef = useRef<IPriceLine | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const dataRef = useRef<CandleTick[]>([]);
  const lastCloseRef = useRef<number | null>(null);

  const [intervalId, setIntervalId] = useState<IntervalId>("1m");
  const [status, setStatus] = useState<
    "loading" | "ready" | "unavailable" | "error"
  >(DEMO_MODE ? "ready" : "loading");
  const [loading, setLoading] = useState(!DEMO_MODE);
  const [candleData, setCandleData] = useState<CandleTick[]>(() =>
    DEMO_MODE ? (demoCandles(140, 60) as unknown as CandleTick[]) : []
  );
  const [hoverCandle, setHoverCandle] = useState<CandleTick | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [flash, setFlash] = useState<{
    key: number;
    dir: "up" | "down" | "neutral";
  }>({ key: 0, dir: "neutral" });

  const assignData = useCallback((candles: CandleTick[]) => {
    setCandleData(candles);
    dataRef.current = candles;
  }, []);

  useEffect(() => {
    dataRef.current = candleData;
  }, [candleData]);

  const loadCandles = useCallback(
    async (iv: IntervalId) => {
      if (DEMO_MODE) return;
      try {
        const res = await fetch(`/api/mulocoin/candles?interval=${iv}`, {
          cache: "no-store",
        });
        const json = (await res.json().catch(() => null)) as {
          success?: boolean;
          data?: { status?: string; candles?: CandleTick[] } | null;
        } | null;
        const candles = json?.data?.candles ?? [];
        if (candles.length > 0) {
          assignData(candles);
          setStatus("ready");
        } else {
          assignData([]);
          setStatus(
            json?.data?.status === "unavailable" ? "unavailable" : "error"
          );
        }
        setUpdatedAt(new Date());
      } catch (err) {
        console.error("Candle fetch error:", err);
        assignData([]);
        setStatus("error");
      } finally {
        setLoading(false);
      }
    },
    [assignData]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      loadCandles(intervalId);
    }, 0);
    return () => window.clearTimeout(t);
  }, [intervalId, loadCandles]);

  useEffect(() => {
    if (DEMO_MODE) return;
    const t = setInterval(() => loadCandles(intervalId), 15000);
    return () => clearInterval(t);
  }, [intervalId, loadCandles]);

  useEffect(() => {
    if (!DEMO_MODE) return;
    const t = setInterval(
      () =>
        setCandleData((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          const drift = (Math.random() - 0.5) * last.close * 0.006;
          const open = last.close;
          const close = Math.max(1e-9, open + drift);
          const wiggle = 1 + Math.random() * 0.004;
          const high = Math.max(last.high, open, close) * wiggle;
          const low = Math.min(last.low, open, close) * (2 - wiggle);
          const candle: CandleTick = {
            ...last,
            open,
            close,
            high,
            low,
            volume: last.volume + Math.random() * 0.0004,
          };
          return [...prev.slice(0, -1), candle];
        }),
      2600
    );
    const t2 = setInterval(() => setUpdatedAt(new Date()), 2600);
    return () => {
      clearInterval(t);
      clearInterval(t2);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      autoSize: false,
      width: el.clientWidth,
      height: 380,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8f8f88",
        fontFamily: "var(--font-geist-mono), monospace",
        fontSize: 10,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.035)" },
        horzLines: { color: "rgba(255,255,255,0.035)" },
      },
      crosshair: {
        mode: 0,
        vertLine: {
          color: "rgba(212,175,55,0.4)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#201c10",
        },
        horzLine: {
          color: "rgba(212,175,55,0.4)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#201c10",
        },
      },
      timeScale: {
        borderColor: "rgba(255,255,255,0.06)",
        rightOffset: 5,
        barSpacing: 9,
        minBarSpacing: 2,
      },
      rightPriceScale: {
        borderColor: "rgba(255,255,255,0.06)",
        scaleMargins: { top: 0.12, bottom: 0.24 },
      },
    });

    const candle = chart.addSeries(CandlestickSeries, {
      upColor: UP_FILL,
      downColor: DOWN_FILL,
      borderUpColor: UP_BORDER,
      borderDownColor: DOWN_BORDER,
      wickUpColor: UP_WICK,
      wickDownColor: DOWN_WICK,
      priceFormat: { type: "price", precision: 9, minMove: 1e-9 },
      priceLineVisible: false,
    });

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volume.priceScale().applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });

    priceLineRef.current = candle.createPriceLine({
      price: 0,
      color: "rgba(212,175,55,0.85)",
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: "",
      lineVisible: false,
    });

    markersRef.current = createSeriesMarkers(candle);

    chartRef.current = chart;
    seriesRefs.current = { candle, volume };

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w > 0) chart.applyOptions({ width: w });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      markersRef.current?.detach();
      chart.remove();
      chartRef.current = null;
      seriesRefs.current = null;
      priceLineRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!seriesRefs.current) return;
    if (candleData.length === 0) {
      seriesRefs.current.candle.setData([]);
      seriesRefs.current.volume.setData([]);
      return;
    }
    const candleSeries = candleData.map((c) => {
      const sign = candleSign(c);
      return {
        time: (c.time / 1000) as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        color:
          sign === "up"
            ? UP_FILL
            : sign === "down"
              ? DOWN_FILL
              : FLAT_FILL,
        borderColor:
          sign === "up"
            ? UP_BORDER
            : sign === "down"
              ? DOWN_BORDER
              : FLAT_BORDER,
        wickColor:
          sign === "up"
            ? UP_WICK
            : sign === "down"
              ? DOWN_WICK
              : FLAT_BORDER,
      };
    });
    const volumeSeries = candleData.map((c) => {
      const sign = candleSign(c);
      return {
        time: (c.time / 1000) as UTCTimestamp,
        value: c.volume,
        color:
          sign === "up"
            ? UP_FILL
            : sign === "down"
              ? DOWN_FILL
              : FLAT_FILL,
      };
    });
    const refs = seriesRefs.current;
    refs.candle.setData(candleSeries);
    refs.volume.setData(volumeSeries);
    const last = candleData[candleData.length - 1];
    const lastSign = candleSign(last);
    markersRef.current?.setMarkers([
      {
        time: (last.time / 1000) as UTCTimestamp,
        position: "inBar",
        color:
          lastSign === "up"
            ? UP_BORDER
            : lastSign === "down"
              ? DOWN_BORDER
              : FLAT_BORDER,
        shape: "circle",
        size: 1.4,
      },
    ]);
    chartRef.current?.timeScale().fitContent();
  }, [candleData]);

  useEffect(() => {
    const pl = priceLineRef.current;
    if (!pl) return;
    if (candleData.length === 0) {
      pl.applyOptions({ lineVisible: false });
      return;
    }
    const last = candleData[candleData.length - 1].close;
    pl.applyOptions({
      price: last,
      lineVisible: true,
      title: !DEMO_MODE ? fmtNum(last) : undefined,
    });
  }, [candleData]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const onMove = (param: MouseEventParams) => {
      const t = typeof param.time === "number" ? param.time * 1000 : null;
      if (t == null) {
        setHoverCandle(null);
        return;
      }
      let found: CandleTick | null = null;
      const arr = dataRef.current;
      for (let i = arr.length - 1; i >= 0; i--) {
        if (arr[i].time <= t) {
          found = arr[i];
          break;
        }
      }
      setHoverCandle(found);
    };
    chart.subscribeCrosshairMove(onMove);
    return () => chart.unsubscribeCrosshairMove(onMove);
  }, []);

  useEffect(() => {
    const close = candleData.length
      ? candleData[candleData.length - 1].close
      : 0;
    const prev = lastCloseRef.current;
    if (prev != null && close !== prev) {
      setFlash((f) => ({
        key: f.key + 1,
        dir: close > prev ? "up" : close < prev ? "down" : "neutral",
      }));
    }
    lastCloseRef.current = close;
  }, [candleData]);

  const shown = hoverCandle ?? candleData[candleData.length - 1] ?? null;

  const agg = useMemo(() => {
    if (candleData.length === 0) return null;
    let high = -Infinity;
    let low = Infinity;
    let vol = 0;
    let buys = 0;
    let sells = 0;
    for (const c of candleData) {
      high = Math.max(high, c.high);
      low = Math.min(low, c.low);
      vol += c.volume ?? 0;
      buys += c.buys ?? 0;
      sells += c.sells ?? 0;
    }
    const open = candleData[0].open;
    const close = candleData[candleData.length - 1].close;
    return {
      open,
      close,
      high,
      low,
      volume: vol,
      buys,
      sells,
      changePct: open > 0 ? ((close - open) / open) * 100 : 0,
    };
  }, [candleData]);

  const flashClass =
    flash.dir === "up"
      ? "price-flash-up"
      : flash.dir === "down"
        ? "price-flash-down"
        : "price-flash-neutral";

  const liveBadge =
    status === "ready"
      ? "Live"
      : status === "loading"
        ? "Loading"
        : status === "error"
          ? "Data unavailable"
          : "Awaiting market data";

  return (
    <GlassCard className="relative overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="floaty h-11 w-11 shrink-0 rounded-xl gold-ring flex items-center justify-center">
            <span className="text-xl font-black gold-gradient-text">M</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold tracking-[0.18em]">
                MULO
              </span>
              <span className="text-xs muted-text">/ SOL</span>
              <Badge
                variant={DEMO_MODE ? "amber" : status === "ready" ? "gold" : "gray"}
                pulse={status === "ready"}
                className="ml-1"
              >
                {DEMO_MODE ? "Demo" : liveBadge}
              </Badge>
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span
                key={flash.key}
                className={`text-[1.7rem] leading-none font-black tabular gold-gradient-text ${flashClass}`}
              >
                {fmtNum(shown?.close ?? agg?.close)}
              </span>
              {agg && (
                <span
                  className={`text-xs font-bold tabular ${
                    agg.changePct >= 0 ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {agg.changePct >= 0 ? "▲" : "▼"}{" "}
                  {fmtChangePct(agg.changePct)}
                </span>
              )}
            </div>
            {prices.muloUsd !== null && prices.muloUsd > 0 && (
              <p className="mt-1 text-xs muted-text tabular-nums">
                ≈ $
                {formatNumber(
                  prices.muloUsd,
                  Math.abs(prices.muloUsd) < 0.001 ? 8 : 6
                )}{" "}
                USD
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <div className="interval-selector">
            {INTERVALS.map((iv) => (
              <button
                key={iv.id}
                type="button"
                onClick={() => {
                  if (iv.id === intervalId) return;
                  setIntervalId(iv.id);
                  if (!DEMO_MODE) setLoading(true);
                }}
                className={`interval-btn ${
                  intervalId === iv.id ? "interval-btn-active" : ""
                }`}
              >
                {iv.id}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-[0.58rem] uppercase tracking-[0.14em] muted-text">
            <span className="pulse-ring text-gold" aria-hidden />
            updated{" "}
            {updatedAt
              ? updatedAt.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })
              : "—"}
          </div>
        </div>
      </div>

      <div className="relative mt-3 rounded-xl overflow-hidden border border-white/[0.06]">
        <div className="chart-ambient" aria-hidden />
        <div className="absolute top-0 left-0 right-0 z-10 flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-3.5 pt-2.5 pointer-events-none">
          <div className="flex flex-wrap gap-x-3.5 gap-y-1">
            <span className="legend-pill">
              <span className="legend-label">O</span>{" "}
              <span className="legend-value">{fmtNum(shown?.open)}</span>
            </span>
            <span className="legend-pill">
              <span className="legend-label">H</span>{" "}
              <span className="legend-value text-emerald-400">
                {fmtNum(shown?.high)}
              </span>
            </span>
            <span className="legend-pill">
              <span className="legend-label">L</span>{" "}
              <span className="legend-value text-red-400">
                {fmtNum(shown?.low)}
              </span>
            </span>
            <span className="legend-pill">
              <span className="legend-label">C</span>{" "}
              <span
                className={`legend-value ${
                  candleSign(shown) === "up"
                    ? "text-emerald-400"
                    : candleSign(shown) === "down"
                      ? "text-red-400"
                      : "text-gray-400"
                }`}
              >
                {fmtNum(shown?.close)}
              </span>
            </span>
            <span className="legend-pill">
              <span className="legend-label">VOL</span>{" "}
              <span className="legend-value gold-text">
                {fmtNum(shown?.volume)}
              </span>
            </span>
          </div>
          {hoverCandle && (
            <span className="legend-pill">
              <span className="legend-label">AT</span>{" "}
              <span className="legend-value text-gold-strong">
                {new Date(hoverCandle.time).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </span>
          )}
        </div>

        <div ref={containerRef} className="w-full" />

        {!DEMO_MODE && candleData.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-center px-6 backdrop-blur-[2px]">
              <p className="text-sm font-bold uppercase tracking-widest muted-text">
                {loading
                  ? "Loading market data"
                  : status === "unavailable"
                    ? "Awaiting market data"
                    : "Not enough historical market data"}
              </p>
              <p className="text-xs muted-text mt-2">
                Candles will appear once a verified MULO market is detected.
              </p>
            </div>
          </div>
        )}

        {DEMO_MODE && (
          <div className="absolute bottom-2 right-3 z-10 text-[0.55rem] uppercase tracking-[0.14em] muted-text pointer-events-none">
            simulated live feed
          </div>
        )}
      </div>

      <div className="mt-3 flex items-stretch overflow-x-auto rounded-xl border border-white/[0.07] bg-white/[0.02] px-1">
        <div className="stat-chip">
          <span className="stat-label">Open</span>
          <span className="stat-value">{fmtNum(agg?.open)}</span>
        </div>
        <div className="stat-chip">
          <span className="stat-label">High</span>
          <span className="stat-value text-emerald-400">
            {fmtNum(agg?.high)}
          </span>
        </div>
        <div className="stat-chip">
          <span className="stat-label">Low</span>
          <span className="stat-value text-red-400">{fmtNum(agg?.low)}</span>
        </div>
        <div className="stat-chip">
          <span className="stat-label">Volume</span>
          <span className="stat-value gold-text">{fmtNum(agg?.volume)} SOL</span>
        </div>
        <div className="stat-chip">
          <span className="stat-label">Buys</span>
          <span className="stat-value text-emerald-400">{agg?.buys ?? "—"}</span>
        </div>
        <div className="stat-chip">
          <span className="stat-label">Sells</span>
          <span className="stat-value text-red-400">{agg?.sells ?? "—"}</span>
        </div>
      </div>
    </GlassCard>
  );
}