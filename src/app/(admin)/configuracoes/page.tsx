import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { requireStaffUser } from "@/lib/auth";
import { SettingsView, type SettingsPageData } from "./SettingsView";

export default async function ConfiguracoesPage() {
  await connection();
  await requireStaffUser(["ADMIN"]);

  const [settings, services, machines, sunShifts, hours, templates, staff] =
    await Promise.all([
      prisma.studioSettings.findUnique({ where: { id: 1 } }),
      prisma.service.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.machine.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.sunShift.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.businessHours.findMany({ orderBy: { weekday: "asc" } }),
      prisma.messageTemplate.findMany({
        where: { channel: "WHATSAPP" },
        orderBy: { key: "asc" },
      }),
      prisma.user.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          commissionPercent: true,
          active: true,
        },
      }),
    ]);

  if (!settings) {
    throw new Error("Configurações não encontradas. Execute o seed.");
  }

  const initial: SettingsPageData = {
    settings: {
      whatsappNumber: settings.whatsappNumber,
      instagram: settings.instagram,
      machineCleaningBufferMinutes: settings.machineCleaningBufferMinutes,
      machineSlotStepMinutes: settings.machineSlotStepMinutes,
      minBookingAdvanceMinutes: settings.minBookingAdvanceMinutes,
      maxBookingAdvanceDays: settings.maxBookingAdvanceDays,
      freeCancellationMinutes: settings.freeCancellationMinutes,
      minHoursBetweenSessions: settings.minHoursBetweenSessions,
      returnDiscountEnabled: settings.returnDiscountEnabled,
      returnDiscountCents: settings.returnDiscountCents,
      returnDiscountDays: settings.returnDiscountDays,
    },
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description ?? "",
      type: s.type,
      priceCents: s.priceCents,
      sunMinutes: s.sunMinutes,
      machineMinutes: s.machineMinutes,
      extraMinutes: s.extraMinutes,
      isAddon: s.isAddon,
      active: s.active,
    })),
    machines: machines.map((m) => ({
      id: m.id,
      name: m.name,
      capacity: m.capacity,
      active: m.active,
    })),
    sunShifts: sunShifts.map((s) => ({
      id: s.id,
      name: s.name,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      capacity: s.capacity,
      weekdays: s.weekdays,
      active: s.active,
    })),
    hours: hours.map((h) => ({
      weekday: h.weekday,
      isOpen: h.isOpen,
      opensAt: h.opensAt,
      closesAt: h.closesAt,
      breakStart: h.breakStart,
      breakEnd: h.breakEnd,
    })),
    templates: templates.map((t) => ({
      id: t.id,
      key: t.key,
      body: t.body,
    })),
    staff: staff.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      commissionPercent: u.commissionPercent ? Number(u.commissionPercent) : 0,
      active: u.active,
    })),
  };

  return <SettingsView initial={initial} />;
}
