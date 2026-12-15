import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDashboardMetrics } from "@/lib/analytics/dashboard";
import { buildXlsxBuffer } from "@/lib/export/xlsx";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Acesso restrito à administração." }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const metrics = await getDashboardMetrics({
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    granularity: sp.get("granularity") ?? undefined,
    serviceId: sp.get("serviceId") ?? undefined,
    professionalId: sp.get("professionalId") ?? undefined,
  });

  const reais = (cents: number) => Number((cents / 100).toFixed(2));

  const buffer = buildXlsxBuffer([
    {
      name: "Resumo",
      rows: [
        ["Indicador", "Valor"],
        ["Período inicial", metrics.filters.from],
        ["Período final", metrics.filters.to],
        ["Faturamento realizado (R$)", reais(metrics.kpis.realizedRevenueCents)],
        ["Faturamento previsto (R$)", reais(metrics.kpis.projectedRevenueCents)],
        ["Ticket médio (R$)", reais(metrics.kpis.avgTicketCents)],
        ["Agendamentos totais", metrics.kpis.totalAppointments],
        ["Concluídos", metrics.kpis.completedCount],
        ["Confirmados / Pendentes", metrics.kpis.confirmedCount],
        ["Cancelados", metrics.kpis.cancelledCount],
        ["Remarcados por chuva", metrics.kpis.rainRescheduledCount],
        ["Faltas", metrics.kpis.noShowCount],
        [`Taxa de retorno em até ${metrics.kpis.returnWindowDays} dias (%)`, metrics.kpis.returnRatePercent],
        ["Descontos 2ª sessão aplicados", metrics.kpis.returnDiscountUsedCount],
        ["Clientes novas no período", metrics.kpis.newClientsCount],
        ["Clientes recorrentes no período", metrics.kpis.returningClientsCount],
        ["Clientes inativas (> 30 dias)", metrics.kpis.inactiveClientsCount],
      ],
    },
    {
      name: "Faturamento",
      rows: [
        ["Período", "Realizado (R$)", "Previsto (R$)", "Agendamentos"],
        ...metrics.revenueSeries.map((r) => [
          r.label,
          reais(r.realizedCents),
          reais(r.projectedCents),
          r.appointments,
        ]),
      ],
    },
    {
      name: "Servicos e Sol x Maquina",
      rows: [
        ["Serviço", "Tipo", "Quantidade", "Receita (R$)"],
        ...metrics.servicesRanking.map((s) => [
          s.name,
          s.type,
          s.count,
          reais(s.revenueCents),
        ]),
        [],
        ["Modalidade", "Quantidade", "Receita (R$)"],
        ...metrics.modalityComparison.map((m) => [
          m.label,
          m.count,
          reais(m.revenueCents),
        ]),
      ],
    },
    {
      name: "Comissoes",
      rows: [
        [
          "Profissional",
          "Concluídos",
          "Confirmados",
          "Faturamento (R$)",
          "Ticket Médio (R$)",
          "Comissão (%)",
          "Comissão a Pagar (R$)",
        ],
        ...metrics.professionals.map((p) => [
          p.name,
          p.completedCount,
          p.confirmedCount,
          reais(p.revenueCents),
          reais(p.avgTicketCents),
          p.commissionPercent,
          reais(p.commissionCents),
        ]),
      ],
    },
  ]);

  const filename = `talentos-bronze-${metrics.filters.from}-a-${metrics.filters.to}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
