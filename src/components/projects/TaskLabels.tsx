import { useMemo, useState } from "react";
import Popover from "@mui/material/Popover";
import { HiCheck, HiOutlineCog6Tooth, HiOutlinePencil, HiOutlinePlus, HiOutlineTag, HiOutlineTrash, HiOutlineXMark } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { projectsApi } from "@/lib/projects";
import {
  TASK_LABEL_PALETTE,
  labelHex,
  taskLabelsApi,
  taskLabelsStore,
  useTaskLabels,
  type TaskLabel,
  type TaskLabelColor,
} from "@/lib/taskLabels";

/** Eventos de dentro do seletor (portal) não chegam ao cartão da demanda (clique/arrastar). */
const stop = {
  onClick: (event: React.SyntheticEvent) => event.stopPropagation(),
  onDoubleClick: (event: React.SyntheticEvent) => event.stopPropagation(),
  // Esc continua subindo: fecha o seletor/janela (MUI escuta o keydown na raiz do popover).
  onKeyDown: (event: React.KeyboardEvent) => {
    if (event.key !== "Escape") event.stopPropagation();
  },
  onMouseDown: (event: React.SyntheticEvent) => event.stopPropagation(),
  onDragStart: (event: React.SyntheticEvent) => event.stopPropagation(),
};

