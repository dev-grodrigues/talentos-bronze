"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button, Card, Input, StatusBadge } from "@/components/ui";
import { cn, formatCurrencyBRL } from "@/lib/formatters";
import { maskBrPhone } from "@/lib/phone";
import { describeIsoDate, minutesToHHMM } from "@/lib/time";
import {
  cancelPublicBookingAction,
  getRescheduleAvailabilityAction,
  lookupPublicBookingAction,
  reschedulePublicBookingAction,
  type FoundBookingDTO,
} from "./actions";
import type { AvailabilityResult } from "@/lib/booking/types";

export function ManageBookingView() {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [booking, setBooking] = useState<FoundBookingDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Estado de remarcação
  const [rescheduling, setRescheduling] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [avail, setAvail] = useState<AvailabilityResult | null>(null);
  const [chosenShiftId, setChosenShiftId] = useState<string | undefined>(undefined);
  const [chosenMinutes, setChosenMinutes] = useState<number | undefined>(undefined);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setRescheduling(false);
    startTransition(async () => {
      const res = await lookupPublicBookingAction({ code, phone });
      if (!res.ok) {
        setBooking(null);
        setError(res.error);
        return;
      }
      setBooking(res.booking);
    });
  };

  const handleCancel = () => {
    if (!booking) return;
    setError(null);
    startTransition(async () => {
      const res = await cancelPublicBookingAction(booking.publicCode, phone);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccessMsg(
        res.lateCancellation
          ? "Agendamento cancelado (fora do prazo gratuito)."
          : "Agendamento cancelado gratuitamente. Sua vaga foi liberada."
      );
      setBooking({ ...booking, status: "CANCELLED", canCancel: false, canReschedule: false });
    });
  };

  const startReschedule = () => {
    if (!booking) return;
    const firstOpen = booking.days.find((d) => d.isOpen)?.date ?? booking.days[0]?.date ?? "";
    setRescheduling(true);
    setNewDate(firstOpen);
    setChosenShiftId(undefined);
    setChosenMinutes(undefined);
    if (firstOpen) {
      startTransition(async () => {
        const res = await getRescheduleAvailabilityAction(booking.serviceIds, firstOpen);
        setAvail(res);
      });
    }
  };

  const pickDate = (iso: string) => {
    if (!booking) return;
    setNewDate(iso);
    setChosenShiftId(undefined);
    setChosenMinutes(undefined);
    startTransition(async () => {
      const res = await getRescheduleAvailabilityAction(booking.serviceIds, iso);
      setAvail(res);
    });
  };

  const confirmReschedule = () => {
    if (!booking || !newDate) return;
    setError(null);
    startTransition(async () => {
      const res = await reschedulePublicBookingAction({
        code: booking.publicCode,
        phone,
        date: newDate,
        sunShiftId: chosenShiftId,
        startMinutes: chosenMinutes,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setRescheduling(false);
      setSuccessMsg(
        `Remarcado com sucesso! Novo código: ${res.newCode} — ${res.dateLong} (${res.timeLabel}).`
      );
      setCode(res.newCode);
      setBooking({
        ...booking,
        publicCode: res.newCode,
        dateLong: res.dateLong,
        timeLabel: res.timeLabel,
        status: "CONFIRMED",
      });
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface-light">
      <header className="bg-terra text-text-on-dark px-5 py-7">
        <div className="mx-auto max-w-2xl flex items-center justify-between gap-4">
          <div>
            <span className="eyebrow text-gold block">Talentos Bronze</span>
            <h1 className="font-display text-3xl font-semibold text-text-on-dark mt-0.5">
              Minha reserva
            </h1>
          </div>
          <Link
            href="/agendar"
            className="text-sm font-medium text-gold underline underline-offset-4"
          >
            Novo agendamento
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-5 py-8 flex flex-col gap-6">
        <Card variant="cream">
          <form onSubmit={handleLookup} className="flex flex-col gap-4">
            <p className="text-sm text-muted">
              Informe o código recebido na confirmação (ex.: <strong>TB-7K3Q</strong>) e o WhatsApp usado no agendamento.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Código da reserva"
                placeholder="TB-XXXX"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
              />
              <Input
                label="WhatsApp"
                placeholder="(71) 99999-9999"
                value={phone}
                onChange={(e) => setPhone(maskBrPhone(e.target.value))}
                required
              />
            </div>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? "Buscando..." : "Consultar reserva"}
            </Button>
          </form>
        </Card>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-wine/40 bg-wine/10 px-4 py-3 text-sm text-wine font-medium"
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-status-confirmed/40 bg-status-confirmed/10 px-4 py-3 text-sm text-ink font-medium"
          >
            {successMsg}
          </div>
        )}

        {booking && (
          <Card variant="cream" className="flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sand pb-4">
              <div>
                <span className="text-xs text-muted block">Reserva {booking.publicCode}</span>
                <h2 className="font-display text-3xl font-semibold text-wine">
                  {booking.servicesLabel}
                </h2>
                <p className="text-sm text-ink capitalize mt-0.5">
                  {booking.dateLong} · <span className="text-rust font-medium">{booking.timeLabel}</span>
                </p>
              </div>
              <StatusBadge status={booking.status} />
            </div>

            <div className="flex justify-between text-sm">
              <span className="text-muted">Valor</span>
              <span className="font-display text-2xl font-bold text-wine">
                {formatCurrencyBRL(booking.totalCents)}
              </span>
            </div>

            {booking.status === "RESCHEDULED_RAIN" && (
              <div className="rounded-[var(--radius-sm)] border border-status-rain/40 bg-status-rain/10 px-4 py-3 text-sm text-ink">
                Seu horário foi afetado por chuva. Você pode escolher uma nova data abaixo sem nenhum custo!
              </div>
            )}

            {!rescheduling && (booking.canReschedule || booking.canCancel) && (
              <div className="flex flex-col gap-3 border-t border-sand pt-4">
                {booking.canCancel && !booking.isFreeCancellation && (
                  <p className="text-xs text-wine">
                    Atenção: faltam menos de {booking.freeCancellationHours} horas para o horário. Cancelar agora implica perda do sinal{booking.hasPackage ? " ou da sessão do pacote" : ""}.
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  {booking.canReschedule && (
                    <Button variant="primary" onClick={startReschedule}>
                      Remarcar horário
                    </Button>
                  )}
                  {booking.canCancel && (
                    <Button variant="danger" disabled={pending} onClick={handleCancel}>
                      {booking.isFreeCancellation
                        ? "Cancelar gratuitamente"
                        : "Cancelar mesmo assim"}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {rescheduling && (
              <div className="flex flex-col gap-4 border-t border-sand pt-4">
                <h3 className="font-display text-2xl font-semibold text-wine">
                  Escolha a nova data e horário
                </h3>

                <div className="flex gap-2 overflow-x-auto pb-1">
                  {booking.days.map((d) => {
                    const info = describeIsoDate(d.date);
                    const active = d.date === newDate;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        disabled={!d.isOpen}
                        onClick={() => pickDate(d.date)}
                        className={cn(
                          "shrink-0 w-16 rounded-[var(--radius-sm)] border py-2 text-center text-xs cursor-pointer",
                          !d.isOpen && "opacity-40 cursor-not-allowed",
                          active
                            ? "border-wine bg-wine text-text-on-dark"
                            : "border-sand bg-surface-light text-ink"
                        )}
                      >
                        <span className="block capitalize">{info.weekdayShort}</span>
                        <span className="font-display text-xl font-bold block">{info.day}</span>
                      </button>
                    );
                  })}
                </div>

                {avail?.unavailableReason ? (
                  <p className="text-sm text-muted">{avail.unavailableReason}</p>
                ) : avail?.mode === "SUN" ? (
                  <div className="flex flex-col gap-2">
                    {avail.shifts.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={s.remaining === 0 || !s.bookable}
                        onClick={() => setChosenShiftId(s.id)}
                        className={cn(
                          "rounded-[var(--radius-sm)] border p-3 text-left text-sm cursor-pointer",
                          chosenShiftId === s.id
                            ? "border-wine bg-wine text-text-on-dark"
                            : "border-sand bg-surface-light text-ink"
                        )}
                      >
                        Turno da {s.name.toLowerCase()} ({minutesToHHMM(s.startsAt)}–
                        {minutesToHHMM(s.endsAt)}) · {s.remaining} vagas
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {avail?.slots.map((slot) => (
                      <button
                        key={`${slot.shiftId ?? "s"}-${slot.minutes}`}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => {
                          setChosenShiftId(slot.shiftId);
                          setChosenMinutes(slot.minutes);
                        }}
                        className={cn(
                          "min-h-10 rounded-[var(--radius-sm)] border text-sm font-semibold cursor-pointer",
                          !slot.available && "opacity-35 line-through cursor-not-allowed",
                          chosenMinutes === slot.minutes
                            ? "border-wine bg-wine text-text-on-dark"
                            : "border-sand bg-surface-light text-ink"
                        )}
                      >
                        {minutesToHHMM(slot.minutes)}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-2 justify-end">
                  <Button variant="secondary" size="sm" onClick={() => setRescheduling(false)}>
                    Voltar
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={pending || (!chosenShiftId && chosenMinutes === undefined)}
                    onClick={confirmReschedule}
                  >
                    {pending ? "Remarcando..." : "Confirmar nova data"}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        )}
      </main>
    </div>
  );
}
