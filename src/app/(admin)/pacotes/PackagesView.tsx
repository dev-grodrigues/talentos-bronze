"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input } from "@/components/ui";
import { formatCurrencyBRL } from "@/lib/formatters";
import { formatStoredPhone } from "@/lib/phone";
import {
  createPackageModelAction,
  sellPackageToClientAction,
  togglePackageActiveAction,
} from "./actions";
import type { StaffRoleValue } from "@/types/domain";

export interface PackageModelDTO {
  id: string;
  name: string;
  description: string | null;
  sessions: number;
  validityDays: number;
  priceCents: number;
  active: boolean;
  coveredServices: string[];
}

export interface ClientPackageDTO {
  id: string;
  clientName: string;
  clientPhone: string;
  packageName: string;
  sessionsTotal: number;
  sessionsRemaining: number;
  purchasedAtBr: string;
  expiresAtBr: string;
  status: string;
  pricePaidCents: number;
}

interface PackagesViewProps {
  role: StaffRoleValue;
  models: PackageModelDTO[];
  clientPackages: ClientPackageDTO[];
  services: Array<{ id: string; name: string }>;
  clients: Array<{ id: string; name: string; phone: string }>;
}

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Ativo",
  EXHAUSTED: "Concluído",
  EXPIRED: "Vencido",
  CANCELLED: "Cancelado",
};

function reaisToCents(raw: string): number {
  const n = Number.parseFloat(raw.replace(/[^\d.,]/g, "").replace(",", "."));
  return Number.isNaN(n) ? 0 : Math.round(n * 100);
}

