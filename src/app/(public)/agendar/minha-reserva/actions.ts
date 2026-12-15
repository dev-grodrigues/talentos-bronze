"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { normalizeBrPhone } from "@/lib/phone";
import { checkRateLimit, getRequestIp } from "@/lib/rate-limit";
import { formatTimeBR } from "@/lib/formatters";
import {
  addDaysIso,
  dbDateToIsoDate,
  describeIsoDate,
  isValidIsoDate,
  minutesToHHMM,
  todayIsoDate,
  weekdayOf,
} from "@/lib/time";
import { getAvailabilityForDate } from "@/lib/booking/availability";
import { createPublicBooking } from "@/lib/booking/queries";
import type { AvailabilityResult, DayOption } from "@/lib/booking/types";
import type { AppointmentStatusValue } from "@/types/domain";

export interface FoundBookingDTO {
  id: string;
  publicCode: string;
  status: AppointmentStatusValue;
  localDate: string;
  dateLong: string;
  timeLabel: string;
  serviceIds: string[];
  servicesLabel: string;
  totalCents: number;
  clientName: string;
  clientPhone: string;
  canCancel: boolean;
  canReschedule: boolean;
  isFreeCancellation: boolean;
  freeCancellationHours: number;
  hasPackage: boolean;
  days: DayOption[];
}

const lookupSchema = z.object({
  code: z.string().trim().min(4),
  phone: z.string().trim().min(10),
});

export async function lookupPublicBookingAction(
  raw: z.input<typeof lookupSchema>
): Promise<{ ok: true; booking: FoundBookingDTO } | { ok: false; error: string }> {
  const ip = await getRequestIp();
  const rl = checkRateLimit(`lookup-booking:${ip}`, 15, 15 * 60_000);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Muitas consultas em sequência. Aguarde alguns minutos e tente novamente.",
    };
  }

  const parsed = lookupSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Informe o código da reserva e o WhatsApp." };
  }

  const normalizedPhone = normalizeBrPhone(parsed.data.phone);
  if (!normalizedPhone) {
    return { ok: false, error: "WhatsApp inválido. Informe DDD + número." };
  }

  const cleanCode = parsed.data.code.trim().toUpperCase();
  const [settings, hours, apt] = await Promise.all([
    prisma.studioSettings.findUnique({ where: { id: 1 } }),
    prisma.businessHours.findMany(),
    prisma.appointment.findUnique({
      where: { publicCode: cleanCode },
      include: {
        client: { select: { name: true, phone: true } },
        items: { select: { serviceId: true, serviceName: true, machineMinutes: true } },
        sunShift: { select: { name: true, startsAt: true, endsAt: true } },
      },
    }),
  ]);

  if (!apt || apt.client.phone !== normalizedPhone) {
    return {
      ok: false,
      error: "Não encontramos nenhuma reserva com este código e WhatsApp.",
    };
  }

  const now = new Date();
  const freeMinutes = settings?.freeCancellationMinutes ?? 240;
  const minutesUntilStart = (apt.startAt.getTime() - now.getTime()) / 60_000;
  const isFreeCancellation =
    apt.status === "RESCHEDULED_RAIN" || minutesUntilStart >= freeMinutes;

  const canCancel = apt.status === "CONFIRMED" || apt.status === "PENDING";
  const canReschedule =
    apt.status === "CONFIRMED" ||
    apt.status === "PENDING" ||
    apt.status === "RESCHEDULED_RAIN";

  const hasMachine = apt.items.some((i) => i.machineMinutes > 0);
  let timeLabel = formatTimeBR(apt.startAt);
  if (apt.sunShift && !hasMachine) {
    timeLabel = `${apt.sunShift.name} (${minutesToHHMM(apt.sunShift.startsAt)} às ${minutesToHHMM(apt.sunShift.endsAt)})`;
  } else if (apt.sunShift && hasMachine) {
    timeLabel = `${apt.sunShift.name} · máquina às ${formatTimeBR(apt.startAt)}`;
  }

  const openByWd = new Map(hours.map((h) => [h.weekday, h.isOpen]));
  const today = todayIsoDate(now);
  const days: DayOption[] = [];
  for (let i = 0; i <= 21; i++) {
    const date = addDaysIso(today, i);
    days.push({ date, isOpen: openByWd.get(weekdayOf(date)) ?? false });
  }

  const iso = dbDateToIsoDate(apt.localDate);
  return {
    ok: true,
    booking: {
      id: apt.id,
      publicCode: apt.publicCode,
      status: apt.status,
      localDate: iso,
      dateLong: describeIsoDate(iso).long,
      timeLabel,
      serviceIds: apt.items.map((i) => i.serviceId),
      servicesLabel: apt.items.map((i) => i.serviceName).join(" + "),
      totalCents: apt.totalCents,
      clientName: apt.client.name,
      clientPhone: apt.client.phone,
      canCancel,
      canReschedule,
      isFreeCancellation,
      freeCancellationHours: Math.round(freeMinutes / 60),
      hasPackage: Boolean(apt.clientPackageId),
      days,
    },
  };
}

