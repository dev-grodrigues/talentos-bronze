import * as React from "react";
import { cn } from "@/lib/formatters";

export type ButtonVariant = "primary" | "secondary" | "outline-light" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "btn-gold-gradient font-semibold border border-[#d69a43]/50 focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2",
  secondary:
    "bg-transparent text-wine border border-wine hover:bg-wine/5 active:bg-wine/10 focus-visible:ring-2 focus-visible:ring-rust focus-visible:ring-offset-2",
  "outline-light":
    "bg-transparent text-text-on-dark border border-gold/70 hover:bg-gold/15 focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-terra",
  ghost:
    "bg-transparent text-wine hover:bg-sand/40 focus-visible:ring-2 focus-visible:ring-rust",
  danger:
    "bg-wine text-text-on-dark hover:bg-rust focus-visible:ring-2 focus-visible:ring-wine focus-visible:ring-offset-2",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-10 px-4 text-sm",
  md: "min-h-11 px-6 text-sm",
  lg: "min-h-12 px-7 text-base",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", fullWidth = false, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && "w-full",
          className
        )}
        {...props}
      />
    );
  }
);

Button.displayName = "Button";