export function LabelChip({ label, small, onRemove }: { label: Pick<TaskLabel, "name" | "color">; small?: boolean; onRemove?: () => void }) {
  const hex = labelHex(label.color);
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-full font-semibold text-charcoal/80 ${small ? "px-1.5 py-px text-[10.5px]" : "px-2 py-0.5 text-[11.5px]"}`}
      style={{ backgroundColor: `${hex}2e`, boxShadow: `inset 0 0 0 1px ${hex}55` }}
      title={`Etiqueta: ${label.name}`}
    >
      <span className={`shrink-0 rounded-full ${small ? "h-1.5 w-1.5" : "h-2 w-2"}`} style={{ backgroundColor: hex }} aria-hidden />
      <span className="truncate">{label.name}</span>
      {onRemove ? (
        <button
          type="button"
          className="-mr-0.5 rounded-full text-charcoal/45 hover:text-charcoal"
          aria-label={`Tirar a etiqueta ${label.name}`}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        >
          <HiOutlineXMark className="h-3 w-3" />
        </button>
      ) : null}
    </span>
  );
}

/** Só as etiquetas (leitura), na ordem alfabética; ignora as que foram apagadas. */
export function TaskLabelChips({ ids, small, className = "" }: { ids?: string[]; small?: boolean; className?: string }) {
  const all = useTaskLabels();
  const items = all.filter((label) => ids?.includes(label._id));
  if (!items.length) return null;
  return (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {items.map((label) => (
        <LabelChip key={label._id} label={label} small={small} />
      ))}
    </span>
  );
}

function ColorSwatches({ value, onChange }: { value: TaskLabelColor; onChange: (color: TaskLabelColor) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor da etiqueta">
      {TASK_LABEL_PALETTE.map((color) => (
        <button
          key={color.value}
          type="button"
          role="radio"
          aria-checked={value === color.value}
          aria-label={color.label}
          title={color.label}
          onClick={() => onChange(color.value)}
          className={`flex h-6 w-6 items-center justify-center rounded-full transition ${value === color.value ? "ring-2 ring-charcoal/50 ring-offset-2 ring-offset-surface" : "hover:scale-110"}`}
          style={{ backgroundColor: color.hex }}
        >
          {value === color.value ? <HiCheck className="h-3.5 w-3.5 text-white" /> : null}
        </button>
      ))}
    </div>
  );
}

/** Gerenciar etiquetas da empresa: criar, renomear, trocar a cor e apagar. */
export function TaskLabelManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const labels = useTaskLabels();
  const [name, setName] = useState("");
  const [color, setColor] = useState<TaskLabelColor>("sage");
  const [editing, setEditing] = useState<{ id: string; name: string; color: TaskLabelColor } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError("");
    try {
      taskLabelsStore.upsert(await taskLabelsApi.create({ name: name.trim(), color }));
      setName("");
    } catch (err) {
      setError(apiError(err, "Não foi possível criar a etiqueta."));
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing || !editing.name.trim()) return;
    setBusy(true);
    setError("");
    try {
      taskLabelsStore.upsert(await taskLabelsApi.update(editing.id, { name: editing.name.trim(), color: editing.color }));
      setEditing(null);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a etiqueta."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(label: TaskLabel) {
    const ok = await confirmDialog({
      title: `Apagar a etiqueta "${label.name}"?`,
      message: "Ela sai de todas as demandas. Não dá para desfazer.",
      confirmLabel: "Apagar etiqueta",
      danger: true,
    });
    if (!ok) return;
    setError("");
    try {
      await taskLabelsApi.remove(label._id);
      taskLabelsStore.remove(label._id);
    } catch (err) {
      setError(apiError(err, "Não foi possível apagar a etiqueta."));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Etiquetas das demandas"
      description="Etiquetas da empresa para organizar as demandas dos projetos. Valem para todos os projetos."
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          Concluir
        </button>
      }
    >
      <div {...stop}>
        <form onSubmit={create} className="card-muted grid gap-3 p-3">
          <div className="flex gap-2">
            <input
              className="input-search min-w-0 flex-1"
              placeholder="Nova etiqueta (ex.: Aguardando cliente)"
              aria-label="Nome da nova etiqueta"
              maxLength={40}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" className="btn-primary shrink-0" disabled={busy || !name.trim()}>
              <HiOutlinePlus className="h-4 w-4" /> Criar
            </button>
          </div>
          <ColorSwatches value={color} onChange={setColor} />
        </form>

        {labels.length ? (
          <ul className="mt-4 divide-y divide-charcoal/[0.07]">
            {labels.map((label) =>
              editing?.id === label._id ? (
                <li key={label._id} className="grid gap-2 py-3">
                  <input
                    autoFocus
                    className="input-search"
                    aria-label="Nome da etiqueta"
                    maxLength={40}
                    value={editing.name}
                    onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void saveEdit();
                      if (event.key === "Escape") setEditing(null);
                    }}
                  />
                  <ColorSwatches value={editing.color} onChange={(next) => setEditing({ ...editing, color: next })} />
                  <div className="flex justify-end gap-2">
                    <button type="button" className="btn-secondary !py-1.5" onClick={() => setEditing(null)}>
                      Cancelar
                    </button>
                    <button type="button" className="btn-primary !py-1.5" disabled={busy || !editing.name.trim()} onClick={() => void saveEdit()}>
                      Salvar
                    </button>
                  </div>
                </li>
              ) : (
                <li key={label._id} className="flex items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <LabelChip label={label} />
                  </span>
                  <button
                    type="button"
                    className="btn-ghost !h-8 !w-8"
                    aria-label={`Renomear etiqueta ${label.name}`}
                    onClick={() => setEditing({ id: label._id, name: label.name, color: label.color })}
                  >
                    <HiOutlinePencil className="h-4 w-4" />
                  </button>
                  <button type="button" className="btn-ghost !h-8 !w-8 hover:!text-burgundy" aria-label={`Apagar etiqueta ${label.name}`} onClick={() => void remove(label)}>
                    <HiOutlineTrash className="h-4 w-4" />
                  </button>
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="mt-4 text-center text-[13px] text-charcoal/55">Nenhuma etiqueta ainda. Crie a primeira acima.</p>
        )}
        {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}
      </div>
    </Modal>
  );
}

interface TaskLabelsProps {
  projectId: string;
  taskId: string;
  /** Ids das etiquetas da demanda. */
  labels?: string[];
  /** Depois de salvar (ids novos). */
  onChange?: (labelIds: string[]) => void;
  /** Só mostra (sem o botão de etiquetar). */
  readOnly?: boolean;
  small?: boolean;
  className?: string;
}

/**
 * Etiquetas de uma demanda: chips + botão para marcar/desmarcar, criar e gerenciar.
 * Salva na hora (PATCH /projects/:id/tasks/:taskId { labelIds }). Uso:
 * `<TaskLabels projectId={p} taskId={t} labels={task.labelIds} onChange={...} />` ou `readOnly`.
 */
export default function TaskLabels({ projectId, taskId, labels: value = [], onChange, readOnly, small, className = "" }: TaskLabelsProps) {
  const all = useTaskLabels();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [search, setSearch] = useState("");
  const [managerOpen, setManagerOpen] = useState(false);
  const [error, setError] = useState("");
  const ids = draft || value;
  const chosen = all.filter((label) => ids.includes(label._id));
  const term = search.trim().toLowerCase();
  const filtered = useMemo(() => all.filter((label) => !term || label.name.toLowerCase().includes(term)), [all, term]);
  const exact = all.some((label) => label.name.trim().toLowerCase() === term);

  async function save(next: string[]) {
    setDraft(next);
    setError("");
    try {
      const saved = await projectsApi.updateTask(projectId, taskId, { labelIds: next });
      const result = saved.labelIds || next;
      onChange?.(result);
      setDraft(null);
    } catch (err) {
      setDraft(null);
      setError(apiError(err, "Não foi possível salvar as etiquetas."));
    }
  }

  function toggle(id: string) {
    void save(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  async function createAndAdd() {
    const name = search.trim();
    if (!name) return;
    setError("");
    try {
      const color = TASK_LABEL_PALETTE[all.length % TASK_LABEL_PALETTE.length].value;
      const label = await taskLabelsApi.create({ name, color });
      taskLabelsStore.upsert(label);
      setSearch("");
      await save([...ids, label._id]);
    } catch (err) {
      setError(apiError(err, "Não foi possível criar a etiqueta."));
    }
  }

  if (readOnly) return <TaskLabelChips ids={value} small={small} className={className} />;

  return (
    <span className={`flex flex-wrap items-center gap-1 ${className}`} {...stop}>
      {chosen.map((label) => (
        <LabelChip key={label._id} label={label} small={small} />
      ))}
      <button
        type="button"
        aria-label={chosen.length ? "Editar etiquetas" : "Adicionar etiqueta"}
        title="Etiquetas"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          setAnchor(event.currentTarget);
        }}
        className={`inline-flex items-center gap-1 rounded-full border border-dashed border-charcoal/20 text-charcoal/50 transition hover:border-tan/60 hover:text-tan ${
          small ? "px-1.5 py-px text-[10.5px]" : "px-2 py-0.5 text-[11.5px]"
        }`}
      >
        <HiOutlineTag className="h-3 w-3" />
        {chosen.length ? null : "Etiqueta"}
      </button>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => {
          setAnchor(null);
          setSearch("");
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { sx: { borderRadius: "14px", width: 260, maxWidth: "calc(100vw - 32px)" } } }}
      >
        <div className="p-2.5" {...stop}>
          <input
            autoFocus
            className="input-search !py-1.5 text-[13px]"
            placeholder="Buscar ou criar etiqueta"
            aria-label="Buscar ou criar etiqueta"
            maxLength={40}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") event.stopPropagation();
              if (event.key === "Enter") {
                event.preventDefault();
                if (filtered.length === 1 && term) toggle(filtered[0]._id);
                else if (term && !exact) void createAndAdd();
              }
            }}
          />
          <ul className="mt-2 max-h-56 overflow-y-auto" role="listbox" aria-multiselectable="true" aria-label="Etiquetas">
            {filtered.map((label) => {
              const active = ids.includes(label._id);
              return (
                <li key={label._id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => toggle(label._id)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-charcoal/[0.05]"
                  >
                    <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${active ? "border-tan bg-tan text-on-accent" : "border-charcoal/25"}`}>
                      {active ? <HiCheck className="h-3 w-3" /> : null}
                    </span>
                    <LabelChip label={label} />
                  </button>
                </li>
              );
            })}
            {!filtered.length && !term ? <li className="px-2 py-2 text-[12px] text-charcoal/50">Nenhuma etiqueta ainda. Digite um nome para criar.</li> : null}
          </ul>
          {term && !exact ? (
            <button type="button" className="mt-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[12.5px] font-semibold text-tan hover:bg-charcoal/[0.05]" onClick={() => void createAndAdd()}>
              <HiOutlinePlus className="h-3.5 w-3.5" /> Criar “{search.trim()}”
            </button>
          ) : null}
          <button
            type="button"
            className="mt-1 flex w-full items-center gap-1.5 border-t border-charcoal/[0.07] px-2 pb-0.5 pt-2 text-left text-[12px] text-charcoal/55 hover:text-charcoal"
            onClick={() => {
              setAnchor(null);
              setManagerOpen(true);
            }}
          >
            <HiOutlineCog6Tooth className="h-3.5 w-3.5" /> Gerenciar etiquetas
          </button>
          {error ? <p className="mt-1.5 px-1 text-[12px] text-burgundy">{error}</p> : null}
        </div>
      </Popover>
      {!anchor && error ? <span className="text-[11px] text-burgundy">{error}</span> : null}
      <TaskLabelManager open={managerOpen} onClose={() => setManagerOpen(false)} />
    </span>
  );
}

