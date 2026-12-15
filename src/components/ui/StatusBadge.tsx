import { cn } from "@/lib/formatters";
import type { AppointmentStatusValue as AppointmentStatus } from "@/types/domain";

const statusConfig: Record<
  AppointmentStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  CONFIRMED: {
    label: "Confirmado",
    badgeClass: "bg-status-confirmed/12 text-status-confirmed border-status-confirmed/30",
    dotClass: "bg-status-confirmed",
  },
  PENDING: {
    label: "Pendente",
    badgeClass: "bg-gold/25 text-text-on-gold border-gold/60",
    dotClass: "bg-gold",
  },
  CANCELLED: {
    label: "Cancelado",
    badgeClass: "bg-wine/12 text-wine border-wine/30",
    dotClass: "bg-wine",
  },
  RESCHEDULED_RAIN: {
    label: "Remarcado por chuva",
    badgeClass: "bg-status-rain/15 text-status-rain border-status-rain/35",
    dotClass: "bg-status-rain",
  },
  RESCHEDULED: {
    label: "Remarcado",
    badgeClass: "bg-sand/50 text-muted border-sand",
    dotClass: "bg-rust",
  },
  COMPLETED: {
    label: "Concluído",
    badgeClass: "bg-status-confirmed/20 text-status-confirmed border-status-confirmed/40",
    dotClass: "bg-status-confirmed",
  },
  NO_SHOW: {
    label: "Falta",
    badgeClass: "bg-muted/15 text-muted border-muted/35",
    dotClass: "bg-muted",
  },
};

export interface StatusBadgeProps {
  status: AppointmentStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
        config.badgeClass,
        className
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", config.dotClass)} aria-hidden="true" />
      {config.label}
    </span>
  );
}