export async function cancelPublicBookingAction(
  code: string,
  phone: string
): Promise<{ ok: true; lateCancellation: boolean } | { ok: false; error: string }> {
  const ip = await getRequestIp();
  const rl = checkRateLimit(`cancel-booking:${ip}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return { ok: false, error: "Muitas tentativas. Aguarde alguns minutos." };
  }

  const normalizedPhone = normalizeBrPhone(phone);
  if (!normalizedPhone) return { ok: false, error: "WhatsApp inválido." };

  const [settings, apt] = await Promise.all([
    prisma.studioSettings.findUnique({ where: { id: 1 } }),
    prisma.appointment.findUnique({
      where: { publicCode: code.trim().toUpperCase() },
      include: { client: { select: { phone: true } } },
    }),
  ]);

  if (!apt || apt.client.phone !== normalizedPhone) {
    return { ok: false, error: "Reserva não encontrada." };
  }
  if (apt.status !== "CONFIRMED" && apt.status !== "PENDING") {
    return { ok: false, error: "Esta reserva não pode mais ser cancelada." };
  }

  const now = new Date();
  const freeMinutes = settings?.freeCancellationMinutes ?? 240;
  const lateCancellation = (apt.startAt.getTime() - now.getTime()) / 60_000 < freeMinutes;

  await prisma.$transaction(async (tx) => {
    await tx.appointment.update({
      where: { id: apt.id },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancelledBy: "CLIENT",
        lateCancellation,
      },
    });

    await tx.resourceReservation.updateMany({
      where: { appointmentId: apt.id, active: true },
      data: { active: false },
    });

    // Regra de negócio: cancelamento fora do prazo perde o sinal ou a sessão do pacote
    if (lateCancellation) {
      await tx.payment.updateMany({
        where: { appointmentId: apt.id, kind: "DEPOSIT", status: "PAID" },
        data: { status: "FORFEITED" },
      });

      if (apt.clientPackageId) {
        const cp = await tx.clientPackage.findUnique({
          where: { id: apt.clientPackageId },
          select: { id: true, sessionsRemaining: true, status: true },
        });
        if (cp && cp.sessionsRemaining > 0) {
          const next = cp.sessionsRemaining - 1;
          await tx.clientPackage.update({
            where: { id: cp.id },
            data: {
              sessionsRemaining: next,
              status: next === 0 ? "EXHAUSTED" : cp.status,
            },
          });
        }
      }
    }
  });

  revalidatePath("/agenda");
  revalidatePath("/agendar");
  revalidatePath("/financeiro");
  revalidatePath("/pacotes");
  return { ok: true, lateCancellation };
}

export async function getRescheduleAvailabilityAction(
  serviceIds: string[],
  date: string
): Promise<AvailabilityResult> {
  if (!isValidIsoDate(date) || serviceIds.length === 0) {
    return {
      date,
      mode: "SUN",
      unavailableReason: "Escolha uma data válida.",
      shifts: [],
      slots: [],
    };
  }
  return getAvailabilityForDate(serviceIds, date);
}

export async function reschedulePublicBookingAction(input: {
  code: string;
  phone: string;
  date: string;
  sunShiftId?: string;
  startMinutes?: number;
}): Promise<{ ok: true; newCode: string; dateLong: string; timeLabel: string } | { ok: false; error: string }> {
  const ip = await getRequestIp();
  const rl = checkRateLimit(`reschedule-booking:${ip}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return { ok: false, error: "Muitas tentativas. Aguarde alguns minutos." };
  }

  const normalizedPhone = normalizeBrPhone(input.phone);
  if (!normalizedPhone) return { ok: false, error: "WhatsApp inválido." };

  const oldApt = await prisma.appointment.findUnique({
    where: { publicCode: input.code.trim().toUpperCase() },
    include: {
      client: { select: { name: true, phone: true, email: true } },
      items: { select: { serviceId: true } },
    },
  });

  if (!oldApt || oldApt.client.phone !== normalizedPhone) {
    return { ok: false, error: "Reserva original não encontrada." };
  }
  if (
    oldApt.status !== "CONFIRMED" &&
    oldApt.status !== "PENDING" &&
    oldApt.status !== "RESCHEDULED_RAIN"
  ) {
    return { ok: false, error: "Esta reserva não pode ser remarcada." };
  }

  // Libera temporariamente a reserva antiga para não conflitar consigo mesma nem com o intervalo de 48h
  const prevStatus = oldApt.status;
  await prisma.$transaction([
    prisma.appointment.update({
      where: { id: oldApt.id },
      data: {
        status: prevStatus === "RESCHEDULED_RAIN" ? "RESCHEDULED_RAIN" : "RESCHEDULED",
      },
    }),
    prisma.resourceReservation.updateMany({
      where: { appointmentId: oldApt.id, active: true },
      data: { active: false },
    }),
  ]);

  const created = await createPublicBooking({
    serviceIds: oldApt.items.map((i) => i.serviceId),
    date: input.date,
    sunShiftId: input.sunShiftId,
    startMinutes: input.startMinutes,
    name: oldApt.client.name,
    phone: oldApt.client.phone,
    email: oldApt.client.email ?? undefined,
    notes: oldApt.clientNotes ?? undefined,
    acceptedConsent: true,
    acceptedPrivacy: true,
    clientPackageId: oldApt.clientPackageId ?? undefined,
    allowPackageRedemption: Boolean(oldApt.clientPackageId),
  });

  if (!created.ok) {
    // Reverte o agendamento antigo se o novo falhou
    await prisma.$transaction([
      prisma.appointment.update({
        where: { id: oldApt.id },
        data: { status: prevStatus },
      }),
      prisma.resourceReservation.updateMany({
        where: { appointmentId: oldApt.id },
        data: { active: prevStatus === "CONFIRMED" || prevStatus === "PENDING" },
      }),
    ]);
    return { ok: false, error: created.error };
  }

  // Liga o novo agendamento ao antigo
  await prisma.appointment.update({
    where: { publicCode: created.code },
    data: { rescheduledFromId: oldApt.id },
  });

  revalidatePath("/agenda");
  revalidatePath("/agendar");
  return {
    ok: true,
    newCode: created.code,
    dateLong: created.date,
    timeLabel: created.timeLabel,
  };
}
