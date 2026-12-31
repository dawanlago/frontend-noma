import { useState } from "react";
import Head from "next/head";
import { HiOutlineBuildingOffice2, HiOutlineUser } from "react-icons/hi2";
import LogoUpload from "@/components/contracts/LogoUpload";
import { OrgBadge } from "@/components/layout/OrgSwitcher";
import SettingsHeader from "@/components/settings/SettingsHeader";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { MODULES } from "@/lib/modules";
import { resources } from "@/lib/resources";
import { normalizeHex } from "@/theme/appearance";
import type { ModuleKey, OrgKind, OrgSummary, OrgUsage } from "@/types";

/** Sempre ligado (sem ele não dá para mudar a própria configuração). */
const ALWAYS_ON: ModuleKey[] = ["configuracoes"];
/** Sugestão para pessoa física: rotina, finanças e projetos — sem a parte comercial. */
const PERSONAL_DEFAULTS: ModuleKey[] = ["atividades", "agenda", "anotacoes", "projetos", "financeiro", "configuracoes"];
const CHOOSABLE = MODULES.filter((item) => !ALWAYS_ON.includes(item.key));

const KIND_LABELS: Record<OrgKind, string> = { empresa: "Empresa", pessoal: "Pessoa física" };

interface Draft {
  name: string;
  logo: string;
  color: string;
  copyFrom: string;
  isActive: boolean;
  kind: OrgKind;
  modules: ModuleKey[];
}

interface Removing {
  org: OrgSummary;
  usage: OrgUsage | null;
  confirmName: string;
  confirmMembers: boolean;
  error: string;
}

function KindOption({ kind, checked, onSelect }: { kind: OrgKind; checked: boolean; onSelect: () => void }) {
  const Icon = kind === "empresa" ? HiOutlineBuildingOffice2 : HiOutlineUser;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
        checked ? "border-tan bg-tan/[0.08] ring-1 ring-tan" : "border-charcoal/[0.12] bg-surface hover:border-charcoal/25"
      }`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${checked ? "text-tan" : "text-charcoal/50"}`} />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-charcoal">{KIND_LABELS[kind]}</span>
        <span className="block text-xs text-charcoal/55">
          {kind === "empresa" ? "Estrutura completa: CRM, vendas, produção, base e financeiro." : "Espaço pessoal: você escolhe só os módulos que vai usar."}
        </span>
      </span>
    </button>
  );
}

