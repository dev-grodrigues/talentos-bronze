/**
 * Utilitários de data/hora no fuso do estúdio (America/Bahia).
 * A Bahia não tem horário de verão desde 2019: offset fixo UTC−03:00.
 *
 * Convenções:
 *  - "ISO date" = string "YYYY-MM-DD" (data civil local)
 *  - "minutos" = minutos desde 00:00 local (07:30 => 450)
 */
export const STUDIO_TZ = "America/Bahia";
const OFFSET = "-03:00";

/** Instante UTC correspondente a uma data local + minutos do dia. */
export function localDateTimeToUtc(isoDate: string, minutes: number): Date {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return new Date(`${isoDate}T${hh}:${mm}:00${OFFSET}`);
}

/** Valor para colunas @db.Date (meia-noite UTC da data civil). */
export function isoDateToDbDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function dbDateToIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Data civil de hoje em Salvador. */
export function todayIsoDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = isoDateToDbDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return dbDateToIsoDate(d);
}

/** 0 = domingo ... 6 = sábado */
export function weekdayOf(isoDate: string): number {
  return isoDateToDbDate(isoDate).getUTCDay();
}

export function diffDaysIso(a: string, b: string): number {
  return Math.round(
    (isoDateToDbDate(a).getTime() - isoDateToDbDate(b).getTime()) / 86_400_000
  );
}

export function isValidIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(isoDateToDbDate(value).getTime());
}

/** 450 => "07:30" */
export function minutesToHHMM(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const weekdayLong = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const weekdayShort = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const monthShort = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const monthLong = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export function describeIsoDate(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const wd = weekdayOf(isoDate);
  return {
    day: d,
    year: y,
    weekdayShort: weekdayShort[wd],
    weekdayLong: weekdayLong[wd],
    monthShort: monthShort[m - 1],
    monthLong: monthLong[m - 1],
    /** "16/12/2026" */
    br: `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`,
    /** "quarta, 16 de dezembro" */
    long: `${weekdayLong[wd]}, ${d} de ${monthLong[m - 1]}`,
  };
}
