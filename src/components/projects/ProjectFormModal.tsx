import { useEffect, useState } from "react";
import EntityPicker from "@/components/base/EntityPicker";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import {
  DURATION_UNITS,
  PROJECT_KINDS,
  PROJECT_STATUSES,
  computeEndDate,
  durationLabel,
  projectsApi,
  type DurationUnit,
  type Project,
  type ProjectKind,
  type ProjectPayload,
  type ProjectPhase,
  type ProjectStatus,
} from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { Company, Contact, User } from "@/types";
import { formatDateOnly, maskCurrencyBRL, parseCurrencyBRL, todayISO } from "@/utils/format";
import PhasesEditor from "./PhasesEditor";

interface ProjectFormModalProps {
  open: boolean;
  /** Sem projeto = criação (etapas vêm do modelo padrão). */
  project?: Project | null;
  onClose: () => void;
  onSaved: (project: Project) => void;
}

interface FormState {
  name: string;
  contactId: string;
  companyId: string;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
  kind: ProjectKind;
  durationValue: string;
  durationUnit: DurationUnit;
  value: string;
  ownerId: string;
  supervisorId: string;
  phases: ProjectPhase[];
}

function toForm(project?: Project | null): FormState {
  return {
    name: project?.name || "",
    contactId: project?.contactId || "",
    companyId: project?.companyId || "",
    status: project?.status || "planejamento",
    startDate: project?.startDate || todayISO(),
    dueDate: project?.dueDate || "",
    kind: project?.kind || "unico",
    durationValue: project?.durationValue ? String(project.durationValue) : "",
    durationUnit: project?.durationUnit || (project?.kind === "recorrente" ? "meses" : "dias"),
    value: project?.value ? maskCurrencyBRL(project.value) : "",
    ownerId: project?.ownerId || "",
    supervisorId: project?.supervisorId || "",
    phases: project?.phases.map((phase) => ({ ...phase })) || [],
  };
}

