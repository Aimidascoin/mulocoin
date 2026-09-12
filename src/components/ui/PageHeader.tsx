import Image from "next/image";
import type { ReactNode } from "react";
import { GlassCard } from "@/components/ui/GlassCard";

interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  image?: { src: string; alt: string; width: number; height: number };
  right?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  image,
  right,
  className = "",
}: PageHeaderProps) {
  return (
    <GlassCard className={`overflow-hidden ${className}`}>
      <div className="flex flex-wrap items-center gap-5">
        {image && (
          <Image
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            className="block h-32 w-32 shrink-0 rounded-2xl border border-gold/30 object-contain"
          />
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-xl md:text-2xl font-black tracking-wide text-foreground">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-xs muted-text leading-relaxed">{subtitle}</p>
          )}
        </div>
        {right}
      </div>
    </GlassCard>
  );
}