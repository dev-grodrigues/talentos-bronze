"use client";

import { useState, useTransition } from "react";
import { Button, Input } from "@/components/ui";
import { cn } from "@/lib/formatters";
import { maskBrPhone } from "@/lib/phone";
import { describeIsoDate, minutesToHHMM } from "@/lib/time";
import { joinWaitlistAction } from "./actions";
import type {
  AvailabilityResult,
  DayOption,
  SlotChoice,
} from "@/lib/booking/types";

interface StepScheduleProps {
  primaryServiceId: string;
  days: DayOption[];
  selectedDate: string;
  availability: AvailabilityResult | null;
  loading: boolean;
  choice: SlotChoice | null;
  onSelectDate: (isoDate: string) => void;
  onSelectChoice: (choice: SlotChoice) => void;
  onBackToServices: () => void;
}

export function StepSchedule({
  primaryServiceId,
  days,
  selectedDate,
  availability,
  loading,
  choice,
  onSelectDate,
  onSelectChoice,
  onBackToServices,
}: StepScheduleProps) {
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitName, setWaitName] = useState("");
  const [waitPhone, setWaitPhone] = useState("");
  const [waitResult, setWaitResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [waitPending, startWaitTransition] = useTransition();

  const handleJoinWaitlist = () => {
    setWaitResult(null);
    startWaitTransition(async () => {
      const res = await joinWaitlistAction({
        serviceId: primaryServiceId,
        date: selectedDate,
        sunShiftId: availability?.shifts[0]?.id,
        name: waitName,
        phone: waitPhone,
      });
      if (!res.ok) {
        setWaitResult({ ok: false, msg: res.error });
        return;
      }
      setWaitResult({
        ok: true,
        msg: "Você entrou na lista de espera! Se abrir vaga nesta data, avisaremos pelo WhatsApp.",
      });
      setWaitlistOpen(false);
    });
  };
  const selectedDayInfo = describeIsoDate(selectedDate);

  const selectedShiftId =
    choice?.date === selectedDate ? choice.sunShiftId : undefined;
  const selectedMinutes =
    choice?.date === selectedDate ? choice.startMinutes : undefined;

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-3xl sm:text-[2.125rem] font-semibold text-wine leading-tight">
          Escolha o dia e o horário
        </h2>
        <p className="text-sm sm:text-base text-muted max-w-prose">
          Horários no fuso de Salvador (BA). Mostramos apenas vagas realmente livres.
        </p>
      </div>

      {/* Faixa horizontal rolável de datas — ergonômica no polegar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-semibold text-ink capitalize">
            {selectedDayInfo.monthLong} de {selectedDayInfo.year}
          </span>
          <span className="text-xs text-muted">Arraste para ver mais dias</span>
        </div>

        <div
          role="listbox"
          aria-label="Dias disponíveis"
          className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1 snap-x"
        >
          {days.map((d) => {
            const info = describeIsoDate(d.date);
            const active = d.date === selectedDate;
            return (
              <button
                key={d.date}
                type="button"
                role="option"
                aria-selected={active}
                disabled={!d.isOpen}
                onClick={() => onSelectDate(d.date)}
                className={cn(
                  "snap-start shrink-0 flex flex-col items-center justify-center rounded-[var(--radius-md)] border w-[4.4rem] py-2.5 transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust",
                  !d.isOpen &&
                    "border-sand/60 bg-surface-light/60 text-muted/45 cursor-not-allowed",
                  d.isOpen &&
                    !active &&
                    "border-sand bg-surface-light text-ink hover:bg-cream cursor-pointer",
                  active &&
                    "border-wine bg-wine text-text-on-dark cursor-pointer"
                )}
              >
                <span
                  className={cn(
                    "text-xs capitalize",
                    active ? "text-gold" : "text-muted"
                  )}
                >
                  {info.weekdayShort}
                </span>
                <span className="font-display text-2xl font-semibold leading-tight tabular-nums">
                  {info.day}
                </span>
                <span
                  className={cn(
                    "text-[11px]",
                    active ? "text-text-on-dark/85" : "text-muted"
                  )}
                >
                  {d.isOpen ? info.monthShort : "fechado"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Painel de disponibilidade para o dia escolhido */}
      <div className="rounded-[var(--radius-lg)] border border-sand bg-cream/65 p-5 sm:p-6">
        <div className="mb-4 flex items-baseline justify-between gap-2 border-b border-sand pb-3">
          <span className="font-display text-xl font-semibold text-wine capitalize">
            {selectedDayInfo.long}
          </span>
          {availability && (
            <span className="text-xs font-medium text-muted">
              {availability.mode === "SUN" && "Vaga por turno da manhã"}
              {availability.mode === "MACHINE" && "Horário marcado"}
              {availability.mode === "COMBO" && "Turno da manhã + máquina"}
              {availability.mode === "FREE" && "Horário marcado"}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 py-2" aria-busy="true">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-11 rounded-[var(--radius-sm)] bg-sand/45 animate-pulse"
              />
            ))}
          </div>
        ) : !availability ? null : availability.unavailableReason ? (
          <div className="flex flex-col gap-4 py-2">
            <p className="text-sm text-ink leading-relaxed">
              {availability.unavailableReason}
            </p>

            {waitResult && (
              <div
                className={cn(
                  "rounded-[var(--radius-sm)] border px-3.5 py-2.5 text-sm",
                  waitResult.ok
                    ? "border-status-confirmed/40 bg-status-confirmed/10 text-ink"
                    : "border-wine/40 bg-wine/10 text-wine"
                )}
              >
                {waitResult.msg}
              </div>
            )}

            {waitlistOpen ? (
              <div className="rounded-[var(--radius-md)] border border-sand bg-surface-light p-4 flex flex-col gap-3">
                <span className="font-display text-xl font-semibold text-wine">
                  Entrar na lista de espera
                </span>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Seu nome"
                    placeholder="Ex.: Camila Oliveira"
                    value={waitName}
                    onChange={(e) => setWaitName(e.target.value)}
                  />
                  <Input
                    label="WhatsApp"
                    placeholder="(71) 99999-9999"
                    value={waitPhone}
                    onChange={(e) => setWaitPhone(maskBrPhone(e.target.value))}
                  />
                </div>
                <div className="flex flex-wrap gap-2 justify-end">
                  <Button variant="secondary" size="sm" onClick={() => setWaitlistOpen(false)}>
                    Cancelar
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={waitPending || waitName.trim().length < 2 || waitPhone.replace(/\D/g, "").length < 10}
                    onClick={handleJoinWaitlist}
                  >
                    {waitPending ? "Salvando..." : "Avisar se abrir vaga"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-4">
                {primaryServiceId && !waitResult?.ok && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setWaitResult(null);
                      setWaitlistOpen(true);
                    }}
                  >
                    Entrar na lista de espera
                  </Button>
                )}
                <button
                  type="button"
                  onClick={onBackToServices}
                  className="text-sm font-semibold text-wine underline underline-offset-4 hover:text-rust cursor-pointer"
                >
                  Trocar serviço
                </button>
              </div>
            )}
          </div>
        ) : availability.mode === "SUN" ? (
          /* Modo SOL: escolha de turno da manhã com contador claro de vagas */
          <div className="flex flex-col gap-3">
            {availability.shifts.map((shift) => {
              const usable = shift.remaining > 0 && shift.bookable && !shift.blockedReason;
              const isSelected = selectedShiftId === shift.id;
              return (
                <button
                  key={shift.id}
                  type="button"
                  disabled={!usable}
                  onClick={() =>
                    onSelectChoice({
                      date: selectedDate,
                      sunShiftId: shift.id,
                    })
                  }
                  className={cn(
                    "w-full text-left rounded-[var(--radius-md)] border p-4 transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust",
                    !usable && "border-sand/60 bg-surface-light/60 opacity-60 cursor-not-allowed",
                    usable &&
                      !isSelected &&
                      "border-sand bg-surface-light hover:border-rust cursor-pointer",
                    isSelected && "border-wine bg-wine text-text-on-dark cursor-pointer"
                  )}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <span
                        className={cn(
                          "font-display text-2xl font-semibold block",
                          isSelected ? "text-text-on-dark" : "text-wine"
                        )}
                      >
                        Turno da {shift.name.toLowerCase()}
                      </span>
                      <span
                        className={cn(
                          "text-sm",
                          isSelected ? "text-text-on-dark/85" : "text-muted"
                        )}
                      >
                        Chegada entre {minutesToHHMM(shift.startsAt)} e{" "}
                        {minutesToHHMM(shift.endsAt)}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold",
                          isSelected
                            ? "bg-gold text-text-on-gold"
                            : "bg-cream text-wine border border-sand"
                        )}
                      >
                        {shift.remaining === 1
                          ? "1 vaga livre"
                          : `${shift.remaining} vagas livres`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
            <p className="text-xs text-muted leading-relaxed">
              Se chover ou ficar nublado no dia, avisamos você e remarcamos sem nenhum custo.
            </p>
          </div>
        ) : (
          /* Modos MACHINE, COMBO e FREE: grade de horários */
          <div className="flex flex-col gap-4">
            {availability.mode === "COMBO" && availability.shifts.length > 0 && (
              <div className="rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3.5 py-2.5 text-xs text-muted flex flex-wrap items-center justify-between gap-2">
                <span>
                  Sua vaga no sol da manhã será reservada junto com o horário da máquina abaixo.
                </span>
                <span className="font-semibold text-wine">
                  {availability.shifts[0].remaining}{" "}
                  {availability.shifts[0].remaining === 1 ? "vaga de sol" : "vagas de sol"}
                </span>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {availability.slots.map((slot) => {
                const isSelected =
                  selectedMinutes === slot.minutes &&
                  (!slot.shiftId || selectedShiftId === slot.shiftId);
                return (
                  <button
                    key={`${slot.shiftId ?? "slot"}-${slot.minutes}`}
                    type="button"
                    disabled={!slot.available}
                    onClick={() =>
                      onSelectChoice({
                        date: selectedDate,
                        sunShiftId: slot.shiftId,
                        startMinutes: slot.minutes,
                      })
                    }
                    className={cn(
                      "min-h-11 rounded-[var(--radius-sm)] border text-sm font-semibold tabular-nums transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust",
                      !slot.available &&
                        "border-sand/50 bg-surface-light/40 text-muted/40 line-through cursor-not-allowed",
                      slot.available &&
                        !isSelected &&
                        "border-sand bg-surface-light text-ink hover:border-rust hover:bg-cream cursor-pointer",
                      isSelected &&
                        "border-wine bg-wine text-text-on-dark cursor-pointer"
                    )}
                  >
                    {minutesToHHMM(slot.minutes)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
