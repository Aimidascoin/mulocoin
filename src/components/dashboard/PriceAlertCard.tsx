"use client";

import { useState } from "react";
import { usePriceAlerts } from "@/hooks/usePriceAlerts";
import { useMarketData } from "@/hooks/useMarketData";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/toast";
import { formatNumber, formatRelativeTime } from "@/lib/formatting";

export function PriceAlertCard() {
  const { alerts, addAlert, removeAlert } = usePriceAlerts();
  const { data: market } = useMarketData();
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [direction, setDirection] = useState<"above" | "below">("above");

  const currentPrice = market.priceUsd;

  async function createAlert() {
    const parsed = Number(price);
    if (!price || Number.isNaN(parsed) || parsed <= 0) {
      notify({
        title: "Invalid price",
        message: "Enter a valid MULO target price.",
        variant: "warning",
      });
      return;
    }
    addAlert({ price: parsed, direction });
    notify({
      title: "Price alert created",
      message: `Alert when MULO is ${direction} $${formatNumber(parsed, 6)}.`,
      variant: "success",
    });

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      await Notification.requestPermission();
    }

    setOpen(false);
    setPrice("");
  }

  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold uppercase tracking-widest">
          Price Alerts
        </h3>
        <Button variant="gold" size="sm" onClick={() => setOpen(true)}>
          Set Price Alert
        </Button>
      </div>

      <p className="text-xs muted-text mb-3">
        Current Price:{" "}
        <span className="gold-text font-semibold tabular-nums">
          {currentPrice !== null ? `$${formatNumber(currentPrice, 6)}` : "--"}
        </span>
      </p>

      {alerts.length === 0 ? (
        <EmptyState
          title="No alerts set"
          message="Create an alert to get notified when MULO crosses a price you care about."
        />
      ) : (
        <ul className="space-y-2">
          {alerts.map((alert) => (
            <li
              key={alert.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2 text-xs"
            >
              <div>
                <p className="font-semibold tabular-nums">
                  {alert.direction === "above" ? "Above" : "Below"}{" "}
                  <span className="gold-text">${formatNumber(alert.price, 6)}</span>
                </p>
                <p className="muted-text text-[0.68rem] mt-0.5">
                  {formatRelativeTime(alert.createdAt)}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => removeAlert(alert.id)}
                aria-label="Remove price alert"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        title="Set Price Alert"
        onClose={() => setOpen(false)}
      >
        <p className="text-xs muted-text mb-4">
          Current Price:{" "}
          {currentPrice !== null ? `$${formatNumber(currentPrice, 6)}` : "unavailable"}
        </p>
        <label className="block text-xs font-semibold muted-text mb-1">
          Alert when MULO reaches ($)
        </label>
        <input
          type="number"
          min={0}
          step="any"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0.000200"
          className="input-dark tabular-nums"
        />

        <div className="mt-4">
          <p className="text-xs font-semibold muted-text mb-2">Direction</p>
          <div className="flex gap-2">
            {(["above", "below"] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setDirection(dir)}
                className={`flex-1 px-3 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                  direction === dir
                    ? "border-gold/50 bg-[rgba(212,175,55,0.14)] text-gold-strong"
                    : "border-white/10 bg-white/5 text-muted"
                }`}
              >
                {dir === "above" ? "Above" : "Below"}
              </button>
            ))}
          </div>
        </div>

        <Button
          variant="gold"
          className="w-full mt-5"
          onClick={createAlert}
        >
          Create Alert
        </Button>
      </Modal>
    </GlassCard>
  );
}