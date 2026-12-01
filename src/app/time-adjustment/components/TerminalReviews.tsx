"use client";

import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Issue = "FALTA_SAIDA" | "FALTA_ENTRADA" | "SEM_VINCULO" | "REVISAR_SEQUENCIA";
type Review = {
  id: number;
  issue: Issue;
  name?: string;
  badge: string;
  mac: string;
  occurredAt: string;
  previousEntry?: string;
  role: string;
};
type Employee = { id: number; name: string };
const labels: Record<Issue, string> = {
  FALTA_SAIDA: "Saída faltante antes desta entrada",
  FALTA_ENTRADA: "Entrada faltante antes desta saída",
  SEM_VINCULO: "Matrícula sem funcionário vinculado",
  REVISAR_SEQUENCIA: "Conferir sequência com o relatório de pontos"
};

function ReviewForm({ row, refresh }: { row: Review; refresh: () => Promise<void> }) {
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (row.issue === "SEM_VINCULO") {
      axios
        .get("/api/employees")
        .then((r) => setEmployees(r.data.data))
        .catch(() => setError("Falha ao carregar funcionários."));
    }
  }, [row.issue]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await axios.post(`/api/time-clock/reviews/${row.id}/resolve`, {
        time: time ? new Date(time).toISOString() : undefined,
        note,
        employeeId: Number(employeeId)
      });
      await refresh();
    } catch (e) {
      setError(
        axios.isAxiosError(e) ? e.response?.data?.message || "Falha ao salvar a revisão." : "Falha ao salvar a revisão."
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="space-y-2 border-t py-3">
      <p className="font-medium">{labels[row.issue]}</p>
      <p>
        {row.name || "Matrícula " + row.badge} · {new Date(row.occurredAt).toLocaleString("pt-BR")} · {row.mac} (
        {row.role})
      </p>
      {row.previousEntry && <p>Entrada do período a ajustar: {new Date(row.previousEntry).toLocaleString("pt-BR")}</p>}
      {row.issue === "SEM_VINCULO" ? (
        <label>
          Funcionário
          <select
            required
            className="block rounded border p-2"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
          >
            <option value="">Selecione</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} (ID {e.id})
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          {row.issue !== "REVISAR_SEQUENCIA" && (
            <label>
              Horário da {row.issue === "FALTA_SAIDA" ? "saída" : "entrada"} faltante
              <Input required type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          )}
          <label>
            Justificativa da revisão
            <Input required maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" disabled={busy}>
        {row.issue === "SEM_VINCULO"
          ? "Vincular e reprocessar"
          : row.issue === "REVISAR_SEQUENCIA"
            ? "Registrar conferência"
            : "Aprovar ajuste"}
      </Button>
    </form>
  );
}

export function TerminalReviews() {
  const [rows, setRows] = useState<Review[]>([]);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    try {
      const result = await axios.get("/api/time-clock/reviews");
      setRows(result.data);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [load]);
  if (!error && !rows.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Inconsistências dos terminais de ponto</CardTitle>
      </CardHeader>
      <CardContent>
        {error && (
          <Button onClick={load} variant="outline">
            Falha ao carregar. Tentar novamente
          </Button>
        )}
        {rows.map((row) => (
          <ReviewForm key={row.id + row.issue} row={row} refresh={load} />
        ))}
      </CardContent>
    </Card>
  );
}
