"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card } from "@/components/ui";
import { cn } from "@/lib/formatters";
import { formatStoredPhone } from "@/lib/phone";
import { updateWaitlistStatusAction } from "./actions";
import type { WaitlistStatus } from "@/generated/prisma/enums";

export interface WaitlistItemDTO {
  id: string;
  status: WaitlistStatus;
  dateBr: string;
  serviceName: string;
  shiftLabel: string;
  clientName: string;
  clientPhone: string;
  whatsappUrl: string;
  createdAtBr: string;
}

const STATUS_META: Record<WaitlistStatus, { label: string; cls: string }> = {
  WAITING: { label: "Aguardando", cls: "bg-gold/30 text-text-on-gold border-gold/60" },
  NOTIFIED: { label: "Avisada", cls: "bg-status-rain/15 text-status-rain border-status-rain/35" },
  BOOKED: { label: "Agendada", cls: "bg-status-confirmed/15 text-status-confirmed border-status-confirmed/35" },
  EXPIRED: { label: "Expirada", cls: "bg-muted/15 text-muted border-muted/35" },
  CANCELLED: { label: "Cancelada", cls: "bg-wine/12 text-wine border-wine/30" },
};

export function WaitlistView({ items }: { items: WaitlistItemDTO[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"ACTIVE" | "ALL">("ACTIVE");
  const [pending, startTransition] = useTransition();

  const visible =
    filter === "ACTIVE"
      ? items.filter((i) => i.status === "WAITING" || i.status === "NOTIFIED")
      : items;

  const setStatus = (id: string, status: WaitlistStatus) => {
    startTransition(async () => {
      await updateWaitlistStatusAction(id, status);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-wine">
            Lista de espera
          </h1>
          <p className="text-sm text-muted">
            Clientes aguardando abertura de vaga em datas ou turnos lotados.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("ACTIVE")}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
              filter === "ACTIVE"
                ? "bg-wine text-text-on-dark"
                : "bg-cream text-wine border border-sand"
            )}
          >
            Ativas ({items.filter((i) => i.status === "WAITING" || i.status === "NOTIFIED").length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer",
              filter === "ALL"
                ? "bg-wine text-text-on-dark"
                : "bg-cream text-wine border border-sand"
            )}
          >
            Todas ({items.length})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <Card variant="cream" className="text-center py-10">
          <p className="font-display text-2xl text-wine">
            Nenhuma cliente na fila no momento
          </p>
          <p className="mt-1 text-sm text-muted">
            Quando um dia ou turno lotar na página pública, as clientes podem entrar na lista de espera automaticamente.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((item) => {
            const badge = STATUS_META[item.status];
            return (
              <div
                key={item.id}
                className="rounded-[var(--radius-md)] border border-sand bg-cream p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-2xl font-semibold text-wine">
                        {item.clientName}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                          badge.cls
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-sm text-ink font-medium mt-0.5">
                      {item.serviceName} · <span className="text-rust">{item.dateBr}</span> ({item.shiftLabel})
                    </p>
                    <p className="text-xs text-muted mt-0.5">
                      WhatsApp: {formatStoredPhone(item.clientPhone)} · Entrou em {item.createdAtBr}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(item.status === "WAITING" || item.status === "NOTIFIED") && (
                      <>
                        <a
                          href={item.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (item.status === "WAITING") setStatus(item.id, "NOTIFIED");
                          }}
                        >
                          <Button variant="primary" size="sm">
                            Avisar vaga no WhatsApp
                          </Button>
                        </a>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={pending}
                          onClick={() => setStatus(item.id, "BOOKED")}
                        >
                          Marcar agendada
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={pending}
                          onClick={() => setStatus(item.id, "CANCELLED")}
                        >
                          Remover
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
