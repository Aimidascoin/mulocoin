import type { ReactNode } from "react";

type Variant = "gold" | "green" | "red" | "gray" | "amber";

const VARIANTS: Record<Variant, string> = {
  gold: "border-gold bg-[rgba(212,175,55,0.12)] text-gold-strong",
  green: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
  red: "border-red-500/40 bg-red-500/10 text-red-400",
  amber: "border-amber-500/40 bg-amber-500/10 text-amber-400",
  gray: "border-white/10 bg-white/5 text-muted",
};

export function Badge({
  variant = "gray",
  children,
  className = "",
  pulse = false,
}: {
  variant?: Variant;
  children: ReactNode;
  className?: string;
  pulse?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wider ${VARIANTS[variant]} ${className}`}
    >
      {pulse && (
        <span className="h-1.5 w-1.5 rounded-full bg-current pulse-dot" aria-hidden />
      )}
      {children}
    </span>
  );
}