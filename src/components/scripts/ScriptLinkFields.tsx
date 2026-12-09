import { useMemo, useState } from "react";
import Link from "next/link";
import EntityPicker, { type PickerItem } from "@/components/base/EntityPicker";
import Field from "@/components/tools/Field";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { projectsApi, type Project, type ProjectTask } from "@/lib/projects";
import { resources } from "@/lib/resources";
import type { ScriptData } from "@/lib/scripts/model";

interface ScriptLinkFieldsProps {
  scriptId: string;
  data: ScriptData;
  patch: (value: Partial<ScriptData>) => void;
}

const STATUS_LABEL: Record<string, string> = {
  planejamento: "Planejamento",
  em_andamento: "Em andamento",
  pausado: "Pausado",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/**
 * Vínculos do roteiro: cliente da base (contato ou empresa), projeto e demanda do projeto.
 * Ao escolher um projeto, o roteiro vira o "Roteiro" do projeto (e da demanda escolhida).
 */
export default function ScriptLinkFields({ scriptId, data, patch }: ScriptLinkFieldsProps) {
  // Sem acesso a algum módulo (ex.: contatos ou projetos), o seletor só fica vazio.
  const people = useAsyncData(() => Promise.all([resources.contacts.list().catch(() => []), resources.companies.list().catch(() => [])]), []);
  const projects = useAsyncData(() => projectsApi.list().catch(() => [] as Project[]), []);
  const tasks = useAsyncData(
    () => (data.projectId ? projectsApi.get(data.projectId).then((project) => project.tasks.filter((task) => !task.isTemplate)) : Promise.resolve([] as ProjectTask[])),
    [data.projectId],
  );
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const clientItems = useMemo<PickerItem[]>(() => {
    const [contacts = [], companies = []] = people.data || [];
    return [
      ...companies.map((company) => ({ id: `company:${company._id}`, label: company.name, sublabel: "Empresa", image: company.logo })),
      ...contacts.map((contact) => ({ id: `contact:${contact._id}`, label: contact.name, sublabel: contact.jobRole ? `Contato · ${contact.jobRole}` : "Contato", image: contact.photo })),
    ];
  }, [people.data]);
  const clientValue = data.companyId ? `company:${data.companyId}` : data.contactId ? `contact:${data.contactId}` : "";
  const linkedClient = clientItems.find((item) => item.id === clientValue);
  // Roteiro antigo só com o nome digitado: sugere o cadastro com o mesmo nome.
  const suggestion = !clientValue && data.client.trim() ? clientItems.find((item) => fold(item.label) === fold(data.client)) : undefined;

  const projectItems = useMemo<PickerItem[]>(
    () =>
      (projects.data || []).map((project) => ({
        id: project._id,
        label: project.name,
        sublabel: [project.clientName, STATUS_LABEL[project.status] || ""].filter(Boolean).join(" · "),
      })),
    [projects.data],
  );
  const project = (projects.data || []).find((item) => item._id === data.projectId);
  const taskItems = useMemo<PickerItem[]>(() => (tasks.data || []).map((task) => ({ id: task._id, label: task.title })), [tasks.data]);

  function pickClient(value: string) {
    const [kind, id] = value.split(":");
    const item = clientItems.find((entry) => entry.id === value);
    if (!value || !item) {
      // Desvincula, mas mantém o nome digitado para não perder a informação.
      patch({ contactId: "", companyId: "" });
      return;
    }
    patch({ contactId: kind === "contact" ? id : "", companyId: kind === "company" ? id : "", client: item.label });
  }

  /** Roteiro do projeto: liga este; se havia outro, pergunta antes de trocar. */
  async function linkProjectScript(projectId: string) {
    const target = await projectsApi.get(projectId);
    if (target.scriptId === scriptId) return "";
    if (target.scriptId) {
      const replace = await confirmDialog({
        title: "Trocar o roteiro do projeto?",
        message: `O projeto “${target.name}” já tem o roteiro “${target.script?.title || "outro roteiro"}”. Usar este no lugar? (Este roteiro fica vinculado ao projeto de qualquer forma.)`,
        confirmLabel: "Usar este roteiro",
      });
      if (!replace) return "Vinculado ao projeto (o roteiro principal do projeto continua o anterior).";
    }
    await projectsApi.update(projectId, { scriptId });
    return "Vinculado: este é o roteiro do projeto agora.";
  }

  /** Ao trocar/remover o projeto: se o projeto antigo apontava para este roteiro, solta. */
  async function unlinkProjectScript(projectId: string) {
    const previous = await projectsApi.get(projectId);
    if (previous.scriptId === scriptId) await projectsApi.update(projectId, { scriptId: "" });
  }

  async function pickProject(projectId: string) {
    const previousProject = data.projectId;
    const previousTask = data.taskId;
    if (projectId === previousProject) return;
    const next = (projects.data || []).find((item) => item._id === projectId);
    const change: Partial<ScriptData> = { projectId, taskId: "" };
    // Sem cliente ainda: usa o do projeto.
    if (next && !data.contactId && !data.companyId && !data.client.trim()) {
      change.contactId = next.companyId ? "" : next.contactId || "";
      change.companyId = next.companyId || "";
      change.client = next.clientName || "";
    } else if (next && !data.contactId && !data.companyId && (next.companyId || next.contactId) && fold(data.client) === fold(next.clientName || "")) {
      change.contactId = next.companyId ? "" : next.contactId || "";
      change.companyId = next.companyId || "";
    }
    patch(change);
    setNotice(null);
    try {
      if (previousTask && previousProject) await unlinkTaskScript(previousProject, previousTask);
      if (previousProject) await unlinkProjectScript(previousProject);
      const message = projectId ? await linkProjectScript(projectId) : "";
      setNotice(message ? { tone: "ok", text: message } : null);
    } catch (err) {
      setNotice({ tone: "error", text: apiError(err, "O roteiro foi vinculado, mas não foi possível atualizar o projeto (sem permissão para editá-lo?).") });
    }
  }

  async function unlinkTaskScript(projectId: string, taskId: string) {
    const task = (tasks.data || []).find((item) => item._id === taskId);
    if (task?.scriptId === scriptId) await projectsApi.updateTask(projectId, taskId, { scriptId: "" });
  }

  async function pickTask(taskId: string) {
    const previous = data.taskId;
    if (taskId === previous || !data.projectId) return;
    patch({ taskId });
    setNotice(null);
    try {
      if (previous) await unlinkTaskScript(data.projectId, previous);
      if (taskId) {
        const task = (tasks.data || []).find((item) => item._id === taskId);
        if (task && task.scriptId !== scriptId) {
          const replace =
            !task.scriptId ||
            (await confirmDialog({
              title: "Trocar o roteiro da demanda?",
              message: `A demanda “${task.title}” já tem o roteiro “${task.script?.title || "outro roteiro"}”. Usar este no lugar?`,
              confirmLabel: "Usar este roteiro",
            }));
          if (replace) {
            await projectsApi.updateTask(data.projectId, taskId, { scriptId });
            setNotice({ tone: "ok", text: "Demanda vinculada: o roteiro aparece nela." });
          }
        }
      }
      await tasks.reload();
    } catch (err) {
      setNotice({ tone: "error", text: apiError(err, "Não foi possível atualizar a demanda (sem permissão para editá-la?).") });
    }
  }

  return (
    <>
      <Field label="Cliente" group full>
        <EntityPicker
          items={clientItems}
          value={clientValue}
          onChange={pickClient}
          loading={people.isLoading}
          placeholder="Buscar contato ou empresa da base"
        />
        {linkedClient ? (
          <span className="mt-1 block text-xs text-charcoal/50">
            <Link href={data.companyId ? `/empresas/${data.companyId}` : `/contatos/${data.contactId}`} className="font-semibold text-tan hover:underline">
              Abrir cadastro →
            </Link>
          </span>
        ) : (
          <>
            <input
              className="input-search mt-2"
              value={data.client}
              placeholder="Ou digite o nome do cliente (sem vínculo)"
              aria-label="Nome do cliente (sem vínculo)"
              onChange={(event) => patch({ client: event.target.value })}
            />
            {suggestion ? (
              <button type="button" className="mt-1 text-xs font-semibold text-tan hover:underline" onClick={() => pickClient(suggestion.id)}>
                Vincular a “{suggestion.label}” ({suggestion.sublabel?.split(" · ")[0].toLowerCase()} da base)
              </button>
            ) : null}
          </>
        )}
      </Field>
      <Field label="Projeto" group>
        <EntityPicker
          items={projectItems}
          value={data.projectId}
          onChange={(id) => void pickProject(id)}
          loading={projects.isLoading}
          placeholder="Buscar projeto"
          showAvatar={false}
        />
        {data.projectId ? (
          <Link href={`/projetos/${data.projectId}`} className="mt-1 inline-block text-xs font-semibold text-tan hover:underline">
            Abrir projeto →
          </Link>
        ) : null}
        {data.projectId && projects.data && !project ? <span className="mt-1 block text-xs text-charcoal/50">Projeto indisponível para você.</span> : null}
      </Field>
      {data.projectId ? (
        <Field label="Demanda do projeto (opcional)" group>
          <EntityPicker
            items={taskItems}
            value={data.taskId}
            onChange={(id) => void pickTask(id)}
            loading={tasks.isLoading}
            placeholder={taskItems.length || tasks.isLoading ? "Buscar demanda" : "O projeto não tem demandas"}
            showAvatar={false}
          />
        </Field>
      ) : null}
      {notice ? (
        <p className={`text-xs sm:col-span-2 ${notice.tone === "error" ? "text-burgundy" : "text-sage"}`} role="status">
          {notice.text}
        </p>
      ) : null}
    </>
  );
}
