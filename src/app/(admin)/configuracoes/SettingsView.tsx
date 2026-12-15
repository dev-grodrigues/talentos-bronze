"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input } from "@/components/ui";
import { cn } from "@/lib/formatters";
import { minutesToHHMM } from "@/lib/time";
import {
  createStaffMemberAction,
  saveMachineAction,
  updateBusinessHoursAction,
  updateMessageTemplateAction,
  updateServiceAction,
  updateStaffMemberAction,
  updateStudioSettingsAction,
  updateSunShiftAction,
} from "./actions";

export interface SettingsPageData {
  settings: {
    whatsappNumber: string;
    instagram: string;
    machineCleaningBufferMinutes: number;
    machineSlotStepMinutes: number;
    minBookingAdvanceMinutes: number;
    maxBookingAdvanceDays: number;
    freeCancellationMinutes: number;
    minHoursBetweenSessions: number;
    returnDiscountEnabled: boolean;
    returnDiscountCents: number;
    returnDiscountDays: number;
  };
  services: Array<{
    id: string;
    name: string;
    description: string;
    type: string;
    priceCents: number;
    sunMinutes: number;
    machineMinutes: number;
    extraMinutes: number;
    isAddon: boolean;
    active: boolean;
  }>;
  machines: Array<{
    id: string;
    name: string;
    capacity: number;
    active: boolean;
  }>;
  sunShifts: Array<{
    id: string;
    name: string;
    startsAt: number;
    endsAt: number;
    capacity: number;
    weekdays: number[];
    active: boolean;
  }>;
  hours: Array<{
    weekday: number;
    isOpen: boolean;
    opensAt: number;
    closesAt: number;
    breakStart: number | null;
    breakEnd: number | null;
  }>;
  templates: Array<{
    id: string;
    key: string;
    body: string;
  }>;
  staff: Array<{
    id: string;
    name: string;
    email: string;
    role: "ADMIN" | "RECEPTION" | "PROFESSIONAL";
    commissionPercent: number;
    active: boolean;
  }>;
}

type TabKey = "services" | "resources" | "rules" | "hours" | "staff" | "messages";

const WEEKDAY_NAMES = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

const TEMPLATE_LABELS: Record<string, string> = {
  BOOKING_CONFIRMATION: "Confirmação de agendamento",
  BOOKING_REMINDER: "Lembrete antes da sessão",
  BOOKING_CANCELLED: "Aviso de cancelamento",
  BOOKING_RESCHEDULED: "Aviso de remarcação",
  RAIN_RESCHEDULE: "Remarcação por chuva",
  WAITLIST_SLOT_AVAILABLE: "Vaga aberta na lista de espera",
};

