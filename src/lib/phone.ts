/**
 * Telefone brasileiro (WhatsApp).
 * Armazenamos só dígitos com DDI 55: "5571982699963".
 */
export function normalizeBrPhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  // DDD (2) + número (8 fixo ou 9 celular)
  if (digits.length !== 10 && digits.length !== 11) return null;
  if (digits.length === 11 && digits[2] !== "9") return null;
  const ddd = Number(digits.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  return `55${digits}`;
}

/** Máscara progressiva para o campo: "(71) 98269-9963" */
export function maskBrPhone(input: string): string {
  const d = input.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** "5571982699963" => "(71) 98269-9963" */
export function formatStoredPhone(stored: string): string {
  return maskBrPhone(stored.startsWith("55") ? stored.slice(2) : stored);
}
