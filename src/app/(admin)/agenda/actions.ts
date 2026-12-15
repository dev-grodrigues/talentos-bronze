"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertStaffAction, safeStaffActionError, StaffActionError } from "@/lib/auth";
import { formatTimeBR } from "@/lib/formatters";
import {
  dbDateToIsoDate,
  describeIsoDate,
  isValidIsoDate,
  localDateTimeToUtc,
  minutesToHHMM,
} from "@/lib/time";
import { createPublicBooking } from "@/lib/booking/queries";
import type { AppointmentStatus, BlockReason, BlockScope } from "@/generated/prisma/enums";

const statusSchema = z.object({
  appointmentId: z.string().min(1),
  status: z.enum([
    "PENDING",
    "CONFIRMED",
    "COMPLETED",
    "CANCELLED",
    "NO_SHOW",
    "RESCHEDULED_RAIN",
  ]),
});

export async function updateAppointmentStatusAction(
  appointmentId: string,
  status: AppointmentStatus
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN", "RECEPTION", "PROFESSIONAL"]);
    const parsed = statusSchema.safeParse({ appointmentId, status });
    if (!parsed.success) {
      return { ok: false, error: "Dados inválidos para atualizar status." };
    }

    const now = new Date();
    const releasesResource =
      status === "CANCELLED" || status === "RESCHEDULED_RAIN";

    await prisma.$transaction(async (tx) => {
      const existing = await tx.appointment.findUnique({
        where: { id: parsed.data.appointmentId },
        select: { status: true, clientPackageId: true, professionalId: true },
      });
      if (!existing) throw new StaffActionError("Agendamento não encontrado.");

      // Proteção contra IDOR: profissional só altera agendamentos atribuídos a ela
      if (user.role === "PROFESSIONAL" && existing.professionalId !== user.id) {
        throw new StaffActionError("Você só pode atualizar agendamentos atribuídos a você.");
      }

      await tx.appointment.update({
        where: { id: parsed.data.appointmentId },
        data: {
          status: parsed.data.status,
          confirmedAt: status === "CONFIRMED" ? now : undefined,
          completedAt: status === "COMPLETED" ? now : undefined,
          cancelledAt: status === "CANCELLED" ? now : undefined,
          cancelledBy: status === "CANCELLED" ? "STAFF" : undefined,
        },
      });

      // Regra de negócio: sessão de pacote SÓ é descontada ao marcar como CONCLUÍDO
      if (
        status === "COMPLETED" &&
        existing.status !== "COMPLETED" &&
        existing.clientPackageId
      ) {
        const cp = await tx.clientPackage.findUnique({
          where: { id: existing.clientPackageId },
          select: { id: true, sessionsRemaining: true, status: true },
        });
        if (cp && cp.sessionsRemaining > 0) {
          const nextRemaining = cp.sessionsRemaining - 1;
          await tx.clientPackage.update({
            where: { id: cp.id },
            data: {
              sessionsRemaining: nextRemaining,
              status: nextRemaining === 0 ? "EXHAUSTED" : cp.status,
            },
          });
        }
      }

      if (releasesResource) {
        await tx.resourceReservation.updateMany({
          where: { appointmentId: parsed.data.appointmentId, active: true },
          data: { active: false },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: `appointment.status_${status.toLowerCase()}`,
          entity: "Appointment",
          entityId: parsed.data.appointmentId,
        },
      });
    });

    revalidatePath("/agenda");
    revalidatePath("/agendar");
    revalidatePath("/pacotes");
    revalidatePath("/clientes");
    revalidatePath("/dashboards");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: safeStaffActionError(err, "Erro ao atualizar agendamento."),
    };
  }
}

const createBlockSchema = z.object({
  date: z.string().refine(isValidIsoDate, "Data inválida."),
  reason: z.enum(["RAIN", "DAY_OFF", "MAINTENANCE", "HOLIDAY", "OTHER"]),
  scope: z.enum(["WHOLE_STUDIO", "SUN_ONLY", "MACHINE_ONLY"]),
  sunShiftId: z.string().optional(),
  machineId: z.string().optional(),
  startMinutes: z.number().int().min(0).max(1439),
  endMinutes: z.number().int().min(1).max(1440),
  description: z.string().trim().max(300).optional(),
  markAffectedAsRain: z.boolean().default(true),
});

export interface AffectedClientNotice {
  appointmentId: string;
  publicCode: string;
  clientName: string;
  clientPhone: string;
  servicesLabel: string;
  whatsappUrl: string;
}

