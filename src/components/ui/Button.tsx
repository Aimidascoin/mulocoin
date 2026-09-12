import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "gold" | "ghost" | "danger" | "success";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
}

const SIZES: Record<"sm" | "md" | "lg", string> = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-6 py-3 text-base",
};

export function Button({
  variant = "ghost",
  size = "md",
  children,
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  const variantClass =
    variant === "gold"
      ? "btn-gold"
      : variant === "danger"
        ? "btn-danger"
        : variant === "success"
          ? "btn-success"
          : "btn-ghost";
  return (
    <button type={type} className={`btn ${variantClass} ${SIZES[size]} ${className}`} {...rest}>
      {children}
    </button>
  );
}