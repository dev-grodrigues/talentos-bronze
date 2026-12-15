import * as React from "react";
import { cn } from "@/lib/formatters";

export interface ArchFrameProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

/**
 * Moldura em formato de arco com fio dourado fino,
 * alinhada à identidade visual da landing page Talentos Bronze.
 */
export function ArchFrame({ children, className, ...props }: ArchFrameProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-t-full rounded-b-[var(--radius-md)] border border-gold/80 p-1.5",
        className
      )}
      {...props}
    >
      <div className="h-full w-full overflow-hidden rounded-t-full rounded-b-[calc(var(--radius-md)-4px)] bg-terra/10">
        {children}
      </div>
    </div>
  );
}
