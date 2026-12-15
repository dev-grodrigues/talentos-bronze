/**
 * Tipos serializáveis do fluxo público de agendamento
 * (compartilhados entre servidor e Client Components — sem imports de servidor).
 */
import type { ServiceTypeValue } from "@/types/domain";

export interface PublicService {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  type: ServiceTypeValue;
  priceCents: number;
  sunMinutes: number;
  machineMinutes: number;
  extraMinutes: number;
  isAddon: boolean;
  allowStandalone: boolean;
}

/**
 * Como o horário é escolhido, derivado dos serviços selecionados:
 *  - SUN: só escolhe o turno de sol (vagas por turno)
 *  - MACHINE: horário marcado na máquina
 *  - COMBO: turno de sol + horário da máquina dentro da janela do turno
 *  - FREE: adicional avulso (banho de lua), horário dentro do expediente
 */
export type BookingMode = "SUN" | "MACHINE" | "COMBO" | "FREE";

export interface DayOption {
  date: string; // YYYY-MM-DD
  isOpen: boolean;
}

export interface ShiftAvailability {
  id: string;
  name: string;
  startsAt: number;
  endsAt: number;
  capacity: number;
  remaining: number;
  /** Motivo do bloqueio (ex.: "RAIN") ou null */
  blockedReason: string | null;
  /** false quando já passou do limite de antecedência */
  bookable: boolean;
}

export interface TimeSlot {
  minutes: number;
  available: boolean;
  /** Em COMBO, o turno de sol ao qual o horário pertence */
  shiftId?: string;
}

export interface AvailabilityResult {
  date: string;
  mode: BookingMode;
  /** Mensagem quando o dia inteiro não tem horário */
  unavailableReason: string | null;
  shifts: ShiftAvailability[];
  slots: TimeSlot[];
}

export interface SlotChoice {
  date: string;
  sunShiftId?: string;
  startMinutes?: number;
}

export interface Quote {
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  discountLabel: string | null;
}

export interface ClientActivePackageOption {
  id: string;
  packageName: string;
  sessionsRemaining: number;
  sessionsTotal: number;
  expiresAtBr: string;
}

export interface AnamnesisInput {
  skinPhototype?: "TYPE_I" | "TYPE_II" | "TYPE_III" | "TYPE_IV" | "TYPE_V" | "TYPE_VI";
  hasAllergies: boolean;
  allergies?: string;
  usesMedication: boolean;
  medications?: string;
  photosensitiveMeds: boolean;
  isPregnant: boolean;
  hasSkinCondition: boolean;
  skinConditions?: string;
  historyOfSkinCancer: boolean;
  recentProcedures?: string;
}

export interface ReviewData {
  quote: Quote;
  needsConsent: boolean;
  needsAnamnesis: boolean;
  eligiblePackages: ClientActivePackageOption[];
}

export interface BookingPolicies {
  freeCancellationHours: number;
  minBookingAdvanceHours: number;
  returnDiscountCents: number;
  returnDiscountDays: number;
  returnDiscountEnabled: boolean;
  whatsappNumber: string;
}

export interface ConsentTermSummary {
  id: string;
  version: number;
  title: string;
  body: string;
}

export interface BookingPageData {
  services: PublicService[];
  days: DayOption[];
  policies: BookingPolicies;
  consentTerm: ConsentTermSummary | null;
}

export type BookingField =
  | "services"
  | "slot"
  | "name"
  | "phone"
  | "email"
  | "consent"
  | "privacy";

export type BookingResult =
  | {
      ok: true;
      code: string;
      date: string;
      timeLabel: string;
      serviceLabel: string;
      totalCents: number;
      firstName: string;
    }
  | { ok: false; error: string; field?: BookingField };
