import { useMemo, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { HiChevronDown } from "react-icons/hi2";
import { OrgBadge } from "@/components/layout/OrgSwitcher";
import Field from "@/components/tools/Field";
import ListHeader from "@/components/ui/ListHeader";
import ListWorkspace from "@/components/ui/ListWorkspace";
import AccessEditor, { AccessShortcuts, allowedCount, roleDefaults, type Access } from "@/components/users/AccessEditor";
import RolesPanel from "@/components/users/RolesPanel";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { USER_ROLE_LABELS } from "@/lib/constants";
import { apiError } from "@/lib/errors";
import { ALL_MODULE_KEYS } from "@/lib/modules";
import { resources } from "@/lib/resources";
import { getInitials } from "@/utils/format";
import type { OrgSummary, User, UserRole, UserRoleDef } from "@/types";
import { confirmDialog } from "@/components/ui/DialogHost";

/** Acesso da pessoa a uma empresa, no formulário. */
interface OrgAccess {
  enabled: boolean;
  role: UserRole;
  /** Função personalizada (null = função do sistema `role`). */
  roleId: string | null;
  access: Access;
}

interface UserDraft {
  name: string;
  email: string;
  password: string;
  isActive: boolean;
  /** Uma entrada por empresa que o administrador gerencia. */
  orgs: Record<string, OrgAccess>;
}

/** Valor do seletor de função: id da personalizada ou o papel do sistema. */
const roleValue = (item: Pick<OrgAccess, "role" | "roleId">) => item.roleId || item.role;

function roleName(item: OrgAccess, roles: UserRoleDef[]) {
  return roles.find((role) => role._id === roleValue(item))?.name || USER_ROLE_LABELS[item.role];
}

function summary(item: OrgAccess, roles: UserRoleDef[]) {
  if (item.role === "admin") return `${roleName(item, roles)} · acesso a tudo`;
  return `${roleName(item, roles)} · ${allowedCount(item.access)} de ${ALL_MODULE_KEYS.length} áreas`;
}

/** Acesso padrão de uma função (personalizada ou do sistema). */
function accessOf(role: UserRoleDef | undefined, fallback: UserRole): Access {
  if (!role) return roleDefaults(fallback);
  if (role.base === "admin") return roleDefaults("admin");
  return role.system ? roleDefaults(role.base) : { ...role.access };
}

export default function UsersPage() {
  const { user: me } = useAuth();
  // Empresas que eu administro: são as que posso liberar para a equipe.
  const managed = useMemo<OrgSummary[]>(() => (me?.orgs || []).filter((org) => org.role === "admin"), [me]);
  const router = useRouter();
  const tab = router.query.aba === "funcoes" ? "funcoes" : "usuarios";
  const setTab = (next: string) => void router.replace({ pathname: router.pathname, query: next === "funcoes" ? { aba: next } : {} }, undefined, { shallow: true });
  const { data: users, isLoading, error, reload } = useAsyncData(() => resources.users.list({ scope: "managed" }));
  // Funções (do sistema + personalizadas) de todas as empresas que administro.
  const { data: allRoles, isLoading: rolesLoading, error: rolesError, reload: reloadRoles } = useAsyncData(() => resources.roles.list({ scope: "managed" }));
  const rolesOf = (orgId: string) => (allRoles || []).filter((role) => role.orgId === orgId);
  const activeOrg = managed.find((org) => org._id === me?.orgId) || managed[0];
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<{ open: boolean; user: User | null }>({ open: false, user: null });
  const [form, setForm] = useState<UserDraft>({ name: "", email: "", password: "", isActive: true, orgs: {} });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users || [];
    return (users || []).filter((user) => user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term));
  }, [users, search]);

  function openCreate() {
    // Um cadastro só: a pessoa já entra em todas as empresas que eu administro.
    const orgs = Object.fromEntries(
      managed.map((org) => [org._id, { enabled: true, role: "seller" as UserRole, roleId: null, access: roleDefaults("seller") }]),
    );
    setForm({ name: "", email: "", password: "", isActive: true, orgs });
    setExpanded(null);
    setFormError("");
    setModal({ open: true, user: null });
  }

  function openEdit(user: User) {
    const orgs = Object.fromEntries(
      managed.map((org) => {
        const membership = user.memberships?.find((item) => item.orgId === org._id);
        return [
          org._id,
          membership
            ? { enabled: true, role: membership.role, roleId: membership.roleId || null, access: { ...roleDefaults(membership.role), ...membership.access } }
            : { enabled: false, role: "seller" as UserRole, roleId: null, access: roleDefaults("seller") },
        ];
      }),
    );
    setForm({ name: user.name, email: user.email, password: "", isActive: user.isActive, orgs });
    setExpanded(null);
    setFormError("");
    setModal({ open: true, user });
  }

  const patchOrg = (orgId: string, change: Partial<OrgAccess>) =>
    setForm((current) => ({ ...current, orgs: { ...current.orgs, [orgId]: { ...current.orgs[orgId], ...change } } }));

  /** Escolher a função preenche os acessos com o padrão dela (dá para ajustar depois). */
  function pickRole(orgId: string, value: string) {
    const role = rolesOf(orgId).find((item) => item._id === value);
    const base = (role?.base || value) as UserRole;
    patchOrg(orgId, { role: base, roleId: role && !role.system ? role._id : null, access: accessOf(role, base) });
  }

  /**
   * Copia a função e os acessos de uma empresa para todas as outras marcadas. Funções personalizadas
   * são de cada empresa: nas outras, usa a de mesmo nome (se não houver, a função do sistema em que se baseia).
   */
  function applyToAll(orgId: string) {
    setForm((current) => {
      const source = current.orgs[orgId];
      const sourceName = source.roleId ? rolesOf(orgId).find((role) => role._id === source.roleId)?.name : undefined;
      return {
        ...current,
        orgs: Object.fromEntries(
          Object.entries(current.orgs).map(([id, item]) => {
            if (!item.enabled) return [id, item];
            const match = sourceName ? rolesOf(id).find((role) => !role.system && role.name.toLowerCase() === sourceName.toLowerCase()) : undefined;
            return [id, { ...item, role: match ? match.base : source.role, roleId: match ? match._id : null, access: { ...source.access } }];
          }),
        ),
      };
    });
  }

  async function handleSave() {
    const selected = managed.filter((org) => form.orgs[org._id]?.enabled);
    const superAdmin = modal.user?.isSuperAdmin;
    if (!form.email.trim() || !form.name.trim()) return setFormError("Preencha nome e e-mail.");
    if (!superAdmin && !selected.length) return setFormError("Marque pelo menos uma empresa.");
    const empty = selected.find((org) => form.orgs[org._id].role !== "admin" && !allowedCount(form.orgs[org._id].access));
    if (!superAdmin && empty) return setFormError(`Em ${empty.name}, libere pelo menos uma área (ou desmarque a empresa).`);
    setIsSaving(true);
    setFormError("");
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password || undefined,
        isActive: form.isActive,
        ...(superAdmin ? {} : { memberships: selected.map((org) => ({ orgId: org._id, role: form.orgs[org._id].role, roleId: form.orgs[org._id].roleId, access: form.orgs[org._id].access })) }),
      };
      if (modal.user) await resources.users.update(modal.user._id, payload);
      else await resources.users.create(payload);
      setModal({ open: false, user: null });
      await reload();
    } catch (err) {
      setFormError(apiError(err, "Não foi possível salvar o usuário."));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(user: User) {
    if (
      !(await confirmDialog({
        title: `Remover ${user.name}?`,
        message:
          managed.length > 1
            ? "Ele perde o acesso a todas as suas empresas. Para tirar só de uma, use Editar e desmarque a empresa. Os registros dele continuam."
            : "Ele perde o acesso ao sistema. Os registros dele continuam.",
        confirmLabel: "Remover",
        danger: true,
      }))
    )
      return;
    await resources.users.remove(user._id);
    await reload();
  }

  const orgNames = (user: User) => {
    if (user.isSuperAdmin) return "Todas";
    const names = managed.filter((org) => user.memberships?.some((item) => item.orgId === org._id)).map((org) => org.name);
    return names.length === managed.length && managed.length > 1 ? `Todas (${names.length})` : names.join(", ") || "—";
  };

  /** Nome(s) da função nas empresas que administro. */
  const roleNames = (user: User) => {
    if (user.isSuperAdmin) return USER_ROLE_LABELS.admin;
    const names = (user.memberships || [])
      .filter((item) => managed.some((org) => org._id === item.orgId))
      .map((item) => item.roleName || USER_ROLE_LABELS[item.role]);
    return [...new Set(names)].join(", ") || user.roleName || USER_ROLE_LABELS[user.role];
  };

  async function reloadAll() {
    await Promise.all([reload(), reloadRoles()]);
  }

  const tabs = (
    <div role="tablist" className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-beige p-0.5 [scrollbar-width:none]">
      {[
        { value: "usuarios", label: "Usuários" },
        { value: "funcoes", label: "Funções" },
      ].map((item) => {
        const active = item.value === tab;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setTab(item.value)}
            className={`shrink-0 rounded-md px-2.5 py-1.5 text-[13px] font-semibold transition duration-150 sm:px-3 ${
              active ? "bg-surface text-charcoal shadow-soft" : "text-charcoal/55 hover:text-charcoal"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <Head>
        <title>Usuários | Noma</title>
      </Head>
      <ListHeader title="Usuários e acessos" actions={tabs} />
      {tab === "funcoes" ? (
        <RolesPanel
          roles={activeOrg ? rolesOf(activeOrg._id) : []}
          isLoading={rolesLoading}
          error={rolesError}
          orgName={managed.length > 1 ? activeOrg?.name : undefined}
          onChanged={reloadAll}
        />
      ) : (
        <ListWorkspace
          actionLabel="Inserir usuário"
          onAction={openCreate}
          countLabel={`${filtered.length} usuário${filtered.length === 1 ? "" : "s"}${managed.length > 1 ? ` nas suas ${managed.length} empresas` : ""}`}
          columns={["Nome", "E-mail", "Função", "Empresas", "Ações"]}
          emptyMessage="Nenhum usuário cadastrado."
          searchValue={search}
          onSearchChange={setSearch}
          isLoading={isLoading}
          error={error}
        >
          {filtered.length
            ? filtered.map((user: User) => (
                <tr key={user._id} className="border-t border-charcoal/5">
                  <td className="px-4 py-3 font-medium">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-tan/10 text-[11px] font-semibold text-tan">{getInitials(user.name)}</div>
                      <span>
                        {user.name}
                        {user.isSuperAdmin ? <span className="chip ml-2 bg-tan/10 text-tan">Administrador geral</span> : null}
                        {!user.isActive ? <span className="chip ml-2 bg-charcoal/[0.06] text-charcoal/50">Inativo</span> : null}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">{user.email}</td>
                  <td className="px-4 py-3 text-sm text-charcoal/80">{roleNames(user)}</td>
                  <td className="px-4 py-3 text-sm text-charcoal/65">{orgNames(user)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-3">
                      <button type="button" className="text-sm text-tan" onClick={() => openEdit(user)}>
                        Editar
                      </button>
                      {user._id !== me?._id && !user.isSuperAdmin ? (
                        <button type="button" className="text-sm text-burgundy" onClick={() => void handleDelete(user)}>
                          Remover
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            : null}
        </ListWorkspace>
      )}

      <Modal
        variant="drawer"
        open={modal.open}
        size="lg"
        title={modal.user ? "Editar usuário" : "Novo usuário"}
        description="Um cadastro só por pessoa: marque as empresas em que ela trabalha e ajuste o que pode acessar em cada uma."
        onClose={() => setModal({ open: false, user: null })}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModal({ open: false, user: null })}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={isSaving} onClick={() => void handleSave()}>
              {isSaving ? "Salvando..." : "Salvar"}
            </button>
          </>
        }
      >
        <form
          className="grid gap-4 pt-1 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSave();
          }}
        >
          <Field label="Nome">
            <input className="input-search" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="E-mail">
            <input className="input-search" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label={modal.user ? "Nova senha" : "Senha"} hint={modal.user ? "Deixe em branco para manter a atual." : "A pessoa pode trocar depois em Alterar senha."} full>
            <input className="input-search" type="password" value={form.password} autoComplete="new-password" onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          {modal.user && modal.user._id !== me?._id ? (
            <label className="flex items-center gap-2 text-sm font-semibold text-charcoal sm:col-span-2">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Usuário ativo (desmarque para bloquear o acesso a tudo)
            </label>
          ) : null}

          <div className="sm:col-span-2">
            <p className="mb-2 text-[13px] font-semibold text-charcoal">Empresas e acessos</p>
            {modal.user?.isSuperAdmin ? (
              <p className="rounded-lg bg-beige px-3 py-2 text-sm text-charcoal/60">O administrador geral é administrador em todas as empresas.</p>
            ) : (
              <ul className="grid gap-2">
                {managed.map((org) => {
                  const item = form.orgs[org._id];
                  if (!item) return null;
                  const open = expanded === org._id && item.enabled;
                  return (
                    <li key={org._id} className={`rounded-xl border transition ${item.enabled ? "border-tan/30 bg-tan/[0.03]" : "border-charcoal/10"}`}>
                      <div className="flex flex-wrap items-center gap-3 p-3">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input type="checkbox" checked={item.enabled} aria-label={`Acesso a ${org.name}`} onChange={(e) => patchOrg(org._id, { enabled: e.target.checked })} />
                          <OrgBadge org={org} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-charcoal">{org.name}</span>
                            <span className="block text-xs text-charcoal/55">{item.enabled ? summary(item, rolesOf(org._id)) : "Sem acesso a esta empresa"}</span>
                          </span>
                        </label>
                        {item.enabled ? (
                          <>
                            <div className="w-full sm:w-44">
                              <Select
                                value={roleValue(item)}
                                placeholder="Função"
                                onChange={(value) => pickRole(org._id, value)}
                                options={
                                  rolesOf(org._id).length
                                    ? rolesOf(org._id).map((role) => ({ value: role._id, label: role.name }))
                                    : (["admin", "manager", "seller"] as UserRole[]).map((role) => ({ value: role, label: USER_ROLE_LABELS[role] }))
                                }
                              />
                            </div>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-tan hover:underline"
                              aria-expanded={open}
                              onClick={() => setExpanded(open ? null : org._id)}
                            >
                              Acessos <HiChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                            </button>
                          </>
                        ) : null}
                      </div>
                      {open ? (
                        <div className="border-t border-charcoal/[0.06] p-3">
                          {item.role === "admin" ? (
                            <p className="rounded-lg bg-beige px-3 py-2 text-sm text-charcoal/60">Administradores têm acesso a todas as áreas e veem os registros de todos.</p>
                          ) : (
                            <>
                              <AccessShortcuts onChange={(access) => patchOrg(org._id, { access })} />
                              <AccessEditor value={item.access} onChange={(access) => patchOrg(org._id, { access })} />
                            </>
                          )}
                          {managed.length > 1 ? (
                            <button type="button" className="btn-secondary mt-3 !py-1.5 text-xs" onClick={() => applyToAll(org._id)}>
                              Usar esta função e estes acessos em todas as empresas marcadas
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {formError ? <p className="text-sm text-burgundy sm:col-span-2">{formError}</p> : null}
          <button type="submit" className="hidden" aria-hidden />
        </form>
      </Modal>
    </>
  );
}
