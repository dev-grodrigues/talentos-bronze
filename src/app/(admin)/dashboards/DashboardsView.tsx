"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button, Card } from "@/components/ui";
import { cn, formatCurrencyBRL } from "@/lib/formatters";
import { formatStoredPhone } from "@/lib/phone";
import { addDaysIso } from "@/lib/time";
import type { DashboardMetrics, Granularity } from "@/lib/analytics/dashboard";

// Paleta oficial Talentos Bronze para gráficos (Seção 8)
const CHART_COLORS = {
  gold: "#E8B85D",
  wine: "#6D2417",
  terra: "#8E351E",
  rust: "#A94825",
  sand: "#E9CDA9",
  muted: "#71584C",
  confirmed: "#5E7A3A",
  rain: "#5B7A8C",
};

const MODALITY_COLORS: Record<string, string> = {
  SUN: CHART_COLORS.gold,
  MACHINE: CHART_COLORS.wine,
  COMBO: CHART_COLORS.rust,
  ADDON: CHART_COLORS.sand,
};

export function DashboardsView({
  metrics,
  todayIso,
}: {
  metrics: DashboardMetrics;
  todayIso: string;
}) {
  const router = useRouter();
  const [from, setFrom] = useState(metrics.filters.from);
  const [to, setTo] = useState(metrics.filters.to);
  const [granularity, setGranularity] = useState<Granularity>(metrics.filters.granularity);
  const [serviceId, setServiceId] = useState(metrics.filters.serviceId ?? "");
  const [professionalId, setProfessionalId] = useState(
    metrics.filters.professionalId ?? ""
  );

  const buildQueryString = (overrides?: {
    from?: string;
    to?: string;
    granularity?: Granularity;
    serviceId?: string;
    professionalId?: string;
  }) => {
    const sp = new URLSearchParams();
    sp.set("from", overrides?.from ?? from);
    sp.set("to", overrides?.to ?? to);
    sp.set("granularity", overrides?.granularity ?? granularity);
    const sid = overrides?.serviceId ?? serviceId;
    const pid = overrides?.professionalId ?? professionalId;
    if (sid) sp.set("serviceId", sid);
    if (pid) sp.set("professionalId", pid);
    return sp.toString();
  };

  const applyFilters = (overrides?: Parameters<typeof buildQueryString>[0]) => {
    router.push(`/dashboards?${buildQueryString(overrides)}`);
  };

  const applyPreset = (days: number) => {
    const nextFrom = addDaysIso(todayIso, -(days - 1));
    const nextGran: Granularity = days > 60 ? "week" : "day";
    setFrom(nextFrom);
    setTo(todayIso);
    setGranularity(nextGran);
    applyFilters({ from: nextFrom, to: todayIso, granularity: nextGran });
  };

  const exportQuery = buildQueryString();
  const excelHref = `/api/dashboards/export/excel?${exportQuery}`;
  const pdfHref = `/api/dashboards/export/pdf?${exportQuery}`;

  const revenueChartData = metrics.revenueSeries.map((r) => ({
    label: r.label,
    Realizado: Number((r.realizedCents / 100).toFixed(2)),
    Previsto: Number((r.projectedCents / 100).toFixed(2)),
  }));

  const modalityChartData = metrics.modalityComparison.filter((m) => m.count > 0);
  const totalCommissionCents = metrics.professionals.reduce(
    (sum, p) => sum + p.commissionCents,
    0
  );

  const statusRows = [
    { label: "Concluídos", value: metrics.kpis.completedCount, color: CHART_COLORS.confirmed },
    { label: "Confirmados / pendentes", value: metrics.kpis.confirmedCount, color: CHART_COLORS.gold },
    { label: "Remarcados por chuva", value: metrics.kpis.rainRescheduledCount, color: CHART_COLORS.rain },
    { label: "Cancelados", value: metrics.kpis.cancelledCount, color: CHART_COLORS.wine },
    { label: "Faltas", value: metrics.kpis.noShowCount, color: CHART_COLORS.muted },
  ];
  const statusMax = Math.max(1, ...statusRows.map((s) => s.value));

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho + botões de exportação (RF27) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-wine leading-tight">
            Dashboards gerenciais
          </h1>
          <p className="text-sm text-muted mt-0.5">
            Faturamento, ocupação, sol vs. máquina, retorno em {metrics.kpis.returnWindowDays} dias e comissões da equipe.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a href={excelHref} download>
            <Button variant="secondary" size="sm">
              Exportar Excel (.xlsx)
            </Button>
          </a>
          <a href={pdfHref} download>
            <Button variant="primary" size="sm">
              Exportar PDF
            </Button>
          </a>
        </div>
      </div>

      {/* Filtros por período, agrupamento, serviço e profissional (RF27) */}
      <Card variant="cream" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "7 dias", days: 7 },
              { label: "30 dias", days: 30 },
              { label: "90 dias", days: 90 },
            ].map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => applyPreset(p.days)}
                className="rounded-full border border-sand bg-surface-light px-3 py-1 text-xs font-semibold text-wine hover:border-rust cursor-pointer"
              >
                Últimos {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                ["day", "Dia"],
                ["week", "Semana"],
                ["month", "Mês"],
              ] as Array<[Granularity, string]>
            ).map(([g, lbl]) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setGranularity(g);
                  applyFilters({ granularity: g });
                }}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors",
                  granularity === g
                    ? "bg-wine text-text-on-dark"
                    : "text-wine hover:bg-sand/50"
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted">De</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="min-h-10 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted">Até</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="min-h-10 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted">Serviço</label>
            <select
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
              className="min-h-10 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
            >
              <option value="">Todos os serviços</option>
              {metrics.filterOptions.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted">Profissional</label>
            <select
              value={professionalId}
              onChange={(e) => setProfessionalId(e.target.value)}
              className="min-h-10 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
            >
              <option value="">Toda a equipe</option>
              {metrics.filterOptions.professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <Button variant="primary" size="sm" onClick={() => applyFilters()}>
            Aplicar filtros
          </Button>
        </div>
      </Card>

      {/* KPIs principais (RF20, RF24, RF25, RF26) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card variant="cream" className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted">Faturamento realizado</span>
          <span className="font-display text-3xl font-bold text-wine tabular-nums">
            {formatCurrencyBRL(metrics.kpis.realizedRevenueCents)}
          </span>
          <span className="text-xs text-muted">
            Previsto (confirmados): {formatCurrencyBRL(metrics.kpis.projectedRevenueCents)}
          </span>
        </Card>

        <Card variant="cream" className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted">Ticket médio</span>
          <span className="font-display text-3xl font-bold text-wine tabular-nums">
            {formatCurrencyBRL(metrics.kpis.avgTicketCents)}
          </span>
          <span className="text-xs text-muted">
            {metrics.kpis.totalAppointments} agendamentos no período
          </span>
        </Card>

        <Card variant="cream" className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted">
            Retorno em até {metrics.kpis.returnWindowDays} dias
          </span>
          <span className="font-display text-3xl font-bold text-wine tabular-nums">
            {metrics.kpis.returnRatePercent}%
          </span>
          <span className="text-xs text-muted">
            {metrics.kpis.returnDiscountUsedCount}x desconto da 2ª sessão usado
          </span>
        </Card>

        <Card variant="cream" className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted">Novas vs. recorrentes</span>
          <span className="font-display text-3xl font-bold text-wine tabular-nums">
            {metrics.kpis.newClientsCount} / {metrics.kpis.returningClientsCount}
          </span>
          <span className="text-xs text-muted">
            {metrics.kpis.inactiveClientsCount} inativas (&gt; 30 dias) ·{" "}
            <Link href="/lista-espera" className="text-rust underline">
              {metrics.kpis.waitlistWaitingCount} na espera
            </Link>
          </span>
        </Card>
      </div>

      {/* Linha 1 de gráficos: Faturamento (RF20) + Status (RF21) */}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card variant="cream" className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-2xl font-semibold text-wine">
              Faturamento ({granularity === "day" ? "diário" : granularity === "week" ? "semanal" : "mensal"})
            </h2>
            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-gold" /> Realizado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rust" /> Previsto
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueChartData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.sand} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: CHART_COLORS.muted, fontSize: 11 }} />
                <YAxis tick={{ fill: CHART_COLORS.muted, fontSize: 11 }} />
                <Tooltip
                  formatter={(value) => formatCurrencyBRL(Math.round(Number(value ?? 0) * 100))}
                  contentStyle={{
                    backgroundColor: "#FFFAF3",
                    borderColor: "#E9CDA9",
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="Realizado" fill={CHART_COLORS.gold} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Previsto" fill={CHART_COLORS.rust} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card variant="cream" className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-semibold text-wine">
            Status dos agendamentos
          </h2>
          <div className="flex flex-col gap-3.5 pt-1">
            {statusRows.map((row) => (
              <div key={row.label} className="flex flex-col gap-1">
                <div className="flex justify-between text-xs sm:text-sm">
                  <span className="text-ink font-medium">{row.label}</span>
                  <span className="font-bold text-wine tabular-nums">{row.value}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-surface-light border border-sand/60 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.round((row.value / statusMax) * 100)}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Linha 2 de gráficos: Sol vs. Máquina + Serviços (RF23) e Ocupação/Horários (RF22) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card variant="cream" className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-semibold text-wine">
            Sol versus Máquina e serviços mais procurados
          </h2>

          {modalityChartData.length === 0 ? (
            <p className="text-sm text-muted py-6">
              Sem atendimentos no período selecionado para comparar modalidades.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-[180px_1fr] items-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={modalityChartData}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={42}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {modalityChartData.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={MODALITY_COLORS[entry.key] ?? CHART_COLORS.gold}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFAF3",
                        borderColor: "#E9CDA9",
                        borderRadius: 10,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-col gap-2 text-sm">
                {metrics.modalityComparison.map((m) => (
                  <div key={m.key} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-ink">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: MODALITY_COLORS[m.key] }}
                      />
                      {m.label}
                    </span>
                    <span className="font-semibold text-wine tabular-nums">
                      {m.count} ({formatCurrencyBRL(m.revenueCents)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {metrics.servicesRanking.length > 0 && (
            <div className="border-t border-sand pt-3 flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">
                Ranking de serviços
              </span>
              {metrics.servicesRanking.map((s) => (
                <div key={s.serviceId} className="flex justify-between text-sm">
                  <span className="text-ink font-medium">{s.name}</span>
                  <span className="text-muted tabular-nums">
                    <strong className="text-wine">{s.count}x</strong> ·{" "}
                    {formatCurrencyBRL(s.revenueCents)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card variant="cream" className="flex flex-col gap-5">
          <div>
            <h2 className="font-display text-2xl font-semibold text-wine">
              Ocupação por dia da semana e horários de pico
            </h2>
            <p className="text-xs text-muted">
              Percentual calculado sobre a capacidade configurada de sol + máquinas.
            </p>
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics.weekdayOccupancy}
                margin={{ top: 4, right: 6, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.sand} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: CHART_COLORS.muted, fontSize: 11 }} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fill: CHART_COLORS.muted, fontSize: 11 }} />
                <Tooltip
                  formatter={(v) => `${v}%`}
                  contentStyle={{
                    backgroundColor: "#FFFAF3",
                    borderColor: "#E9CDA9",
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="occupancyPercent" name="Ocupação" fill={CHART_COLORS.wine} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="border-t border-sand pt-3">
            <span className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">
              Demanda por faixa de horário
            </span>
            <div className="h-32 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.hourlyDemand}
                  margin={{ top: 4, right: 6, left: -24, bottom: 0 }}
                >
                  <XAxis dataKey="label" tick={{ fill: CHART_COLORS.muted, fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fill: CHART_COLORS.muted, fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFAF3",
                      borderColor: "#E9CDA9",
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" name="Atendimentos" fill={CHART_COLORS.gold} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Card>
      </div>

      {/* Desempenho e Comissões por Profissional (RF18 + RF26) */}
      <Card variant="cream" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-wine">
              Desempenho e comissões por profissional
            </h2>
            <p className="text-xs text-muted">
              Comissão calculada sobre atendimentos concluídos no período. Ajuste percentuais em{" "}
              <Link href="/configuracoes" className="text-rust underline">
                Configurações → Equipe
              </Link>
              .
            </p>
          </div>
          <span className="text-sm font-semibold text-wine">
            Total de comissões: {formatCurrencyBRL(totalCommissionCents)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-sand text-xs text-muted">
                <th className="py-2.5 pr-4 font-semibold">Profissional</th>
                <th className="py-2.5 px-3 font-semibold text-right">Concluídos</th>
                <th className="py-2.5 px-3 font-semibold text-right">Faturamento</th>
                <th className="py-2.5 px-3 font-semibold text-right">Ticket médio</th>
                <th className="py-2.5 px-3 font-semibold text-right">Comissão %</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Valor a pagar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sand/70">
              {metrics.professionals.map((p) => (
                <tr key={p.userId}>
                  <td className="py-2.5 pr-4 font-medium text-ink">{p.name}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{p.completedCount}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {formatCurrencyBRL(p.revenueCents)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-muted">
                    {formatCurrencyBRL(p.avgTicketCents)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">
                    {p.commissionPercent.toFixed(1)}%
                  </td>
                  <td className="py-2.5 pl-3 text-right font-bold text-wine tabular-nums">
                    {formatCurrencyBRL(p.commissionCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Clientes inativas há mais de 30 dias (RF24) */}
      {metrics.inactiveClients.length > 0 && (
        <Card variant="cream" className="flex flex-col gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold text-wine">
              Clientes inativas há mais de 30 dias
            </h2>
            <p className="text-xs text-muted">
              Convide de volta pelo WhatsApp para manter a recorrência.
            </p>
          </div>
          <div className="divide-y divide-sand rounded-[var(--radius-sm)] border border-sand bg-surface-light">
            {metrics.inactiveClients.map((c) => {
              const firstName = c.name.split(" ")[0];
              const msg = encodeURIComponent(
                `Oi, ${firstName}! Faz tempo que você não vem renovar seu bronze na Talentos Bronze. Quer garantir seu horário essa semana?`
              );
              return (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div>
                    <span className="font-semibold text-wine">{c.name}</span>
                    <span className="text-xs text-muted block">
                      {formatStoredPhone(c.phone)} · última sessão em {c.lastVisitBr} (há{" "}
                      {c.daysSince} dias)
                    </span>
                  </div>
                  <a
                    href={`https://wa.me/${c.phone.replace(/\D/g, "")}?text=${msg}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-wine underline underline-offset-4 hover:text-rust"
                  >
                    Chamar no WhatsApp
                  </a>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
