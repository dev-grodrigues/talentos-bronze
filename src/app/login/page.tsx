import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Acesso da equipe — Talentos Bronze",
};

async function LoginContent() {
  await connection();
  const user = await getSessionUser();
  if (user) {
    redirect("/agenda");
  }

  return (
    <main className="min-h-screen grid lg:grid-cols-2 bg-surface-light">
      {/* Lado esquerdo terracota acolhedor */}
      <section className="bg-terra text-text-on-dark px-6 py-12 lg:p-16 flex flex-col justify-between gap-10">
        <div>
          <Link href="/" className="eyebrow text-gold hover:opacity-90">
            Talentos Bronze
          </Link>
          <h1 className="mt-4 font-display text-4xl sm:text-5xl font-semibold leading-tight text-text-on-dark max-w-md">
            Painel interno do estúdio
          </h1>
          <p className="mt-4 text-sm sm:text-base text-text-on-dark/80 max-w-md leading-relaxed">
            Gerencie a agenda de sol e máquina, acompanhe as clientes, bloqueie turnos em dias de chuva e ajuste regras e valores sem tocar em código.
          </p>
        </div>

        <p className="text-xs text-text-on-dark/65">
          Um amor por bronzear · Camaçari, Bahia
        </p>
      </section>

      {/* Lado direito formulário limpo */}
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-3xl font-semibold text-wine">
              Entrar na conta
            </h2>
            <p className="text-sm text-muted">
              Acesso exclusivo para administração, recepção e profissionais.
            </p>
          </div>

          <LoginForm />

          <div className="border-t border-sand pt-4 text-center">
            <Link
              href="/agendar"
              className="text-sm font-medium text-wine underline underline-offset-4 hover:text-rust"
            >
              Ir para a página pública de agendamento
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface-light flex items-center justify-center text-sm text-muted">
          Carregando acesso...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
