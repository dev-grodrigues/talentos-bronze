"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, Input, StatusBadge } from "@/components/ui";
import { cn, formatCurrencyBRL } from "@/lib/formatters";
import { formatStoredPhone, maskBrPhone } from "@/lib/phone";
import { addDaysIso, describeIsoDate, minutesToHHMM } from "@/lib/time";
import {
  createScheduleBlockAction,
  createStaffAppointmentAction,
  deleteScheduleBlockAction,
  prepareWhatsAppNotificationAction,
  updateAppointmentStatusAction,
  type AffectedClientNotice,
} from "./actions";
import type { AppointmentStatusValue, StaffRoleValue } from "@/types/domain";

export type AgendaViewMode = "day" | "week" | "month";

export interface AgendaAppointmentDTO {
  id: string;
  publicCode: string;
  status: AppointmentStatusValue;
  localDate: string; // YYYY-MM-DD
  timeLabel: string;
  clientName: string;
  clientPhone: string;
  servicesLabel: string;
  hasSun: boolean;
  hasMachine: boolean;
  totalCents: number;
  discountCents: number;
  clientNotes: string | null;
  reminderSent: boolean;
  usesPackage: boolean;
}

export interface AgendaBlockDTO {
  id: string;
  reason: string;
  scope: string;
  dateLabel: string;
  timeLabel: string;
  description: string | null;
}

export interface AgendaResourceOption {
  id: string;
  name: string;
  startsAt?: number;
  endsAt?: number;
  capacity: number;
}

export interface AgendaServiceOption {
  id: string;
  name: string;
  type: string;
  priceCents: number;
  sunMinutes: number;
  machineMinutes: number;
}

interface AgendaViewProps {
  role: StaffRoleValue;
  view: AgendaViewMode;
  focusDate: string;
  rangeLabel: string;
  appointments: AgendaAppointmentDTO[];
  blocks: AgendaBlockDTO[];
  sunSummary: { used: number; capacity: number };
  sunShifts: AgendaResourceOption[];
  machines: AgendaResourceOption[];
  services: AgendaServiceOption[];
  weekDates: string[];
  monthDates: Array<{ iso: string; inMonth: boolean; dayNum: number }>;
  todayIso: string;
}

const REASON_LABELS: Record<string, string> = {
  RAIN: "Chuva / nublado",
  DAY_OFF: "Folga",
  MAINTENANCE: "Manutenção",
  HOLIDAY: "Feriado",
  OTHER: "Outro",
};

const SCOPE_LABELS: Record<string, string> = {
  WHOLE_STUDIO: "Estúdio inteiro",
  SUN_ONLY: "Somente sol",
  MACHINE_ONLY: "Máquina",
};

