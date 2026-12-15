import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDashboardMetrics } from "@/lib/analytics/dashboard";
import { buildDashboardPdfBuffer } from "@/lib/export/pdf";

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

  const pdfBytes = await buildDashboardPdfBuffer(metrics);
  const filename = `talentos-bronze-${metrics.filters.from}-a-${metrics.filters.to}.pdf`;

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
