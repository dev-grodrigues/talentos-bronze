import "server-only";
import crypto from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { normalizeBrPhone } from "@/lib/phone";
import {
  addDaysIso,
  describeIsoDate,
  diffDaysIso,
  isoDateToDbDate,
  localDateTimeToUtc,
  minutesToHHMM,
  todayIsoDate,
  weekdayOf,
} from "@/lib/time";
import { resolveSelection } from "./selection";
import { computeQuoteAndReview } from "./pricing";
import type { AnamnesisInput, BookingPageData, BookingResult, DayOption } from "./types";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function generatePublicCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = "TB-";
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export async function getBookingPageData(): Promise<BookingPageData> {
  const [settings, services, hours, currentTerm] = await Promise.all([
    prisma.studioSettings.findUnique({ where: { id: 1 } }),
    prisma.service.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        type: true,
        priceCents: true,
        sunMinutes: true,
        machineMinutes: true,
        extraMinutes: true,
        isAddon: true,
        allowStandalone: true,
      },
    }),
    prisma.businessHours.findMany(),
    prisma.consentTerm.findFirst({
      where: { isCurrent: true },
      orderBy: { version: "desc" },
      select: { id: true, version: true, title: true, body: true },
    }),
  ]);

  if (!settings) {
    throw new Error("Configurações do estúdio não encontradas. Execute o seed.");
  }

  const openByWeekday = new Map(hours.map((h) => [h.weekday, h.isOpen]));
  const today = todayIsoDate();
  const maxDays = Math.min(settings.maxBookingAdvanceDays, 30);

  const days: DayOption[] = [];
  for (let offset = 0; offset <= maxDays; offset++) {
    const date = addDaysIso(today, offset);
    const wd = weekdayOf(date);
    days.push({
      date,
      isOpen: openByWeekday.get(wd) ?? false,
    });
  }

  return {
    services,
    days,
    policies: {
      freeCancellationHours: Math.round(settings.freeCancellationMinutes / 60),
      minBookingAdvanceHours: Math.round(settings.minBookingAdvanceMinutes / 60),
      returnDiscountCents: settings.returnDiscountCents,
      returnDiscountDays: settings.returnDiscountDays,
      returnDiscountEnabled: settings.returnDiscountEnabled,
      whatsappNumber: settings.whatsappNumber,
    },
    consentTerm: currentTerm,
  };
}

export interface CreatePublicBookingInput {
  serviceIds: string[];
  date: string;
  sunShiftId?: string;
  startMinutes?: number;
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  acceptedConsent: boolean;
  acceptedPrivacy: boolean;
  anamnesis?: AnamnesisInput;
  clientPackageId?: string;
  /** Somente fluxos autenticados (equipe ou remarcação com código) podem vincular pacote */
  allowPackageRedemption?: boolean;
  ip?: string | null;
  userAgent?: string | null;
}

