import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatCurrencyBRL } from "@/lib/formatters";
import { describeIsoDate } from "@/lib/time";
import type { DashboardMetrics } from "@/lib/analytics/dashboard";

// Cores oficiais Talentos Bronze (Seção 8)
const TERRA = rgb(142 / 255, 53 / 255, 30 / 255); // #8E351E
const WINE = rgb(109 / 255, 36 / 255, 23 / 255); // #6D2417
const GOLD = rgb(232 / 255, 184 / 255, 93 / 255); // #E8B85D
const CREAM = rgb(255 / 255, 243 / 255, 223 / 255); // #FFF3DF
const SAND = rgb(233 / 255, 205 / 255, 169 / 255); // #E9CDA9
const INK = rgb(36 / 255, 20 / 255, 15 / 255); // #24140F
const MUTED = rgb(113 / 255, 88 / 255, 76 / 255); // #71584C
const WHITE = rgb(1, 247 / 255, 232 / 255); // #FFF7E8

/** Remove caracteres fora do WinAnsi (standard fonts do PDF) para evitar exceção. */
function safePdfText(input: string): string {
  return input
    .replaceAll("\u00A0", " ")
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replaceAll("•", "-")
    .replace(/[^\x20-\xFF]/g, "");
}

export async function buildDashboardPdfBuffer(
  metrics: DashboardMetrics
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerif = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const margin = 42;

  // Cabeçalho terracota
  page.drawRectangle({
    x: 0,
    y: height - 96,
    width,
    height: 96,
    color: TERRA,
  });

  page.drawText("TALENTOS BRONZE", {
    x: margin,
    y: height - 34,
    size: 9,
    font: fontBold,
    color: GOLD,
  });

  page.drawText(safePdfText("Relatorio Gerencial e Comissoes"), {
    x: margin,
    y: height - 60,
    size: 20,
    font: fontSerif,
    color: WHITE,
  });

  const periodText = `Periodo: ${describeIsoDate(metrics.filters.from).br} a ${describeIsoDate(metrics.filters.to).br}`;
  page.drawText(safePdfText(periodText), {
    x: margin,
    y: height - 80,
    size: 10,
    font: fontRegular,
    color: WHITE,
  });

  let y = height - 126;

  // Bloco de KPIs em 2x2 cartões creme
  const kpiCards = [
    {
      label: "Faturamento realizado",
      value: formatCurrencyBRL(metrics.kpis.realizedRevenueCents),
      sub: `Previsto (confirmados): ${formatCurrencyBRL(metrics.kpis.projectedRevenueCents)}`,
    },
    {
      label: "Ticket medio",
      value: formatCurrencyBRL(metrics.kpis.avgTicketCents),
      sub: `Total de agendamentos: ${metrics.kpis.totalAppointments}`,
    },
    {
      label: `Retorno em ate ${metrics.kpis.returnWindowDays} dias`,
      value: `${metrics.kpis.returnRatePercent}%`,
      sub: `Descontos 2a sessao usados: ${metrics.kpis.returnDiscountUsedCount}`,
    },
    {
      label: "Clientes no periodo",
      value: `${metrics.kpis.newClientsCount} novas / ${metrics.kpis.returningClientsCount} recorr.`,
      sub: `Inativas (>30 dias): ${metrics.kpis.inactiveClientsCount}`,
    },
  ];

  const cardW = (width - margin * 2 - 14) / 2;
  const cardH = 62;

  kpiCards.forEach((card, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = margin + col * (cardW + 14);
    const cy = y - row * (cardH + 12) - cardH;

    page.drawRectangle({
      x,
      y: cy,
      width: cardW,
      height: cardH,
      color: CREAM,
      borderColor: SAND,
      borderWidth: 1,
    });

    page.drawText(safePdfText(card.label), {
      x: x + 12,
      y: cy + cardH - 17,
      size: 8.5,
      font: fontRegular,
      color: MUTED,
    });

    page.drawText(safePdfText(card.value), {
      x: x + 12,
      y: cy + cardH - 36,
      size: 14,
      font: fontBold,
      color: WINE,
    });

    page.drawText(safePdfText(card.sub), {
      x: x + 12,
      y: cy + 10,
      size: 8,
      font: fontRegular,
      color: MUTED,
    });
  });

  y -= cardH * 2 + 34;

  // Resumo de status (RF21)
  page.drawText(safePdfText("Status dos Agendamentos"), {
    x: margin,
    y,
    size: 13,
    font: fontSerif,
    color: WINE,
  });
  y -= 18;
  const statusLine = `Concluidos: ${metrics.kpis.completedCount}  |  Confirmados/Pend.: ${metrics.kpis.confirmedCount}  |  Cancelados: ${metrics.kpis.cancelledCount}  |  Remarc. chuva: ${metrics.kpis.rainRescheduledCount}  |  Faltas: ${metrics.kpis.noShowCount}`;
  page.drawText(safePdfText(statusLine), {
    x: margin,
    y,
    size: 9.5,
    font: fontRegular,
    color: INK,
  });

  y -= 28;

  // Comparativo Sol vs. Máquina (RF23)
  page.drawText(safePdfText("Sol versus Maquina e Servicos Mais Procurados"), {
    x: margin,
    y,
    size: 13,
    font: fontSerif,
    color: WINE,
  });
  y -= 18;

  for (const mod of metrics.modalityComparison) {
    const line = `${mod.label}: ${mod.count} atend. (${formatCurrencyBRL(mod.revenueCents)})`;
    page.drawText(safePdfText(line), {
      x: margin + 6,
      y,
      size: 9.5,
      font: fontRegular,
      color: INK,
    });
    y -= 15;
  }

  y -= 10;

  if (metrics.servicesRanking.length > 0) {
    page.drawText(safePdfText("Ranking de Servicos:"), {
      x: margin,
      y,
      size: 10,
      font: fontBold,
      color: WINE,
    });
    y -= 15;
    for (const s of metrics.servicesRanking.slice(0, 6)) {
      page.drawText(
        safePdfText(`- ${s.name}: ${s.count}x  (${formatCurrencyBRL(s.revenueCents)})`),
        { x: margin + 8, y, size: 9, font: fontRegular, color: INK }
      );
      y -= 14;
    }
  }

  y -= 16;

  // Desempenho e Comissões por Profissional (RF18 + RF26)
  page.drawText(safePdfText("Desempenho e Comissoes por Profissional"), {
    x: margin,
    y,
    size: 13,
    font: fontSerif,
    color: WINE,
  });
  y -= 18;

  // Cabeçalho da tabela
  page.drawRectangle({
    x: margin,
    y: y - 4,
    width: width - margin * 2,
    height: 18,
    color: CREAM,
  });

  const cols = [
    { label: "Profissional", x: margin + 6 },
    { label: "Concl.", x: margin + 210 },
    { label: "Faturamento", x: margin + 265 },
    { label: "Comissao %", x: margin + 365 },
    { label: "A Pagar", x: margin + 435 },
  ];

  for (const c of cols) {
    page.drawText(safePdfText(c.label), {
      x: c.x,
      y,
      size: 8.5,
      font: fontBold,
      color: WINE,
    });
  }
  y -= 18;

  for (const p of metrics.professionals.slice(0, 12)) {
    if (y < 60) break;
    page.drawText(safePdfText(p.name.slice(0, 34)), {
      x: cols[0].x,
      y,
      size: 9,
      font: fontRegular,
      color: INK,
    });
    page.drawText(String(p.completedCount), {
      x: cols[1].x,
      y,
      size: 9,
      font: fontRegular,
      color: INK,
    });
    page.drawText(safePdfText(formatCurrencyBRL(p.revenueCents)), {
      x: cols[2].x,
      y,
      size: 9,
      font: fontRegular,
      color: INK,
    });
    page.drawText(`${p.commissionPercent.toFixed(1)}%`, {
      x: cols[3].x,
      y,
      size: 9,
      font: fontRegular,
      color: INK,
    });
    page.drawText(safePdfText(formatCurrencyBRL(p.commissionCents)), {
      x: cols[4].x,
      y,
      size: 9,
      font: fontBold,
      color: WINE,
    });
    y -= 15;
  }

  // Rodapé
  page.drawText(
    safePdfText("Talentos Bronze - Camaçari, BA - Gerado automaticamente pelo sistema interno"),
    {
      x: margin,
      y: 26,
      size: 8,
      font: fontRegular,
      color: MUTED,
    }
  );

  return pdfDoc.save();
}
