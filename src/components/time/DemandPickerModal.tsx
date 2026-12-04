import { useEffect, useMemo, useState } from "react";
import { HiCheck, HiOutlineMagnifyingGlass, HiOutlineXMark } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import type { TimeEntryTask } from "@/lib/time";
import type { Task } from "@/types";

/** Mesmo limite do backend (MAX_ENTRY_TASKS). */
export const MAX_TIMER_TASKS = 10;

export interface DemandOption {
  _id: string;
  title: string;
  projectId?: string;
  projectName?: string;
  mine: boolean;
}

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Atividades/demandas abertas que quem está logado acessa (as suas primeiro). */
export function useOpenDemands(enabled: boolean) {
  const { user } = useAuth();
  const [options, setOptions] = useState<DemandOption[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    api
      .get<{ data: Task[] }>("/tasks", { params: { status: "pending" } })
      .then((response) => {
        if (!alive) return;
        const me = user?._id || "";
        setOptions(
          response.data.data
            .filter((task) => !task.done)
            .map((task) => ({
              _id: task._id,
              title: task.title,
              projectId: task.projectId,
              projectName: task.projectName,
              mine: task.ownerId === me || (task.assigneeIds || []).includes(me),
            })),
        );
      })
      .catch(() => alive && setOptions([]));
    return () => {
      alive = false;
    };
  }, [enabled, user?._id]);
  return options;
}

interface DemandPickerModalProps {
  open: boolean;
  mode: "start" | "edit";
  /** Pré-selecionadas (ex.: a demanda de onde o timer foi iniciado, ou as do timer rodando). */
  initial: string[];
  /** Títulos já conhecidos (as do timer rodando podem não estar na lista: concluídas ou de outra pessoa). */
  known?: TimeEntryTask[];
  /** Projeto de onde o timer foi aberto: as demandas dele aparecem primeiro. */
  projectId?: string;
  busy?: boolean;
  onClose: () => void;
  /** `tasks`: as escolhidas com título e projeto (as que não se conhece ficam de fora). */
  onConfirm: (taskIds: string[], tasks: TimeEntryTask[]) => void | Promise<void>;
}

/**
 * "Em que você vai trabalhar?": escolhe uma ou mais demandas para o timer (busca nas abertas;
 * sem busca mostra as suas — e as do projeto, quando aberto de um projeto).
 */
export default function DemandPickerModal({ open, mode, initial, known = [], projectId, busy, onClose, onConfirm }: DemandPickerModalProps) {
  const options = useOpenDemands(open);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setSelected(initial.slice(0, MAX_TIMER_TASKS));
    setQuery("");
    // Só ao abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const byId = useMemo(() => {
    const map = new Map<string, { title: string; projectId?: string; projectName?: string }>();
    for (const task of known) map.set(task._id, { title: task.title, projectId: task.projectId });
    for (const option of options || []) map.set(option._id, option);
    return map;
  }, [known, options]);

  const list = useMemo(() => {
    const all = options || [];
    const q = normalize(query.trim());
    const relevant = (option: DemandOption) => option.mine || (projectId && option.projectId === projectId) || selected.includes(option._id);
    const filtered = q ? all.filter((option) => normalize(`${option.title} ${option.projectName || ""}`).includes(q)) : all.filter(relevant);
    const rank = (option: DemandOption) => (projectId && option.projectId === projectId ? 0 : option.projectId ? 1 : 2);
    return [...filtered].sort((a, b) => rank(a) - rank(b) || Number(b.mine) - Number(a.mine)).slice(0, 80);
  }, [options, query, projectId, selected]);

  const hiddenCount = (options || []).filter((option) => !option.mine && !(projectId && option.projectId === projectId)).length;
  const full = selected.length >= MAX_TIMER_TASKS;

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : current.length >= MAX_TIMER_TASKS ? current : [...current, id]));
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === "start" ? "Em que você vai trabalhar?" : "Demandas do timer"}
      description={mode === "start" ? "Mencione as demandas deste período de trabalho (opcional)." : "Ajuste as demandas em que você está trabalhando agora."}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() =>
              void onConfirm(
                selected,
                selected.flatMap((id) => {
                  const item = byId.get(id);
                  return item ? [{ _id: id, title: item.title, projectId: item.projectId, projectName: item.projectName }] : [];
                }),
              )
            }>
            {mode === "start" ? (selected.length ? "Iniciar timer" : "Iniciar sem demanda") : "Salvar"}
          </button>
        </>
      }
    >
      <div className="pt-1">
        {selected.length ? (
          <div className="mb-3 flex flex-wrap gap-1.5" aria-label="Demandas selecionadas">
            {selected.map((id) => (
              <span key={id} className="pill is-active max-w-full gap-1 py-1 pl-3 pr-1.5 text-[12.5px]">
                <span className="truncate">{byId.get(id)?.title || "Demanda"}</span>
                <button type="button" className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full hover:bg-charcoal/10" aria-label={`Remover ${byId.get(id)?.title || "demanda"}`} onClick={() => toggle(id)}>
                  <HiOutlineXMark className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <label className="relative mb-2 block">
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/40" />
          <input
            className="input-search !pl-9"
            placeholder="Buscar demanda ou projeto"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Buscar demanda"
            autoFocus
          />
        </label>
        {options === null ? (
          <div className="space-y-1.5 py-1">
            <div className="skeleton h-10" />
            <div className="skeleton h-10" />
            <div className="skeleton h-10" />
          </div>
        ) : list.length ? (
          <ul className="-mx-1 max-h-[46vh] overflow-y-auto" role="listbox" aria-multiselectable="true" aria-label="Demandas abertas">
            {list.map((option) => {
              const checked = selected.includes(option._id);
              return (
                <li key={option._id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={checked}
                    aria-label={`${option.title} · ${option.projectName || "Sem projeto"}`}
                    disabled={!checked && full}
                    onClick={() => toggle(option._id)}
                    className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-beige disabled:opacity-50"
                  >
                    <span
                      className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition ${checked ? "border-transparent bg-gold text-on-accent" : "border-charcoal/25 bg-surface"}`}
                    >
                      {checked ? <HiCheck className="h-3 w-3" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-charcoal">{option.title}</span>
                      <span className="block truncate text-[11.5px] text-charcoal/50">
                        {option.projectName || "Sem projeto"}
                        {option.mine ? "" : " · de outra pessoa"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-1 py-6 text-center text-[13px] text-charcoal/55">
            {query
              ? "Nenhuma demanda aberta encontrada."
              : options.length
                ? "Você não tem demandas abertas. Busque para ver as da equipe."
                : "Nenhuma demanda aberta por aqui."}
          </p>
        )}
        {!query && hiddenCount > 0 ? <p className="mt-2 px-1 text-[11.5px] text-charcoal/45">Busque para ver também as demandas abertas da equipe.</p> : null}
        {full ? <p className="mt-2 px-1 text-[11.5px] text-charcoal/50">Até {MAX_TIMER_TASKS} demandas por registro.</p> : null}
      </div>
    </Modal>
  );
}
