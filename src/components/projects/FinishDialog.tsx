import { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import FinishNoticeForm, { NO_SPACE } from "@/components/projects/FinishNoticeForm";
import { HiCheck, HiOutlineCheckCircle } from "react-icons/hi2";
import { alertDialog } from "@/components/ui/DialogHost";
import { isFinalPhaseName } from "@/lib/demandFlow";
import { finishApi, noticeDraft, noticeFromDraft, type FinishNotice, type FinishOptions, type NoticeDraft } from "@/lib/finishNotice";
import { apiError } from "@/lib/errors";
import { FINISH_STAY, projectsApi } from "@/lib/projects";
import type { Task } from "@/types";

/*
 * "Para onde vai o cartão?", "Quem avisar?" e "Avisar no espaço" ao concluir uma demanda. O quadro pode ter um destino fixo
 * (`finishPhaseId`); sem ele, pergunta. Uso, em qualquer tela:
 *   const payload = await finishPayload({ projectId, taskId, phases, phaseId, finish });
 *   if (payload) await tasksApi.update(id, payload); // null = cancelou
 * O <FinishDialogHost /> fica montado uma vez em _app.
 */

interface Phase {
  _id: string;
  name: string;
}

export interface FinishPayload {
  done: true;
  phaseId?: string;
  stay?: boolean;
  /** Quem avisar (sem valor = o padrão do quadro). */
  finishNotice?: FinishNotice;
  /** Espaço que recebe a conclusão desta demanda ("none" = nenhum). */
  completionSpace?: string;
}

interface FinishRequest {
  projectId: string;
  taskId: string;
  phases: Phase[];
  /** Etapa atual da demanda. */
  phaseId?: string;
  /** Destino fixo do quadro ("" = perguntar). */
  finish?: string;
  /** Fora do quadro: não oferece "Usar sempre". */
  loose?: boolean;
}

const STAY: FinishPayload = { done: true, stay: true };

let current: { request: FinishRequest; resolve: (value: FinishPayload | null) => void } | null = null;
let notify: (() => void) | null = null;

/** O que enviar para concluir a demanda: pergunta (etapa, quem avisar e espaço) só quando o quadro não tem um padrão. */
export function finishPayload(request: FinishRequest): Promise<FinishPayload | null> {
  const { phases, phaseId, finish } = request;
  // Quadro com padrão definido: não pergunta.
  if (finish === FINISH_STAY) return Promise.resolve(STAY);
  if (finish && phases.some((phase) => phase._id === finish)) return Promise.resolve(finish === phaseId ? STAY : { done: true, phaseId: finish });
  if (!notify) return Promise.resolve(STAY);
  current?.resolve(null);
  return new Promise((resolve) => {
    current = { request, resolve };
    notify?.();
  });
}

/** O mesmo, para uma atividade de qualquer tela (fora de um quadro, só conclui). */
export function finishTask(task: Task): Promise<FinishPayload | null> {
  if (!task.projectId) return Promise.resolve({ done: true });
  const loose = Boolean(task.hiddenFromProjectBoard);
  return finishPayload({ projectId: task.projectId, taskId: task._id, loose, phases: loose ? [] : task.projectPhases || [], phaseId: task.phaseId, finish: task.projectFinish });
}

export default function FinishDialogHost() {
  const [, refresh] = useState(0);
  const [choice, setChoice] = useState(FINISH_STAY);
  const [always, setAlways] = useState(false);
  const [options, setOptions] = useState<FinishOptions | null>(null);
  const [draft, setDraft] = useState<NoticeDraft | null>(null);
  const [space, setSpace] = useState(NO_SPACE);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    notify = () => {
      const request = current?.request;
      const here = request?.phases.find((phase) => phase._id === request.phaseId);
      const final = here && isFinalPhaseName(here.name) ? undefined : request?.phases.find((phase) => isFinalPhaseName(phase.name));
      setChoice(final?._id || FINISH_STAY);
      setAlways(false);
      setOptions(null);
      setDraft(null);
      setProblem("");
      if (request) {
        // Sem as opções (ex.: sem internet), a conclusão segue com o aviso padrão.
        finishApi
          .options({ taskId: request.taskId })
          .then((data) => {
            if (current?.request !== request) return;
            setOptions(data);
            setDraft(noticeDraft(data.notice, data));
            setSpace(data.space?._id || NO_SPACE);
          })
          .catch(() => undefined);
      }
      refresh((value) => value + 1);
    };
    return () => {
      notify = null;
    };
  }, []);

  const request = current?.request;

  function close(value: FinishPayload | null) {
    const open = current;
    current = null;
    open?.resolve(value);
    refresh((version) => version + 1);
  }

  async function confirm() {
    if (!request) return;
    let extra: Pick<FinishPayload, "finishNotice" | "completionSpace"> = {};
    let notice: FinishNotice | null = null;
    if (options && draft) {
      const result = noticeFromDraft(draft);
      if ("error" in result) {
        setProblem(result.error);
        return;
      }
      notice = result.notice;
      extra = { ...(notice ? { finishNotice: notice } : {}), ...(space !== (options.space?._id || NO_SPACE) ? { completionSpace: space } : {}) };
    }
    if (always) {
      try {
        await projectsApi.update(request.projectId, { finishPhaseId: choice, ...(options ? { finishNotice: notice, completionSpace: space } : {}) });
      } catch (err) {
        void alertDialog({ title: "O destino padrão não foi salvo", message: apiError(err, "A demanda foi concluída, mas o quadro vai continuar perguntando.") });
      }
    }
    close({ ...(choice === FINISH_STAY || choice === request.phaseId ? STAY : { done: true as const, phaseId: choice }), ...extra });
  }

  const destinations = request
    ? [
        { value: FINISH_STAY, label: "Manter na etapa atual", hint: request.phases.find((phase) => phase._id === request.phaseId)?.name || "Sem etapa" },
        ...request.phases.filter((phase) => phase._id !== request.phaseId).map((phase) => ({ value: phase._id, label: phase.name, hint: "" })),
      ]
    : [];

  return (
    <Dialog open={Boolean(request)} onClose={() => close(null)} maxWidth="xs" fullWidth sx={{ zIndex: 1500 }} slotProps={{ paper: { sx: { borderRadius: "16px" } } }}>
      {request ? (
        <form
          className="p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void confirm();
          }}
        >
          <h2 className="flex items-center gap-2 text-base font-semibold text-charcoal">
            <HiOutlineCheckCircle className="h-5 w-5 text-sage" aria-hidden /> Concluir demanda
          </h2>
          {request.phases.length ? (
            <>
          <p className="label-caps mb-1.5 mt-3">Para onde vai o cartão</p>
          <div role="radiogroup" aria-label="Destino da demanda concluída" className="max-h-[26vh] space-y-1 overflow-y-auto [scrollbar-width:thin]">
            {destinations.map((option) => {
              const checked = choice === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-[13.5px] transition ${checked ? "border-tan bg-tan/10 text-charcoal" : "border-charcoal/[0.08] text-charcoal/80 hover:bg-charcoal/[0.04]"}`}
                >
                  <input type="radio" name="destino" className="accent-[hsl(var(--c-tan))]" checked={checked} onChange={() => setChoice(option.value)} />
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.hint ? <span className="max-w-[45%] shrink-0 truncate text-[11.5px] text-charcoal/50">{option.hint}</span> : null}
                </label>
              );
            })}
          </div>
            </>
          ) : null}
          {options && draft ? (
            <div className={request.phases.length ? "mt-4 border-t border-charcoal/[0.08] pt-4" : "mt-4"}>
              <FinishNoticeForm
                draft={draft}
                space={space}
                options={options}
                onDraft={(next) => {
                  setDraft(next);
                  setProblem("");
                }}
                onSpace={setSpace}
                onPresets={(presets) => setOptions({ ...options, presets })}
              />
            </div>
          ) : null}
          {problem ? (
            <p className="mt-3 text-[12.5px] text-burgundy" role="alert">
              {problem}
            </p>
          ) : null}
          {request.loose ? null : (
          <label className="mt-4 flex cursor-pointer items-center gap-2 text-[13px] text-charcoal/75">
            <input type="checkbox" className="h-4 w-4 accent-[hsl(var(--c-tan))]" checked={always} onChange={(event) => setAlways(event.target.checked)} />
            Usar sempre neste quadro (etapa, quem avisar e espaço), sem perguntar
          </label>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => close(null)}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary">
              <HiCheck className="h-4 w-4" /> Concluir
            </button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
