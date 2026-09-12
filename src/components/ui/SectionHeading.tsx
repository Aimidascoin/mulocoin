import type { ReactNode } from "react";

export function SectionHeading({
  title,
  icon,
  right,
  className = "",
}: {
  title: string;
  icon?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between mb-4 ${className}`}>
      <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-foreground">
        {icon}
        {title}
      </h3>
      {right}
    </div>
  );
}