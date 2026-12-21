import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Portal from "@mui/material/Portal";
import useMediaQuery from "@mui/material/useMediaQuery";
import { HiOutlineCalendarDays, HiOutlineInbox, HiOutlineRectangleStack, HiOutlineViewColumns } from "react-icons/hi2";
import { useFillHeight, type DragStore } from "@/components/projects/BoardKit";
import BoardPicker from "@/components/projects/BoardPicker";
import InboxPanel from "@/components/projects/InboxPanel";
import PlannerPanel from "@/components/projects/PlannerPanel";
import { useAuth } from "@/contexts/AuthContext";
import type { Task } from "@/types";

/** Espaço livre embaixo das colunas para a barra flutuante. */
export const DOCK_SPACE = 80;

type PanelKey = "inbox" | "planner" | "board";
type Panels = Record<PanelKey, boolean>;

const PANELS_KEY = "noma:quadro:paineis";
const ONLY_BOARD: Panels = { inbox: false, planner: false, board: true };

export interface BoardPanels {
  panels: Panels;
  toggle: (key: PanelKey) => void;
}

/** Quais painéis estão abertos (lembrado no navegador). Em telas estreitas, um de cada vez. */
export function useBoardPanels(): BoardPanels {
  const [saved, setSaved] = useState<Panels>(ONLY_BOARD);
  const narrow = useMediaQuery("(max-width:1023.95px)");
  const [single, setSingle] = useState<PanelKey>("board");

  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem(PANELS_KEY) || "null") as Partial<Panels> | null;
      if (value) {
        const next = { inbox: Boolean(value.inbox), planner: Boolean(value.planner), board: value.board !== false };
        setSaved(next.inbox || next.planner || next.board ? next : ONLY_BOARD);
      }
    } catch {
      /* valor inválido */
    }
  }, []);

  const toggle = useCallback(
    (key: PanelKey) => {
      if (narrow) {
        setSingle((current) => (current === key ? "board" : key));
        return;
      }
      setSaved((current) => {
        const next = { ...current, [key]: !current[key] };
        // Sempre há algo na tela: fechar o último volta para o quadro.
        const result = next.inbox || next.planner || next.board ? next : ONLY_BOARD;
        try {
          localStorage.setItem(PANELS_KEY, JSON.stringify(result));
        } catch {
          /* sem armazenamento local */
        }
        return result;
      });
    },
    [narrow],
  );

  return { panels: narrow ? { inbox: single === "inbox", planner: single === "planner", board: single === "board" } : saved, toggle };
}

/**
 * Área de trabalho do quadro, como no Trello: Caixa de entrada e Planejador abrem à esquerda, sem tirar
 * o quadro da tela, e a barra flutuante embaixo liga/desliga cada um e troca de quadro.
 */
export default function BoardWorkspace({
  state,
  projectId = "",
  phases,
  boardTasks,
  onOpenTask,
  dragStore,
  onInboxMoved,
  children,
}: {
  state: BoardPanels;
  projectId?: string;
  phases?: { _id: string; name: string }[];
  boardTasks?: Task[];
  onOpenTask?: (taskId: string) => void;
  /** Estado do arrastar do quadro (a caixa de entrada solta nas colunas dele). */
  dragStore?: DragStore;
  onInboxMoved?: () => void;
  children: ReactNode;
}) {
  const { can } = useAuth();
  const { panels, toggle } = state;
  const [switching, setSwitching] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const activities = can("atividades");
  const inbox = panels.inbox && activities;
  const planner = panels.planner;
  const board = panels.board || (!inbox && !planner);
  const height = useFillHeight(rootRef, [inbox, planner, board], { bottom: DOCK_SPACE });

  const dock = (key: PanelKey, label: string, Icon: typeof HiOutlineInbox, on: boolean) => (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={() => toggle(key)}
      className={`relative flex h-10 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${on ? "bg-tan/15 text-tan" : "text-charcoal/70 hover:bg-charcoal/[0.06] hover:text-charcoal"}`}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden />
      <span className="hidden md:inline">{label}</span>
    </button>
  );

  return (
    <>
      <div ref={rootRef} className="flex min-w-0 items-start gap-3">
        {inbox ? (
          <InboxPanel projectId={projectId} phases={phases} height={height} wide={!board && !planner} rootRef={rootRef} dragStore={dragStore} onMoved={onInboxMoved} onClose={() => toggle("inbox")} />
        ) : null}
        {planner ? <PlannerPanel projectId={projectId} boardTasks={boardTasks} height={height} wide={!board} onOpenTask={onOpenTask} onClose={() => toggle("planner")} /> : null}
        {board ? <div className="min-w-0 flex-1">{children}</div> : null}
      </div>

      {/* No corpo da página: o painel de vidro do layout prenderia a posição fixa. */}
      <Portal>
      <nav
        aria-label="Painéis do quadro"
        className="fixed bottom-4 left-1/2 z-[1100] flex w-max whitespace-nowrap -translate-x-1/2 items-center gap-0.5 rounded-2xl border border-charcoal/[0.1] bg-surface p-1 shadow-lift"
      >
        {activities ? dock("inbox", "Caixa de entrada", HiOutlineInbox, inbox) : null}
        {dock("planner", "Planejador", HiOutlineCalendarDays, planner)}
        {dock("board", "Quadro", HiOutlineViewColumns, board)}
        <span className="mx-1 h-5 w-px bg-charcoal/[0.12]" aria-hidden />
        <button
          type="button"
          aria-label="Mudar de quadros"
          title="Mudar de quadros"
          aria-haspopup="dialog"
          onClick={() => setSwitching(true)}
          className="flex h-10 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-charcoal/70 transition hover:bg-charcoal/[0.06] hover:text-charcoal focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40"
        >
          <HiOutlineRectangleStack className="h-[18px] w-[18px]" aria-hidden />
          <span className="hidden md:inline">Mudar de quadros</span>
        </button>
      </nav>
      </Portal>
      <BoardPicker open={switching} currentId={projectId} onClose={() => setSwitching(false)} />
    </>
  );
}
