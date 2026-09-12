import type { ReactNode } from "react";

interface StatCardProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: boolean;
  compact?: boolean;
  className?: string;
}

export function StatCard({
  label,
  value,
  sub,
  accent = false,
  compact = false,
  className = "",
}: StatCardProps) {
  return (
    <div
      className={`glass-card ${compact ? "p-4" : "p-5"} ${className}`}
    >
      <p className="muted-text text-[0.65rem] font-semibold uppercase tracking-widest">
        {label}
      </p>
      <p
        className={`mt-1.5 font-bold tabular-nums truncate ${
          compact ? "text-xl" : "text-2xl"
        } ${accent ? "gold-text" : "text-foreground"}`}
      >
        {value}
      </p>
      {sub && <div className="mt-1 text-xs muted-text truncate">{sub}</div>}
    </div>
  );
}