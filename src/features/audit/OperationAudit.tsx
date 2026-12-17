import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./operation-audit.css";

type AuditRow = {
  id: string;
  at: string;
  actor: string | null;
  entity: string;
  action: string;
  details: Record<string, unknown> | null;
  member_id: string | null;
};

const entities = [
  { value: "payments", label: "Pagamentos" },
  { value: "payment_plans", label: "Previsões" },
  { value: "payment_feedback", label: "Contestações e confirmações" },
  { value: "shift_assignments", label: "Escalas" },
];

const actionLabels: Record<string, string> = {
  created: "Criação",
  updated: "Atualização",
  deleted: "Exclusão",
  data_reset: "Limpeza de dados",
};

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const statusLabels = new Map([
  ["confirmed", "Confirmada"],
  ["cancelled", "Cancelada"],
  ["accepted", "Aceite confirmado"],
  ["declined", "Recusada"],
  ["pending", "Pendente"],
  ["received", "Recebimento confirmado"],
  ["dispute", "Contestação"],
  ["resolved", "Resolvida"],
]);

function formatAmount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? currency.format(value / 100)
    : "Não informado";
}

function formatDate(value: unknown) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split("-").reverse().join("/")
    : "Não informada";
}

function formatStatus(value: unknown) {
  return typeof value === "string" ? statusLabels.get(value) ?? "Indisponível" : "Não informado";
}

function describeEvent({ entity, action, details }: AuditRow): [string, string][] {
  if (!details || Object.keys(details).length === 0) return [];

  const fields: [string, string][] = [];

  function addChange(label: string, before: unknown, after: unknown, format: (value: unknown) => string) {
    if (before === undefined && after === undefined) return;

    if (action === "created") {
      fields.push([label, format(after)]);
    } else if (action === "deleted") {
      fields.push([label, format(before)]);
    } else if (before !== after) {
      fields.push([`${label} anterior`, format(before)], [`${label} atualizado`, format(after)]);
    } else {
      fields.push([label, format(after)]);
    }
  }

  switch (entity) {
    case "payment_plans":
      addChange("Vencimento", details.due_before, details.due_after, formatDate);
      addChange("Valor previsto", details.amount_before, details.amount_after, formatAmount);
      break;
    case "payments":
      addChange("Valor do pagamento", details.amount_before, details.amount_after, formatAmount);
      addChange("Situação do pagamento", details.void_before, details.void_after,
        (value) => value ? "Estornado" : "Registrado");
      break;
    case "shift_assignments":
      fields.push(
        ["Data da escala", formatDate(details.date)],
        ["Situação da escala", formatStatus(details.status)],
        ["Resposta do integrante", formatStatus(details.reply_status)],
      );
      break;
    case "payment_feedback":
      fields.push(
        ["Resposta", formatStatus(details.response)],
        ["Situação da análise", formatStatus(details.review_status)],
      );
      break;
  }

  return fields;
}

function AuditEventDetails({ row }: { row: AuditRow }) {
  const fields = describeEvent(row);
  return (
    <details>
      <summary>Detalhes do evento</summary>
      {fields.length ? (
        <dl className="mf22-audit-details">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="muted">Nenhum detalhe disponível para este evento.</p>}
    </details>
  );
}

export default function OperationAudit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (!supabase) {
        setError("A conexão com o Supabase não está configurada.");
        return;
      }

      const { data, error: queryError } = await supabase
        .from("operation_events")
        .select("id,at,actor,member_id,entity,action,details")
        .order("at", { ascending: false })
        .limit(200);

      if (queryError) {
        setError(`${queryError.message} (${queryError.code})`);
        return;
      }

      setRows((data ?? []) as AuditRow[]);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar a auditoria.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = rows.filter((row) => filter === "all" || row.entity === filter);

  return (
    <section className="content-card mf22-audit" aria-busy={loading}>
      <header className="section-heading">
        <div>
          <h3>Histórico de alterações</h3>
          <p className="muted">Consulte os 200 eventos mais recentes registrados pela auditoria.</p>
        </div>
        <button type="button" className="subtle-button" disabled={loading} onClick={() => void load()}>
          {loading ? "Carregando…" : "Atualizar"}
        </button>
      </header>

      {error && <p role="alert" className="sync-error">{error}</p>}

      <dl className="mf22-audit-stats" aria-label="Eventos carregados por tipo">
        {entities.map(({ value, label }) => (
          <div key={value}>
            <dt>{label}</dt>
            <dd>{rows.length || (!loading && !error) ? rows.filter((row) => row.entity === value).length : "—"}</dd>
          </div>
        ))}
      </dl>

      <label>
        Filtrar por tipo
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">Todos</option>
          {entities.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>

      {visible.length > 0 ? (
        <ol className="mf22-audit-list" aria-label="Eventos de auditoria">
          {visible.map((row) => (
            <li key={row.id}>
              <article>
                <strong>
                  {entities.find(({ value }) => value === row.entity)?.label ?? (row.entity === "establishments" ? "Estabelecimento" : row.entity)}
                  {" · "}
                  {actionLabels[row.action] ?? row.action}
                </strong>
                <time dateTime={row.at}>{new Date(row.at).toLocaleString("pt-BR")}</time>
                <small>Responsável: {row.actor ?? "Sistema"} · Integrante: {row.member_id ?? "—"}</small>
                <AuditEventDetails row={row} />
              </article>
            </li>
          ))}
        </ol>
      ) : !loading && !error && <p className="muted">Nenhum evento nesse filtro.</p>}
    </section>
  );
}
