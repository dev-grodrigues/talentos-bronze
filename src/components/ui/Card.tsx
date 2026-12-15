import * as React from "react";
import { cn } from "@/lib/formatters";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "cream" | "light" | "dark";
  padded?: boolean;
}

const variantClasses = {
  cream: "bg-cream border border-sand text-ink shadow-[var(--shadow-card)]",
  light: "bg-surface-light border border-sand text-ink shadow-[var(--shadow-card)]",
  dark: "bg-terra border border-gold/30 text-text-on-dark",
};

export function Card({
  className,
  variant = "cream",
  padded = true,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-lg)]",
        variantClasses[variant],
        padded && "p-5 sm:p-6",
        className
      )}
      {...props}
    />
  );
}