export type CreateBlockResult =
  | {
      ok: true;
      blockId: string;
      affected: AffectedClientNotice[];
    }
  | { ok: false; error: string };

export async function createScheduleBlockAction(
  raw: z.input<typeof createBlockSchema>
): Promise<CreateBlockResult> {
  try {
    const user = await assertStaffAction(["ADMIN", "RECEPTION"]);
    const parsed = createBlockSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
    }

    const data = parsed.data;
    if (data.endMinutes <= data.startMinutes) {
      return { ok: false, error: "O horário final deve ser maior que o inicial." };
    }

    const startAt = localDateTimeToUtc(data.date, data.startMinutes);
    const endAt = localDateTimeToUtc(data.date, data.endMinutes);

    const [rainTemplate, settings] = await Promise.all([
      prisma.messageTemplate.findUnique({
        where: { key_channel: { key: "RAIN_RESCHEDULE", channel: "WHATSAPP" } },
      }),
      prisma.studioSettings.findUnique({ where: { id: 1 } }),
    ]);

    const result = await prisma.$transaction(async (tx) => {
      const block = await tx.scheduleBlock.create({
        data: {
          reason: data.reason as BlockReason,
          scope: data.scope as BlockScope,
          startAt,
          endAt,
          sunShiftId: data.scope === "SUN_ONLY" ? data.sunShiftId || null : null,
          machineId: data.scope === "MACHINE_ONLY" ? data.machineId || null : null,
          description: data.description || null,
          createdById: user.id,
        },
      });

      // Localizar agendamentos ativos cujas reservas sobrepõem o bloqueio
      const reservationWhere = {
        active: true,
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        ...(data.scope === "SUN_ONLY"
          ? {
              kind: "SUN" as const,
              ...(data.sunShiftId ? { sunShiftId: data.sunShiftId } : {}),
            }
          : data.scope === "MACHINE_ONLY"
            ? {
                kind: "MACHINE" as const,
                ...(data.machineId ? { machineId: data.machineId } : {}),
              }
            : {}),
        appointment: {
          status: { in: ["PENDING" as const, "CONFIRMED" as const] },
        },
      };

      const overlappingReservations = await tx.resourceReservation.findMany({
        where: reservationWhere,
        include: {
          appointment: {
            include: {
              client: { select: { name: true, phone: true } },
              items: { select: { serviceName: true } },
            },
          },
        },
      });

      // Dedup por agendamento
      const affectedMap = new Map<
        string,
        (typeof overlappingReservations)[number]["appointment"]
      >();
      for (const r of overlappingReservations) {
        affectedMap.set(r.appointmentId, r.appointment);
      }

      const affectedIds = [...affectedMap.keys()];
      if (affectedIds.length > 0 && data.reason === "RAIN" && data.markAffectedAsRain) {
        await tx.appointment.updateMany({
          where: { id: { in: affectedIds } },
          data: {
            status: "RESCHEDULED_RAIN",
            affectedByBlockId: block.id,
          },
        });
        await tx.resourceReservation.updateMany({
          where: { appointmentId: { in: affectedIds }, active: true },
          data: { active: false },
        });
        await tx.scheduleBlock.update({
          where: { id: block.id },
          data: { clientsNotifiedAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "schedule_block.create",
          entity: "ScheduleBlock",
          entityId: block.id,
          metadata: {
            reason: data.reason,
            scope: data.scope,
            affectedCount: affectedIds.length,
          },
        },
      });

      return { block, affectedAppointments: [...affectedMap.values()] };
    });

    const dayBr = describeIsoDate(data.date).br;
    const baseTemplate =
      rainTemplate?.body ??
      "Oi, {{nome}}! A previsão não ajudou e precisamos remarcar seu {{servico}} de {{data}}. A remarcação é gratuita — escolha um novo horário aqui: {{link}}";

    const affected: AffectedClientNotice[] = result.affectedAppointments.map((apt) => {
      const servicesLabel = apt.items.map((i) => i.serviceName).join(" + ");
      const firstName = apt.client.name.split(" ")[0];
      const msg = baseTemplate
        .replaceAll("{{nome}}", firstName)
        .replaceAll("{{servico}}", servicesLabel)
        .replaceAll("{{data}}", dayBr)
        .replaceAll("{{hora}}", minutesToHHMM(data.startMinutes))
        .replaceAll("{{codigo}}", apt.publicCode)
        .replaceAll("{{link}}", "(link de agendamento do estúdio)");

      const phoneDigits = apt.client.phone.replace(/\D/g, "");
      return {
        appointmentId: apt.id,
        publicCode: apt.publicCode,
        clientName: apt.client.name,
        clientPhone: apt.client.phone,
        servicesLabel,
        whatsappUrl: `https://wa.me/${phoneDigits}?text=${encodeURIComponent(msg)}`,
      };
    });

    void settings;
    revalidatePath("/agenda");
    revalidatePath("/agendar");
    return { ok: true, blockId: result.block.id, affected };
  } catch (err) {
    return {
      ok: false,
      error: safeStaffActionError(err, "Erro ao criar bloqueio."),
    };
  }
}

