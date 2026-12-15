import "server-only";
import { prisma } from "@/lib/db";
import {
  addDaysIso,
  dbDateToIsoDate,
  describeIsoDate,
  diffDaysIso,
  isoDateToDbDate,
  isValidIsoDate,
  todayIsoDate,
  weekdayOf,
} from "@/lib/time";

export type Granularity = "day" | "week" | "month";

export interface DashboardFilters {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  granularity: Granularity;
  serviceId?: string;
  professionalId?: string;
}

export interface RevenuePoint {
  bucket: string;
  label: string;
  realizedCents: number;
  projectedCents: number;
  appointments: number;
}

export interface ServiceMetric {
  serviceId: string;
  name: string;
  type: string;
  count: number;
  revenueCents: number;
}

export interface ModalityShare {
  key: "SUN" | "MACHINE" | "COMBO" | "ADDON";
  label: string;
  count: number;
  revenueCents: number;
}

export interface WeekdayOccupancy {
  weekday: number;
  label: string;
  appointments: number;
  capacitySlots: number;
  occupancyPercent: number;
}

export interface HourlyDemand {
  hour: number;
  label: string;
  count: number;
}

export interface ProfessionalPerformance {
  userId: string;
  name: string;
  role: string;
  completedCount: number;
  confirmedCount: number;
  revenueCents: number;
  avgTicketCents: number;
  commissionPercent: number;
  commissionCents: number;
}

export interface InactiveClientRow {
  id: string;
  name: string;
  phone: string;
  lastVisitBr: string;
  daysSince: number;
}

export interface DashboardMetrics {
  filters: DashboardFilters;
  filterOptions: {
    services: Array<{ id: string; name: string }>;
    professionals: Array<{ id: string; name: string; role: string }>;
  };
  kpis: {
    realizedRevenueCents: number;
    projectedRevenueCents: number;
    avgTicketCents: number;
    totalAppointments: number;
    completedCount: number;
    confirmedCount: number;
    cancelledCount: number;
    rainRescheduledCount: number;
    noShowCount: number;
    returnRatePercent: number;
    returnWindowDays: number;
    returnDiscountUsedCount: number;
    newClientsCount: number;
    returningClientsCount: number;
    inactiveClientsCount: number;
    waitlistWaitingCount: number;
  };
  revenueSeries: RevenuePoint[];
  servicesRanking: ServiceMetric[];
  modalityComparison: ModalityShare[];
  weekdayOccupancy: WeekdayOccupancy[];
  hourlyDemand: HourlyDemand[];
  professionals: ProfessionalPerformance[];
  inactiveClients: InactiveClientRow[];
}

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function normalizeDashboardFilters(raw: {
  from?: string;
  to?: string;
  granularity?: string;
  serviceId?: string;
  professionalId?: string;
}): DashboardFilters {
  const today = todayIsoDate();
  const defaultFrom = addDaysIso(today, -29);
  const from = raw.from && isValidIsoDate(raw.from) ? raw.from : defaultFrom;
  const to = raw.to && isValidIsoDate(raw.to) ? raw.to : today;
  const orderedFrom = from <= to ? from : to;
  const orderedTo = from <= to ? to : from;

  const granularity: Granularity =
    raw.granularity === "week" || raw.granularity === "month"
      ? raw.granularity
      : "day";

  return {
    from: orderedFrom,
    to: orderedTo,
    granularity,
    serviceId: raw.serviceId || undefined,
    professionalId: raw.professionalId || undefined,
  };
}

function bucketForDate(isoDate: string, granularity: Granularity): { key: string; label: string } {
  if (granularity === "month") {
    const [y, m] = isoDate.split("-");
    const info = describeIsoDate(`${y}-${m}-01`);
    return { key: `${y}-${m}`, label: `${info.monthShort}/${y.slice(2)}` };
  }
  if (granularity === "week") {
    const wd = weekdayOf(isoDate);
    const weekStart = addDaysIso(isoDate, -wd);
    const info = describeIsoDate(weekStart);
    return { key: weekStart, label: `Sem ${String(info.day).padStart(2, "0")}/${info.monthShort}` };
  }
  const info = describeIsoDate(isoDate);
  return { key: isoDate, label: `${String(info.day).padStart(2, "0")}/${info.monthShort}` };
}

function localHourOf(date: Date): number {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Bahia",
    hour: "2-digit",
    hour12: false,
  }).format(date);
  return Number.parseInt(hourStr, 10) || 0;
}

