"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/formatters";
import { logoutAction } from "@/app/login/actions";
import type { StaffRoleValue } from "@/types/domain";

interface AdminShellProps {
  user: {
    name: string;
    email: string;
    role: StaffRoleValue;
  };
  children: React.ReactNode;
}

const ROLE_LABELS: Record<StaffRoleValue, string> = {
  ADMIN: "Administração",
  RECEPTION: "Recepção",
  PROFESSIONAL: "Profissional",
};

interface NavItem {
  href: string;
  label: string;
  roles: StaffRoleValue[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/agenda", label: "Agenda", roles: ["ADMIN", "RECEPTION", "PROFESSIONAL"] },
  { href: "/lista-espera", label: "Lista de espera", roles: ["ADMIN", "RECEPTION"] },
  { href: "/clientes", label: "Clientes", roles: ["ADMIN", "RECEPTION"] },
  { href: "/pacotes", label: "Pacotes", roles: ["ADMIN", "RECEPTION"] },
  { href: "/financeiro", label: "Financeiro", roles: ["ADMIN", "RECEPTION"] },
  { href: "/dashboards", label: "Dashboards", roles: ["ADMIN"] },
  { href: "/configuracoes", label: "Configurações", roles: ["ADMIN"] },
];

export function AdminShell({ user, children }: AdminShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const renderSidebarContent = (closeOnClick = false) => (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="flex flex-col gap-6">
        <div className="px-2">
          <span className="eyebrow text-gold block">Talentos Bronze</span>
          <span className="font-display text-2xl font-semibold text-text-on-dark leading-tight block mt-1">
            Painel Interno
          </span>
        </div>

        <nav aria-label="Menu principal" className="flex flex-col gap-1">
          {visibleItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => closeOnClick && setMenuOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-[var(--radius-sm)] px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-gold text-text-on-gold font-semibold"
                    : "text-text-on-dark/85 hover:bg-text-on-dark/10 hover:text-text-on-dark"
                )}
              >
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-text-on-dark/15 pt-4 px-2">
          <Link
            href="/agendar"
            target="_blank"
            className="text-xs font-medium text-gold hover:underline underline-offset-4"
          >
            Abrir página pública de agendamento
          </Link>
        </div>
      </div>

      <div className="border-t border-text-on-dark/15 pt-4 flex flex-col gap-3 px-2">
        <div>
          <p className="text-sm font-semibold text-text-on-dark truncate">{user.name}</p>
          <p className="text-xs text-text-on-dark/70">{ROLE_LABELS[user.role]}</p>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="w-full rounded-[var(--radius-sm)] border border-text-on-dark/30 px-3 py-2 text-xs font-semibold text-text-on-dark hover:bg-text-on-dark/10 transition-colors cursor-pointer"
          >
            Sair do painel
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface-light text-ink">
      {/* Barra superior no celular */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-wine text-text-on-dark px-4 py-3 border-b border-gold/25">
        <div>
          <span className="eyebrow text-gold block text-[10px]">Talentos Bronze</span>
          <span className="font-display text-xl font-semibold leading-none">
            Painel Interno
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          className="min-h-10 rounded-[var(--radius-sm)] border border-gold/60 px-3 text-xs font-semibold text-gold cursor-pointer"
        >
          {menuOpen ? "Fechar" : "Menu"}
        </button>
      </header>

      {/* Drawer mobile */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-72 max-w-[82vw] bg-wine text-text-on-dark p-5 shadow-xl">
            {renderSidebarContent(true)}
          </div>
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setMenuOpen(false)}
            className="flex-1 bg-ink/45 cursor-pointer"
          />
        </div>
      )}

      {/* Barra lateral fixa no desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-wine text-text-on-dark p-5 sticky top-0 h-screen">
        {renderSidebarContent(false)}
      </aside>

      {/* Área principal */}
      <main className="flex-1 min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
