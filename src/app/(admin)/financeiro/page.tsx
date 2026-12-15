import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { requireStaffUser } from "@/lib/auth";
import { formatDateBR } from "@/lib/formatters";
import { dbDateToIsoDate, describeIsoDate } from "@/lib/time";
import { FinanceView, type OpenReceivableDTO } from "./FinanceView";

export default async function FinanceiroPage() {
  await connection();
  const user = await requireStaffUser(["ADMIN", "RECEPTION"]);

  const [appointments, payments, expenses] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        status: { in: ["PENDING", "CONFIRMED", "COMPLETED"] },
        totalCents: { gt: 0 },
      },
      orderBy: { localDate: "desc" },
      take: 120,
      include: {
        client: { select: { name: true } },
        items: { select: { serviceName: true } },
        payments: {
          where: { status: "PAID" },
          select: { amountCents: true },
        },
      },
    }),
    prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        client: { select: { name: true } },
        appointment: { select: { publicCode: true } },
        clientPackage: { include: { package: { select: { name: true } } } },
      },
    }),
    prisma.expense.findMany({
      orderBy: { paidAt: "desc" },
      take: 60,
    }),
  ]);

  const openReceivables: OpenReceivableDTO[] = [];
  for (const apt of appointments) {
    const paidCents = apt.payments.reduce((s, p) => s + p.amountCents, 0);
    const remainingCents = Math.max(0, apt.totalCents - paidCents);
    if (remainingCents > 0) {
      openReceivables.push({
        appointmentId: apt.id,
        publicCode: apt.publicCode,
        dateBr: describeIsoDate(dbDateToIsoDate(apt.localDate)).br,
        clientName: apt.client.name,
        servicesLabel: apt.items.map((i) => i.serviceName).join(" + "),
        totalCents: apt.totalCents,
        paidCents,
        remainingCents,
      });
    }
  }

  const totalPaidCents = payments
    .filter((p) => p.status === "PAID")
    .reduce((s, p) => s + p.amountCents, 0);
  const totalPendingPayments = payments
    .filter((p) => p.status === "PENDING")
    .reduce((s, p) => s + p.amountCents, 0);
  const totalPendingAppointments = openReceivables.reduce(
    (s, r) => s + r.remainingCents,
    0
  );
  const totalPendingCents = totalPendingPayments + totalPendingAppointments;
  const totalExpensesCents = expenses.reduce((s, e) => s + e.amountCents, 0);

  const methodTotals = new Map<string, number>();
  for (const p of payments) {
    if (p.status !== "PAID") continue;
    methodTotals.set(p.method, (methodTotals.get(p.method) ?? 0) + p.amountCents);
  }

  const byMethod = [
    { method: "PIX", label: "Pix", cents: methodTotals.get("PIX") ?? 0 },
    {
      method: "CREDIT_CARD",
      label: "Crédito",
      cents: methodTotals.get("CREDIT_CARD") ?? 0,
    },
    {
      method: "DEBIT_CARD",
      label: "Débito",
      cents: methodTotals.get("DEBIT_CARD") ?? 0,
    },
    { method: "CASH", label: "Dinheiro", cents: methodTotals.get("CASH") ?? 0 },
  ];

  return (
    <FinanceView
      role={user.role}
      summary={{
        totalPaidCents,
        totalPendingCents,
        totalExpensesCents,
        netCashflowCents: totalPaidCents - totalExpensesCents,
        byMethod,
      }}
      openReceivables={openReceivables}
      payments={payments.map((p) => ({
        id: p.id,
        clientName: p.client.name,
        reference:
          p.appointment?.publicCode ??
          p.clientPackage?.package.name ??
          p.notes ??
          "Avulso",
        amountCents: p.amountCents,
        method: p.method,
        kind: p.kind,
        status: p.status,
        dateBr: formatDateBR(p.paidAt ?? p.createdAt),
      }))}
      expenses={expenses.map((e) => ({
        id: e.id,
        description: e.description,
        category: e.category,
        amountCents: e.amountCents,
        dateBr: formatDateBR(e.paidAt),
      }))}
    />
  );
}
