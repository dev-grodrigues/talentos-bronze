"use client";

import { useState } from "react";
import { Input } from "@/components/ui";
import { cn, formatCurrencyBRL } from "@/lib/formatters";
import { maskBrPhone } from "@/lib/phone";
import type {
  AnamnesisInput,
  BookingField,
  BookingPolicies,
  ConsentTermSummary,
  ReviewData,
} from "@/lib/booking/types";

export interface ClientFormValues {
  name: string;
  phone: string;
  email: string;
  notes: string;
  acceptedConsent: boolean;
  acceptedPrivacy: boolean;
  clientPackageId: string;
  anamnesis: AnamnesisInput;
}

const PHOTOTYPES: Array<{ value: NonNullable<AnamnesisInput["skinPhototype"]>; label: string }> = [
  { value: "TYPE_I", label: "I — Muito clara (sempre queima)" },
  { value: "TYPE_II", label: "II — Clara (queima fácil)" },
  { value: "TYPE_III", label: "III — Morena clara (bronzeia gradualmente)" },
  { value: "TYPE_IV", label: "IV — Morena moderada (bronzeia fácil)" },
  { value: "TYPE_V", label: "V — Morena escura (raramente queima)" },
  { value: "TYPE_VI", label: "VI — Negra (nunca queima)" },
];

interface StepClientProps {
  values: ClientFormValues;
  onChange: (patch: Partial<ClientFormValues>) => void;
  onPhoneComplete: (phone: string) => void;
  review: ReviewData | null;
  checkingPhone: boolean;
  consentTerm: ConsentTermSummary | null;
  policies: BookingPolicies;
  errorMessage: string | null;
  errorField?: BookingField;
}

