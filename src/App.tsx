import { version } from "../package.json";
const Establishments = lazy(() => import("./features/establishments/Establishments"));
import type { JobRole } from "./features/establishments/RoleSettings";
const RoleSettings = lazy(() => import("./features/establishments/RoleSettings"));
import { supabase } from "./lib/supabase";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine, CalendarDays,
  ClipboardList, HardHat, LayoutDashboard, Plus, ShieldCheck, Users, Wallet, Bell, FileClock,
  Pencil, Trash2, Search, History, X, UserRoundX, RotateCcw, LogOut, KeyRound, Palette,
} from "lucide-react";
import type { AppData, Role, TeamMember, TeamHistoryEvent } from "./types";
import { ROLES } from "./types";
import { exportBackup, loadAppData, saveAppData } from "./services/storage";
const DailyEntry = lazy(() => import("./features/daily/DailyEntry"));
const Dashboard = lazy(() => import("./features/dashboard/Dashboard"));
const Payments = lazy(() => import("./features/payments/Payments"));
const Reports = lazy(() => import("./features/reports/Reports"));
import { memberHasMovements } from "./lib/reports";
import { ACCESS_LABEL, AccessContext, canManageAccess, isStaff, type Me } from "./auth/access";
import AuthGate from "./auth/AuthGate";
import { cloudEnabled } from "./lib/supabase";
import { describeError, loadCloudData, saveCloudChanges } from "./services/cloud";
import "./auth/auth.css";
const AccessManager = lazy(() => import("./features/access/AccessManager"));
import MustChangeGate from "./auth/MustChangeGate";
const Schedule = lazy(() => import("./features/schedule/Schedule"));
const Portal = lazy(() => import("./features/portal/Portal"));
const PaymentFollowUp = lazy(() => import("./features/portal/PaymentFollowUp"));
const NotificationCenter = lazy(() => import("./features/notifications/NotificationCenter"));
const OperationAudit = lazy(() => import("./features/audit/OperationAudit"));
import "./features/mobile22.css";
import "./features/usability-234.css";
import "./features/premium22.css";
import "./features/admin-suite.css";
import "./features/admin-detail-224.css";

type Section = "establishments" | "roles" | "notifications" | "audit" | "portal" | "my-payments" | "dashboard" | "team" | "schedule" | "daily" | "payments" | "reports" | "access";
type TeamFilter = "active" | "inactive" | "all";

type VisualTheme = "dark" | "snow" | "sand";
const THEME_KEY = "meu-freela-visual-theme";
function readVisualTheme(): VisualTheme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === "snow" || saved === "sand" ? saved : "dark";
  } catch { return "dark"; }
}


const navigation: { id: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "portal", label: "Meu espaço", icon: Users },
  { id: "notifications", label: "Avisos", icon: Bell },
  { id: "audit", label: "Auditoria", icon: FileClock },
  { id: "my-payments", label: "Meus pagamentos", icon: Wallet },
  { id: "dashboard", label: "Visão geral", icon: LayoutDashboard },
  { id: "team", label: "Equipe", icon: Users },
  { id: "schedule", label: "Escalas", icon: CalendarDays },
  { id: "daily", label: "Lançamento diário", icon: CalendarDays },
  { id: "payments", label: "Pagamentos", icon: Wallet },
  { id: "reports", label: "Relatórios", icon: ClipboardList },
  { id: "access", label: "Acessos", icon: KeyRound },
  { id: "roles", label: "Funções da equipe", icon: Users },
  { id: "establishments", label: "Estabelecimentos", icon: HardHat },
];

const nowIso = () => new Date().toISOString();

function historyEvent(
  member: Pick<TeamMember, "id" | "name">,
  action: TeamHistoryEvent["action"],
  details: string,
): TeamHistoryEvent {
  return {
    id: crypto.randomUUID(),
    memberId: member.id,
    memberName: member.name,
    action,
    details,
    createdAt: nowIso(),
  };
}

