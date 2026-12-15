"use client";

import { formatCurrencyBRL } from "@/lib/formatters";
import { cn } from "@/lib/formatters";
import type { BookingPolicies, PublicService } from "@/lib/booking/types";

interface StepServiceProps {
  services: PublicService[];
  selectedIds: string[];
  policies: BookingPolicies;
  onSelectMain: (serviceId: string) => void;
  onToggleAddon: (serviceId: string) => void;
}

function modalityLabel(service: PublicService): string {
  if (service.type === "SUN") return `Sol pela manhã · ${service.sunMinutes} min`;
  if (service.type === "MACHINE") return `Máquina UV · ${service.machineMinutes} min`;
  if (service.type === "COMBO") {
    return `Sol ${service.sunMinutes} min + máquina ${service.machineMinutes} min`;
  }
  return `Duração estimada · ${service.extraMinutes} min`;
}

export function StepService({
  services,
  selectedIds,
  policies,
  onSelectMain,
  onToggleAddon,
}: StepServiceProps) {
  const mainServices = services.filter((s) => !s.isAddon && s.type !== "ADDON");
  const addons = services.filter((s) => s.isAddon || s.type === "ADDON");
  const hasMainSelected = mainServices.some((s) => selectedIds.includes(s.id));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-3xl sm:text-[2.125rem] font-semibold text-wine leading-tight">
          Qual bronze você deseja hoje?
        </h2>
        <p className="text-sm sm:text-base text-muted max-w-prose">
          Escolha o procedimento principal. Os serviços com sol acontecem na janela da manhã; na máquina, você escolhe o horário exato.
        </p>
      </div>

      {/* Lista editorial com separadores em areia — evita grid genérico de cards iguais */}
      <div
        role="radiogroup"
        aria-label="Serviços de bronzeamento"
        className="divide-y divide-sand border-y border-sand bg-surface-light"
      >
        {mainServices.map((service) => {
          const selected = selectedIds.includes(service.id);
          return (
            <button
              key={service.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onSelectMain(service.id)}
              className={cn(
                "group w-full text-left px-4 py-5 sm:px-5 transition-colors duration-150 cursor-pointer",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rust",
                selected ? "bg-cream" : "hover:bg-cream/55"
              )}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  {/* Indicador tátil de seleção */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                      selected
                        ? "border-wine bg-wine"
                        : "border-muted/50 bg-surface-light group-hover:border-rust"
                    )}
                  >
                    {selected && (
                      <span className="h-2 w-2 rounded-full bg-gold" />
                    )}
                  </span>

                  <div className="flex flex-col gap-1 min-w-0">
                    <span className="font-display text-2xl font-semibold text-wine leading-snug">
                      {service.name}
                    </span>
                    {service.description && (
                      <p className="text-sm text-muted leading-relaxed">
                        {service.description}
                      </p>
                    )}
                    <span className="mt-1 inline-flex items-center text-xs font-medium text-rust">
                      {modalityLabel(service)}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right pt-0.5">
                  <span className="block text-base sm:text-lg font-bold text-ink tabular-nums">
                    {formatCurrencyBRL(service.priceCents)}
                  </span>
                  {selected && (
                    <span className="mt-1 inline-block text-xs font-semibold text-wine">
                      Selecionado
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Adicionais (Banho de lua: somar ou agendar avulso) */}
      {addons.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h3 className="font-display text-2xl font-semibold text-wine">
              Deseja incluir um cuidado extra?
            </h3>
            <p className="text-sm text-muted">
              {hasMainSelected
                ? "Você pode somar ao bronzeamento escolhido."
                : "Você também pode agendar avulso, sem bronzeamento."}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {addons.map((addon) => {
              const checked = selectedIds.includes(addon.id);
              return (
                <button
                  key={addon.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleAddon(addon.id)}
                  className={cn(
                    "w-full text-left rounded-[var(--radius-md)] border px-4 py-4 sm:px-5 transition-colors cursor-pointer",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust",
                    checked
                      ? "border-wine bg-cream"
                      : "border-sand bg-surface-light hover:bg-cream/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold transition-colors",
                          checked
                            ? "border-wine bg-wine text-gold"
                            : "border-muted/50 bg-surface-light"
                        )}
                      >
                        {checked ? "✓" : ""}
                      </span>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-display text-xl font-semibold text-wine">
                          {addon.name}
                        </span>
                        {addon.description && (
                          <span className="text-sm text-muted">
                            {addon.description}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="block text-base font-bold text-ink tabular-nums">
                        {hasMainSelected ? "+ " : ""}
                        {formatCurrencyBRL(addon.priceCents)}
                      </span>
                      <span className="text-xs text-muted">
                        {addon.extraMinutes} min
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Aviso discreto da promoção de retorno */}
      {policies.returnDiscountEnabled && policies.returnDiscountCents > 0 && (
        <div className="rounded-[var(--radius-md)] border border-gold/60 bg-cream/80 px-4 py-3.5 text-sm text-ink">
          <span className="font-semibold text-wine">Benefício de retorno:</span>{" "}
          se a sua última sessão concluída foi há até{" "}
          <strong>{policies.returnDiscountDays} dias</strong>, aplicamos{" "}
          <strong>{formatCurrencyBRL(policies.returnDiscountCents)}</strong> de
          desconto automaticamente ao informar seu WhatsApp.
        </div>
      )}
    </div>
  );
}
