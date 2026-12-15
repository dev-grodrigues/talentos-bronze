import "server-only";
import { prisma } from "@/lib/db";
import {
  diffDaysIso,
  isoDateToDbDate,
  localDateTimeToUtc,
  todayIsoDate,
  weekdayOf,
} from "@/lib/time";
import { resolveSelection } from "./selection";
import type { AvailabilityResult, ShiftAvailability, TimeSlot } from "./types";

const ACTIVE_RESERVATION_STATUSES = ["PENDING", "CONFIRMED"] as const;

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

const BLOCK_REASON_LABELS: Record<string, string> = {
  RAIN: "Dia bloqueado por chuva ou tempo nublado. Você pode escolher outra data ou optar pelo bronze na máquina.",
  HOLIDAY: "Feriado — estúdio fechado nesta data.",
  DAY_OFF: "Folga do estúdio nesta data.",
  MAINTENANCE: "Manutenção programada nesta data.",
  OTHER: "Agenda fechada nesta data.",
};

export async function getAvailabilityForDate(
  serviceIds: string[],
  isoDate: string,
  now: Date = new Date()
): Promise<AvailabilityResult> {
  const [settings, services] = await Promise.all([
    prisma.studioSettings.findUnique({ where: { id: 1 } }),
    prisma.service.findMany({
      where: { id: { in: serviceIds }, active: true },
    }),
  ]);

  if (!settings) {
    throw new Error("Configurações do estúdio não encontradas. Execute o seed.");
  }

  // Preservar validação com a mesma ordem/conjunto encontrado
  const resolved = resolveSelection(services);
  if ("error" in resolved) {
    return {
      date: isoDate,
      mode: "SUN",
      unavailableReason: resolved.error,
      shifts: [],
      slots: [],
    };
  }

  const today = todayIsoDate(now);
  const daysAhead = diffDaysIso(isoDate, today);

  if (daysAhead < 0) {
    return {
      date: isoDate,
      mode: resolved.mode,
      unavailableReason: "Escolha uma data a partir de hoje.",
      shifts: [],
      slots: [],
    };
  }

  if (daysAhead > settings.maxBookingAdvanceDays) {
    return {
      date: isoDate,
      mode: resolved.mode,
      unavailableReason: `Agendamentos estão abertos para os próximos ${settings.maxBookingAdvanceDays} dias.`,
      shifts: [],
      slots: [],
    };
  }

  const wd = weekdayOf(isoDate);
  const businessHours = await prisma.businessHours.findUnique({
    where: { weekday: wd },
  });

  if (!businessHours || !businessHours.isOpen) {
    return {
      date: isoDate,
      mode: resolved.mode,
      unavailableReason: "O estúdio não abre neste dia da semana.",
      shifts: [],
      slots: [],
    };
  }

  const dayStartUtc = localDateTimeToUtc(isoDate, 0);
  const dayEndUtc = localDateTimeToUtc(isoDate, 24 * 60);
  const dbDate = isoDateToDbDate(isoDate);
  const minStartUtcMs = now.getTime() + settings.minBookingAdvanceMinutes * 60_000;

  const [machines, sunShifts, blocks, reservations] = await Promise.all([
    prisma.machine.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.sunShift.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.scheduleBlock.findMany({
      where: {
        startAt: { lt: dayEndUtc },
        endAt: { gt: dayStartUtc },
      },
    }),
    prisma.resourceReservation.findMany({
      where: {
        localDate: dbDate,
        active: true,
        appointment: { status: { in: [...ACTIVE_RESERVATION_STATUSES] } },
      },
    }),
  ]);

  // Verifica se existe um bloqueio de estúdio inteiro cobrindo todo o expediente
  const openStartMs = localDateTimeToUtc(isoDate, businessHours.opensAt).getTime();
  const openEndMs = localDateTimeToUtc(isoDate, businessHours.closesAt).getTime();
  const fullStudioBlock = blocks.find(
    (b) =>
      b.scope === "WHOLE_STUDIO" &&
      b.startAt.getTime() <= openStartMs &&
      b.endAt.getTime() >= openEndMs
  );

  if (fullStudioBlock) {
    return {
      date: isoDate,
      mode: resolved.mode,
      unavailableReason:
        fullStudioBlock.description ||
        BLOCK_REASON_LABELS[fullStudioBlock.reason] ||
        "Agenda fechada nesta data.",
      shifts: [],
      slots: [],
    };
  }

  const needsSun = resolved.mode === "SUN" || resolved.mode === "COMBO";
  const needsMachine = resolved.mode === "MACHINE" || resolved.mode === "COMBO";

  // -------------------------------------------------------------------------
  // 1. Disponibilidade de turnos de sol
  // -------------------------------------------------------------------------
  const shiftAvailabilities: ShiftAvailability[] = [];
  if (needsSun) {
    const activeShiftsForDay = sunShifts.filter((s) => s.weekdays.includes(wd));

    for (const shift of activeShiftsForDay) {
      const shiftStartMs = localDateTimeToUtc(isoDate, shift.startsAt).getTime();
      const shiftEndMs = localDateTimeToUtc(isoDate, shift.endsAt).getTime();

      const blocking = blocks.find((b) => {
        if (b.scope === "MACHINE_ONLY") return false;
        if (b.sunShiftId && b.sunShiftId !== shift.id) return false;
        return overlaps(shiftStartMs, shiftEndMs, b.startAt.getTime(), b.endAt.getTime());
      });

      const usedSeats = reservations
        .filter((r) => r.kind === "SUN" && r.sunShiftId === shift.id)
        .reduce((sum, r) => sum + r.seats, 0);

      const remaining = blocking ? 0 : Math.max(0, shift.capacity - usedSeats);
      // Para sol puro, permite reservar enquanto o início da sessão (ou fim menos duração) ainda respeita antecedência
      const latestAllowedStartMs = shiftEndMs - resolved.sunMinutes * 60_000;
      const bookable = minStartUtcMs <= latestAllowedStartMs;

      shiftAvailabilities.push({
        id: shift.id,
        name: shift.name,
        startsAt: shift.startsAt,
        endsAt: shift.endsAt,
        capacity: shift.capacity,
        remaining,
        blockedReason: blocking ? blocking.reason : null,
        bookable,
      });
    }
  }

  // -------------------------------------------------------------------------
  // 2. Helper para verificar se existe máquina livre num intervalo
  // -------------------------------------------------------------------------
  const hasFreeMachine = (startMinutes: number): boolean => {
    if (machines.length === 0) return false;
    const slotStartMs = localDateTimeToUtc(isoDate, startMinutes).getTime();
    const slotEndMs = localDateTimeToUtc(
      isoDate,
      startMinutes + resolved.machineMinutes
    ).getTime();
    const slotBufferEndMs =
      slotEndMs + settings.machineCleaningBufferMinutes * 60_000;

    for (const machine of machines) {
      const machineBlocked = blocks.some((b) => {
        if (b.scope === "SUN_ONLY") return false;
        if (b.scope === "MACHINE_ONLY" && b.machineId && b.machineId !== machine.id) {
          return false;
        }
        return overlaps(slotStartMs, slotEndMs, b.startAt.getTime(), b.endAt.getTime());
      });
      if (machineBlocked) continue;

      const overlappingSeats = reservations
        .filter(
          (r) =>
            r.kind === "MACHINE" &&
            r.machineId === machine.id &&
            overlaps(slotStartMs, slotBufferEndMs, r.startAt.getTime(), r.bufferEndAt.getTime())
        )
        .reduce((sum, r) => sum + r.seats, 0);

      if (overlappingSeats + 1 <= machine.capacity) {
        return true;
      }
    }
    return false;
  };

  // Helper para verificar expediente e intervalo
  const fitsBusinessHours = (startMin: number, durationMin: number): boolean => {
    const endMin = startMin + durationMin;
    if (startMin < businessHours.opensAt || endMin > businessHours.closesAt) {
      return false;
    }
    if (
      businessHours.breakStart !== null &&
      businessHours.breakEnd !== null &&
      overlaps(startMin, endMin, businessHours.breakStart, businessHours.breakEnd)
    ) {
      return false;
    }
    return true;
  };

  // -------------------------------------------------------------------------
  // 3. Geração de horários conforme o modo
  // -------------------------------------------------------------------------
  const step = Math.max(settings.machineSlotStepMinutes, 10);
  const slots: TimeSlot[] = [];

  if (resolved.mode === "MACHINE") {
    for (
      let min = businessHours.opensAt;
      min + resolved.machineMinutes <= businessHours.closesAt;
      min += step
    ) {
      if (!fitsBusinessHours(min, resolved.machineMinutes)) continue;
      const startMs = localDateTimeToUtc(isoDate, min).getTime();
      const withinAdvance = startMs >= minStartUtcMs;
      const available = withinAdvance && hasFreeMachine(min);
      slots.push({ minutes: min, available });
    }
  } else if (resolved.mode === "COMBO") {
    // Horários de máquina dentro de cada turno de sol que tenha vaga e não esteja bloqueado
    for (const shift of shiftAvailabilities) {
      const shiftUsable = shift.remaining > 0 && !shift.blockedReason;
      for (
        let min = Math.max(shift.startsAt, businessHours.opensAt);
        min + resolved.machineMinutes <= Math.min(shift.endsAt, businessHours.closesAt);
        min += step
      ) {
        if (!fitsBusinessHours(min, resolved.machineMinutes)) continue;
        const startMs = localDateTimeToUtc(isoDate, min).getTime();
        const withinAdvance = startMs >= minStartUtcMs;
        const available = shiftUsable && withinAdvance && hasFreeMachine(min);
        slots.push({ minutes: min, available, shiftId: shift.id });
      }
    }
  } else if (resolved.mode === "FREE") {
    for (
      let min = businessHours.opensAt;
      min + resolved.totalMinutes <= businessHours.closesAt;
      min += step
    ) {
      if (!fitsBusinessHours(min, resolved.totalMinutes)) continue;
      const startMs = localDateTimeToUtc(isoDate, min).getTime();
      const endMs = localDateTimeToUtc(isoDate, min + resolved.totalMinutes).getTime();
      const blocked = blocks.some(
        (b) =>
          b.scope === "WHOLE_STUDIO" &&
          overlaps(startMs, endMs, b.startAt.getTime(), b.endAt.getTime())
      );
      const available = startMs >= minStartUtcMs && !blocked;
      slots.push({ minutes: min, available });
    }
  }

  // Mensagem útil quando não há nenhuma opção no dia
  let unavailableReason: string | null = null;
  if (resolved.mode === "SUN") {
    const anyOpenShift = shiftAvailabilities.some((s) => s.remaining > 0 && s.bookable);
    if (!anyOpenShift) {
      const rainBlock = shiftAvailabilities.find((s) => s.blockedReason === "RAIN");
      if (rainBlock) {
        unavailableReason = BLOCK_REASON_LABELS.RAIN;
      } else if (shiftAvailabilities.length === 0) {
        unavailableReason = "Não há turno de sol neste dia da semana.";
      } else if (shiftAvailabilities.every((s) => !s.bookable)) {
        unavailableReason = `O turno da manhã de hoje já passou do prazo mínimo de ${Math.round(settings.minBookingAdvanceMinutes / 60)} h de antecedência.`;
      } else {
        unavailableReason = "Todas as vagas de sol estão preenchidas nesta data.";
      }
    }
  } else if (resolved.mode === "COMBO") {
    const rainBlock = shiftAvailabilities.find((s) => s.blockedReason === "RAIN");
    const anySlot = slots.some((s) => s.available);
    if (!anySlot) {
      if (rainBlock) {
        unavailableReason = BLOCK_REASON_LABELS.RAIN;
      } else if (shiftAvailabilities.every((s) => s.remaining === 0)) {
        unavailableReason = "Sem vagas de sol disponíveis nesta data.";
      } else {
        unavailableReason = "Sem horários disponíveis na máquina para a janela da manhã nesta data.";
      }
    }
  } else if (needsMachine || resolved.mode === "FREE") {
    if (!slots.some((s) => s.available)) {
      unavailableReason = "Sem horários livres nesta data. Escolha outro dia.";
    }
  }

  return {
    date: isoDate,
    mode: resolved.mode,
    unavailableReason,
    shifts: shiftAvailabilities,
    slots,
  };
}
