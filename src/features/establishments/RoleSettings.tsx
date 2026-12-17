import { useState, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";

export type JobRole = { name: string; active: boolean };

export default function RoleSettings({ roles, refresh }: { roles: JobRole[]; refresh: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent | null, role?: JobRole) {
    event?.preventDefault();
    if (!supabase || (!role && !name.trim())) return;
    setBusy(true);
    setError("");
    try {
      const table = supabase.from("establishment_roles");
      const result = role
        ? await table.update({ active: !role.active }).eq("name", role.name).select("name").single()
        : await table.insert({ name: name.trim() });
      if (result.error) throw new Error(result.error.code === "23505" ? "Essa função já está cadastrada." : result.error.message);
      if (!role) setName("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a função.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="content-card">
      <h3>Funções da equipe</h3>
      <p className="muted">Funções inativas ficam no histórico e nas pessoas já cadastradas.</p>
      <form className="member-form" onSubmit={(event) => void save(event)}>
        <label>Nome da função<input value={name} maxLength={60} required onChange={(event) => setName(event.target.value)} /></label>
        <button className="primary-button" disabled={busy || !name.trim()}>Adicionar função</button>
      </form>
      {error && <p className="sync-error" role="alert">{error}</p>}
      <ul>
        {roles.map((role) => (
          <li key={role.name}>
            {role.name}{" "}
            <button className="subtle-button" disabled={busy} onClick={() => void save(null, role)}>
              {role.active ? "Desativar" : "Reativar"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
