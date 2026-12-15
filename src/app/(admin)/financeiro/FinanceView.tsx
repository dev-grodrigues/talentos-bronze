"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input } from "@/components/ui";
import { formatCurrencyBRL } from "@/lib/formatters";
import {
  createExpenseAction,
  markPaymentPaidAction,
  recordPaymentAction,
} from "./actions";
import type { StaffRoleValue } from "@/types/domain";

export interface OpenReceivableDTO {
  appointmentId: string;
  publicCode: string;
  dateBr: string;
  clientName: string;
  servicesLabel: string;
  totalCents: number;
  paidCents: number;
  remainingCents: number;
}

export interface PaymentRowDTO {
  id: string;
  clientName: string;
  reference: string;
  amountCents: number;
  method: string;
  kind: string;
  status: string;
  dateBr: string;
}

export interface ExpenseRowDTO {
  id: string;
  description: string;
  category: string;
  amountCents: number;
  dateBr: string;
}

interface FinanceViewProps {
  role: StaffRoleValue;
  summary: {
    totalPaidCents: number;
    totalPendingCents: number;
    totalExpensesCents: number;
    netCashflowCents: number;
    byMethod: Array<{ method: string; label: string; cents: number }>;
  };
  openReceivables: OpenReceivableDTO[];
  payments: PaymentRowDTO[];
  expenses: ExpenseRowDTO[];
}

const METHOD_LABELS: Record<string, string> = {
  PIX: "Pix",
  CREDIT_CARD: "Cartão crédito",
  DEBIT_CARD: "Cartão débito",
  CASH: "Dinheiro",
  PACKAGE: "Pacote",
};

const KIND_LABELS: Record<string, string> = {
  DEPOSIT: "Sinal",
  FULL: "Total",
  BALANCE: "Restante",
  PACKAGE_PURCHASE: "Pacote",
};

const PAY_STATUS_LABELS: Record<string, string> = {
  PAID: "Pago",
  PENDING: "Pendente",
  REFUNDED: "Estornado",
  FORFEITED: "Sinal retido",
};

function reaisToCents(raw: string): number {
  const n = Number.parseFloat(raw.replace(/[^\d.,]/g, "").replace(",", "."));
  return Number.isNaN(n) ? 0 : Math.round(n * 100);
}

