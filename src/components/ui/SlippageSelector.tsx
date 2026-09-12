"use client";

import { HIGH_SLIPPAGE_WARNING, SLIPPAGE_OPTIONS } from "@/lib/constants";

interface SlippageSelectorProps {
  value: number;
  onChange: (value: number) => void;
}

export function SlippageSelector({ value, onChange }: SlippageSelectorProps) {
  const isCustom = !SLIPPAGE_OPTIONS.includes(value);
  const isHigh = value >= HIGH_SLIPPAGE_WARNING;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label htmlFor="slippage" className="muted-text text-xs font-semibold uppercase tracking-widest">
          Slippage
        </label>
        <span className="text-xs text-gold font-semibold tabular-nums">
          {(value * 100).toFixed(1)}%
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {SLIPPAGE_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              value === opt
                ? "border-gold/50 bg-[rgba(212,175,55,0.14)] text-gold-strong"
                : "border-white/10 bg-white/5 text-muted hover:text-foreground"
            }`}
          >
            {(opt * 100).toFixed(1)}%
          </button>
        ))}
        <label className="relative">
          <input
            id="slippage"
            type="number"
            min={0.1}
            max={50}
            step={0.1}
            value={isCustom ? value * 100 : ""}
            placeholder="Custom"
            onChange={(e) => {
              const v = Number(e.target.value);
              if (!Number.isNaN(v) && v > 0) onChange(v / 100);
            }}
            className="input-dark !w-20 !py-1.5 text-xs tabular-nums"
          />
        </label>
      </div>
      {isHigh && (
        <p className="mt-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          Warning: unusually high slippage may result in a poor execution price.
        </p>
      )}
    </div>
  );
}