const LOCAL_ME: Me = { access: "owner", memberId: null, email: "" };
const EMPTY_DATA: AppData = { version: 1, members: [] };
type SyncState = "saved" | "saving" | "error";

export default function App() {
  if (!cloudEnabled) return <Suspense fallback={<div className="auth-screen" role="status">Carregando aplicativo…</div>}><Workspace me={LOCAL_ME} cloud={false} signOut={() => undefined} /></Suspense>;
  return <Suspense fallback={<div className="auth-screen" role="status">Carregando aplicativo…</div>}><AuthGate>{(me, signOut) => <MustChangeGate signOut={signOut}>{me.access === "creator" && !me.establishment
    ? <div className="auth-screen"><Establishments establishments={me.establishments ?? []} signOut={signOut} /></div>
    : <Workspace key={`${me.email}:${me.establishment?.id}:${me.access}`} me={me} cloud signOut={signOut} />}</MustChangeGate>}</AuthGate></Suspense>;
}

function Workspace({ me, cloud, signOut }: { me: Me; cloud: boolean; signOut: () => void }) {
  const staff = isStaff(me);
  const [visualTheme, setVisualTheme] = useState<VisualTheme>(readVisualTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = visualTheme;
    try { window.localStorage.setItem(THEME_KEY, visualTheme); } catch { /* Navegador sem armazenamento disponível. */ }
  }, [visualTheme]);
  const [data, setData] = useState<AppData>(() => (cloud ? EMPTY_DATA : loadAppData()));
  const memberPortal = cloud && me.access === "member";
  const [ready, setReady] = useState(!cloud || memberPortal);
  const [loadError, setLoadError] = useState("");
  const [sync, setSync] = useState<SyncState>("saved");
  const [syncError, setSyncError] = useState("");
  const latest = useRef(data);
  const synced = useRef(data);
  const queue = useRef<Promise<void>>(Promise.resolve());
  latest.current = data;
  const [section, setSection] = useState<Section>(memberPortal ? "portal" : "dashboard");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("Garçom");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<TeamFilter>("active");
  const [search, setSearch] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  const [jobRoles, setJobRoles] = useState<JobRole[]>(() => cloud ? [] : ROLES.map((name) => ({ name, active: true })));
  const [rolesError, setRolesError] = useState("");
  const [resetNotice, setResetNotice] = useState(false);
  const roles = jobRoles.filter((job) => job.active).map((job) => job.name);

  async function loadRoles() {
    if (!supabase || !cloud || memberPortal) return;
    const { data: list, error } = await supabase.from("establishment_roles").select("name, active").order("name");
    if (error) throw new Error(error.message);
    setJobRoles(list ?? []);
    setRolesError("");
  }

  useEffect(() => {
    void loadRoles().catch((cause) => setRolesError(cause.message));
    if (me.establishment && sessionStorage.getItem("meu-freela-reset") === me.establishment.id) {
      sessionStorage.removeItem("meu-freela-reset");
      setResetNotice(true);
    }
    // The workspace is recreated when the establishment changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function reload(silent = false) {
    const fresh = await loadCloudData();
    if (silent && JSON.stringify(fresh) === JSON.stringify(synced.current)) return;
    synced.current = fresh;
    latest.current = fresh;
    setData(fresh);
    setSync("saved");
  }

  // Carga inicial da nuvem
  useEffect(() => {
    if (!cloud || memberPortal) return;
    reload().then(() => setReady(true)).catch((error) => setLoadError(describeError(error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud]);

  // Salvamento: local (navegador) ou nuvem (só as diferenças, em fila)
  useEffect(() => {
    if (memberPortal) return;
    if (!cloud) {
      saveAppData(data);
      return;
    }
    if (!ready || data === synced.current) return;
    setSync("saving");
    const timer = window.setTimeout(() => {
      queue.current = queue.current.then(async () => {
        const target = latest.current;
        if (target === synced.current) return;
        try {
          await saveCloudChanges(synced.current, target);
          synced.current = target;
          setSync(latest.current === target ? "saved" : "saving");
        } catch (error) {
          setSyncError(describeError(error));
          try { await reload(); } catch { setSync("error"); }
        }
      });
    }, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, ready, cloud]);

  // Atualiza sozinho (quando não há alterações pendentes) para ver o que os outros lançaram
  useEffect(() => {
    if (!cloud || !ready || memberPortal) return;
    const refresh = () => {
      if (document.visibilityState === "visible" && latest.current === synced.current) {
        reload(true).catch(() => undefined);
      }
    };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud, ready]);

  const activeMembers = useMemo(
    () => data.members.filter((member) => member.active),
    [data.members],
  );

  const visibleMembers = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("pt-BR");
    return data.members
      .filter((member) => {
        if (filter === "active") return member.active;
        if (filter === "inactive") return !member.active;
        return true;
      })
      .filter((member) => member.name.toLocaleLowerCase("pt-BR").includes(normalizedSearch))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [data.members, filter, search]);

  function resetForm() {
    setName("");
    setRole(roles[0] ?? "");
    setEditingId(null);
    setShowForm(false);
  }

  function openNewForm() {
    setName("");
    setRole(roles[0] ?? "");
    setEditingId(null);
    setShowForm(true);
  }

  function openEditForm(member: TeamMember) {
    setName(member.name);
    setRole(member.role);
    setEditingId(member.id);
    setShowForm(true);
    setShowHistory(false);
  }

  function submitMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    if (editingId) {
      setData((current) => {
        const previous = current.members.find((member) => member.id === editingId);
        if (!previous) return current;
        const updated: TeamMember = {
          ...previous,
          name: cleanName,
          role,
          updatedAt: nowIso(),
        };
        const events: TeamHistoryEvent[] = [];
        if (previous.name !== cleanName) {
          events.push(historyEvent(previous, "updated", `Nome alterado de "${previous.name}" para "${cleanName}".`));
        }
        if (previous.role !== role) {
          events.push(historyEvent({ ...previous, name: cleanName }, "role_changed", `Função alterada de ${previous.role} para ${role}.`));
        }
        return {
          ...current,
          members: current.members.map((member) => member.id === editingId ? updated : member),
          teamHistory: [...(current.teamHistory ?? []), ...events],
        };
      });
    } else {
      const member: TeamMember = {
        id: crypto.randomUUID(),
        name: cleanName,
        role,
        active: true,
        createdAt: nowIso(),
      };
      setData((current) => ({
        ...current,
        members: [...current.members, member],
        teamHistory: [...(current.teamHistory ?? []), historyEvent(member, "created", `Cadastro criado como ${role}.`)],
      }));
    }
    resetForm();
  }

  function toggleMember(member: TeamMember) {
    const nextActive = !member.active;
    const action = nextActive ? "reactivated" : "deactivated";
    const details = nextActive ? "Integrante reativado." : "Integrante desativado.";
    const verb = nextActive ? "Reativar" : "Desativar";
    if (!window.confirm(`${verb} ${member.name}? ${nextActive ? "Ele voltará a aparecer na equipe ativa." : "Ele deixará de aparecer na equipe ativa, mas continuará no histórico."}`)) return;

    setData((current) => ({
      ...current,
      members: current.members.map((item) =>
        item.id === member.id
          ? { ...item, active: nextActive, updatedAt: nowIso(), deactivatedAt: nextActive ? undefined : nowIso() }
          : item,
      ),
      teamHistory: [...(current.teamHistory ?? []), historyEvent(member, action, details)],
    }));
  }

  function deleteMember(member: TeamMember) {
    if (memberHasMovements(data, member.id)) {
      window.alert(`${member.name} já tem lançamentos, fechamentos ou pagamentos registrados e não pode ser excluído.\n\nUse "Desativar" para tirar da equipe ativa preservando o histórico financeiro.`);
      return;
    }
    const confirmed = window.confirm(
      `Excluir definitivamente ${member.name}?\n\nEssa ação remove o cadastro da lista. O histórico de auditoria da exclusão será mantido. Só exclua se a pessoa não tiver lançamentos ou pagamentos associados.`,
    );
    if (!confirmed) return;

    setData((current) => ({
      ...current,
      members: current.members.filter((item) => item.id !== member.id),
      teamHistory: [...(current.teamHistory ?? []), historyEvent(member, "deleted", "Cadastro excluído definitivamente. Antes da implantação dos lançamentos financeiros, não havia movimentações vinculadas neste módulo.")],
    }));
    if (editingId === member.id) resetForm();
  }

  if (!ready) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          {loadError ? (
            <>
              <h2>Não foi possível carregar</h2>
              <p>{loadError}</p>
              <button className="primary-button" onClick={() => window.location.reload()}>Tentar de novo</button>
            </>
          ) : <p>Carregando dados…</p>}
        </div>
      </div>
    );
  }

  return (
    <AccessContext.Provider value={me}>
    <div className="app-shell">
      <a href="#mf-conteudo" className="mf-skip-link">Pular para o conteúdo</a>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><HardHat size={22} /></div>
          <div><strong>Meu Freela</strong><span>Versão {version}</span></div>
        </div>
        <div className="workspace-label">MENU PRINCIPAL</div>
        <nav>
          {navigation.filter((item) => memberPortal ? (item.id === "portal" || item.id === "schedule" || item.id === "my-payments" || item.id === "notifications") : (item.id !== "portal" && item.id !== "my-payments" && (!["access", "roles"].includes(item.id) || (cloud && canManageAccess(me))) && (item.id !== "establishments" || me.access === "creator") && (cloud || (item.id !== "audit" && item.id !== "notifications")))).map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${section === id ? "active" : ""}`} aria-current={section === id ? "page" : undefined} onClick={() => setSection(id)}>
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {cloud ? (
            <>
              <div className="local-status"><span className={`status-dot ${sync}`} /> {sync === "saving" ? "Salvando…" : sync === "error" ? "Erro ao sincronizar" : "Sincronizado na nuvem"}</div>
              <div className="user-chip"><strong>{me.email}</strong><span>{ACCESS_LABEL[me.access]}{me.establishment ? ` · ${me.establishment.name}` : ""}</span></div>
            </>
          ) : (
            <div className="local-status"><span className="status-dot" /> Dados salvos neste dispositivo</div>
          )}
          <button className="backup-button" onClick={() => exportBackup(data)}><ArrowDownToLine size={16} /> Exportar backup</button>
          {cloud && <button className="backup-button" onClick={signOut}><LogOut size={16} /> Sair</button>}
        </div>
      </aside>

      <main id="mf-conteudo" tabIndex={-1} className={`main-content ${staff ? "mf-admin-workspace" : ""}`}>
        <header className="topbar">
          <div><span className="eyebrow">CONTROLE DE FREELAS</span><h1>{navigation.find((item) => item.id === section)?.label}</h1></div>
          <div className="topbar-right"><label className="mf-theme-picker"><Palette size={16} aria-hidden="true" /><span className="mf-theme-caption">Tema</span><select aria-label="Tema visual" value={visualTheme} onChange={(event) => setVisualTheme(event.target.value as VisualTheme)}><option value="dark">Escuro</option><option value="snow">Neve</option><option value="sand">Areia</option></select></label><span className="date-chip"><CalendarDays size={15} /> {new Date().toLocaleDateString("pt-BR")}</span><div className="avatar" title={me.email}>{cloud && me.email ? me.email.slice(0, 2).toUpperCase() : "MF"}</div></div>
        </header>

        {syncError && (
          <div className="sync-error" role="alert">
            <span>{syncError}</span>
            <button className="icon-button" aria-label="Fechar aviso" onClick={() => setSyncError("")}><X size={16} /></button>
          </div>
        )}

        <Suspense fallback={<section className="content-card mf-loading" role="status" aria-live="polite">Carregando seção…</section>}>
        {section === "notifications" && cloud && <NotificationCenter />}
        {section === "audit" && cloud && !memberPortal && <OperationAudit />}

        {section === "portal" && memberPortal && <Portal me={me} goToSchedule={() => setSection("schedule")} goToPayments={() => setSection("my-payments")} />}

        {section === "my-payments" && memberPortal && (
          me.memberId ? (
            <section className="content-card">
              <div className="section-heading">
                <div><span className="eyebrow">ÁREA DO FREELANCER</span><h3>Meus pagamentos</h3><p className="muted">Confira seus pagamentos registrados, confirme recebimentos e solicite correções.</p></div>
              </div>
              <PaymentFollowUp memberId={me.memberId} />
            </section>
          ) : (
            <section className="content-card"><h3>Cadastro não vinculado</h3><p>Solicite ao dono o vínculo do seu login com um integrante da equipe.</p></section>
          )
        )}

        {section === "dashboard" && !memberPortal && <Dashboard data={data} setData={setData} />}

        {section === "team" && !memberPortal && (
          <section className="content-card mf-admin-team">
            <div className="section-heading team-heading">
              <div><span className="eyebrow">CADASTRO E ORGANIZAÇÃO</span><h3>Equipe cadastrada</h3><p className="muted">{activeMembers.length} integrante(s) ativo(s) · {data.members.length} cadastro(s) no total</p></div>
              {staff && <button className="primary-button" onClick={openNewForm}><Plus size={17} /> Novo integrante</button>}
            </div>

            <div className="mf-admin-team-overview" aria-label="Resumo da equipe">
              <div className="mf-admin-mini-metric"><span>Integrantes cadastrados</span><strong>{data.members.length}</strong><small>Equipe do estabelecimento</small></div>
              <div className="mf-admin-mini-metric"><span>Em atividade</span><strong>{activeMembers.length}</strong><small>Disponíveis para a operação</small></div>
              <div className="mf-admin-mini-metric"><span>Inativos</span><strong>{data.members.length - activeMembers.length}</strong><small>Histórico preservado</small></div>
            </div>
            <div className="team-tools">
              <div className="search-box"><Search size={16} /><input aria-label="Pesquisar funcionário" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar funcionário pelo nome..." /></div>
              <div className="team-filters" role="group" aria-label="Filtrar equipe">
                <button className={filter === "active" ? "selected" : ""} onClick={() => setFilter("active")}>Ativos ({activeMembers.length})</button>
                <button className={filter === "inactive" ? "selected" : ""} onClick={() => setFilter("inactive")}>Inativos ({data.members.length - activeMembers.length})</button>
                <button className={filter === "all" ? "selected" : ""} onClick={() => setFilter("all")}>Todos ({data.members.length})</button>
              </div>
            </div>

            {showForm && (
              <form className="member-form enhanced-form" onSubmit={submitMember}>
                <div className="form-title"><strong>{editingId ? "Editar integrante" : "Novo integrante"}</strong><button type="button" className="icon-button" aria-label="Fechar formulário" onClick={resetForm}><X size={17} /></button></div>
                <label>Nome completo<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: João Silva" required maxLength={80} /></label>
                <label>Função<select required value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="" disabled>Selecione…</option>{(role && !roles.includes(role) ? [role, ...roles] : roles).map((item) => <option key={item}>{item}</option>)}</select></label>
                <div className="form-actions"><button className="primary-button" type="submit">{editingId ? "Salvar alterações" : "Cadastrar integrante"}</button><button className="subtle-button" type="button" onClick={resetForm}>Cancelar</button></div>
              </form>
            )}

            {visibleMembers.length === 0 ? (
              <div className="empty-state"><Users size={34} /><strong>Nenhum funcionário encontrado</strong><p>{search ? "Tente outro nome ou altere o filtro selecionado." : "Não há integrantes nesta categoria."}</p>{staff && !search && filter === "active" && <button className="text-button" onClick={openNewForm}>Adicionar integrante</button>}</div>
            ) : (
              <div className="member-list">
                {visibleMembers.map((member) => (
                  <div className={`member-row enhanced-member-row ${!member.active ? "inactive" : ""}`} key={member.id}>
                    <div className="member-avatar">{member.name.slice(0, 1).toUpperCase()}</div>
                    <div className="member-info"><strong>{member.name}</strong><span>{member.role} · {member.active ? "Ativo" : "Inativo"}</span></div>
                    {staff && (
                    <div className="member-actions">
                      <button className="subtle-button" onClick={() => openEditForm(member)} title="Editar funcionário"><Pencil size={13} /> Editar</button>
                      <button className="subtle-button" onClick={() => toggleMember(member)} title={member.active ? "Desativar funcionário" : "Reativar funcionário"}>{member.active ? <UserRoundX size={13} /> : <RotateCcw size={13} />}{member.active ? "Desativar" : "Reativar"}</button>
                      <button className="danger-button" onClick={() => deleteMember(member)} title="Excluir cadastro"><Trash2 size={13} /> Excluir</button>
                    </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="history-footer" style={staff ? undefined : { display: "none" }}>
              <button className="history-toggle" onClick={() => setShowHistory((value) => !value)}><History size={15} /> {showHistory ? "Ocultar histórico" : "Ver histórico de alterações"} <span>{(data.teamHistory ?? []).length}</span></button>
            </div>
            {staff && showHistory && (
              <div className="team-history">
                {(data.teamHistory ?? []).length === 0 ? <p className="muted">Nenhuma alteração registrada ainda. Novos cadastros e mudanças serão registrados aqui.</p> : [...(data.teamHistory ?? [])].reverse().map((event) => (
                  <div className="history-item" key={event.id}>
                    <div><strong>{event.memberName}</strong><span>{event.details}</span></div>
                    <time>{new Date(event.createdAt).toLocaleString("pt-BR")}</time>
                  </div>
                ))}
              </div>
            )}
            <p className="team-note"><ShieldCheck size={14} /> Cadastros inativos ficam preservados. Exclua definitivamente apenas pessoas sem lançamentos financeiros associados.</p>
          </section>
        )}

        {section === "schedule" && <Schedule me={me} members={memberPortal ? [] : data.members} roles={roles} />}

        {section === "daily" && !memberPortal && <DailyEntry data={data} setData={setData} />}

        {section === "payments" && !memberPortal && <Payments data={data} setData={setData} />}

        {section === "reports" && !memberPortal && <Reports data={data} />}

        {rolesError && <p role="alert" className="sync-error">Funções da equipe: {rolesError}</p>}
        {resetNotice && <p role="status">Dados do estabelecimento limpos.</p>}
        {section === "roles" && cloud && canManageAccess(me) && <RoleSettings roles={jobRoles} refresh={loadRoles} />}
        {section === "access" && cloud && canManageAccess(me) && <AccessManager data={data} />}
        {section === "establishments" && me.access === "creator" && (
          <Establishments establishments={me.establishments ?? []} selected={me.establishment} signOut={signOut}
            beforeWorkspaceChange={async () => {
              await queue.current;
              if (latest.current !== synced.current) throw new Error("Aguarde a sincronização dos dados e tente novamente.");
            }} />
        )}
        <footer>Meu Freela <span>•</span> Versão {version}</footer>
        </Suspense>
      </main>
    </div>
    </AccessContext.Provider>
  );
}