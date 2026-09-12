import type { ReactNode } from "react";

export function ProgressBar({
  value,
  label,
  className = "",
  color = "#d4af37",
}: {
  value: number;
  label?: ReactNode;
  className?: string;
  color?: string;
}) {
  const clamped = Math.min(Math.max(value, 0), 100);
  return (
    <div className={className}>
      <div className="h-2.5 w-full rounded-full bg-white/5 overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out"
          style={{
            width: `${clamped}%`,
            background:
              clamped >= 100
                ? "linear-gradient(90deg,#34d399,#10b981)"
                : `linear-gradient(90deg, ${color}, ${color})`,
          }}
        />
      </div>
      {label && <div className="mt-1.5 text-xs muted-text">{label}</div>}
    </div>
  );
}