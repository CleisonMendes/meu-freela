import { useState, type FormEvent } from "react";
import { selectEstablishment, supabase } from "../../lib/supabase";
import type { Establishment } from "../../auth/access";

export default function Establishments({ establishments, selected, signOut, beforeWorkspaceChange }: {
  establishments: Establishment[];
  selected?: Establishment;
  signOut: () => void;
  beforeWorkspaceChange?: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      await beforeWorkspaceChange?.();
      const { data, error: problem } = await supabase
        .from("establishments").insert({ name: name.trim() }).select("id").single();
      if (problem) throw new Error(problem.message);
      selectEstablishment(data.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O estabelecimento não foi cadastrado.");
      setBusy(false);
    }
  }

  async function switchTo(id: string) {
    setBusy(true);
    setError("");
    try {
      await beforeWorkspaceChange?.();
      selectEstablishment(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível trocar de estabelecimento.");
      setBusy(false);
    }
  }

  async function reset(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selected || confirmation !== "LIMPAR DADOS") return;
    setBusy(true);
    setError("");
    try {
      await beforeWorkspaceChange?.();
      const { error: problem } = await supabase.rpc("reset_establishment", {
        p_establishment: selected.id, p_confirmation: confirmation,
      });
      if (problem) throw new Error(problem.message);
      sessionStorage.setItem("meu-freela-reset", selected.id);
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A limpeza não foi concluída.");
      setBusy(false);
    }
  }

  return (
    <section className={selected ? "content-card" : "auth-card"}>
      <h2>Estabelecimentos</h2>
      <label>
        Abrir estabelecimento
        <select value={selected?.id ?? ""} disabled={busy} onChange={(event) => void switchTo(event.target.value)}>
          <option value="" disabled>Selecione…</option>
          {establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>

      <form className="member-form" onSubmit={create}>
        <label>Novo estabelecimento
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
        </label>
        <button className="primary-button" disabled={busy || !name.trim()}>Cadastrar estabelecimento</button>
      </form>

      {selected ? (
        <form className="member-form" onSubmit={reset}>
          <h3>Limpar dados de {selected.name}</h3>
          <p>Exclui equipe, lançamentos, pagamentos, escalas, avisos e histórico deste estabelecimento.
            Mantém as funções cadastradas e o acesso do dono. Os demais acessos locais serão revogados.</p>
          <label>Digite LIMPAR DADOS para confirmar
            <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" />
          </label>
          <button className="danger-button" disabled={busy || confirmation !== "LIMPAR DADOS"}>Limpar dados</button>
        </form>
      ) : <button className="subtle-button" onClick={signOut} disabled={busy}>Sair</button>}
      {error && <p className="sync-error" role="alert">{error}</p>}
    </section>
  );
}