export function AgendaView({
  role,
  view,
  focusDate,
  rangeLabel,
  appointments,
  blocks,
  sunSummary,
  sunShifts,
  machines,
  services,
  weekDates,
  monthDates,
  todayIso,
}: AgendaViewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal de bloqueio (chuva / folga)
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockDate, setBlockDate] = useState(focusDate);
  const [blockReason, setBlockReason] = useState<"RAIN" | "DAY_OFF" | "MAINTENANCE" | "HOLIDAY" | "OTHER">("RAIN");
  const [blockScope, setBlockScope] = useState<"SUN_ONLY" | "WHOLE_STUDIO" | "MACHINE_ONLY">("SUN_ONLY");
  const [blockShiftId, setBlockShiftId] = useState(sunShifts[0]?.id ?? "");
  const [blockMachineId, setBlockMachineId] = useState(machines[0]?.id ?? "");
  const [blockDesc, setBlockDesc] = useState("");
  const [markAffectedRain, setMarkAffectedRain] = useState(true);
  const [affectedNotices, setAffectedNotices] = useState<AffectedClientNotice[] | null>(null);

  // Modal de novo agendamento manual
  const [newOpen, setNewOpen] = useState(false);
  const [newServiceId, setNewServiceId] = useState(services[0]?.id ?? "");
  const [newDate, setNewDate] = useState(focusDate);
  const [newTime, setNewTime] = useState("08:00");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newNotes, setNewNotes] = useState("");

  const canManage = role === "ADMIN" || role === "RECEPTION";

  const stepDays = view === "day" ? 1 : view === "week" ? 7 : 30;
  const prevDate = addDaysIso(focusDate, -stepDays);
  const nextDate = addDaysIso(focusDate, stepDays);

  const handleSendWhatsAppTemplate = (
    appointmentId: string,
    templateKey: "BOOKING_CONFIRMATION" | "BOOKING_REMINDER"
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await prepareWhatsAppNotificationAction(appointmentId, templateKey);
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      window.open(res.whatsappUrl, "_blank", "noopener,noreferrer");
      router.refresh();
    });
  };

  const handleStatusChange = (id: string, status: AppointmentStatusValue) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAppointmentStatusAction(id, status);
      if (!res.ok) setFeedback(res.error);
      else router.refresh();
    });
  };

  const handleCreateBlock = () => {
    setFeedback(null);
    const chosenShift = sunShifts.find((s) => s.id === blockShiftId) ?? sunShifts[0];
    const startMinutes =
      blockScope === "SUN_ONLY" && chosenShift?.startsAt !== undefined
        ? chosenShift.startsAt
        : 7 * 60;
    const endMinutes =
      blockScope === "SUN_ONLY" && chosenShift?.endsAt !== undefined
        ? chosenShift.endsAt
        : 19 * 60;

    startTransition(async () => {
      const res = await createScheduleBlockAction({
        date: blockDate,
        reason: blockReason,
        scope: blockScope,
        sunShiftId: blockScope === "SUN_ONLY" ? chosenShift?.id : undefined,
        machineId: blockScope === "MACHINE_ONLY" ? blockMachineId : undefined,
        startMinutes,
        endMinutes,
        description: blockDesc || undefined,
        markAffectedAsRain: blockReason === "RAIN" ? markAffectedRain : false,
      });

      if (!res.ok) {
        setFeedback(res.error);
        return;
      }

      setAffectedNotices(res.affected);
      if (res.affected.length === 0) {
        setBlockOpen(false);
        setBlockDesc("");
        setFeedback("Bloqueio registrado. Nenhum agendamento ativo foi afetado.");
      }
      router.refresh();
    });
  };

  const handleDeleteBlock = (blockId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteScheduleBlockAction(blockId);
      if (!res.ok) setFeedback(res.error);
      else {
        setFeedback("Bloqueio removido e vagas liberadas.");
        router.refresh();
      }
    });
  };

  const handleCreateStaffBooking = () => {
    setFeedback(null);
    const svc = services.find((s) => s.id === newServiceId);
    if (!svc) return;

    const [hh, mm] = newTime.split(":").map(Number);
    const startMin = (hh || 8) * 60 + (mm || 0);
    const needsSun = svc.sunMinutes > 0;
    const needsMachineOrFree = svc.machineMinutes > 0 || svc.type === "ADDON";

    startTransition(async () => {
      const res = await createStaffAppointmentAction({
        serviceIds: [svc.id],
        date: newDate,
        sunShiftId: needsSun ? sunShifts[0]?.id : undefined,
        startMinutes: needsMachineOrFree ? startMin : undefined,
        name: newName,
        phone: newPhone,
        notes: newNotes || undefined,
      });

      if (!res.ok) {
        setFeedback(res.error);
        return;
      }

      setNewOpen(false);
      setNewName("");
      setNewPhone("");
      setNewNotes("");
      setFeedback(`Agendamento ${res.code} criado para ${res.firstName}.`);
      router.refresh();
    });
  };

  const byDate = new Map<string, AgendaAppointmentDTO[]>();
  for (const apt of appointments) {
    const list = byDate.get(apt.localDate) ?? [];
    list.push(apt);
    byDate.set(apt.localDate, list);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho e ações principais */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-wine leading-tight">
            Agenda interna
          </h1>
          <p className="text-sm text-muted capitalize mt-0.5">{rangeLabel}</p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setBlockDate(focusDate);
                setAffectedNotices(null);
                setBlockOpen(true);
              }}
            >
              Bloquear por chuva / folga
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setNewDate(focusDate);
                setNewOpen(true);
              }}
            >
              Novo agendamento
            </Button>
          </div>
        )}
      </div>

      {/* Controles de visão (diária / semanal / mensal) + navegação */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-sand bg-cream p-3">
        <div className="flex items-center gap-1.5">
          {(["day", "week", "month"] as AgendaViewMode[]).map((mode) => (
            <Link
              key={mode}
              href={`/agenda?view=${mode}&date=${focusDate}`}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors",
                view === mode
                  ? "bg-wine text-text-on-dark"
                  : "text-wine hover:bg-sand/50"
              )}
            >
              {mode === "day" ? "Dia" : mode === "week" ? "Semana" : "Mês"}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/agenda?view=${view}&date=${prevDate}`}
            className="rounded-full border border-sand bg-surface-light px-3 py-1.5 text-xs font-semibold text-ink hover:border-rust"
          >
            Anterior
          </Link>
          <Link
            href={`/agenda?view=${view}&date=${todayIso}`}
            className="rounded-full border border-sand bg-surface-light px-3 py-1.5 text-xs font-semibold text-wine hover:border-rust"
          >
            Hoje
          </Link>
          <Link
            href={`/agenda?view=${view}&date=${nextDate}`}
            className="rounded-full border border-sand bg-surface-light px-3 py-1.5 text-xs font-semibold text-ink hover:border-rust"
          >
            Próximo
          </Link>
        </div>
      </div>

      {/* Feedback de ação */}
      {feedback && (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-gold bg-cream px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold text-wine underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Indicadores rápidos do dia (na visão diária) */}
      {view === "day" && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[var(--radius-md)] border border-sand bg-cream px-4 py-3.5">
            <span className="text-xs text-muted block">Vagas de sol (manhã)</span>
            <span className="font-display text-2xl font-bold text-wine">
              {sunSummary.used} / {sunSummary.capacity} ocupadas
            </span>
          </div>
          <div className="rounded-[var(--radius-md)] border border-sand bg-cream px-4 py-3.5">
            <span className="text-xs text-muted block">Agendamentos ativos</span>
            <span className="font-display text-2xl font-bold text-wine">
              {appointments.filter((a) => a.status === "CONFIRMED" || a.status === "PENDING").length}
            </span>
          </div>
          <div className="rounded-[var(--radius-md)] border border-sand bg-cream px-4 py-3.5">
            <span className="text-xs text-muted block">Bloqueios ativos</span>
            <span className="font-display text-2xl font-bold text-wine">
              {blocks.length}
            </span>
          </div>
        </div>
      )}

      {/* Bloqueios ativos no período */}
      {blocks.length > 0 && (
        <div className="flex flex-col gap-2">
          {blocks.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-status-rain/40 bg-status-rain/10 px-4 py-3 text-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                <span className="font-semibold text-status-rain">
                  Bloqueio: {REASON_LABELS[b.reason] ?? b.reason}
                </span>
                <span className="text-ink">
                  {b.dateLabel} · {b.timeLabel} ({SCOPE_LABELS[b.scope] ?? b.scope})
                </span>
                {b.description && <span className="text-xs text-muted">— {b.description}</span>}
              </div>
              {canManage && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => handleDeleteBlock(b.id)}
                  className="text-xs font-semibold text-wine underline underline-offset-4 hover:text-rust cursor-pointer"
                >
                  Remover bloqueio
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* VISÃO DIÁRIA */}
      {view === "day" && (
        <div className="flex flex-col gap-3">
          {appointments.length === 0 ? (
            <Card variant="cream" className="text-center py-10">
              <p className="font-display text-2xl text-wine">
                Nenhum agendamento nesta data
              </p>
              <p className="mt-1 text-sm text-muted">
                As reservas feitas pela página pública ou pela recepção aparecem aqui.
              </p>
            </Card>
          ) : (
            appointments.map((apt) => (
              <div
                key={apt.id}
                className="rounded-[var(--radius-md)] border border-sand bg-cream p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-2xl font-semibold text-wine">
                        {apt.clientName}
                      </span>
                      <StatusBadge status={apt.status} />
                      <span className="rounded bg-surface-light border border-sand px-2 py-0.5 text-xs font-mono text-muted">
                        {apt.publicCode}
                      </span>
                      {apt.usesPackage && (
                        <span className="rounded-full bg-gold/25 px-2.5 py-0.5 text-[11px] font-semibold text-text-on-gold">
                          Pacote
                        </span>
                      )}
                      {apt.reminderSent && (
                        <span className="rounded-full bg-status-confirmed/15 px-2.5 py-0.5 text-[11px] font-semibold text-status-confirmed">
                          Lembrete enviado
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-ink font-medium">
                      {apt.servicesLabel} · <span className="text-rust">{apt.timeLabel}</span>
                    </p>
                    <p className="text-xs text-muted">
                      WhatsApp: {formatStoredPhone(apt.clientPhone)}
                      {apt.clientNotes ? ` · Obs.: ${apt.clientNotes}` : ""}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="font-display text-2xl font-bold text-wine tabular-nums">
                      {formatCurrencyBRL(apt.totalCents)}
                    </span>
                    {apt.discountCents > 0 && (
                      <span className="block text-xs text-status-confirmed">
                        Desconto −{formatCurrencyBRL(apt.discountCents)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Ações rápidas */}
                <div className="flex flex-wrap items-center gap-2 border-t border-sand/80 pt-3">
                  {apt.status === "PENDING" && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={pending}
                      onClick={() => handleStatusChange(apt.id, "CONFIRMED")}
                    >
                      Confirmar
                    </Button>
                  )}
                  {(apt.status === "CONFIRMED" || apt.status === "PENDING") && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={pending}
                        onClick={() => handleStatusChange(apt.id, "COMPLETED")}
                      >
                        Marcar concluído
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        onClick={() => handleStatusChange(apt.id, "NO_SHOW")}
                      >
                        Falta
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        onClick={() => handleStatusChange(apt.id, "CANCELLED")}
                      >
                        Cancelar
                      </Button>
                    </>
                  )}
                  {canManage && (apt.status === "CONFIRMED" || apt.status === "PENDING") && (
                    <div className="ml-auto flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          handleSendWhatsAppTemplate(apt.id, "BOOKING_CONFIRMATION")
                        }
                        className="text-xs font-semibold text-wine underline underline-offset-4 hover:text-rust cursor-pointer"
                      >
                        Confirmar WhatsApp
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          handleSendWhatsAppTemplate(apt.id, "BOOKING_REMINDER")
                        }
                        className="text-xs font-semibold text-rust underline underline-offset-4 hover:text-wine cursor-pointer"
                      >
                        {apt.reminderSent ? "Reenviar lembrete" : "Enviar lembrete"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* VISÃO SEMANAL */}
      {view === "week" && (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDates.map((iso) => {
            const info = describeIsoDate(iso);
            const list = byDate.get(iso) ?? [];
            const isToday = iso === todayIso;
            return (
              <div
                key={iso}
                className={cn(
                  "rounded-[var(--radius-md)] border p-3 flex flex-col gap-2 min-h-40",
                  isToday ? "border-wine bg-cream" : "border-sand bg-surface-light"
                )}
              >
                <Link
                  href={`/agenda?view=day&date=${iso}`}
                  className="flex items-baseline justify-between border-b border-sand pb-1.5 hover:text-rust"
                >
                  <span className="text-xs font-semibold uppercase text-muted">
                    {info.weekdayShort}
                  </span>
                  <span className="font-display text-xl font-bold text-wine">
                    {info.day}
                  </span>
                </Link>
                {list.length === 0 ? (
                  <span className="text-xs text-muted/70 pt-2">Livre</span>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {list.map((apt) => (
                      <Link
                        key={apt.id}
                        href={`/agenda?view=day&date=${iso}`}
                        className="rounded border border-sand bg-cream px-2 py-1.5 text-xs hover:border-rust"
                      >
                        <span className="block font-semibold text-wine truncate">
                          {apt.clientName}
                        </span>
                        <span className="block text-[11px] text-muted truncate">
                          {apt.timeLabel}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VISÃO MENSAL */}
      {view === "month" && (
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((wd) => (
            <div
              key={wd}
              className="text-center text-xs font-semibold text-muted py-1"
            >
              {wd}
            </div>
          ))}
          {monthDates.map((cell) => {
            const list = byDate.get(cell.iso) ?? [];
            const activeCount = list.filter(
              (a) => a.status === "CONFIRMED" || a.status === "PENDING"
            ).length;
            return (
              <Link
                key={cell.iso}
                href={`/agenda?view=day&date=${cell.iso}`}
                className={cn(
                  "rounded-[var(--radius-sm)] border p-2 min-h-20 flex flex-col justify-between transition-colors",
                  !cell.inMonth && "opacity-40 border-sand/50 bg-surface-light",
                  cell.inMonth &&
                    (cell.iso === todayIso
                      ? "border-wine bg-cream"
                      : "border-sand bg-surface-light hover:bg-cream")
                )}
              >
                <span className="font-display text-lg font-semibold text-wine">
                  {cell.dayNum}
                </span>
                {activeCount > 0 && (
                  <span className="inline-flex w-fit rounded-full bg-gold/35 px-2 py-0.5 text-[11px] font-semibold text-text-on-gold">
                    {activeCount} {activeCount === 1 ? "reserva" : "reservas"}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}

      {/* MODAL: Bloqueio por chuva / folga / manutenção */}
      {blockOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
          <div className="w-full max-w-lg rounded-[var(--radius-lg)] border border-sand bg-surface-light p-6 shadow-xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-semibold text-wine">
                  Bloquear agenda
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Bloqueie um turno por chuva, manutenção, feriado ou folga.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBlockOpen(false)}
                className="text-sm font-semibold text-muted hover:text-wine cursor-pointer"
              >
                Fechar
              </button>
            </div>

            {affectedNotices && affectedNotices.length > 0 ? (
              <div className="flex flex-col gap-4">
                <div className="rounded-[var(--radius-md)] border border-status-rain/40 bg-status-rain/10 p-4 text-sm text-ink">
                  <strong>Bloqueio salvo!</strong> {affectedNotices.length}{" "}
                  {affectedNotices.length === 1
                    ? "cliente teve o agendamento afetado"
                    : "clientes tiveram agendamentos afetados"}
                  . Envie o aviso de remarcação gratuita pelo WhatsApp abaixo:
                </div>

                <div className="flex flex-col gap-2.5">
                  {affectedNotices.map((n) => (
                    <div
                      key={n.appointmentId}
                      className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-sand bg-cream p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-wine truncate">
                          {n.clientName} ({n.publicCode})
                        </p>
                        <p className="text-xs text-muted truncate">
                          {n.servicesLabel} · {formatStoredPhone(n.clientPhone)}
                        </p>
                      </div>
                      <a
                        href={n.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0"
                      >
                        <Button variant="primary" size="sm">
                          Avisar WhatsApp
                        </Button>
                      </a>
                    </div>
                  ))}
                </div>

                <Button variant="secondary" onClick={() => setBlockOpen(false)}>
                  Concluir
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <Input
                  label="Data"
                  type="date"
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-ink">Motivo</label>
                    <select
                      value={blockReason}
                      onChange={(e) => {
                        const val = e.target.value as typeof blockReason;
                        setBlockReason(val);
                        if (val === "RAIN") setBlockScope("SUN_ONLY");
                      }}
                      className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
                    >
                      <option value="RAIN">Chuva / nublado</option>
                      <option value="DAY_OFF">Folga</option>
                      <option value="MAINTENANCE">Manutenção</option>
                      <option value="HOLIDAY">Feriado</option>
                      <option value="OTHER">Outro</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-ink">Abrangência</label>
                    <select
                      value={blockScope}
                      onChange={(e) => setBlockScope(e.target.value as typeof blockScope)}
                      className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
                    >
                      <option value="SUN_ONLY">Somente sol (manhã)</option>
                      <option value="WHOLE_STUDIO">Estúdio inteiro</option>
                      <option value="MACHINE_ONLY">Máquina específica</option>
                    </select>
                  </div>
                </div>

                {blockScope === "SUN_ONLY" && sunShifts.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-ink">Turno de sol</label>
                    <select
                      value={blockShiftId}
                      onChange={(e) => setBlockShiftId(e.target.value)}
                      className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
                    >
                      {sunShifts.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({minutesToHHMM(s.startsAt ?? 420)} – {minutesToHHMM(s.endsAt ?? 660)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {blockScope === "MACHINE_ONLY" && machines.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-ink">Máquina</label>
                    <select
                      value={blockMachineId}
                      onChange={(e) => setBlockMachineId(e.target.value)}
                      className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
                    >
                      {machines.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <Input
                  label="Observação (opcional)"
                  placeholder="Ex.: Frente fria com chuva pela manhã"
                  value={blockDesc}
                  onChange={(e) => setBlockDesc(e.target.value)}
                />

                {blockReason === "RAIN" && (
                  <label className="flex items-start gap-2.5 text-sm text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={markAffectedRain}
                      onChange={(e) => setMarkAffectedRain(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-wine"
                    />
                    <span>
                      Marcar agendamentos de sol afetados como{" "}
                      <strong>Remarcado por chuva</strong> e liberar as vagas
                    </span>
                  </label>
                )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <Button variant="secondary" onClick={() => setBlockOpen(false)}>
                    Cancelar
                  </Button>
                  <Button variant="primary" disabled={pending} onClick={handleCreateBlock}>
                    {pending ? "Bloqueando..." : "Salvar bloqueio"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Novo agendamento manual pela recepção */}
      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
          <div className="w-full max-w-lg rounded-[var(--radius-lg)] border border-sand bg-surface-light p-6 shadow-xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-display text-3xl font-semibold text-wine">
                Novo agendamento
              </h2>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="text-sm font-semibold text-muted hover:text-wine cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-ink">Serviço</label>
              <select
                value={newServiceId}
                onChange={(e) => setNewServiceId(e.target.value)}
                className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {formatCurrencyBRL(s.priceCents)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Data"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
              />
              <Input
                label="Horário (máquina / avulso)"
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
              />
            </div>

            <Input
              label="Nome da cliente"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome completo"
            />

            <Input
              label="WhatsApp"
              value={newPhone}
              onChange={(e) => setNewPhone(maskBrPhone(e.target.value))}
              placeholder="(71) 99999-9999"
            />

            <Input
              label="Observação (opcional)"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Ex.: agendado pelo WhatsApp"
            />

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="secondary" onClick={() => setNewOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                disabled={pending || !newName.trim() || newPhone.replace(/\D/g, "").length < 10}
                onClick={handleCreateStaffBooking}
              >
                {pending ? "Salvando..." : "Criar agendamento"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
