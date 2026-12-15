"use client";

import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";
import { cn, formatCurrencyBRL } from "@/lib/formatters";
import { describeIsoDate, minutesToHHMM } from "@/lib/time";
import {
  checkClientReviewAction,
  createPublicBookingAction,
  getAvailabilityAction,
} from "./actions";
import { StepService } from "./StepService";
import { StepSchedule } from "./StepSchedule";
import { StepClient, type ClientFormValues } from "./StepClient";
import { StepConfirmation } from "./StepConfirmation";
import type {
  AvailabilityResult,
  BookingField,
  BookingPageData,
  ReviewData,
  SlotChoice,
} from "@/lib/booking/types";

type StepNumber = 1 | 2 | 3 | 4;

const STEPS: Array<{ num: StepNumber; label: string }> = [
  { num: 1, label: "Serviço" },
  { num: 2, label: "Data e horário" },
  { num: 3, label: "Seus dados" },
  { num: 4, label: "Confirmação" },
];

export function BookingFlow({ data }: { data: BookingPageData }) {
  const firstOpenDay = useMemo(
    () => data.days.find((d) => d.isOpen)?.date ?? data.days[0]?.date ?? "",
    [data.days]
  );

  const [step, setStep] = useState<StepNumber>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(firstOpenDay);
  const [availability, setAvailability] = useState<AvailabilityResult | null>(null);
  const [loadingAvail, setLoadingAvail] = useState(false);
  const [slotChoice, setSlotChoice] = useState<SlotChoice | null>(null);

  const [form, setForm] = useState<ClientFormValues>({
    name: "",
    phone: "",
    email: "",
    notes: "",
    acceptedConsent: false,
    acceptedPrivacy: false,
    clientPackageId: "",
    anamnesis: {
      hasAllergies: false,
      usesMedication: false,
      photosensitiveMeds: false,
      isPregnant: false,
      hasSkinCondition: false,
      historyOfSkinCancer: false,
    },
  });
  const [review, setReview] = useState<ReviewData | null>(null);
  const [checkingPhone, setCheckingPhone] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<BookingField | undefined>(undefined);
  const [isSubmitting, startSubmit] = useTransition();

  const [confirmed, setConfirmed] = useState<{
    code: string;
    date: string;
    timeLabel: string;
    serviceLabel: string;
    totalCents: number;
    firstName: string;
  } | null>(null);

  const availReqId = useRef(0);

  const selectedServices = useMemo(
    () => data.services.filter((s) => selectedIds.includes(s.id)),
    [data.services, selectedIds]
  );

  const subtotalCents = useMemo(
    () => selectedServices.reduce((sum, s) => sum + s.priceCents, 0),
    [selectedServices]
  );

  const usingPackage = Boolean(form.clientPackageId);
  const addonOnlyCents = useMemo(
    () =>
      selectedServices
        .filter((s) => s.isAddon)
        .reduce((sum, s) => sum + s.priceCents, 0),
    [selectedServices]
  );
  const discountCents = usingPackage
    ? Math.max(0, subtotalCents - addonOnlyCents)
    : (review?.quote.discountCents ?? 0);
  const totalCents = Math.max(0, subtotalCents - discountCents);

  const loadAvailability = useCallback(async (ids: string[], isoDate: string) => {
    if (ids.length === 0 || !isoDate) return;
    const reqId = ++availReqId.current;
    setLoadingAvail(true);
    try {
      const res = await getAvailabilityAction(ids, isoDate);
      if (availReqId.current === reqId) {
        setAvailability(res);
      }
    } finally {
      if (availReqId.current === reqId) {
        setLoadingAvail(false);
      }
    }
  }, []);

  // Seleção de serviço principal (troca o principal, mantém adicionais já marcados)
  const handleSelectMain = (serviceId: string) => {
    setErrorMessage(null);
    setErrorField(undefined);
    setSlotChoice(null);
    setReview(null);

    const addons = data.services
      .filter((s) => (s.isAddon || s.type === "ADDON") && selectedIds.includes(s.id))
      .map((s) => s.id);
    setSelectedIds([serviceId, ...addons]);
  };

  // Toggle de adicional (Banho de lua)
  const handleToggleAddon = (addonId: string) => {
    setErrorMessage(null);
    setErrorField(undefined);
    setSlotChoice(null);
    setReview(null);

    setSelectedIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handleSelectDate = (isoDate: string) => {
    setSelectedDate(isoDate);
    setSlotChoice(null);
    setErrorMessage(null);
    loadAvailability(selectedIds, isoDate);
  };

  const handlePhoneComplete = async (phone: string) => {
    if (selectedIds.length === 0) return;
    setCheckingPhone(true);
    try {
      const res = await checkClientReviewAction(selectedIds, phone);
      setReview(res);
    } finally {
      setCheckingPhone(false);
    }
  };

  const selectedSlotLabel = useMemo(() => {
    if (!slotChoice) return null;
    const dayStr = describeIsoDate(slotChoice.date).br;
    if (typeof slotChoice.startMinutes === "number") {
      const hhmm = minutesToHHMM(slotChoice.startMinutes);
      if (slotChoice.sunShiftId) return `${dayStr} · manhã (máquina ${hhmm})`;
      return `${dayStr} às ${hhmm}`;
    }
    if (slotChoice.sunShiftId) {
      const shift = availability?.shifts.find((s) => s.id === slotChoice.sunShiftId);
      const label = shift ? shift.name.toLowerCase() : "manhã";
      return `${dayStr} · turno da ${label}`;
    }
    return dayStr;
  }, [slotChoice, availability]);

  const canAdvance =
    (step === 1 && selectedIds.length > 0) ||
    (step === 2 && Boolean(slotChoice)) ||
    (step === 3 &&
      form.name.trim().length >= 2 &&
      form.phone.replace(/\D/g, "").length >= 10 &&
      form.acceptedPrivacy &&
      (!((review ? review.needsConsent : Boolean(data.consentTerm))) || form.acceptedConsent));

  const primaryCtaLabel =
    step === 1
      ? "Escolher data e horário"
      : step === 2
        ? "Informar seus dados"
        : isSubmitting
          ? "Confirmando reserva..."
          : "Confirmar agendamento";

  const handlePrimaryAction = () => {
    setErrorMessage(null);
    setErrorField(undefined);

    if (step === 1) {
      if (selectedIds.length === 0) return;
      setStep(2);
      loadAvailability(selectedIds, selectedDate);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (step === 2) {
      if (!slotChoice) return;
      setStep(3);
      if (form.phone.replace(/\D/g, "").length >= 10) {
        handlePhoneComplete(form.phone);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (step === 3 && slotChoice) {
      startSubmit(async () => {
        const shouldSendAnamnesis = review ? review.needsAnamnesis : true;
        const result = await createPublicBookingAction({
          serviceIds: selectedIds,
          date: slotChoice.date,
          sunShiftId: slotChoice.sunShiftId,
          startMinutes: slotChoice.startMinutes,
          name: form.name,
          phone: form.phone,
          email: form.email,
          notes: form.notes,
          acceptedConsent: form.acceptedConsent,
          acceptedPrivacy: form.acceptedPrivacy,
          anamnesis: shouldSendAnamnesis ? form.anamnesis : undefined,
          clientPackageId: form.clientPackageId || undefined,
        });

        if (!result.ok) {
          setErrorMessage(result.error);
          setErrorField(result.field);
          if (result.field === "slot") {
            // Volta à escolha de horário já atualizada se a vaga esgotou
            setStep(2);
            setSlotChoice(null);
            loadAvailability(selectedIds, selectedDate);
          }
          return;
        }

        setConfirmed({
          code: result.code,
          date: result.date,
          timeLabel: result.timeLabel,
          serviceLabel: result.serviceLabel,
          totalCents: result.totalCents,
          firstName: result.firstName,
        });
        setStep(4);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  };

  const handleStartNew = () => {
    setConfirmed(null);
    setSelectedIds([]);
    setSlotChoice(null);
    setReview(null);
    setErrorMessage(null);
    setErrorField(undefined);
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface-light">
      {/* Cabeçalho solar terracota — mesmo universo da landing page */}
      <header className="bg-terra text-text-on-dark">
        <div className="mx-auto max-w-5xl px-5 pt-6 pb-7 flex flex-col gap-6">
          <div className="flex items-center justify-between gap-4">
            <Link href="/" className="group flex flex-col">
              <span className="eyebrow text-gold">Talentos Bronze</span>
              <span className="font-display text-2xl sm:text-3xl font-semibold text-text-on-dark leading-tight">
                Agendamento online
              </span>
            </Link>
            <div className="flex items-center gap-4">
              <Link
                href="/agendar/minha-reserva"
                className="text-xs sm:text-sm font-medium text-gold underline underline-offset-4 hover:opacity-90"
              >
                Minha reserva
              </Link>
              <span className="hidden md:inline text-sm text-text-on-dark/80 font-display italic">
                Seu brilho. Seu bronze. Sua beleza.
              </span>
            </div>
          </div>

          {/* Sequência real de 4 passos */}
          <nav aria-label="Etapas do agendamento">
            <ol className="grid grid-cols-4 gap-2 sm:gap-4">
              {STEPS.map((item) => {
                const isCurrent = step === item.num;
                const isDone = step > item.num;
                const clickable = isDone && step < 4;

                return (
                  <li key={item.num} className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={!clickable}
                      onClick={() => clickable && setStep(item.num)}
                      className={cn(
                        "flex flex-col gap-1.5 text-left transition-opacity",
                        clickable ? "cursor-pointer hover:opacity-100" : "cursor-default",
                        !isCurrent && !isDone && "opacity-55"
                      )}
                    >
                      <span
                        className={cn(
                          "h-1 w-full rounded-full transition-colors",
                          isCurrent || isDone ? "bg-gold" : "bg-text-on-dark/25"
                        )}
                      />
                      <span className="flex items-center gap-1.5 text-xs sm:text-sm font-medium">
                        <span
                          className={cn(
                            "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                            isCurrent
                              ? "bg-gold text-text-on-gold"
                              : isDone
                                ? "bg-text-on-dark/20 text-gold"
                                : "border border-text-on-dark/40 text-text-on-dark/80"
                          )}
                        >
                          {isDone ? "✓" : item.num}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="flex-1 mx-auto w-full max-w-5xl px-5 pt-8 pb-32 lg:pb-16">
        {step === 4 && confirmed ? (
          <StepConfirmation
            booking={confirmed}
            policies={data.policies}
            onStartNew={handleStartNew}
          />
        ) : (
          <div className="grid gap-10 lg:grid-cols-[1fr_320px] items-start">
            <div className="min-w-0">
              {step === 2 && errorMessage && errorField === "slot" && (
                <div
                  role="alert"
                  className="mb-5 rounded-[var(--radius-md)] border border-wine/40 bg-wine/10 px-4 py-3 text-sm text-wine font-medium"
                >
                  {errorMessage}
                </div>
              )}

              {step === 1 && (
                <StepService
                  services={data.services}
                  selectedIds={selectedIds}
                  policies={data.policies}
                  onSelectMain={handleSelectMain}
                  onToggleAddon={handleToggleAddon}
                />
              )}

              {step === 2 && (
                <StepSchedule
                  primaryServiceId={selectedIds[0] ?? ""}
                  days={data.days}
                  selectedDate={selectedDate}
                  availability={availability}
                  loading={loadingAvail}
                  choice={slotChoice}
                  onSelectDate={handleSelectDate}
                  onSelectChoice={(c) => {
                    setSlotChoice(c);
                    setErrorMessage(null);
                  }}
                  onBackToServices={() => setStep(1)}
                />
              )}

              {step === 3 && (
                <StepClient
                  values={form}
                  onChange={(patch) => {
                    setForm((prev) => ({ ...prev, ...patch }));
                    setErrorMessage(null);
                    setErrorField(undefined);
                  }}
                  onPhoneComplete={handlePhoneComplete}
                  review={review}
                  checkingPhone={checkingPhone}
                  consentTerm={data.consentTerm}
                  policies={data.policies}
                  errorMessage={errorMessage}
                  errorField={errorField}
                />
              )}

              {/* Voltar discreto no desktop */}
              {step > 1 && (
                <div className="mt-8 hidden lg:block">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep((s) => (s - 1) as StepNumber)}
                  >
                    Voltar para etapa anterior
                  </Button>
                </div>
              )}
            </div>

            {/* Resumo lateral fixo no desktop */}
            <aside className="hidden lg:flex flex-col gap-5 sticky top-6 rounded-[var(--radius-lg)] border border-sand bg-cream p-6">
              <h3 className="font-display text-2xl font-semibold text-wine border-b border-sand pb-3">
                Sua reserva
              </h3>

              {selectedServices.length === 0 ? (
                <p className="text-sm text-muted leading-relaxed">
                  Selecione um serviço ao lado para ver o resumo e escolher seu horário.
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  <ul className="flex flex-col gap-2 text-sm">
                    {selectedServices.map((s) => (
                      <li key={s.id} className="flex justify-between gap-3">
                        <span className="text-ink font-medium">{s.name}</span>
                        <span className="text-ink tabular-nums shrink-0">
                          {formatCurrencyBRL(s.priceCents)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {selectedSlotLabel && (
                    <div className="border-t border-sand pt-3 text-sm">
                      <span className="block text-xs text-muted">Data e horário</span>
                      <span className="font-semibold text-wine">{selectedSlotLabel}</span>
                    </div>
                  )}

                  {discountCents > 0 && (
                    <div className="flex justify-between text-sm text-status-confirmed font-medium border-t border-sand pt-3">
                      <span>{usingPackage ? "Sessão de pacote" : "Desconto 2ª sessão"}</span>
                      <span className="tabular-nums">− {formatCurrencyBRL(discountCents)}</span>
                    </div>
                  )}

                  <div className="flex items-baseline justify-between border-t border-sand pt-3">
                    <span className="text-sm font-medium text-muted">Total</span>
                    <span className="font-display text-3xl font-bold text-wine tabular-nums">
                      {formatCurrencyBRL(totalCents)}
                    </span>
                  </div>
                </div>
              )}

              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={!canAdvance || isSubmitting}
                onClick={handlePrimaryAction}
              >
                {primaryCtaLabel}
              </Button>
            </aside>
          </div>
        )}
      </main>

      {/* Barra inferior fixa no mobile (prioridade celular) */}
      {step < 4 && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-20 border-t border-sand bg-cream/95 backdrop-blur-sm px-4 py-3 shadow-[0_-6px_20px_-10px_rgba(36,20,15,0.18)]">
          <div className="mx-auto max-w-xl flex items-center gap-3">
            {step > 1 && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => setStep((s) => (s - 1) as StepNumber)}
                aria-label="Voltar"
                className="px-4 shrink-0"
              >
                Voltar
              </Button>
            )}

            <div className="flex-1 min-w-0">
              {selectedServices.length > 0 ? (
                <div className="flex flex-col">
                  <span className="text-xs text-muted truncate">
                    {selectedSlotLabel ?? selectedServices.map((s) => s.name).join(" + ")}
                  </span>
                  <span className="font-display text-2xl font-bold text-wine leading-tight tabular-nums">
                    {formatCurrencyBRL(totalCents)}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-muted">Escolha um serviço</span>
              )}
            </div>

            <Button
              variant="primary"
              size="md"
              disabled={!canAdvance || isSubmitting}
              onClick={handlePrimaryAction}
              className="shrink-0"
            >
              {step === 1
                ? "Continuar"
                : step === 2
                  ? "Continuar"
                  : isSubmitting
                    ? "Salvando..."
                    : "Confirmar"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
