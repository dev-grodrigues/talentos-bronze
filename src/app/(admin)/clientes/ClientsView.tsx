"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, StatusBadge } from "@/components/ui";
import { formatCurrencyBRL } from "@/lib/formatters";
import { formatStoredPhone, maskBrPhone } from "@/lib/phone";
import { addClientNoteAction, createClientAction } from "./actions";
import type { AppointmentStatusValue } from "@/types/domain";

export interface ClientDTO {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  instagram: string | null;
  hasCurrentConsent: boolean;
  latestAnamnesis: {
    filledAtBr: string;
    skinPhototype: string | null;
    hasAllergies: boolean;
    allergies: string | null;
    usesMedication: boolean;
    medications: string | null;
    photosensitiveMeds: boolean;
    isPregnant: boolean;
    hasSkinCondition: boolean;
    skinConditions: string | null;
    historyOfSkinCancer: boolean;
    recentProcedures: string | null;
  } | null;
  packages: Array<{
    id: string;
    name: string;
    sessionsRemaining: number;
    sessionsTotal: number;
    expiresAtBr: string;
    status: string;
  }>;
  totalAppointments: number;
  completedCount: number;
  recentAppointments: Array<{
    id: string;
    publicCode: string;
    dateBr: string;
    status: AppointmentStatusValue;
    servicesLabel: string;
    totalCents: number;
  }>;
  notes: Array<{
    id: string;
    body: string;
    authorName: string;
    dateBr: string;
  }>;
}

