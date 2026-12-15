import "server-only";
import { prisma } from "@/lib/db";
import { normalizeBrPhone } from "@/lib/phone";
import { formatDateBR } from "@/lib/formatters";
import type { ClientActivePackageOption, Quote, ReviewData } from "./types";

interface PriceableService {
  id?: string;
  priceCents: number;
  eligibleForReturnDiscount: boolean;
}

/**
 * Calcula subtotal, desconto automático da 2ª sessão (regra 6),
 * necessidade de termo + anamnese e pacotes ativos elegíveis do cliente.
 */
export async function computeQuoteAndReview(
  services: PriceableService[],
  rawPhone?: string,
  now: Date = new Date(),
  options?: { includePackages?: boolean }
): Promise<ReviewData> {
  const subtotalCents = services.reduce((sum, s) => sum + s.priceCents, 0);

  const [settings, currentTerm] = await Promise.all([
    prisma.studioSettings.findUnique({ where: { id: 1 } }),
    prisma.consentTerm.findFirst({
      where: { isCurrent: true },
      orderBy: { version: "desc" },
    }),
  ]);

  const phone = rawPhone ? normalizeBrPhone(rawPhone) : null;
  let needsConsent = Boolean(currentTerm);
  let needsAnamnesis = true;
  let discountCents = 0;
  let discountLabel: string | null = null;
  const eligiblePackages: ClientActivePackageOption[] = [];

  if (phone) {
    const client = await prisma.client.findUnique({
      where: { phone },
      select: {
        id: true,
        consents: currentTerm
          ? { where: { termId: currentTerm.id }, select: { id: true } }
          : false,
        anamneses: { take: 1, select: { id: true } },
        packages: {
          where: {
            status: "ACTIVE",
            sessionsRemaining: { gt: 0 },
            expiresAt: { gte: now },
          },
          include: {
            package: {
              select: {
                name: true,
                services: { select: { serviceId: true } },
              },
            },
          },
          orderBy: { expiresAt: "asc" },
        },
      },
    });

    if (client) {
      if (currentTerm && Array.isArray(client.consents) && client.consents.length > 0) {
        needsConsent = false;
      }
      if (client.anamneses.length > 0) {
        needsAnamnesis = false;
      }

      // Somente inclui detalhes de pacotes quando explicitamente autorizado (evita vazamento de PII no público)
      if (options?.includePackages) {
        const selectedServiceIds = services
          .map((s) => s.id)
          .filter((id): id is string => Boolean(id));

        for (const cp of client.packages) {
          const coveredIds = cp.package.services.map((ps) => ps.serviceId);
          const covers =
            coveredIds.length === 0 ||
            selectedServiceIds.some((sid) => coveredIds.includes(sid));
          if (covers) {
            eligiblePackages.push({
              id: cp.id,
              packageName: cp.package.name,
              sessionsRemaining: cp.sessionsRemaining,
              sessionsTotal: cp.sessionsTotal,
              expiresAtBr: formatDateBR(cp.expiresAt),
            });
          }
        }
      }

      const eligible = services.some((s) => s.eligibleForReturnDiscount);
      if (settings?.returnDiscountEnabled && eligible && settings.returnDiscountCents > 0) {
        const cutoff = new Date(
          now.getTime() - settings.returnDiscountDays * 86_400_000
        );

        const recentCompleted = await prisma.appointment.findFirst({
          where: {
            clientId: client.id,
            status: "COMPLETED",
            completedAt: { gte: cutoff },
            items: { some: { service: { isTanningSession: true } } },
          },
          orderBy: { completedAt: "desc" },
          select: { id: true },
        });

        if (recentCompleted) {
          discountCents = Math.min(settings.returnDiscountCents, subtotalCents);
          discountLabel = `Desconto de retorno (até ${settings.returnDiscountDays} dias)`;
        }
      }
    }
  }

  const quote: Quote = {
    subtotalCents,
    discountCents,
    totalCents: Math.max(0, subtotalCents - discountCents),
    discountLabel,
  };

  return { quote, needsConsent, needsAnamnesis, eligiblePackages };
}