function hhmmToMinutes(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function centsToReaisString(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function reaisStringToCents(raw: string): number {
  const normalized = raw.replace(/[^\d.,]/g, "").replace(",", ".");
  const num = Number.parseFloat(normalized);
  return Number.isNaN(num) ? 0 : Math.round(num * 100);
}

export function SettingsView({ initial }: { initial: SettingsPageData }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("services");
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  // Estado local editável
  const [services, setServices] = useState(
    initial.services.map((s) => ({
      ...s,
      priceInput: centsToReaisString(s.priceCents),
    }))
  );
  const [machines, setMachines] = useState(initial.machines);
  const [newMachineName, setNewMachineName] = useState("");
  const [newMachineCap, setNewMachineCap] = useState(1);

  const [shifts, setShifts] = useState(initial.sunShifts);
  const [rules, setRules] = useState({
    ...initial.settings,
    discountReais: centsToReaisString(initial.settings.returnDiscountCents),
    minAdvanceHours: Math.round(initial.settings.minBookingAdvanceMinutes / 60),
    freeCancelHours: Math.round(initial.settings.freeCancellationMinutes / 60),
  });
  const [hours, setHours] = useState(initial.hours);
  const [templates, setTemplates] = useState(initial.templates);
  const [staff, setStaff] = useState(initial.staff);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffPassword, setNewStaffPassword] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<"PROFESSIONAL" | "RECEPTION" | "ADMIN">("PROFESSIONAL");
  const [newStaffCommission, setNewStaffCommission] = useState(20);

  const notify = (msg: string) => {
    setFeedback(msg);
  };

  const handleSaveService = (idx: number) => {
    const s = services[idx];
    startTransition(async () => {
      const res = await updateServiceAction({
        id: s.id,
        name: s.name,
        description: s.description,
        priceCents: reaisStringToCents(s.priceInput),
        sunMinutes: Number(s.sunMinutes) || 0,
        machineMinutes: Number(s.machineMinutes) || 0,
        extraMinutes: Number(s.extraMinutes) || 0,
        isAddon: s.isAddon,
        active: s.active,
      });
      notify(res.ok ? `Serviço "${s.name}" atualizado.` : res.error);
      if (res.ok) router.refresh();
    });
  };

  const handleSaveMachine = (m: SettingsPageData["machines"][number]) => {
    startTransition(async () => {
      const res = await saveMachineAction(m);
      notify(res.ok ? `${m.name} salva.` : res.error);
      if (res.ok) router.refresh();
    });
  };

  const handleAddMachine = () => {
    if (newMachineName.trim().length < 2) return;
    startTransition(async () => {
      const res = await saveMachineAction({
        name: newMachineName.trim(),
        capacity: Number(newMachineCap) || 1,
        active: true,
      });
      if (res.ok) {
        setNewMachineName("");
        setNewMachineCap(1);
        notify("Nova máquina adicionada.");
        router.refresh();
      } else {
        notify(res.error);
      }
    });
  };

  const handleSaveShift = (shift: SettingsPageData["sunShifts"][number]) => {
    startTransition(async () => {
      const res = await updateSunShiftAction(shift);
      notify(res.ok ? `Turno "${shift.name}" atualizado.` : res.error);
      if (res.ok) router.refresh();
    });
  };

  const handleSaveRules = () => {
    startTransition(async () => {
      const res = await updateStudioSettingsAction({
        whatsappNumber: rules.whatsappNumber,
        instagram: rules.instagram,
        machineCleaningBufferMinutes: Number(rules.machineCleaningBufferMinutes) || 0,
        machineSlotStepMinutes: Number(rules.machineSlotStepMinutes) || 30,
        minBookingAdvanceMinutes: (Number(rules.minAdvanceHours) || 0) * 60,
        maxBookingAdvanceDays: Number(rules.maxBookingAdvanceDays) || 60,
        freeCancellationMinutes: (Number(rules.freeCancelHours) || 0) * 60,
        minHoursBetweenSessions: Number(rules.minHoursBetweenSessions) || 0,
        returnDiscountEnabled: rules.returnDiscountEnabled,
        returnDiscountCents: reaisStringToCents(rules.discountReais),
        returnDiscountDays: Number(rules.returnDiscountDays) || 20,
      });
      notify(res.ok ? "Regras do estúdio salvas." : res.error);
      if (res.ok) router.refresh();
    });
  };

  const handleSaveHours = () => {
    startTransition(async () => {
      const res = await updateBusinessHoursAction(hours);
      notify(res.ok ? "Horários de funcionamento salvos." : res.error);
      if (res.ok) router.refresh();
    });
  };

  const handleSaveTemplate = (id: string, body: string) => {
    startTransition(async () => {
      const res = await updateMessageTemplateAction(id, body);
      notify(res.ok ? "Modelo de mensagem atualizado." : res.error);
      if (res.ok) router.refresh();
    });
  };

  const handleSaveStaff = (member: SettingsPageData["staff"][number]) => {
    startTransition(async () => {
      const res = await updateStaffMemberAction({
        id: member.id,
        role: member.role,
        commissionPercent: Number(member.commissionPercent) || 0,
        active: member.active,
      });
      notify(res.ok ? `Dados de ${member.name} atualizados.` : res.error);
      if (res.ok) router.refresh();
    });
  };

  const handleAddStaff = () => {
    startTransition(async () => {
      const res = await createStaffMemberAction({
        name: newStaffName,
        email: newStaffEmail,
        password: newStaffPassword,
        role: newStaffRole,
        commissionPercent: Number(newStaffCommission) || 0,
      });
      if (res.ok) {
        setNewStaffName("");
        setNewStaffEmail("");
        setNewStaffPassword("");
        setNewStaffCommission(20);
        notify("Membro da equipe cadastrado.");
        router.refresh();
      } else {
        notify(res.error);
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-wine">
          Configurações do estúdio
        </h1>
        <p className="text-sm text-muted">
        </p>
      </div>

      {/* Abas */}
      <div className="flex flex-wrap gap-2 border-b border-sand pb-3">
        {(
          [
            ["services", "Serviços e preços"],
            ["resources", "Máquinas e sol"],
            ["rules", "Regras e promoção"],
            ["hours", "Expediente"],
            ["staff", "Equipe e comissões"],
            ["messages", "Mensagens"],
          ] as Array<[TabKey, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setFeedback(null);
            }}
            className={cn(
              "rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
              tab === key
                ? "bg-wine text-text-on-dark"
                : "bg-cream text-wine border border-sand hover:border-rust"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-gold bg-cream px-4 py-3 text-sm text-ink flex items-center justify-between"
        >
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

      {/* ABA 1: SERVIÇOS E PREÇOS */}
      {tab === "services" && (
        <div className="flex flex-col gap-4">
          {services.map((svc, idx) => (
            <Card key={svc.id} variant="cream" className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Input
                  label="Nome do serviço"
                  value={svc.name}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                    )
                  }
                />
                <Input
                  label="Preço (R$)"
                  value={svc.priceInput}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, priceInput: e.target.value } : item
                      )
                    )
                  }
                />
                <Input
                  label="Descrição curta"
                  value={svc.description}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, description: e.target.value } : item
                      )
                    )
                  }
                />
              </div>

              <div className="grid gap-3 grid-cols-3 sm:max-w-md">
                <Input
                  label="Sol (min)"
                  type="number"
                  min={0}
                  value={svc.sunMinutes}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, sunMinutes: Number(e.target.value) } : item
                      )
                    )
                  }
                />
                <Input
                  label="Máquina (min)"
                  type="number"
                  min={0}
                  value={svc.machineMinutes}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, machineMinutes: Number(e.target.value) } : item
                      )
                    )
                  }
                />
                <Input
                  label="Extra (min)"
                  type="number"
                  min={0}
                  value={svc.extraMinutes}
                  onChange={(e) =>
                    setServices((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, extraMinutes: Number(e.target.value) } : item
                      )
                    )
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sand pt-3">
                <div className="flex items-center gap-5 text-sm">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={svc.active}
                      onChange={(e) =>
                        setServices((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, active: e.target.checked } : item
                          )
                        )
                      }
                      className="h-4 w-4 accent-wine"
                    />
                    <span>Ativo na página pública</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={svc.isAddon}
                      onChange={(e) =>
                        setServices((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, isAddon: e.target.checked } : item
                          )
                        )
                      }
                      className="h-4 w-4 accent-wine"
                    />
                    <span>É adicional</span>
                  </label>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  disabled={pending}
                  onClick={() => handleSaveService(idx)}
                >
                  Salvar serviço
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* ABA 2: MÁQUINAS E TURNO DE SOL */}
      {tab === "resources" && (
        <div className="grid gap-6 lg:grid-cols-2 items-start">
          <Card variant="cream" className="flex flex-col gap-5">
            <h2 className="font-display text-2xl font-semibold text-wine">
              Atendimento no sol (janela e vagas por horário)
            </h2>
            {shifts.map((shift, idx) => (
              <div key={shift.id} className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Nome do turno"
                    value={shift.name}
                    onChange={(e) =>
                      setShifts((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s))
                      )
                    }
                  />
                  <Input
                    label="Vagas simultâneas por horário"
                    type="number"
                    min={1}
                    value={shift.capacity}
                    onChange={(e) =>
                      setShifts((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, capacity: Number(e.target.value) } : s
                        )
                      )
                    }
                  />
                </div>
                <div className="grid gap-3 grid-cols-2">
                  <Input
                    label="Início da janela"
                    type="time"
                    value={minutesToHHMM(shift.startsAt)}
                    onChange={(e) =>
                      setShifts((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, startsAt: hhmmToMinutes(e.target.value) } : s
                        )
                      )
                    }
                  />
                  <Input
                    label="Fim da janela"
                    type="time"
                    value={minutesToHHMM(shift.endsAt)}
                    onChange={(e) =>
                      setShifts((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, endsAt: hhmmToMinutes(e.target.value) } : s
                        )
                      )
                    }
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={pending}
                    onClick={() => handleSaveShift(shift)}
                  >
                    Salvar turno de sol
                  </Button>
                </div>
              </div>
            ))}
          </Card>

          <Card variant="cream" className="flex flex-col gap-5">
            <h2 className="font-display text-2xl font-semibold text-wine">
              Máquinas / camas UV
            </h2>
            <div className="flex flex-col gap-3">
              {machines.map((m, idx) => (
                <div
                  key={m.id}
                  className="rounded-[var(--radius-sm)] border border-sand bg-surface-light p-3.5 flex flex-col gap-3"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Nome"
                      value={m.name}
                      onChange={(e) =>
                        setMachines((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                    />
                    <Input
                      label="Pessoas por vez"
                      type="number"
                      min={1}
                      value={m.capacity}
                      onChange={(e) =>
                        setMachines((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, capacity: Number(e.target.value) } : item
                          )
                        )
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={m.active}
                        onChange={(e) =>
                          setMachines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, active: e.target.checked } : item
                            )
                          )
                        }
                        className="h-4 w-4 accent-wine"
                      />
                      <span>Ativa</span>
                    </label>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={pending}
                      onClick={() => handleSaveMachine(m)}
                    >
                      Salvar
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-sand pt-4 flex flex-col gap-3">
              <span className="text-sm font-semibold text-wine">Adicionar nova máquina</span>
              <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
                <Input
                  label="Nome"
                  placeholder="Ex.: Máquina 2"
                  value={newMachineName}
                  onChange={(e) => setNewMachineName(e.target.value)}
                />
                <Input
                  label="Capacidade"
                  type="number"
                  min={1}
                  value={newMachineCap}
                  onChange={(e) => setNewMachineCap(Number(e.target.value))}
                />
              </div>
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={pending || newMachineName.trim().length < 2}
                  onClick={handleAddMachine}
                >
                  Adicionar máquina
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ABA 3: REGRAS E PROMOÇÃO */}
      {tab === "rules" && (
        <Card variant="cream" className="flex flex-col gap-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              label="Intervalo de limpeza da máquina (min)"
              type="number"
              min={0}
              value={rules.machineCleaningBufferMinutes}
              onChange={(e) =>
                setRules((r) => ({
                  ...r,
                  machineCleaningBufferMinutes: Number(e.target.value),
                }))
              }
            />
            <Input
              label="Passo de horários na máquina (min)"
              type="number"
              min={10}
              value={rules.machineSlotStepMinutes}
              onChange={(e) =>
                setRules((r) => ({ ...r, machineSlotStepMinutes: Number(e.target.value) }))
              }
            />
            <Input
              label="Antecedência mínima (horas)"
              type="number"
              min={0}
              value={rules.minAdvanceHours}
              onChange={(e) =>
                setRules((r) => ({ ...r, minAdvanceHours: Number(e.target.value) }))
              }
            />
            <Input
              label="Cancelamento gratuito até (horas antes)"
              type="number"
              min={0}
              value={rules.freeCancelHours}
              onChange={(e) =>
                setRules((r) => ({ ...r, freeCancelHours: Number(e.target.value) }))
              }
            />
            <Input
              label="Intervalo mínimo entre sessões (horas)"
              type="number"
              min={0}
              value={rules.minHoursBetweenSessions}
              onChange={(e) =>
                setRules((r) => ({ ...r, minHoursBetweenSessions: Number(e.target.value) }))
              }
            />
            <Input
              label="Abrir agenda até (dias à frente)"
              type="number"
              min={1}
              value={rules.maxBookingAdvanceDays}
              onChange={(e) =>
                setRules((r) => ({ ...r, maxBookingAdvanceDays: Number(e.target.value) }))
              }
            />
          </div>

          <div className="border-t border-sand pt-4 flex flex-col gap-4">
            <h2 className="font-display text-2xl font-semibold text-wine">
              Promoção da 2ª sessão
            </h2>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={rules.returnDiscountEnabled}
                onChange={(e) =>
                  setRules((r) => ({ ...r, returnDiscountEnabled: e.target.checked }))
                }
                className="h-4 w-4 accent-wine"
              />
              <span>Aplicar desconto automaticamente no retorno</span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2 max-w-md">
              <Input
                label="Valor do desconto (R$)"
                value={rules.discountReais}
                onChange={(e) => setRules((r) => ({ ...r, discountReais: e.target.value }))}
              />
              <Input
                label="Prazo máximo (dias)"
                type="number"
                min={1}
                value={rules.returnDiscountDays}
                onChange={(e) =>
                  setRules((r) => ({ ...r, returnDiscountDays: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <div className="border-t border-sand pt-4 grid gap-4 sm:grid-cols-2 max-w-lg">
            <Input
              label="WhatsApp do estúdio (com DDI)"
              value={rules.whatsappNumber}
              onChange={(e) => setRules((r) => ({ ...r, whatsappNumber: e.target.value }))}
            />
            <Input
              label="Instagram"
              value={rules.instagram}
              onChange={(e) => setRules((r) => ({ ...r, instagram: e.target.value }))}
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="primary" disabled={pending} onClick={handleSaveRules}>
              Salvar regras e promoção
            </Button>
          </div>
        </Card>
      )}

      {/* ABA 4: EXPEDIENTE */}
      {tab === "hours" && (
        <Card variant="cream" className="flex flex-col gap-4">
          <div className="divide-y divide-sand">
            {hours.map((day, idx) => (
              <div
                key={day.weekday}
                className="py-3 grid gap-3 sm:grid-cols-[140px_1fr_1fr] items-center"
              >
                <label className="flex items-center gap-2.5 text-sm font-semibold text-wine cursor-pointer">
                  <input
                    type="checkbox"
                    checked={day.isOpen}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((d, i) =>
                          i === idx ? { ...d, isOpen: e.target.checked } : d
                        )
                      )
                    }
                    className="h-4 w-4 accent-wine"
                  />
                  <span>{WEEKDAY_NAMES[day.weekday]}</span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted">Abre</span>
                  <input
                    type="time"
                    disabled={!day.isOpen}
                    value={minutesToHHMM(day.opensAt)}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((d, i) =>
                          i === idx ? { ...d, opensAt: hhmmToMinutes(e.target.value) } : d
                        )
                      )
                    }
                    className="min-h-10 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-2.5 text-sm disabled:opacity-45"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted">Fecha</span>
                  <input
                    type="time"
                    disabled={!day.isOpen}
                    value={minutesToHHMM(day.closesAt)}
                    onChange={(e) =>
                      setHours((prev) =>
                        prev.map((d, i) =>
                          i === idx ? { ...d, closesAt: hhmmToMinutes(e.target.value) } : d
                        )
                      )
                    }
                    className="min-h-10 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-2.5 text-sm disabled:opacity-45"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="primary" disabled={pending} onClick={handleSaveHours}>
              Salvar expediente
            </Button>
          </div>
        </Card>
      )}

      {/* ABA: EQUIPE E COMISSÕES (RF15, RF18) */}
      {tab === "staff" && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            {staff.map((m, idx) => (
              <Card key={m.id} variant="cream" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-display text-xl font-semibold text-wine">
                      {m.name}
                    </span>
                    <span className="block text-xs text-muted">{m.email}</span>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={m.active}
                      onChange={(e) =>
                        setStaff((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, active: e.target.checked } : item
                          )
                        )
                      }
                      className="h-4 w-4 accent-wine"
                    />
                    <span>Conta ativa</span>
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-[1fr_160px_auto] items-end">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-ink">Perfil</label>
                    <select
                      value={m.role}
                      onChange={(e) =>
                        setStaff((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, role: e.target.value as typeof m.role }
                              : item
                          )
                        )
                      }
                      className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
                    >
                      <option value="ADMIN">Administração</option>
                      <option value="RECEPTION">Recepção</option>
                      <option value="PROFESSIONAL">Profissional</option>
                    </select>
                  </div>

                  <Input
                    label="Comissão (%)"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={m.commissionPercent}
                    onChange={(e) =>
                      setStaff((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, commissionPercent: Number(e.target.value) }
                            : item
                        )
                      )
                    }
                  />

                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => handleSaveStaff(m)}
                  >
                    Salvar
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          <Card variant="cream" className="flex flex-col gap-4">
            <h2 className="font-display text-2xl font-semibold text-wine">
              Adicionar membro da equipe
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Nome completo"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Ex.: Juliana Costa"
              />
              <Input
                label="E-mail de acesso"
                type="email"
                value={newStaffEmail}
                onChange={(e) => setNewStaffEmail(e.target.value)}
                placeholder="juliana@talentosbronze.com.br"
              />
              <Input
                label="Senha inicial"
                type="password"
                value={newStaffPassword}
                onChange={(e) => setNewStaffPassword(e.target.value)}
                placeholder="Mínimo 10 caracteres (letras e números)"
              />
              <div className="grid gap-3 grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-ink">Perfil</label>
                  <select
                    value={newStaffRole}
                    onChange={(e) =>
                      setNewStaffRole(e.target.value as typeof newStaffRole)
                    }
                    className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
                  >
                    <option value="PROFESSIONAL">Profissional</option>
                    <option value="RECEPTION">Recepção</option>
                    <option value="ADMIN">Administração</option>
                  </select>
                </div>
                <Input
                  label="Comissão (%)"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={newStaffCommission}
                  onChange={(e) => setNewStaffCommission(Number(e.target.value))}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                disabled={
                  pending ||
                  newStaffName.trim().length < 2 ||
                  !newStaffEmail.includes("@") ||
                  newStaffPassword.length < 10
                }
                onClick={handleAddStaff}
              >
                Cadastrar membro
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* ABA 5: MODELOS DE MENSAGEM */}
      {tab === "messages" && (
        <div className="flex flex-col gap-4">
          <p className="text-xs text-muted">
            Variáveis disponíveis: <code>{"{{nome}}"}</code>, <code>{"{{servico}}"}</code>,{" "}
            <code>{"{{data}}"}</code>, <code>{"{{hora}}"}</code>, <code>{"{{codigo}}"}</code>,{" "}
            <code>{"{{link}}"}</code>.
          </p>
          {templates.map((t, idx) => (
            <Card key={t.id} variant="cream" className="flex flex-col gap-3">
              <span className="font-display text-xl font-semibold text-wine">
                {TEMPLATE_LABELS[t.key] ?? t.key}
              </span>
              <textarea
                rows={3}
                value={t.body}
                onChange={(e) =>
                  setTemplates((prev) =>
                    prev.map((item, i) =>
                      i === idx ? { ...item, body: e.target.value } : item
                    )
                  )
                }
                className="w-full rounded-[var(--radius-sm)] border border-sand bg-surface-light p-3 text-sm text-ink"
              />
              <div className="flex justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => handleSaveTemplate(t.id, t.body)}
                >
                  Salvar modelo
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
