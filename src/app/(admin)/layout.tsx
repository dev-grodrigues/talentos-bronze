import { Suspense } from "react";
import { connection } from "next/server";
import { requireStaffUser } from "@/lib/auth";
import { AdminShell } from "@/components/layout/AdminShell";

async function AdminGuard({ children }: { children: React.ReactNode }) {
  await connection();
  const user = await requireStaffUser();
  return <AdminShell user={user}>{children}</AdminShell>;
}

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-light flex items-center justify-center text-sm text-muted">
          Carregando painel...
        </div>
      }
    >
      <AdminGuard>{children}</AdminGuard>
    </Suspense>
  );
}
