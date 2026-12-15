import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { requireStaffUser } from "@/lib/auth";
import { formatTimeBR } from "@/lib/formatters";
import {
  addDaysIso,
  dbDateToIsoDate,
  describeIsoDate,
  isoDateToDbDate,
  isValidIsoDate,
  localDateTimeToUtc,
  minutesToHHMM,
  todayIsoDate,
  weekdayOf,
} from "@/lib/time";
import {
  AgendaView,
  type AgendaAppointmentDTO,
  type AgendaBlockDTO,
  type AgendaViewMode,
} from "./AgendaView";

interface PageProps {
  searchParams: Promise<{ view?: string; date?: string }>;
}

export default async function AgendaPage({ searchParams }: PageProps) {
  await connection();
  const user = await requireStaffUser(["ADMIN", "RECEPTION", "PROFESSIONAL"]);
  const params = await searchParams;

  const todayIso = todayIsoDate();
  const focusDate =
    params.date && isValidIsoDate(params.date) ? params.date : todayIso;
  const view: AgendaViewMode =
    params.view === "week" || params.view === "month" ? params.view : "day";

  // Calcula intervalo de datas da visão selecionada
  let startIso = focusDate;
  let endIso = focusDate;
  let rangeLabel = describeIsoDate(focusDate).long;
  const weekDates: string[] = [];
  const monthDates: Array<{ iso: string; inMonth: boolean; dayNum: number }> = [];

  if (view === "week") {
    const wd = weekdayOf(focusDate);
    startIso = addDaysIso(focusDate, -wd);
    endIso = addDaysIso(startIso, 6);
    for (let i = 0; i < 7; i++) {
      weekDates.push(addDaysIso(startIso, i));
    }
    rangeLabel = `${describeIsoDate(startIso).br} a ${describeIsoDate(endIso).br}`;
  } else if (view === "month") {
    const [year, month] = focusDate.split("-").map(Number);
    const firstOfMonth = `${year}-${String(month).padStart(2, "0")}-01`;
    const firstWd = weekdayOf(firstOfMonth);
    startIso = addDaysIso(firstOfMonth, -firstWd);
    endIso = addDaysIso(startIso, 41);
    for (let i = 0; i < 42; i++) {
      const iso = addDaysIso(startIso, i);
      const [, m, d] = iso.split("-").map(Number);
      monthDates.push({ iso, inMonth: m === month, dayNum: d });
    }
    const info = describeIsoDate(firstOfMonth);
    rangeLabel = `${info.monthLong} de ${info.year}`;
  }

  const startUtc = localDateTimeToUtc(startIso, 0);
  const endUtc = localDateTimeToUtc(addDaysIso(endIso, 1), 0);

  const [appointmentsRaw, blocksRaw, sunShifts, machines, services] =
    await Promise.all([
      prisma.appointment.findMany({
        where: {
          localDate: {
            gte: isoDateToDbDate(startIso),
            lte: isoDateToDbDate(endIso),
          },
          ...(user.role === "PROFESSIONAL" ? { professionalId: user.id } : {}),
        },
        orderBy: [{ localDate: "asc" }, { startAt: "asc" }],
        include: {
          client: { select: { name: true, phone: true } },
          items: { select: { serviceName: true, sunMinutes: true, machineMinutes: true } },
          sunShift: { select: { name: true, startsAt: true, endsAt: true } },
          notifications: {
            where: { templateKey: "BOOKING_REMINDER", status: "SENT" },
            take: 1,
            select: { id: true },
          },
        },
      }),
      prisma.scheduleBlock.findMany({
        where: { startAt: { lt: endUtc }, endAt: { gt: startUtc } },
        orderBy: { startAt: "asc" },
      }),
      prisma.sunShift.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.machine.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.service.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          name: true,
          type: true,
          priceCents: true,
          sunMinutes: true,
          machineMinutes: true,
        },
      }),
    ]);

  const appointments: AgendaAppointmentDTO[] = appointmentsRaw.map((apt) => {
    const hasSun = apt.items.some((i) => i.sunMinutes > 0);
    const hasMachine = apt.items.some((i) => i.machineMinutes > 0);
    let timeLabel = formatTimeBR(apt.startAt);
    if (apt.sunShift && !hasMachine) {
      timeLabel = `${apt.sunShift.name} (${minutesToHHMM(apt.sunShift.startsAt)}–${minutesToHHMM(apt.sunShift.endsAt)})`;
    } else if (apt.sunShift && hasMachine) {
      timeLabel = `${apt.sunShift.name} · máq. ${formatTimeBR(apt.startAt)}`;
    }

    return {
      id: apt.id,
      publicCode: apt.publicCode,
      status: apt.status,
      localDate: dbDateToIsoDate(apt.localDate),
      timeLabel,
      clientName: apt.client.name,
      clientPhone: apt.client.phone,
      servicesLabel: apt.items.map((i) => i.serviceName).join(" + "),
      hasSun,
      hasMachine,
      totalCents: apt.totalCents,
      discountCents: apt.discountCents,
      clientNotes: apt.clientNotes,
      reminderSent: apt.notifications.length > 0,
      usesPackage: Boolean(apt.clientPackageId),
    };
  });

  const blocks: AgendaBlockDTO[] = blocksRaw.map((b) => ({
    id: b.id,
    reason: b.reason,
    scope: b.scope,
    dateLabel: describeIsoDate(dbDateToIsoDate(b.startAt)).br,
    timeLabel: `${formatTimeBR(b.startAt)}–${formatTimeBR(b.endAt)}`,
    description: b.description,
  }));

  // Ocupação de sol no dia focado
  const sunCapacity = sunShifts.reduce((sum, s) => sum + s.capacity, 0);
  const sunUsed = appointments.filter(
    (a) =>
      a.localDate === focusDate &&
      a.hasSun &&
      (a.status === "CONFIRMED" || a.status === "PENDING")
  ).length;

  return (
    <AgendaView
      role={user.role}
      view={view}
      focusDate={focusDate}
      rangeLabel={rangeLabel}
      appointments={appointments}
      blocks={blocks}
      sunSummary={{ used: sunUsed, capacity: sunCapacity }}
      sunShifts={sunShifts.map((s) => ({
        id: s.id,
        name: s.name,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        capacity: s.capacity,
      }))}
      machines={machines.map((m) => ({
        id: m.id,
        name: m.name,
        capacity: m.capacity,
      }))}
      services={services}
      weekDates={weekDates}
      monthDates={monthDates}
      todayIso={todayIso}
    />
  );
}
