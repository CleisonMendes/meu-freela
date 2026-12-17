import { createContext, useContext } from "react";

export type AccessLevel = "creator" | "owner" | "manager" | "member";

export type Establishment = { id: string; name: string };

export interface Me {
  establishments?: Establishment[];
  establishment?: Establishment;
  access: AccessLevel;
  /** Cadastro de equipe ligado ao login (só para integrantes com login). */
  memberId: string | null;
  email: string;
}

export const ACCESS_LABEL: Record<AccessLevel, string> = {
  creator: "Criador",
  owner: "Dono",
  manager: "Administrador local",
  member: "Integrante",
};

/** No modo local (sem nuvem) quem usa o app é o dono. */
export const AccessContext = createContext<Me>({ access: "owner", memberId: null, email: "" });

export const useMe = () => useContext(AccessContext);

/** Dono e gerentes: fecham o dia, confirmam pagamentos de qualquer um e editam a equipe. */
export const isStaff = (me: Me) => me.access !== "member";

/** Integrante só edita o que é dele; dono e gerentes editam tudo. */
export const canEditMember = (me: Me, memberId: string) => isStaff(me) || me.memberId === memberId;
export const canManageAccess = (me: Me) => me.access === "owner" || me.access === "creator";