export async function getDashboardMetrics(
  rawFilters: {
    from?: string;
    to?: string;
    granularity?: string;
    serviceId?: string;
    professionalId?: string;
  }
): Promise<DashboardMetrics> {
  const filters = normalizeDashboardFilters(rawFilters);
  const fromDb = isoDateToDbDate(filters.from);
  const toDb = isoDateToDbDate(filters.to);
  const today = todayIsoDate();

  const [
    settings,
    allServices,
    allStaff,
    sunShifts,
    machines,
    businessHours,
    appointments,
    waitlistWaitingCount,
    allCompletedHistory,
  ] = await Promise.all([
    prisma.studioSettings.findUnique({ where: { id: 1 } }),
    prisma.service.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, commissionPercent: true },
    }),
    prisma.sunShift.findMany({ where: { active: true } }),
    prisma.machine.findMany({ where: { active: true } }),
    prisma.businessHours.findMany(),
    prisma.appointment.findMany({
      where: {
        localDate: { gte: fromDb, lte: toDb },
        ...(filters.professionalId ? { professionalId: filters.professionalId } : {}),
        ...(filters.serviceId
          ? { items: { some: { serviceId: filters.serviceId } } }
          : {}),
      },
      include: {
        items: {
          select: {
            serviceId: true,
            serviceName: true,
            serviceType: true,
            priceCents: true,
          },
        },
        client: { select: { id: true, name: true, phone: true } },
        professional: { select: { id: true, name: true } },
      },
      orderBy: [{ localDate: "asc" }, { startAt: "asc" }],
    }),
    prisma.waitlistEntry.count({ where: { status: "WAITING" } }),
    // Histórico concluído para calcular novos x recorrentes, inativos e taxa de retorno em 20 dias
    prisma.appointment.findMany({
      where: { status: "COMPLETED" },
      select: {
        id: true,
        clientId: true,
        localDate: true,
        completedAt: true,
        client: { select: { name: true, phone: true } },
      },
      orderBy: [{ localDate: "asc" }],
    }),
  ]);

  const returnWindowDays = settings?.returnDiscountDays ?? 20;

  // -------------------------------------------------------------------------
  // RF20 + RF21: Faturamento e contadores de status
  // -------------------------------------------------------------------------
  let realizedRevenueCents = 0;
  let projectedRevenueCents = 0;
  let completedCount = 0;
  let confirmedCount = 0;
  let cancelledCount = 0;
  let rainRescheduledCount = 0;
  let noShowCount = 0;
  let returnDiscountUsedCount = 0;

  const revenueMap = new Map<string, RevenuePoint>();

  // Pré-popular buckets para o gráfico não ficar vazio quando sem dados em algum dia
  const totalSpanDays = Math.min(diffDaysIso(filters.to, filters.from), 365);
  for (let i = 0; i <= totalSpanDays; i++) {
    const iso = addDaysIso(filters.from, i);
    const b = bucketForDate(iso, filters.granularity);
    if (!revenueMap.has(b.key)) {
      revenueMap.set(b.key, {
        bucket: b.key,
        label: b.label,
        realizedCents: 0,
        projectedCents: 0,
        appointments: 0,
      });
    }
  }

  const serviceStats = new Map<string, ServiceMetric>();
  const modalityStats: Record<"SUN" | "MACHINE" | "COMBO" | "ADDON", ModalityShare> = {
    SUN: { key: "SUN", label: "Sol (Natural)", count: 0, revenueCents: 0 },
    MACHINE: { key: "MACHINE", label: "Máquina UV", count: 0, revenueCents: 0 },
    COMBO: { key: "COMBO", label: "Combinado (Turbo/Intense)", count: 0, revenueCents: 0 },
    ADDON: { key: "ADDON", label: "Adicional (Banho de lua)", count: 0, revenueCents: 0 },
  };
  const hourlyMap = new Map<number, number>();
  const weekdayCounts = new Map<number, number>();
  const periodClientIds = new Set<string>();

  for (const apt of appointments) {
    const iso = dbDateToIsoDate(apt.localDate);
    const b = bucketForDate(iso, filters.granularity);
    const point = revenueMap.get(b.key) ?? {
      bucket: b.key,
      label: b.label,
      realizedCents: 0,
      projectedCents: 0,
      appointments: 0,
    };

    const isActiveForDemand =
      apt.status === "COMPLETED" ||
      apt.status === "CONFIRMED" ||
      apt.status === "PENDING";

    if (apt.status === "COMPLETED") {
      completedCount++;
      realizedRevenueCents += apt.totalCents;
      point.realizedCents += apt.totalCents;
      point.appointments++;
    } else if (apt.status === "CONFIRMED" || apt.status === "PENDING") {
      confirmedCount++;
      projectedRevenueCents += apt.totalCents;
      point.projectedCents += apt.totalCents;
      point.appointments++;
    } else if (apt.status === "CANCELLED") {
      cancelledCount++;
    } else if (apt.status === "RESCHEDULED_RAIN") {
      rainRescheduledCount++;
    } else if (apt.status === "NO_SHOW") {
      noShowCount++;
    }

    if (apt.discountReason === "RETURN_20_DAYS" && isActiveForDemand) {
      returnDiscountUsedCount++;
    }

    revenueMap.set(b.key, point);

    if (isActiveForDemand) {
      periodClientIds.add(apt.clientId);
      const wd = weekdayOf(iso);
      weekdayCounts.set(wd, (weekdayCounts.get(wd) ?? 0) + 1);

      const hr = localHourOf(apt.startAt);
      hourlyMap.set(hr, (hourlyMap.get(hr) ?? 0) + 1);

      for (const item of apt.items) {
        const current = serviceStats.get(item.serviceId) ?? {
          serviceId: item.serviceId,
          name: item.serviceName,
          type: item.serviceType,
          count: 0,
          revenueCents: 0,
        };
        current.count++;
        current.revenueCents += item.priceCents;
        serviceStats.set(item.serviceId, current);

        const modKey = item.serviceType as keyof typeof modalityStats;
        if (modalityStats[modKey]) {
          modalityStats[modKey].count++;
          modalityStats[modKey].revenueCents += item.priceCents;
        }
      }
    }
  }

  const revenueBaseCount = completedCount > 0 ? completedCount : confirmedCount;
  const revenueBaseCents = completedCount > 0 ? realizedRevenueCents : projectedRevenueCents;
  const avgTicketCents =
    revenueBaseCount > 0 ? Math.round(revenueBaseCents / revenueBaseCount) : 0;

  // -------------------------------------------------------------------------
  // RF22: Ocupação por dia da semana (comparando contra capacidade diária)
  // -------------------------------------------------------------------------
  const hoursByWd = new Map(businessHours.map((h) => [h.weekday, h]));
  const totalMachineCapacity = machines.reduce((sum, m) => sum + m.capacity, 0);
  const stepMin = Math.max(settings?.machineSlotStepMinutes ?? 30, 15);
  const daysOccurrencesByWd = new Map<number, number>();
  for (let i = 0; i <= totalSpanDays; i++) {
    const wd = weekdayOf(addDaysIso(filters.from, i));
    daysOccurrencesByWd.set(wd, (daysOccurrencesByWd.get(wd) ?? 0) + 1);
  }

  const weekdayOccupancy: WeekdayOccupancy[] = [1, 2, 3, 4, 5, 6, 0].map((wd) => {
    const bh = hoursByWd.get(wd);
    const occurrences = daysOccurrencesByWd.get(wd) ?? 0;
    let dailyCapacity = 0;
    if (bh?.isOpen) {
      const sunCap = sunShifts
        .filter((s) => s.weekdays.includes(wd))
        .reduce((sum, s) => sum + s.capacity, 0);
      const openMinutes = Math.max(0, bh.closesAt - bh.opensAt);
      const machineSlotsPerDay = Math.floor(openMinutes / (stepMin + (settings?.machineCleaningBufferMinutes ?? 10)));
      dailyCapacity = sunCap + machineSlotsPerDay * totalMachineCapacity;
    }
    const capacitySlots = dailyCapacity * occurrences;
    const count = weekdayCounts.get(wd) ?? 0;
    const occupancyPercent =
      capacitySlots > 0 ? Math.min(100, Math.round((count / capacitySlots) * 100)) : 0;
    return {
      weekday: wd,
      label: WEEKDAY_LABELS[wd],
      appointments: count,
      capacitySlots,
      occupancyPercent,
    };
  });

  // Horários mais procurados (07h às 19h)
  const hourlyDemand: HourlyDemand[] = [];
  for (let h = 7; h <= 19; h++) {
    hourlyDemand.push({
      hour: h,
      label: `${String(h).padStart(2, "0")}h`,
      count: hourlyMap.get(h) ?? 0,
    });
  }

  // -------------------------------------------------------------------------
  // RF24 + RF25: Clientes novos vs. recorrentes, inativos e taxa de retorno 20d
  // -------------------------------------------------------------------------
  const historyByClient = new Map<
    string,
    Array<{ iso: string; name: string; phone: string }>
  >();
  for (const h of allCompletedHistory) {
    const list = historyByClient.get(h.clientId) ?? [];
    list.push({
      iso: dbDateToIsoDate(h.localDate),
      name: h.client.name,
      phone: h.client.phone,
    });
    historyByClient.set(h.clientId, list);
  }

  let newClientsCount = 0;
  let returningClientsCount = 0;
  for (const clientId of periodClientIds) {
    const hist = historyByClient.get(clientId) ?? [];
    const hadBeforePeriod = hist.some((h) => h.iso < filters.from);
    if (hadBeforePeriod || hist.length > 1) returningClientsCount++;
    else newClientsCount++;
  }

  // Taxa de retorno em até returnWindowDays dias
  let eligibleForReturnBase = 0;
  let returnedWithinWindow = 0;
  const inactiveClients: InactiveClientRow[] = [];

  for (const [clientId, visits] of historyByClient.entries()) {
    // Checa pares consecutivos de sessões concluídas
    for (let i = 0; i < visits.length; i++) {
      const visitDate = visits[i].iso;
      // Só conta na base se já passou tempo suficiente ou já retornou
      const nextVisit = visits[i + 1];
      if (nextVisit) {
        eligibleForReturnBase++;
        if (diffDaysIso(nextVisit.iso, visitDate) <= returnWindowDays) {
          returnedWithinWindow++;
        }
      } else if (diffDaysIso(today, visitDate) >= returnWindowDays) {
        eligibleForReturnBase++;
      }
    }

    // Inativos: última sessão concluída há > 30 dias
    const last = visits[visits.length - 1];
    if (last) {
      const daysSince = diffDaysIso(today, last.iso);
      if (daysSince > 30) {
        inactiveClients.push({
          id: clientId,
          name: last.name,
          phone: last.phone,
          lastVisitBr: describeIsoDate(last.iso).br,
          daysSince,
        });
      }
    }
  }

  inactiveClients.sort((a, b) => b.daysSince - a.daysSince);

  const returnRatePercent =
    eligibleForReturnBase > 0
      ? Math.round((returnedWithinWindow / eligibleForReturnBase) * 100)
      : 0;

  // -------------------------------------------------------------------------
  // RF26 + RF18: Desempenho e comissões por profissional
  // -------------------------------------------------------------------------
  const perfMap = new Map<string, ProfessionalPerformance>();
  for (const staff of allStaff) {
    perfMap.set(staff.id, {
      userId: staff.id,
      name: staff.name,
      role: staff.role,
      completedCount: 0,
      confirmedCount: 0,
      revenueCents: 0,
      avgTicketCents: 0,
      commissionPercent: staff.commissionPercent ? Number(staff.commissionPercent) : 0,
      commissionCents: 0,
    });
  }

  // Também contabiliza agendamentos sem profissional atribuído (estúdio / proprietária)
  let unassignedCompleted = 0;
  let unassignedConfirmed = 0;
  let unassignedRevenue = 0;

  for (const apt of appointments) {
    if (apt.professionalId && perfMap.has(apt.professionalId)) {
      const p = perfMap.get(apt.professionalId)!;
      if (apt.status === "COMPLETED") {
        p.completedCount++;
        p.revenueCents += apt.totalCents;
      } else if (apt.status === "CONFIRMED" || apt.status === "PENDING") {
        p.confirmedCount++;
      }
    } else {
      if (apt.status === "COMPLETED") {
        unassignedCompleted++;
        unassignedRevenue += apt.totalCents;
      } else if (apt.status === "CONFIRMED" || apt.status === "PENDING") {
        unassignedConfirmed++;
      }
    }
  }

  const professionals: ProfessionalPerformance[] = [...perfMap.values()].map((p) => ({
    ...p,
    avgTicketCents:
      p.completedCount > 0 ? Math.round(p.revenueCents / p.completedCount) : 0,
    commissionCents: Math.round((p.revenueCents * p.commissionPercent) / 100),
  }));

  if (unassignedCompleted > 0 || unassignedConfirmed > 0) {
    professionals.push({
      userId: "unassigned",
      name: "Estúdio (sem profissional atribuído)",
      role: "STUDIO",
      completedCount: unassignedCompleted,
      confirmedCount: unassignedConfirmed,
      revenueCents: unassignedRevenue,
      avgTicketCents:
        unassignedCompleted > 0
          ? Math.round(unassignedRevenue / unassignedCompleted)
          : 0,
      commissionPercent: 0,
      commissionCents: 0,
    });
  }

  return {
    filters,
    filterOptions: {
      services: allServices,
      professionals: allStaff.map((s) => ({
        id: s.id,
        name: s.name,
        role: s.role,
      })),
    },
    kpis: {
      realizedRevenueCents,
      projectedRevenueCents,
      avgTicketCents,
      totalAppointments: appointments.length,
      completedCount,
      confirmedCount,
      cancelledCount,
      rainRescheduledCount,
      noShowCount,
      returnRatePercent,
      returnWindowDays,
      returnDiscountUsedCount,
      newClientsCount,
      returningClientsCount,
      inactiveClientsCount: inactiveClients.length,
      waitlistWaitingCount,
    },
    revenueSeries: [...revenueMap.values()],
    servicesRanking: [...serviceStats.values()].sort((a, b) => b.count - a.count),
    modalityComparison: Object.values(modalityStats),
    weekdayOccupancy,
    hourlyDemand,
    professionals,
    inactiveClients: inactiveClients.slice(0, 15),
  };
}
