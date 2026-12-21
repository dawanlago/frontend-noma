import { useEffect, useState } from "react";
import EntityPicker from "@/components/base/EntityPicker";
import OptionSelect from "@/components/options/OptionSelect";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { projectsApi, type Project } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { tasksApi } from "@/lib/tasks";
import type { Lead, Task, User } from "@/types";
import { DURATION_OPTIONS } from "./TaskDetailModal";
import CompletionSpaceSelect from "./CompletionSpaceSelect";
import UserMultiSelect from "./UserMultiSelect";
import { ProjectBoardSwitch } from "./TaskBits";
import DateInput from "@/components/ui/DateInput";

type LinkKind = "none" | "lead" | "project";

interface TaskCreateModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (task: Task) => void;
  /** Valores iniciais (ex.: data escolhida, negociação ou projeto atual). */
  defaults?: Partial<{ title: string; dueDate: string; leadId: string; projectId: string }>;
}

interface FormState {
  title: string;
  type: string;
  dueDate: string;
  time: string;
  duration: string;
  ownerId: string;
  assigneeIds: string[];
  link: LinkKind;
  leadId: string;
  projectId: string;
  /** Vinculada a projeto: aparece como demanda no quadro do projeto (padrão: sim, como antes). */
  showOnBoard: boolean;
  /** Espaço que recebe a conclusão ("" = o do projeto). */
  completionSpace: string;
  notes: string;
}

function emptyForm(ownerId: string, defaults: TaskCreateModalProps["defaults"]): FormState {
  return {
    title: defaults?.title || "",
    type: "",
    dueDate: defaults?.dueDate || "",
    time: "",
    duration: "60",
    ownerId,
    assigneeIds: [],
    link: defaults?.projectId ? "project" : defaults?.leadId ? "lead" : "none",
    leadId: defaults?.leadId || "",
    projectId: defaults?.projectId || "",
    showOnBoard: true,
    completionSpace: "",
    notes: "",
  };
}

