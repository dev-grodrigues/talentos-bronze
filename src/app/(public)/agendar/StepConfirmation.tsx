"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { formatCurrencyBRL } from "@/lib/formatters";
import type { BookingPolicies } from "@/lib/booking/types";

interface ConfirmedBooking {
  code: string;
  date: string;
  timeLabel: string;
  serviceLabel: string;
  totalCents: number;
  firstName: string;
}

interface StepConfirmationProps {
  booking: ConfirmedBooking;
  policies: BookingPolicies;
  onStartNew: () => void;
}

export function StepConfirmation({
  booking,
  policies,
  onStartNew,
}: StepConfirmationProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(booking.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback silencioso se clipboard não disponível
    }
  };

  const whatsappText = encodeURIComponent(
    `Oi! Acabei de agendar na Talentos Bronze.\nCódigo: ${booking.code}\nServiço: ${booking.serviceLabel}\nData: ${booking.date} (${booking.timeLabel})`
  );
  const whatsappUrl = `https://wa.me/${policies.whatsappNumber}?text=${whatsappText}`;

  return (
    <div className="mx-auto max-w-lg flex flex-col items-center gap-6 py-2">
      {/* Comprovante em estilo convite com fio dourado (elemento memorável da página) */}
      <div className="w-full rounded-t-[2.25rem] rounded-b-[var(--radius-lg)] border border-gold bg-cream p-1.5 shadow-[var(--shadow-card)]">
        <div className="rounded-t-[1.95rem] rounded-b-[calc(var(--radius-lg)-4px)] border border-gold/50 bg-surface-light px-6 py-8 sm:px-8 flex flex-col items-center text-center gap-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-status-confirmed/15 text-status-confirmed text-xl font-bold">
            ✓
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-wine leading-tight">
              Horário reservado, {booking.firstName}
            </h2>
            <p className="text-sm text-muted">
              Guarde o código abaixo para confirmar, remarcar ou tirar dúvidas.
            </p>
          </div>

          {/* Código em destaque */}
          <div className="w-full rounded-[var(--radius-md)] border border-sand bg-cream px-5 py-4 flex items-center justify-between gap-3">
            <div className="text-left">
              <span className="block text-xs text-muted">Código da reserva</span>
              <span className="font-display text-3xl font-bold tracking-wider text-wine">
                {booking.code}
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={handleCopy}>
              {copied ? "Copiado" : "Copiar código"}
            </Button>
          </div>

          {/* Detalhes da reserva */}
          <dl className="w-full divide-y divide-sand border-y border-sand text-left text-sm">
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted">Serviço</dt>
              <dd className="font-semibold text-ink text-right">{booking.serviceLabel}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted">Data</dt>
              <dd className="font-semibold text-ink text-right capitalize">{booking.date}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted">Horário / turno</dt>
              <dd className="font-semibold text-ink text-right">{booking.timeLabel}</dd>
            </div>
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-muted">Valor total</dt>
              <dd className="font-display text-2xl font-bold text-wine tabular-nums">
                {formatCurrencyBRL(booking.totalCents)}
              </dd>
            </div>
          </dl>

          <p className="text-xs text-muted leading-relaxed">
            Cancelamento gratuito até {policies.freeCancellationHours} horas antes. Nos serviços de sol, se chover, remarcamos sem custo.
          </p>

          <div className="w-full flex flex-col sm:flex-row gap-3 pt-1">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1"
            >
              <Button variant="primary" size="lg" fullWidth>
                Enviar no WhatsApp
              </Button>
            </a>
            <Button variant="secondary" size="lg" onClick={onStartNew}>
              Novo agendamento
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
