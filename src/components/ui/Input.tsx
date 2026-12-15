import * as React from "react";
import { cn } from "@/lib/formatters";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ id, label, hint, error, className, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium text-ink">
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={cn(
            "min-h-11 w-full rounded-[var(--radius-sm)] border bg-surface-light px-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors",
            "focus:outline-none focus:ring-2 focus:ring-rust/40 focus:border-rust",
            error ? "border-wine" : "border-sand",
            className
          )}
          {...props}
        />
        {error ? (
          <p className="text-xs font-medium text-wine">{error}</p>
        ) : hint ? (
          <p className="text-xs text-muted">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