/** Nova atividade completa: os mesmos campos de quem cria pela negociação ou pelo projeto. */
export default function TaskCreateModal({ open, onClose, onCreated, defaults }: TaskCreateModalProps) {
  const { user, can } = useAuth();
  const [form, setForm] = useState<FormState>(() => emptyForm(user?._id || "", defaults));
  const [users, setUsers] = useState<User[]>([]);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const canCrm = can("crm");
  const canProjects = can("projetos");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(emptyForm(user?._id || "", defaults));
    resources.users
      .list()
      .then((list) => setUsers(list.filter((item) => item.isActive !== false)))
      .catch(() => setUsers([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?._id]);

  // Listas para vincular só quando a pessoa escolhe o tipo de vínculo.
  useEffect(() => {
    if (!open) return;
    if (form.link === "lead" && leads === null && canCrm) resources.leads.list().then(setLeads).catch(() => setLeads([]));
    if (form.link === "project" && projects === null && canProjects) projectsApi.list({ status: "active" }).then(setProjects).catch(() => setProjects([]));
  }, [open, form.link, leads, projects, canCrm, canProjects]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim()) {
      setError("Informe o título da atividade.");
      return;
    }
    if (form.link === "lead" && !form.leadId) {
      setError("Escolha a negociação ou desmarque o vínculo.");
      return;
    }
    if (form.link === "project" && !form.projectId) {
      setError("Escolha o projeto ou desmarque o vínculo.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await tasksApi.create({
        title: form.title.trim(),
        type: form.type,
        dueDate: form.dueDate,
        time: form.time,
        duration: Number(form.duration) || 60,
        ownerId: form.ownerId || user?._id,
        assigneeIds: form.assigneeIds.filter((id) => id !== form.ownerId),
        notes: form.notes,
        ...(form.completionSpace && !(form.completionSpace === "none" && form.link !== "project") ? { completionSpace: form.completionSpace } : {}),
        ...(form.link === "lead" ? { leadId: form.leadId } : {}),
        ...(form.link === "project" ? { projectId: form.projectId, hiddenFromProjectBoard: !form.showOnBoard } : {}),
      });
      onCreated(created);
    } catch (err) {
      setError(apiError(err, "Não foi possível criar a atividade."));
    } finally {
      setSaving(false);
    }
  }

  const linkOptions: { value: LinkKind; label: string }[] = [
    { value: "none", label: "Sem vínculo" },
    ...(canCrm ? [{ value: "lead" as const, label: "Negociação" }] : []),
    ...(canProjects ? [{ value: "project" as const, label: "Projeto" }] : []),
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      size="lg"
      title="Nova atividade"
      description="Tarefa, reunião ou compromisso: defina responsável, pessoas envolvidas e prazo."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="task-create-form" className="btn-primary" disabled={saving}>
            {saving ? "Criando…" : "Criar atividade"}
          </button>
        </>
      }
    >
      <form id="task-create-form" onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Título *" full>
            <input
              className="input-search"
              autoFocus
              value={form.title}
              placeholder="Ex.: Enviar roteiro para aprovação"
              onChange={(event) => set("title", event.target.value)}
            />
          </Field>
          <Field label="Tipo" group>
            <OptionSelect list="taskType" value={form.type} onChange={(value) => set("type", value)} emptyLabel="Sem tipo" />
          </Field>
          <Field label="Prazo">
            <DateInput className="input-search" aria-label="Prazo" value={form.dueDate} onChange={(value) => set("dueDate", value)} />
          </Field>
          <Field label="Hora">
            <DateInput type="time" className="input-search" aria-label="Hora" value={form.time} onChange={(value) => set("time", value)} />
          </Field>
          <Field label="Duração" group>
            <Select value={form.duration} onChange={(value) => set("duration", value)} options={DURATION_OPTIONS} />
          </Field>
          <Field label="Responsável" group full>
            <Select
              value={form.ownerId}
              onChange={(value) => setForm((current) => ({ ...current, ownerId: value, assigneeIds: current.assigneeIds.filter((id) => id !== value) }))}
              options={users.map((item) => ({ value: item._id, label: item._id === user?._id ? `${item.name} (eu)` : item.name }))}
            />
          </Field>
          <Field label="Membros" hint="Também veem a atividade nas listas deles e recebem aviso." group full>
            <UserMultiSelect users={users} value={form.assigneeIds} exclude={[form.ownerId]} onChange={(ids) => set("assigneeIds", ids)} />
          </Field>
          {linkOptions.length > 1 ? (
            <Field label="Vincular a" group full>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Vincular a">
                {linkOptions.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={form.link === item.value}
                    onClick={() => set("link", item.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${form.link === item.value ? "border-tan bg-tan/[0.08] text-tan" : "border-charcoal/[0.12] text-charcoal/60 hover:border-tan/40"}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {form.link === "lead" ? (
                <div className="mt-2">
                  <EntityPicker
                    items={(leads || []).map((lead) => ({ id: lead._id, label: lead.name, sublabel: lead.company || lead.contactName }))}
                    value={form.leadId}
                    onChange={(id) => set("leadId", id)}
                    placeholder={leads === null ? "Carregando negociações…" : "Buscar negociação"}
                    loading={leads === null}
                    showAvatar={false}
                  />
                </div>
              ) : null}
              {form.link === "project" ? (
                <div className="mt-2">
                  <Select
                    value={form.projectId}
                    onChange={(id) => set("projectId", id)}
                    placeholder={projects === null ? "Carregando projetos…" : projects.length ? "Escolha o projeto" : "Nenhum projeto ativo"}
                    options={(projects || []).map((project) => ({ value: project._id, label: project.clientName ? `${project.name} · ${project.clientName}` : project.name }))}
                  />
                  {form.projectId ? (
                    <div className="mt-3">
                      <ProjectBoardSwitch shown={form.showOnBoard} onChange={(shown) => set("showOnBoard", shown)} />
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-charcoal/50">Entra como demanda na primeira etapa do projeto.</p>
                  )}
                </div>
              ) : null}
            </Field>
          ) : null}
          <Field label="Espaço" hint="Recebe a mensagem quando a atividade for concluída." group full>
            <CompletionSpaceSelect
              value={form.completionSpace === "none" && form.link !== "project" ? "" : form.completionSpace}
              hasProject={form.link === "project"}
              onChange={(value) => set("completionSpace", value)}
            />
          </Field>
          <Field label="Descrição" full>
            <textarea
              className="input-search min-h-[96px] resize-y"
              placeholder="Detalhes, links, combinados…"
              value={form.notes}
              onChange={(event) => set("notes", event.target.value)}
            />
          </Field>
        </div>
        {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      </form>
    </Modal>
  );
}
