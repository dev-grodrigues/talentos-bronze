import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { requireStaffUser } from "@/lib/auth";
import { formatDateBR } from "@/lib/formatters";
import { PackagesView } from "./PackagesView";

export default async function PacotesPage() {
  await connection();
  const user = await requireStaffUser(["ADMIN", "RECEPTION"]);

  // Marca pacotes vencidos automaticamente
  const now = new Date();
  await prisma.clientPackage.updateMany({
    where: { status: "ACTIVE", expiresAt: { lt: now } },
    data: { status: "EXPIRED" },
  });

  const [models, clientPackages, services, clients] = await Promise.all([
    prisma.package.findMany({
      orderBy: { createdAt: "desc" },
      include: { services: { include: { service: { select: { name: true } } } } },
    }),
    prisma.clientPackage.findMany({
      orderBy: { purchasedAt: "desc" },
      take: 100,
      include: {
        client: { select: { name: true, phone: true } },
        package: { select: { name: true } },
      },
    }),
    prisma.service.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.client.findMany({
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true, phone: true },
    }),
  ]);

  return (
    <PackagesView
      role={user.role}
      models={models.map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description,
        sessions: m.sessions,
        validityDays: m.validityDays,
        priceCents: m.priceCents,
        active: m.active,
        coveredServices: m.services.map((s) => s.service.name),
      }))}
      clientPackages={clientPackages.map((cp) => ({
        id: cp.id,
        clientName: cp.client.name,
        clientPhone: cp.client.phone,
        packageName: cp.package.name,
        sessionsTotal: cp.sessionsTotal,
        sessionsRemaining: cp.sessionsRemaining,
        purchasedAtBr: formatDateBR(cp.purchasedAt),
        expiresAtBr: formatDateBR(cp.expiresAt),
        status: cp.status,
        pricePaidCents: cp.pricePaidCents,
      }))}
      services={services}
      clients={clients}
    />
  );
}
