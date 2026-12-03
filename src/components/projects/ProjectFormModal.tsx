import { useEffect, useState } from "react";
import EntityPicker from "@/components/base/EntityPicker";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { PROJECT_STATUSES, projectsApi, type Project, type ProjectPayload, type ProjectPhase, type ProjectStatus } from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { Company, Contact, User } from "@/types";
import { maskCurrencyBRL, parseCurrencyBRL, todayISO } from "@/utils/format";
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
          <Field label="Início">
            <input type="date" className="input-search" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} />
          </Field>
          <Field label="Prazo de entrega">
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
