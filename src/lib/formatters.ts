export const STUDIO_TIMEZONE = "America/Bahia";
export const STUDIO_LOCALE = "pt-BR";

export function formatCurrencyBRL(cents: number): string {
  return new Intl.NumberFormat(STUDIO_LOCALE, {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function formatDateBR(date: Date | string): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(STUDIO_LOCALE, {
    timeZone: STUDIO_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

export function formatTimeBR(date: Date | string): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(STUDIO_LOCALE, {
    timeZone: STUDIO_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