/** Filtro por etiqueta (página do projeto): "Todas" ou uma etiqueta; mostra só as usadas nas demandas. */
export function TaskLabelFilter({ value, onChange, usedIds, onManage }: { value: string; onChange: (id: string) => void; usedIds: Set<string>; onManage?: () => void }) {
  const all = useTaskLabels();
  const used = all.filter((label) => usedIds.has(label._id));
  if (!used.length && !onManage) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por etiqueta">
      <span className="flex items-center gap-1 text-[12px] text-charcoal/55">
        <HiOutlineTag className="h-3.5 w-3.5" /> Etiquetas:
      </span>
      {used.length ? (
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange("")}
          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold transition ${!value ? "bg-pill text-pill-ink" : "text-charcoal/60 hover:bg-charcoal/[0.06]"}`}
        >
          Todas
        </button>
      ) : (
        <span className="text-[11.5px] text-charcoal/45">nenhuma nas demandas</span>
      )}
      {used.map((label) => (
        <button
          key={label._id}
          type="button"
          aria-pressed={value === label._id}
          aria-label={`Filtrar pela etiqueta ${label.name}`}
          onClick={() => onChange(value === label._id ? "" : label._id)}
          className={`rounded-full transition ${value === label._id ? "ring-2 ring-charcoal/40" : "opacity-80 hover:opacity-100"}`}
        >
          <LabelChip label={label} />
        </button>
      ))}
      {onManage ? (
        <button type="button" className="text-[11.5px] font-semibold text-tan hover:underline" onClick={onManage}>
          Gerenciar
        </button>
      ) : null}
    </div>
  );
}
