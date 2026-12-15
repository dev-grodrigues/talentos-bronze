"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { isValidIsoDate, isoDateToDbDate } from "@/lib/time";
import { normalizeBrPhone } from "@/lib/phone";
import { checkRateLimit, getRequestIp } from "@/lib/rate-limit";
import { getAvailabilityForDate } from "@/lib/booking/availability";
import { computeQuoteAndReview } from "@/lib/booking/pricing";
import { createPublicBooking } from "@/lib/booking/queries";
import type { AvailabilityResult, BookingField, BookingResult, ReviewData } from "@/lib/booking/types";

const availabilitySchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1).max(4),
  date: z.string().refine(isValidIsoDate, "Data inválida."),
});

export async function getAvailabilityAction(
  serviceIds: string[],
  date: string
): Promise<AvailabilityResult> {
  const parsed = availabilitySchema.safeParse({ serviceIds, date });
  if (!parsed.success) {
    return {
      date,
      mode: "SUN",
      unavailableReason: "Selecione um serviço e uma data válida.",
      shifts: [],
      slots: [],
    };
  }
  return getAvailabilityForDate(parsed.data.serviceIds, parsed.data.date);
}

const reviewSchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1).max(4),
  phone: z.string().optional(),
});

export async function checkClientReviewAction(
  serviceIds: string[],
  phone?: string
): Promise<ReviewData> {
  const ip = await getRequestIp();
  const rl = checkRateLimit(`public-review:${ip}`, 20, 15 * 60_000);
  if (!rl.allowed) {
    return {
      quote: { subtotalCents: 0, discountCents: 0, totalCents: 0, discountLabel: null },
      needsConsent: true,
      needsAnamnesis: true,
      eligiblePackages: [],
    };
  }

  const parsed = reviewSchema.safeParse({ serviceIds, phone });
  if (!parsed.success) {
    return {
      quote: { subtotalCents: 0, discountCents: 0, totalCents: 0, discountLabel: null },
      needsConsent: true,
      needsAnamnesis: true,
      eligiblePackages: [],
    };
  }

  const services = await prisma.service.findMany({
    where: { id: { in: parsed.data.serviceIds }, active: true },
    select: { id: true, priceCents: true, eligibleForReturnDiscount: true },
  });

  return computeQuoteAndReview(services, parsed.data.phone);
}

const anamnesisSchema = z
  .object({
    skinPhototype: z
      .enum(["TYPE_I", "TYPE_II", "TYPE_III", "TYPE_IV", "TYPE_V", "TYPE_VI"])
      .optional(),
    hasAllergies: z.boolean(),
    allergies: z.string().trim().max(300).optional(),
    usesMedication: z.boolean(),
    medications: z.string().trim().max(300).optional(),
    photosensitiveMeds: z.boolean(),
    isPregnant: z.boolean(),
    hasSkinCondition: z.boolean(),
    skinConditions: z.string().trim().max(300).optional(),
    historyOfSkinCancer: z.boolean(),
    recentProcedures: z.string().trim().max(300).optional(),
  })
  .optional();

const createBookingSchema = z.object({
  serviceIds: z.array(z.string().min(1)).min(1, "Escolha um serviço.").max(4),
  date: z.string().refine(isValidIsoDate, "Escolha uma data válida."),
  sunShiftId: z.string().min(1).optional(),
  startMinutes: z.number().int().min(0).max(1439).optional(),
  name: z.string().trim().min(2, "Informe seu nome completo.").max(120),
  phone: z.string().trim().min(10, "Informe seu WhatsApp com DDD.").max(25),
  email: z
    .string()
    .trim()
    .email("Informe um e-mail válido.")
    .optional()
    .or(z.literal("")),
  notes: z.string().trim().max(400).optional(),
  acceptedConsent: z.boolean(),
  acceptedPrivacy: z.boolean(),
  anamnesis: anamnesisSchema,
  clientPackageId: z.string().min(1).optional(),
});

export async function createPublicBookingAction(
  raw: z.input<typeof createBookingSchema>
): Promise<BookingResult> {
  const ip = await getRequestIp();
  const rl = checkRateLimit(`public-booking:${ip}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Muitas tentativas de agendamento em sequência. Aguarde alguns minutos e tente novamente.",
    };
  }

  const parsed = createBookingSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const fieldMap: Record<string, BookingField> = {
      serviceIds: "services",
      date: "slot",
      sunShiftId: "slot",
      startMinutes: "slot",
      name: "name",
      phone: "phone",
      email: "email",
      acceptedConsent: "consent",
      acceptedPrivacy: "privacy",
    };
    const key = String(first?.path[0] ?? "");
    return {
      ok: false,
      error: first?.message || "Revise os dados preenchidos.",
      field: fieldMap[key],
    };
  }

  const reqHeaders = await headers();
  const userAgent = reqHeaders.get("user-agent");

  return createPublicBooking({
    ...parsed.data,
    email: parsed.data.email || undefined,
    // Fluxo público não autenticado não pode resgatar pacotes de terceiros
    clientPackageId: undefined,
    allowPackageRedemption: false,
    ip,
    userAgent,
  });
}

const waitlistSchema = z.object({
  serviceId: z.string().min(1),
  date: z.string().refine(isValidIsoDate, "Data inválida."),
  sunShiftId: z.string().optional(),
  name: z.string().trim().min(2, "Informe seu nome.").max(120),
  phone: z.string().trim().min(10, "Informe seu WhatsApp com DDD.").max(25),
});

export async function joinWaitlistAction(
  raw: z.input<typeof waitlistSchema>
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ip = await getRequestIp();
  const rl = checkRateLimit(`public-waitlist:${ip}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return { ok: false, error: "Muitas tentativas. Aguarde alguns minutos." };
  }

  const parsed = waitlistSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise os dados." };
  }

  const phone = normalizeBrPhone(parsed.data.phone);
  if (!phone) {
    return { ok: false, error: "Informe um WhatsApp válido com DDD." };
  }

  const cleanName = parsed.data.name.trim().replace(/\s+/g, " ");
  const dbDate = isoDateToDbDate(parsed.data.date);

  // Não sobrescreve nome de cliente já existente no banco
  const client = await prisma.client.upsert({
    where: { phone },
    update: {},
    create: { name: cleanName, phone, source: "PUBLIC_PAGE" },
  });

  const existing = await prisma.waitlistEntry.findFirst({
    where: {
      clientId: client.id,
      serviceId: parsed.data.serviceId,
      localDate: dbDate,
      status: "WAITING",
    },
    select: { id: true },
  });

  if (!existing) {
    await prisma.waitlistEntry.create({
      data: {
        clientId: client.id,
        serviceId: parsed.data.serviceId,
        localDate: dbDate,
        sunShiftId: parsed.data.sunShiftId || null,
        status: "WAITING",
      },
    });
  }

  return { ok: true };
}
