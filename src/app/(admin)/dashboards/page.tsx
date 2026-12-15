import { connection } from "next/server";
import { requireStaffUser } from "@/lib/auth";
import { getDashboardMetrics } from "@/lib/analytics/dashboard";
import { todayIsoDate } from "@/lib/time";
import { DashboardsView } from "./DashboardsView";

interface PageProps {
  searchParams: Promise<{
    from?: string;
    to?: string;
    granularity?: string;
    serviceId?: string;
    professionalId?: string;
  }>;
}

export default async function DashboardsPage({ searchParams }: PageProps) {
  await connection();
  await requireStaffUser(["ADMIN"]);
  const params = await searchParams;

  const metrics = await getDashboardMetrics(params);
  return <DashboardsView metrics={metrics} todayIso={todayIsoDate()} />;
}