export function PackagesView({
  role,
  models,
  clientPackages,
  services,
  clients,
}: PackagesViewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  // Novo modelo de pacote
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sessions, setSessions] = useState(4);
  const [validityDays, setValidityDays] = useState(60);
  const [priceReais, setPriceReais] = useState("349,90");
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);

  // Venda de pacote
  const [sellClientId, setSellClientId] = useState(clients[0]?.id ?? "");
  const [sellPackageId, setSellPackageId] = useState(
    models.find((m) => m.active)?.id ?? ""
  );
  const [sellMethod, setSellMethod] = useState<"PIX" | "CREDIT_CARD" | "DEBIT_CARD" | "CASH">("PIX");
  const [paidNow, setPaidNow] = useState(true);

  const toggleSvc = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateModel = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createPackageModelAction({
        name,
        description,
        sessions: Number(sessions) || 2,
        validityDays: Number(validityDays) || 60,
        priceCents: reaisToCents(priceReais),
        serviceIds: selectedServiceIds,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setName("");
      setDescription("");
      setSelectedServiceIds([]);
      setFeedback("Modelo de pacote criado.");
      router.refresh();
    });
  };

  const handleSell = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await sellPackageToClientAction({
        clientId: sellClientId,
        packageId: sellPackageId,
        paymentMethod: sellMethod,
        paidNow,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setFeedback("Pacote vendido e lançamento financeiro registrado!");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-wine">
          Pacotes e saldo de sessões
        </h1>
        <p className="text-sm text-muted">
          As sessões de pacote só são descontadas quando o atendimento é marcado como concluído. Pacotes vencidos são bloqueados automaticamente.
        </p>
      </div>

      {feedback && (
        <div className="rounded-[var(--radius-md)] border border-gold bg-cream px-4 py-3 text-sm text-ink flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold text-wine underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        {/* Vender pacote para cliente */}
        <Card variant="cream" className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-semibold text-wine">
            Vender pacote para cliente
          </h2>
          {models.filter((m) => m.active).length === 0 ? (
            <p className="text-sm text-muted">
              Crie primeiro um modelo de pacote ao lado para liberar vendas.
            </p>
          ) : clients.length === 0 ? (
            <p className="text-sm text-muted">
              Cadastre ao menos uma cliente em Clientes antes de vender um pacote.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-ink">Cliente</label>
                <select
                  value={sellClientId}
                  onChange={(e) => setSellClientId(e.target.value)}
                  className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {formatStoredPhone(c.phone)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-ink">Pacote</label>
                <select
                  value={sellPackageId}
                  onChange={(e) => setSellPackageId(e.target.value)}
                  className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm"
                >
                  {models
                    .filter((m) => m.active)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.sessions} sessões · {formatCurrencyBRL(m.priceCents)})
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 items-end">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-ink">Forma de pagamento</label>
                  <select
                    value={sellMethod}
                    onChange={(e) => setSellMethod(e.target.value as typeof sellMethod)}
                    className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm"
                  >
                    <option value="PIX">Pix</option>
                    <option value="CREDIT_CARD">Cartão de crédito</option>
                    <option value="DEBIT_CARD">Cartão de débito</option>
                    <option value="CASH">Dinheiro</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-sm min-h-11 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paidNow}
                    onChange={(e) => setPaidNow(e.target.checked)}
                    className="h-4 w-4 accent-wine"
                  />
                  <span>Pagamento já recebido</span>
                </label>
              </div>

              <Button
                variant="primary"
                disabled={pending || !sellClientId || !sellPackageId}
                onClick={handleSell}
              >
                {pending ? "Registrando..." : "Confirmar venda do pacote"}
              </Button>
            </>
          )}
        </Card>

        {/* Criar modelo de pacote (ADMIN) */}
        {role === "ADMIN" && (
          <Card variant="cream" className="flex flex-col gap-4">
            <h2 className="font-display text-2xl font-semibold text-wine">
              Novo modelo de pacote
            </h2>
            <Input
              label="Nome do pacote"
              placeholder="Ex.: Pacote 4 sessões Bronze Natural"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="grid gap-3 grid-cols-3">
              <Input
                label="Sessões"
                type="number"
                min={2}
                value={sessions}
                onChange={(e) => setSessions(Number(e.target.value))}
              />
              <Input
                label="Validade (dias)"
                type="number"
                min={7}
                value={validityDays}
                onChange={(e) => setValidityDays(Number(e.target.value))}
              />
              <Input
                label="Preço (R$)"
                value={priceReais}
                onChange={(e) => setPriceReais(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">
                Serviços cobertos (deixe vazio para valer em todos)
              </span>
              <div className="flex flex-wrap gap-2">
                {services.map((s) => {
                  const checked = selectedServiceIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSvc(s.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                        checked
                          ? "border-wine bg-wine text-text-on-dark"
                          : "border-sand bg-surface-light text-ink"
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <Input
              label="Descrição (opcional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <Button
              variant="secondary"
              disabled={pending || name.trim().length < 2}
              onClick={handleCreateModel}
            >
              Criar modelo de pacote
            </Button>
          </Card>
        )}
      </div>

      {/* Modelos cadastrados */}
      {models.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-semibold text-wine">
            Modelos disponíveis
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {models.map((m) => (
              <Card key={m.id} variant="cream" className="flex flex-col justify-between gap-3">
                <div>
                  <span className="font-display text-2xl font-semibold text-wine block">
                    {m.name}
                  </span>
                  <p className="text-xs text-muted mt-0.5">
                    {m.sessions} sessões · validade de {m.validityDays} dias
                  </p>
                  {m.coveredServices.length > 0 && (
                    <p className="text-xs text-rust mt-1">
                      Válido para: {m.coveredServices.join(", ")}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between border-t border-sand pt-2.5">
                  <span className="font-bold text-ink">
                    {formatCurrencyBRL(m.priceCents)}
                  </span>
                  {role === "ADMIN" && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          await togglePackageActiveAction(m.id, !m.active);
                          router.refresh();
                        })
                      }
                      className="text-xs font-semibold text-wine underline cursor-pointer"
                    >
                      {m.active ? "Desativar" : "Reativar"}
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Pacotes vendidos às clientes */}
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-semibold text-wine">
          Pacotes das clientes ({clientPackages.length})
        </h2>
        {clientPackages.length === 0 ? (
          <Card variant="cream">
            <p className="text-sm text-muted">Nenhum pacote vendido ainda.</p>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-sand bg-cream">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-sand text-xs text-muted">
                  <th className="py-3 px-4 font-semibold">Cliente</th>
                  <th className="py-3 px-3 font-semibold">Pacote</th>
                  <th className="py-3 px-3 font-semibold">Saldo</th>
                  <th className="py-3 px-3 font-semibold">Validade</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/70">
                {clientPackages.map((cp) => (
                  <tr key={cp.id}>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-wine block">{cp.clientName}</span>
                      <span className="text-xs text-muted">
                        {formatStoredPhone(cp.clientPhone)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-ink">{cp.packageName}</td>
                    <td className="py-3 px-3 font-bold text-wine">
                      {cp.sessionsRemaining} / {cp.sessionsTotal}
                    </td>
                    <td className="py-3 px-3 text-muted">{cp.expiresAtBr}</td>
                    <td className="py-3 px-3 text-xs font-semibold">
                      {STATUS_LABELS[cp.status] ?? cp.status}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      {formatCurrencyBRL(cp.pricePaidCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
