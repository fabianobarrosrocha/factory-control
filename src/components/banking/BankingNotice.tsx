import { BankingOverview } from "@/types/banking";

export default function BankingNotice({ context }: { context: BankingOverview | null }) {
  if (!context) return null;
  return (
    <>
      {context.environment === "STAGE" && (
        <p className="finance-notice finance-warning">
          Ambiente de testes da Cora. Confirmações deste ambiente não geram gastos reais.
        </p>
      )}
      {!context.configured ? (
        <p className="finance-notice finance-warning">
          A conexão Cora ainda não está configurada. O administrador da API precisa cadastrar as credenciais e o
          certificado da conta.
        </p>
      ) : (
        (!context.transfersEnabled || !context.workerEnabled) && (
          <p className="finance-notice finance-warning">
            Envios desabilitados na API. Você pode preparar a folha; a liberação depende da ativação do envio e do
            processador de pagamentos.
          </p>
        )
      )}
    </>
  );
}