export default function ProjectFormModal({ open, project, onClose, onSaved }: ProjectFormModalProps) {
  const { user, seesAll } = useAuth();
  const [form, setForm] = useState<FormState>(() => toForm(project));
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    const initial = toForm(project);
    if (!project) initial.ownerId = user?._id || "";
    setForm(initial);
    if (!project) void projectsApi.template().then((phases) => setForm((current) => ({ ...current, phases: phases.map((phase) => ({ ...phase, manualProgress: 0 })) })));
    void Promise.all([resources.contacts.list(), resources.companies.list(), resources.users.list()])
      .then(([contactList, companyList, userList]) => {
        setContacts(contactList);
        setCompanies(companyList);
        setUsers(userList.filter((item) => item.isActive !== false));
      })
      .catch(() => undefined);
  }, [open, project, user?._id]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      setError("Informe o nome do projeto.");
      return;
    }
    setSaving(true);
    setError("");
    const payload: ProjectPayload = {
      name: form.name.trim(),
      contactId: form.contactId,
      companyId: form.companyId,
      status: form.status,
      startDate: form.startDate,
      dueDate: form.dueDate,
      kind: form.kind,
      durationValue: Math.max(0, Math.round(Number(form.durationValue) || 0)),
      durationUnit: form.durationUnit,
      value: parseCurrencyBRL(form.value),
      supervisorId: form.supervisorId,
      phases: form.phases.filter((phase) => phase.name.trim()),
      ...(seesAll("projetos") && form.ownerId ? { ownerId: form.ownerId } : {}),
    };
    try {
      const saved = project ? await projectsApi.update(project._id, payload) : await projectsApi.create(payload);
      onSaved(saved);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o projeto."));
    } finally {
      setSaving(false);
    }
  }

  const userOptions = users.map((item) => ({ value: item._id, label: item.name }));
  const recurring = form.kind === "recorrente";
  const endDate = computeEndDate(form.startDate, Number(form.durationValue) || 0, form.durationUnit);

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      size="lg"
      title={project ? "Editar projeto" : "Novo projeto"}
      description="Cliente, prazos, responsável, supervisão e etapas."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="project-form" className="btn-primary" disabled={saving}>
            {saving ? "Salvando..." : project ? "Salvar" : "Criar projeto"}
          </button>
        </>
      }
    >
      <form id="project-form" onSubmit={submit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do projeto *" full>
            <input
              className="input-search"
              value={form.name}
              autoFocus
              placeholder="Ex.: Vídeo institucional 2027"
              onChange={(event) => set("name", event.target.value)}
            />
          </Field>
          <Field label="Contato" group>
            <EntityPicker
              items={contacts.map((contact) => ({ id: contact._id, label: contact.name, sublabel: contact.phone || contact.email, image: contact.photo }))}
              value={form.contactId}
              onChange={(contactId) => set("contactId", contactId)}
              placeholder="Buscar contato"
            />
          </Field>
          <Field label="Empresa" group>
            <EntityPicker
              items={companies.map((company) => ({ id: company._id, label: company.name, sublabel: company.taxId, image: company.logo }))}
              value={form.companyId}
              onChange={(companyId) => set("companyId", companyId)}
              placeholder="Buscar empresa"
              square
            />
          </Field>
          <Field label="Status" group>
            <Select value={form.status} onChange={(value) => set("status", value as ProjectStatus)} options={PROJECT_STATUSES} />
          </Field>
          <Field label="Valor" group>
            <MoneyInput value={form.value} onChange={(value) => set("value", value)} />
          </Field>
          <Field label="Tipo de projeto" group full>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de projeto">
              {PROJECT_KINDS.map((item) => {
                const active = form.kind === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        kind: item.value,
                        // Contrato recorrente costuma ser em meses.
                        durationUnit: item.value === "recorrente" && !current.durationValue ? "meses" : current.durationUnit,
                      }))
                    }
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${active ? "border-tan bg-tan/[0.08]" : "border-charcoal/[0.1] hover:border-tan/40"}`}
                  >
                    <span className={`block text-sm font-semibold ${active ? "text-tan" : "text-charcoal"}`}>{item.label}</span>
                    <span className="mt-0.5 block text-xs text-charcoal/55">
                      {item.value === "unico" ? "Entrega pontual, com prazo." : "Contrato com duração (ex.: 12 meses)."}
                    </span>
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Início">
            <input type="date" className="input-search" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} />
          </Field>
          <Field label={recurring ? "Duração do contrato" : "Duração prevista"} group>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                inputMode="numeric"
                className="input-search min-w-0 flex-1"
                aria-label={recurring ? "Duração do contrato" : "Duração prevista"}
                placeholder={recurring ? "Ex.: 12" : "Ex.: 30"}
                value={form.durationValue}
                onChange={(event) => set("durationValue", event.target.value)}
              />
              <div className="w-32 shrink-0">
                <Select value={form.durationUnit} onChange={(value) => set("durationUnit", value as DurationUnit)} options={DURATION_UNITS} />
              </div>
            </div>
            <span className="mt-1 block text-xs text-charcoal/50">
              {endDate
                ? `${durationLabel(Number(form.durationValue), form.durationUnit)} · ${recurring ? "contrato até" : "termina em"} ${formatDateOnly(endDate)}`
                : "Informe o início e a duração para calcular o fim."}
            </span>
          </Field>
          <Field label={recurring ? "Próxima entrega (opcional)" : "Prazo de entrega"}>
            <input type="date" className="input-search" value={form.dueDate} onChange={(event) => set("dueDate", event.target.value)} />
          </Field>
          {seesAll("projetos") ? (
            <Field label="Responsável" group>
              <Select value={form.ownerId} onChange={(value) => set("ownerId", value)} options={userOptions} />
            </Field>
          ) : null}
          <Field label="Supervisão" group>
            <Select
              value={form.supervisorId}
              onChange={(value) => set("supervisorId", value)}
              placeholder="Sem supervisão"
              options={[{ value: "", label: "Sem supervisão" }, ...userOptions]}
            />
          </Field>
        </div>
        <div>
          <p className="label-caps mb-2">Etapas</p>
          <PhasesEditor phases={form.phases} onChange={(phases) => set("phases", phases)} />
        </div>
        {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      </form>
    </Modal>
  );
}