export async function createPublicBooking(
  input: CreatePublicBookingInput
): Promise<BookingResult> {
  const phone = normalizeBrPhone(input.phone);
  if (!phone) {
    return {
      ok: false,
      field: "phone",
      error: "Informe um WhatsApp válido com DDD (ex.: 71 99999-9999).",
    };
  }

  const cleanName = input.name.trim().replace(/\s+/g, " ");
  if (cleanName.length < 2) {
    return {
      ok: false,
      field: "name",
      error: "Informe seu nome completo.",
    };
  }

  if (!input.acceptedPrivacy) {
    return {
      ok: false,
      field: "privacy",
      error: "Confirme o aceite da política de privacidade para continuar.",
    };
  }

  const [settings, services, currentTerm] = await Promise.all([
    prisma.studioSettings.findUnique({ where: { id: 1 } }),
    prisma.service.findMany({
      where: { id: { in: input.serviceIds }, active: true },
    }),
    prisma.consentTerm.findFirst({
      where: { isCurrent: true },
      orderBy: { version: "desc" },
    }),
  ]);

  if (!settings) {
    return { ok: false, error: "Estúdio não configurado. Tente novamente mais tarde." };
  }

  if (services.length !== input.serviceIds.length) {
    return {
      ok: false,
      field: "services",
      error: "Um dos serviços selecionados não está mais disponível.",
    };
  }

  const resolved = resolveSelection(services);
  if ("error" in resolved) {
    return { ok: false, field: "services", error: resolved.error };
  }

  const now = new Date();
  const today = todayIsoDate(now);
  const daysAhead = diffDaysIso(input.date, today);
  if (daysAhead < 0 || daysAhead > settings.maxBookingAdvanceDays) {
    return {
      ok: false,
      field: "slot",
      error: "Data fora do período permitido para agendamento.",
    };
  }

  const wd = weekdayOf(input.date);
  const businessHours = await prisma.businessHours.findUnique({
    where: { weekday: wd },
  });
  if (!businessHours || !businessHours.isOpen) {
    return {
      ok: false,
      field: "slot",
      error: "O estúdio não funciona nesta data.",
    };
  }

  // Checar consentimento e cotação antes da transação (e revalidar consentimento dentro)
  const review = await computeQuoteAndReview(services, phone, now);
  if (review.needsConsent && !input.acceptedConsent) {
    return {
      ok: false,
      field: "consent",
      error: "O aceite do termo de consentimento é obrigatório antes do primeiro agendamento.",
    };
  }

  const dbDate = isoDateToDbDate(input.date);
  const dayStartUtc = localDateTimeToUtc(input.date, 0);
  const dayEndUtc = localDateTimeToUtc(input.date, 24 * 60);
  const minStartMs = now.getTime() + settings.minBookingAdvanceMinutes * 60_000;
  const hasTanningSession = services.some((s) => s.isTanningSession);

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        // 1. Buscar ou criar cliente por WhatsApp (nunca sobrescrever nome/e-mail de cadastro já existente)
        let client = await tx.client.findUnique({ where: { phone } });
        if (!client) {
          client = await tx.client.create({
            data: {
              name: cleanName,
              phone,
              email: input.email?.trim() || null,
              source: "PUBLIC_PAGE",
              privacyAcceptedAt: now,
            },
          });
        } else if (!client.privacyAcceptedAt) {
          client = await tx.client.update({
            where: { id: client.id },
            data: { privacyAcceptedAt: now },
          });
        }

        // 2. Gravar aceite do termo se necessário
        if (currentTerm) {
          const existingConsent = await tx.clientConsent.findUnique({
            where: { clientId_termId: { clientId: client.id, termId: currentTerm.id } },
          });
          if (!existingConsent) {
            if (!input.acceptedConsent) {
              throw new BookingValidationError(
                "O aceite do termo de consentimento é obrigatório antes do primeiro agendamento.",
                "consent"
              );
            }
            await tx.clientConsent.create({
              data: {
                clientId: client.id,
                termId: currentTerm.id,
                ip: input.ip ?? null,
                userAgent: input.userAgent ?? null,
              },
            });
          }
        }

        // 2b. Gravar ficha de anamnese digital se enviada (RF11)
        if (input.anamnesis) {
          await tx.anamnesis.create({
            data: {
              clientId: client.id,
              skinPhototype: input.anamnesis.skinPhototype ?? null,
              hasAllergies: input.anamnesis.hasAllergies,
              allergies: input.anamnesis.allergies?.trim() || null,
              usesMedication: input.anamnesis.usesMedication,
              medications: input.anamnesis.medications?.trim() || null,
              photosensitiveMeds: input.anamnesis.photosensitiveMeds,
              isPregnant: input.anamnesis.isPregnant,
              hasSkinCondition: input.anamnesis.hasSkinCondition,
              skinConditions: input.anamnesis.skinConditions?.trim() || null,
              historyOfSkinCancer: input.anamnesis.historyOfSkinCancer,
              recentProcedures: input.anamnesis.recentProcedures?.trim() || null,
            },
          });
        }

        // 2c. Validar pacote (somente em fluxos autorizados — evita abuso sem autenticação)
        let validatedPackageId: string | null = null;
        if (input.clientPackageId && input.allowPackageRedemption) {
          const pkg = await tx.clientPackage.findFirst({
            where: {
              id: input.clientPackageId,
              clientId: client.id,
            },
            include: { package: { include: { services: true } } },
          });
          if (!pkg || pkg.status !== "ACTIVE" || pkg.sessionsRemaining <= 0) {
            throw new BookingValidationError(
              "O pacote selecionado não possui saldo disponível."
            );
          }
          if (pkg.expiresAt < now) {
            await prisma.clientPackage.update({
              where: { id: pkg.id },
              data: { status: "EXPIRED" },
            });
            throw new BookingValidationError(
              "Este pacote está vencido e não pode mais ser utilizado."
            );
          }
          const coveredIds = pkg.package.services.map((s) => s.serviceId);
          if (
            coveredIds.length > 0 &&
            !services.some((s) => coveredIds.includes(s.id))
          ) {
            throw new BookingValidationError(
              "Este pacote não cobre o serviço selecionado."
            );
          }
          validatedPackageId = pkg.id;
        }

        // 3. Validar turno de sol e/ou horário de máquina e montar reservas
        const [machines, blocks, reservations] = await Promise.all([
          tx.machine.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
          tx.scheduleBlock.findMany({
            where: { startAt: { lt: dayEndUtc }, endAt: { gt: dayStartUtc } },
          }),
          tx.resourceReservation.findMany({
            where: {
              localDate: dbDate,
              active: true,
              appointment: { status: { in: ["PENDING", "CONFIRMED"] } },
            },
          }),
        ]);

        let appointmentStartAt: Date;
        let appointmentEndAt: Date;
        let chosenSunShift: { id: string; name: string; startsAt: number; endsAt: number } | null =
          null;
        let sunStartAt: Date | null = null;
        let sunEndAt: Date | null = null;
        let chosenMachineId: string | null = null;
        let machineStartAt: Date | null = null;
        let machineEndAt: Date | null = null;
        let machineBufferEndAt: Date | null = null;
        let timeLabel = "";

        const needsSun = resolved.mode === "SUN" || resolved.mode === "COMBO";
        const needsMachine = resolved.mode === "MACHINE" || resolved.mode === "COMBO";

        if (needsSun) {
          if (typeof input.startMinutes !== "number") {
            throw new BookingValidationError("Escolha um horário disponível.", "slot");
          }
          const shift = input.sunShiftId
            ? await tx.sunShift.findUnique({ where: { id: input.sunShiftId } })
            : await tx.sunShift.findFirst({ where: { active: true }, orderBy: { sortOrder: "asc" } });

          if (!shift || !shift.active || !shift.weekdays.includes(wd)) {
            throw new BookingValidationError("Atendimento no sol indisponível nesta data.", "slot");
          }

          const startMin = input.startMinutes;
          const sunEndMin = startMin + resolved.sunMinutes;

          if (
            startMin < Math.max(shift.startsAt, businessHours.opensAt) ||
            sunEndMin > Math.min(shift.endsAt, businessHours.closesAt)
          ) {
            throw new BookingValidationError("Horário fora da janela de atendimento no sol.", "slot");
          }

          if (
            businessHours.breakStart !== null &&
            businessHours.breakEnd !== null &&
            overlaps(startMin, sunEndMin, businessHours.breakStart, businessHours.breakEnd)
          ) {
            throw new BookingValidationError("Horário coincide com o intervalo do estúdio.", "slot");
          }

          const slotSunStart = localDateTimeToUtc(input.date, startMin);
          const slotSunEnd = localDateTimeToUtc(input.date, sunEndMin);

          if (slotSunStart.getTime() < minStartMs) {
            throw new BookingValidationError(
              "Este horário não atende à antecedência mínima. Escolha outro horário.",
              "slot"
            );
          }

          const sunBlocked = blocks.some((b) => {
            if (b.scope === "MACHINE_ONLY") return false;
            if (b.sunShiftId && b.sunShiftId !== shift.id) return false;
            return overlaps(
              slotSunStart.getTime(),
              slotSunEnd.getTime(),
              b.startAt.getTime(),
              b.endAt.getTime()
            );
          });
          if (sunBlocked) {
            throw new BookingValidationError(
              "Este horário está bloqueado (clima ou agenda). Escolha outra data.",
              "slot"
            );
          }

          const usedSunSeats = reservations
            .filter(
              (r) =>
                r.kind === "SUN" &&
                r.sunShiftId === shift.id &&
                overlaps(
                  slotSunStart.getTime(),
                  slotSunEnd.getTime(),
                  r.startAt.getTime(),
                  r.endAt.getTime()
                )
            )
            .reduce((sum, r) => sum + r.seats, 0);

          if (usedSunSeats + 1 > shift.capacity) {
            throw new BookingValidationError(
              "As vagas no sol para este horário acabaram de esgotar. Escolha outro horário.",
              "slot"
            );
          }

          chosenSunShift = shift;
          sunStartAt = slotSunStart;
          sunEndAt = slotSunEnd;
          appointmentStartAt = slotSunStart;
          appointmentEndAt = localDateTimeToUtc(input.date, startMin + resolved.totalMinutes);
          timeLabel = `às ${minutesToHHMM(startMin)}`;
        } else {
          appointmentStartAt = now;
          appointmentEndAt = now;
        }

        if (needsMachine) {
          if (typeof input.startMinutes !== "number") {
            throw new BookingValidationError("Escolha um horário na máquina.", "slot");
          }
          const startMin = input.startMinutes;
          const endMin = startMin + resolved.machineMinutes;

          if (startMin < businessHours.opensAt || endMin > businessHours.closesAt) {
            throw new BookingValidationError("Horário fora do expediente.", "slot");
          }
          if (
            businessHours.breakStart !== null &&
            businessHours.breakEnd !== null &&
            overlaps(startMin, endMin, businessHours.breakStart, businessHours.breakEnd)
          ) {
            throw new BookingValidationError("Horário coincide com o intervalo do estúdio.", "slot");
          }
          if (
            chosenSunShift &&
            (startMin < chosenSunShift.startsAt || endMin > chosenSunShift.endsAt)
          ) {
            throw new BookingValidationError(
              "Para serviços combinados, o horário da máquina deve ficar dentro da janela da manhã.",
              "slot"
            );
          }

          const slotStart = localDateTimeToUtc(input.date, startMin);
          const slotEnd = localDateTimeToUtc(input.date, endMin);
          const slotBufferEnd = new Date(
            slotEnd.getTime() + settings.machineCleaningBufferMinutes * 60_000
          );

          if (slotStart.getTime() < minStartMs) {
            throw new BookingValidationError(
              "Este horário não atende à antecedência mínima. Escolha outro horário.",
              "slot"
            );
          }

          const freeMachine = machines.find((machine) => {
            const blocked = blocks.some((b) => {
              if (b.scope === "SUN_ONLY") return false;
              if (b.scope === "MACHINE_ONLY" && b.machineId && b.machineId !== machine.id) {
                return false;
              }
              return overlaps(
                slotStart.getTime(),
                slotEnd.getTime(),
                b.startAt.getTime(),
                b.endAt.getTime()
              );
            });
            if (blocked) return false;

            const used = reservations
              .filter(
                (r) =>
                  r.kind === "MACHINE" &&
                  r.machineId === machine.id &&
                  overlaps(
                    slotStart.getTime(),
                    slotBufferEnd.getTime(),
                    r.startAt.getTime(),
                    r.bufferEndAt.getTime()
                  )
              )
              .reduce((sum, r) => sum + r.seats, 0);

            return used + 1 <= machine.capacity;
          });

          if (!freeMachine) {
            throw new BookingValidationError(
              "Este horário na máquina acabou de ser preenchido. Escolha outro horário.",
              "slot"
            );
          }

          chosenMachineId = freeMachine.id;
          machineStartAt = slotStart;
          machineEndAt = slotEnd;
          machineBufferEndAt = slotBufferEnd;

          if (resolved.mode === "MACHINE") {
            appointmentStartAt = slotStart;
            appointmentEndAt = localDateTimeToUtc(
              input.date,
              startMin + resolved.totalMinutes
            );
            timeLabel = `às ${minutesToHHMM(startMin)}`;
          } else {
            appointmentStartAt = slotStart;
            appointmentEndAt = localDateTimeToUtc(
              input.date,
              startMin + resolved.totalMinutes
            );
            timeLabel = `às ${minutesToHHMM(startMin)}`;
          }
        }

        if (resolved.mode === "FREE") {
          if (typeof input.startMinutes !== "number") {
            throw new BookingValidationError("Escolha um horário.", "slot");
          }
          const startMin = input.startMinutes;
          const endMin = startMin + resolved.totalMinutes;
          if (startMin < businessHours.opensAt || endMin > businessHours.closesAt) {
            throw new BookingValidationError("Horário fora do expediente.", "slot");
          }
          const slotStart = localDateTimeToUtc(input.date, startMin);
          const slotEnd = localDateTimeToUtc(input.date, endMin);
          if (slotStart.getTime() < minStartMs) {
            throw new BookingValidationError(
              "Este horário não atende à antecedência mínima.",
              "slot"
            );
          }
          const blocked = blocks.some(
            (b) =>
              b.scope === "WHOLE_STUDIO" &&
              overlaps(slotStart.getTime(), slotEnd.getTime(), b.startAt.getTime(), b.endAt.getTime())
          );
          if (blocked) {
            throw new BookingValidationError("Horário indisponível nesta data.", "slot");
          }
          appointmentStartAt = slotStart;
          appointmentEndAt = slotEnd;
          timeLabel = `às ${minutesToHHMM(startMin)}`;
        }

        // 4. Regra de segurança: intervalo mínimo entre sessões de bronzeamento do mesmo cliente
        if (hasTanningSession && settings.minHoursBetweenSessions > 0) {
          const gapMs = settings.minHoursBetweenSessions * 3_600_000;
          const windowStart = new Date(appointmentStartAt.getTime() - gapMs);
          const windowEnd = new Date(appointmentEndAt.getTime() + gapMs);

          const nearbyTanning = await tx.appointment.findFirst({
            where: {
              clientId: client.id,
              status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] },
              startAt: { lt: windowEnd },
              endAt: { gt: windowStart },
              items: { some: { service: { isTanningSession: true } } },
            },
            select: { localDate: true },
          });

          if (nearbyTanning) {
            throw new BookingValidationError(
              `Por segurança da pele, respeitamos o intervalo mínimo de ${settings.minHoursBetweenSessions} horas entre sessões de bronzeamento. Escolha outra data.`,
              "slot"
            );
          }
        }

        // 5. Gerar código único e gravar agendamento + itens + reservas
        let publicCode = generatePublicCode();
        for (let attempt = 0; attempt < 5; attempt++) {
          const exists = await tx.appointment.findUnique({
            where: { publicCode },
            select: { id: true },
          });
          if (!exists) break;
          publicCode = generatePublicCode();
        }

        // Se usa pacote, o serviço principal é coberto pelo pacote (paga apenas adicionais, se houver)
        const addonCents = services
          .filter((s) => s.isAddon)
          .reduce((sum, s) => sum + s.priceCents, 0);
        const finalSubtotal = review.quote.subtotalCents;
        const finalDiscount = validatedPackageId
          ? Math.max(0, finalSubtotal - addonCents)
          : review.quote.discountCents;
        const finalTotal = validatedPackageId
          ? addonCents
          : review.quote.totalCents;
        const finalDiscountReason = validatedPackageId
          ? "PACKAGE_SESSION"
          : review.quote.discountCents > 0
            ? "RETURN_20_DAYS"
            : null;

        const appointment = await tx.appointment.create({
          data: {
            publicCode,
            clientId: client.id,
            status: settings.depositRequired && !validatedPackageId ? "PENDING" : "CONFIRMED",
            confirmedAt: settings.depositRequired && !validatedPackageId ? null : now,
            channel: "PUBLIC_PAGE",
            localDate: dbDate,
            startAt: appointmentStartAt,
            endAt: appointmentEndAt,
            sunShiftId: chosenSunShift?.id ?? null,
            subtotalCents: finalSubtotal,
            discountCents: finalDiscount,
            totalCents: finalTotal,
            discountReason: finalDiscountReason,
            clientPackageId: validatedPackageId,
            clientNotes: input.notes?.trim() || null,
            items: {
              create: services.map((s) => ({
                serviceId: s.id,
                serviceName: s.name,
                serviceType: s.type,
                priceCents: s.priceCents,
                sunMinutes: s.sunMinutes,
                machineMinutes: s.machineMinutes,
                extraMinutes: s.extraMinutes,
                isAddon: s.isAddon,
              })),
            },
          },
        });

        // Reservas de recurso
        const reservationsToCreate: Prisma.ResourceReservationCreateManyInput[] = [];
        if (chosenSunShift && sunStartAt && sunEndAt) {
          reservationsToCreate.push({
            appointmentId: appointment.id,
            kind: "SUN",
            sunShiftId: chosenSunShift.id,
            localDate: dbDate,
            startAt: sunStartAt,
            endAt: sunEndAt,
            bufferEndAt: sunEndAt,
            seats: 1,
            active: true,
          });
        }
        if (chosenMachineId && machineStartAt && machineEndAt && machineBufferEndAt) {
          reservationsToCreate.push({
            appointmentId: appointment.id,
            kind: "MACHINE",
            machineId: chosenMachineId,
            localDate: dbDate,
            startAt: machineStartAt,
            endAt: machineEndAt,
            bufferEndAt: machineBufferEndAt,
            seats: 1,
            active: true,
          });
        }

        if (reservationsToCreate.length > 0) {
          await tx.resourceReservation.createMany({ data: reservationsToCreate });
        }

        const serviceLabel = services.map((s) => s.name).join(" + ");

        return {
          ok: true as const,
          code: appointment.publicCode,
          date: describeIsoDate(input.date).long,
          timeLabel,
          serviceLabel,
          totalCents: appointment.totalCents,
          firstName: cleanName.split(" ")[0],
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return created;
  } catch (err) {
    if (err instanceof BookingValidationError) {
      return { ok: false, error: err.message, field: err.field };
    }
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2034"
    ) {
      return {
        ok: false,
        field: "slot",
        error: "Outro agendamento disputou este horário ao mesmo tempo. Tente novamente.",
      };
    }
    console.error("[createPublicBooking]", err);
    return {
      ok: false,
      error: "Não foi possível concluir o agendamento agora. Tente novamente em instantes.",
    };
  }
}

class BookingValidationError extends Error {
  constructor(
    message: string,
    public field?: "services" | "slot" | "name" | "phone" | "email" | "consent" | "privacy"
  ) {
    super(message);
  }
}