/** Empresas do grupo: cada uma com dados, funis e financeiro separados (só o administrador geral). */
export default function OrganizationsPage() {
  const { user, switchOrg } = useAuth();
  const { data, isLoading, error, reload } = useAsyncData(() => resources.orgs.list());
  const [editing, setEditing] = useState<{ org: OrgSummary | null; draft: Draft } | null>(null);
  const [removing, setRemoving] = useState<Removing | null>(null);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const orgs = data || [];

  if (user && !user.isSuperAdmin) return <p className="card p-6 text-sm text-charcoal/60">Só o administrador geral gerencia as empresas.</p>;

  function openNew() {
    setFormError("");
    setEditing({ org: null, draft: { name: "", logo: "", color: "", copyFrom: user?.orgId || "", isActive: true, kind: "empresa", modules: PERSONAL_DEFAULTS } });
  }

  function openEdit(org: OrgSummary) {
    setFormError("");
    const kind = org.kind || "empresa";
    setEditing({
      org,
      draft: {
        name: org.name,
        logo: org.logo || "",
        color: org.color || "",
        copyFrom: "",
        isActive: org.isActive !== false,
        kind,
        modules: kind === "pessoal" && org.modules?.length ? org.modules : PERSONAL_DEFAULTS,
      },
    });
  }

  async function openRemove(org: OrgSummary) {
    setRemoving({ org, usage: null, confirmName: "", confirmMembers: false, error: "" });
    try {
      const usage = await resources.orgs.usage(org._id);
      setRemoving((current) => (current && current.org._id === org._id ? { ...current, usage } : current));
    } catch (err) {
      setRemoving((current) => (current ? { ...current, error: apiError(err, "Não foi possível excluir esta empresa.") } : current));
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    setBusy(true);
    try {
      await resources.orgs.remove(removing.org._id, { confirmName: removing.confirmName.trim(), confirmMembers: removing.confirmMembers });
      const wasActive = removing.org._id === user?.orgId;
      setRemoving(null);
      if (wasActive) {
        // A empresa aberta sumiu: entra na próxima ativa.
        const next = orgs.find((org) => org._id !== removing.org._id && org.isActive !== false);
        if (next) switchOrg(next._id);
        return;
      }
      await reload();
    } catch (err) {
      setRemoving((current) => (current ? { ...current, error: apiError(err, "Não foi possível excluir a empresa.") } : current));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!editing) return;
    const { org, draft } = editing;
    const color = draft.color.trim() ? normalizeHex(draft.color) : "";
    if (!draft.name.trim()) return setFormError("Informe o nome.");
    if (draft.color.trim() && !color) return setFormError("Cor inválida: use o formato #RRGGBB.");
    if (draft.kind === "pessoal" && !draft.modules.some((key) => !ALWAYS_ON.includes(key))) return setFormError("Escolha pelo menos um módulo.");
    const modules = draft.kind === "pessoal" ? draft.modules : undefined;
    setBusy(true);
    setFormError("");
    try {
      if (org) {
        await resources.orgs.update(org._id, { name: draft.name.trim(), logo: draft.logo, color, isActive: draft.isActive, kind: draft.kind, modules });
        setEditing(null);
        // Mudou os módulos da conta aberta: recarrega para o menu acompanhar.
        if (org._id === user?.orgId && (draft.kind !== (org.kind || "empresa") || draft.kind === "pessoal")) {
          switchOrg(org._id);
          return;
        }
      } else {
        await resources.orgs.create({ name: draft.name.trim(), logo: draft.logo, color, copyFrom: draft.copyFrom || undefined, kind: draft.kind, modules });
        setEditing(null);
      }
      await reload();
    } catch (err) {
      setFormError(apiError(err, "Não foi possível salvar."));
    } finally {
      setBusy(false);
    }
  }

  const patch = (change: Partial<Draft>) => setEditing((current) => (current ? { ...current, draft: { ...current.draft, ...change } } : current));
  const toggleModule = (key: ModuleKey) =>
    setEditing((current) => {
      if (!current) return current;
      const has = current.draft.modules.includes(key);
      return { ...current, draft: { ...current.draft, modules: has ? current.draft.modules.filter((item) => item !== key) : [...current.draft.modules, key] } };
    });

  const otherActive = orgs.filter((org) => org.isActive !== false).length > 1;
  const nameMatches = Boolean(removing && removing.confirmName.trim() === removing.org.name);
  const needsMembers = Boolean(removing?.usage?.members.length);
  const canDelete = Boolean(removing?.usage) && nameMatches && (!needsMembers || removing?.confirmMembers) && !busy;

  return (
    <>
      <Head>
        <title>Empresas do grupo | Configurações | Noma</title>
      </Head>
      <SettingsHeader
        title="Empresas do grupo"
        description="Cada empresa (ou espaço de pessoa física) tem seus próprios contatos, funis, negociações, propostas e financeiro. Os acessos de cada pessoa são definidos por empresa, em Usuários."
        actions={
          <button type="button" className="btn-primary" onClick={openNew}>
            Nova conta
          </button>
        }
      />
      {error ? <p className="mb-4 rounded-lg bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{error}</p> : null}
      <section className="card divide-y divide-charcoal/[0.06]">
        {isLoading && !data ? <div className="skeleton m-5 h-16" /> : null}
        {orgs.map((org) => {
          const active = org._id === user?.orgId;
          const personal = org.kind === "pessoal";
          return (
            <div key={org._id} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <OrgBadge org={org} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-semibold text-charcoal">{org.name}</span>
                  <span className="shrink-0 rounded-full border border-charcoal/[0.12] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-charcoal/55">
                    {KIND_LABELS[org.kind || "empresa"]}
                  </span>
                </p>
                <p className="text-xs text-charcoal/50">
                  {org.isActive === false ? "Inativa — ninguém consegue abrir" : active ? "Você está nesta conta" : "Ativa"}
                  {personal ? ` · ${(org.modules || []).filter((key) => !ALWAYS_ON.includes(key)).length} módulos ligados` : ""}
                </p>
              </div>
              {!active && org.isActive !== false ? (
                <button type="button" className="btn-secondary" onClick={() => switchOrg(org._id)}>
                  Abrir
                </button>
              ) : null}
              <button type="button" className="btn-secondary" onClick={() => openEdit(org)}>
                Editar
              </button>
            </div>
          );
        })}
      </section>

      <Modal
        open={Boolean(editing)}
        title={editing?.org ? "Editar conta" : "Nova conta"}
        description={editing?.org ? undefined : "A conta nasce vazia de contatos, negociações e financeiro. Você entra nela como administrador."}
        onClose={() => setEditing(null)}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>
              {busy ? "Salvando..." : editing?.org ? "Salvar" : "Criar conta"}
            </button>
          </>
        }
      >
        {editing ? (
          <div className="grid gap-4 pt-1">
            <Field label="Tipo" group>
              <div role="radiogroup" aria-label="Tipo de conta" className="grid gap-2 sm:grid-cols-2">
                {(["empresa", "pessoal"] as OrgKind[]).map((kind) => (
                  <KindOption key={kind} kind={kind} checked={editing.draft.kind === kind} onSelect={() => patch({ kind })} />
                ))}
              </div>
            </Field>
            <Field label="Nome">
              <input
                className="input-search"
                autoFocus
                value={editing.draft.name}
                placeholder={editing.draft.kind === "pessoal" ? "Ex.: Pessoal — Ana" : "Ex.: Brava"}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </Field>
            {editing.draft.kind === "pessoal" ? (
              <Field label="Módulos ativos" hint="Só os módulos marcados aparecem no menu desta conta. Dá para mudar depois." group>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {CHOOSABLE.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-charcoal/[0.08] px-3 py-2 transition hover:border-charcoal/20"
                    >
                      <input type="checkbox" className="mt-0.5" checked={editing.draft.modules.includes(item.key)} onChange={() => toggleModule(item.key)} />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-charcoal">{item.label}</span>
                        <span className="block text-[11.5px] leading-snug text-charcoal/50">{item.description}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <button type="button" className="btn-ghost h-8 w-auto whitespace-nowrap px-3" onClick={() => patch({ modules: PERSONAL_DEFAULTS })}>
                    Usar sugestão
                  </button>
                  <button type="button" className="btn-ghost h-8 w-auto whitespace-nowrap px-3" onClick={() => patch({ modules: MODULES.map((item) => item.key) })}>
                    Marcar todos
                  </button>
                </div>
              </Field>
            ) : null}
            <Field label="Logo" hint="Opcional. Aparece no seletor de empresas." group>
              <LogoUpload folder="marca" value={editing.draft.logo} onChange={(logo) => patch({ logo })} />
            </Field>
            <Field label="Cor" hint="Usada quando não há logo.">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Seletor de cor"
                  className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-charcoal/15 bg-surface p-1"
                  value={normalizeHex(editing.draft.color) || "#0a74f0"}
                  onChange={(e) => patch({ color: e.target.value })}
                />
                <input className="input-search font-mono uppercase" value={editing.draft.color} maxLength={7} placeholder="#C8102E" aria-label="Cor em hexadecimal" onChange={(e) => patch({ color: e.target.value })} />
              </div>
            </Field>
            {editing.org ? (
              <label className="flex items-center gap-2 text-sm font-semibold text-charcoal">
                <input type="checkbox" checked={editing.draft.isActive} onChange={(e) => patch({ isActive: e.target.checked })} />
                Conta ativa (desmarque para esconder de todos, sem apagar os dados)
              </label>
            ) : (
              <Field label="Começar com a configuração de" hint="Copia funis, listas de opções, campos personalizados e etiquetas. Contatos, negociações e financeiro não são copiados.">
                <Select
                  value={editing.draft.copyFrom}
                  onChange={(copyFrom) => patch({ copyFrom })}
                  options={[{ value: "", label: "Nenhuma (configuração padrão)" }, ...orgs.map((org) => ({ value: org._id, label: org.name }))]}
                />
              </Field>
            )}
            {editing.org && !editing.org.isPrimary ? (
              <div className="rounded-xl border border-burgundy/25 bg-burgundy/[0.04] p-3">
                <p className="text-sm font-semibold text-burgundy">Excluir conta</p>
                <p className="mt-0.5 text-xs text-charcoal/60">
                  Apaga de vez a conta e todos os dados dela (contatos, negociações, financeiro, projetos, anotações...). Para só esconder, desmarque &quot;Conta ativa&quot;.
                </p>
                <button
                  type="button"
                  className="btn-danger mt-2 h-9 px-4"
                  disabled={!otherActive}
                  title={otherActive ? undefined : "É a única conta ativa"}
                  onClick={() => {
                    const org = editing.org!;
                    setEditing(null);
                    void openRemove(org);
                  }}
                >
                  Excluir...
                </button>
                {!otherActive ? <p className="mt-1 text-xs text-charcoal/50">É a única conta ativa: crie ou reative outra antes de excluir.</p> : null}
              </div>
            ) : null}
            {formError ? <p className="text-sm text-burgundy">{formError}</p> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(removing)}
        title={`Excluir "${removing?.org.name || ""}"?`}
        description="Esta ação não pode ser desfeita."
        onClose={() => setRemoving(null)}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setRemoving(null)}>
              Cancelar
            </button>
            <button type="button" className="btn-danger" disabled={!canDelete} onClick={() => void confirmRemove()}>
              {busy ? "Excluindo..." : "Excluir definitivamente"}
            </button>
          </>
        }
      >
        {removing ? (
          <div className="grid gap-4 pt-1 text-sm text-charcoal/75">
            {!removing.usage && !removing.error ? <div className="skeleton h-14" /> : null}
            {removing.usage ? (
              <>
                <p>
                  {removing.usage.total
                    ? `Serão apagados ${removing.usage.total.toLocaleString("pt-BR")} registros desta conta (contatos, negociações, financeiro, projetos, anotações, configurações...).`
                    : "A conta não tem registros além da configuração."}
                </p>
                {removing.usage.members.length ? (
                  <div className="rounded-xl border border-burgundy/25 bg-burgundy/[0.04] p-3">
                    <p className="font-semibold text-burgundy">
                      {removing.usage.members.length === 1 ? "1 pessoa usa esta conta" : `${removing.usage.members.length} pessoas usam esta conta`} e vai perder o acesso:
                    </p>
                    <ul className="mt-1.5 grid gap-0.5 text-xs">
                      {removing.usage.members.slice(0, 8).map((member) => (
                        <li key={member._id}>
                          {member.name} <span className="text-charcoal/50">({member.email})</span>
                          {member.onlyOrg ? <span className="text-burgundy"> — fica sem nenhuma empresa</span> : null}
                        </li>
                      ))}
                      {removing.usage.members.length > 8 ? <li className="text-charcoal/50">e mais {removing.usage.members.length - 8}...</li> : null}
                    </ul>
                    <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-charcoal">
                      <input type="checkbox" checked={removing.confirmMembers} onChange={(e) => setRemoving({ ...removing, confirmMembers: e.target.checked })} />
                      Entendo que essas pessoas vão perder o acesso
                    </label>
                  </div>
                ) : null}
                <Field label={`Digite "${removing.org.name}" para confirmar`}>
                  <input
                    className="input-search"
                    autoFocus
                    value={removing.confirmName}
                    autoComplete="off"
                    aria-label="Nome da conta para confirmar"
                    onChange={(e) => setRemoving({ ...removing, confirmName: e.target.value, error: "" })}
                  />
                </Field>
              </>
            ) : null}
            {removing.error ? <p className="text-sm text-burgundy">{removing.error}</p> : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