export function FinanceView({
  role,
  summary,
  openReceivables,
  payments,
  expenses,
}: FinanceViewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal de pagamento rápido
  const [payTarget, setPayTarget] = useState<OpenReceivableDTO | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"PIX" | "CREDIT_CARD" | "DEBIT_CARD" | "CASH">("PIX");
  const [payKind, setPayKind] = useState<"FULL" | "DEPOSIT" | "BALANCE">("FULL");
  const [payNotes, setPayNotes] = useState("");

  // Nova despesa
  const [expDesc, setExpDesc] = useState("");
  const [expCat, setExpCat] = useState("Insumos");
  const [expVal, setExpVal] = useState("");

  const openPayModal = (item: OpenReceivableDTO) => {
    setPayTarget(item);
    setPayAmount((item.remainingCents / 100).toFixed(2).replace(".", ","));
    setPayKind(item.paidCents > 0 ? "BALANCE" : "FULL");
    setPayNotes("");
  };

  const handleRecordPayment = () => {
    if (!payTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await recordPaymentAction({
        appointmentId: payTarget.appointmentId,
        amountCents: reaisToCents(payAmount),
        method: payMethod,
        kind: payKind,
        status: "PAID",
        notes: payNotes || undefined,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setPayTarget(null);
      setFeedback("Pagamento registrado com sucesso.");
      router.refresh();
    });
  };

  const handleMarkPaid = (id: string) => {
    startTransition(async () => {
      const res = await markPaymentPaidAction(id);
      if (!res.ok) setFeedback(res.error);
      else router.refresh();
    });
  };

  const handleAddExpense = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createExpenseAction({
        description: expDesc,
        category: expCat,
        amountCents: reaisToCents(expVal),
        method: "PIX",
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setExpDesc("");
      setExpVal("");
      setFeedback("Despesa lançada no fluxo de caixa.");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-wine">
          Financeiro e caixa
        </h1>
        <p className="text-sm text-muted">
          Registro de pagamentos por Pix, cartão ou dinheiro, controle de sinais, pendências e despesas.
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

      {/* KPIs do caixa */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card variant="cream">
          <span className="text-xs text-muted block">Entradas recebidas</span>
          <span className="font-display text-3xl font-bold text-status-confirmed tabular-nums">
            {formatCurrencyBRL(summary.totalPaidCents)}
          </span>
        </Card>
        <Card variant="cream">
          <span className="text-xs text-muted block">Pendências / a receber</span>
          <span className="font-display text-3xl font-bold text-wine tabular-nums">
            {formatCurrencyBRL(summary.totalPendingCents)}
          </span>
        </Card>
        <Card variant="cream">
          <span className="text-xs text-muted block">Despesas</span>
          <span className="font-display text-3xl font-bold text-rust tabular-nums">
            {formatCurrencyBRL(summary.totalExpensesCents)}
          </span>
        </Card>
        <Card variant="cream">
          <span className="text-xs text-muted block">Saldo líquido</span>
          <span className="font-display text-3xl font-bold text-wine tabular-nums">
            {formatCurrencyBRL(summary.netCashflowCents)}
          </span>
        </Card>
      </div>

      {/* Distribuição por forma de pagamento */}
      <div className="flex flex-wrap gap-3">
        {summary.byMethod.map((m) => (
          <div
            key={m.method}
            className="rounded-full border border-sand bg-cream px-4 py-1.5 text-xs font-semibold text-ink"
          >
            {m.label}: <span className="text-wine">{formatCurrencyBRL(m.cents)}</span>
          </div>
        ))}
      </div>

      {/* Pendências de agendamentos (RF17) */}
      <Card variant="cream" className="flex flex-col gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-wine">
            Agendamentos com saldo em aberto ({openReceivables.length})
          </h2>
          <p className="text-xs text-muted">
            Registre o sinal ou o pagamento integral diretamente daqui.
          </p>
        </div>

        {openReceivables.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma pendência em aberto.</p>
        ) : (
          <div className="divide-y divide-sand rounded-[var(--radius-sm)] border border-sand bg-surface-light">
            {openReceivables.map((item) => (
              <div
                key={item.appointmentId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-wine">
                    {item.clientName} ({item.publicCode})
                  </span>
                  <span className="block text-xs text-muted">
                    {item.servicesLabel} · {item.dateBr}
                    {item.paidCents > 0
                      ? ` · já pago: ${formatCurrencyBRL(item.paidCents)}`
                      : ""}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-wine tabular-nums">
                    Falta {formatCurrencyBRL(item.remainingCents)}
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openPayModal(item)}
                  >
                    Registrar pagamento
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Últimos pagamentos e despesas */}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] items-start">
        <Card variant="cream" className="flex flex-col gap-3">
          <h2 className="font-display text-2xl font-semibold text-wine">
            Pagamentos registrados
          </h2>
          {payments.length === 0 ? (
            <p className="text-sm text-muted">Nenhum pagamento lançado ainda.</p>
          ) : (
            <div className="divide-y divide-sand rounded-[var(--radius-sm)] border border-sand bg-surface-light">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <span className="font-semibold text-ink">{p.clientName}</span>
                    <span className="block text-xs text-muted">
                      {p.reference} · {METHOD_LABELS[p.method] ?? p.method} ·{" "}
                      {KIND_LABELS[p.kind] ?? p.kind} · {p.dateBr}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-semibold text-muted">
                      {PAY_STATUS_LABELS[p.status] ?? p.status}
                    </span>
                    <span className="font-bold text-wine tabular-nums">
                      {formatCurrencyBRL(p.amountCents)}
                    </span>
                    {p.status === "PENDING" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={pending}
                        onClick={() => handleMarkPaid(p.id)}
                      >
                        Dar baixa
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Despesas (RF19) */}
        <Card variant="cream" className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-semibold text-wine">
            Despesas do estúdio
          </h2>

          {role === "ADMIN" && (
            <div className="flex flex-col gap-3 border-b border-sand pb-4">
              <Input
                label="Descrição"
                placeholder="Ex.: Parafina e biquínis de fita"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
              />
              <div className="grid gap-3 grid-cols-2">
                <Input
                  label="Categoria"
                  value={expCat}
                  onChange={(e) => setExpCat(e.target.value)}
                />
                <Input
                  label="Valor (R$)"
                  placeholder="120,00"
                  value={expVal}
                  onChange={(e) => setExpVal(e.target.value)}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={pending || expDesc.trim().length < 2 || !expVal}
                onClick={handleAddExpense}
              >
                Lançar despesa
              </Button>
            </div>
          )}

          {expenses.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma despesa registrada.</p>
          ) : (
            <ul className="divide-y divide-sand text-sm">
              {expenses.map((e) => (
                <li key={e.id} className="py-2 flex justify-between gap-3">
                  <div>
                    <span className="font-medium text-ink block">{e.description}</span>
                    <span className="text-xs text-muted">
                      {e.category} · {e.dateBr}
                    </span>
                  </div>
                  <span className="font-semibold text-rust tabular-nums">
                    − {formatCurrencyBRL(e.amountCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Modal: registrar pagamento */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
          <div className="w-full max-w-md rounded-[var(--radius-lg)] border border-sand bg-surface-light p-6 shadow-xl flex flex-col gap-4">
            <div>
              <h2 className="font-display text-3xl font-semibold text-wine">
                Registrar pagamento
              </h2>
              <p className="text-xs text-muted mt-0.5">
                {payTarget.clientName} ({payTarget.publicCode}) · saldo aberto:{" "}
                {formatCurrencyBRL(payTarget.remainingCents)}
              </p>
            </div>

            <Input
              label="Valor recebido (R$)"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />

            <div className="grid gap-3 grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-ink">Forma</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                  className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm"
                >
                  <option value="PIX">Pix</option>
                  <option value="CREDIT_CARD">Cartão crédito</option>
                  <option value="DEBIT_CARD">Cartão débito</option>
                  <option value="CASH">Dinheiro</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-ink">Tipo</label>
                <select
                  value={payKind}
                  onChange={(e) => setPayKind(e.target.value as typeof payKind)}
                  className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm"
                >
                  <option value="FULL">Integral</option>
                  <option value="DEPOSIT">Sinal</option>
                  <option value="BALANCE">Restante</option>
                </select>
              </div>
            </div>

            <Input
              label="Observação (opcional)"
              placeholder="Ex.: comprovante Pix enviado"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setPayTarget(null)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                disabled={pending || reaisToCents(payAmount) <= 0}
                onClick={handleRecordPayment}
              >
                {pending ? "Salvando..." : "Confirmar recebimento"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
