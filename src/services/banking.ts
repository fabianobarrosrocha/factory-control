import { PayrollKind, TransferStatus } from "@/types/banking";

export async function bankingRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/banking/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store"
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? "Não foi possível concluir a operação.");
  return data as T;
}

export const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
export const bankDate = (value: string) => value.slice(0, 10).split("-").reverse().join("/");
export const bankTime = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(value));
export const localBankTime = (value = new Date().toISOString()) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  })
    .format(new Date(value))
    .replace(" ", "T");

export function parseCents(value: string) {
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().replace(",", ".").split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(result) && result > 0 && result <= 2147483647 ? result : null;
}

export const kindLabels: Record<PayrollKind, string> = {
  SALARY: "Salário",
  ADVANCE: "Adiantamento",
  VACATION: "Férias",
  BONUS: "Bônus"
};
export const statusLabels: Record<TransferStatus, string> = {
  DRAFT: "Preparado",
  QUEUED: "Na fila de envio",
  SUBMITTING: "Enviando",
  INITIATED: "Aguardando aprovação na Cora",
  SCHEDULED: "Agendado no banco",
  COMPLETED: "Pago",
  REJECTED: "Recusado pelo banco",
  FAILED: "Falha no envio",
  UNKNOWN: "Conferir na Cora",
  CANCELLED: "Cancelado",
  REFUNDED: "Estornado"
};
