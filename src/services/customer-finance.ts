export class CustomerFinanceError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "CustomerFinanceError";
  }
}

export async function customerFinanceRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/customer-finance/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store"
  });
  const data = await response.json();
  if (!response.ok)
    throw new CustomerFinanceError(data.message ?? "Não foi possível concluir a operação.", response.status);
  return data as T;
}
