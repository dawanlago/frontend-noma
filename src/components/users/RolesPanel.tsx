import { useState } from "react";
import Field from "@/components/tools/Field";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { USER_ROLE_LABELS } from "@/lib/constants";
import { apiError } from "@/lib/errors";
import { ALL_MODULE_KEYS } from "@/lib/modules";
import { resources } from "@/lib/resources";
import type { UserRole, UserRoleDef } from "@/types";
import AccessEditor, { AccessShortcuts, allowedCount, everything, roleDefaults, type Access } from "./AccessEditor";

const BASE_OPTIONS = [
  { value: "seller", label: "Vendedor — vê só o que criou" },
  { value: "manager", label: "Gestor — vê só o que criou" },
  { value: "admin", label: "Administrador — acesso a tudo" },
];

interface RoleDraft {
  name: string;
  description: string;
  base: UserRole;
  access: Access;
}

const emptyDraft = (): RoleDraft => ({ name: "", description: "", base: "seller", access: everything("none") });

interface RolesPanelProps {
  roles: UserRoleDef[];
  isLoading: boolean;
  error?: string;
  orgName?: string;
  /** Recarrega funções e usuários depois de uma mudança. */
  onChanged: () => Promise<void> | void;
}

/** Funções da empresa ativa: as 3 do sistema e as personalizadas (Comercial, Financeiro...). */
export default function RolesPanel({ roles, isLoading, error, orgName, onChanged }: RolesPanelProps) {
  const [editing, setEditing] = useState<{ open: boolean; role: UserRoleDef | null }>({ open: false, role: null });
  const [draft, setDraft] = useState<RoleDraft>(emptyDraft);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [removing, setRemoving] = useState<UserRoleDef | null>(null);
  const [reassignTo, setReassignTo] = useState("");
  const [removeError, setRemoveError] = useState("");

  function openCreate() {
    setDraft(emptyDraft());
    setFormError("");
    setEditing({ open: true, role: null });
  }

  function openEdit(role: UserRoleDef) {
    setDraft({ name: role.name, description: role.description, base: role.base, access: { ...role.access } });
    setFormError("");
    setEditing({ open: true, role });
  }

  async function handleSave() {
    if (!draft.name.trim()) return setFormError("Dê um nome para a função.");
    if (draft.base !== "admin" && !allowedCount(draft.access)) return setFormError("Libere pelo menos uma área para esta função.");
    setIsSaving(true);
    setFormError("");
    try {
      const payload = { name: draft.name.trim(), description: draft.description.trim(), base: draft.base, access: draft.access };
      if (editing.role) await resources.roles.update(editing.role._id, payload);
      else await resources.roles.create(payload);
      setEditing({ open: false, role: null });
      await onChanged();
    } catch (err) {
      setFormError(apiError(err, "Não foi possível salvar a função."));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRemove(role: UserRoleDef) {
    if (role.members) {
      setRemoving(role);
      setReassignTo("");
      setRemoveError("");
      return;
    }
    if (!(await confirmDialog({ title: `Excluir a função ${role.name}?`, message: "Ninguém usa esta função no momento.", confirmLabel: "Excluir", danger: true }))) return;
    try {
      await resources.roles.remove(role._id);
      await onChanged();
    } catch (err) {
      setRemoving(role);
      setRemoveError(apiError(err, "Não foi possível excluir a função."));
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    if (!reassignTo) return setRemoveError("Escolha a função que essas pessoas vão passar a ter.");
    setIsSaving(true);
    setRemoveError("");
    try {
      await resources.roles.remove(removing._id, reassignTo);
      setRemoving(null);
      await onChanged();
    } catch (err) {
      setRemoveError(apiError(err, "Não foi possível excluir a função."));
    } finally {
      setIsSaving(false);
    }
  }

  const areas = (role: UserRoleDef) =>
    role.base === "admin" ? "Acesso a tudo" : `${allowedCount(role.access)} de ${ALL_MODULE_KEYS.length} áreas`;

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-charcoal/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-charcoal/60">
          Crie funções como <strong className="font-semibold text-charcoal">Comercial</strong> ou <strong className="font-semibold text-charcoal">Financeiro</strong> com os acessos de cada
          uma{orgName ? ` em ${orgName}` : ""}. Ao escolher a função no cadastro do usuário, os acessos já vêm preenchidos.
        </p>
        <button type="button" className="btn-primary shrink-0" onClick={openCreate}>
          Nova função
        </button>
      </div>
      {error ? <p className="px-4 py-3 text-sm text-burgundy">{error}</p> : null}
      {isLoading ? (
        <div className="grid gap-2 p-4">
          <div className="skeleton h-14" />
          <div className="skeleton h-14" />
          <div className="skeleton h-14" />
        </div>
      ) : (
        <ul className="divide-y divide-charcoal/[0.06]">
          {roles.map((role) => (
            <li key={role._id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-charcoal">
                  {role.name}
                  {role.system ? <span className="chip bg-charcoal/[0.06] text-charcoal/55">Função do sistema</span> : null}
                  {!role.system && role.base === "admin" ? <span className="chip bg-tan/10 text-tan">Administrador</span> : null}
                </p>
                {role.description ? <p className="mt-0.5 text-xs text-charcoal/55">{role.description}</p> : null}
                <p className="mt-0.5 text-xs text-charcoal/45">
                  {areas(role)}
                  {!role.system ? ` · baseada em ${USER_ROLE_LABELS[role.base]}` : ""} · {role.members} usuário{role.members === 1 ? "" : "s"}
                </p>
              </div>
              {!role.system ? (
                <div className="flex shrink-0 gap-3">
                  <button type="button" className="text-sm text-tan" onClick={() => openEdit(role)}>
                    Editar
                  </button>
                  <button type="button" className="text-sm text-burgundy" onClick={() => void handleRemove(role)}>
                    Excluir
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Modal
        variant="drawer"
        size="lg"
        open={editing.open}
        title={editing.role ? `Editar função ${editing.role.name}` : "Nova função"}
        description="Os acessos da função valem para quem tem esta função. No cadastro de cada usuário ainda dá para ajustar só para ele."
        onClose={() => setEditing({ open: false, role: null })}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setEditing({ open: false, role: null })}>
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
            <input className="input-search" value={draft.name} maxLength={60} placeholder="Ex.: Financeiro" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <Field label="Baseada em" hint="Só a base Administrador gerencia usuários e vê os registros de todos.">
            <Select
              value={draft.base}
              onChange={(base) =>
                setDraft({ ...draft, base: base as UserRole, access: base === "admin" ? everything("all") : draft.base === "admin" ? roleDefaults(base as UserRole) : draft.access })
              }
              options={BASE_OPTIONS}
            />
          </Field>
          <Field label="Descrição" full>
            <input className="input-search" value={draft.description} maxLength={240} placeholder="Opcional" onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-2 text-[13px] font-semibold text-charcoal">Acessos da função</p>
            {draft.base === "admin" ? (
              <p className="rounded-lg bg-beige px-3 py-2 text-sm text-charcoal/60">Funções com base Administrador têm acesso a todas as áreas e veem os registros de todos.</p>
            ) : (
              <>
                <AccessShortcuts onChange={(access) => setDraft({ ...draft, access })} />
                <AccessEditor value={draft.access} onChange={(access) => setDraft({ ...draft, access })} />
              </>
            )}
          </div>
          {formError ? <p className="text-sm text-burgundy sm:col-span-2">{formError}</p> : null}
          <button type="submit" className="hidden" aria-hidden />
        </form>
      </Modal>

      <Modal
        open={Boolean(removing)}
        title={removing ? `Excluir a função ${removing.name}` : "Excluir função"}
        description={
          removing
            ? `${removing.members} usuário${removing.members === 1 ? " usa" : "s usam"} esta função. Escolha a função que ${removing.members === 1 ? "ele vai" : "eles vão"} passar a ter (com os acessos padrão dela).`
            : undefined
        }
        onClose={() => setRemoving(null)}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setRemoving(null)}>
              Cancelar
            </button>
            <button type="button" className="btn-danger" disabled={isSaving} onClick={() => void confirmRemove()}>
              {isSaving ? "Excluindo..." : "Excluir"}
            </button>
          </>
        }
      >
        <Field label="Nova função">
          <Select
            value={reassignTo}
            placeholder="Escolha a função"
            onChange={setReassignTo}
            options={roles.filter((role) => role._id !== removing?._id).map((role) => ({ value: role._id, label: role.name }))}
          />
        </Field>
        {removeError ? <p className="mt-3 text-sm text-burgundy">{removeError}</p> : null}
      </Modal>
    </div>
  );
}