export async function deleteScheduleBlockAction(
  blockId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertStaffAction(["ADMIN", "RECEPTION"]);
    await prisma.$transaction([
      prisma.scheduleBlock.delete({ where: { id: blockId } }),
      prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "schedule_block.delete",
          entity: "ScheduleBlock",
          entityId: blockId,
        },
      }),
    ]);
    revalidatePath("/agenda");
    revalidatePath("/agendar");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: safeStaffActionError(err, "Erro ao remover bloqueio."),
    };
  }
}

const staffBookingSchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1),
  date: z.string().refine(isValidIsoDate, "Data inválida."),
  sunShiftId: z.string().optional(),
  startMinutes: z.number().int().min(0).max(1439).optional(),
  name: z.string().trim().min(2),
  phone: z.string().trim().min(10),
  notes: z.string().trim().max(400).optional(),
});

export async function createStaffAppointmentAction(
  raw: z.input<typeof staffBookingSchema>
) {
  await assertStaffAction(["ADMIN", "RECEPTION"]);
  const parsed = staffBookingSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const res = await createPublicBooking({
    ...parsed.data,
    acceptedConsent: true,
    acceptedPrivacy: true,
  });

  if (res.ok) {
    revalidatePath("/agenda");
    revalidatePath("/agendar");
  }
  return res;
}

export async function prepareWhatsAppNotificationAction(
  appointmentId: string,
  templateKey: "BOOKING_CONFIRMATION" | "BOOKING_REMINDER"
): Promise<{ ok: true; whatsappUrl: string } | { ok: false; error: string }> {
  try {
    await assertStaffAction(["ADMIN", "RECEPTION"]);

    const [apt, template] = await Promise.all([
      prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: {
          client: { select: { id: true, name: true, phone: true } },
          items: { select: { serviceName: true } },
          sunShift: { select: { name: true } },
        },
      }),
      prisma.messageTemplate.findUnique({
        where: { key_channel: { key: templateKey, channel: "WHATSAPP" } },
      }),
    ]);

    if (!apt) return { ok: false, error: "Agendamento não encontrado." };

    const dateBr = describeIsoDate(dbDateToIsoDate(apt.localDate)).br;
    const hora = formatTimeBR(apt.startAt);
    const servicesLabel = apt.items.map((i) => i.serviceName).join(" + ");
    const firstName = apt.client.name.split(" ")[0];

    const rawBody =
      template?.body ??
      (templateKey === "BOOKING_REMINDER"
        ? "Oi, {{nome}}! Lembrando do seu {{servico}} em {{data}} às {{hora}}. Te esperamos!"
        : "Oi, {{nome}}! Seu horário na Talentos Bronze está confirmado: {{servico}} em {{data}} às {{hora}}. Código: {{codigo}}.");

    const renderedBody = rawBody
      .replaceAll("{{nome}}", firstName)
      .replaceAll("{{servico}}", servicesLabel)
      .replaceAll("{{data}}", dateBr)
      .replaceAll("{{hora}}", hora)
      .replaceAll("{{turno}}", apt.sunShift?.name ?? "")
      .replaceAll("{{codigo}}", apt.publicCode)
      .replaceAll("{{link}}", "/agendar/minha-reserva");

    await prisma.notification.create({
      data: {
        clientId: apt.client.id,
        appointmentId: apt.id,
        channel: "WHATSAPP",
        templateKey,
        renderedBody,
        status: "SENT",
        sentAt: new Date(),
      },
    });

    revalidatePath("/agenda");
    const phoneDigits = apt.client.phone.replace(/\D/g, "");
    return {
      ok: true,
      whatsappUrl: `https://wa.me/${phoneDigits}?text=${encodeURIComponent(renderedBody)}`,
    };
  } catch (err) {
    return {
      ok: false,
      error: safeStaffActionError(err, "Erro ao preparar mensagem."),
    };
  }
}