export function StepClient({
  values,
  onChange,
  onPhoneComplete,
  review,
  checkingPhone,
  consentTerm,
  policies,
  errorMessage,
  errorField,
}: StepClientProps) {
  const [termOpen, setTermOpen] = useState(false);

  const needsConsent = review ? review.needsConsent : Boolean(consentTerm);
  const needsAnamnesis = review ? review.needsAnamnesis : true;
  const eligiblePackages = review?.eligiblePackages ?? [];

  const handlePhoneChange = (raw: string) => {
    const masked = maskBrPhone(raw);
    onChange({ phone: masked });
    const digits = masked.replace(/\D/g, "");
    if (digits.length >= 10) {
      onPhoneComplete(masked);
    }
  };

  const patchAnamnesis = (patch: Partial<AnamnesisInput>) => {
    onChange({ anamnesis: { ...values.anamnesis, ...patch } });
  };

  const hasSafetyAlert =
    values.anamnesis.isPregnant ||
    values.anamnesis.photosensitiveMeds ||
    values.anamnesis.historyOfSkinCancer;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-3xl sm:text-[2.125rem] font-semibold text-wine leading-tight">
          Seus dados para reserva
        </h2>
        <p className="text-sm sm:text-base text-muted max-w-prose">
          Não precisa criar senha. Usamos seu WhatsApp para enviar a confirmação e identificar benefícios ou pacotes ativos.
        </p>
      </div>

      {errorMessage && !errorField && (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-wine/40 bg-wine/10 px-4 py-3 text-sm text-wine font-medium"
        >
          {errorMessage}
        </div>
      )}

      <div className="flex flex-col gap-4">
        <Input
          label="Nome completo"
          name="name"
          autoComplete="name"
          placeholder="Ex.: Maria Clara Santos"
          value={values.name}
          onChange={(e) => onChange({ name: e.target.value })}
          error={errorField === "name" ? errorMessage ?? undefined : undefined}
          required
        />

        <Input
          label="WhatsApp com DDD"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(71) 99999-9999"
          value={values.phone}
          onChange={(e) => handlePhoneChange(e.target.value)}
          hint={
            checkingPhone
              ? "Verificando pacotes e benefício de retorno..."
              : "Usado na confirmação e para remarcar em caso de chuva."
          }
          error={errorField === "phone" ? errorMessage ?? undefined : undefined}
          required
        />

        {/* Pacotes ativos elegíveis da cliente (RF14) */}
        {eligiblePackages.length > 0 && (
          <div className="rounded-[var(--radius-md)] border border-gold bg-cream p-4 flex flex-col gap-2.5">
            <span className="font-display text-xl font-semibold text-wine">
              Você tem pacote ativo!
            </span>
            <p className="text-xs text-muted">
              A sessão do pacote só é descontada quando o atendimento for concluído.
            </p>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                <input
                  type="radio"
                  name="clientPackage"
                  checked={values.clientPackageId === ""}
                  onChange={() => onChange({ clientPackageId: "" })}
                  className="accent-wine"
                />
                <span>Pagar sessão avulsa</span>
              </label>
              {eligiblePackages.map((pkg) => (
                <label
                  key={pkg.id}
                  className="flex items-start gap-2.5 text-sm cursor-pointer"
                >
                  <input
                    type="radio"
                    name="clientPackage"
                    checked={values.clientPackageId === pkg.id}
                    onChange={() => onChange({ clientPackageId: pkg.id })}
                    className="mt-1 accent-wine"
                  />
                  <span>
                    <strong className="text-wine">Usar 1 sessão de {pkg.packageName}</strong>{" "}
                    <span className="text-xs text-muted block">
                      Restam {pkg.sessionsRemaining} de {pkg.sessionsTotal} sessões · válido até{" "}
                      {pkg.expiresAtBr}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Feedback imediato quando o desconto de 20 dias é detectado */}
        {!values.clientPackageId && review && review.quote.discountCents > 0 && (
          <div className="rounded-[var(--radius-md)] border border-status-confirmed/40 bg-status-confirmed/10 px-4 py-3 text-sm text-ink">
            <strong className="text-status-confirmed">Desconto aplicado:</strong>{" "}
            {review.quote.discountLabel} (−
            {formatCurrencyBRL(review.quote.discountCents)}).
          </div>
        )}

        <Input
          label="E-mail (opcional)"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="seuemail@exemplo.com"
          value={values.email}
          onChange={(e) => onChange({ email: e.target.value })}
          error={errorField === "email" ? errorMessage ?? undefined : undefined}
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="booking-notes" className="text-sm font-medium text-ink">
            Alguma observação? (opcional)
          </label>
          <textarea
            id="booking-notes"
            rows={2}
            maxLength={400}
            placeholder="Ex.: primeira vez no estúdio, preferência de biquíni..."
            value={values.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
            className="w-full rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-rust/40 focus:border-rust"
          />
        </div>
      </div>

      {/* Ficha de Anamnese Digital (RF11) — exibida no 1º agendamento */}
      {needsAnamnesis ? (
        <div className="rounded-[var(--radius-md)] border border-sand bg-cream/70 p-4 sm:p-5 flex flex-col gap-4">
          <div>
            <h3 className="font-display text-2xl font-semibold text-wine">
              Ficha de cuidado com a pele (Anamnese)
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Preenchida apenas na primeira vez para cuidar da sua pele com segurança (protegida pela LGPD).
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="skin-phototype" className="text-sm font-medium text-ink">
              Seu tipo de pele (fototipo)
            </label>
            <select
              id="skin-phototype"
              value={values.anamnesis.skinPhototype ?? ""}
              onChange={(e) =>
                patchAnamnesis({
                  skinPhototype: (e.target.value || undefined) as AnamnesisInput["skinPhototype"],
                })
              }
              className="min-h-11 rounded-[var(--radius-sm)] border border-sand bg-surface-light px-3 text-sm text-ink"
            >
              <option value="">Selecione seu tipo de pele...</option>
              {PHOTOTYPES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 text-sm">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={values.anamnesis.hasAllergies}
                onChange={(e) => patchAnamnesis({ hasAllergies: e.target.checked })}
                className="h-4 w-4 accent-wine"
              />
              <span>Possui alguma alergia</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={values.anamnesis.usesMedication}
                onChange={(e) => patchAnamnesis({ usesMedication: e.target.checked })}
                className="h-4 w-4 accent-wine"
              />
              <span>Usa medicamento contínuo</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={values.anamnesis.photosensitiveMeds}
                onChange={(e) => patchAnamnesis({ photosensitiveMeds: e.target.checked })}
                className="h-4 w-4 accent-wine"
              />
              <span>Usa ácidos / Roacutan / fotossensibilizantes</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={values.anamnesis.isPregnant}
                onChange={(e) => patchAnamnesis({ isPregnant: e.target.checked })}
                className="h-4 w-4 accent-wine"
              />
              <span>Gestante ou amamentando</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={values.anamnesis.hasSkinCondition}
                onChange={(e) => patchAnamnesis({ hasSkinCondition: e.target.checked })}
                className="h-4 w-4 accent-wine"
              />
              <span>Melasma, vitiligo ou dermatite</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={values.anamnesis.historyOfSkinCancer}
                onChange={(e) => patchAnamnesis({ historyOfSkinCancer: e.target.checked })}
                className="h-4 w-4 accent-wine"
              />
              <span>Histórico de câncer de pele</span>
            </label>
          </div>

          {values.anamnesis.hasAllergies && (
            <Input
              label="Quais alergias?"
              placeholder="Ex.: parafina, fragrâncias, descolorante..."
              value={values.anamnesis.allergies ?? ""}
              onChange={(e) => patchAnamnesis({ allergies: e.target.value })}
            />
          )}

          {values.anamnesis.usesMedication && (
            <Input
              label="Quais medicamentos?"
              placeholder="Liste os medicamentos atuais"
              value={values.anamnesis.medications ?? ""}
              onChange={(e) => patchAnamnesis({ medications: e.target.value })}
            />
          )}

          {values.anamnesis.hasSkinCondition && (
            <Input
              label="Detalhes sobre a condição de pele"
              placeholder="Ex.: melasma facial"
              value={values.anamnesis.skinConditions ?? ""}
              onChange={(e) => patchAnamnesis({ skinConditions: e.target.value })}
            />
          )}

          <Input
            label="Procedimentos recentes na pele (opcional)"
            placeholder="Ex.: peeling, depilação a laser, tatuagem recente..."
            value={values.anamnesis.recentProcedures ?? ""}
            onChange={(e) => patchAnamnesis({ recentProcedures: e.target.value })}
          />

          {hasSafetyAlert && (
            <div className="rounded-[var(--radius-sm)] border border-wine/40 bg-wine/10 px-3.5 py-2.5 text-xs text-wine leading-relaxed">
              <strong>Atenção de segurança:</strong> sinalizamos sua observação para nossa profissional avaliar com carinho antes de iniciar a sessão.
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-[var(--radius-sm)] border border-status-confirmed/35 bg-status-confirmed/10 px-4 py-2.5 text-xs font-medium text-status-confirmed">
          ✓ Sua ficha de anamnese já está preenchida em nosso cadastro.
        </div>
      )}

      {/* Termo de consentimento (LGPD) — obrigatório antes do 1º agendamento */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-sand bg-cream/70 p-4 sm:p-5">
        {needsConsent && consentTerm ? (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-3">
              <label className="flex items-start gap-3 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={values.acceptedConsent}
                  onChange={(e) => onChange({ acceptedConsent: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-wine shrink-0 cursor-pointer"
                />
                <span>
                  Li e aceito o{" "}
                  <strong className="text-wine">{consentTerm.title}</strong>{" "}
                  (obrigatório no primeiro agendamento).
                </span>
              </label>
              <button
                type="button"
                onClick={() => setTermOpen((prev) => !prev)}
                className="shrink-0 text-xs font-semibold text-rust underline underline-offset-4 cursor-pointer"
              >
                {termOpen ? "Fechar texto" : "Ler termo"}
              </button>
            </div>

            {termOpen && (
              <div className="rounded-[var(--radius-sm)] border border-sand bg-surface-light p-3.5 text-xs text-muted whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto">
                {consentTerm.body}
              </div>
            )}

            {errorField === "consent" && errorMessage && (
              <p className="text-xs font-medium text-wine">{errorMessage}</p>
            )}
          </div>
        ) : (
          <p className="text-xs text-status-confirmed font-medium">
            ✓ Termo de consentimento já assinado no seu cadastro.
          </p>
        )}

        <div className="border-t border-sand/70 pt-3 flex flex-col gap-1.5">
          <label className="flex items-start gap-3 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={values.acceptedPrivacy}
              onChange={(e) => onChange({ acceptedPrivacy: e.target.checked })}
              className="mt-1 h-4 w-4 accent-wine shrink-0 cursor-pointer"
            />
            <span className="text-xs sm:text-sm text-muted leading-relaxed">
              Concordo com o uso dos meus dados exclusivamente para o atendimento na Talentos Bronze (LGPD).
            </span>
          </label>
          {errorField === "privacy" && errorMessage && (
            <p className="text-xs font-medium text-wine">{errorMessage}</p>
          )}
        </div>

        <p
          className={cn(
            "text-xs text-muted border-t border-sand/70 pt-3 leading-relaxed"
          )}
        >
          Cancelamento gratuito até{" "}
          <strong>{policies.freeCancellationHours} horas</strong> antes do
          horário marcado. Em caso de chuva nos serviços de sol, a remarcação é
          sempre gratuita.
        </p>
      </div>
    </div>
  );
}
