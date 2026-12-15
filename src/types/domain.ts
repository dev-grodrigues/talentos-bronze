/**
 * Tipos de domínio compartilhados entre front e back.
 * Os enums vêm do Prisma Client gerado (fonte única de verdade = schema.prisma).
 * `enums.ts` é seguro para importar em Client Components.
 */
export {
  AppointmentStatus,
  BlockReason,
  BlockScope,
  BookingChannel,
  PaymentMethod,
  PaymentStatus,
  ResourceKind,
  ServiceType,
  StaffRole,
} from "@/generated/prisma/enums";

export type {
  AppointmentStatus as AppointmentStatusValue,
  ServiceType as ServiceTypeValue,
  StaffRole as StaffRoleValue,
} from "@/generated/prisma/enums";

/** Perfil "cliente" não é usuário do banco: identificação por nome + WhatsApp. */
export type AccessProfile = "CLIENT" | "RECEPTION" | "PROFESSIONAL" | "ADMIN";
