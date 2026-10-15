"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bell, Check, CheckCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import FinancePageHeader from "@/components/banking/FinancePageHeader";
import { bankingRequest, bankTime, kindLabels, money, statusLabels } from "@/services/banking";
import { BankNotifications, TransferStatus } from "@/types/banking";

const titles: Partial<Record<TransferStatus, string>> = {
  INITIATED: "Pagamento aguardando sua aprovação",
  SCHEDULED: "Pagamento agendado na Cora",
  COMPLETED: "Pagamento confirmado",
  REJECTED: "Pagamento recusado",
  CANCELLED: "Pagamento cancelado",
  REFUNDED: "Pagamento estornado",
  UNKNOWN: "Pagamento precisa de conferência",
  FAILED: "Falha no envio do pagamento"
};

export default function NotificationsPage() {
  const [data, setData] = useState<BankNotifications | null>(null);
  const [page, setPage] = useState(1);
  const [unread, setUnread] = useState(false);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const generation = useRef(0);

  const load = useCallback(
    async (showLoading = true) => {
      const request = ++generation.current;
      if (showLoading) setLoading(true);
      try {
        const query = new URLSearchParams({
          page: String(page),
          unread: String(unread)
        });
        if (status) query.set("status", status);
        const result = await bankingRequest<BankNotifications>(`notifications?${query}`);
        if (request !== generation.current) return;
        if (page > 1 && result.items.length === 0) {
          setPage(Math.max(1, Math.ceil(result.total / result.page_size)));
          return;
        }
        setData(result);
        setError("");
      } catch (err) {
        if (request === generation.current) setError((err as Error).message);
      } finally {
        if (request === generation.current) setLoading(false);
      }
    },
    [page, unread, status]
  );

  useEffect(() => {
    const invalidatePending = () => {
      ++generation.current;
    };
    void load();
    const interval = window.setInterval(() => void load(false), 30000);
    return () => {
      invalidatePending();
      window.clearInterval(interval);
    };
  }, [load]);

  async function markRead(id?: string) {
    if (!data) return;
    setSaving(true);
    setMessage("");
    try {
      await bankingRequest(id ? `notifications/${id}/read` : "notifications/read-all", "PATCH", {
        before: data.as_of
      });
      setMessage(id ? "Notificação marcada como lida." : "Notificações marcadas como lidas.");
      await load(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <>
      <FinancePageHeader
        title="Notificações financeiras"
        description="Acompanhe as atualizações dos seus pagamentos confirmadas pela Cora."
        actions={
          <>
            <Button variant="outline" onClick={() => void load()} disabled={loading || saving}>
              <RefreshCw size={16} aria-hidden="true" className={loading ? "animate-spin mr-2" : "mr-2"} />
              Atualizar
            </Button>
            <Button onClick={() => void markRead()} disabled={loading || saving || !data?.unread_count}>
              <CheckCheck size={16} aria-hidden="true" className="mr-2" />
              Marcar todas como lidas
            </Button>
          </>
        }
      />

      <div className="finance-grid finance-summary-grid">
        <section className="finance-card">
          <p className="finance-muted">Não lidas</p>
          <p className="finance-amount">{data?.unread_count ?? "—"}</p>
          <p className="finance-muted">Novas atualizações para você.</p>
        </section>
        <section className="finance-card">
          <p className="finance-muted">Pagamentos confirmados</p>
          <p className="finance-amount">{data?.completed_count ?? "—"}</p>
          <p className="finance-muted">Confirmações registradas no histórico.</p>
        </section>
        <section className="finance-card">
          <p className="finance-muted">Avisos de atenção</p>
          <p className="finance-amount">{data?.attention_count ?? "—"}</p>
          <p className="finance-muted">Recusas, cancelamentos, estornos e conferências.</p>
        </section>
      </div>

      {error && (
        <p role="alert" className="finance-notice finance-error">
          {error}
        </p>
      )}
      <p role="status" className="finance-muted mt-3">
        {message}
      </p>

      <section className="finance-card" aria-busy={loading}>
        <div className="finance-row finance-between">
          <div>
            <h2>Histórico de atualizações</h2>
            <p className="finance-muted">A página verifica novas notificações automaticamente a cada 30 segundos.</p>
          </div>
          <div className="finance-row">
            <label className="finance-check">
              <input
                type="checkbox"
                checked={unread}
                onChange={(event) => {
                  setUnread(event.target.checked);
                  setPage(1);
                }}
              />
              Somente não lidas
            </label>
            <label className="finance-field">
              Situação
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todas as situações</option>
                {Object.keys(titles).map((value) => (
                  <option key={value} value={value}>
                    {statusLabels[value as TransferStatus]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {loading && !data ? (
          <p className="finance-muted py-8" role="status">
            Carregando notificações…
          </p>
        ) : data?.items.length ? (
          <ul className="finance-notifications" aria-label="Notificações financeiras">
            {data.items.map((notification) => (
              <li key={notification.id} className="finance-notification" data-unread={!notification.read_at}>
                <div className="finance-notification-symbol" data-status={notification.status}>
                  {notification.status === "COMPLETED" ? (
                    <Check size={22} aria-hidden="true" />
                  ) : (
                    <Bell size={22} aria-hidden="true" />
                  )}
                </div>
                <div className="finance-notification-content">
                  <div className="finance-row">
                    <h3>{titles[notification.status] ?? statusLabels[notification.status]}</h3>
                    {!notification.read_at && <span className="finance-new-badge">Não lida</span>}
                    {notification.environment === "STAGE" && <span className="finance-badge">Teste</span>}
                  </div>
                  <p>
                    {notification.beneficiary_name} · <strong>{money(notification.amount_cents)}</strong>
                  </p>
                  <p className="finance-muted">
                    {notification.payment_id
                      ? notification.purpose === "SUPPLIER"
                        ? "Pagamento a fornecedor"
                        : "Reembolso"
                      : `${notification.kind ? kindLabels[notification.kind] : "Folha"} · Competência ${
                          notification.competence?.split("-").reverse().join("/") ?? "—"
                        }`}
                  </p>
                  <p className="finance-muted">
                    Confirmado em{" "}
                    <time dateTime={notification.confirmed_at}>{bankTime(notification.confirmed_at)}</time>
                  </p>
                  <div className="finance-row mt-3">
                    <Link
                      href={
                        notification.payment_id
                          ? `/finance/payments/${notification.payment_id}`
                          : `/finance/payrolls/${notification.run_id}`
                      }
                      className="finance-link finance-notification-link"
                    >
                      Ver pagamento <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                    {!notification.read_at && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={saving}
                        onClick={() => void markRead(notification.id)}
                      >
                        Marcar como lida
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : data ? (
          <div className="finance-notification-empty">
            <Bell size={32} aria-hidden="true" />
            <h3>{unread || status ? "Nenhuma notificação com esses filtros" : "Seu histórico aparecerá aqui"}</h3>
            <p className="finance-muted">
              {unread || status
                ? "Altere os filtros para consultar outras atualizações."
                : "Quando a Cora confirmar uma atualização de pagamento, ela será registrada nesta página."}
            </p>
          </div>
        ) : null}

        {data && data.total > 0 && (
          <div className="finance-row finance-between mt-5">
            <p className="finance-muted">
              Página {data.page} de {pages} · {data.total} notificações
            </p>
            <div className="finance-row">
              <Button variant="outline" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>
                Anterior
              </Button>
              <Button variant="outline" disabled={loading || page >= pages} onClick={() => setPage(page + 1)}>
                Próxima
              </Button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
