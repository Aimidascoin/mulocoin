"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function FlashValue({
  value,
  children,
  className = "",
}: {
  value: number | null;
  children: ReactNode;
  className?: string;
}) {
  const prevRef = useRef<number | null>(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flash, setFlash] = useState<null | "up" | "down" | "neutral">(null);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = value;
    if (prev === null || value === null || prev === value) return;
    setFlash(value > prev ? "up" : value < prev ? "down" : "neutral");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setFlash(null), 600);
  }, [value]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  const flashClass =
    flash === "up"
      ? "price-flash-up"
      : flash === "down"
        ? "price-flash-down"
        : flash === "neutral"
          ? "price-flash-neutral"
          : "";

  return (
    <span className={`${flashClass} ${className}`} aria-hidden={flash !== null}>
      {children}
    </span>
  );
}