export function ClientsView({ clients }: { clients: ClientDTO[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(clients[0]?.id ?? null);
  const [noteBody, setNoteBody] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newInstagram, setNewInstagram] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (digits.length > 0 && c.phone.includes(digits)) ||
        (c.instagram?.toLowerCase().includes(q) ?? false)
    );
  }, [clients, query]);

  const selected = useMemo(
    () => clients.find((c) => c.id === selectedId) ?? filtered[0] ?? null,
    [clients, filtered, selectedId]
  );

  const handleCreateClient = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createClientAction({
        name: newName,
        phone: newPhone,
        email: newEmail,
        instagram: newInstagram,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setNewOpen(false);
      setNewName("");
      setNewPhone("");
      setNewEmail("");
      setNewInstagram("");
      setFeedback("Cliente cadastrada com sucesso.");
      router.refresh();
    });
  };

  const handleAddNote = () => {
    if (!selected || !noteBody.trim()) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await addClientNoteAction(selected.id, noteBody);
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setNoteBody("");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-wine">
            Clientes
          </h1>
          <p className="text-sm text-muted">
            {clients.length} {clients.length === 1 ? "cliente cadastrada" : "clientes cadastradas"} · histórico e observações internas.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setNewOpen(true)}>
          Nova cliente
        </Button>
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

      <div className="grid gap-6 lg:grid-cols-[340px_1fr] items-start">
        {/* Lista e busca */}
        <div className="flex flex-col gap-3">
          <Input
            label="Buscar por nome ou WhatsApp"
            placeholder="Digite o nome ou telefone..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <div className="divide-y divide-sand rounded-[var(--radius-md)] border border-sand bg-surface-light overflow-hidden">
            {filtered.length === 0 ? (
              <p className="p-4 text-sm text-muted">Nenhuma cliente encontrada.</p>
            ) : (
              filtered.map((c) => {
                const active = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      active ? "bg-cream" : "hover:bg-cream/55"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-wine truncate">
                        {c.name}
                      </span>
                      <span className="text-xs text-muted shrink-0">
                        {c.completedCount} {c.completedCount === 1 ? "sessão" : "sessões"}
                      </span>
                    </div>
                    <span className="text-xs text-muted block mt-0.5">
                      {formatStoredPhone(c.phone)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detalhes da cliente */}
        {selected ? (
          <Card variant="cream" className="flex flex-col gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sand pb-4">
              <div>
                <h2 className="font-display text-3xl font-semibold text-wine">
                  {selected.name}
                </h2>
                <p className="text-sm text-muted mt-0.5">
                  {formatStoredPhone(selected.phone)}
                  {selected.email ? ` · ${selected.email}` : ""}
                  {selected.instagram ? ` · ${selected.instagram}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    selected.hasCurrentConsent
                      ? "bg-status-confirmed/15 text-status-confirmed"
                      : "bg-gold/30 text-text-on-gold"
                  }`}
                >
                  {selected.hasCurrentConsent ? "Termo assinado" : "Termo pendente"}
                </span>
                <a
                  href={`https://wa.me/${selected.phone.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-wine underline underline-offset-4"
                >
                  WhatsApp
                </a>
              </div>
            </div>

            {/* Ficha de Anamnese (RF11) e Pacotes (RF14) */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-[var(--radius-sm)] border border-sand bg-surface-light p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-semibold text-wine">
                    Ficha de Anamnese
                  </h3>
                  {selected.latestAnamnesis && (
                    <span className="text-[11px] text-muted">
                      {selected.latestAnamnesis.filledAtBr}
                    </span>
                  )}
                </div>

                {!selected.latestAnamnesis ? (
                  <p className="text-xs text-muted">
                    Ainda não preenchida. Será solicitada automaticamente no próximo agendamento.
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5 text-xs text-ink">
                    {(selected.latestAnamnesis.isPregnant ||
                      selected.latestAnamnesis.photosensitiveMeds ||
                      selected.latestAnamnesis.historyOfSkinCancer) && (
                      <div className="rounded border border-wine/40 bg-wine/10 px-2.5 py-1.5 font-semibold text-wine">
                        Alerta de saúde:{" "}
                        {[
                          selected.latestAnamnesis.isPregnant && "Gestante/amamentando",
                          selected.latestAnamnesis.photosensitiveMeds && "Fotossensibilizantes",
                          selected.latestAnamnesis.historyOfSkinCancer && "Histórico câncer de pele",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                    <p>
                      <strong>Tipo de pele:</strong>{" "}
                      {selected.latestAnamnesis.skinPhototype?.replace("TYPE_", "Fototipo ") ??
                        "Não informado"}
                    </p>
                    <p>
                      <strong>Alergias:</strong>{" "}
                      {selected.latestAnamnesis.hasAllergies
                        ? selected.latestAnamnesis.allergies || "Sim"
                        : "Nenhuma"}
                    </p>
                    <p>
                      <strong>Medicamentos:</strong>{" "}
                      {selected.latestAnamnesis.usesMedication
                        ? selected.latestAnamnesis.medications || "Sim"
                        : "Nenhum"}
                    </p>
                    {selected.latestAnamnesis.hasSkinCondition && (
                      <p>
                        <strong>Condição de pele:</strong>{" "}
                        {selected.latestAnamnesis.skinConditions || "Sim"}
                      </p>
                    )}
                    {selected.latestAnamnesis.recentProcedures && (
                      <p>
                        <strong>Procedimentos recentes:</strong>{" "}
                        {selected.latestAnamnesis.recentProcedures}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-[var(--radius-sm)] border border-sand bg-surface-light p-4 flex flex-col gap-2">
                <h3 className="font-display text-xl font-semibold text-wine">
                  Pacotes ({selected.packages.length})
                </h3>
                {selected.packages.length === 0 ? (
                  <p className="text-xs text-muted">Nenhum pacote adquirido.</p>
                ) : (
                  <ul className="flex flex-col gap-2 text-xs">
                    {selected.packages.map((pkg) => (
                      <li
                        key={pkg.id}
                        className="rounded border border-sand bg-cream/70 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-semibold text-wine block">{pkg.name}</span>
                          <span className="text-muted">Validade: {pkg.expiresAtBr}</span>
                        </div>
                        <span className="font-bold text-ink">
                          {pkg.sessionsRemaining}/{pkg.sessionsTotal}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Histórico de agendamentos */}
            <div className="flex flex-col gap-2.5">
              <h3 className="font-display text-xl font-semibold text-wine">
                Histórico recente ({selected.totalAppointments})
              </h3>
              {selected.recentAppointments.length === 0 ? (
                <p className="text-sm text-muted">Nenhum atendimento registrado ainda.</p>
              ) : (
                <div className="divide-y divide-sand rounded-[var(--radius-sm)] border border-sand bg-surface-light">
                  {selected.recentAppointments.map((apt) => (
                    <div
                      key={apt.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-ink">{apt.servicesLabel}</span>
                        <span className="text-xs text-muted block">
                          {apt.dateBr} · {apt.publicCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={apt.status} />
                        <span className="font-semibold text-wine tabular-nums">
                          {formatCurrencyBRL(apt.totalCents)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Observações internas (RF12) */}
            <div className="flex flex-col gap-3 border-t border-sand pt-4">
              <h3 className="font-display text-xl font-semibold text-wine">
                Observações internas
              </h3>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Anotação visível apenas para a equipe..."
                  className="min-h-11 flex-1 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3.5 text-sm text-ink"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending || noteBody.trim().length < 2}
                  onClick={handleAddNote}
                >
                  Salvar nota
                </Button>
              </div>
              {selected.notes.length === 0 ? (
                <p className="text-xs text-muted">Nenhuma observação registrada.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {selected.notes.map((n) => (
                    <li
                      key={n.id}
                      className="rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3.5 py-2.5 text-sm"
                    >
                      <p className="text-ink">{n.body}</p>
                      <span className="text-xs text-muted">
                        {n.authorName} · {n.dateBr}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        ) : (
          <Card variant="cream">
            <p className="text-sm text-muted">
              Selecione uma cliente ao lado ou cadastre a primeira.
            </p>
          </Card>
        )}
      </div>

      {/* Modal: Nova cliente */}
      {newOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
          <div className="w-full max-w-md rounded-[var(--radius-lg)] border border-sand bg-surface-light p-6 shadow-xl flex flex-col gap-4">
            <h2 className="font-display text-3xl font-semibold text-wine">
              Cadastrar cliente
            </h2>
            <Input
              label="Nome completo"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex.: Mariana Souza"
            />
            <Input
              label="WhatsApp"
              value={newPhone}
              onChange={(e) => setNewPhone(maskBrPhone(e.target.value))}
              placeholder="(71) 99999-9999"
            />
            <Input
              label="E-mail (opcional)"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
            <Input
              label="Instagram (opcional)"
              value={newInstagram}
              onChange={(e) => setNewInstagram(e.target.value)}
              placeholder="@usuario"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setNewOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                disabled={pending || newName.trim().length < 2}
                onClick={handleCreateClient}
              >
                {pending ? "Salvando..." : "Salvar cliente"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
