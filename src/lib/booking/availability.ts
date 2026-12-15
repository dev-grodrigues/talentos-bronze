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

  // Verifica se existe bloqueio de estúdio inteiro cobrindo todo o expediente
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

  // Verifica se há vaga de sol livre no horário específico dentro de um turno
  const hasFreeSunAt = (
    shift: (typeof sunShifts)[number],
    startMinutes: number,
    durationMin: number
  ): { ok: boolean; blockedReason: string | null } => {
    const slotStartMs = localDateTimeToUtc(isoDate, startMinutes).getTime();
    const slotEndMs = localDateTimeToUtc(isoDate, startMinutes + durationMin).getTime();

    const blocking = blocks.find((b) => {
      if (b.scope === "MACHINE_ONLY") return false;
      if (b.sunShiftId && b.sunShiftId !== shift.id) return false;
      return overlaps(slotStartMs, slotEndMs, b.startAt.getTime(), b.endAt.getTime());
    });
    if (blocking) return { ok: false, blockedReason: blocking.reason };

    const overlappingSeats = reservations
      .filter(
        (r) =>
          r.kind === "SUN" &&
          r.sunShiftId === shift.id &&
          overlaps(slotStartMs, slotEndMs, r.startAt.getTime(), r.endAt.getTime())
      )
      .reduce((sum, r) => sum + r.seats, 0);

    return { ok: overlappingSeats + 1 <= shift.capacity, blockedReason: null };
  };

  // Verifica se existe máquina livre no horário específico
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

  // -------------------------------------------------------------------------
  // 1. Turnos de sol configurados para o dia
  // -------------------------------------------------------------------------
  const activeShiftsForDay = needsSun
    ? sunShifts.filter((s) => s.weekdays.includes(wd))
    : [];

  const shiftAvailabilities: ShiftAvailability[] = activeShiftsForDay.map((shift) => {
    const shiftStartMs = localDateTimeToUtc(isoDate, shift.startsAt).getTime();
    const shiftEndMs = localDateTimeToUtc(isoDate, shift.endsAt).getTime();

    const fullShiftBlock = blocks.find((b) => {
      if (b.scope === "MACHINE_ONLY") return false;
      if (b.sunShiftId && b.sunShiftId !== shift.id) return false;
      return b.startAt.getTime() <= shiftStartMs && b.endAt.getTime() >= shiftEndMs;
    });

    const latestAllowedStartMs = shiftEndMs - resolved.sunMinutes * 60_000;
    const bookable = minStartUtcMs <= latestAllowedStartMs;

    return {
      id: shift.id,
      name: shift.name,
      startsAt: shift.startsAt,
      endsAt: shift.endsAt,
      capacity: shift.capacity,
      remaining: fullShiftBlock ? 0 : shift.capacity,
      blockedReason: fullShiftBlock ? fullShiftBlock.reason : null,
      bookable,
    };
  });

  // -------------------------------------------------------------------------
  // 2. Geração de horários (agora TODOS os modos escolhem horário exato!)
  // -------------------------------------------------------------------------
  const step = Math.max(settings.machineSlotStepMinutes, 10);
  const slots: TimeSlot[] = [];
  let sawRainBlock = shiftAvailabilities.some((s) => s.blockedReason === "RAIN");

  if (resolved.mode === "SUN") {
    for (const shift of activeShiftsForDay) {
      const windowStart = Math.max(shift.startsAt, businessHours.opensAt);
      const windowEnd = Math.min(shift.endsAt, businessHours.closesAt);

      for (let min = windowStart; min + resolved.sunMinutes <= windowEnd; min += step) {
        if (!fitsBusinessHours(min, resolved.sunMinutes)) continue;
        const startMs = localDateTimeToUtc(isoDate, min).getTime();
        const withinAdvance = startMs >= minStartUtcMs;
        const sunCheck = hasFreeSunAt(shift, min, resolved.sunMinutes);
        if (sunCheck.blockedReason === "RAIN") sawRainBlock = true;
        slots.push({
          minutes: min,
          available: withinAdvance && sunCheck.ok,
          shiftId: shift.id,
        });
      }
    }
  } else if (resolved.mode === "MACHINE") {
    for (
      let min = businessHours.opensAt;
      min + resolved.machineMinutes <= businessHours.closesAt;
      min += step
    ) {
      if (!fitsBusinessHours(min, resolved.machineMinutes)) continue;
      const startMs = localDateTimeToUtc(isoDate, min).getTime();
      const withinAdvance = startMs >= minStartUtcMs;
      slots.push({ minutes: min, available: withinAdvance && hasFreeMachine(min) });
    }
  } else if (resolved.mode === "COMBO") {
    for (const shift of activeShiftsForDay) {
      const windowStart = Math.max(shift.startsAt, businessHours.opensAt);
      const windowEnd = Math.min(shift.endsAt, businessHours.closesAt);

      for (let min = windowStart; min + resolved.machineMinutes <= windowEnd; min += step) {
        if (!fitsBusinessHours(min, resolved.machineMinutes)) continue;
        const startMs = localDateTimeToUtc(isoDate, min).getTime();
        const withinAdvance = startMs >= minStartUtcMs;
        const sunCheck = hasFreeSunAt(shift, min, resolved.sunMinutes);
        if (sunCheck.blockedReason === "RAIN") sawRainBlock = true;
        slots.push({
          minutes: min,
          available: withinAdvance && sunCheck.ok && hasFreeMachine(min),
          shiftId: shift.id,
        });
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
      slots.push({ minutes: min, available: startMs >= minStartUtcMs && !blocked });
    }
  }

  // Mensagem clara quando não há nenhum horário livre no dia
  let unavailableReason: string | null = null;
  if (!slots.some((s) => s.available)) {
    if (sawRainBlock) {
      unavailableReason = BLOCK_REASON_LABELS.RAIN;
    } else if (needsSun && activeShiftsForDay.length === 0) {
      unavailableReason = "Não há atendimento de sol disponível neste dia da semana.";
    } else if (needsMachine || needsSun || resolved.mode === "FREE") {
      unavailableReason = "Sem horários livres nesta data. Escolha outro dia ou entre na lista de espera.";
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
