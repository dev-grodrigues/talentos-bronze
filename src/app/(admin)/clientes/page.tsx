import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { requireStaffUser } from "@/lib/auth";
import { formatDateBR } from "@/lib/formatters";
import { dbDateToIsoDate, describeIsoDate } from "@/lib/time";
import { ClientsView, type ClientDTO } from "./ClientsView";

export default async function ClientesPage() {
  await connection();
  await requireStaffUser(["ADMIN", "RECEPTION"]);

  const [currentTerm, rawClients] = await Promise.all([
    prisma.consentTerm.findFirst({ where: { isCurrent: true }, select: { id: true } }),
    prisma.client.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        consents: { select: { termId: true } },
        anamneses: {
          orderBy: { filledAt: "desc" },
          take: 1,
        },
        packages: {
          orderBy: { expiresAt: "asc" },
          include: { package: { select: { name: true } } },
        },
        appointments: {
          orderBy: { localDate: "desc" },
          take: 10,
          include: { items: { select: { serviceName: true } } },
        },
        notes: {
          orderBy: { createdAt: "desc" },
          take: 20,
          include: { author: { select: { name: true } } },
        },
        _count: { select: { appointments: true } },
      },
    }),
  ]);

  const clients: ClientDTO[] = rawClients.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    instagram: c.instagram,
    hasCurrentConsent: currentTerm
      ? c.consents.some((cs) => cs.termId === currentTerm.id)
      : true,
    latestAnamnesis: c.anamneses[0]
      ? {
          filledAtBr: formatDateBR(c.anamneses[0].filledAt),
          skinPhototype: c.anamneses[0].skinPhototype,
          hasAllergies: c.anamneses[0].hasAllergies,
          allergies: c.anamneses[0].allergies,
          usesMedication: c.anamneses[0].usesMedication,
          medications: c.anamneses[0].medications,
          photosensitiveMeds: c.anamneses[0].photosensitiveMeds,
          isPregnant: c.anamneses[0].isPregnant,
          hasSkinCondition: c.anamneses[0].hasSkinCondition,
          skinConditions: c.anamneses[0].skinConditions,
          historyOfSkinCancer: c.anamneses[0].historyOfSkinCancer,
          recentProcedures: c.anamneses[0].recentProcedures,
        }
      : null,
    packages: c.packages.map((p) => ({
      id: p.id,
      name: p.package.name,
      sessionsRemaining: p.sessionsRemaining,
      sessionsTotal: p.sessionsTotal,
      expiresAtBr: formatDateBR(p.expiresAt),
      status: p.status,
    })),
    totalAppointments: c._count.appointments,
    completedCount: c.appointments.filter((a) => a.status === "COMPLETED").length,
    recentAppointments: c.appointments.map((apt) => ({
      id: apt.id,
      publicCode: apt.publicCode,
      dateBr: describeIsoDate(dbDateToIsoDate(apt.localDate)).br,
      status: apt.status,
      servicesLabel: apt.items.map((i) => i.serviceName).join(" + "),
      totalCents: apt.totalCents,
    })),
    notes: c.notes.map((n) => ({
      id: n.id,
      body: n.body,
      authorName: n.author.name,
      dateBr: formatDateBR(n.createdAt),
    })),
  }));

  return <ClientsView clients={clients} />;
}
